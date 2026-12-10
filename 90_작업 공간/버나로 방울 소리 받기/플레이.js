const canvas = document.querySelector("#stage");
const ctx = canvas.getContext("2d");
const cover = document.querySelector("#cover");
const startButton = document.querySelector("#start");
const audioStatus = document.querySelector("#audio-status");
const soundKind = document.querySelector("#sound-kind");
const dropSettings = document.querySelector("#drop-settings");
const dropStatus = document.querySelector("#drop-status");
const width = canvas.width;
const height = canvas.height;

const gapFields = Array.from(dropSettings.querySelectorAll("[data-gap]"), (fieldset) => ({
  kind: fieldset.dataset.gap,
  label: fieldset.querySelector("legend").textContent,
  minimum: fieldset.querySelector("input[name$='-min']"),
  maximum: fieldset.querySelector("input[name$='-max']"),
}));
let gapRanges = readGapRanges();

const cast = {
  궁: { color: "#c47a55", endings: [[["상", 180], ["각", 520]], [["치", 310], ["상", 490]]] },
  상: { color: "#c6a256", endings: [[["궁", 170], ["상", 410]], [["각", 290], ["우", 550]]] },
  각: { color: "#91ae75", endings: [[["상", 220], ["궁", 540]], [["치", 160], ["각", 370]]] },
  치: { color: "#76a8b0", endings: [[["우", 190], ["각", 450]], [["각", 310], ["궁", 500]]] },
  우: { color: "#af8fb1", endings: [[["치", 300], ["상", 550]], [["각", 160], ["치", 460]]] },
};
const performers = new Map();
const activeSounds = new Map();
const reactionTime = 440;

const notes = Array.from(document.querySelectorAll(".notes li"), (item, index) => {
  const label = item.textContent;
  const stem = `0${index + 1} ${label}`;
  const { color, endings } = cast[label];
  const firstBeat = [label, 0];
  performers.set(label, { x: 152 + 244 * index, color, reactedAt: -Infinity });
  return {
    label,
    item,
    single: loadSample(`음원/${stem}.wav`, [firstBeat]),
    melodies: endings.map((ending, index) => (
      loadSample(`음원/멜로디/${stem} ${index + 1}.wav`, [firstBeat, ...ending])
    )),
  };
});

function loadSample(path, beats) {
  const voice = new Audio(path);
  voice.preload = "auto";
  return { voices: [voice], beats };
}

const ring = { x: width / 2, y: 558, rx: 77, ry: 43, speed: 520 };
const throwSettings = { chargeTime: 0.65, minRise: 104, maxRise: 350, gravity: 1350 };
const bellBounds = { halfWidth: 50, top: 52, bottom: 38 };
const bellOutline = [
  [-50, 2], [-46, -13], [-34, -25], [-15, -32], [-13, -44], [-8, -50], [0, -52],
  [8, -50], [13, -44], [15, -32], [34, -25], [46, -13], [50, 2], [47, 17],
  [36, 29], [20, 36], [0, 38], [-20, 36], [-36, 29], [-47, 17],
];
const dropGroups = [
  [640], [372, 644], [860], [1032], [864, 592],
  [376], [224, 496], [676], [868], [1044, 772],
];
const bells = [];
const ripples = [];
let currentNote = null;
let nextGroup = 0;
let nextInGroup = 0;
let nextDrop = 0.12;
let activeGap = null;
let lastFrame = 0;
let charge = null;
let flight = null;

const held = new Set();
const movementKeys = new Set([
  "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyA", "KeyD", "KeyW", "KeyS",
]);
const moving = (arrow, letter) => Number(held.has(arrow) || held.has(letter));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const randomBetween = (min, max) => min + Math.random() * (max - min);

window.addEventListener("keydown", (event) => {
  if (!cover.hidden || dropSettings.contains(event.target)) return;
  if (event.code === "Space") {
    event.preventDefault();
    if (!event.repeat && !flight) charge = 0;
  } else if (movementKeys.has(event.code)) {
    event.preventDefault();
    held.add(event.code);
  }
});
window.addEventListener("keyup", (event) => {
  held.delete(event.code);
  if (cover.hidden && event.code === "Space" && !dropSettings.contains(event.target)) {
    event.preventDefault();
    if (charge !== null) releaseThrow();
  }
});

function clearInput() {
  held.clear();
  charge = null;
}

