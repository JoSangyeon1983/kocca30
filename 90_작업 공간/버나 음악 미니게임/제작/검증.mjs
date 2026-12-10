import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import music from "./합주.js";

function clock() {
  let now = 0;
  const events = [];
  const scheduled = [];
  const audio = {
    now: () => now,
    schedule: (sample, at, gain) => {
      const voice = { sample, at, gain, cancelled: false };
      scheduled.push(voice);
      return voice;
    },
    cancel: (voice) => { voice.cancelled = true; },
    stopCue: (voice) => { voice.stopped = true; },
    started() {},
    fadeAll() {},
  };
  const engine = new music.Ensemble(audio, (event) => events.push(event));
  function advance(time, inclusive = true) {
    while (now + 0.004 < time - 0.000001) {
      now += 0.004;
      engine.tick();
    }
    now = time;
    if (inclusive) engine.tick();
  }
  return { engine, events, scheduled, advance, jump: (time) => { now = time; engine.tick(); } };
}

function anchors(events) {
  return events.filter((event) => event.type === "hit" && !event.extra);
}

function near(value, expected, delta = 0.00001) {
  assert.ok(Math.abs(value - expected) <= delta, `${value} 대신 ${expected} 예상`);
}

for (const [x, additional] of [[0, 0], [0.5, 1], [1, 3]]) {
  const test = clock();
  test.engine.setInput("x", x);
  test.engine.start();
  test.advance(0.410);
  assert.equal(test.events.filter((event) => event.type === "hit" && event.extra).length, additional);
  assert.deepEqual(anchors(test.events)[0].notes, ["deong", "jing"]);
}

for (const [rotation, bpm] of [[0, 108], [0.5, 135], [1, 162]]) {
  const test = clock();
  test.engine.setInput("rotation", rotation);
  test.engine.start();
  test.advance(3.4);
  const hits = anchors(test.events);
  assert.deepEqual(hits.slice(0, 5).map((hit) => hit.beat), [1, 2, 3, 4, 1]);
  near(hits[1].at - hits[0].at, 60 / bpm);
}

{
  const test = clock();
  test.engine.start();
  test.engine.setInput("angle", 0.8);
  test.advance(0.25);
  assert.equal(test.engine.strong, true);
  test.engine.setInput("angle", 0.61);
  test.advance(0.50);
  assert.equal(test.engine.strong, true);
  test.engine.setInput("angle", 0.53);
  test.advance(0.75);
  assert.equal(test.engine.strong, false);
  assert.ok(music.noteGain("deong", true, false, 0) > music.noteGain("deong", true, false, 1));
  assert.ok(music.noteGain("gaengStrong", true, false, 1) > music.noteGain("gaengStrong", true, false, 0));
  near(music.noteGain("deok", true, true, 0.5) / music.noteGain("deok", true, false, 0.5), 10 ** (-6 / 20));
}

for (const shift of [-0.010, 0, 0.010]) {
  const test = clock();
  test.engine.start();
  const second = 0.008 + 60 / 135;
  const thrownAt = second + shift;
  test.advance(thrownAt, false);
  const flight = test.engine.throw();
  assert.ok(flight);
  assert.equal(anchors(test.events).length, shift > 0 ? 2 : 1);
  assert.equal(test.scheduled.find((voice) => voice.sample === "gaengMedium").cancelled, shift <= 0);
  const landingAt = thrownAt + music.FLIGHT_SECONDS;
  test.advance(landingAt - 0.001);
  assert.equal(anchors(test.events).length, shift > 0 ? 2 : 1);
  assert.equal(test.engine.state, "airborne");
  test.advance(landingAt);
  assert.equal(test.engine.catch(flight), false);
  test.advance(landingAt + 0.04);
  assert.equal(anchors(test.events).at(-1).beat, 1);
  near(anchors(test.events).at(-1).at - landingAt, 0.008);
  assert.equal(test.events.filter((event) => event.type === "catch").length, 1);
  assert.equal(test.events.filter((event) => event.type === "voiceCue").length, 1);
  const cues = test.scheduled.filter((voice) => voice.sample === "eolssu");
  assert.equal(cues.length, 1);
  assert.ok(cues[0].stopped);
}

