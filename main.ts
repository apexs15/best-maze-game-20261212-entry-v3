// Torchchart hand-in program: copies game/ and screenshots/ beside this file
// into the output directory and writes dossier.json with the kit library.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

// Gate caps for this bounty: dossier text, screenshot count/size, game tree size.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyEntryTree(name: string): void {
  const from = join(here, name);
  if (!existsSync(from)) throw new Error('missing entry tree: ' + name);
  cpSync(from, join(out, name), { recursive: true });
}

function handInTorchchart(): void {
  mkdirSync(out, { recursive: true });
  copyEntryTree('game');
  copyEntryTree('screenshots');
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log('torchchart dossier written: ' + dossier.length + ' bytes');
}

handInTorchchart();
