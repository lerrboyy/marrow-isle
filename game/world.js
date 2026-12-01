// world.js — Marrow Isle: island terrain, day-night cycle, weather and light.
// All terrain is generated from a fixed seed so every run paints the same island.

export const WORLD_W = 2400;
export const WORLD_H = 1800;
export const DAY_LENGTH = 150; // seconds per full day

// Deterministic PRNG (mulberry32) so the island is identical every session.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function phaseOf(t) {
  if (t < 0.06) return 'Dawn';
  if (t < 0.55) return 'Day';
  if (t < 0.70) return 'Dusk';
  return 'Night';
}

export function darknessOf(t) {
  if (t < 0.06) return 0.18 - (t / 0.06) * 0.12; // dawn lifts
  if (t < 0.55) return 0.0; // full day
  if (t < 0.70) return ((t - 0.55) / 0.15) * 0.45; // dusk deepens
  if (t < 0.78) return 0.45 + ((t - 0.70) / 0.08) * 0.37; // night falls
  return 0.82; // deep night
}

export function skyColorOf(t) {
  if (t < 0.06) return '#f2b879'; // dawn peach
  if (t < 0.55) return '#a8d8e8'; // day sky
  if (t < 0.62) return '#e88a4f'; // dusk orange
  if (t < 0.70) return '#7a5a8a'; // dusk purple
  return '#0d1b3a'; // night blue
}

export function createWorld() {
  const rng = mulberry32(20261130);
  const world = {
    trees: [], // pine grove, north-west
    rocks: [], // rocky shore ring
    grassTufts: [],
    flowers: [],
    shells: [],
    spring: { x: 1560, y: 620, r: 110 }, // freshwater spring, east meadow
    lighthouse: { x: 1180, y: 210 }, // ruined lighthouse on the cliff
    shore: { cx: WORLD_W / 2, cy: WORLD_H / 2, rx: 1080, ry: 780 }, // island ellipse
  };
  const inside = (x, y) => {
    const dx = (x - world.shore.cx) / world.shore.rx;
    const dy = (y - world.shore.cy) / world.shore.ry;
    return dx * dx + dy * dy < 0.92;
  };
  // Pine grove, north-west quadrant.
  for (let i = 0; i < 46; i++) {
    const x = 260 + rng() * 620;
    const y = 300 + rng() * 480;
    if (inside(x, y)) world.trees.push({ x, y, s: 0.8 + rng() * 0.5, sway: rng() * 6.28 });
  }
  // Scattered pines elsewhere.
  for (let i = 0; i < 22; i++) {
    const x = 200 + rng() * 2000;
    const y = 300 + rng() * 1300;
    if (inside(x, y) && Math.hypot(x - world.spring.x, y - world.spring.y) > 180) {
      world.trees.push({ x, y, s: 0.7 + rng() * 0.5, sway: rng() * 6.28 });
    }
  }
  // Rocky shore: rocks hug the island edge.
  for (let i = 0; i < 60; i++) {
    const ang = rng() * Math.PI * 2;
    const r = 0.88 + rng() * 0.1;
    const x = world.shore.cx + Math.cos(ang) * world.shore.rx * r;
    const y = world.shore.cy + Math.sin(ang) * world.shore.ry * r;
    world.rocks.push({ x, y, s: 0.6 + rng() * 0.9 });
  }
  // Meadow tufts, flowers, shells.
  for (let i = 0; i < 420; i++) {
    const x = 160 + rng() * 2080;
    const y = 200 + rng() * 1420;
    if (inside(x, y)) world.grassTufts.push({ x, y, s: 0.6 + rng() * 0.8, hue: rng() });
  }
  for (let i = 0; i < 70; i++) {
    const x = 200 + rng() * 2000;
    const y = 300 + rng() * 1250;
    if (inside(x, y)) world.flowers.push({ x, y, c: ['#e8a0b4', '#f2d06b', '#c9a0e8'][Math.floor(rng() * 3)] });
  }
  for (let i = 0; i < 26; i++) {
    const ang = rng() * Math.PI * 2;
    const x = world.shore.cx + Math.cos(ang) * world.shore.rx * 0.96;
    const y = world.shore.cy + Math.sin(ang) * world.shore.ry * 0.96;
    world.shells.push({ x, y, s: 0.7 + rng() * 0.6 });
  }
  return world;
}

