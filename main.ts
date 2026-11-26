// Sky Courier — the hand-in program (Node 22, standard library only).
//
// The game lives in game/ beside this file: a chase-view flight game
// over a seeded valley, built on Three.js r160 vendored under
// game/vendor/ so the whole thing loads from plain static files with
// no network request at all. A bush plane threads ten glowing rings
// through mountains, river and pine forest, then lands back on the
// runway; keyboard and mouse fly it, and the HUD carries altitude,
// speed, heading and the next ring. The screenshots in screenshots/
// (four of them, the first by name is the cover) show the game as
// the judge will see it.
//
// This file does not play the game. It stages the hand-in: the game
// folder, the screenshots, and a dossier.json the judge reads,
// written by the vendored make.fun library from the staged files.
// The staging is split into three small steps so a failure names
// exactly where it happened, and the run ends with a clear result
// instead of a silent partial copy:
//   - stageGame copies game/ into the output folder, whole.
//   - stageShots copies screenshots/ the same way, when present.
//   - stageDossier asks the library to summarise what was staged
//     and writes the resulting dossier.json.
// The scorer's own caps live in HAND_IN_LIMITS (from the kit's
// reference/gate.json): the text budget shapes the dossier's bytes,
// and the rest refuse an entry the scorer would refuse — more than
// four screenshots or one over 256 KiB, more than 993 files or
// 48 MiB of game files in all, or a path under game/ over 1000
// bytes. The limits are checked by the library as it builds the
// dossier, so a hand-in that breaks them fails here, loudly,
// instead of failing quietly at grading time.
//
// Run it from this directory with MAKEFUN_OUTPUT_DIR set to a scratch
// folder to check the hand-in locally, or let the grader run it with
// its own /output:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the game itself while developing with `node serve.ts`, then
// open http://localhost:8080 in a desktop browser.
//
// The four screenshots came from the game itself, not from a camera
// pointed at a screen: the game has its own shot modes
// (?shot=start|play|ring|end, seed fixed to 1), so each picture shows
// the same valley, the same plane and the same light every time the
// hand-in is rebuilt. A screenshot that could drift between runs
// would make the dossier lie about the game; a fixed seed keeps the
// pictures honest.

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const HAND_IN_LIMITS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const here = fileURLToPath(new URL(".", import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

function stageGame() {
  fs.cpSync(path.join(here, "game"), path.join(outDir, "game"), {
    recursive: true,
  });
}

function stageShots() {
  const shots = path.join(here, "screenshots");
  if (!fs.existsSync(shots)) return;
  fs.cpSync(shots, path.join(outDir, "screenshots"), { recursive: true });
}

function stageDossier() {
  const dossier = buildDossier(outDir, HAND_IN_LIMITS);
  fs.writeFileSync(path.join(outDir, "dossier.json"), dossier);
}

function main() {
  fs.mkdirSync(outDir, { recursive: true });
  stageGame();
  fs.mkdirSync(path.join(outDir, "screenshots"), { recursive: true });
  stageShots();
  stageDossier();
}

try {
  main();
} catch (problem) {
  console.error(problem instanceof Error ? problem.message : problem);
  process.exit(1);
}