window.addEventListener("blur", clearInput);
document.addEventListener("visibilitychange", clearInput);
dropSettings.addEventListener("focusin", clearInput);
dropSettings.addEventListener("input", () => {
  dropStatus.textContent = "";
});
dropSettings.addEventListener("submit", (event) => {
  event.preventDefault();
  const updated = readGapRanges();
  const reversed = gapFields.find(({ kind }) => updated[kind].min > updated[kind].max);
  if (reversed) {
    dropStatus.textContent = `${reversed.label}의 최댓값을 최솟값 이상으로 입력하세요.`;
    reversed.maximum.focus();
    return;
  }

  const oldRanges = gapRanges;
  gapRanges = updated;
  if (activeGap) {
    const { kind, duration } = activeGap;
    if (oldRanges[kind].min !== updated[kind].min || oldRanges[kind].max !== updated[kind].max) {
      nextDrop -= duration;
      scheduleGap(kind);
      nextDrop = Math.max(0, nextDrop);
    }
  }
  dropStatus.textContent = "적용했어요.";
  if (cover.hidden) canvas.focus({ preventScroll: true });
});

function readGapRanges() {
  return Object.fromEntries(gapFields.map(({ kind, minimum, maximum }) => [
    kind, { min: minimum.valueAsNumber, max: maximum.valueAsNumber },
  ]));
}

startButton.addEventListener("click", () => {
  cover.hidden = true;
  canvas.focus({ preventScroll: true });
  lastFrame = performance.now();
  requestAnimationFrame(frame);
}, { once: true });

function frame(now) {
  let elapsed = Math.max(0, Math.min((now - lastFrame) / 1000, 0.05));
  lastFrame = now;

  while (elapsed > 0) {
    const step = Math.min(elapsed, 1 / 120);
    update(step);
    elapsed -= step;
  }

  updatePerformers(now);
  draw(now);
  requestAnimationFrame(frame);
}

function update(dt) {
  updateRing(dt);

  nextDrop -= dt;
  if (nextDrop <= 0) dropBell();

  for (let index = bells.length - 1; index >= 0; index -= 1) {
    const bell = bells[index];
    bell.y += 214 * dt;
    if (touchesRing(bell)) {
      strike(bell);
      bells.splice(index, 1);
    } else if (bell.y > height + bellBounds.top) {
      bells.splice(index, 1);
    }
  }

  for (let index = ripples.length - 1; index >= 0; index -= 1) {
    ripples[index].age += dt;
    if (ripples[index].age >= 0.5) ripples.splice(index, 1);
  }
}

function throwRise() {
  const { minRise, maxRise, chargeTime } = throwSettings;
  const rise = minRise + (maxRise - minRise) * (charge / chargeTime);
  return Math.min(rise, ring.y - ring.ry);
}

function releaseThrow() {
  const rise = throwRise();
  charge = null;
  if (rise < 1) return;
  const speed = Math.sqrt(2 * throwSettings.gravity * rise);
  flight = { originY: ring.y, elapsed: 0, speed, melodyPlayed: false };
}

function updateRing(dt) {
  if (flight) {
    flight.elapsed += dt;
    const rise = (flight.speed - throwSettings.gravity * flight.elapsed / 2) * flight.elapsed;
    ring.y = clamp(flight.originY - rise, ring.ry, flight.originY);
    if (rise <= 0) flight = null;
    return;
  }

  if (charge !== null) charge = Math.min(charge + dt, throwSettings.chargeTime);
  const dx = moving("ArrowRight", "KeyD") - moving("ArrowLeft", "KeyA");
  const dy = moving("ArrowDown", "KeyS") - moving("ArrowUp", "KeyW");
  const distance = ring.speed * dt / (Math.hypot(dx, dy) || 1);
  ring.x = clamp(ring.x + dx * distance, ring.rx, width - ring.rx);
  ring.y = clamp(ring.y + dy * distance, ring.ry, height - ring.ry);
}

function dropBell() {
  const group = dropGroups[nextGroup];
  bells.push({
    x: group[nextInGroup],
    y: -bellBounds.bottom - 1,
    note: notes[Math.floor(Math.random() * notes.length)],
  });
  nextInGroup += 1;
  if (nextInGroup < group.length) {
    scheduleGap("pair");
    return;
  }

  scheduleGap(group.length === 1 ? "single" : "rest");
  nextGroup = (nextGroup + 1) % dropGroups.length;
  nextInGroup = 0;
}

