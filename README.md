[![make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/neww-user-bug/pelita-pasang-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/neww-user-bug/pelita-pasang-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

# Pelita Pasang — 5 Districts, 5 Lanterns, 16 Errands, 22 Relics

One seamless coastal open world (plain canvas 2D, no libraries, offline): **5 districts**
to roam — Kampung Panggung, Pasar Pelita, Dermaga Selatan, Hutan Bakau, Bukit Mercusuar —
**5 tide lanterns** to light in **any order**, **16 village errands** and **22 hidden relics**,
travelled **on foot or by boat**. The transformative rule is the **rising tide**: as the
pasang climbs it floods the low roads and shallows, cutting land routes and forcing you
onto the water, while **throwing stones, bottles and cans** makes splashes and clatter
that villagers hear and turn toward. Beat the flood home before the shore paths drown.
The first screen says it in one banner — **5 lanterns · 5 districts · 16 errands ·
22 relics · sail or walk · the tide floods the roads** — over the living village,
and the amber route ribbon of glowing waypoint beads leads to the next dark lantern.

There is more to do than the lanterns. Sixteen village errands send you carrying, fetching,
delivering and throwing your way across the coast, and twenty-two tide relics lie hidden
on land and at sea for anyone who explores. Villagers go about their own rounds — fishers,
sellers, children and elders with errands of their own — and they notice what you do:
thrown stones, bottles and cans splash and clatter where they land, and sound carries.
At sea, currents drift the hull sideways and the sailing wind hurries a tailwind crossing
or makes a headwind one labour, so the water is a route to read, not just to cross.

## How to play

- **WASD / arrow keys** — move: walk the lanes, wade the shallows, steer the boat
- **Shift** — run
- **E** — interact: light a lantern, talk to a villager, board or leave the boat
- **Q** — throw the selected object toward where you face (or toward the mouse)
- **1 / 2 / 3** — choose stone, bottle or can to throw
- **N** — pin the next village errand and show its objective
- **M** or **Tab** — open or fold away the full shore chart (a minimap rides in the corner)
- **Esc** — close the shore chart

Light all five lanterns, in any order, before the tide clock runs out. Watch the tide
panel: as the water rises, low paths flood, shallows deepen and the boat becomes the only
way through. Between lanterns, follow the pinned errand, hunt the tide relics, mind the
currents and wind when sailing, and listen — a well-thrown bottle can turn heads.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
node main.ts         # hand the entry in: copies game/ + screenshots/ and writes the dossier
```

## File map

- `game/index.html` — page shell: 1280×720 stage, HUD (task, tide, lanterns, hint),
  minimap, full-map overlay and title card; loads `game/src/main.js` as a module.
- `game/src/worldMap.js` — world layout: the five districts, landmarks, paths, water,
  piers, lanterns, props and collisions.
- `game/src/renderCoast.js` — canvas rendering of the coast, districts and sea.
- `game/src/playerBoat.js` — player movement on foot, wading and boat handling.
- `game/src/throwAndSound.js` — throwables, per-surface sound and villager reactions.
- `game/src/npcFishers.js` — NPC villagers, dialogue, errand rounds and patrols.
- `game/src/errandsAndRelics.js` — the 16 village errands, 22 tide relics, sea currents
  and sailing wind, plus their markers and HUD.
- `game/src/minimapHud.js` — minimap, full shore chart and HUD panels.
- `game/src/main.js` — main loop, input, tide clock, tide flooding, lantern objective,
  errand/relic/sea updates and shots.
- `main.ts` — entry hand-in: copies `game/` and `screenshots/` to the output directory
  and writes `dossier.json` with the vendored make.fun library.
- `serve.ts` — tiny local static server for playtesting.
- `shots.json` — screenshot shot list for the entry cover images.
- `screenshots/` — cover and gameplay screenshots (first by name is the cover).
- `vendor/makefun-game.ts` — vendored make.fun dossier library (unchanged).
- `.makefun/owner.json` — payout wallet for this entry.
- `LICENSE` — licence for the entry.
