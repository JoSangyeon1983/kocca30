"use strict";

const canvas = document.querySelector("#stage");
const context = canvas.getContext("2d");
const cover = document.querySelector("#cover");
const startButton = document.querySelector("#start");
const coverTitle = document.querySelector("#cover-title");
const coverDetail = document.querySelector("#cover-detail");
const distanceValue = document.querySelector("#distance");
const rpmValue = document.querySelector("#rpm");
const staminaMeter = document.querySelector("#stamina");
const staminaValue = document.querySelector("#stamina-value");
const breath = document.querySelector("#breath");

const width = canvas.width;
const height = canvas.height;
const ground = 531;
const runnerX = width / 2;
const settings = {
  maxRpm: 540,
  maxSpeed: 480,
  accelerate: 320,
  brake: 420,
  safePace: 0.62,
  maxDrain: 22,
  loadRecovery: 17,
  restRecovery: 27,
  resumeStamina: 55,
  jumpSpeed: 505,
  gravity: 1370,
  minFeetY: 166,
  distancePerRi: 240,
};
const obstacles = [
  { kind: "rocks", width: 74, height: 50, gap: 530 },
  { kind: "log", width: 103, height: 48, gap: 590 },
  { kind: "wall", width: 88, height: 66, gap: 350 },
  { kind: "rocks", width: 78, height: 52, gap: 520 },
  { kind: "log", width: 110, height: 53, gap: 620 },
];
const heldKeys = new Set();
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
let lastFrame = 0;
let run = createRun();

function createRun() {
  return {
    phase: "ready",
    rpm: 0,
    speed: 0,
    stamina: 100,
    resting: false,
    distance: 0,
    beonaAngle: 0,
    runner: { feetY: ground, velocityY: 0, stride: 0, jumpFlash: 0 },
    obstacles: [],
    nextObstacle: 0,
    nextObstacleAt: 540,
  };
}

startButton.addEventListener("click", () => {
  if (run.phase === "playing") return;
  run = createRun();
  run.phase = "playing";
  heldKeys.clear();
  cover.hidden = true;
  canvas.focus({ preventScroll: true });
  addObstacles();
  draw();
  lastFrame = performance.now();
  requestAnimationFrame(frame);
});

window.addEventListener("keydown", (event) => {
  if (run.phase !== "playing") return;
  switch (event.code) {
    case "KeyW":
    case "KeyS":
      event.preventDefault();
      heldKeys.add(event.code);
      break;
    case "Space":
      event.preventDefault();
      if (!event.repeat) {
        run.runner.velocityY = -settings.jumpSpeed;
        run.runner.jumpFlash = 0.16;
      }
      break;
  }
});

window.addEventListener("keyup", (event) => heldKeys.delete(event.code));
window.addEventListener("blur", () => heldKeys.clear());
document.addEventListener("visibilitychange", () => heldKeys.clear());

function frame(now) {
  let remaining = clamp((now - lastFrame) / 1000, 0, 0.05);
  lastFrame = now;
  while (remaining > 0 && run.phase === "playing") {
    const step = Math.min(remaining, 1 / 120);
    update(step);
    remaining -= step;
  }
  draw();
  if (run.phase === "playing") requestAnimationFrame(frame);
}

function update(dt) {
  updatePace(dt);
  updateRunner(dt);
  run.distance += run.speed * dt;
  run.beonaAngle = (run.beonaAngle + run.rpm * 6 * dt) % 360;
  addObstacles();
  run.obstacles = run.obstacles.filter((obstacle) => obstacleX(obstacle) + obstacle.width / 2 > -12);
  if (run.obstacles.some(hitObstacle)) finishRun();
}

