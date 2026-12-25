[![make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/neww-user-bug/pelita-pasang-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/neww-user-bug/pelita-pasang-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

# PELITA PASANG — Ring the Tide Bell: Flood or Drain 5 Districts • 24 Errands • 30 Relics • Sail, Glide a Kite, Light 5 Lanterns

One seamless coastal open world (plain canvas 2D, no libraries, offline): **5 districts**
to roam — Kampung Panggung, Pasar Pelita, Dermaga Selatan, Hutan Bakau, Bukit Mercusuar —
**5 tide lanterns** to light in **any order**, **24 village errands** and **30 hidden relics**,
travelled **on foot, by boat, or gliding a layangan kite**. The transformative rule is the
**tide bell**: ring a bell post (one per district) and the whole sea answers — **TIDE HIGH**
floods the low shore roads and opens the boat routes, **TIDE LOW** drains the bay and
exposes **sandbar causeways** you can walk across (where boats ground). Flood or drain,
then sail, walk or glide the route the water just made. Throwing stones, bottles and cans
makes splashes and clatter that villagers hear and turn toward.

There is more to do than the lanterns. Twenty-four village errands send you carrying,
fetching, delivering, throwing, sailing, bell-ringing and kite-gliding your way across
the coast, and thirty tide relics lie hidden on land, at sea and on the sandbars that
only surface at low tide. Villagers go about their own rounds — fishers, sellers,
children and elders with errands of their own — and they notice what you do: thrown
stones, bottles and cans splash and clatter where they land, and sound carries. At sea,
currents drift the hull sideways and the sailing wind hurries a tailwind crossing or
makes a headwind one labour, so the water is a route to read, not just to cross.

## How to play

- **WASD / arrow keys** — move: walk the lanes, wade the shallows, steer the boat
- **Shift** — run
- **E** — interact: light a lantern, talk to a villager, board or leave the boat
- **Q** — throw the selected object toward where you face (or toward the mouse)
- **1 / 2 / 3** — choose stone, bottle or can to throw
- **B** (or the 🔔 button) — ring the tide bell at a bell post: flood to TIDE HIGH or drain to TIDE LOW
- **G** (or the 🪁 button) — launch a layangan kite from a high point and glide; WASD steers, Shift dives, land in a pink ring
- **N** — pin the next village errand and show its objective
- **M** or **Tab** — open or fold away the full shore chart (a minimap rides in the corner)
- **Esc** — close the shore chart

Light all five lanterns, in any order. Until you first ring a bell the tide climbs on
its own; after that the bell owns the sea. Watch the tide panel — TIDE HIGH drowns the
low roads and floats the boat routes, TIDE LOW surfaces the sandbar causeways and their
relics. Between lanterns, follow the pinned errand, glide the bay from the lighthouse,
hunt the tide relics, mind the currents and wind when sailing, and listen — a
well-thrown bottle can turn heads.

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
- `game/src/errandsAndRelics.js` — the 24 village errands, 30 tide relics, sea currents
  and sailing wind, plus their markers and HUD.
- `game/src/tideBellKite.js` — the tide bell (flood/drain), sandbar signs, layangan
  kite glide physics and drawing.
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
