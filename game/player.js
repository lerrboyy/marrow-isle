// player.js — Wren, the lighthouse keeper's apprentice: movement, dash,
// lantern light, health and hunger, and the spear swing.

import { WORLD_W, WORLD_H } from './world.js';
import { sfx } from './audio.js';

export const PLAYER_SPEED = 235;
export const DASH_SPEED = 560;
export const DASH_TIME = 0.16;
export const DASH_HUNGER_COST = 4;

export function createPlayer() {
  return {
    x: 1200, y: 1050, // meadow clearing, near the camp start
    vx: 0, vy: 0,
    face: 1, // -1 left, 1 right
    moving: false,
    walkPhase: 0,
    dashT: 0,
    dashCd: 0,
    attackT: 0, // swing animation timer
    attackCd: 0,
    attackHit: false,
    swingArc: 0,
    hp: 10, maxHp: 10, // 5 hearts, 2 hp each
    hunger: 100,
    hurtT: 0, // invulnerability flash after a hit
    dead: false,
  };
}

export function updatePlayer(g, dt) {
  const p = g.player;
  if (p.dead) return;
  const k = g.input.keys;
  let mx = 0, my = 0;
  if (k['KeyA'] || k['ArrowLeft']) mx -= 1;
  if (k['KeyD'] || k['ArrowRight']) mx += 1;
  if (k['KeyW'] || k['ArrowUp']) my -= 1;
  if (k['KeyS'] || k['ArrowDown']) my += 1;
  const len = Math.hypot(mx, my);
  if (len > 0) { mx /= len; my /= len; }
  p.moving = len > 0;

  // Dash: a short burst that costs hunger.
  p.dashCd = Math.max(0, p.dashCd - dt);
  if ((k['ShiftLeft'] || k['ShiftRight']) && p.dashCd <= 0 && p.dashT <= 0 && len > 0 && p.hunger > 2) {
    p.dashT = DASH_TIME;
    p.dashCd = 0.9;
    p.hunger = Math.max(0, p.hunger - DASH_HUNGER_COST);
    spawnDashPuffs(g);
    sfx.click();
  }
  let speed = PLAYER_SPEED;
  if (p.dashT > 0) {
    p.dashT -= dt;
    speed = DASH_SPEED;
  }
  p.vx = mx * speed;
  p.vy = my * speed;
  p.x = clamp(p.x + p.vx * dt, 90, WORLD_W - 90);
  p.y = clamp(p.y + p.vy * dt, 150, WORLD_H - 90);
  if (mx !== 0) p.face = mx > 0 ? 1 : -1;
  if (p.moving) p.walkPhase += dt * 11;

  // Hunger drains always; faster while dashing or sprinting.
  const drain = (p.dashT > 0 ? 1.6 : 0.55) * dt;
  p.hunger = Math.max(0, p.hunger - drain);
  if (p.hunger <= 0) {
    p.starveT = (p.starveT || 0) + dt;
    if (p.starveT > 5) { p.starveT = 0; damagePlayer(g, 1, 'hunger'); }
  } else {
    p.starveT = 0;
  }
  p.hurtT = Math.max(0, p.hurtT - dt);
  p.attackT = Math.max(0, p.attackT - dt);
  p.attackCd = Math.max(0, p.attackCd - dt);
}

function spawnDashPuffs(g) {
  for (let i = 0; i < 6; i++) {
    g.particles.push({
      x: g.player.x + (Math.random() - 0.5) * 20,
      y: g.player.y + 12 + (Math.random() - 0.5) * 10,
      vx: -g.player.vx * 0.12 + (Math.random() - 0.5) * 40,
      vy: -20 - Math.random() * 30,
      life: 0.4 + Math.random() * 0.2, maxLife: 0.6,
      size: 5 + Math.random() * 5, color: 'rgba(220,220,200,0.7)',
    });
  }
}

export function tryAttack(g) {
  const p = g.player;
  if (p.attackCd > 0 || p.dead || g.state !== 'play') return;
  p.attackT = 0.28;
  p.attackCd = 0.42;
  p.attackHit = false;
  p.swingArc = p.face > 0 ? -0.9 : 0.9;
  sfx.chop();
}

// Resolve the swing against grinners once, mid-swing.
export function resolveAttack(g) {
  const p = g.player;
  if (p.attackHit || p.attackT < 0.14) return;
  p.attackHit = true;
  const reach = g.gear.spear ? 86 : 58;
  const dmg = g.gear.spear ? 2 : 1;
  const ax = p.x + p.face * (reach * 0.6);
  for (const gr of g.grinners) {
    if (gr.dead) continue;
    const d = Math.hypot(gr.x - ax, gr.y - p.y);
    if (d < reach) {
      gr.hp -= dmg;
      gr.flashT = 0.15;
      gr.x += p.face * 26;
      spawnHitSparks(g, gr.x, gr.y);
      if (gr.hp <= 0) {
        gr.dead = true;
        sfx.kill();
        g.stats.killed += 1;
        dropCloth(g, gr.x, gr.y);
        g.toast('Grinner down! +1 Cloth');
      } else {
        sfx.hurt();
      }
    }
  }
}

function spawnHitSparks(g, x, y) {
  for (let i = 0; i < 8; i++) {
    const a = Math.random() * Math.PI * 2;
    g.particles.push({
      x, y: y - 8,
      vx: Math.cos(a) * (60 + Math.random() * 120),
      vy: Math.sin(a) * (60 + Math.random() * 120) - 40,
      life: 0.3, maxLife: 0.3, size: 3 + Math.random() * 3, color: '#ffd76a',
    });
  }
}

function dropCloth(g, x, y) {
  g.inv.cloth += 1;
  g.pickups.push({ x, y: y - 20, text: '+1 Cloth', life: 1.4, color: '#f2e6d0' });
}

