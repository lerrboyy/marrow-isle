// craft.js — recipes and buildings for Marrow Isle. Crafting is the game's
// central choice: every recipe spends a resource that could save you another way.

import { sfx } from './audio.js';

export const RECIPES = [
  {
    id: 'campfire', icon: '🔥', name: 'Campfire',
    desc: 'The heart of the night. Its glow holds grinners back — feed it driftwood or it dies.',
    cost: { wood: 3, flint: 1 },
  },
  {
    id: 'shelter', icon: '⛺', name: 'Shelter Frame',
    desc: 'A half-built frame. Finish it with 2 wood + 2 cloth (E beside it), then sleep to skip to dawn and heal.',
    cost: { wood: 3 },
  },
  {
    id: 'torch', icon: '🕯️', name: 'Torch',
    desc: 'Portable light (press 1). Grinners keep their distance — but a torch is not a campfire.',
    cost: { wood: 1, sap: 1 },
  },
  {
    id: 'spear', icon: '🗡️', name: 'Spear',
    desc: 'Longer reach, double damage. Click to swing. A grinner takes 3 hits without it, 2 with it.',
    cost: { wood: 2, flint: 1 },
  },
  {
    id: 'bandage', icon: '🩹', name: 'Bandage',
    desc: 'Heals 2 hearts (press 4 to use). Cloth and sap, spent to buy your life back.',
    cost: { cloth: 1, sap: 1 },
  },
];

const COST_NAMES = { wood: 'Driftwood', flint: 'Flint', berry: 'Berries', fish: 'Fish', cloth: 'Cloth', sap: 'Sap' };

export function canAfford(g, recipe) {
  return Object.entries(recipe.cost).every(([k, v]) => g.inv[k] >= v);
}

export function costText(g, recipe) {
  return Object.entries(recipe.cost)
    .map(([k, v]) => {
      const ok = g.inv[k] >= v;
      return `<span class="${ok ? '' : 'lack'}">${v} ${COST_NAMES[k]}</span>`;
    })
    .join(' · ');
}

export function craftRecipe(g, id) {
  const recipe = RECIPES.find((r) => r.id === id);
  if (!recipe) return false;
  if (!canAfford(g, recipe)) {
    g.toast('Not enough materials for that.');
    sfx.click();
    return false;
  }
  const p = g.player;
  if (id === 'bandage') {
    for (const [k, v] of Object.entries(recipe.cost)) g.inv[k] -= v;
    g.gear.bandages += 1;
    g.stats.built += 1;
    sfx.craft();
    g.toast('Bandage crafted — press 4 to use it.');
    return true;
  }
  if (id === 'torch') {
    if (g.gear.torch) { g.toast('Your torch is already lit.'); return false; }
    for (const [k, v] of Object.entries(recipe.cost)) g.inv[k] -= v;
    g.gear.torch = true;
    g.stats.built += 1;
    sfx.craft();
    g.toast('Torch lit — grinners will keep their distance.');
    return true;
  }
  if (id === 'spear') {
    if (g.gear.spear) { g.toast('You already carry a spear.'); return false; }
    for (const [k, v] of Object.entries(recipe.cost)) g.inv[k] -= v;
    g.gear.spear = true;
    g.stats.built += 1;
    sfx.craft();
    g.toast('Spear crafted — click to swing, longer reach, double damage.');
    return true;
  }
  // Placed buildings: campfire and shelter frame, built beside Wren.
  for (const [k, v] of Object.entries(recipe.cost)) g.inv[k] -= v;
  const bx = p.x + p.face * 64;
  const by = p.y + 30;
  if (id === 'campfire') {
    g.buildings.push({ kind: 'campfire', x: bx, y: by, fuel: 100, lit: true });
    sfx.fire();
  } else {
    g.buildings.push({ kind: 'shelter-frame', x: bx, y: by });
    sfx.build();
  }
  g.stats.built += 1;
  g.toast(id === 'campfire' ? 'Campfire built — tend it with E and driftwood.' : 'Shelter frame raised — finish it with E (2 wood + 2 cloth).');
  return true;
}

export function updateBuildings(g, dt) {
  for (const b of g.buildings) {
    if (b.kind !== 'campfire') continue;
    if (!b.lit) continue;
    // Rain soaks the fire: fuel burns faster in the rain.
    const burn = g.weather.rain ? 2.6 : 1.1;
    b.fuel -= burn * dt;
    if (Math.random() < dt * 8) {
      const a = Math.random() * Math.PI * 2;
      g.particles.push({
        x: b.x + (Math.random() - 0.5) * 16, y: b.y - 8,
        vx: Math.cos(a) * 12, vy: -30 - Math.random() * 40,
        life: 0.5, maxLife: 0.5, size: 3 + Math.random() * 3,
        color: Math.random() < 0.5 ? '#ffb347' : '#ff7a2e',
      });
    }
    if (b.fuel <= 0) {
      b.fuel = 0;
      b.lit = false;
      g.toast('Your campfire went out! Feed it driftwood (E beside it).');
      sfx.splash();
    }
  }
}

