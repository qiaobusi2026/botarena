// BotArena entry builder (Node 22, standard library only): copies game/ and
// screenshots/ to the output directory and writes dossier.json with the vendored
// make.fun library, exactly as the gate rebuilds it.
//
// BotArena is a replayable sealed-bid duel arena for autonomous bots: two bot
// strategies bid on 30 delivery orders, played twice with seats swapped.
// Deterministic seeded orders, six built-in bots, live duel with play/pause/step,
// replay with win/loss reasons and duel-log hash, round-robin leaderboard,
// version comparison on identical seeds, and JSON export/import with hash
// verification. Static files, no network requests, no build step.
//
// Local run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: only text_max_bytes shapes the dossier bytes; the rest
// refuse an entry the scorer would refuse (more than 4 screenshots or one over
// 256 KiB; game/ file-count, size and path-length limits).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
console.log('BotArena dossier written to', out);
