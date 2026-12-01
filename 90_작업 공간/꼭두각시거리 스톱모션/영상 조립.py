"""Render the puppet-stage animation from the unmodified generated PNG sources."""

from functools import lru_cache
from io import BytesIO
from pathlib import Path
import hashlib
import json
import math
import random
import subprocess
import sys
import tempfile
import wave
from array import array

from PIL import Image, ImageDraw, ImageFont


WORK = Path(__file__).resolve().parent
OUTPUT = WORK.parents[1] / "08_산출물" / "덜미" / "꼭두각시거리 스톱모션"
ART = WORK / "생성 원본"
WIDTH, HEIGHT = 1280, 720
FPS = 12
RAIL = 497
RENDER = Image.Resampling.BICUBIC
KOREAN = Path("C:/Windows/Fonts/malgun.ttf")
BOLD = Path("C:/Windows/Fonts/malgunbd.ttf")


def ease(start, end, t, begin, finish):
    fraction = max(0, min(1, (t - begin) / (finish - begin)))
    fraction = fraction * fraction * (3 - 2 * fraction)
    return start + (end - start) * fraction


def pulse(t, center, width):
    return max(0, 1 - abs(t - center) / width)


def body(x, depth=0, tilt=0, squash=1):
    return (x, depth, tilt, squash)


def prop(name, x, y, size, angle=0):
    return (name, x, y, size, angle)


def opening(t):
    dance = (5 if t < 5 else 1.8) * math.sin(t * 7)
    old = body(ease(638, 390, t, 5, 9) + ease(0, 135, t, 16, 19.5),
               -2 - abs(dance), dance + (5 if 5 <= t < 17 else 0))
    cast = {"park": old}
    if t >= 10.5:
        cast["kkok"] = body(ease(940, 741, t, 15.7, 20),
                            ease(339, 0, t, 10.5, 13.4),
                            -5 + 1.5 * math.sin(t * 7))
    return cast, []


def greeting(t):
    old_x = ease(526, 268, t, 15.5, 21.5)
    kkok_turn = ease(-5, 9, t, 8, 10.5) - ease(0, 17, t, 19, 22)
    cast = {
        "park": body(old_x, -1.2 * abs(math.sin(t * 7)), 4 * math.sin(t * 4)),
        "kkok": body(766 + ease(0, 122, t, 8, 11), 0, kkok_turn,
                     1 - 0.18 * (pulse(t, 13.6, 4.4))),
    }
    if t >= 11:
        cast["deol"] = body(ease(323, 601, t, 16, 21), ease(327, 0, t, 11, 14.15),
                            5 + 2.2 * math.sin(t * 4.9))
    return cast, []


def quarrel(t):
    bumps = sum(pulse(t, centre, .46) for centre in (1.3, 2.5, 3.85, 18.6, 19.8, 21))
    old = body(267, 1.3 * math.sin(t * 6), -10 * pulse(t, 8.9, 2.15))
    cast = {
        "park": old,
        "deol": body(553 + 70 * bumps, -6 * bumps, 7 + 10 * bumps),
        "kkok": body(863 - 78 * bumps, -4 * bumps, -7 - 12 * bumps - 7 * pulse(t, 15.2, 1.4)),
    }
    props = []
    if 5.3 <= t < 11.4:
        props.append(prop("bowl", ease(607, 293, t, 5.6, 8.4), ease(618, 289, t, 5.3, 8.25),
                          100, -14 * pulse(t, 8.9, 1.7)))
    if 11.8 <= t < 17.5:
        props.append(prop("norigae", ease(631, 803, t, 13.2, 15.2),
                          ease(687, 451, t, 11.8, 14.2), 122, 9 * math.sin(t * 5)))
    return cast, props


PROPERTY = (
    (5.6, 8.8, "bandaji", 465, 126),
    (8.8, 12, "chest", 465, 118),
    (12, 15.4, "jar", 890, 125),
    (15.4, 18.7, "buj", 890, 115),
    (18.7, 23, "rich", 466, 107),
    (23, 28, "poor", 880, 107),
)


