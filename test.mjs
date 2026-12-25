// Pelita Pasang headless logic tests. Run: node test.mjs
import { WORLD, DISTRICTS, LANTERNS, PIERS, SPAWN, TIDE_BELLS, KITE_LAUNCHES,
  KITE_LANDINGS, SANDBARS, groundAt, isWater } from './game/src/worldMap.js';
import { createTideState, ringTideBell, updateTide, tideModeLabel, nearestBell,
  createGlideState, tryLaunchGlide, updateGlide, nearestLaunch, landingZoneAt,
  TIDE_HIGH, TIDE_LOW } from './game/src/tideBellKite.js';
import { ERRAND_KINDS, VILLAGE_ERRANDS, TIDE_RELICS, createErrandState,
  updateErrands, errandSummary, createRelicState, collectRelicsNear,
  relicCounts, windAt, sailingWindFactor, currentAt, applyCurrentsAndWind,
  relicPlacementReport } from './game/src/errandsAndRelics.js';
import { createPlayer, createBoat, tryBoardOrLeave, updatePlayer,
  throwThrowable, updateThrowable, nearestPier } from './game/src/playerBoat.js';
import { routeRibbonPoints } from './game/src/minimapHud.js';
import { createFishers, updateFishers } from './game/src/npcFishers.js';
import { createSoundKit } from './game/src/throwAndSound.js';

let pass = 0, total = 0;
const ok = (name, cond) => { total++; if (cond) pass++; else console.log('FAIL', name); };
const step = (p, b, input, secs, tide = 0.3) => {
  for (let t = 0; t < secs; t += 1 / 60) updatePlayer(p, b, input, 1 / 60, tide);
};

ok('5 districts', DISTRICTS.length === 5);
ok('5 lanterns', LANTERNS.length === 5);
ok('3 piers', PIERS.length === 3);
ok('sea is water', groundAt(1800, 2350, 0.3) === 'water');
ok('market is stone', groundAt(1740, 1160, 0.3) === 'stone');
ok('tide floods beach', groundAt(1000, 2050, 0) !== 'water' && groundAt(1000, 2050, 1) === 'water');
ok('spawn dry', !isWater(SPAWN.x, SPAWN.y, 0.5));
ok('nearestPier finds village pier', nearestPier({ x: 550, y: 2060 })?.id === 'pier-village');

// player moves east from spawn
const p1 = createPlayer(), b1 = createBoat();
step(p1, b1, { right: true }, 0.5);
ok('player moves', p1.x > SPAWN.x + 60 && p1.moving);

// player collides with the big banyan (520,1420) instead of passing through
const p2 = createPlayer(); p2.x = 400; p2.y = 1420;
step(p2, b1, { right: true }, 2);
ok('player collides', p2.x > 410 && p2.x < 520 - 40);

// boat: board at village pier, leave, board again, row south into open sea
const p3 = createPlayer(), b3 = createBoat();
p3.x = PIERS[0].x; p3.y = PIERS[0].y;
ok('board', tryBoardOrLeave(p3, b3, 0.3) === 'boarded' && p3.inBoat);
ok('leave', tryBoardOrLeave(p3, b3, 0.3) === 'left' && !p3.inBoat);
ok('re-board', tryBoardOrLeave(p3, b3, 0.3) === 'boarded');
const y0 = b3.y;
step(p3, b3, { down: true }, 2.5);
ok('boat rows', b3.y > y0 + 150 && p3.y === b3.y && b3.speed > 50);

// throwable arcs and lands
const p4 = createPlayer();
const stone = throwThrowable(p4, 'stone', 0);
let landed = false;
for (let i = 0; i < 300 && !landed; i++) landed = updateThrowable(stone, 1 / 60);
ok('throwable lands', landed && stone.landed && stone.z === 0 && stone.x > p4.x + 100);
const bottle = throwThrowable(p4, 'bottle', Math.PI / 2);
for (let i = 0; i < 300; i++) updateThrowable(bottle, 1 / 60);
ok('bottle lands south', bottle.landed && bottle.y > p4.y + 80);

// route ribbon spawn -> market lantern follows paths
const pts = routeRibbonPoints({ x: SPAWN.x, y: SPAWN.y }, LANTERNS[1]);
ok('route ribbon non-empty', Array.isArray(pts) && pts.length >= 3 &&
  pts.every((q) => Number.isFinite(q.x) && Number.isFinite(q.y)));

