# Marrow Isle — a survival game

[![Make.fun competition](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/lerrboyy/marrow-isle/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/lerrboyy/marrow-isle/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

**Marrow Isle** is a complete top-down 2D survival game, built for the
[best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200).
You are **Wren**, apprentice to a lighthouse keeper, washed onto a small foggy tidal
island when the supply boat founders. Gather by daylight, build before dusk, and
survive **3 nights** until the rescue dawn on Day 4 — while pale-eyed **grinners**
hunt in the dark.

## The loop

- **Day** — safe and generous. Chop driftwood on the shore, crack flint rocks,
  pick berries, tap pine sap, fish the spring (a timing minigame: press E when the
  gold needle is inside the green zone).
- **Dusk** — build. Craft a **campfire** (the heart of the night — its glow holds
  grinners back), a **shelter** (sleep to skip to dawn and heal), a **torch**
  (portable light that keeps grinners at arm's length) and a **spear** (longer reach,
  double damage). Every recipe spends a resource you might need another way.
- **Night** — the grinners come in packs of 2–4. They circle, telegraph a charge,
  and will not cross campfire light. Kill one and it drops cloth. Rain soaks the
  fire, so a fire left unfed goes out — tend it with driftwood (E beside it), or
  cook a raw fish over it instead.

Hunger drains constantly and faster when you dash; at zero hunger your health
drains. Eat berries, cook fish at a campfire, craft bandages from cloth + sap.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Move |
| Shift | Dash (costs hunger) |
| E | Gather / fish / tend fire / finish shelter / sleep at shelter |
| Click | Attack with your spear |
| C | Crafting menu |
| 1 | Toggle torch · 2 eat cooked fish · 3 eat berries · 4 use bandage |
| P / Esc | Pause |

## How to run

No build step, no network requests, no external assets — all art is procedural
canvas drawing and all sounds are synthesized with WebAudio.

```sh
# serve game/ with any static server, then open http://localhost:8000
python3 -m http.server 8000 --directory game
```

Or open `game/index.html` directly in desktop Chrome (best served over HTTP so
ES modules load).

## Screenshots

Four real renders of the game's own code, staged with the `?shot=` hook
(`dusk`, `day`, `night`, `craft`) — the game is fully playable with no staging.

1. `1-dusk-campfire.jpg` — Wren beside a lit campfire and a finished shelter, grinners at the treeline
2. `2-day-gathering.jpg` — bright meadow, chopping driftwood on the shore
3. `3-night-hunt.jpg` — dark blue night, torch lit, two grinners closing in
4. `4-crafting.jpg` — crafting menu open, inventory full, half-built shelter, rain starting

## Verified before submission

Play-tested in headless Chromium (Playwright) with **0 console errors and
0 page errors**: title → start → WASD movement → gather driftwood (E) → open
crafting (C) → build a campfire → night falls, a 2-grinner pack spawns and is
held by the firelight → spear swing lands (grinner 3 → 2 HP) → game over →
restart (R) → win screen path. No network requests: every request is localhost.
`main.ts` run twice into two directories produces byte-identical `dossier.json`
(483,037 bytes). Screenshots are 1280×800 JPEGs, each under 256 KiB.

## Structure

- `game/index.html` — page shell, canvas, HUD mounts
- `game/main.js` — bootstrap, game loop, state machine (title / play / game over / win)
- `game/world.js` — island terrain, day-night cycle, weather, light
- `game/player.js` — movement, dash, interaction, health and hunger
- `game/gather.js` — resource nodes, fishing minigame, pickup feedback
- `game/craft.js` — recipes, crafting menu, building placement
- `game/creatures.js` — grinner AI (circle, charge, fear of firelight)
- `game/hud.js` — hearts, hunger, inventory, day counter, toasts, menus
- `game/audio.js` — synthesized WebAudio sounds, no audio files
- `main.ts` — copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with `buildDossier`
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged

## License

MIT — see [LICENSE](LICENSE).