def property_division(t):
    receive = 0
    recoil = 0
    props = []
    for start, end, name, x, size in PROPERTY:
        if start <= t < end:
            receive = pulse(t, start + 1.45, .85) if x < 650 else 0
            recoil = pulse(t, start + 1.45, .85) if x > 650 else 0
            drift_x = ease(617, x, t, start + .22, start + 1.42)
            y = ease(616, 429, t, start, start + .62)
            y += ease(0, 155, t, end - .47, end)
            if name == "poor":
                drift_x += ease(0, -225, t, 26.8, 27.85)
                y -= 75 * pulse(t, 27.3, .5)
            props.append(prop(name, drift_x, y, size, 3 * math.sin(t * 7)))
    cast = {
        "park": body(247, 0, 2.2 * math.sin(t * 5)),
        "deol": body(450, -13 * receive, 3 + 5 * receive),
        "kkok": body(950, -2 - 3 * abs(math.sin(t * 3)), -7 - 14 * recoil
                     - 9 * pulse(t, 4.2, 1.1)),
    }
    return cast, props


def travel(t):
    kkok_x = ease(955, 814, t, 0, 3.5) + ease(0, 212, t, 17.1, 21.6)
    cast = {
        "deol": body(436, 0, 1.5 * math.sin(t * 3)),
        "park": body(271 + ease(0, 53, t, 4.2, 8.9), 0,
                     7 * pulse(t, 12.7, 4.5) + 2 * math.sin(t * 6)),
        "kkok": body(kkok_x, -2 * abs(math.sin(t * 4)), -4 + ease(0, 16, t, 17.2, 19.7)),
    }
    props = []
    if 5.8 <= t <= 19:
        props.append(prop("coins", ease(518, 344, t, 5.8, 8.6),
                          ease(641, 417, t, 5.8, 8.7) + ease(0, 170, t, 13.9, 18.7),
                          116, 6 * math.sin(t * 5)))
    return cast, props


def departure(t):
    cast = {}
    if t < 7.1:
        cast["kkok"] = body(ease(1019, 1140, t, .6, 4.9), ease(0, 355, t, 3.6, 7.05), 10)
    if t < 12.8:
        cast["park"] = body(ease(324, 164, t, 7.4, 11), ease(0, 370, t, 9.3, 12.7), -8)
        cast["deol"] = body(ease(436, 320, t, 7.5, 11.4), ease(0, 354, t, 9.6, 12.75), -6)
    if t >= 13.6:
        sob = sum(pulse(t, centre, .37) for centre in (21.3, 22.15, 23.2, 24.1))
        cast["park"] = body(639, ease(361, 0, t, 13.6, 16.1) + 12 * sob,
                            5 * math.sin(t * 4) * sob - 10 * pulse(t, 24, 2.6))
    return cast, []