{
  const test = clock();
  test.engine.start();
  const second = 0.008 + 60 / 135;
  test.advance(second + 0.012);
  const flight = test.engine.throw(second - 0.007);
  assert.equal(test.events.find((event) => event.type === "late").count, 1);
  assert.equal(test.engine.fall(flight), true);
  assert.equal(test.engine.catch(flight), false);
  assert.equal(test.engine.recover(), true);
  test.advance(0.9);
  assert.equal(anchors(test.events).at(-1).beat, 1);

  test.engine.pause("tracker");
  test.engine.pause("hidden");
  test.advance(1.5);
  test.engine.resume("tracker", { preserved: true });
  assert.equal(test.engine.playing, false);
  test.engine.resume("hidden");
  test.advance(1.53);
  assert.equal(anchors(test.events).at(-1).beat, 2);

  const airborne = test.engine.throw();
  test.engine.pause("tracker");
  assert.equal(test.engine.catch(airborne), false);
  test.engine.resume("tracker", { preserved: true });
  assert.equal(test.engine.flight, airborne);
  assert.equal(test.engine.catch(airborne), true);

  const beforeLoss = test.engine.throw();
  test.engine.pause("tracker");
  test.engine.resume("tracker", { preserved: false, state: "airborne" });
  assert.notEqual(test.engine.flight, beforeLoss);
  assert.equal(test.engine.catch(beforeLoss), false);
  assert.equal(test.engine.catch(test.engine.flight), true);

  const simultaneous = test.engine.throw();
  test.engine.dispatch([
    { type: "catch", at: 1.53, flight: simultaneous },
    { type: "trackingLost", at: 1.53 },
  ]);
  assert.equal(test.engine.state, "airborne");
  assert.equal(test.engine.holds.has("tracker"), true);
  test.engine.resume("tracker", { preserved: true });
  assert.equal(test.engine.catch(simultaneous), true);
}

{
  const test = clock();
  test.engine.start();
  test.advance(0.2);
  test.engine.throw();
  test.advance(0.5);
  test.engine.pause("tracker");
  test.advance(1.5);
  near(test.engine.flightProgress, 0.3 / music.FLIGHT_SECONDS);
  assert.equal(test.events.filter((event) => event.type === "catch").length, 0);
  test.engine.resume("tracker", { preserved: true });
  const landingAt = 1.5 + music.FLIGHT_SECONDS - 0.3;
  test.advance(landingAt + 0.02);
  assert.equal(test.events.filter((event) => event.type === "catch").length, 1);
  assert.equal(test.scheduled.filter((voice) => voice.sample === "eolssu").length, 1);
  assert.equal(anchors(test.events).at(-1).beat, 1);
}

{
  const test = clock();
  test.engine.start();
  test.advance(0.10);
  test.jump(1.4);
  test.advance(1.43);
  assert.equal(test.events.filter((event) => event.type === "schedulerGap").length, 1);
  assert.deepEqual(anchors(test.events).map((hit) => hit.beat), [1, 2]);
  near(anchors(test.events).at(-1).at, 1.408);
}

console.log("합주 엔진: 108~162 BPM, 던진 뒤 자동 받기, 공중 정지·재개, 이탈 경계, 낙하·복구·추적 유실, 재생 지연 통과");

if (!process.argv.includes("--browser")) process.exit(0);

const chrome = process.env.BEONA_BROWSER ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const profile = mkdtempSync(join(tmpdir(), "beona-prototype-"));
const page = new URL("../버나 음악 미니게임.html", import.meta.url).href;
const browser = spawn(chrome, [
  "--headless=new", "--no-first-run", "--disable-background-networking",
  "--remote-debugging-port=0", "--user-data-dir=" + profile, "--window-size=1280,900", page,
], { stdio: "ignore", windowsHide: true });
let socket;