// NPC fishers wander when player is far away
const npcs = createFishers();
const before = npcs.map((n) => ({ x: n.x, y: n.y }));
for (let i = 0; i < 80; i++) updateFishers(npcs, 0.1, { x: -9999, y: -9999 });
ok('npcs exist', npcs.length >= 10);
ok('npc update moves', npcs.some((n, i) => Math.hypot(n.x - before[i].x, n.y - before[i].y) > 5));

// sound kit is headless-safe (no AudioContext in node)
let soundOk = true;
try {
  const s = createSoundKit();
  s.unlock(); s.throwWhoosh('stone'); s.landOnSurface('bottle', 'stone', 0);
  s.landOnSurface('stone', 'water', 0.5); s.bell(); s.lanternLit();
  s.dogBark(120); s.footsteps('grass', false); s.boatSplash();
  s.setRain(0.5); s.setWaves(0.5); s.uiClick(); s.pickup(); s.gull(300);
  s.thunder(0.6); s.winChime(); s.setMasterVolume(0.5); s.suspend(); s.resume();
} catch (e) { soundOk = false; console.log('sound threw', e.message); }
ok('sound kit no-throw', soundOk);

// errands: count, kinds and district coverage
ok('24 errands', VILLAGE_ERRANDS.length === 24);
ok('8 errand kinds', Object.keys(ERRAND_KINDS).length === 8 &&
  VILLAGE_ERRANDS.every((e) => ERRAND_KINDS[e.kind]));
ok('all errand kinds used',
  new Set(VILLAGE_ERRANDS.map((e) => e.kind)).size === 8);
ok('errands span 5 districts',
  new Set(VILLAGE_ERRANDS.map((e) => e.district)).size === 5 &&
  VILLAGE_ERRANDS.every((e) => DISTRICTS.some((d) => d.id === e.district)));
ok('errand ids unique + rewards sane',
  new Set(VILLAGE_ERRANDS.map((e) => e.id)).size === VILLAGE_ERRANDS.length &&
  VILLAGE_ERRANDS.every((e) => e.radius > 0 && e.reward.coins > 0));

// errand progression: deliver pickup then drop-off completes and pays
const es1 = createErrandState();
const deliver = VILLAGE_ERRANDS[0];
const carrier = { x: deliver.fromSpot.x, y: deliver.fromSpot.y, inBoat: false };
const pickupEv = updateErrands(es1, carrier, {});
ok('deliver pickup', es1.carrying === deliver.id &&
  pickupEv.some((e) => e.type === 'errand-pickup'));
carrier.x = deliver.toSpot.x; carrier.y = deliver.toSpot.y;
const dropEv = updateErrands(es1, carrier, {});
ok('deliver completes + pays', es1.carrying === null &&
  es1.completedIds.includes(deliver.id) && es1.coins === deliver.reward.coins &&
  dropEv.some((e) => e.type === 'errand-complete' && e.errandId === deliver.id));

// errand progression: visit completes on arrival; summary tracks it
const es2 = createErrandState();
const visit = VILLAGE_ERRANDS.find((e) => e.kind === 'visit');
updateErrands(es2, { x: visit.toSpot.x, y: visit.toSpot.y, inBoat: false }, {});
const sum2 = errandSummary(es2);
ok('visit completes', es2.completedIds.includes(visit.id) &&
  sum2.done === es2.completedIds.length && sum2.total === VILLAGE_ERRANDS.length &&
  sum2.active && !es2.completedIds.includes(sum2.active.id));

// errand progression: light needs the lit lantern, gather needs the count
const es3 = createErrandState();
const light = VILLAGE_ERRANDS.find((e) => e.kind === 'light');
updateErrands(es3, { x: SPAWN.x, y: SPAWN.y, inBoat: false }, {});
ok('light waits for lantern', !es3.completedIds.includes(light.id));
updateErrands(es3, { x: SPAWN.x, y: SPAWN.y, inBoat: false },
  { litLanternIds: [light.lanternId] });
ok('light completes when lit', es3.completedIds.includes(light.id));
const gather = VILLAGE_ERRANDS.find((e) => e.kind === 'gather');
updateErrands(es3, { x: gather.toSpot.x, y: gather.toSpot.y, inBoat: false },
  { relicsPicked: gather.need });
ok('gather completes at need', es3.completedIds.includes(gather.id) &&
  es3.gathered[gather.id] === gather.need);

// relics: count, land/sea split, pickup near a relic (once only)
ok('30 relics, 8 at sea', TIDE_RELICS.length === 30 &&
  TIDE_RELICS.filter((r) => r.sea).length === 8);