EPISODES = [
    ("01 박첨지와 꼭두각시의 재회", 24, opening, (0, 6, 11, 17), [
        (5.8, 8.7, "박첨지", "여보게, 우리 마누라 못 봤나?"),
        (8.8, 11.2, "박첨지", "여보, 할멈! 할멈!"),
        (11.5, 14.6, "꼭두각시", "여보, 영감! 영감!"),
        (16.4, 19.3, "박첨지", "만나 보세, 만나 보세!"),
        (20.1, 24, "꼭두각시", "아이고, 영감! 여러 해 만이구려."),
    ], (0.5, 1.3, 2.1, 2.85, 3.65, 4.42, 10.85, 13.06, 19.45)),
    ("02 덜머리집과 벼락인사", 23, greeting, (0, 6, 11, 17), [
        (0.7, 4.4, "박첨지", "작은마누라를 하나 얻었단 말이다."),
        (4.65, 8.25, "꼭두각시", "작은마누라 얼굴이나 보게 해 주시오."),
        (8.35, 11.1, "박첨지", "인사를 시켜 줄 테니 정신 바짝 차리고 받아라."),
        (15.8, 19.2, "박첨지", "벼락인사다, 벼락인사!"),
        (19.45, 22.7, "박첨지", "저기 큰마누라가 돌아왔네. 인사해야지."),
    ], (1.3, 8.6, 11.25, 12.6, 15.8, 17.15, 21.7)),
    ("03 찬물 그릇과 노리개", 22, quarrel, (0, 5, 12, 18), [
        (5.2, 8.1, "산받이", "찬물 그릇을 집었군. 어떻게 하겠나?"),
        (8.6, 11.5, "산받이", "영감 때문에 이 난리가 났는데 물이 넘어가나?"),
        (12.1, 15.65, "산받이", "이번엔 노리개로구먼."),
        (16, 18.35, "꼭두각시", "이게 덜머리집 물건이로구나!"),
    ], (1.25, 2.5, 3.85, 5.45, 8.25, 12.25, 15.2, 18.6, 19.8, 21)),
    ("04 재산 분배", 28, property_division, (0, 6, 12, 19), [
        (.55, 3.5, "꼭두각시", "살림과 재산이나 나눠 주시오."),
        (3.55, 5.5, "산받이", "나눠 줘야지요."),
        (5.7, 8.75, "박첨지", "오동 장롱 반다지는 작은마누라 주자."),
        (8.9, 11.95, "박첨지", "자개 함롱도 작은마누라 주자."),
        (12.1, 15.3, "박첨지", "깨진 매운 독은 큰마누라 주자."),
        (15.5, 18.6, "박첨지", "부적가리도 큰마누라 주자."),
        (18.8, 22.95, "박첨지", "앞뜰 논도 천석지기. 그건 작은마누라가 갖고!"),
        (23.12, 26.75, "박첨지", "묵혀 둔 밭은 큰마누라가 갖고!"),
    ], (2.45, 5.9, 7.05, 10.25, 13.45, 16.85, 20.1, 24.35, 27.32)),
    ("05 노잣돈과 결심", 22, travel, (0, 6, 11, 17), [
        (.4, 3.65, "꼭두각시", "금강산으로 갈 테니 길 떠날 돈이나 좀 주시오."),
        (3.8, 5.6, "산받이", "줘야지."),
        (6.45, 9.3, "꼭두각시", "돈 천 냥이야 주지 않겠소?"),
        (10.0, 14.6, "박첨지", "삼천 냥을 가져오면 이천 냥 떼고 천 냥은 보내주마."),
        (16.5, 21.2, "꼭두각시", "나는 이 꼴 저 꼴 다 보기 싫소. 나 돌아가오."),
    ], (3.55, 6.2, 8.3, 14.2, 18.75)),
    ("06 퇴장과 박첨지 울음", 28, departure, (0, 7, 14, 21), [
        (.3, 3.4, "박첨지", "잘 돌아가거라, 잘 돌아가거라."),
        (7.05, 10.45, "박첨지", "이제 너하고 나 둘뿐이야. 자, 들어가자."),
        (15.4, 18.4, "박첨지", "우리 큰마누라가 어디로 가는지 보았나?"),
        (18.58, 21.2, "산받이", "금강산으로 스님이 되러 간다면서 울며 가더군."),
        (21.34, 23.2, "박첨지", "아이고, 아이고, 아이고…."),
        (23.3, 25.05, "산받이", "내쫓을 때는 언제고 울기는 왜 울어?"),
        (25.15, 27.4, "박첨지", "속이 시원해서 우네."),
    ], (4.6, 6.35, 10.1, 11.8, 14.7, 16, 21.3, 22.15, 23.2, 25.3)),
]


def loaded(name):
    with Image.open(ART / f"{name}.png") as image:
        return image.convert("RGBA")


def trimmed(image):
    box = image.getchannel("A").point(lambda value: 255 if value > 28 else 0).getbbox()
    if box is None:
        raise ValueError("No visible alpha content")
    return image.crop(box)


@lru_cache(maxsize=1)
def assets():
    stage = loaded("stage").resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)
    result = {role: trimmed(loaded(role)) for role in ("park", "deol", "kkok")}
    return stage, result


@lru_cache(maxsize=1)
def prop_assets():
    atlas = loaded("props")
    result = {}
    names = ("bowl", "norigae", "bandaji", "chest", "jar", "buj", "rich", "poor", "coins")
    for i, name in enumerate(names):
        row, col = divmod(i, 3)
        result[name] = trimmed(atlas.crop((
            col * atlas.width // 3, row * atlas.height // 3,
            (col + 1) * atlas.width // 3, (row + 1) * atlas.height // 3,
        )))
    return result


@lru_cache(maxsize=256)
def transformed(name, size, tilt, squash):
    _, drawings = assets()
    image = drawings[name] if name in drawings else prop_assets()[name]
    target_w = round(size * image.width / image.height * squash)
    scaled = image.resize((target_w, size), Image.Resampling.LANCZOS)
    return scaled.rotate(-tilt, resample=RENDER, expand=True) if tilt else scaled