export function updateWeather(g, dt) {
  const w = g.weather;
  w.t += dt;
  // Rain comes and goes in slow bands; more likely at dusk and night.
  const phase = phaseOf(g.time.t);
  const rainChance = phase === 'Night' ? 0.22 : phase === 'Dusk' ? 0.16 : 0.05;
  if (!w.rain && w.t > 8 && Math.random() < rainChance * dt * 0.12) {
    w.rain = true;
    w.rainT = 0;
    w.rainDur = 14 + Math.random() * 18;
  }
  if (w.rain) {
    w.rainT += dt;
    if (w.rainT > w.rainDur) w.rain = false;
    if (Math.random() < dt * 6) {
      w.drops.push({ x: g.cam.x + Math.random() * 1280, y: g.cam.y - 20, v: 520 + Math.random() * 160 });
    }
  }
  for (const d of w.drops) d.y += d.v * dt;
  w.drops = w.drops.filter((d) => d.y < g.cam.y + 830);
  // Drifting fog blobs.
  if (w.fog.length < 9 && Math.random() < dt * 0.5) {
    w.fog.push({
      x: g.cam.x - 100 + Math.random() * 1500,
      y: g.cam.y + Math.random() * 800,
      r: 120 + Math.random() * 180,
      vx: 8 + Math.random() * 14,
      a: 0.05 + Math.random() * 0.06,
    });
  }
  for (const f of w.fog) {
    f.x += f.vx * dt;
    if (f.x - f.r > g.cam.x + 1300) { f.x = g.cam.x - f.r - 40; f.y = g.cam.y + Math.random() * 800; }
  }
}

// ---------- drawing ----------

