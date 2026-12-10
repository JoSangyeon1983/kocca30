import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import music from "./합주.js";

const source = dirname(fileURLToPath(import.meta.url));
const workspace = resolve(source, "../../..");
const originals = join(workspace, "06_자산", "음원", "사물놀이 원음");
const output = join(source, "..", "버나 음악 미니게임.html");
const audio = {};

for (const [sample, spec] of Object.entries(music.FILES)) {
  const flac = execFileSync("ffmpeg", [
    "-nostdin", "-v", "error", "-i", join(originals, spec.name),
    "-map_metadata", "-1", "-c:a", "flac", "-compression_level", "8", "-f", "flac", "pipe:1",
  ], { maxBuffer: 8 * 1024 * 1024, windowsHide: true });
  audio[sample] = flac.toString("base64");
}

const template = readFileSync(join(source, "화면.html"), "utf8");
const html = template
  .replace("<!-- EMBEDDED AUDIO -->", () => JSON.stringify(audio))
  .replace("/* ENSEMBLE CORE */", () => readFileSync(join(source, "합주.js"), "utf8"))
  .replace("/* PAGE CONTROLS */", () => readFileSync(join(source, "조작 화면.js"), "utf8"));

writeFileSync(output, html);
console.log("음원 " + Object.keys(audio).length + "개 내장, " + Buffer.byteLength(html).toLocaleString() + "바이트");