function updatePace(dt) {
  if (run.resting) {
    run.stamina = Math.min(settings.resumeStamina, run.stamina + settings.restRecovery * dt);
    if (run.stamina >= settings.resumeStamina) run.resting = false;
    return;
  }

  const increase = heldKeys.has("KeyW");
  const decrease = heldKeys.has("KeyS");
  if (increase !== decrease) {
    const rate = increase ? settings.accelerate : -settings.brake;
    run.rpm = clamp(run.rpm + dt * rate, 0, settings.maxRpm);
  }
  const pace = run.rpm / settings.maxRpm;
  run.speed = pace * settings.maxSpeed;
  const drain = settings.maxDrain * (pace - settings.safePace) / (1 - settings.safePace);
  const staminaRate = pace > settings.safePace ? -drain : settings.loadRecovery;
  run.stamina = clamp(run.stamina + staminaRate * dt, 0, 100);

  if (run.stamina === 0) {
    run.rpm = 0;
    run.speed = 0;
    run.resting = true;
  }
}

function updateRunner(dt) {
  const runner = run.runner;
  runner.jumpFlash = Math.max(0, runner.jumpFlash - dt);
  if (runner.feetY < ground || runner.velocityY < 0) {
    runner.velocityY += settings.gravity * dt;
    runner.feetY += runner.velocityY * dt;
    if (runner.feetY <= settings.minFeetY) {
      runner.feetY = settings.minFeetY;
      runner.velocityY = 0;
    } else if (runner.feetY >= ground) {
      runner.feetY = ground;
      runner.velocityY = 0;
    }
  }
  if (runner.feetY === ground && run.speed > 0) {
    runner.stride = (runner.stride + dt * run.speed / 18) % (2 * Math.PI);
  }
}

function addObstacles() {
  while (run.nextObstacleAt < run.distance + width / 2 + 160) {
    const shape = obstacles[run.nextObstacle];
    run.obstacles.push({ ...shape, position: run.nextObstacleAt });
    run.nextObstacle = (run.nextObstacle + 1) % obstacles.length;
    run.nextObstacleAt += shape.gap;
  }
}

const obstacleX = (obstacle) => runnerX + obstacle.position - run.distance;
const distanceText = () => (run.distance / settings.distancePerRi).toFixed(1);

function hitObstacle(obstacle) {
  const horizontalOverlap = Math.abs(obstacleX(obstacle) - runnerX) < (obstacle.width / 2 - 5) + 19;
  return horizontalOverlap && run.runner.feetY - 4 > ground - obstacle.height + 5;
}

function finishRun() {
  run.phase = "finished";
  run.rpm = 0;
  run.speed = 0;
  heldKeys.clear();
  coverTitle.textContent = `${distanceText()}리 달렸어요`;
  coverDetail.textContent = "장애물에 부딪혀 이번 주행이 끝났어요.";
  startButton.textContent = "다시 달리기";
  cover.hidden = false;
  startButton.focus({ preventScroll: true });
}

function ellipse(x, y, rx, ry, color) {
  context.beginPath();
  context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
}

