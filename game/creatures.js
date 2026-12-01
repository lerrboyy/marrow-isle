// creatures.js — the grinners: pale-eyed shadow wolves that circle at dusk
// and charge at night. They fear firelight and will not cross a campfire's glow.

import { sfx } from './audio.js';
import { damagePlayer } from './player.js';

export const GRINNER_HP = 3;
export const CIRCLE_DIST = 190;
export const CHARGE_DIST = 130;

export function spawnPack(g, night) {
  const count = Math.min(2 + night - 1, 4);
  const p = g.player;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + Math.random();
    const dist = 520 + Math.random() * 160;
    g.grinners.push({
      x: p.x + Math.cos(ang) * dist,
      y: p.y + Math.sin(ang) * dist,
      hp: GRINNER_HP,
      state: 'circle', // circle | charge | retreat
      stateT: 1 + Math.random() * 2,
      angle: ang,
      speed: 120 + night * 12 + Math.random() * 20,
      attackCd: 0,
      flashT: 0,
      growlT: 2 + Math.random() * 4,
      dead: false,
      walkPhase: Math.random() * 6,
    });
  }
  g.toast(`Night ${night}: ${count} grinners slip from the treeline…`);
  sfx.growl();
}

function fireAt(g, x, y) {
  // Distance to the nearest lit campfire, or Infinity.
  let best = Infinity;
  for (const b of g.buildings) {
    if (b.kind === 'campfire' && b.lit) {
      best = Math.min(best, Math.hypot(b.x - x, b.y - y));
    }
  }
  return best;
}

export function updateGrinners(g, dt) {
  const p = g.player;
  const fireDist = fireAt(g, p.x, p.y);
  const playerNearFire = fireDist < 210;
  for (const gr of g.grinners) {
    if (gr.dead) continue;
    gr.flashT = Math.max(0, gr.flashT - dt);
    gr.attackCd = Math.max(0, gr.attackCd - dt);
    gr.walkPhase += dt * 9;
    gr.growlT -= dt;
    if (gr.growlT <= 0) {
      gr.growlT = 5 + Math.random() * 6;
      if (Math.hypot(gr.x - p.x, gr.y - p.y) < 500) sfx.growl();
    }
    const dx = p.x - gr.x;
    const dy = p.y - gr.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    const grFireDist = fireAt(g, gr.x, gr.y);
    const torchPush = g.gear.torch ? 130 : 0;

    // Firelight is a wall: a grinner will not step inside a lit campfire's glow.
    if (grFireDist < 210) {
      gr.state = 'retreat';
      gr.stateT = 0.8;
    }
    gr.stateT -= dt;
    if (gr.state === 'circle') {
      // Strafe around the player at a wary distance.
      gr.angle += dt * 0.7 * (gr.x > p.x ? 1 : -1);
      const tx = p.x + Math.cos(gr.angle) * CIRCLE_DIST;
      const ty = p.y + Math.sin(gr.angle) * CIRCLE_DIST;
      moveToward(gr, tx, ty, gr.speed * 0.55, dt);
      if (gr.stateT <= 0 && dist < 260 && !playerNearFire && dist > torchPush + 20) {
        gr.state = 'charge';
        gr.stateT = 0.7;
        sfx.growl();
      }
    } else if (gr.state === 'charge') {
      moveToward(gr, p.x, p.y, gr.speed * 1.9, dt);
      if (gr.stateT <= 0 || dist < 34) {
        if (dist < 44 && gr.attackCd <= 0) {
          damagePlayer(g, 2, 'grinner');
          gr.attackCd = 1.2;
        }
        gr.state = 'circle';
        gr.stateT = 1.2 + Math.random() * 1.6;
      }
    } else { // retreat
      const away = grFireDist < 210 ? awayFromFire(g, gr) : { x: nx, y: ny };
      gr.x -= away.x * gr.speed * 1.2 * dt;
      gr.y -= away.y * gr.speed * 1.2 * dt;
      if (gr.stateT <= 0) {
        gr.state = 'circle';
        gr.stateT = 1.5 + Math.random();
        gr.angle = Math.atan2(gr.y - p.y, gr.x - p.x);
      }
    }
    // Torch holds them at arm's length while they circle.
    if (g.gear.torch && gr.state === 'circle' && dist < torchPush) {
      gr.x -= nx * gr.speed * dt;
      gr.y -= ny * gr.speed * dt;
    }
    // Keep grinners on the island.
    gr.x = clamp(gr.x, 80, 2320);
    gr.y = clamp(gr.y, 140, 1720);
  }
  // The dead are removed (their cloth already dropped on the killing blow).
  g.grinners = g.grinners.filter((gr) => !gr.dead);
}