export function drawTerrain(ctx, g) {
  const { cam } = g;
  const w = g.world;
  // Sea around the island.
  ctx.fillStyle = '#2e5d7a';
  ctx.fillRect(cam.x - 40, cam.y - 40, 1360, 880);
  // Animated wave rings.
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const rr = 1 + ((g.time.elapsed * 0.03 + i / 3) % 1) * 0.09;
    ctx.beginPath();
    ctx.ellipse(w.shore.cx, w.shore.cy, w.shore.rx * rr, w.shore.ry * rr, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Sand ring.
  ctx.fillStyle = '#d9c08a';
  ctx.beginPath();
  ctx.ellipse(w.shore.cx, w.shore.cy, w.shore.rx, w.shore.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // Meadow.
  const grad = ctx.createRadialGradient(w.shore.cx, w.shore.cy, 100, w.shore.cx, w.shore.cy, 1100);
  grad.addColorStop(0, '#7fae56');
  grad.addColorStop(0.7, '#6da04b');
  grad.addColorStop(1, '#5d8f43');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(w.shore.cx, w.shore.cy, w.shore.rx * 0.92, w.shore.ry * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  // Meadow patches.
  ctx.fillStyle = 'rgba(90,140,60,0.35)';
  for (let i = 0; i < 14; i++) {
    const px = 500 + ((i * 137) % 1400);
    const py = 400 + ((i * 211) % 1000);
    ctx.beginPath();
    ctx.ellipse(px, py, 90 + (i % 4) * 30, 55 + (i % 3) * 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Freshwater spring.
  const s = w.spring;
  ctx.fillStyle = '#3f8fb5';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y, s.r, s.r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6fc0dd';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y, s.r * 0.78, s.r * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  const ripple = (g.time.elapsed * 0.6) % 1;
  ctx.beginPath();
  ctx.ellipse(s.x, s.y, s.r * 0.3 + ripple * s.r * 0.55, (s.r * 0.3 + ripple * s.r * 0.55) * 0.72, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Grass tufts and flowers.
  for (const t of w.grassTufts) {
    if (!onScreen(g, t.x, t.y, 30)) continue;
    ctx.strokeStyle = t.hue > 0.5 ? '#5a8f3e' : '#7cb35a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(t.x - 5 * t.s, t.y);
    ctx.lineTo(t.x - 7 * t.s, t.y - 9 * t.s);
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(t.x, t.y - 11 * t.s);
    ctx.moveTo(t.x + 5 * t.s, t.y);
    ctx.lineTo(t.x + 7 * t.s, t.y - 9 * t.s);
    ctx.stroke();
  }
  for (const f of w.flowers) {
    if (!onScreen(g, f.x, f.y, 20)) continue;
    ctx.fillStyle = f.c;
    ctx.beginPath();
    ctx.arc(f.x, f.y - 4, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4a7a34';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(f.x, f.y);
    ctx.lineTo(f.x, f.y - 4);
    ctx.stroke();
  }
  for (const sh of w.shells) {
    if (!onScreen(g, sh.x, sh.y, 20)) continue;
    ctx.fillStyle = '#f2e6d0';
    ctx.beginPath();
    ctx.arc(sh.x, sh.y, 4 * sh.s, 0, Math.PI);
    ctx.fill();
  }
  // Ruined lighthouse on the cliff.
  const lh = w.lighthouse;
  if (onScreen(g, lh.x, lh.y, 160)) {
    ctx.fillStyle = '#8a8f96';
    ctx.beginPath();
    ctx.ellipse(lh.x, lh.y + 58, 95, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b9bec4';
    ctx.fillRect(lh.x - 26, lh.y - 78, 52, 138);
    ctx.fillStyle = '#8a3b2e';
    ctx.fillRect(lh.x - 26, lh.y - 78, 52, 18);
    ctx.fillRect(lh.x - 26, lh.y - 30, 52, 14);
    ctx.fillStyle = '#2b2f36';
    ctx.fillRect(lh.x - 20, lh.y - 104, 40, 28);
    ctx.fillStyle = '#f0b429';
    ctx.beginPath();
    ctx.arc(lh.x, lh.y - 90, 7, 0, Math.PI * 2);
    ctx.fill();
    // Broken top: a jagged crack.
    ctx.strokeStyle = '#5d6167';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lh.x - 26, lh.y - 60);
    ctx.lineTo(lh.x - 12, lh.y - 48);
    ctx.lineTo(lh.x - 20, lh.y - 34);
    ctx.stroke();
  }
  // Rocks.
  for (const r of w.rocks) {
    if (!onScreen(g, r.x, r.y, 60)) continue;
    ctx.fillStyle = '#8d8578';
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, 26 * r.s, 18 * r.s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a89f8d';
    ctx.beginPath();
    ctx.ellipse(r.x - 5 * r.s, r.y - 5 * r.s, 14 * r.s, 9 * r.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Pines.
  for (const t of w.trees) {
    if (!onScreen(g, t.x, t.y, 90)) continue;
    const sway = Math.sin(g.time.elapsed * 0.8 + t.sway) * 2;
    ctx.fillStyle = '#5d4126';
    ctx.fillRect(t.x - 4 * t.s, t.y - 6 * t.s, 8 * t.s, 22 * t.s);
    ctx.fillStyle = '#2f5d33';
    ctx.beginPath();
    ctx.moveTo(t.x - 26 * t.s + sway, t.y - 4 * t.s);
    ctx.lineTo(t.x + sway, t.y - 62 * t.s);
    ctx.lineTo(t.x + 26 * t.s + sway, t.y - 4 * t.s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a7040';
    ctx.beginPath();
    ctx.moveTo(t.x - 19 * t.s + sway, t.y - 26 * t.s);
    ctx.lineTo(t.x + sway, t.y - 78 * t.s);
    ctx.lineTo(t.x + 19 * t.s + sway, t.y - 26 * t.s);
    ctx.closePath();
    ctx.fill();
  }
}

export function onScreen(g, x, y, pad) {
  return x > g.cam.x - pad && x < g.cam.x + 1280 + pad && y > g.cam.y - pad && y < g.cam.y + 800 + pad;
}

// Darkness + pools of light: drawn over the world, under the HUD.
export function drawLighting(ctx, g) {
  const dark = darknessOf(g.time.t);
  if (dark <= 0.01) return;
  const light = g.lightCanvas;
  const lctx = light.getContext('2d');
  lctx.clearRect(0, 0, 1280, 800);
  lctx.fillStyle = `rgba(8, 16, 44, ${dark})`;
  lctx.fillRect(0, 0, 1280, 800);
  lctx.globalCompositeOperation = 'destination-out';
  const cut = (sx, sy, r, a) => {
    const grad = lctx.createRadialGradient(sx, sy, 8, sx, sy, r);
    grad.addColorStop(0, `rgba(0,0,0,${a})`);
    grad.addColorStop(0.7, `rgba(0,0,0,${a * 0.75})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = grad;
    lctx.beginPath();
    lctx.arc(sx, sy, r, 0, Math.PI * 2);
    lctx.fill();
  };
  const p = g.player;
  cut(p.x - g.cam.x, p.y - g.cam.y, 110, 0.85); // Wren's lantern
  if (g.gear.torch) cut(p.x - g.cam.x, p.y - g.cam.y, 210, 0.9); // torch
  for (const b of g.buildings) {
    if (b.kind === 'campfire' && b.lit) {
      const flick = 200 + Math.sin(g.time.elapsed * 7 + b.x) * 14 + (g.weather.rain ? -30 : 0);
      cut(b.x - g.cam.x, b.y - g.cam.y, Math.max(90, flick), 0.95);
    }
  }
  // The ruined lighthouse lamp still glows, faintly.
  cut(g.world.lighthouse.x - g.cam.x, g.world.lighthouse.y - g.cam.y - 90, 130, 0.5);
  lctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(light, 0, 0);
  // Warm tint inside firelight.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of g.buildings) {
    if (b.kind === 'campfire' && b.lit) {
      const flick = 150 + Math.sin(g.time.elapsed * 9 + b.y) * 12;
      const grad = ctx.createRadialGradient(b.x - g.cam.x, b.y - g.cam.y, 6, b.x - g.cam.x, b.y - g.cam.y, flick);
      grad.addColorStop(0, 'rgba(255,170,60,0.20)');
      grad.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.x - g.cam.x, b.y - g.cam.y, flick, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawWeather(ctx, g) {
  const { cam } = g;
  if (g.weather.rain) {
    ctx.strokeStyle = 'rgba(180,200,230,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const d of g.weather.drops) {
      ctx.moveTo(d.x - cam.x, d.y - cam.y);
      ctx.lineTo(d.x - cam.x - 4, d.y - cam.y + 16);
    }
    ctx.stroke();
  }
  for (const f of g.weather.fog) {
    const grad = ctx.createRadialGradient(f.x - cam.x, f.y - cam.y, 10, f.x - cam.x, f.y - cam.y, f.r);
    grad.addColorStop(0, `rgba(220,228,238,${f.a})`);
    grad.addColorStop(1, 'rgba(220,228,238,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(f.x - cam.x, f.y - cam.y, f.r, 0, Math.PI * 2);
    ctx.fill();
  }
}