function polygon(points, color) {
  context.beginPath();
  context.moveTo(...points[0]);
  for (let index = 1; index < points.length; index += 1) context.lineTo(...points[index]);
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

function line(points, color, thickness) {
  context.beginPath();
  context.moveTo(...points[0]);
  for (let index = 1; index < points.length; index += 1) context.lineTo(...points[index]);
  context.strokeStyle = color;
  context.lineWidth = thickness;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.stroke();
}

function repeatStrip(period, ratio, drawTile) {
  const offset = (run.distance * ratio) % period;
  for (let left = -offset; left < width; left += period) {
    context.save();
    context.translate(left, 0);
    drawTile();
    context.restore();
  }
}

function ridge(points, color) {
  context.beginPath();
  context.moveTo(0, points[0][1]);
  for (let index = 1; index < points.length - 1; index += 1) {
    const from = points[index];
    const to = points[index + 1];
    context.quadraticCurveTo(from[0], from[1], (from[0] + to[0]) / 2, (from[1] + to[1]) / 2);
  }
  context.lineTo(...points.at(-1));
  context.lineTo(1280, ground);
  context.lineTo(0, ground);
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

function pine(x, y, scale) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  line([[0, 0], [5, -34], [-3, -72], [10, -117]], "#575642", 6);
  line([[1, -64], [-27, -84], [-41, -85]], "#575642", 4);
  line([[3, -45], [27, -58], [49, -62]], "#575642", 4);
  ellipse(-25, -86, 29, 13, "#3f6552");
  ellipse(-7, -110, 24, 15, "#456a54");
  ellipse(16, -120, 25, 13, "#52735b");
  ellipse(34, -64, 30, 11, "#456a54");
  ellipse(21, -79, 22, 8, "#50745a");
  context.restore();
}

function house(x, y, scale) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);
  context.fillStyle = "#ddd4ad";
  context.fillRect(-57, -54, 114, 52);
  context.fillStyle = "#877157";
  context.fillRect(-56, -8, 112, 8);
  context.fillRect(-35, -48, 5, 41);
  context.fillRect(29, -48, 5, 41);
  context.fillStyle = "#56614c";
  context.fillRect(-12, -39, 24, 34);
  context.fillStyle = "#a99267";
  context.fillRect(-1, -39, 2, 34);
  polygon([[-72, -48], [-49, -66], [-27, -81], [29, -81], [57, -62], [74, -48], [57, -50], [-57, -50]], "#6c6248");
  line([[-69, -51], [-40, -53], [37, -53], [70, -51]], "#9e8b59", 2);
  line([[-54, -58], [-24, -61], [24, -61], [53, -58]], "#9b8759", 2);
  line([[-31, -74], [0, -76], [34, -73]], "#aa9564", 2);
  context.restore();
}

const sky = context.createLinearGradient(0, 0, 0, 490);
sky.addColorStop(0, "#cbded3");
sky.addColorStop(1, "#f6deb0");
const road = context.createLinearGradient(0, ground, 0, height);
road.addColorStop(0, "#d6b887");
road.addColorStop(1, "#dfc69c");

function drawLandscape() {
  context.fillStyle = sky;
  context.fillRect(0, 0, width, ground);
  ellipse(974, 131, 59, 59, "#f4c475");

  repeatStrip(1280, 0.09, () => {
    ellipse(224, 116, 112, 8, "#fcf1d796");
    ellipse(313, 106, 77, 6, "#fcf1d788");
    ellipse(839, 195, 132, 7, "#fcf1d796");
    ridge([[0, 337], [109, 342], [254, 221], [395, 317], [560, 180],
      [690, 246], [803, 314], [996, 209], [1144, 311], [1240, 337], [1280, 337]], "#a8b8a4");
  });

  repeatStrip(1280, 0.19, () => {
    ridge([[0, 405], [86, 394], [198, 306], [312, 276], [421, 348],
      [577, 360], [736, 284], [867, 297], [1044, 384], [1200, 396], [1280, 405]], "#839c88");
    ridge([[0, 448], [93, 436], [221, 434], [334, 373], [489, 363],
      [648, 426], [815, 389], [961, 350], [1090, 414], [1180, 443], [1280, 448]], "#6c866c");
  });

  context.fillStyle = "#96a075";
  context.fillRect(0, 493, width, ground - 493);
  repeatStrip(1280, 0.43, () => {
    ellipse(266, 499, 266, 20, "#819167");
    ellipse(901, 502, 365, 17, "#819167");
    pine(146, 502, 0.98);
    pine(206, 503, 0.64);
    house(430, 504, 0.99);
    house(518, 499, 0.69);
    pine(853, 508, 0.96);
    house(1079, 502, 0.85);
  });

  context.fillStyle = "#697a53";
  context.fillRect(0, ground - 3, width, 8);
  context.fillStyle = road;
  context.fillRect(0, ground + 5, width, height - ground - 5);

  repeatStrip(550, 1, () => {
    const tufts = [19, 90, 182, 223, 310, 376, 516];
    for (const x of tufts) {
      line([[x, ground + 2], [x - 4, ground - 5]], "#667950", 2);
      line([[x, ground + 2], [x + 3, ground - 4]], "#829463", 2);
    }
    for (let index = 0; index < 12; index += 1) {
      const x = (index * 83 + 38) % 550;
      const y = ground + 14 + ((index * 27) % 94);
      ellipse(x, y, 2 + index % 4, 1.5, "#aa8a665a");
    }
    line([[17, 597], [91, 595], [123, 596]], "#bc98693e", 2);
    line([[302, 568], [373, 566], [421, 568]], "#bc986960", 2);
    line([[416, 650], [477, 649], [534, 649]], "#bc986945", 2);
  });
}

