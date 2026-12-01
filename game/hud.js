// hud.js — the wood-and-parchment HUD: hearts, hunger, inventory, day counter,
// toasts, the crafting menu and the title / game-over / win screens.

import { RECIPES, canAfford, costText } from './craft.js';
import { phaseOf } from './world.js';

const INV_SLOTS = [
  { key: 'wood', icon: '🪵', name: 'Driftwood' },
  { key: 'flint', icon: '🪨', name: 'Flint' },
  { key: 'berry', icon: '🫐', name: 'Berries' },
  { key: 'fish', icon: '🐟', name: 'Fish' },
  { key: 'cloth', icon: '🧵', name: 'Cloth' },
  { key: 'sap', icon: '🍯', name: 'Sap' },
];

export function buildInventoryBar() {
  const bar = document.getElementById('invBar');
  bar.innerHTML = '';
  for (const slot of INV_SLOTS) {
    const div = document.createElement('div');
    div.className = 'slot';
    div.id = `slot-${slot.key}`;
    div.innerHTML = `<div class="ico">${slot.icon}</div><div class="cnt">0</div><div class="nm">${slot.name}</div>`;
    bar.appendChild(div);
  }
}

export function updateHUD(g) {
  // Hearts: 5 hearts, 2 hp each.
  const heartsEl = document.getElementById('hearts');
  let hearts = '';
  for (let i = 0; i < 5; i++) {
    const hp = g.player.hp - i * 2;
    if (hp >= 2) hearts += '♥';
    else if (hp === 1) hearts += '<span style="color:#e88a8a">♥</span>';
    else hearts += '<span class="dim">♥</span>';
  }
  heartsEl.innerHTML = hearts;
  // Hunger bar.
  document.getElementById('hungerFill').style.width = `${Math.max(0, g.player.hunger)}%`;
  // Day + phase + clock.
  document.getElementById('dayLabel').textContent = `Day ${g.time.day} — ${g.phase}`;
  document.getElementById('phaseLabel').textContent = g.weather.rain
    ? 'Rain is falling — the fire burns faster'
    : phaseHint(g);
  document.getElementById('clockFill').style.width = `${Math.round(g.time.t * 100)}%`;
  // Inventory counts.
  for (const slot of INV_SLOTS) {
    const el = document.getElementById(`slot-${slot.key}`);
    if (!el) continue;
    el.querySelector('.cnt').textContent = g.inv[slot.key];
    el.classList.toggle('hot', g.hudFlash === slot.key);
  }
  // Gear row: torch, spear, bandages, cooked fish.
  const gear = document.getElementById('gearBar');
  gear.innerHTML =
    `<span class="${g.gear.torch ? '' : 'off'}">🕯️ Torch ${g.gear.torch ? 'lit [1]' : '—'}</span>` +
    `<span class="${g.gear.spear ? '' : 'off'}">🗡️ Spear ${g.gear.spear ? 'ready' : '—'}</span>` +
    `<span>🩹 Bandage ×${g.gear.bandages} [4]</span>` +
    `<span>🍲 Cooked fish ×${g.gear.cooked} [2]</span>` +
    `<span>🌙 Nights survived: ${g.stats.nights}</span>`;
  // Fishing bar.
  const fishBar = document.getElementById('fishBar');
  if (g.fishing.active) {
    fishBar.classList.add('on');
    document.getElementById('fishZone').style.left = `${g.fishing.zone * 100}%`;
    document.getElementById('fishZone').style.width = `${g.fishing.zoneW * 100}%`;
    document.getElementById('fishNeedle').style.left = `calc(${g.fishing.pos * 100}% - 2px)`;
  } else {
    fishBar.classList.remove('on');
  }
}

function phaseHint(g) {
  if (g.phase === 'Day') return 'Gather while the sun is up';
  if (g.phase === 'Dusk') return 'Dusk — finish building, the grinners are coming';
  if (g.phase === 'Night') return 'Night — stay in the firelight';
  return 'Dawn — a new day on Marrow Isle';
}

export function toast(g, msg) {
  const box = document.getElementById('toasts');
  const div = document.createElement('div');
  div.className = 'toast';
  div.textContent = msg;
  box.appendChild(div);
  while (box.children.length > 3) box.removeChild(box.firstChild);
  setTimeout(() => { if (div.parentNode) div.parentNode.removeChild(div); }, 3600);
}

export function floater(g, x, y, text, color) {
  const layer = document.getElementById('floaters');
  const div = document.createElement('div');
  div.className = 'floater';
  div.textContent = text;
  div.style.color = color || '#ffe9b0';
  div.style.left = `${x - g.cam.x}px`;
  div.style.top = `${y - g.cam.y}px`;
  layer.appendChild(div);
  setTimeout(() => { if (div.parentNode) div.parentNode.removeChild(div); }, 1450);
}

// ---------- crafting menu ----------

export function renderRecipes(g) {
  const box = document.getElementById('recipes');
  box.innerHTML = '';
  RECIPES.forEach((r, i) => {
    const afford = canAfford(g, r);
    const div = document.createElement('div');
    div.className = 'recipe';
    div.innerHTML =
      `<div class="rico">${r.icon}</div>` +
      `<div class="rbody"><div class="rname">${r.name} <span style="font-weight:normal;color:#6b4d24">[${i + 1}]</span></div>` +
      `<div class="rdesc">${r.desc}</div>` +
      `<div class="rcost">Cost: ${costText(g, r)}</div></div>` +
      `<button ${afford ? '' : 'disabled'}>Craft</button>`;
    div.querySelector('button').addEventListener('click', () => {
      g.craft(r.id);
      renderRecipes(g);
    });
    box.appendChild(div);
  });
}

export function openCraftMenu(g) {
  g.menuOpen = true;
  renderRecipes(g);
  document.getElementById('craftMenu').classList.add('on');
}

export function closeCraftMenu(g) {
  g.menuOpen = false;
  document.getElementById('craftMenu').classList.remove('on');
}

// ---------- screens ----------

export function showScreen(id) {
  for (const s of ['titleScreen', 'overScreen', 'winScreen']) {
    document.getElementById(s).classList.toggle('on', s === id);
  }
  document.getElementById('hud').classList.toggle('on', id === null);
}

export function tallyHTML(g) {
  return `<b>Days survived:</b> ${g.time.day} &nbsp;·&nbsp; <b>Nights survived:</b> ${g.stats.nights}<br>` +
    `<b>Gathered:</b> ${g.stats.gathered} &nbsp;·&nbsp; <b>Built:</b> ${g.stats.built} &nbsp;·&nbsp; <b>Grinners slain:</b> ${g.stats.killed}<br>` +
    `<b>Meals eaten:</b> ${g.stats.eaten} &nbsp;·&nbsp; <b>Fish caught:</b> ${g.inv.fish + g.gear.cooked}`;
}

export function showGameOver(g) {
  document.getElementById('overText').textContent =
    g.player.hp <= 0 && g.player.hunger <= 0
      ? 'Hunger and the dark were too much. The grinners howl over the empty shore.'
      : 'The grinners drag you into the fog. Marrow Isle keeps its secrets.';
  document.getElementById('overTally').innerHTML = tallyHTML(g);
  showScreen('overScreen');
}

export function showWin(g) {
  document.getElementById('winTally').innerHTML = tallyHTML(g);
  showScreen('winScreen');
}

export { phaseOf };