def layer(canvas, name, x, y, size, tilt=0, squash=1):
    current = transformed(name, size, round(tilt), round(squash, 2))
    left = round(x - current.width / 2)
    top = round(y - current.height / 2)
    visible_height = min(current.height, RAIL - top)
    if visible_height > 0:
        canvas.alpha_composite(current.crop((0, 0, current.width, visible_height)), (left, top))


@lru_cache(maxsize=1)
def letters():
    return ImageFont.truetype(str(KOREAN), 25), ImageFont.truetype(str(BOLD), 23)


INSERTS = {
    0: ((19.6, 21.05, 3),),
    1: ((8.8, 10.2, 1),),
    2: ((8.5, 9.8, 1), (14, 15.3, 2)),
    3: ((24.3, 25.8, 3),),
    4: ((7.3, 8.8, 1),),
    5: ((24.75, 28, 3),),
}


@lru_cache(maxsize=10)
def storyboard_insert(num, cell):
    with Image.open(OUTPUT / f"{EPISODES[num][0]}.png") as sheet:
        row, column = divmod(cell, 2)
        width, height = sheet.width // 2, sheet.height // 2
        panel = sheet.crop((column * width + 3, row * height + 3,
                            (column + 1) * width - 3, (row + 1) * height - 3))
        return panel.convert("RGBA").resize((WIDTH, HEIGHT), Image.Resampling.LANCZOS)


def push_in(canvas, zoom, center):
    crop_width, crop_height = round(WIDTH / zoom), round(HEIGHT / zoom)
    origin_x = (WIDTH - crop_width) // 2
    origin_y = round((HEIGHT - crop_height) * center)
    canvas = canvas.crop((origin_x, origin_y, origin_x + crop_width, origin_y + crop_height))
    return canvas.resize((WIDTH, HEIGHT), RENDER)


def frame(num, t):
    _, duration, animation, _, subtitles, _ = EPISODES[num]
    stage, _ = assets()
    canvas = stage.copy()
    cast, props = animation(t)
    for name in ("deol", "kkok", "park"):
        if name in cast:
            x, depth, tilt, squash = cast[name]
            height = 320 if name == "park" else 334
            layer(canvas, name, x, RAIL - height / 2 + 12 + depth, height, tilt, squash)
    for name, x, y, size, angle in props:
        layer(canvas, name, x, y, size, angle)

    insert = next(((start, end, cell) for start, end, cell in INSERTS[num] if start <= t < end), None)
    if insert:
        start, end, cell = insert
        canvas = push_in(storyboard_insert(num, cell), ease(1, 1.065, t, start, end), .53)
    elif num == 5 and t >= 17.6:
        canvas = push_in(canvas, ease(1, 1.17, t, 17.6, 23), .47)

    darkness = max(0.0, 1 - t / 1.15) if num == 0 else 0
    darkness = max(darkness, ease(0, 1, t, duration - 1.55, duration - 0.08)) if num == 5 else darkness
    if darkness:
        canvas = Image.blend(canvas, Image.new("RGBA", canvas.size, (9, 7, 8, 255)), darkness)
    line = next(((speaker, phrase) for start, end, speaker, phrase in subtitles if start <= t < end), None)
    if line:
        speaker, phrase = line
        text_font, name_font = letters()
        overlays = Image.new("RGBA", canvas.size)
        draw = ImageDraw.Draw(overlays)
        start_x = (WIDTH - max(draw.textlength(phrase, font=text_font) + 66, 370)) / 2
        draw.rounded_rectangle((start_x, 579, WIDTH - start_x, 678), radius=11,
                               fill=(17, 18, 25, 225), outline=(182, 135, 79, 205), width=1)
        draw.text((WIDTH / 2, 605), speaker, font=name_font, anchor="mm", fill=(242, 190, 115))
        draw.text((WIDTH / 2, 644), phrase, font=text_font, anchor="mm", fill=(255, 248, 235))
        canvas.alpha_composite(overlays)
    return canvas.convert("RGB")