function drawObstacle(obstacle) {
  context.save();
  context.translate(obstacleX(obstacle), ground);
  const half = obstacle.width / 2;
  const top = -obstacle.height;
  ellipse(0, 2, half + 12, 8, "#745a3e49");
  if (obstacle.kind === "log") {
    const logBody = context.createLinearGradient(0, top, 0, 0);
    logBody.addColorStop(0, "#a27751");
    logBody.addColorStop(1, "#68432c");
    context.fillStyle = logBody;
    context.fillRect(-half + 12, top, obstacle.width - 24, obstacle.height);
    ellipse(-half + 12, top / 2, 12, obstacle.height / 2, "#785139");
    ellipse(half - 12, top / 2, 14, obstacle.height / 2, "#dbad71");
    ellipse(half - 12, top / 2, 9, obstacle.height / 2 - 7, "#ab774c");
    ellipse(half - 12, top / 2, 5, obstacle.height / 2 - 12, "#d6a469");
    line([[-half + 14, top + 12], [half - 23, top + 11]], "#ce9c696f", 2.5);
    line([[-half + 8, -11], [half - 26, -13]], "#573825", 2);
  } else if (obstacle.kind === "wall") {
    polygon([[-half, 0], [-half + 5, top + 16], [-half + 19, top + 3], [half - 17, top],
      [half - 5, top + 13], [half, 0]], "#66634e");
    polygon([[-half + 10, top + 22], [-half + 19, top + 6], [half - 23, top + 5],
      [half - 11, top + 22]], "#908a69");
    line([[-half + 8, top + 26], [half - 7, top + 26]], "#a7a084", 2);
    line([[-half + 4, top + 43], [half - 4, top + 44]], "#a7a084", 2);
    line([[-13, top + 15], [-15, top + 25], [11, top + 43], [9, -2]], "#4d5143", 2);
  } else {
    polygon([[-half, 0], [-half + 7, -22], [-17, -28], [-4, top], [23, top + 7],
      [half - 2, -21], [half, 0]], "#625e4b");
    polygon([[-21, -9], [-7, top + 5], [17, top + 8], [24, -17], [8, -6]], "#817c60");
    polygon([[-half + 4, -3], [-half + 11, -18], [-18, -22], [-12, -4]], "#9a8d6a");
    polygon([[13, -2], [24, -20], [half - 5, -13], [half - 4, -3]], "#91866b");
  }
  context.restore();
}

