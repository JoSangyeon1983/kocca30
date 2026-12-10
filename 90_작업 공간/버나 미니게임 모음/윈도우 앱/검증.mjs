import assert from "node:assert/strict";
import { execFile, execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const project = dirname(fileURLToPath(import.meta.url));
const root = resolve(project, "../../..");
const exeName = "버나 미니게임 모음.exe";
const work = join(root, "tmp", "버나 미니게임 모음 실행 파일");
const run = mkdtempSync(join(work, "단독 실행 "));
const executableFolder = join(run, "실행 파일");
const cache = join(run, "캐시");
const exe = join(executableFolder, exeName);
const origin = "https://beona-minigames.local";
mkdirSync(executableFolder);
copyFileSync(join(root, "08_산출물/버나/미니게임 모음", exeName), exe);
assert.deepEqual(readdirSync(executableFolder), [exeName]);

async function until(check, label, timeout = 12000) {
  const deadline = Date.now() + timeout;
  let failure;
  while (Date.now() < deadline) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      failure = error;
    }
    await delay(60);
  }
  throw new Error("대기 실패: " + label, { cause: failure });
}

async function availablePort() {
  const listener = createServer();
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const port = listener.address().port;
  await new Promise((done) => listener.close(done));
  return port;
}

async function prepareLoadingInspection() {
  const ready = join(run, "로딩 검사 준비");
  const pidFile = join(run, "로딩 검사 PID");
  mkdirSync(cache, { recursive: true });
  const interop = "using System;\nusing System.Runtime.InteropServices;\nusing System.Text;\npublic static class BeonaLoadingControl\n{\n    private delegate bool Visit(IntPtr window, IntPtr parameter);\n    [DllImport(\"user32.dll\")] private static extern bool EnumWindows(Visit visit, IntPtr parameter);\n    [DllImport(\"user32.dll\")] private static extern bool EnumChildWindows(IntPtr parent, Visit visit, IntPtr parameter);\n    [DllImport(\"user32.dll\")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);\n    [DllImport(\"user32.dll\", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr window, StringBuilder name, int length);\n    [DllImport(\"user32.dll\")] private static extern int GetWindowLong(IntPtr window, int index);\n    public static bool HasActiveMarquee(int pid)\n    {\n        bool found = false;\n        EnumWindows((window, unused) =>\n        {\n            uint owner;\n            GetWindowThreadProcessId(window, out owner);\n            if (owner != pid) return true;\n            EnumChildWindows(window, (child, childParameter) =>\n            {\n                var name = new StringBuilder(256);\n                GetClassName(child, name, name.Capacity);\n                const int visibleMarquee = 0x10000008;\n                found = name.ToString().Contains(\"progress32\") &&\n                    (GetWindowLong(child, -16) & visibleMarquee) == visibleMarquee;\n                return !found;\n            }, IntPtr.Zero);\n            return !found;\n        }, IntPtr.Zero);\n        return found;\n    }\n}";
  const command = [
    "$ErrorActionPreference = 'Stop'",
    "$gate = [IO.File]::Open($env:BEONA_TEST_CACHE_LOCK, 'OpenOrCreate', 'ReadWrite', 'None')",
    "try {",
    "Add-Type -TypeDefinition @'\n" + interop + "\n'@",
    "[IO.File]::WriteAllText($env:BEONA_TEST_LOADING_READY, 'ready')",
    "$deadline = [DateTime]::UtcNow.AddSeconds(35)",
    "while (![IO.File]::Exists($env:BEONA_TEST_LOADING_PID) -and [DateTime]::UtcNow -lt $deadline) {",
    "  Start-Sleep -Milliseconds 50",
    "}",
    "$application = Get-Process -Id ([int][IO.File]::ReadAllText($env:BEONA_TEST_LOADING_PID))",
    "while ([DateTime]::UtcNow -lt $deadline) {",
    "  $application.Refresh()",
    "  if ($application.HasExited) { break }",
    "  if ([BeonaLoadingControl]::HasActiveMarquee($application.Id)) {",
    "    'visible'; exit 0",
    "  }",
    "  Start-Sleep -Milliseconds 70",
    "}",
    "exit 1",
    "} finally { $gate.Dispose() }",
  ].join("\n");
  const probe = promisify(execFile)("powershell.exe", ["-NoProfile", "-Command", command], {
    windowsHide: true, timeout: 45000,
    env: { ...process.env, BEONA_TEST_CACHE_LOCK: join(cache, "prepare.lock"),
      BEONA_TEST_LOADING_READY: ready, BEONA_TEST_LOADING_PID: pidFile },
  }).then(({ stdout }) => ({ stdout }), (error) => ({ error }));
  await until(() => existsSync(ready), "로딩 검사 준비", 10000);
  return async (pid) => {
    writeFileSync(pidFile, String(pid));
    const { stdout, error } = await probe;
    if (error) throw error;
    assert.equal(stdout.trim(), "visible", "첫 실행의 보이는 로딩바");
  };
}