function scheduleGap(kind) {
  const { min, max } = gapRanges[kind];
  const duration = randomBetween(min, max);
  nextDrop += duration;
  activeGap = { kind, duration };
}

function touchesRing(bell) {
  const offsetX = bell.x - ring.x;
  const offsetY = bell.y - ring.y;
  if (Math.abs(offsetX) > ring.rx + bellBounds.halfWidth) return false;
  if (offsetY > ring.ry + bellBounds.top || offsetY < -ring.ry - bellBounds.bottom) return false;

  // Scale the bell polygon into coordinates where the ring is a unit circle.
  let centerInside = false;
  for (let index = 0; index < bellOutline.length; index += 1) {
    const from = bellOutline[index];
    const to = bellOutline[(index + 1) % bellOutline.length];
    const ax = (offsetX + from[0]) / ring.rx;
    const ay = (offsetY + from[1]) / ring.ry;
    const bx = (offsetX + to[0]) / ring.rx;
    const by = (offsetY + to[1]) / ring.ry;
    const dx = bx - ax;
    const dy = by - ay;
    const closest = clamp(-(ax * dx + ay * dy) / (dx * dx + dy * dy), 0, 1);
    if (Math.hypot(ax + dx * closest, ay + dy * closest) <= 1) return true;
    if ((ay > 0) !== (by > 0) && ax - ay * dx / dy > 0) centerInside = !centerInside;
  }
  return centerInside;
}

function strike(bell) {
  currentNote?.item.classList.remove("active");
  currentNote?.item.removeAttribute("aria-current");
  currentNote = bell.note;
  currentNote.item.classList.add("active");
  currentNote.item.setAttribute("aria-current", "true");

  const melody = Boolean(flight && !flight.melodyPlayed && flight.elapsed * throwSettings.gravity < flight.speed);
  let sample = currentNote.single;
  if (melody) {
    flight.melodyPlayed = true;
    const variants = currentNote.melodies;
    sample = variants[Math.floor(Math.random() * variants.length)];
  }
  soundKind.textContent = melody ? "멜로디" : "한 음";
  soundKind.classList.toggle("melody", melody);
  ripples.push({ x: ring.x, y: ring.y, label: currentNote.label, age: 0, melody });

  // Allow a quick repeat of the same note to ring without cutting off the first strike.
  let voice = sample.voices.find((audio) => audio.paused || audio.ended);
  if (!voice) {
    voice = sample.voices[0].cloneNode();
    sample.voices.push(voice);
  }
  activeSounds.delete(voice);
  voice.currentTime = 0;
  voice.play().then(() => {
    activeSounds.set(voice, { beats: sample.beats, next: 0 });
    audioStatus.textContent = "";
  }).catch(() => {
    audioStatus.textContent = `${bell.note.label} 음원을 재생할 수 없습니다.`;
  });
}

function updatePerformers(now) {
  for (const [voice, sound] of activeSounds) {
    const time = voice.currentTime * 1000;
    while (sound.next < sound.beats.length) {
      const [label, beatTime] = sound.beats[sound.next];
      if (time < beatTime) break;
      const lag = time - beatTime;
      if (lag < reactionTime) {
        const performer = performers.get(label);
        performer.reactedAt = Math.max(performer.reactedAt, now - lag);
      }
      sound.next += 1;
    }
    if (voice.ended || sound.next === sound.beats.length) activeSounds.delete(voice);
  }
}

const backdrop = document.createElement("canvas");
backdrop.width = width;
backdrop.height = height;
const background = backdrop.getContext("2d");

function paintBackdrop() {
  const gradient = background.createRadialGradient(640, 185, 30, 640, 225, 775);
  gradient.addColorStop(0, "#3b5042");
  gradient.addColorStop(0.58, "#263a32");
  gradient.addColorStop(1, "#14241f");
  background.fillStyle = gradient;
  background.fillRect(0, 0, width, height);

  background.strokeStyle = "#adbe9d17";
  background.setLineDash([3, 10]);
  for (const x of dropGroups.flat()) {
    background.beginPath();
    background.moveTo(x, 49);
    background.lineTo(x, height - 49);
    background.stroke();
  }
  background.setLineDash([]);

  background.strokeStyle = "#aab29b50";
  background.strokeRect(23.5, 23.5, width - 47, height - 47);
  background.strokeStyle = "#d9bd8f99";
  background.lineWidth = 2;
  for (const x of [24, width - 24]) {
    for (const y of [24, height - 24]) {
      background.beginPath();
      background.moveTo(x, y + (y < height / 2 ? 26 : -26));
      background.lineTo(x, y);
      background.lineTo(x + (x < width / 2 ? 32 : -32), y);
      background.stroke();
    }
  }
}

