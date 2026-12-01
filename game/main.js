// main.js — Marrow Isle: bootstrap, game loop and state machine
// (title / play / game over / win), input, camera and screenshot staging.

import { createWorld, updateWeather, drawTerrain, drawLighting, drawWeather, phaseOf, darknessOf, DAY_LENGTH, WORLD_W, WORLD_H } from './world.js';
import { createPlayer, updatePlayer, drawPlayer, tryAttack, resolveAttack, damagePlayer, eatBerries, eatCookedFish, useBandage } from './player.js';
import { createNodes, updateNodes, drawNodes, drawPickups, tryGather, nearestNode } from './gather.js';
import { craftRecipe, updateBuildings, drawBuildings, sleepAtShelter, checkWin } from './craft.js';
import { spawnPack, updateGrinners, drawGrinners } from './creatures.js';
import { buildInventoryBar, updateHUD, toast, floater, openCraftMenu, closeCraftMenu, renderRecipes, showScreen, showGameOver, showWin } from './hud.js';
import { initAudio, sfx, updateFireSound } from './audio.js';
import { mulberry32 } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// Screenshot staging: ?shot=dusk|day|night|craft|win|over sets a deterministic
// starting scene so renders are reproducible. With no param the game plays normally.
const shot = new URLSearchParams(location.search).get('shot');

const g = {
  canvas, ctx,
  state: 'title', // title | play | over | win
  paused: false,
  menuOpen: false,
  rng: mulberry32(20261130),
  world: null,
  nodes: [],
  buildings: [],
  grinners: [],
  pickups: [],
  particles: [],
  player: null,
  inv: { wood: 0, flint: 0, berry: 0, fish: 0, cloth: 0, sap: 0 },
  gear: { torch: false, spear: false, bandages: 0, cooked: 0 },
  stats: { gathered: 0, built: 0, killed: 0, eaten: 0, nights: 0 },
  time: { day: 1, t: 0.12, elapsed: 0 },
  phase: 'Day',
  weather: { rain: false, rainT: 0, rainDur: 0, t: 0, drops: [], fog: [] },
  fishing: { active: false, pos: 0, dir: 1, speed: 1.2, zone: 0.4, zoneW: 0.22, timeLeft: 6 },
  cam: { x: 0, y: 0, shake: 0 },
  input: { keys: {}, mouseX: 0, mouseY: 0 },
  nightSpawned: false,
  hudFlash: null,
  lightCanvas: null,
  toast: (msg) => toast(g, msg),
  craft: (id) => { const ok = craftRecipe(g, id); if (g.menuOpen) renderRecipes(g); return ok; },
  onGameOver: () => showGameOver(g),
  onWin: () => showWin(g),
  nearestNode: null,
};

function resetGame() {
  g.world = createWorld();
  g.player = createPlayer();
  g.nodes = createNodes(g);
  g.buildings = [];
  g.grinners = [];
  g.pickups = [];
  g.particles = [];
  g.inv = { wood: 0, flint: 0, berry: 0, fish: 0, cloth: 0, sap: 0 };
  g.gear = { torch: false, spear: false, bandages: 0, cooked: 0 };
  g.stats = { gathered: 0, built: 0, killed: 0, eaten: 0, nights: 0 };
  g.time = { day: 1, t: 0.12, elapsed: 0 };
  g.phase = 'Day';
  g.weather = { rain: false, rainT: 0, rainDur: 0, t: 0, drops: [], fog: [] };
  g.fishing = { active: false, pos: 0, dir: 1, speed: 1.2, zone: 0.4, zoneW: 0.22, timeLeft: 6 };
  g.nightSpawned = false;
  g.menuOpen = false;
  g.paused = false;
  closeCraftMenu(g);
  applyShot(shot);
}