async function start({ checkLoading = false } = {}) {
  const loadingInspector = checkLoading ? await prepareLoadingInspection() : null;
  const port = await availablePort();
  const flags = [
    "--remote-debugging-port=" + port, "--remote-debugging-address=127.0.0.1",
    "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding",
    "--disable-background-timer-throttling",
  ];
  const child = spawn(exe, [], {
    cwd: executableFolder, windowsHide: true, stdio: "ignore",
    env: {
      ...process.env,
      BEONA_MINIGAMES_CACHE: cache,
      DOTNET_BUNDLE_EXTRACT_BASE_DIR: join(run, "내장 닷넷"),
      DOTNET_ROOT: join(run, "설치되지 않은 닷넷"),
      DOTNET_MULTILEVEL_LOOKUP: "0",
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: flags.join(" "),
    },
  });

  try {
    const targetReady = until(async () => {
      if (child.exitCode !== null) throw new Error("프로세스가 종료됐습니다. " + child.exitCode);
      const response = await fetch("http://127.0.0.1:" + port + "/json/list",
        { signal: AbortSignal.timeout(1200) });
      return (await response.json()).find((entry) => entry.type === "page" && entry.url.startsWith(origin));
    }, "단일 EXE 첫 화면", 75000);
    const [target] = await Promise.all([
      targetReady, loadingInspector ? loadingInspector(child.pid) : Promise.resolve(),
    ]);
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await once(socket, "open");
    return { child, socket };
  } catch (error) {
    if (child.exitCode === null) child.kill();
    throw error;
  }
}

async function stop({ child, socket }) {
  socket.close();
  if (child.exitCode !== null) return;
  const exited = once(child, "exit");
  try {
    execFileSync("powershell.exe", ["-NoProfile", "-Command",
      "[void](Get-Process -Id " + child.pid + " -ErrorAction Stop).CloseMainWindow()"],
    { windowsHide: true, stdio: "ignore", timeout: 2500 });
    await Promise.race([exited, delay(5000)]);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await Promise.race([exited, delay(3000)]);
  }
}