export function sleepAtShelter(g) {
  const shelter = g.buildings.find((b) => b.kind === 'shelter' && Math.hypot(b.x - g.player.x, b.y - g.player.y) < 90);
  if (!shelter) return false;
  const phase = g.phase;
  if (phase !== 'Night' && phase !== 'Dusk') {
    g.toast('You can only sleep at night — the day is for gathering.');
    return false;
  }
  // Skip to dawn of the next day, heal, and clear the night's grinners.
  g.time.day += 1;
  g.time.t = 0.02;
  g.player.hp = Math.min(g.player.maxHp, g.player.hp + 4);
  g.player.hunger = Math.max(0, g.player.hunger - 10);
  g.grinners = [];
  g.nightSpawned = false;
  sfx.sleep();
  g.toast(`You slept through the night. Day ${g.time.day} dawns.`);
  checkWin(g);
  return true;
}

export function checkWin(g) {
  if (g.time.day >= 4 && g.state === 'play') {
    g.state = 'win';
    sfx.win();
    g.onWin();
  }
}

// ---------- drawing buildings ----------

export function drawBuildings(ctx, g) {
  for (const b of g.buildings) {
    // Drawn inside the camera-translated context: use world coordinates directly.
    const sx = b.x;
    const sy = b.y;
    if (b.kind === 'campfire') {
      // Stone ring.
      ctx.fillStyle = '#8d8578';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * 20, sy + Math.sin(a) * 8, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      // Logs.
      ctx.strokeStyle = '#6b4d24';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(sx - 12, sy + 4);
      ctx.lineTo(sx + 12, sy - 6);
      ctx.moveTo(sx + 12, sy + 4);
      ctx.lineTo(sx - 12, sy - 6);
      ctx.stroke();
      if (b.lit) {
        const fl = Math.sin(g.time.elapsed * 11 + b.x) * 3;
        ctx.fillStyle = '#ff7a2e';
        ctx.beginPath();
        ctx.moveTo(sx - 9, sy - 2);
        ctx.quadraticCurveTo(sx + fl, sy - 26, sx, sy - 34);
        ctx.quadraticCurveTo(sx - fl, sy - 16, sx + 9, sy - 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffd76a';
        ctx.beginPath();
        ctx.moveTo(sx - 5, sy - 2);
        ctx.quadraticCurveTo(sx, sy - 16, sx, sy - 22);
        ctx.quadraticCurveTo(sx, sy - 12, sx + 5, sy - 2);
        ctx.closePath();
        ctx.fill();
        // Fuel bar above the fire.
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(sx - 20, sy - 48, 40, 6);
        ctx.fillStyle = b.fuel > 30 ? '#f0b429' : '#c0392b';
        ctx.fillRect(sx - 19, sy - 47, 38 * (b.fuel / 100), 4);
      } else {
        ctx.fillStyle = 'rgba(60,60,60,0.8)';
        ctx.beginPath();
        ctx.arc(sx, sy - 6, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (b.kind === 'shelter-frame') {
      // Half-built: leaning poles and a rope, no canvas yet.
      ctx.strokeStyle = '#8a6b3a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(sx - 26, sy + 10);
      ctx.lineTo(sx - 8, sy - 34);
      ctx.moveTo(sx + 26, sy + 10);
      ctx.lineTo(sx + 8, sy - 34);
      ctx.moveTo(sx - 8, sy - 34);
      ctx.lineTo(sx + 8, sy - 34);
      ctx.stroke();
      ctx.strokeStyle = '#c9a05b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - 26, sy + 10);
      ctx.lineTo(sx + 26, sy + 10);
      ctx.stroke();
      ctx.font = 'bold 13px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe9b0';
      ctx.fillText('half-built — E to finish', sx, sy - 44);
    } else if (b.kind === 'shelter') {
      // Finished: canvas tent with a warm doorway.
      ctx.fillStyle = '#c9a05b';
      ctx.beginPath();
      ctx.moveTo(sx - 34, sy + 12);
      ctx.lineTo(sx, sy - 40);
      ctx.lineTo(sx + 34, sy + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#a8844c';
      ctx.beginPath();
      ctx.moveTo(sx - 34, sy + 12);
      ctx.lineTo(sx, sy - 40);
      ctx.lineTo(sx, sy + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2b1d10';
      ctx.beginPath();
      ctx.moveTo(sx - 10, sy + 12);
      ctx.lineTo(sx, sy - 12);
      ctx.lineTo(sx + 10, sy + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd76a';
      ctx.beginPath();
      ctx.arc(sx, sy - 2, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