function ellipse(x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
}

function drawThrowGuide() {
  if (flight) {
    ctx.save();
    ctx.strokeStyle = "#edc99773";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ellipse(ring.x, flight.originY, ring.rx, ring.ry);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (charge === null || ring.y - ring.ry < 1) return;
  const top = ring.y - throwRise();
  ctx.save();
  ctx.strokeStyle = "#f0cc91bb";
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 8]);
  ctx.beginPath();
  ctx.moveTo(ring.x, ring.y - ring.ry);
  ctx.lineTo(ring.x, top);
  ctx.stroke();
  ctx.setLineDash([]);
  ellipse(ring.x, top, 10, 6);
  ctx.fillStyle = "#f0cc91";
  ctx.fill();
  ctx.restore();
}

function drawRing() {
  ctx.save();
  ctx.translate(ring.x, ring.y);
  ctx.shadowColor = "#080e0caa";
  ctx.shadowBlur = 19;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = "#703b2a";
  ellipse(0, 3, ring.rx, ring.ry - 3);
  ctx.fill();
  ctx.shadowColor = "transparent";

  const rim = ctx.createLinearGradient(0, -43, 0, 40);
  rim.addColorStop(0, "#cc6749");
  rim.addColorStop(1, "#8d382c");
  ctx.fillStyle = rim;
  ellipse(0, 0, ring.rx, ring.ry);
  ctx.fill();
  ctx.strokeStyle = "#f0ad84";
  ctx.lineWidth = 1.3;
  ctx.stroke();

  const wood = ctx.createRadialGradient(-25, -20, 2, 0, 0, 72);
  wood.addColorStop(0, "#fae3ad");
  wood.addColorStop(1, "#bc8756");
  ctx.fillStyle = wood;
  ellipse(0, -1, 68, 35);
  ctx.fill();
  ctx.strokeStyle = "#753729";
  ctx.stroke();

  ctx.save();
  ctx.clip();
  ctx.strokeStyle = "#80543d3e";
  ctx.lineWidth = 1;
  for (let y = -28; y <= 30; y += 7) {
    ctx.beginPath();
    ctx.moveTo(-72, y + 3);
    ctx.bezierCurveTo(-28, y - 10, 23, y + 8, 73, y - 3);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = "#8d5b3b99";
  ellipse(0, -1, 56, 28);
  ctx.stroke();
  ellipse(0, -1, 15, 8);
  ctx.stroke();
  ctx.restore();
}

const font = '"Malgun Gothic", "맑은 고딕", "Apple SD Gothic Neo", sans-serif';

function fillPolygon(points, color) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function drawPerformers(now) {
  for (const [label, performer] of performers) {
    const age = clamp((now - performer.reactedAt) / reactionTime, 0, 1);
    const pulse = 1 - age;
    const sway = Math.sin(2 * Math.PI * age) * pulse;
    ctx.save();
    ctx.translate(performer.x, 154);
    ctx.globalAlpha = 0.46;
    ellipse(0, 49, 40, 7);
    ctx.fillStyle = "#15251e";
    ctx.fill();

    ctx.save();
    ctx.globalAlpha = 0.62 + 0.33 * pulse;
    ctx.translate(0, -9 * pulse);
    ctx.rotate(0.13 * sway);
    ctx.scale(1 + 0.23 * pulse, 1 + 0.23 * pulse);

    // The silhouette is assembled from a jeogori, trousers, sash, and round hat.
    fillPolygon([[-21, 11], [21, 11], [29, 43], [9, 46], [0, 37], [-9, 46], [-29, 43]], "#b8b99c");
    fillPolygon([[-31, 44], [-9, 42], [-9, 49], [-33, 49]], "#293931");
    fillPolygon([[9, 42], [31, 44], [33, 49], [9, 49]], "#293931");
    const handY = 14 - 32 * pulse;
    ctx.strokeStyle = "#c9c9ac";
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-17, -20);
    ctx.lineTo(-34, handY);
    ctx.moveTo(17, -20);
    ctx.lineTo(34, handY);
    ctx.stroke();
    ctx.fillStyle = "#d7ac83";
    ellipse(-34, handY, 5, 5);
    ctx.fill();
    ellipse(34, handY, 5, 5);
    ctx.fill();

    fillPolygon([[-19, -26], [19, -26], [24, 13], [-24, 13]], "#dddbc0");
    fillPolygon([[8, -26], [18, -23], [-11, 13], [-23, 13]], performer.color);
    fillPolygon([[-12, -25], [1, -12], [12, -25], [7, -29], [1, -23], [-7, -29]], "#f5e8cb");

    ellipse(0, -42, 18, 18);
    ctx.fillStyle = "#d7ac83";
    ctx.fill();
    ellipse(0, -61, 19, 12);
    ctx.fillStyle = "#25342e";
    ctx.fill();
    ellipse(0, -55, 25, 5);
    ctx.fill();
    ctx.strokeStyle = "#e7d3a7";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-15, -59);
    ctx.lineTo(15, -59);
    ctx.stroke();
    ctx.strokeStyle = performer.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -71);
    ctx.quadraticCurveTo(15, -88, 37, -71 - 8 * pulse);
    ctx.stroke();

    ctx.fillStyle = "#36352a";
    ellipse(-6, -41, 1.8, 1.8);
    ctx.fill();
    ellipse(6, -41, 1.8, 1.8);
    ctx.fill();
    ctx.restore();

    ctx.globalAlpha = 0.68 + 0.32 * pulse;
    ctx.fillStyle = pulse > 0 ? "#ffe7b3" : "#e0d7b9";
    ctx.font = `700 24px ${font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 0, 71);
    ctx.restore();
  }
}

function drawBell(bell) {
  ctx.save();
  ctx.translate(bell.x, bell.y);
  ctx.beginPath();
  ctx.moveTo(...bellOutline[0]);
  for (const point of bellOutline.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  const fill = ctx.createRadialGradient(-19, -20, 2, 6, 11, 56);
  fill.addColorStop(0, "#e6c88e");
  fill.addColorStop(0.55, "#ae864f");
  fill.addColorStop(0.82, "#776245");
  fill.addColorStop(1, "#485047");
  ctx.fillStyle = fill;
  ctx.shadowColor = "#0d1714c0";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 5;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 1.7;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#e0b981";
  ctx.stroke();

  ellipse(0, -41, 6, 6);
  ctx.fillStyle = "#25352e";
  ctx.fill();
  ctx.strokeStyle = "#e0b981";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-41, 9);
  ctx.bezierCurveTo(-23, 22, 23, 22, 41, 9);
  ctx.strokeStyle = "#e6bc7e";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-39, 15);
  ctx.bezierCurveTo(-20, 24, 20, 24, 39, 15);
  ctx.bezierCurveTo(29, 32, -29, 32, -39, 15);
  ctx.fillStyle = "#322720";
  ctx.fill();
  ctx.strokeStyle = "#bd935b";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = "#2b2015";
  ctx.font = `700 30px ${font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(bell.note.label, 0, -9);
  ctx.restore();
}

function drawRipples() {
  for (const ripple of ripples) {
    const progress = ripple.age / 0.5;
    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.strokeStyle = ripple.melody ? "#f9dfa7" : "#f2ce93";
    ctx.lineWidth = 2.5;
    ellipse(ripple.x, ripple.y, ring.rx + 12 + progress * 40, ring.ry + 6 + progress * 24);
    ctx.stroke();
    if (ripple.melody) {
      ellipse(ripple.x, ripple.y, ring.rx + 25 + progress * 40, ring.ry + 13 + progress * 24);
      ctx.stroke();
    }
    ctx.fillStyle = "#fae0af";
    ctx.font = `700 32px ${font}`;
    ctx.textAlign = "center";
    ctx.fillText(ripple.label, ripple.x, ripple.y - 55 - progress * 50);
    ctx.restore();
  }
}

function draw(now = performance.now()) {
  ctx.drawImage(backdrop, 0, 0);
  drawPerformers(now);
  drawThrowGuide();
  drawRing();
  for (const bell of bells) drawBell(bell);
  drawRipples();
}

paintBackdrop();
draw();