function drawRunner() {
  const runner = run.runner;
  const altitude = ground - runner.feetY;
  const running = run.speed > 0 && altitude < 1;
  const airborne = altitude > 0 || runner.jumpFlash > 0;
  const stride = running ? Math.sin(runner.stride) : 0;
  const opposite = running ? Math.sin(runner.stride + Math.PI) : 0;
  const breathing = run.resting && !airborne;

  ellipse(runnerX, ground + 2, Math.max(19, 32 - altitude * 0.05), 6, "#765c4160");
  context.save();
  context.translate(runnerX, runner.feetY - Math.abs(stride) * 2);

  const hip = [0, -48];
  const backFoot = airborne ? [-13, -8] : [opposite * 29 - 5, -2 - Math.max(0, -opposite) * 13];
  const frontFoot = airborne ? [21, -19] : [stride * 29 + 5, -2 - Math.max(0, -stride) * 13];
  line([hip, [(backFoot[0] + hip[0]) / 2 - 8, -23], backFoot], "#56646a", 11);
  line([backFoot, [backFoot[0] + 10, backFoot[1]]], "#32372e", 8);
  line([hip, [(frontFoot[0] + hip[0]) / 2 + 8, -25], frontFoot], "#e2d5b6", 12);
  line([frontFoot, [frontFoot[0] + 11, frontFoot[1]]], "#30342b", 8);

  const lean = breathing ? 13 : running ? 7 : 3;
  const rearArm = airborne ? [-17, -92] : [opposite * 18 - 10, breathing ? -37 : -62];
  line([[lean, -87], [rearArm[0] - 7, -71], rearArm], "#3c606d", 12);
  ellipse(...rearArm, 5, 5, "#c89368");
  polygon([[-14 + lean, -96], [14 + lean, -91], [23, -54], [14, -43],
    [-21, -45], [-18 + lean, -68]], "#9bb5b7");
  polygon([[lean + 1, -94], [lean + 12, -89], [-6, -59], [-12, -59]], "#e7e1c7");
  line([[-14, -56], [13, -54]], "#566e70", 3);

  const frontArm = airborne ? [29, -84] : [stride * 19 + 12, breathing ? -36 : -63];
  line([[lean + 8, -87], [frontArm[0] - 10, -69], frontArm], "#7f9da4", 12);
  ellipse(...frontArm, 5, 5, "#ca9770");

  const headX = lean + 4;
  const headY = breathing ? -98 : -110;
  ellipse(headX, headY, 15, 17, "#d6a883");
  polygon([[headX + 13, headY - 2], [headX + 21, headY + 3], [headX + 13, headY + 6]], "#d6a883");
  ellipse(headX + 8, headY - 3, 1.9, 2, "#32362a");
  line([[headX - 4, headY + 6], [headX - 5, headY + 14], [headX + 2, headY + 18]], "#745641", 2);
  line([[headX - 18, headY - 14], [headX - 23, headY + 1], [headX - 14, headY + 15]], "#30372f", 2);
  polygon([[headX - 17, headY - 14], [headX - 12, headY - 39], [headX + 9, headY - 39],
    [headX + 16, headY - 14]], "#313c35");
  line([[headX - 9, headY - 36], [headX + 7, headY - 36]], "#697369", 2);
  ellipse(headX - 2, headY - 14, 31, 5, "#27322c");

  context.restore();
}

function drawBeona() {
  const x = width / 2;
  const y = 604;
  const radius = 87;

  ellipse(x - 8, y + 85, 37, 6, "#765c4150");
  line([[x, y + 10], [x - 8, y + 83]], "#704e38", 11);
  line([[x - 2, y + 12], [x - 10, y + 81]], "#ae7b52", 3);
  ellipse(x, y + 9, radius, radius * 0.48, "#733e32");

  context.save();
  context.translate(x, y);
  context.scale(1, 0.48);
  ellipse(0, 0, radius, radius, "#9d4c37");
  ellipse(0, 0, 80, 80, "#f0cf91");
  ellipse(0, 0, 70, 70, "#a56c43");
  ellipse(0, 0, 66, 66, "#dfb57a");

  context.rotate(run.beonaAngle * (Math.PI / 180));
  context.beginPath();
  context.arc(0, 0, 75, -0.35, 1.42);
  context.strokeStyle = "#a44734";
  context.lineWidth = 8;
  context.lineCap = "round";
  context.stroke();
  ellipse(48, 0, 8, 8, "#9f432f");
  ellipse(-35, -30, 6, 6, "#326255");
  ellipse(0, 0, 15, 15, "#ab7748");
  ellipse(0, 0, 10, 10, "#f6d297");
  context.restore();
}

function updateHUD() {
  distanceValue.textContent = distanceText();
  rpmValue.textContent = String(Math.round(run.rpm));
  staminaMeter.value = run.stamina;
  staminaMeter.classList.toggle("low", run.stamina <= 25);
  staminaValue.textContent = `${Math.ceil(run.stamina)}%`;
  breath.hidden = !run.resting || run.phase === "finished";
}

function draw() {
  drawLandscape();
  for (const obstacle of run.obstacles) drawObstacle(obstacle);
  drawRunner();
  drawBeona();
  updateHUD();
}

addObstacles();
draw();