async function connect(socket) {
  let id = 0;
  const requests = new Map();
  const exceptions = [];
  const external = [];
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Runtime.exceptionThrown") exceptions.push(message.params.exceptionDetails.text);
    if (message.method === "Network.requestWillBeSent") {
      const url = message.params.request.url;
      if (/^https?:/.test(url) && new URL(url).origin !== origin) external.push(url);
    }
    if (message.id === undefined) return;
    const request = requests.get(message.id);
    if (!request) return;
    requests.delete(message.id);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
  });

  async function send(method, params = {}) {
    const current = ++id;
    const reply = new Promise((resolve, reject) => requests.set(current, { resolve, reject }));
    socket.send(JSON.stringify({ id: current, method, params }));
    const timeout = AbortSignal.timeout(10000);
    const timer = new Promise((_, reject) => timeout.addEventListener("abort", () => {
      requests.delete(current);
      reject(new Error("브라우저 응답 없음: " + method));
    }, { once: true }));
    return Promise.race([reply, timer]);
  }

  async function evaluate(expression, userGesture = false) {
    const reply = await send("Runtime.evaluate", { expression, userGesture, awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) {
      throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
    }
    return reply.result.value;
  }

  async function click(selector) {
    const point = await evaluate(
      "(() => { const target = document.querySelector(" + JSON.stringify(selector) + ");"
      + " target.scrollIntoView({block: 'nearest'}); const box = target.getBoundingClientRect();"
      + " return {x: box.x + box.width / 2, y: box.y + box.height / 2}; })()");
    await send("Input.dispatchMouseEvent", { ...point, type: "mousePressed", button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { ...point, type: "mouseReleased", button: "left", clickCount: 1 });
  }

  async function key(code, key, windowsVirtualKeyCode, duration = 40) {
    const params = { code, key, windowsVirtualKeyCode };
    await send("Input.dispatchKeyEvent", { ...params, type: "keyDown" });
    await delay(duration);
    await send("Input.dispatchKeyEvent", { ...params, type: "keyUp" });
  }

  async function page(path) {
    await until(() => evaluate("location.pathname === " + JSON.stringify(path)
      + " && document.readyState === 'complete'"), path);
    // Let the native view present the new page before sending mouse input.
    await evaluate("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
  }

  async function capture(file) {
    const result = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(run, file + ".png"), Buffer.from(result.data, "base64"));
  }

  await send("Runtime.enable");
  await send("Network.enable");
  await send("Page.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  return { send, evaluate, click, key, page, capture, exceptions, external };
}

const original = await start({ checkLoading: true });
let runtimePath;
let marker;
let initialWrite;
let product;
const expectedGaps = {
  single: { min: 0.20, max: 0.40 },
  pair: { min: 0.15, max: 0.25 },
  rest: { min: 0.60, max: 0.80 },
};
try {
  const game = await connect(original.socket);
  const check = (script, label) => until(() => game.evaluate(script), label);
  await game.page("/index.html");
  assert.deepEqual(await game.evaluate("Array.from(document.querySelectorAll('nav h2'), el => el.textContent)"),
    ["방울 장단", "장단 연주"]);
  const version = await game.send("Browser.getVersion");
  product = version.product;
  const bundle = readdirSync(cache).find((name) => /^[a-f0-9]{16}$/u.test(name));
  assert.ok(bundle, "압축 해제 폴더");
  marker = join(cache, bundle, "complete.txt");
  runtimePath = join(cache, bundle, "runtime", "msedgewebview2.exe");
  initialWrite = statSync(marker).mtimeMs;
  assert.ok(statSync(runtimePath).size > 0, "내장 브라우저 파일");
  const runningRuntime = execFileSync("powershell.exe", ["-NoProfile", "-Command",
    "if (Get-CimInstance Win32_Process -Filter \"Name = 'msedgewebview2.exe'\" |"
    + " Where-Object { $_.ExecutablePath -eq $env:BEONA_TEST_EXPECTED_RUNTIME }) { 'yes' }"],
  { env: { ...process.env, BEONA_TEST_EXPECTED_RUNTIME: runtimePath }, encoding: "utf8", windowsHide: true });
  assert.equal(runningRuntime.trim(), "yes", "내장 브라우저 프로세스");
  await game.capture("01 미니게임 선택");

  await game.click('a[href^="bell/index.html"]');
  await game.page("/bell/index.html");
  await check("typeof notes !== 'undefined' && notes.length === 5", "방울 게임 스크립트");
  await check("document.querySelector('#cover').hidden", "선택 한 번으로 방울 장단 시작");
  assert.deepEqual(await game.evaluate("gapRanges"), expectedGaps);
  const assets = await game.evaluate("Promise.all(notes.flatMap(n => [n.single, ...n.melodies])"
    + ".map(async sample => (await fetch(sample.voices[0].src)).ok))");
  assert.deepEqual(assets, Array(15).fill(true));
  await check("document.querySelector('#sound-kind').textContent === '한 음' && "
    + "notes.some(n => n.single.voices.some(voice => !voice.paused && voice.currentTime > 0))", "방울 단음 재생");
  await game.capture("02 방울 장단");
  await game.evaluate("document.querySelector('#return-to-selection').focus()");
  await game.key("Space", " ", 32);
  await game.page("/index.html");
  assert.equal(await game.evaluate("typeof notes"), "undefined");

  await game.click('a[href^="ensemble/index.html"]');
  await game.page("/ensemble/index.html");
  assert.equal(await game.evaluate("document.querySelector('h1').textContent"), "장단 연주");
  await game.evaluate("document.querySelector('#diagnostics').open = true");
  await check("document.querySelector('#status').textContent === '합주 중'", "선택 한 번으로 사물놀이 시작");
  await check("document.querySelector('#log').textContent.includes('1박 덩 + 징')", "합주 첫 박");

  const setAngle = (value) => game.evaluate(
    "(() => { const angleSlider = document.querySelector('#angle'); angleSlider.value = " + value +
    "; angleSlider.dispatchEvent(new Event('input', { bubbles: true })); })()");
  const rotation = (selector) =>
    "new DOMMatrix(getComputedStyle(document.querySelector('" + selector + "')).transform).b";
  const plateLevel = "Math.abs(" + rotation(".plate") + ") < 0.0001";
  await setAngle(-100);
  await check(plateLevel + " && " + rotation(".stick") + " < -0.20 && " +
    "document.querySelector('#angle-value').value === '강'", "버나 수평, 막대 왼쪽 기울기와 강타");
  await setAngle(100);
  await check(plateLevel + " && " + rotation(".stick") + " > 0.20 && " +
    "document.querySelector('#angle-value').value === '강'", "버나 수평, 막대 오른쪽 기울기와 강타");
  await game.capture("04 막대 기울기");
  await setAngle(0);
  await check("Math.abs(" + rotation(".stick") + ") < 0.03 && " +
    "document.querySelector('#angle-value').value === '약'", "막대 수직 복귀와 약타");

  await game.key("Space", " ", 32);
  await check("document.querySelector('#status').textContent.includes('공중')", "투척과 쉼");
  await check("document.querySelector('#log').textContent.includes('‘얼쑤!’ 재생')", "추임새");
  await check("document.querySelector('#log').textContent.includes('자동 받기, 1박부터')", "받기와 합주 재개");
  await game.evaluate("document.querySelector('#diagnostics').open = false");
  await game.capture("03 장단 연주");
  await game.click("#return-to-selection");
  await game.page("/index.html");

  await game.click('a[href^="ensemble/index.html"]');
  await game.page("/ensemble/index.html");
  await check("document.querySelector('#status').textContent === '합주 중'", "재선택 한 번으로 합주 시작");
  assert.equal(await game.evaluate("document.querySelector('#angle').value"), "0");
  await game.click("#return-to-selection");
  await game.page("/index.html");
  await game.click('a[href^="bell/index.html"]');
  await game.page("/bell/index.html");
  await check("document.querySelector('#cover').hidden", "재선택 한 번으로 방울 장단 시작");
  assert.deepEqual(await game.evaluate("gapRanges"), expectedGaps);
  await game.click("#return-to-selection");
  await game.page("/index.html");
  assert.deepEqual(game.exceptions, []);
  assert.deepEqual(game.external, []);
} finally {
  await stop(original);
}

const restarted = await start();
try {
  const game = await connect(restarted.socket);
  await game.page("/index.html");
  assert.equal(statSync(marker).mtimeMs, initialWrite);
  assert.deepEqual(readdirSync(executableFolder), [exeName]);
} finally {
  await stop(restarted);
}

const result = {
  run, product, runtimePath, embeddedOnly: true, bellSamples: 15,
  startsOnMenu: true, bothReturnPaths: true, bothResetAfterReturn: true,
  loadingBarVisible: true, bothStartOnSingleClick: true, bellGaps: expectedGaps,
  ensemblePlateLevelAndStickTilts: true,
  bellAudioPlayed: true, ensembleStartedAndCaught: true,
  externalWebRequests: 0, scriptExceptions: 0, reusedCacheOnRestart: true,
};
writeFileSync(join(run, "검증 결과.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result));