function awayFromFire(g, gr) {
  let bx = 0, by = 0, n = 0;
  for (const b of g.buildings) {
    if (b.kind !== 'campfire' || !b.lit) continue;
    const d = Math.hypot(gr.x - b.x, gr.y - b.y) || 1;
    if (d < 240) {
      bx += (gr.x - b.x) / d;
      by += (gr.y - b.y) / d;
      n++;
    }
  }
  if (n === 0) return { x: 0, y: 0 };
  const len = Math.hypot(bx, by) || 1;
  return { x: bx / len, y: by / len };
}

function moveToward(gr, tx, ty, speed, dt) {
  const dx = tx - gr.x;
  const dy = ty - gr.y;
  const d = Math.hypot(dx, dy) || 1;
  const step = Math.min(d, speed * dt);
  gr.x += (dx / d) * step;
  gr.y += (dy / d) * step;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// ---------- drawing grinners ----------

export function drawGrinners(ctx, g) {
  for (const gr of g.grinners) {
    // Drawn inside the camera-translated context: use world coordinates directly.
    const sx = gr.x;
    const sy = gr.y;
    const face = g.player.x > gr.x ? 1 : -1;
    const bob = Math.sin(gr.walkPhase) * 2;
    const flash = gr.flashT > 0;
    ctx.save();
    if (flash) ctx.globalAlpha = 0.7;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 14, 20, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: low, shadow-grey, bristling.
    ctx.fillStyle = flash ? '#e8e8e8' : '#3a3f4a';
    ctx.beginPath();
    ctx.ellipse(sx, sy + bob, 26, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    // Back spikes.
    ctx.fillStyle = flash ? '#ffffff' : '#2c3038';
    ctx.beginPath();
    ctx.moveTo(sx - 14, sy - 8 + bob);
    ctx.lineTo(sx - 8, sy - 20 + bob);
    ctx.lineTo(sx - 2, sy - 8 + bob);
    ctx.moveTo(sx + 2, sy - 8 + bob);
    ctx.lineTo(sx + 8, sy - 20 + bob);
    ctx.lineTo(sx + 14, sy - 8 + bob);
    ctx.closePath();
    ctx.fill();
    // Head + snout.
    ctx.fillStyle = flash ? '#e8e8e8' : '#3a3f4a';
    ctx.beginPath();
    ctx.arc(sx + face * 24, sy - 6 + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(sx + face * 28, sy - 6 + bob);
    ctx.lineTo(sx + face * 40, sy - 2 + bob);
    ctx.lineTo(sx + face * 28, sy + 2 + bob);
    ctx.closePath();
    ctx.fill();
    // Ears.
    ctx.fillStyle = flash ? '#ffffff' : '#2c3038';
    ctx.beginPath();
    ctx.moveTo(sx + face * 18, sy - 14 + bob);
    ctx.lineTo(sx + face * 20, sy - 24 + bob);
    ctx.lineTo(sx + face * 26, sy - 14 + bob);
    ctx.closePath();
    ctx.fill();
    // Pale eyes — the thing you see first in the dark.
    const eyeGlow = 0.7 + Math.sin(g.time.elapsed * 6 + gr.x) * 0.3;
    ctx.fillStyle = `rgba(220,240,255,${eyeGlow})`;
    ctx.beginPath();
    ctx.arc(sx + face * 27, sy - 9 + bob, 2.6, 0, Math.PI * 2);
    ctx.arc(sx + face * 21, sy - 9 + bob, 2.6, 0, Math.PI * 2);
    ctx.fill();
    // Tail.
    ctx.strokeStyle = flash ? '#e8e8e8' : '#3a3f4a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx - face * 24, sy + bob);
    ctx.quadraticCurveTo(sx - face * 36, sy - 6 + bob, sx - face * 40, sy + 4 + bob);
    ctx.stroke();
    // Legs.
    ctx.strokeStyle = flash ? '#e8e8e8' : '#2c3038';
    ctx.lineWidth = 4;
    const lp = Math.sin(gr.walkPhase) * 4;
    ctx.beginPath();
    ctx.moveTo(sx - 14, sy + 8);
    ctx.lineTo(sx - 14 + lp, sy + 16);
    ctx.moveTo(sx + 14, sy + 8);
    ctx.lineTo(sx + 14 - lp, sy + 16);
    ctx.stroke();
    // Health pips when hurt.
    if (gr.hp < 3) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(sx - 16, sy - 34, 32, 5);
      ctx.fillStyle = '#c0392b';
      ctx.fillRect(sx - 15, sy - 33, 30 * (gr.hp / 3), 3);
    }
    // Charging telegraph: a red glint and bared teeth.
    if (gr.state === 'charge') {
      ctx.strokeStyle = 'rgba(220,60,60,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx + face * 24, sy - 6 + bob, 15, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}
