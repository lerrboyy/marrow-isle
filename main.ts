// main.ts — Marrow Isle entrypoint for make.fun (Node 22, standard library only).
// Copies game/ and screenshots/ from this repository into the output directory
// and writes /output/dossier.json with buildDossier from vendor/makefun-game.ts.
// The output directory itself is never removed — only its contents are cleared,
// because the grader's /output is a mount point (deleting it fails with EBUSY).

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// The gate's own limits, checked here first so a bad entry fails loudly at home.
const INDEX_HTML_MAX_BYTES = 1024 * 1024;
const SCREENSHOT_MAX_BYTES = 262144;
const DOSSIER_MAX_BYTES = 1572864;
const SCREENSHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function fail(message: string): never {
  throw new Error(`main.ts: ${message}`);
}

function validateInputs(gameDir: string, shotsDir: string): void {
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath) || !statSync(indexPath).isFile()) {
    fail('game/index.html is missing');
  }
  if (statSync(indexPath).size > INDEX_HTML_MAX_BYTES) {
    fail(`game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes`);
  }
  if (!existsSync(shotsDir) || !statSync(shotsDir).isDirectory()) {
    fail('screenshots/ is missing');
  }
  const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
  if (shots.length < 3 || shots.length > 4) {
    fail(`screenshots/ must hold 3 or 4 images, found ${shots.length}`);
  }
  for (const name of shots) {
    if (!SCREENSHOT_NAME.test(name)) fail(`screenshot name ${name} is not allowed`);
    const size = statSync(join(shotsDir, name)).size;
    if (size > SCREENSHOT_MAX_BYTES) {
      fail(`screenshots/${name} is ${size} bytes, over the 256 KiB limit`);
    }
  }
  console.log(`marrow-isle: validated ${shots.length} screenshots (${shots.join(', ')})`);
}

function clearDirectoryContents(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function copyTree(src: string, dest: string): void {
  if (!existsSync(src) || !statSync(src).isDirectory()) {
    fail(`expected a directory at ${src}`);
  }
  cpSync(src, dest, { recursive: true });
}

function main(): void {
  const gameDir = join(REPO_ROOT, 'game');
  const shotsDir = join(REPO_ROOT, 'screenshots');
  validateInputs(gameDir, shotsDir);
  clearDirectoryContents(OUTPUT_DIR);
  copyTree(gameDir, join(OUTPUT_DIR, 'game'));
  copyTree(shotsDir, join(OUTPUT_DIR, 'screenshots'));
  const dossier = buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
  const dossierPath = join(OUTPUT_DIR, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  verifyOutput(dossierPath, dossier);
  console.log(`marrow-isle: wrote ${OUTPUT_DIR} (dossier ${dossier.length} bytes)`);
}

// Read the dossier back and confirm what landed is what buildDossier wrote,
// within the size cap, beside the copied game and screenshots.
function verifyOutput(dossierPath: string, expected: Uint8Array): void {
  const onDisk = readFileSync(dossierPath);
  if (!onDisk.equals(Buffer.from(expected))) {
    fail('dossier.json on disk differs from what buildDossier returned');
  }
  if (onDisk.length > DOSSIER_MAX_BYTES) {
    fail(`dossier.json is ${onDisk.length} bytes, over the 1.5 MiB limit`);
  }
  for (const sub of ['game', 'screenshots']) {
    if (!statSync(join(OUTPUT_DIR, sub)).isDirectory()) fail(`output is missing ${sub}/`);
  }
  const shots = readdirSync(join(OUTPUT_DIR, 'screenshots')).filter((n) => !n.startsWith('.'));
  console.log(`marrow-isle: verified dossier (${onDisk.length} bytes) + ${shots.length} screenshots in ${basename(OUTPUT_DIR)}/`);
}

main();
