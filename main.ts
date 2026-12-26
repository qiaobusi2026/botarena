// BotArena entry builder (Node 22): writes game/, screenshots/ and dossier.json to /output.
import { cpSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.OUTPUT_DIR || '/output';

mkdirSync(out, { recursive: true });
cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(root, 'screenshots'))) {
  cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}
writeFileSync(join(out, 'dossier.json'), JSON.stringify({
  name: 'BotArena',
  tagline: 'Replayable sealed-bid duel arena for autonomous bots',
  description: 'Two bot strategies bid on 30 delivery orders, played twice with seats swapped. ' +
    'Deterministic seeded orders, six built-in bots, live duel with play/pause/step, replay with ' +
    'win/loss reasons and duel-log hash, round-robin leaderboard, version comparison on identical ' +
    'seeds, and JSON export/import with hash verification. Static files, no network, no build step.',
  screens: ['Arena / live duel', 'Replay', 'Leaderboard', 'Version comparison', 'Developer'],
  determinism: 'mulberry32 seeded PRNG; same seed + same bots = identical duel log (FNV-1a hash shown).'
}, null, 2));
console.log('BotArena written to', out);