const rs1 = createRelicState();
const landRelic = TIDE_RELICS.find((r) => !r.sea);
const got = collectRelicsNear(rs1, { x: landRelic.x, y: landRelic.y, inBoat: false });
ok('relic pickup near', got.length === 1 && got[0].relicId === landRelic.id &&
  relicCounts(rs1).found === 1 && rs1.value === landRelic.value);
ok('relic pickup once', collectRelicsNear(rs1,
  { x: landRelic.x, y: landRelic.y, inBoat: false }).length === 0);
const seaRelic = TIDE_RELICS.find((r) => r.sea);
ok('sea relic needs boat', collectRelicsNear(rs1,
  { x: seaRelic.x, y: seaRelic.y, inBoat: false }).length === 0 &&
  collectRelicsNear(rs1, { x: seaRelic.x, y: seaRelic.y, inBoat: true }).length === 1);
ok('relic far away not picked', collectRelicsNear(createRelicState(),
  { x: SPAWN.x, y: SPAWN.y, inBoat: false }).length === 0);

// currents push east in the south sea and out of the bay
const southCurrent = currentAt(1800, 2350, 0.3, 0);
ok('south current eastward', southCurrent.vx > 10 && southCurrent.name === 'Arus Selatan');
const bayCurrent = currentAt(2900, 1075, 0.5, 0);
ok('bay current eastward', bayCurrent.vx > 10);
const stillBoat = { x: 1800, y: 2350, vx: 0, vy: 0, angle: 0 };
const seaState = applyCurrentsAndWind(stillBoat, 0.1, 0, 0.3);
ok('current drifts boat east', stillBoat.vx > 0 && seaState.drift > 0 &&
  seaState.current && seaState.current.vx > 0);

// wind: tailwind boosts, headwind penalises, beam in between
const wind = windAt(0);
const tail = sailingWindFactor(wind.angle, 0);
const head = sailingWindFactor(wind.angle + Math.PI, 0);
const beam = sailingWindFactor(wind.angle + Math.PI / 2, 0);
ok('wind factor direction', tail > 1.2 && head < 0.9 && beam > head && beam < tail);
ok('wind veers over time', Math.abs(windAt(60).angle - wind.angle) > 0.5);

// placement: report agrees land dry / sea wet, everything in-world
const report = relicPlacementReport();
ok('relic placement report ok', report.length === TIDE_RELICS.length &&
  report.every((r) => r.ok));
ok('relics + errand spots in-world',
  TIDE_RELICS.every((r) => r.x >= 0 && r.x <= WORLD.w && r.y >= 0 && r.y <= WORLD.h) &&
  VILLAGE_ERRANDS.every((e) => e.toSpot.x >= 0 && e.toSpot.x <= WORLD.w &&
    e.toSpot.y >= 0 && e.toSpot.y <= WORLD.h &&
    (!e.fromSpot || (e.fromSpot.x >= 0 && e.fromSpot.x <= WORLD.w &&
      e.fromSpot.y >= 0 && e.fromSpot.y <= WORLD.h))));


// ---- v4: tide bell flips the sea, sandbars surface and drown
ok('5 tide bells, one per district', TIDE_BELLS.length === 5 &&
  new Set(TIDE_BELLS.map((b) => b.district)).size === 5);
ok('4 kite launches + 4 landing rings',
  KITE_LAUNCHES.length === 4 && KITE_LANDINGS.length === 4);
ok('3 sandbars', SANDBARS.length === 3);
ok('bay sandbar dry at low, drowned at high',
  groundAt(2650, 1075, TIDE_LOW) === 'sand' &&
  groundAt(2650, 1075, TIDE_HIGH) === 'water');
ok('bay shore road floods at high, dry at low',
  groundAt(2950, 839, TIDE_LOW) !== 'water' &&
  groundAt(2950, 839, TIDE_HIGH) === 'water');
ok('east coast road floods at high',
  groundAt(2900, 1870, TIDE_LOW) !== 'water' &&
  groundAt(2900, 1870, TIDE_HIGH) === 'water');
ok('lanterns + spawn stay dry at high tide',
  LANTERNS.every((l) => !isWater(l.x, l.y, TIDE_HIGH)) &&
  !isWater(SPAWN.x, SPAWN.y, TIDE_HIGH));

const bellState = createTideState();
ok('bell needs a bell post', ringTideBell(bellState, { x: 1800, y: 1400 }, 0.2) === null &&
  !bellState.manual);
ok('nearest bell from spawn is village bell',
  nearestBell({ x: SPAWN.x, y: SPAWN.y }, 99999)?.id === 'bell-village');