function applyShot(shotName) {
  if (!shotName) return;
  const p = g.player;
  // Snap the camera onto Wren so the first rendered frame is already framed.
  const snapCamera = () => {
    g.cam.x = clamp(p.x - 640, -60, WORLD_W - 1220);
    g.cam.y = clamp(p.y - 400, -40, WORLD_H - 760);
  };
  if (shotName === 'day') {
    g.time.t = 0.3;
    g.state = 'play';
    // Stand Wren on the shore beside a driftwood pile.
    const dw = g.nodes.find((n) => n.kind === 'driftwood');
    p.x = dw.x - 40; p.y = dw.y - 10;
    g.inv = { wood: 2, flint: 1, berry: 3, fish: 0, cloth: 0, sap: 1 };
    snapCamera();
    showScreen(null);
  } else if (shotName === 'dusk') {
    g.time.t = 0.62;
    g.state = 'play';
    p.x = 1200; p.y = 1050;
    g.buildings = [
      { kind: 'campfire', x: 1260, y: 1090, fuel: 82, lit: true },
      { kind: 'shelter', x: 1130, y: 1010 },
    ];
    g.inv = { wood: 4, flint: 2, berry: 5, fish: 1, cloth: 2, sap: 2 };
    g.grinners = [
      { x: 1560, y: 900, hp: 3, state: 'circle', stateT: 2, angle: 0.4, speed: 130, attackCd: 0, flashT: 0, growlT: 3, dead: false, walkPhase: 1 },
      { x: 900, y: 830, hp: 3, state: 'circle', stateT: 2, angle: 2.6, speed: 130, attackCd: 0, flashT: 0, growlT: 4, dead: false, walkPhase: 3 },
    ];
    snapCamera();
    showScreen(null);
  } else if (shotName === 'night') {
    g.time.t = 0.85;
    g.state = 'play';
    p.x = 1200; p.y = 1050;
    p.hp = 6;
    p.hunger = 52;
    g.gear.torch = true;
    g.gear.spear = true;
    g.buildings = [{ kind: 'campfire', x: 1260, y: 1120, fuel: 64, lit: true }];
    g.inv = { wood: 3, flint: 1, berry: 2, fish: 0, cloth: 1, sap: 1 };
    g.grinners = [
      { x: 1400, y: 990, hp: 3, state: 'charge', stateT: 0.6, angle: 0, speed: 140, attackCd: 0, flashT: 0, growlT: 3, dead: false, walkPhase: 1 },
      { x: 1030, y: 940, hp: 2, state: 'circle', stateT: 2, angle: 2.6, speed: 140, attackCd: 0, flashT: 0, growlT: 4, dead: false, walkPhase: 3 },
    ];
    snapCamera();
    showScreen(null);
  } else if (shotName === 'craft') {
    g.time.t = 0.58;
    g.state = 'play';
    p.x = 1200; p.y = 1050;
    g.weather.rain = true;
    g.weather.rainT = 0;
    g.weather.rainDur = 30;
    g.buildings = [{ kind: 'shelter-frame', x: 700, y: 1180 }]; // visible left of the menu
    g.inv = { wood: 6, flint: 3, berry: 6, fish: 2, cloth: 3, sap: 3 };
    g.gear.cooked = 1;
    openCraftMenu(g);
    snapCamera();
    showScreen(null);
  } else if (shotName === 'win') {
    g.time.day = 4;
    g.time.t = 0.02;
    g.stats = { gathered: 41, built: 7, killed: 5, eaten: 6, nights: 3 };
    g.state = 'win';
    showWin(g);
  } else if (shotName === 'over') {
    g.player.hp = 0;
    g.player.dead = true;
    g.time.day = 2;
    g.stats = { gathered: 18, built: 3, killed: 1, eaten: 2, nights: 1 };
    g.state = 'over';
    showGameOver(g);
  }
}

function startGame() {
  initAudio();
  resetGame();
  g.state = shot ? g.state : 'play';
  if (!shot) showScreen(null);
  if (g.state === 'play') {
    toast(g, 'Day 1 — gather driftwood, flint and berries before dusk.');
  }
}

