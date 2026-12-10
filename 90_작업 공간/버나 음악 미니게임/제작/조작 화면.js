"use strict";

(() => {
  const { Ensemble, SamplePlayer, FILES, INPUTS, sampleFor, tempoFor } = BeonaMusic;
  const element = (id) => document.getElementById(id);
  const startButton = element("start");
  const stage = element("stage");
  const shape = element("shape");
  const controls = Object.fromEntries(Object.keys(INPUTS).map((key) => [key, element(key)]));
  const outputs = Object.fromEntries(Object.keys(INPUTS).map((key) => [key, element(key + "-value")]));
  const beats = Array.from(document.querySelectorAll(".beat"));
  const families = Array.from(document.querySelectorAll(".family"));
  const labels = { idle: "시작 대기", playing: "합주 중", airborne: "공중 · 새 타격 쉼", fallen: "낙하 · 복귀 대기" };
  const hints = { idle: "방향키로 이동", playing: "Space로 던져 받기", airborne: "자동으로 받기", fallen: "R로 막대 위 복귀" };
  const noteNames = { gaeng: "갱", ji: "지", deong: "덩", kung: "쿵", deok: "덕", drum: "북", jing: "징" };
  const densityName = ["적게", "중간", "많게"];
  const moves = {
    ArrowLeft: ["x", -1], ArrowRight: ["x", 1], ArrowDown: ["y", -1], ArrowUp: ["y", 1],
    KeyQ: ["rotation", -1], KeyE: ["rotation", 1], KeyA: ["angle", -1], KeyD: ["angle", 1],
  };
  const hotkeys = { Space: "throw", KeyG: "fall", KeyR: "recover", KeyT: "tracker" };
  const held = new Set();
  const startupInput = { ...INPUTS };
  const litUntil = new Map();
  let engine;
  let context;
  let anchorTime = 0;
  let origin = 0;
  let spin = 0;
  let frameAt = performance.now();
  let flashBeat = 0;
  let previousStatus = "";

  function appendLog(at, message) {
    const item = document.createElement("li");
    item.textContent = Math.max(0, at - origin).toFixed(3) + "초  " + message;
    const list = element("log");
    list.prepend(item);
    while (list.children.length > 32) list.lastElementChild.remove();
  }

  function observe(event) {
    if (event.type === "hit") {
      for (const note of event.notes) {
        litUntil.set(FILES[sampleFor(note, event.strong)].family, performance.now() + 150);
      }
      if (!event.extra) {
        flashBeat = event.beat;
        anchorTime = event.at;
      }
      if (element("diagnostics").open) {
        const notes = event.notes.map((note) => noteNames[note]).join(" + ");
        appendLog(event.at, event.beat + "박 " + (event.extra ? "잔가락 " : "") + notes + " · " +
          event.bpm.toFixed(0) + " BPM · " + (event.strong ? "강" : "약"));
      }
      return;
    }
    const eventLabels = {
      start: "합주 시작",
      throw: "던지기, 새 타격 취소",
      voiceCue: "‘얼쑤!’ 재생",
      catch: "자동 받기, 1박부터",
      fall: "바닥 낙하",
      recover: "막대 위 복귀, 1박부터",
      pause: "일시 정지",
      resume: "일시 정지 해제",
      schedulerGap: "재생 지연, 다음 박부터",
      late: "이탈 확정 전 재생된 타격 " + (event.count ?? 0) + "건",
    };
    if (event.type !== "late" && event.type !== "voiceCue") {
      litUntil.clear();
      flashBeat = 0;
    }
    appendLog(event.at, eventLabels[event.type]);
  }

  async function start() {
    startButton.disabled = true;
    startButton.textContent = "음원 준비 중";
    element("error").hidden = true;
    try {
      context = new AudioContext({ sampleRate: 44100 });
      await context.resume();
      const data = JSON.parse(element("sound-data").textContent);
      const entries = await Promise.all(Object.entries(FILES).map(async ([sample, info]) => {
        try {
          const flac = Uint8Array.from(atob(data[sample]), (char) => char.charCodeAt(0));
          return [sample, await context.decodeAudioData(flac.buffer)];
        } catch (error) {
          throw new Error(info.name + " 파일을 브라우저에서 읽을 수 없습니다.", { cause: error });
        }
      }));
      const player = new SamplePlayer(context, Object.fromEntries(entries));
      engine = new Ensemble(player, observe);
      for (const [key, value] of Object.entries(startupInput)) engine.setInput(key, value);
      setReference();
      origin = context.currentTime;
      engine.start();
      if (document.hidden) engine.pause("hidden");
      setInterval(() => engine.tick(), 15);
      stage.focus({ preventScroll: true });
    } catch (error) {
      if (context && context.state !== "closed") await context.close();
      engine = null;
      const message = element("error");
      message.textContent = error.message;
      message.hidden = false;
      startButton.textContent = "다시 시도";
    } finally {
      startButton.disabled = false;
    }
  }

  function command(name) {
    if (!engine) return;
    let event = { type: name, flight: engine.flight };
    if (name === "tracker") {
      event = engine.holds.has("tracker") ?
        { type: "trackingRestored", snapshot: { preserved: true } } : { type: "trackingLost" };
    }
    if (name === "tracker-reset") {
      event = { type: "trackingRestored", snapshot: { preserved: false, state: engine.state } };
    }
    engine.dispatch([event]);
    renderState();
  }

  function setReference() {
    const value = Number(element("reference").value);
    if (Number.isFinite(value) && value >= 10 && value <= 100) engine?.setAngleReference(value / 100);
  }

  function setControl(key, value) {
    const min = key === "angle" ? -1 : 0;
    startupInput[key] = Math.max(min, Math.min(1, value));
    controls[key].value = Math.round(startupInput[key] * 100);
    engine?.setInput(key, startupInput[key]);
  }

  function renderState() {
    const paused = Boolean(engine?.holds.size);
    const trackerLost = Boolean(engine?.holds.has("tracker"));
    const manual = Boolean(engine?.holds.has("manual"));
    const state = engine?.state ?? "idle";
    const label = trackerLost ? "추적 끊김" : paused ? "일시 정지" : labels[state];
    if (previousStatus !== label) {
      element("status").textContent = label;
      previousStatus = label;
    }
    stage.dataset.state = paused ? "paused" : state;
    element("stage-hint").textContent = trackerLost ? "T로 추적 복구" : paused ? "" : hints[state];
    if (engine) startButton.textContent = manual ? "합주 재개" : "일시 정지";
    element("throw").disabled = !engine?.playing;
    element("fall").disabled = paused || state !== "airborne";
    element("recover").disabled = paused || state !== "fallen";
    element("tracker").disabled = !engine;
    element("tracker").firstChild.nodeValue = trackerLost ? "추적 복구 " : "추적 끊기 ";
    element("tracker-reset").disabled = !trackerLost;
  }

  function frame(now) {
    const dt = Math.min((now - frameAt) / 1000, 0.04);
    frameAt = now;
    for (const code of held) {
      const [key, direction] = moves[code];
      setControl(key, startupInput[key] + direction * dt * (key === "angle" ? 1.6 : 0.95));
    }
    const active = Boolean(engine?.playing);
    const state = engine?.state ?? "idle";
    const plateHeight = 65 - startupInput.y * 28;
    const flightHeight = state === "airborne" ? Math.min(117, stage.clientHeight * plateHeight / 100 - 72) : 0;
    const lift = state === "airborne" ? -flightHeight * Math.sin(Math.PI * engine.flightProgress) :
      state === "fallen" ? 50 : 0;
    if (active || (state === "airborne" && !engine.holds.size)) {
      spin = (spin + dt * (4 + startupInput.rotation * 11)) % (2 * Math.PI);
    }
    shape.style.setProperty("--px", (17 + startupInput.x * 66) + "%");
    shape.style.setProperty("--py", plateHeight + "%");
    shape.style.setProperty("--lift", lift + "px");
    shape.style.setProperty("--stick-tilt", ((engine?.smoothed.angle ?? startupInput.angle) * 17) + "deg");
    shape.style.setProperty("--spin-x", Math.cos(spin) * 13 + "px");
    shape.style.setProperty("--spin-y", Math.sin(spin) * 4 + "px");
    const beatLit = active && context.currentTime - anchorTime < 0.30;
    beats.forEach((beat, index) => beat.classList.toggle("active", beatLit && index + 1 === flashBeat));
    families.forEach((family) => family.classList.toggle("active", active && (litUntil.get(family.dataset.family) ?? 0) > now));
    outputs.x.value = densityName[engine?.currentDensity() ?? (startupInput.x < 1 / 3 ? 0 : startupInput.x > 2 / 3 ? 2 : 1)];
    outputs.y.value = startupInput.y < 0.46 ? "장구와 북" : startupInput.y > 0.54 ? "꽹과리와 징" : "균등";
    outputs.rotation.value = Math.round(engine?.bpm ?? tempoFor(startupInput.rotation)) + " BPM";
    outputs.angle.value = engine?.strong ? "강" : "약";
    renderState();
    requestAnimationFrame(frame);
  }

  startButton.addEventListener("click", () => {
    if (!engine) return start();
    if (engine.holds.has("manual")) {
      engine.resume("manual");
      stage.focus({ preventScroll: true });
    } else {
      engine.pause("manual");
    }
  });
  for (const key of Object.keys(controls)) {
    controls[key].addEventListener("input", () => setControl(key, Number(controls[key].value) / 100));
  }
  for (const name of [...Object.values(hotkeys), "tracker-reset"]) {
    element(name).addEventListener("click", () => command(name));
  }
  element("reference").addEventListener("change", setReference);
  element("listen").addEventListener("click", (event) => {
    const button = event.currentTarget;
    const hidden = stage.classList.toggle("listen");
    button.setAttribute("aria-pressed", String(hidden));
    button.textContent = hidden ? "시각 반응 보이기" : "시각 반응 숨기기";
  });
  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.target.matches("input, select, textarea, [contenteditable]")) return;
    if (event.code === "Space" && event.target.matches("button, summary, a")) return;
    if (event.code === "Tab" || (!moves[event.code] && !hotkeys[event.code])) return;
    event.preventDefault();
    if (event.repeat) return;
    if (moves[event.code]) {
      const [key, direction] = moves[event.code];
      setControl(key, startupInput[key] + direction * 0.035);
      held.add(event.code);
    } else {
      command(hotkeys[event.code]);
    }
  });
  document.addEventListener("keyup", (event) => held.delete(event.code));
  window.addEventListener("blur", () => held.clear());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      held.clear();
      engine?.pause("hidden");
    } else {
      engine?.resume("hidden");
    }
  });
  requestAnimationFrame(frame);
})();
