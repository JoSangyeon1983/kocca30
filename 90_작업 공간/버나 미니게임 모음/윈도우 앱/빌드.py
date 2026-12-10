"""Package the authored minigames with a local x64 WebView2 Fixed Runtime."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile


APP = Path(__file__).resolve().parent
ROOT = APP.parents[2]
WORK = ROOT / "tmp/버나 미니게임 모음 실행 파일"
BELL = ROOT / "90_작업 공간/버나로 방울 소리 받기"
ENSEMBLE = ROOT / "90_작업 공간/버나 음악 미니게임/버나 음악 미니게임.html"
DEFAULT_RUNTIME = (ROOT / "tmp/꼭두각시거리 실행 파일/runtime" /
                   "Microsoft.WebView2.FixedVersionRuntime.155.0.4283.62.x64")
DELIVERY = ROOT / "08_산출물/버나/미니게임 모음" / "버나 미니게임 모음.exe"
NAVIGATION = """<body class="bundled-minigame">
  <nav class="game-navigation" aria-label="미니게임 이동">
    <button type="button" id="return-to-selection">← 선택 화면</button>
  </nav>"""


def digest(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def replace(text, before, after):
    if text.count(before) != 1:
        raise ValueError(f"입력 HTML에 변경 위치가 하나 있어야 합니다. {before}")
    return text.replace(before, after, 1)


def game_page(file, ensemble=False):
    html = file.read_text(encoding="utf-8-sig")
    html = replace(html, "</head>",
                   '  <link rel="stylesheet" href="../navigation.css">\n'
                   '  <script src="../navigation.js" defer></script>\n</head>')
    html = replace(html, "<body>", NAVIGATION)
    if ensemble:
        html = replace(html, "<title>버나 음악 미니게임</title>", "<title>장단 연주</title>")
        html = replace(html, "<h1>버나 음악 미니게임</h1>", "<h1>장단 연주</h1>")
    return html


def add_text(archive, name, content):
    entry = zipfile.ZipInfo(name)
    archive.writestr(entry, content.encode("utf-8"), compress_type=zipfile.ZIP_DEFLATED)


def make_payload(runtime):
    stage = WORK / "payload.staging"
    payload = WORK / "payload.zip"
    samples = sorted((BELL / "음원").rglob("*.wav"))
    if len(samples) != 15:
        raise ValueError("방울 장단의 단음 5개와 멜로디 10개를 확인해 주세요.")
    runtime_files = sorted(file for file in runtime.rglob("*") if file.is_file())

    with zipfile.ZipFile(stage, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=4) as archive:
        archive.write(APP / "선택 화면.html", "web/index.html")
        archive.write(APP / "선택 화면 이동.css", "web/navigation.css")
        archive.write(APP / "선택 화면 이동.js", "web/navigation.js")
        add_text(archive, "web/bell/index.html", game_page(BELL / "버나로 방울 소리 받기.html"))
        add_text(archive, "web/ensemble/index.html", game_page(ENSEMBLE, ensemble=True))
        archive.write(BELL / "플레이.js", "web/bell/플레이.js")
        for sample in samples:
            archive.write(sample, "web/bell/" + sample.relative_to(BELL).as_posix())
        for file in runtime_files:
            archive.write(file, "runtime/" + file.relative_to(runtime).as_posix())

    stage.replace(payload)
    (WORK / "payload.sha256").write_text(digest(payload) + "\n", encoding="ascii")
    return payload, len(runtime_files)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime", type=Path, default=DEFAULT_RUNTIME)
    parser.add_argument("--nuget-source", type=Path, default=Path.home() / ".nuget" / "packages")
    args = parser.parse_args()
    runtime = args.runtime.resolve(strict=True)
    if not (runtime / "msedgewebview2.exe").is_file():
        raise FileNotFoundError(f"WebView2 x64 Fixed Runtime을 찾지 못했습니다. {runtime}")

    WORK.mkdir(parents=True, exist_ok=True)
    payload, runtime_count = make_payload(runtime)
    publish = WORK / "publish"
    subprocess.run([
        "dotnet", "publish", str(APP / "BeonaMiniGames.csproj"), "-c", "Release",
        "--artifacts-path", str(WORK / "artifacts"), "-o", str(publish),
        "--source", str(args.nuget_source), "--source", str(WORK),
        "-p:NuGetAudit=false", f"-p:PayloadDirectory={WORK}",
    ], cwd=ROOT, check=True)

    exe = publish / "BeonaMiniGames.exe"
    if not exe.is_file() or any(file.suffix.lower() not in {".exe", ".xml"} for file in publish.iterdir()):
        raise RuntimeError("단일 실행 파일 게시 결과를 확인해 주세요.")
    DELIVERY.parent.mkdir(parents=True, exist_ok=True)
    staged_delivery = DELIVERY.with_suffix(".staged")
    shutil.copyfile(exe, staged_delivery)
    staged_delivery.replace(DELIVERY)
    details = {
        "exe": DELIVERY.relative_to(ROOT).as_posix(),
        "bytes": DELIVERY.stat().st_size,
        "sha256": digest(DELIVERY),
        "payload_sha256": digest(payload),
        "sdk": subprocess.check_output(["dotnet", "--version"], text=True).strip(),
        "runtime": runtime.name,
        "runtime_files": runtime_count,
        "bell_html_sha256": digest(BELL / "버나로 방울 소리 받기.html"),
        "ensemble_html_sha256": digest(ENSEMBLE),
    }
    report = json.dumps(details, indent=2, ensure_ascii=False)
    (WORK / "빌드 결과.json").write_text(report + "\n", encoding="utf-8")
    print(report)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