const ring1 = ringTideBell(bellState, { x: SPAWN.x, y: SPAWN.y }, 0.2);
ok('first ring floods to HIGH', ring1?.mode === 'high' &&
  bellState.target === TIDE_HIGH && tideModeLabel(bellState, 0.2) === 'TIDE HIGH');
let tideNow = 0.2;
for (let i = 0; i < 600; i++) tideNow = updateTide(bellState, tideNow, 1 / 60, 0.2);
ok('tide swings up to HIGH target', Math.abs(tideNow - TIDE_HIGH) < 0.001);
const ring2 = ringTideBell(bellState, { x: SPAWN.x, y: SPAWN.y }, tideNow);
ok('second ring drains to LOW', ring2?.mode === 'low' &&
  bellState.target === TIDE_LOW && tideModeLabel(bellState, tideNow) === 'TIDE LOW');
for (let i = 0; i < 900; i++) tideNow = updateTide(bellState, tideNow, 1 / 60, 0.9);
ok('tide swings down to LOW target (bell beats clock)',
  Math.abs(tideNow - TIDE_LOW) < 0.001 && bellState.rings === 2);
ok('auto tide before first ring', updateTide(createTideState(), 0.15, 0.016, 0.5) === 0.5);

// bell + glide errands complete from their events
const esBell = createErrandState();
updateErrands(esBell, { x: SPAWN.x, y: SPAWN.y, inBoat: false },
  { bellRings: [{ mode: 'high' }] });
ok('bell errand completes on HIGH ring',
  esBell.completedIds.includes('errand-bell-flood-bay') &&
  !esBell.completedIds.includes('errand-bell-drain-sandbar'));
updateErrands(esBell, { x: SPAWN.x, y: SPAWN.y, inBoat: false },
  { bellRings: [{ mode: 'low' }] });
ok('bell errand completes on LOW ring',
  esBell.completedIds.includes('errand-bell-drain-sandbar'));
const esGlide = createErrandState();
updateErrands(esGlide, { x: 2940, y: 785, inBoat: false },
  { glideLandings: [{ x: 2940, y: 785 }] });
ok('glide errand completes on ring landing',
  esGlide.completedIds.includes('errand-glide-bay-landing'));
const esSand = createErrandState();
updateErrands(esSand, { x: 2650, y: 1075, inBoat: true }, {});
ok('sandbar visit needs feet, not hull',
  !esSand.completedIds.includes('errand-visit-bay-sandbar'));
updateErrands(esSand, { x: 2650, y: 1075, inBoat: false }, {});
ok('sandbar visit completes on foot',
  esSand.completedIds.includes('errand-visit-bay-sandbar'));

// ---- v4: kite glide launches, steers, lands in the ring
const gp = createPlayer(), glide1 = createGlideState();
ok('kite needs a high point', tryLaunchGlide(gp, glide1, {}) === null && !glide1.active);
gp.x = KITE_LAUNCHES[0].x; gp.y = KITE_LAUNCHES[0].y;
ok('nearest launch is lighthouse kite',
  nearestLaunch(gp)?.id === 'kite-lighthouse');
const launched = tryLaunchGlide(gp, glide1, { down: true, left: true });
ok('kite launches airborne', !!launched && glide1.active && glide1.alt > 100);
const gx0 = gp.x, gy0 = gp.y;
let landing = null;
for (let i = 0; i < 900 && !landing; i++) {
  landing = updateGlide(gp, glide1, { down: true, left: true }, 1 / 60, TIDE_HIGH);
}
ok('glide travels and lands', !!landing && !glide1.active &&
  Math.hypot(gp.x - gx0, gp.y - gy0) > 700 && glide1.landings === 1);
ok('glide trail recorded', glide1.trail.length > 10);
ok('landing ring lookup', landingZoneAt(2940, 785)?.id === 'land-bay-pier' &&
  landingZoneAt(1800, 1400) === null);
// splash landing washes up at a ring instead of stranding the player
const sp = createPlayer(), glide2 = createGlideState();
sp.x = KITE_LAUNCHES[0].x; sp.y = KITE_LAUNCHES[0].y;
tryLaunchGlide(sp, glide2, { right: true });
sp.x = 3200; sp.y = 1150; glide2.alt = 0.1; glide2.angle = 0;
const splash = updateGlide(sp, glide2, {}, 1 / 60, TIDE_HIGH);
ok('water landing splashes to a ring', !!splash && splash.water &&
  !!splash.washedTo && !isWater(sp.x, sp.y, TIDE_HIGH));

console.log(`PASS ${pass}/${total}`);
process.exit(pass === total ? 0 : 1);