export function damagePlayer(g, amount, cause) {
  const p = g.player;
  if (p.dead || p.hurtT > 0) return;
  p.hp -= amount;
  p.hurtT = 1.0;
  sfx.hurt();
  g.cam.shake = 7;
  if (cause === 'hunger') g.toast('Starving! Eat berries or fish.');
  if (p.hp <= 0) {
    p.hp = 0;
    p.dead = true;
    g.state = 'over';
    sfx.lose();
    g.onGameOver();
  }
}

export function healPlayer(g, amount) {
  const p = g.player;
  p.hp = Math.min(p.maxHp, p.hp + amount);
}

export function eatBerries(g) {
  const p = g.player;
  if (g.inv.berry <= 0) { g.toast('No berries — gather some from the bushes.'); return; }
  if (p.hunger >= 100) { g.toast('Already full.'); return; }
  g.inv.berry -= 1;
  p.hunger = Math.min(100, p.hunger + 30);
  g.stats.eaten += 1;
  sfx.eat();
  g.pickups.push({ x: p.x, y: p.y - 44, text: '+30 Hunger', life: 1.2, color: '#e88aa0' });
}

export function eatCookedFish(g) {
  const p = g.player;
  if (g.gear.cooked <= 0) { g.toast('No cooked fish — cook raw fish at a campfire.'); return; }
  if (p.hunger >= 100) { g.toast('Already full.'); return; }
  g.gear.cooked -= 1;
  p.hunger = Math.min(100, p.hunger + 45);
  g.stats.eaten += 1;
  sfx.eat();
  g.pickups.push({ x: p.x, y: p.y - 44, text: '+45 Hunger', life: 1.2, color: '#f2b879' });
}

export function useBandage(g) {
  const p = g.player;
  if (g.gear.bandages <= 0) { g.toast('No bandages — craft one from cloth + sap.'); return; }
  if (p.hp >= p.maxHp) { g.toast('Already at full health.'); return; }
  g.gear.bandages -= 1;
  healPlayer(g, 4);
  sfx.eat();
  g.pickups.push({ x: p.x, y: p.y - 44, text: '+2 Hearts', life: 1.2, color: '#e86a6a' });
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// ---------- drawing Wren ----------

export function drawPlayer(ctx, g) {
  const p = g.player;
  if (p.dead) return;
  // Drawn inside the camera-translated context: use world coordinates directly.
  const sx = p.x;
  const sy = p.y;
  const bob = p.moving ? Math.sin(p.walkPhase) * 2.5 : 0;
  const blink = p.hurtT > 0 && Math.floor(p.hurtT * 14) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.35;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 16, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak (hooded, sea-green).
  ctx.fillStyle = '#2e6b5e';
  ctx.beginPath();
  ctx.moveTo(sx - 13, sy + 14);
  ctx.quadraticCurveTo(sx - 15, sy - 12 + bob, sx, sy - 16 + bob);
  ctx.quadraticCurveTo(sx + 15, sy - 12 + bob, sx + 13, sy + 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a8577';
  ctx.fillRect(sx - 13, sy + 8, 26, 6);
  // Hood + face.
  ctx.fillStyle = '#2e6b5e';
  ctx.beginPath();
  ctx.arc(sx, sy - 18 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath();
  ctx.arc(sx + p.face * 3, sy - 17 + bob, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // Eyes.
  ctx.fillStyle = '#1c2b26';
  ctx.beginPath();
  ctx.arc(sx + p.face * 5, sy - 18 + bob, 1.4, 0, Math.PI * 2);
  ctx.arc(sx + p.face * 1, sy - 18 + bob, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // Lantern in the off hand (always lit, small warm glow).
  const lx = sx - p.face * 16;
  const ly = sy + 2 + bob;
  ctx.strokeStyle = '#8a6b3a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx - p.face * 10, sy - 4 + bob);
  ctx.lineTo(lx, ly - 6);
  ctx.stroke();
  ctx.fillStyle = '#3d2a17';
  ctx.fillRect(lx - 4, ly - 8, 8, 12);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(lx, ly - 2, 3.5, 0, Math.PI * 2);
  ctx.fill();
  // Spear in the main hand when equipped.
  if (g.gear.spear) {
    const hx = sx + p.face * 14;
    const hy = sy - 2 + bob;
    ctx.strokeStyle = '#8a6b3a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 16);
    ctx.lineTo(hx + p.face * 4, hy - 22);
    ctx.stroke();
    ctx.fillStyle = '#c9ced4';
    ctx.beginPath();
    ctx.moveTo(hx + p.face * 4, hy - 22);
    ctx.lineTo(hx + p.face * 10, hy - 12);
    ctx.lineTo(hx + p.face * 1, hy - 12);
    ctx.closePath();
    ctx.fill();
  }
  // Torch flame when lit.
  if (g.gear.torch) {
    const tx = sx + p.face * 18;
    const ty = sy - 26 + bob;
    const fl = Math.sin(g.time.elapsed * 11) * 2;
    ctx.fillStyle = '#ff9a2e';
    ctx.beginPath();
    ctx.moveTo(tx - 5, ty);
    ctx.quadraticCurveTo(tx + fl, ty - 14, tx, ty - 20);
    ctx.quadraticCurveTo(tx - fl, ty - 12, tx + 5, ty);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(tx, ty - 4, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Swing arc while attacking.
  if (p.attackT > 0) {
    const prog = 1 - p.attackT / 0.28;
    const ang = (p.face > 0 ? -1.2 : 1.2) + prog * (p.face > 0 ? 2.4 : -2.4);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sx, sy - 6, 44, ang - 0.5, ang + 0.5);
    ctx.stroke();
  }
  ctx.restore();
}
