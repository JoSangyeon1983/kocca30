"""Render the four Om-tal clay animation shots and the 8-second review cut."""

from argparse import ArgumentParser
from functools import lru_cache
from pathlib import Path
import json
import math
import subprocess
import tempfile
import wave

import cv2 as cv
import numpy as np


ROOT = Path(__file__).resolve().parents[2]
FRAMES = ROOT / "06_자산/이미지/덧뵈기/클레이 스톱모션/옴탈 잡아채기 테스트"
OUTPUT = ROOT / "08_산출물/덧뵈기/옴탈 잡아채기 스톱모션 테스트"
SHOTS = [
    ("01 춤", "01 춤과 시선", 2),
    ("02 잡기", "02 모자챙 잡기", 1),
    ("03 변환", "03 인형 전환과 엽전 낙하", 4),
    ("04 엽전", "04 엽전 정지", 1),
]
MASTER = "옴탈 잡아채기 스톱모션 테스트 8초"
FRAME_SIZE = (1920, 1080)
FPS = 24
RATE = 48000
SCALE = 1920 / 1672
cv.setNumThreads(3)


def xy(point):
    return tuple(round(v * SCALE) for v in point)


@lru_cache(maxsize=8)
def still(number, end=False):
    path = FRAMES / (SHOTS[number][0] + (" 끝.png" if end else " 시작.png"))
    image = cv.imdecode(np.fromfile(path, dtype="uint8"), cv.IMREAD_COLOR)
    if image is None or image.shape[:2] != FRAME_SIZE[::-1]:
        raise ValueError(f"Invalid input frame: {path}")
    return image


def clamp(value):
    return np.clip(value, 0, 1)


def ease(value):
    value = clamp(value)
    return value * value * (3 - 2 * value)


def pulse(t, beat, width):
    return max(0.0, 1.0 - abs(t - beat) / width)


def grid(width, height):
    x, y = np.meshgrid(np.arange(width, dtype=np.float32), np.arange(height, dtype=np.float32))
    return x, y


def local_warp(image, box, offsets):
    left, top = xy(box[:2])
    right, bottom = xy(box[2:])
    region = image[top:bottom, left:right]
    xx, yy = grid(right - left, bottom - top)
    u = xx / max(1, right - left - 1)
    v = yy / max(1, bottom - top - 1)
    dx, dy = offsets(u, v)
    fade = ease(np.minimum.reduce([u, 1 - u, v, 1 - v]) / 0.14)
    result = image.copy()
    result[top:bottom, left:right] = cv.remap(
        region, (xx - SCALE * dx * fade).astype("float32"),
        (yy - SCALE * dy * fade).astype("float32"), cv.INTER_CUBIC,
        borderMode=cv.BORDER_REFLECT101,
    )
    return result


@lru_cache(maxsize=1)
def head_flow():
    a, b = [image[xy((0, 125))[1]:xy((0, 355))[1], xy((680, 0))[0]:xy((993, 0))[0]]
            for image in (still(0), still(0, True))]
    flow = cv.DISOpticalFlow_create(cv.DISOPTICAL_FLOW_PRESET_MEDIUM)
    flow.setFinestScale(0)
    gray_a, gray_b = [cv.cvtColor(image, cv.COLOR_BGR2GRAY) for image in (a, b)]
    return flow.calc(gray_a, gray_b, None), flow.calc(gray_b, gray_a, None)


def turn_head(value):
    a = still(0)
    b = still(0, True)
    if value < 0.01:
        return a
    if value > 0.99:
        return b
    left, top = xy((680, 125))
    right, bottom = xy((993, 355))
    fwd, rev = head_flow()
    x, y = grid(right - left, bottom - top)
    a_rot = cv.remap(a[top:bottom, left:right], (x - fwd[:, :, 0] * value).astype("float32"),
                     (y - fwd[:, :, 1] * value).astype("float32"), cv.INTER_CUBIC,
                     borderMode=cv.BORDER_REFLECT101)
    b_rot = cv.remap(b[top:bottom, left:right], (x - rev[:, :, 0] * (1 - value)).astype("float32"),
                     (y - rev[:, :, 1] * (1 - value)).astype("float32"), cv.INTER_CUBIC,
                     borderMode=cv.BORDER_REFLECT101)
    result = cv.addWeighted(a, 1 - value, b, value, 0)
    result[top:bottom, left:right] = cv.addWeighted(a_rot, 1 - value, b_rot, value, 0)
    return result


