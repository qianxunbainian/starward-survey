// Deepfield Survey's hand-in program (Node 22, standard library only).
//
// The game itself is the static game/ folder beside this file. This program
// copies game/ and screenshots/ into the output directory — /output in the
// grader's container, or $MAKEFUN_OUTPUT_DIR anywhere else — and writes the
// dossier the judge reads, using the kit's vendored library so the bytes
// are exactly the ones the gate rebuilds for itself.
//
// Run it locally before entering:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps for a game entry, as the kit's RULES.txt states them: the
// dossier's text is capped at 160 KiB, screenshots at 4 files of 256 KiB,
// and game/ at 993 entries and 48 MiB with no path over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(repoDir, 'game'), join(outDir, 'game'), { recursive: true });
if (existsSync(join(repoDir, 'screenshots'))) {
  cpSync(join(repoDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  const bytes = statSync(join(outDir, 'dossier.json')).size;
  console.log(`main.ts: handed in game/ and screenshots/; dossier.json is ${bytes} bytes.`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: the dossier library refused this entry: ${err.message}`);
    console.error('main.ts: fix the file it names (see the caps in this file and the kit RULES.txt), then run again.');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
