import { existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const root = resolve(process.cwd());
const outDir = join(root, "assets/audio/voices");
const edgeBin = process.env.SOFTWAVE_EDGE_BIN || "edge-tts";
const force = process.argv.includes("--force");

const voices = [
  {
    id: "female",
    voice: "en-US-AvaNeural",
    text: "la la la",
    rate: "-8%",
    volume: "+0%"
  },
  {
    id: "male",
    voice: "en-US-AndrewNeural",
    text: "la la la",
    rate: "-8%",
    volume: "+0%"
  }
];

const version = spawnSync(edgeBin, ["--version"], { encoding: "utf8" });
if (version.error || version.status !== 0) {
  console.error(`Edge TTS is required to rebuild reference samples. Tried: ${edgeBin}`);
  console.error("Install edge-tts or set SOFTWAVE_EDGE_BIN to its path.");
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });

for (const entry of voices) {
  const file = join(outDir, `${entry.id}-ref.mp3`);
  if (existsSync(file) && !force) {
    console.log(`skip ${entry.id}-ref.mp3 (use --force to rebuild)`);
    continue;
  }
  const result = spawnSync(
    edgeBin,
    [
      "--voice",
      entry.voice,
      "--text",
      entry.text,
      "--rate",
      entry.rate,
      "--volume",
      entry.volume,
      "--write-media",
      file,
      "--no-progress"
    ],
    { encoding: "utf8" }
  );
  if (result.error || result.status !== 0) {
    console.error(`Failed to generate ${entry.id}-ref.mp3`);
    console.error(String(result.stderr || result.error?.message || "").slice(0, 400));
    process.exit(1);
  }
  console.log(`wrote ${entry.id}-ref.mp3 (${entry.voice})`);
}

console.log(`Reference bank ready in ${outDir}`);