try {
  const portFile = join(profile, "DevToolsActivePort");
  for (let i = 0; i < 100 && !existsSync(portFile); i += 1) await delay(100);
  const port = readFileSync(portFile, "utf8").split(/\r?\n/)[0];
  const targets = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
  const target = targets.find((entry) => entry.type === "page" && entry.url.startsWith("file:")) ??
    targets.find((entry) => entry.type === "page");
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  const replies = new Map();
  const exceptions = [];
  let id = 0;
  socket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Runtime.exceptionThrown") exceptions.push(message.params.exceptionDetails);
    if (!message.id) return;
    const callback = replies.get(message.id);
    replies.delete(message.id);
    if (message.error) callback.reject(new Error(message.error.message));
    else callback.resolve(message.result);
  });
  function cdp(method, params = {}) {
    return new Promise((resolve, reject) => {
      const current = ++id;
      replies.set(current, { resolve, reject });
      socket.send(JSON.stringify({ id: current, method, params }));
    });
  }
  async function evaluate(expression, userGesture = false) {
    const reply = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture });
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
    return reply.result.value;
  }
  async function until(expression) {
    for (let i = 0; i < 120; i += 1) {
      if (await evaluate(expression)) return;
      await delay(50);
    }
    throw new Error("조건 대기 시간 초과: " + expression);
  }
  async function key(code, text, windowsVirtualKeyCode) {
    const info = { code, key: text, windowsVirtualKeyCode };
    await cdp("Input.dispatchKeyEvent", { ...info, type: "keyDown" });
    await delay(30);
    await cdp("Input.dispatchKeyEvent", { ...info, type: "keyUp" });
  }
  async function status(expected) {
    await until("document.getElementById('status').textContent === " + JSON.stringify(expected));
  }
  async function capture(name, width, height) {
    await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await delay(100);
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
    const image = await cdp("Page.captureScreenshot", { format: "png" });
    const file = join(profile, name + ".png");
    writeFileSync(file, Buffer.from(image.data, "base64"));
    return file;
  }

  await cdp("Runtime.enable");
  await cdp("Page.enable");
  await until("document.readyState === 'complete' && document.querySelector('#start')");
  await evaluate("document.querySelector('#diagnostics').open = true; document.querySelector('#start').click()", true);
  await status("합주 중");
  assert.equal(await evaluate("document.querySelector('#rotation-value').value"), "135 BPM");
  assert.equal(await evaluate("document.querySelector('#catch') === null"), true);
  await until("document.querySelector('#log').textContent.includes('1박 덩 + 징')");
  await key("ArrowRight", "ArrowRight", 39);
  assert.ok(await evaluate("Number(document.querySelector('#x').value)") > 50);
  await key("Space", " ", 32);
  await status("공중 · 새 타격 쉼");
  await until("document.querySelector('#log').textContent.includes('‘얼쑤!’ 재생')");
  const duringFlight = await evaluate("document.querySelector('#log').textContent");
  await delay(300);
  assert.equal(await evaluate("document.querySelector('#log').textContent"), duringFlight);
  await status("합주 중");
  await until("document.querySelector('#log').textContent.includes('자동 받기, 1박부터') && document.querySelector('#log').firstElementChild.textContent.includes('1박 덩 + 징')");
  await key("Space", " ", 32);
  await key("KeyG", "g", 71);
  await status("낙하 · 복귀 대기");
  await key("KeyR", "r", 82);
  await status("합주 중");
  await key("KeyT", "t", 84);
  await status("추적 끊김");
  await key("KeyT", "t", 84);
  await status("합주 중");
  await evaluate("document.querySelector('#diagnostics').open = false");
  const desktop = await capture("desktop", 1280, 860);
  const mobile = await capture("mobile", 390, 850);
  console.log("Chrome file: Space 한 번으로 던져 받기, 기본 135 BPM, 낙하·복구, 1280·390px 배치");
  console.log(desktop);
  console.log(mobile);

  const measurements = await evaluate(`(async () => {
    const { FILES, TEMPO, SamplePlayer, makeBeat, sampleFor, noteGain } = BeonaMusic;
    const decoder = new AudioContext({ sampleRate: 44100 });
    const embedded = JSON.parse(document.querySelector("#sound-data").textContent);
    const buffers = Object.fromEntries(await Promise.all(Object.keys(FILES).map(async (key) => {
      const bytes = Uint8Array.from(atob(embedded[key]), char => char.charCodeAt(0));
      return [key, await decoder.decodeAudioData(bytes.buffer)];
    })));
    await decoder.close();
    const results = [];
    const cueContext = new OfflineAudioContext(2, 44100 * 2, 44100);
    const cuePlayer = new SamplePlayer(cueContext, buffers);
    cuePlayer.schedule("eolssu", 0.02, 1);
    const cueRendered = await cueContext.startRendering();
    const cueData = cueRendered.getChannelData(0);
    let cuePeak = 0;
    let lastCueSample = 0;
    for (let i = 0; i < cueData.length; i += 1) {
      cuePeak = Math.max(cuePeak, Math.abs(cueData[i]));
      if (Math.abs(cueData[i]) > 0.00001) lastCueSample = i;
    }
    for (const y of [0, 0.5, 1]) {
      for (const rapid of [false, true]) {
        const offline = new OfflineAudioContext(2, 44100 * 15, 44100);
        const player = new SamplePlayer(offline, buffers);
        for (let i = 0; i < 12; i += 1) {
          const beat = makeBeat(i % 4 + 1, 0.01 + i * 60 / TEMPO.high, TEMPO.high, 2);
          for (const slot of beat.slots) {
            for (const note of slot.notes) {
              const key = sampleFor(note, true);
              player.schedule(key, slot.at, noteGain(key, true, slot.extra, y));
            }
          }
        }
        if (rapid) {
          for (let i = 0; i < 4; i += 1) {
            player.schedule("eolssu", 6.13 + i * 0.2, 1);
            for (const note of ["deong", "jing"]) {
              const key = sampleFor(note, true);
              player.schedule(key, 7.01 + i * 0.2, noteGain(key, true, false, y));
            }
          }
        }
        const rendered = await offline.startRendering();
        let peak = 0;
        for (let channel = 0; channel < 2; channel += 1) {
          for (const value of rendered.getChannelData(channel)) peak = Math.max(peak, Math.abs(value));
        }
        results.push({ y, rapid, peak: +(20 * Math.log10(peak)).toFixed(2) });
      }
    }
    return { decoded: Object.values(buffers).map(buffer => buffer.length), results,
      cuePeak: +(20 * Math.log10(cuePeak)).toFixed(2),
      cueEndRelative: +(lastCueSample / 44100 - 0.02).toFixed(4) };
  })()`);
  assert.equal(measurements.decoded.length, 10);
  assert.ok(measurements.decoded.every((length) => length > 60000));
  assert.ok(measurements.cuePeak > -30 && measurements.cuePeak < -3, JSON.stringify(measurements));
  assert.ok(measurements.cueEndRelative > 0.65 && measurements.cueEndRelative < music.FLIGHT_SECONDS);
  assert.ok(measurements.results.every(({ peak }) => peak <= -1), JSON.stringify(measurements.results));
  assert.deepEqual(exceptions, []);
  console.log("합주 피크 dBFS", JSON.stringify(measurements.results));
  console.log("추임새 피크와 발성 종료", measurements.cuePeak + " dBFS", measurements.cueEndRelative + "초");
} finally {
  socket?.close();
  browser.kill();
}
