[![make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/neww-user-bug/pelita-pasang-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/neww-user-bug/pelita-pasang-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

# Pelita Pasang — Tide Lanterns

A seamless coastal open world in plain canvas 2D — no libraries, no network, runs offline.
At dusk in a stilt-house fishing village, five tide lanterns guard the shore paths and the
water is turning. Wander freely between village lanes, mangrove shallows, a jetty and open
sea; board the boat to cross water you cannot wade, and light every lantern before the
rising tide floods the road home. Thrown stones, bottles and cans splash and clatter where
they land — sound carries across the shore, and the village notices.

## How to play

- **WASD / arrow keys** — move (walk the lanes, wade the shallows, steer the boat)
- **Shift** — run
- **E** — interact: light a lantern, talk, board or leave the boat
- **Q** — throw the selected object toward where you face
- **Tab** or **1 / 2 / 3** — choose stone, bottle or can
- **M** — open or fold away the full shore chart (a minimap rides in the corner)

Light all five lanterns, in any order, before the tide clock runs out. Watch the tide
panel: as the water rises, low paths flood and the boat becomes the only way through.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
node main.ts         # hand the entry in: copies game/ + screenshots/ and writes the dossier
```

## File map

- `game/index.html` — page shell: 1280×720 stage, HUD (task, tide, lanterns, hint),
  minimap, full-map overlay and title card; loads `game/src/main.js` as a module.
- `game/src/worldMap.js` — world layout: zones, paths, water, lanterns, collisions.
- `game/src/renderCoast.js` — canvas rendering of the coast, village and sea.
- `game/src/playerBoat.js` — player movement, wading and boat handling.
- `game/src/throwAndSound.js` — thrown objects, per-surface sound and reactions.
- `game/src/npcFishers.js` — fisher NPCs, dialogue and patrols.
- `game/src/minimapHud.js` — minimap, full shore chart and HUD panels.
- `game/src/main.js` — main loop, input, tide clock, lantern objective and shots.
- `main.ts` — entry hand-in: copies `game/` and `screenshots/` to the output directory
  and writes `dossier.json` with the vendored make.fun library.
- `serve.ts` — tiny local static server for playtesting.
- `shots.json` — screenshot shot list for the entry cover images.
- `screenshots/` — cover and gameplay screenshots (first by name is the cover).
- `vendor/makefun-game.ts` — vendored make.fun dossier library (unchanged).
- `.makefun/owner.json` — payout wallet for this entry.
- `LICENSE` — licence for the entry.