def dance(t):
    base = turn_head(ease((t - 1.33) / 0.51))
    steps = (
        (pulse(t, 0.31, 0.28), (670, 539, 820, 850), -20.0),
        (pulse(t, 0.92, 0.31), (827, 542, 985, 850), 20.0),
    )
    for amount, box, sign in steps:
        if amount > 0:
            base = local_warp(base, box, lambda u, v: (
                sign * amount * v, -39.0 * amount * np.exp(-12 * (v - 0.71) ** 2)
            ))
    sway = 13.0 * (pulse(t, 0.42, 0.37) - pulse(t, 1.05, 0.36))
    if sway:
        base = local_warp(base, (575, 190, 1090, 650), lambda u, v: (
            sway * np.sin(np.pi * v), -abs(sway) * 0.20 * np.sin(np.pi * u)
        ))
    return base


def polygon_mask(points, size=FRAME_SIZE):
    alpha = np.zeros(size[::-1], dtype="uint8")
    cv.fillPoly(alpha, [np.array([xy(point) for point in points], dtype=np.int32)], 255)
    return alpha


def mask_cut(image, points, padding, core):
    region = polygon_mask(points)
    x, y, width, height = cv.boundingRect(region)
    margin = 2 * padding + 7
    left, top = max(0, x - margin), max(0, y - margin)
    right, bottom = min(FRAME_SIZE[0], x + width + margin), min(FRAME_SIZE[1], y + height + margin)
    region = region[top:bottom, left:right]
    dilation = cv.dilate(region, cv.getStructuringElement(cv.MORPH_ELLIPSE, (padding, padding)))
    inner = cv.erode(region, cv.getStructuringElement(cv.MORPH_ELLIPSE, (core, core)))
    labels = np.full(region.shape, cv.GC_BGD, dtype="uint8")
    labels[dilation != 0] = cv.GC_PR_BGD
    labels[region != 0] = cv.GC_PR_FGD
    labels[inner != 0] = cv.GC_FGD
    cv.grabCut(image[top:bottom, left:right].copy(), labels, None,
               np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64), 3, cv.GC_INIT_WITH_MASK)
    part = np.where(labels % 2, 255, 0).astype("uint8")
    part = cv.morphologyEx(part, cv.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    alpha = np.zeros(FRAME_SIZE[::-1], dtype="uint8")
    alpha[top:bottom, left:right] = part
    return alpha


def masked_sprite(image, alpha):
    left, top, width, height = cv.boundingRect(alpha)
    bounds = np.s_[top:top + height, left:left + width]
    return np.dstack((image[bounds], cv.GaussianBlur(alpha[bounds], (3, 3), 0.58))), (left, top)


def composite(base, sprite, left, top):
    left, top = round(left), round(top)
    height, width = sprite.shape[:2]
    x0, y0 = max(0, left), max(0, top)
    x1, y1 = min(base.shape[1], left + width), min(base.shape[0], top + height)
    if x0 >= x1 or y0 >= y1:
        return
    selection = sprite[y0 - top:y1 - top, x0 - left:x1 - left]
    background = base[y0:y1, x0:x1]
    alpha = selection[..., 3:4].astype(np.float32) / 255.0
    background[:] = np.uint8(np.rint(selection[..., :3] * alpha + background * (1 - alpha)))


@lru_cache(maxsize=1)
def arm_layer():
    a, b = still(1), still(1, True)
    points = [
        (747, 191), (769, 177), (817, 151), (861, 147), (911, 162), (970, 191),
        (1048, 192), (1212, 168), (1324, 151), (1458, 130), (1671, 92), (1671, 320),
        (1565, 357), (1447, 389), (1294, 412), (1100, 440), (1000, 452),
        (988, 388), (976, 317), (948, 286), (910, 293), (874, 297), (834, 294),
        (796, 278), (758, 252), (745, 225),
    ]
    limit = cv.dilate(polygon_mask(points), np.ones((33, 33), np.uint8))
    diff = cv.absdiff(a, b).max(axis=2)
    strong = np.where((diff > 27) & (limit > 0), 255, 0).astype("uint8")
    strong = cv.morphologyEx(strong, cv.MORPH_CLOSE, np.ones((13, 13), np.uint8))
    contours, _ = cv.findContours(strong, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)
    alpha = np.zeros(strong.shape, dtype="uint8")
    cv.drawContours(alpha, [max(contours, key=cv.contourArea)], -1, 255, cv.FILLED)
    return masked_sprite(b, alpha)


def grab(t):
    amount = ease((t - 0.05) / 0.75)
    if amount >= 0.997:
        return still(1, True)
    result = still(1).copy()
    if amount > 0:
        sprite, (left, top) = arm_layer()
        composite(result, sprite, left + (1 - amount) * (sprite.shape[1] + 20),
                  top - SCALE * 24 * math.sin(math.pi * amount))
    return result


@lru_cache(maxsize=1)
def falling_coins():
    image = still(2, True)
    specs = [(686, 606, 26, 29, -26), (736, 690, 22, 32, -25), (830, 767, 25, 29, -28)]
    blank = np.zeros(FRAME_SIZE[::-1], dtype="uint8")
    layers = []
    for cx, cy, rw, rh, angle in specs:
        alpha = np.zeros_like(blank)
        cv.ellipse(alpha, xy((cx, cy)), xy((rw, rh)), angle, 0, 360, 255, cv.FILLED)
        layers.append(masked_sprite(image, alpha))
        cv.ellipse(blank, xy((cx, cy)), xy((rw + 4, rh + 4)), angle, 0, 360, 255, cv.FILLED)
    for cx, cy in [(777, 825), (855, 838)]:
        cv.ellipse(blank, xy((cx, cy)), xy((33, 10)), 0, 0, 360, 255, cv.FILLED)
    return cv.inpaint(image, blank, 5, cv.INPAINT_TELEA), layers


def shadow(image, cx, cy, width, height, strength):
    left, top = xy((cx - width, cy - height))
    right, bottom = xy((cx + width, cy + height))
    if left < 0 or top < 0 or right > FRAME_SIZE[0] or bottom > FRAME_SIZE[1]:
        return
    xx, yy = grid(right - left, bottom - top)
    rr = ((2.0 * xx / (right - left) - 1.0) ** 2
          + (2.0 * yy / (bottom - top) - 1.0) ** 2)
    shade = 1.0 - strength * np.maximum(0, 1 - rr) ** 2
    image[top:bottom, left:right] = np.uint8(image[top:bottom, left:right] * shade[..., None])


def rotate_sprite(sprite, angle, xscale=1.0, yscale=1.0):
    h, w = sprite.shape[:2]
    side = math.ceil(math.hypot(w, h)) + 4
    matrix = cv.getRotationMatrix2D((w / 2, h / 2), angle, 1)
    matrix[:, 2] += (side / 2 - w / 2, side / 2 - h / 2)
    spun = cv.warpAffine(sprite, matrix, (side, side), flags=cv.INTER_CUBIC,
                         borderMode=cv.BORDER_CONSTANT)
    return cv.resize(spun, (max(1, round(side * xscale)), max(1, round(side * yscale))),
                     interpolation=cv.INTER_CUBIC)


def tumble(t):
    if t < 0.38:
        stiffness = 7.0 * pulse(t, 0.24, 0.18)
        return local_warp(still(2), (465, 305, 1050, 870), lambda u, v: (
            stiffness * np.sin(np.pi * v), 3.0 * stiffness * v * np.sin(np.pi * u)
        ))
    clean, coins = falling_coins()
    if t > 3.91:
        return still(2, True)
    duration = t - 0.38
    sway = 31.0 * math.sin(duration * 8.0) * (1 - ease((t - 3.20) / 0.68))
    feet = 23.0 * math.sin(duration * 14.0) * (1 - ease((t - 3.30) / 0.58))
    base = local_warp(clean, (350, 250, 855, 655), lambda u, v: (
        v * sway, feet * v * np.cos(np.pi * u)
    ))
    start_height = xy((0, 565))[1]
    for index, ((coin, (left, top)), launch) in enumerate(zip(coins, (3.39, 3.18, 2.98))):
        if t < launch:
            continue
        fraction = clamp((t - launch) / (3.92 - launch))
        drop = fraction ** 1.65
        variation = 35.0 * (1 - fraction) * (-1 if index % 2 else 1)
        rotated = rotate_sprite(coin, variation)
        full_x = left + coin.shape[1] / 2
        full_y = top + coin.shape[0] / 2
        x = full_x - (1 - fraction) * index * 45 * SCALE
        y = start_height + (full_y - start_height) * drop
        if index == 2:
            shadow(base, x / SCALE - 10, 833, 32, 9, 0.18 * fraction)
        composite(base, rotated, x - rotated.shape[1] / 2, y - rotated.shape[0] / 2)
    return base


@lru_cache(maxsize=1)
def rolling_parts():
    start, end = still(3), still(3, True)
    polygon = [
        (392, 514), (408, 451), (451, 390), (496, 353), (538, 337), (576, 334),
        (621, 353), (658, 389), (676, 443), (683, 490), (677, 553), (657, 617),
        (634, 654), (601, 684), (565, 702), (518, 706), (478, 697), (445, 680),
        (416, 648), (400, 613), (390, 568),
    ]
    sprite, _ = masked_sprite(start, mask_cut(start, polygon, 17, 26))
    split_left, split_right = xy((740, 870))
    background = end.copy()
    background[:, split_right:] = start[:, split_right:]
    weights = ease(np.linspace(0.0, 1.0, split_right - split_left, dtype=np.float32))[None, :, None]
    middle = np.s_[:, split_left:split_right]
    background[middle] = np.uint8(end[middle] * (1 - weights) + start[middle] * weights)
    size = xy((365, 365))
    return background, cv.resize(sprite, size, interpolation=cv.INTER_CUBIC)


def roll(t):
    if t < 0.025:
        return still(3)
    if t >= 0.83:
        return still(3, True)
    plate, coin = rolling_parts()
    amount = clamp(t / 0.83)
    slide = 1.0 - (1 - amount) ** 1.65
    tilt = ease((t - 0.42) / 0.41)
    cx = 533 + 560 * slide
    roll_angle = -210.0 * slide
    wobble = 12.0 * math.sin(t * 28) * (tilt * (1.0 - tilt)) * 2
    rotated = rotate_sprite(coin, roll_angle + wobble, 0.81 + 0.23 * tilt, 1 - 0.65 * tilt)
    width, height = rotated.shape[1], rotated.shape[0]
    alpha_part = cv.findNonZero(np.where(rotated[..., 3] > 25, 255, 0).astype("uint8"))
    _, local_top, _, local_height = cv.boundingRect(alpha_part)
    result = plate.copy()
    floor = 704 - 3 * tilt
    shadow(result, cx + 36 * (1 - tilt), floor - 1, 153 - 22 * tilt, 15 + 29 * tilt, 0.38)
    composite(result, rotated, cx * SCALE - width / 2, floor * SCALE - local_top - local_height)
    return result


def shot_image(number, index):
    duration = SHOTS[number][2]
    if index == 0:
        return still(number)
    if index >= duration * FPS / 2 - 1:
        return still(number, True)
    return (dance, grab, tumble, roll)[number](index / (FPS / 2))


def soundtrack(length, voice_path):
    audio = np.zeros(round(length * RATE), float)
    rng = np.random.default_rng(23)

    def hit(at, duration, gain, frequencies, decay, noise=0.0):
        y = np.arange(round(duration * RATE)) / RATE
        wave_mix = sum(np.sin(2 * np.pi * f * y) * a for f, a in frequencies)
        wave_mix += rng.normal(0, noise, y.size)
        wave_mix *= gain * np.exp(-decay * y) * clamp(y * 1300)
        begin = round(at * RATE)
        audio[begin:begin + len(y)] += wave_mix[:len(audio[begin:begin + len(y)])]

    for mark in (0.18, 0.66, 1.22, 2.79, 3.42):
        hit(mark, .23, .18, [(146, .7), (289, .25), (795, .12)], 19, .13)
    for mark in (.56, 1.18):
        hit(mark, .12, .24, [(70, .8), (96, .35)], 33, .22)
    for mark, gain in ((6.84, .10), (6.99, .22), (7.16, .11), (7.39, .07), (7.58, .06), (7.78, .14)):
        hit(mark, .2, gain, [(1049, .34), (2137, .44), (2871, .18)], 28, .10)
    if voice_path:
        with wave.open(str(voice_path), "rb") as voice:
            raw = np.frombuffer(voice.readframes(voice.getnframes()), dtype="<i2").astype(float)
            raw = raw.reshape(-1, voice.getnchannels()).mean(axis=1) / 32768.0
        sounding = np.flatnonzero(np.abs(raw) > 0.008)
        if sounding.size:
            raw = raw[max(0, sounding[0] - 150):sounding[-1] + 550]
            count = round(2.60 * RATE)
            raw = np.interp(np.linspace(0, len(raw) - 1, count), np.arange(len(raw)), raw)
            raw *= np.minimum(np.arange(count) / 800, 1) * np.minimum(np.arange(count)[::-1] / 2600, 1)
            mark = round(3.70 * RATE)
            audio[mark:mark + count] += raw * (0.48 / max(0.10, np.max(np.abs(raw))))
    return np.int16(np.clip(audio, -0.93, 0.93) * 32767)


def save_audio(path, pcm):
    with wave.open(str(path), "wb") as file:
        file.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        file.writeframes(pcm.astype("<i2", copy=False).tobytes())


def run(ffmpeg, args):
    subprocess.run([str(ffmpeg), "-nostdin", "-v", "error", *map(str, args)], check=True)


def encode_shot(ffmpeg, number, path, samples):
    duration = SHOTS[number][2]
    command = [
        str(ffmpeg), "-nostdin", "-v", "error", "-n", "-f", "rawvideo",
        "-pix_fmt", "bgr24", "-s", "1920x1080", "-framerate", str(FPS), "-i", "pipe:0",
        "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "16", "-pix_fmt", "yuv420p",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
        str(path),
    ]
    checkpoints = {0, round((duration * FPS / 2 - 1) / 3), round((duration * FPS / 2 - 1) * 2 / 3),
                   duration * FPS // 2 - 1}
    with subprocess.Popen(command, stdin=subprocess.PIPE) as process:
        for index in range(duration * FPS // 2):
            image = shot_image(number, index)
            if index in checkpoints:
                small = cv.resize(image, (480, 270), interpolation=cv.INTER_AREA)
                cv.putText(small, f"{index / (FPS / 2):.2f}s", (13, 246),
                           cv.FONT_HERSHEY_SIMPLEX, 0.72, (255, 255, 255), 2, cv.LINE_AA)
                samples.append(small)
            raw = image.tobytes()
            process.stdin.write(raw)
            process.stdin.write(raw)
        process.stdin.close()
        if process.wait() != 0:
            raise RuntimeError(f"Encoding failed for shot {number + 1}")


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--ffmpeg", type=Path, required=True)
    parser.add_argument("--preview", type=Path, required=True)
    parser.add_argument("--voice", type=Path)
    parser.add_argument("--output", type=Path, default=OUTPUT)
    parser.add_argument("--preview-only", action="store_true")
    args = parser.parse_args()
    if args.preview_only:
        rows = []
        for number, (_, _, duration) in enumerate(SHOTS):
            last = duration * FPS // 2 - 1
            cuts = [0, round(last / 3), round(last * 2 / 3), last]
            rows.append(np.hstack([cv.resize(shot_image(number, index), (480, 270), interpolation=cv.INTER_AREA)
                                   for index in cuts]))
        cv.imencode(".jpg", np.vstack(rows), [cv.IMWRITE_JPEG_QUALITY, 92])[1].tofile(args.preview)
        return

    args.output.mkdir(parents=True, exist_ok=True)
    pcm = soundtrack(8, args.voice)
    with tempfile.TemporaryDirectory(prefix="omtal-frames-") as scratch:
        temp = Path(scratch)
        rows = []
        clips = []
        offset = 0
        for number, (_, label, duration) in enumerate(SHOTS):
            path = temp / f"shot{number + 1}.mp4"
            samples = []
            encode_shot(args.ffmpeg, number, path, samples)
            rows.append(np.hstack(samples))
            clips.append(path)
            wav = temp / f"shot{number + 1}.wav"
            save_audio(wav, pcm[offset * RATE:(offset + duration) * RATE])
            run(args.ffmpeg, ["-n", "-i", path, "-i", wav, "-map", "0:v:0", "-map", "1:a:0",
                              "-c:v", "copy", "-c:a", "aac", "-b:a", "144k", "-movflags", "+faststart",
                              "-t", duration, args.output / f"{label}.mp4"])
            offset += duration
        cuts = temp / "cuts.txt"
        cuts.write_text("".join(f"file '{p.name}'\n" for p in clips), encoding="ascii")
        mix = temp / "mix.wav"
        save_audio(mix, pcm)
        run(args.ffmpeg, ["-n", "-f", "concat", "-safe", "1", "-i", cuts, "-i", mix,
                          "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac",
                          "-b:a", "144k", "-movflags", "+faststart", "-t", 8,
                          args.output / f"{MASTER}.mp4"])
        cv.imencode(".jpg", np.vstack(rows), [cv.IMWRITE_JPEG_QUALITY, 92])[1].tofile(args.preview)
    print(json.dumps({"shots": len(SHOTS), "seconds": offset, "has_voice": bool(args.voice)}))


if __name__ == "__main__":
    main()

