// gather.js — resource nodes on Marrow Isle: driftwood, flint, berries,
// pine sap and spring fish, with instant-read pickup feedback.

import { sfx } from './audio.js';

export const NODE_DEFS = {
  driftwood: { name: 'Driftwood', icon: '🪵', color: '#d9a05b', yields: 'wood', amount: 1 },
  flint: { name: 'Flint Rock', icon: '🪨', color: '#b9bec4', yields: 'flint', amount: 1 },
  berries: { name: 'Berry Bush', icon: '🫐', color: '#e88aa0', yields: 'berry', amount: 2 },
  pine: { name: 'Pine Tree', icon: '🌲', color: '#3a7040', yields: 'sap', amount: 1 },
  spring: { name: 'Spring', icon: '🎣', color: '#6fc0dd', yields: 'fish', amount: 1 },
};

export function createNodes(g) {
  const rng = g.rng;
  const nodes = [];
  const w = g.world;
  // Driftwood piles along the southern shore.
  for (let i = 0; i < 9; i++) {
    const ang = Math.PI * (0.15 + rng() * 0.7);
    nodes.push({
      kind: 'driftwood', x: w.shore.cx + Math.cos(ang) * w.shore.rx * 0.95,
      y: w.shore.cy + Math.sin(ang) * w.shore.ry * 0.95,
      amount: 3, maxAmount: 3, respawn: 0, bob: rng() * 6,
    });
  }
  // Flint rocks on the rocky shore.
  for (let i = 0; i < 8; i++) {
    const ang = rng() * Math.PI * 2;
    nodes.push({
      kind: 'flint', x: w.shore.cx + Math.cos(ang) * w.shore.rx * 0.9,
      y: w.shore.cy + Math.sin(ang) * w.shore.ry * 0.9,
      amount: 3, maxAmount: 3, respawn: 0, bob: rng() * 6,
    });
  }
  // Berry bushes in the meadow.
  for (let i = 0; i < 7; i++) {
    nodes.push({
      kind: 'berries', x: 600 + rng() * 1200, y: 700 + rng() * 800,
      amount: 3, maxAmount: 3, respawn: 0, bob: rng() * 6,
    });
  }
  // Pine sap comes from the grove trees themselves.
  for (let i = 0; i < 8; i++) {
    const t = w.trees[Math.floor(rng() * w.trees.length)];
    nodes.push({ kind: 'pine', x: t.x, y: t.y, amount: 2, maxAmount: 2, respawn: 0, bob: rng() * 6 });
  }
  // The spring is a single fishing spot.
  nodes.push({ kind: 'spring', x: w.spring.x, y: w.spring.y + 40, amount: 99, maxAmount: 99, respawn: 0, bob: 0 });
  return nodes;
}