// ---------- input ----------

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  g.input.keys[e.code] = true;
  initAudio();
  if (g.state === 'title' && (e.code === 'Enter' || e.code === 'Space')) { startGame(); return; }
  if ((g.state === 'over' || g.state === 'win') && e.code === 'KeyR') { startGame(); return; }
  if (g.state !== 'play') return;
  if (e.code === 'KeyC') {
    if (g.menuOpen) closeCraftMenu(g); else openCraftMenu(g);
    sfx.click();
  } else if (e.code === 'KeyE') {
    if (g.menuOpen) return;
    if (sleepAtShelter(g)) return;
    tryGather(g);
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (g.menuOpen) closeCraftMenu(g);
    else g.paused = !g.paused;
  } else if (e.code === 'Digit1') {
    if (g.menuOpen) { g.craft('campfire'); }
    else if (g.gear.torch) { g.gear.torch = false; toast(g, 'Torch snuffed.'); }
    else if (g.inv.wood >= 1 && g.inv.sap >= 1) { g.craft('torch'); }
    else toast(g, 'Torch needs 1 Driftwood + 1 Sap — craft it with C.');
  } else if (e.code === 'Digit2') {
    if (g.menuOpen) { g.craft('shelter'); }
    else eatCookedFish(g);
  } else if (e.code === 'Digit3') {
    if (g.menuOpen) { g.craft('torch'); }
    else eatBerries(g);
  } else if (e.code === 'Digit4') {
    if (g.menuOpen) { g.craft('spear'); }
    else useBandage(g);
  } else if (e.code === 'Digit5') {
    if (g.menuOpen) g.craft('bandage');
  }
});
window.addEventListener('keyup', (e) => { g.input.keys[e.code] = false; });
canvas.addEventListener('mousedown', (e) => {
  initAudio();
  const rect = canvas.getBoundingClientRect();
  g.input.mouseX = (e.clientX - rect.left) * (canvas.width / rect.width);
  g.input.mouseY = (e.clientY - rect.top) * (canvas.height / rect.height);
  if (g.state === 'play' && !g.menuOpen && !g.paused) {
    // Face the click, then swing.
    g.player.face = (g.input.mouseX + g.cam.x) > g.player.x ? 1 : -1;
    tryAttack(g);
  }
});
document.getElementById('startBtn').addEventListener('click', () => { initAudio(); startGame(); });
document.getElementById('retryBtn').addEventListener('click', () => startGame());
document.getElementById('againBtn').addEventListener('click', () => startGame());
document.getElementById('craftClose').addEventListener('click', () => closeCraftMenu(g));

// ---------- loop ----------

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (g.state === 'play' && !g.paused && !g.menuOpen) update(dt);
  else if (g.state === 'play' && g.menuOpen) updateMenuOnly(dt);
  draw();
  requestAnimationFrame(frame);
}

function updateMenuOnly(dt) {
  // The world keeps breathing behind the crafting menu, but time stands still.
  g.time.elapsed += dt;
  g.phase = phaseOf(g.time.t);
  updateParticles(g, dt);
  updateHUD(g);
}