def soundtrack(path, duration, taps, index):
    rate = 24000
    track = [0.0] * (duration * rate)
    randomizer = random.Random(730 + index)
    for i, start in enumerate(taps):
        first = round(start * rate)
        pitch = 95 + (i % 4) * 18
        for n in range(min(round(.21 * rate), len(track) - first)):
            t = n / rate
            low = .22 * math.sin(2 * math.pi * pitch * t) * math.exp(-24 * t)
            wood = .12 * (randomizer.random() * 2 - 1) * math.exp(-76 * t)
            track[first + n] += (low + wood) * min(1, n / 19)
    pcm = array("h", (round(max(-1, min(1, sample)) * 32767) for sample in track))
    with wave.open(str(path), "wb") as audio:
        audio.setparams((1, 2, rate, len(pcm), "NONE", "not compressed"))
        audio.writeframes(pcm.tobytes())


def render(num):
    name, duration, _, _, _, taps = EPISODES[num]
    movie = OUTPUT / f"{name}.mp4"
    with tempfile.TemporaryDirectory(dir=WORK) as temporary:
        audio = Path(temporary) / "rhythm.wav"
        draft = Path(temporary) / "video.mp4"
        soundtrack(audio, duration, taps, num)
        command = [
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            "-f", "rawvideo", "-pix_fmt", "rgb24", "-video_size", f"{WIDTH}x{HEIGHT}",
            "-framerate", str(FPS), "-i", "-", "-i", str(audio),
            "-vf", "fps=24,format=yuv420p", "-c:v", "libx264", "-threads", "3",
            "-preset", "veryfast", "-crf", "17",
            "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart",
            "-metadata", f"title={name}", str(draft),
        ]
        with subprocess.Popen(command, stdin=subprocess.PIPE) as running:
            for step in range(duration * FPS):
                running.stdin.write(frame(num, step / FPS).tobytes())
            running.stdin.close()
            if running.wait() != 0:
                raise RuntimeError(f"FFmpeg failed for {name}")
        draft.replace(movie)
    print(f"{name} | {duration} s | {movie.stat().st_size} bytes", flush=True)


SAMPLE_TIMES = (
    (2, 7, 12, 20),
    (2, 9, 13, 22),
    (2.5, 9, 14.7, 20),
    (2, 10.5, 13.8, 24.8),
    (2, 8, 13, 21),
    (5.6, 11, 16.5, 25.2),
)


def verify():
    report = []
    samples = WORK / "검수 화면"
    for i, (name, expected, _, _, _, _) in enumerate(EPISODES):
        movie = OUTPUT / f"{name}.mp4"
        probe = subprocess.check_output([
            "ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(movie),
        ])
        data = json.loads(probe)
        video = next(s for s in data["streams"] if s["codec_type"] == "video")
        audio = next(s for s in data["streams"] if s["codec_type"] == "audio")
        duration = float(data["format"]["duration"])
        assert abs(duration - expected) <= .042 and duration <= 30, (name, duration)
        assert int(video["nb_frames"]) == expected * 24, (name, video["nb_frames"])
        assert (video["codec_name"], video["width"], video["height"], video["avg_frame_rate"]) == (
            "h264", WIDTH, HEIGHT, "24/1",
        ), name
        assert audio["codec_name"] == "aac", name
        subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-i", str(movie),
                        "-f", "null", "-"], check=True)
        sample = Image.new("RGB", (1280, 720))
        for cell, t in enumerate(SAMPLE_TIMES[i]):
            raw = subprocess.check_output([
                "ffmpeg", "-v", "error", "-ss", str(t), "-i", str(movie), "-frames:v", "1",
                "-vf", "scale=640:360", "-c:v", "png", "-threads", "1", "-f", "image2pipe", "-",
            ])
            with Image.open(BytesIO(raw)) as decoded:
                row, column = divmod(cell, 2)
                sample.paste(decoded, (column * 640, row * 360))
        sample.save(samples / f"{i + 1:02}.png")
        report.append({
            "id": f"{i + 1:02}", "duration": duration, "frames": int(video["nb_frames"]),
            "bytes": movie.stat().st_size, "sha256": hashlib.sha256(movie.read_bytes()).hexdigest(),
            "samples": SAMPLE_TIMES[i],
        })
    print(json.dumps(report))


if __name__ == "__main__":
    if "--verify" in sys.argv:
        verify()
    elif len(sys.argv) > 1 and sys.argv[1] == "frame":
        index, t, destination = int(sys.argv[2]) - 1, float(sys.argv[3]), sys.argv[4]
        frame(index, t).save(destination)
    else:
        numbers = sys.argv[sys.argv.index("--only") + 1:] if "--only" in sys.argv else sys.argv[1:]
        for num in (int(arg) - 1 for arg in numbers):
            render(num)
