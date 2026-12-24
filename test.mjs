// Pelita Pasang headless logic tests. Run: node test.mjs
import { DISTRICTS, LANTERNS, PIERS, SPAWN, groundAt, isWater } from './game/src/worldMap.js';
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

console.log(`PASS ${pass}/${total}`);
process.exit(pass === total ? 0 : 1);