function update(dt) {
  g.time.elapsed += dt;
  // Day clock.
  const prevT = g.time.t;
  g.time.t += dt / DAY_LENGTH;
  if (g.time.t >= 1) {
    g.time.t -= 1;
    g.time.day += 1;
    g.nightSpawned = false;
    checkWin(g);
    if (g.state === 'play') toast(g, `Day ${g.time.day} dawns — the rescue is one day closer.`);
  }
  g.phase = phaseOf(g.time.t);
  // Night begins: spawn the pack once.
  if (g.phase === 'Night' && !g.nightSpawned) {
    g.nightSpawned = true;
    g.stats.nights = Math.max(g.stats.nights, g.time.day);
    spawnPack(g, g.time.day);
  }
  if (g.phase === 'Day' && prevT > 0.7) g.nightSpawned = false;
  updateWeather(g, dt);
  updatePlayer(g, dt);
  resolveAttack(g);
  updateNodes(g, dt);
  updateBuildings(g, dt);
  updateGrinners(g, dt);
  updateParticles(g, dt);
  updatePickups(g, dt);
  g.nearestNode = nearestNode(g);
  // Campfire proximity for the crackle loop.
  let nearFire = false;
  for (const b of g.buildings) {
    if (b.kind === 'campfire' && b.lit && Math.hypot(b.x - g.player.x, b.y - g.player.y) < 320) nearFire = true;
  }
  updateFireSound(nearFire, g.weather.rain);
  // Camera follows Wren, clamped to the island.
  const tx = g.player.x - 640;
  const ty = g.player.y - 400;
  g.cam.x += (tx - g.cam.x) * Math.min(1, dt * 6);
  g.cam.y += (ty - g.cam.y) * Math.min(1, dt * 6);
  g.cam.x = clamp(g.cam.x, -60, WORLD_W - 1220);
  g.cam.y = clamp(g.cam.y, -40, WORLD_H - 760);
  if (g.cam.shake > 0) g.cam.shake = Math.max(0, g.cam.shake - dt * 30);
  updateHUD(g);
}

function updateParticles(g, dt) {
  for (const pt of g.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 60 * dt;
    pt.life -= dt;
  }
  g.particles = g.particles.filter((pt) => pt.life > 0);
}

function updatePickups(g, dt) {
  for (const pk of g.pickups) pk.life -= dt;
  g.pickups = g.pickups.filter((pk) => pk.life > 0);
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function draw() {
  const shakeX = g.cam.shake > 0 ? (Math.random() - 0.5) * g.cam.shake : 0;
  const shakeY = g.cam.shake > 0 ? (Math.random() - 0.5) * g.cam.shake : 0;
  ctx.save();
  ctx.translate(-g.cam.x + shakeX, -g.cam.y + shakeY);
  drawTerrain(ctx, g);
  drawNodes(ctx, g);
  drawBuildings(ctx, g);
  drawGrinners(ctx, g);
  drawPlayer(ctx, g);
  // Particles (screen-space world coords).
  for (const pt of g.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // Lighting and weather are screen-space.
  drawLighting(ctx, g);
  drawWeather(ctx, g);
  drawPickups(ctx, g);
  // Pause veil.
  if (g.paused && g.state === 'play') {
    ctx.fillStyle = 'rgba(8,14,20,0.55)';
    ctx.fillRect(0, 0, 1280, 800);
    ctx.font = 'bold 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText('PAUSED — press P to continue', 640, 400);
  }
  // Vignette.
  const vg = ctx.createRadialGradient(640, 400, 420, 640, 400, 900);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 1280, 800);
}

// ---------- boot ----------

g.lightCanvas = document.createElement('canvas');
g.lightCanvas.width = 1280;
g.lightCanvas.height = 800;
buildInventoryBar();
resetGame();
if (shot) {
  // Staged scenes start straight in play (or on their end screen).
  g.state = (shot === 'win' || shot === 'over') ? g.state : 'play';
  showScreen(shot === 'win' || shot === 'over' ? (shot === 'win' ? 'winScreen' : 'overScreen') : null);
  updateHUD(g);
} else {
  showScreen('titleScreen');
}
requestAnimationFrame(frame);

// Test/debug handle (used by the maker's own Playwright play-through only).
window.MARROW = {
  g,
  start: startGame,
  setTime(t) { g.time.t = t; g.phase = phaseOf(t); },
  setDay(d) { g.time.day = d; },
  give(items) { Object.assign(g.inv, items); },
  spawnNight() { if (!g.nightSpawned) { g.nightSpawned = true; spawnPack(g, g.time.day); } },
  hurt(n) { damagePlayer(g, n, 'test'); },
};