export function nearestNode(g, maxDist = 78) {
  let best = null;
  let bestD = maxDist;
  for (const n of g.nodes) {
    if (n.amount <= 0) continue;
    const d = Math.hypot(n.x - g.player.x, n.y - g.player.y);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

export function updateNodes(g, dt) {
  for (const n of g.nodes) {
    if (n.amount <= 0 && n.kind !== 'spring') {
      n.respawn -= dt;
      if (n.respawn <= 0) { n.amount = n.maxAmount; }
    }
  }
  // Fishing minigame needle.
  const f = g.fishing;
  if (f.active) {
    f.pos += f.dir * f.speed * dt;
    if (f.pos > 1) { f.pos = 1; f.dir = -1; }
    if (f.pos < 0) { f.pos = 0; f.dir = 1; }
    f.timeLeft -= dt;
    if (f.timeLeft <= 0) { cancelFishing(g, 'The fish got away…'); }
  }
}

export function tryGather(g) {
  const p = g.player;
  if (p.dead || g.state !== 'play') return;
  if (g.fishing.active) { resolveFishing(g); return; }
  // Tending a campfire comes first when standing on one.
  const fire = nearestBuilding(g, 'campfire', 80);
  if (fire) { tendFire(g, fire); return; }
  // Finish a half-built shelter frame.
  const frame = nearestBuilding(g, 'shelter-frame', 80);
  if (frame) { finishShelter(g, frame); return; }
  const node = nearestNode(g);
  if (!node) {
    g.toast('Nothing to gather here — look for driftwood, rocks, bushes and pines.');
    return;
  }
  if (node.kind === 'spring') { startFishing(g); return; }
  gatherNode(g, node);
}

function gatherNode(g, node) {
  const def = NODE_DEFS[node.kind];
  node.amount -= 1;
  if (node.amount <= 0) node.respawn = 45; // regrows after 45 s
  g.inv[def.yields] += def.amount;
  g.stats.gathered += def.amount;
  sfx.chop();
  const label = { wood: 'Driftwood', flint: 'Flint', berry: 'Berries', sap: 'Pine Sap' }[def.yields];
  g.pickups.push({
    x: node.x, y: node.y - 30,
    text: `+${def.amount} ${label}`, life: 1.4, color: '#ffe9b0',
  });
  spawnGatherPuffs(g, node.x, node.y, def.color);
  g.hudFlash = node.kind;
}

function spawnGatherPuffs(g, x, y, color) {
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2;
    g.particles.push({
      x, y: y - 10,
      vx: Math.cos(a) * (30 + Math.random() * 70),
      vy: Math.sin(a) * 40 - 50,
      life: 0.45, maxLife: 0.45, size: 3 + Math.random() * 3, color,
    });
  }
}

function startFishing(g) {
  g.fishing.active = true;
  g.fishing.pos = 0;
  g.fishing.dir = 1;
  g.fishing.speed = 1.1 + Math.random() * 0.5;
  g.fishing.zone = 0.35 + Math.random() * 0.4;
  g.fishing.zoneW = 0.22;
  g.fishing.timeLeft = 6;
  sfx.splash();
}

function resolveFishing(g) {
  const f = g.fishing;
  const inZone = f.pos >= f.zone && f.pos <= f.zone + f.zoneW;
  f.active = false;
  if (inZone) {
    g.inv.fish += 1;
    g.stats.gathered += 1;
    sfx.pickup();
    g.pickups.push({ x: g.player.x, y: g.player.y - 44, text: '+1 Fish', life: 1.4, color: '#6fc0dd' });
    g.toast('Caught a fish! Cook it at a campfire.');
  } else {
    sfx.splash();
    g.toast('Too soon — wait for the needle to reach the green zone.');
  }
}

function cancelFishing(g, msg) {
  g.fishing.active = false;
  g.toast(msg);
}

function nearestBuilding(g, kind, maxDist) {
  for (const b of g.buildings) {
    if (b.kind !== kind) continue;
    if (Math.hypot(b.x - g.player.x, b.y - g.player.y) < maxDist) return b;
  }
  return null;
}

function tendFire(g, fire) {
  if (g.inv.wood <= 0 && g.inv.fish <= 0) {
    g.toast('The fire needs driftwood — or a raw fish to cook.');
    return;
  }
  if (g.inv.fish > 0 && fire.lit) {
    // Cook first: a fish is worth more as food than as fuel.
    g.inv.fish -= 1;
    g.gear.cooked += 1;
    sfx.fire();
    g.pickups.push({ x: fire.x, y: fire.y - 40, text: '+1 Cooked Fish', life: 1.4, color: '#f2b879' });
    return;
  }
  g.inv.wood -= 1;
  fire.fuel = Math.min(100, fire.fuel + 35);
  fire.lit = true;
  sfx.fire();
  g.pickups.push({ x: fire.x, y: fire.y - 40, text: 'Fire stoked!', life: 1.2, color: '#ffb347' });
}

function finishShelter(g, frame) {
  if (g.inv.wood < 2 || g.inv.cloth < 2) {
    g.toast(`Shelter needs 2 Driftwood + 2 Cloth (you have ${g.inv.wood} wood, ${g.inv.cloth} cloth).`);
    return;
  }
  g.inv.wood -= 2;
  g.inv.cloth -= 2;
  frame.kind = 'shelter';
  g.stats.built += 1;
  sfx.build();
  g.pickups.push({ x: frame.x, y: frame.y - 50, text: 'Shelter finished!', life: 1.6, color: '#ffe9b0' });
  g.toast('Shelter complete — press E beside it at night to sleep till dawn.');
}

// ---------- drawing nodes ----------

export function drawNodes(ctx, g) {
  for (const n of g.nodes) {
    if (n.amount <= 0 && n.kind !== 'spring') continue;
    if (!onScreenNode(g, n)) continue;
    // Drawn inside the camera-translated context: use world coordinates directly.
    const sx = n.x;
    const sy = n.y;
    const bob = Math.sin(g.time.elapsed * 2 + n.bob) * 2;
    if (n.kind === 'driftwood') {
      ctx.fillStyle = '#8a6b3a';
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-0.3);
      ctx.fillRect(-22, -5, 44, 10);
      ctx.fillStyle = '#a8844c';
      ctx.fillRect(-16, -8, 32, 6);
      ctx.restore();
      ctx.fillStyle = '#6b5636';
      ctx.beginPath();
      ctx.arc(sx + 14, sy + 6, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (n.kind === 'flint') {
      ctx.fillStyle = '#7d838c';
      ctx.beginPath();
      ctx.moveTo(sx - 16, sy + 8);
      ctx.lineTo(sx - 6, sy - 12);
      ctx.lineTo(sx + 8, sy - 14);
      ctx.lineTo(sx + 18, sy + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c9ced4';
      ctx.beginPath();
      ctx.moveTo(sx - 6, sy - 12);
      ctx.lineTo(sx + 8, sy - 14);
      ctx.lineTo(sx + 2, sy - 4);
      ctx.closePath();
      ctx.fill();
    } else if (n.kind === 'berries') {
      ctx.fillStyle = '#2f5d33';
      ctx.beginPath();
      ctx.arc(sx, sy - 6, 20, 0, Math.PI * 2);
      ctx.arc(sx - 12, sy + 2, 14, 0, Math.PI * 2);
      ctx.arc(sx + 12, sy + 2, 14, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        const bx = sx - 14 + i * 7;
        const by = sy - 12 + (i % 2) * 8 + bob * 0.3;
        ctx.fillStyle = '#7a2e4a';
        ctx.beginPath();
        ctx.arc(bx, by, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c05a7a';
        ctx.beginPath();
        ctx.arc(bx - 1, by - 1, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (n.kind === 'pine') {
      // A glowing sap drip marks a tappable pine.
      ctx.fillStyle = '#f0b429';
      ctx.beginPath();
      ctx.arc(sx + 8, sy - 8 + bob, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(240,180,41,0.35)';
      ctx.beginPath();
      ctx.arc(sx + 8, sy - 8 + bob, 8, 0, Math.PI * 2);
      ctx.fill();
    } else if (n.kind === 'spring') {
      ctx.fillStyle = '#8a6b3a';
      ctx.fillRect(sx - 16, sy - 4, 32, 6);
      ctx.fillStyle = '#c9ced4';
      ctx.beginPath();
      ctx.arc(sx, sy - 12, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sparkle when the nearest node is in gather range.
    if (g.nearestNode === n) {
      ctx.strokeStyle = 'rgba(255,233,176,0.9)';
      ctx.lineWidth = 2;
      const r = 30 + Math.sin(g.time.elapsed * 5) * 3;
      ctx.beginPath();
      ctx.arc(sx, sy - 6, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function onScreenNode(g, n) {
  return n.x > g.cam.x - 60 && n.x < g.cam.x + 1340 && n.y > g.cam.y - 60 && n.y < g.cam.y + 860;
}

export function drawPickups(ctx, g) {
  for (const pk of g.pickups) {
    const a = Math.min(1, pk.life / 0.5);
    ctx.globalAlpha = a;
    ctx.font = 'bold 17px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.strokeText(pk.text, pk.x - g.cam.x, pk.y - g.cam.y - (1.4 - pk.life) * 30);
    ctx.fillStyle = pk.color;
    ctx.fillText(pk.text, pk.x - g.cam.x, pk.y - g.cam.y - (1.4 - pk.life) * 30);
    ctx.globalAlpha = 1;
  }
}
