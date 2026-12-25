// Pelita Pasang — Tide Lanterns: integration layer wiring world, renderer,
// player/boat, sound, fishers and HUD into one open-world errand.
import { WORLD, DISTRICTS, LANDMARKS, LANTERNS, PIERS, SPAWN, groundAt, districtAt, isWater } from './worldMap.js';
import { drawWorld, drawCharacter } from './renderCoast.js';
import { createPlayer, createBoat, updatePlayer, tryBoardOrLeave, throwThrowable, updateThrowable } from './playerBoat.js';
import { createSoundKit } from './throwAndSound.js';
import { createFishers, updateFishers } from './npcFishers.js';
import { drawMinimap, drawFullMap, routeRibbonPoints, updateHud } from './minimapHud.js';
import { createTideState, ringTideBell, updateTide, tideModeLabel, nearestBell,
  createGlideState, tryLaunchGlide, updateGlide, nearestLaunch,
  drawTideBells, drawKiteSpots, drawKiteGlide, drawTideSigns } from './tideBellKite.js';
import { createErrandState, createRelicState, updateErrands, collectRelicsNear,
  applyCurrentsAndWind, pinNextErrand, activeErrand, errandObjective,
  errandSummary, relicCounts, drawRelicMarkers, drawCurrentArrows,
  drawErrandTargetMarker, drawErrandsRelicsHud } from './errandsAndRelics.js';

const VIEW_W = 1280;
const VIEW_H = 720;
const TIDE_SECONDS = 8 * 60; // tide climbs 0.15 -> 0.95 over eight minutes
const THROW_KIND_ORDER = ['stone', 'bottle', 'can'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
const smooth = (t) => { const s = clamp(t, 0, 1); return s * s * (3 - 2 * s); };
const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);

const canvas = $('game');
const ctxOf = (el) => (el && el.getContext ? el.getContext('2d') : null);
const ctx = ctxOf(canvas);
const minimapCtx = ctxOf($('minimap'));
const fullmapCtx = ctxOf($('fullmap'));
const titleCard = $('title-card');
const mapOverlay = $('map-overlay');
if (canvas) { canvas.width = VIEW_W; canvas.height = VIEW_H; }

// Fit the 16:9 stage inside whatever window we are given.
function fitStage() {
  if (typeof window === 'undefined') return;
  const stage = $('stage');
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  const w = `${Math.floor(VIEW_W * scale)}px`;
  const h = `${Math.floor(VIEW_H * scale)}px`;
  const el = stage || canvas;
  if (el) { el.style.width = w; el.style.height = h; }
}
if (typeof window !== 'undefined') {
  window.addEventListener('resize', fitStage);
  fitStage();
}

const player = createPlayer();
const boat = createBoat();
const npcs = createFishers();
const sound = createSoundKit();
const lanternsLit = new Set();
const throwables = [];
const particles = [];
const errands = createErrandState(); // 24 village errands, one pinned
const relics = createRelicState(); // 30 tide relics, land + sea + sandbar
const throwLandings = []; // throws landed this frame, for throw errands
let seaInfo = null; // last applyCurrentsAndWind reading, for HUD + drift
const tideState = createTideState(); // bell owns the sea after first ring
const glide = createGlideState(); // layangan kite flight
const bellRings = []; // rings this frame, for bell errands
const glideLandings = []; // kite landings this frame, for glide errands
const camera = { x: 0, y: 0, w: VIEW_W, h: VIEW_H };
let camBiasX = 0; // shot staging only: centre the hull against look-ahead
let camBiasY = 0; // shot staging only: frame a landmark above the player
let viewZoom = 1; // shot staging only: >1 cover/market, <1 whole lighthouse
const viewW = () => VIEW_W / viewZoom;
const viewH = () => VIEW_H / viewZoom;

let time = 0; // seconds since load (animation)
let playTime = 0; // seconds since title dismissed
let tide = 0.15, rain = 0;
let started = false; // title dismissed, audio unlocked
let mapOpen = false, won = false;
let selectedKind = 'stone';
let throwCooldown = 0;
let bannerText = '', bannerTimer = 0;
let districtBannerTimer = 0;
let currentDistrict = null;
let target = null, routePoints = [];
let routeTimer = 0, hintText = '';
let tideWarned = false, frameCount = 0, audioTimer = 0;

const keys = { up: false, down: false, left: false, right: false, run: false };
const mouse = { x: VIEW_W / 2, y: VIEW_H / 2, seen: false };

// Guard dogs: one per guarded lantern, posted a few steps from the flame.
const dogs = LANTERNS.filter((l) => l.guarded).map((l, i) => {
  const hx = l.x + (i % 2 === 0 ? 74 : -74);
  return { x: hx, y: l.y + 46, homeX: hx, homeY: l.y + 46, lanternId: l.id,
    state: 'guard', dir: 1, tx: l.x, ty: l.y, distractTimer: 0, barkCooldown: 0 };
});

function nearestUnlit() {
  let best = null;
  let bestD = Infinity;
  for (const l of LANTERNS) {
    if (lanternsLit.has(l.id)) continue;
    const d = dist(player.x, player.y, l.x, l.y);
    if (d < bestD) { bestD = d; best = l; }
  }
  return best;
}

function refreshRoute() {
  target = nearestUnlit();
  routePoints = target ? routeRibbonPoints(player, target) : [];
  routeTimer = 0.5; // refresh twice a second while walking
}

function setBanner(text, seconds = 3.2) { bannerText = text; bannerTimer = seconds; }

function burstSparks(x, y, count, colors) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 150;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90,
      life: 0.9 + Math.random() * 0.9, age: 0,
      color: colors[i % colors.length], size: 2 + Math.random() * 3 });
  }
}

const dogGuarding = (lantern) => dogs.find((d) => d.lanternId === lantern.id) || null;

// True when a watchful dog makes lighting this lantern impossible right now.
function dogBlocks(lantern) {
  const dog = dogGuarding(lantern);
  if (!dog || dog.state === 'distracted' || rain >= 0.5) return false;
  return dist(player.x, player.y, dog.x, dog.y) < 170;
}

function lightLantern(lantern) {
  lanternsLit.add(lantern.id);
  sound.lanternLit();
  burstSparks(lantern.x, lantern.y - 34, 42, ['#ffd34d', '#ffb347', '#fff3d6']);
  const n = lanternsLit.size;
  if (n >= LANTERNS.length) {
    won = true;
    setBanner('All five lanterns lit — the village sleeps safe', 6);
    sound.winChime();
    for (const l of LANTERNS) burstSparks(l.x, l.y - 40, 30, ['#ffd34d', '#7fd4c9', '#ff8fa3']);
    burstSparks(player.x, player.y - 30, 70, ['#ffd34d', '#7fd4c9', '#ff8fa3']);
  } else {
    setBanner(`Lantern lit — ${lantern.name} (${n}/${LANTERNS.length})`, 3.4);
  }
  refreshRoute();
}

function interact() {
  const moved = tryBoardOrLeave(player, boat, tide);
  if (moved === 'boarded') {
    sound.boatSplash();
    setBanner('Aboard — row with WASD, E to step ashore at a pier', 2.6);
    return;
  }
  if (moved === 'left') { sound.boatSplash(); setBanner('Ashore', 1.6); return; }
  let nearest = null;
  let nearestD = 90;
  for (const l of LANTERNS) {
    if (lanternsLit.has(l.id)) continue;
    const d = dist(player.x, player.y, l.x, l.y);
    if (d < nearestD) { nearestD = d; nearest = l; }
  }
  if (!nearest) return;
  if (dogBlocks(nearest)) {
    hintText = 'The guard dog watches — throw something (Q) or wait for rain';
    const dog = dogGuarding(nearest);
    if (dog) sound.dogBark(dist(player.x, player.y, dog.x, dog.y));
    return;
  }
  lightLantern(nearest);
}

function throwSelected(aimAngle) {
  if (throwCooldown > 0) return;
  const angle = Number.isFinite(aimAngle) ? aimAngle
    : (Number.isFinite(player.faceAngle) ? player.faceAngle : Math.PI / 2);
  const p = throwThrowable(player, selectedKind, angle);
  if (!p) return;
  p.age = 0;
  throwables.push(p);
  throwCooldown = 0.45;
  sound.throwWhoosh(selectedKind);
}

function ringBell() {
  if (player.inBoat || glide.active) {
    hintText = 'Step ashore to ring the tide bell (B)';
    return;
  }
  const result = ringTideBell(tideState, player, tide);
  if (!result) {
    const near = nearestBell(player, 99999);
    hintText = near
      ? `🔔 Find a tide-bell post — nearest ${near.name}, ${Math.round(near.dist / 12)} m (B)`
      : '🔔 Find a tide-bell post (B)';
    setBanner(hintText, 2.6);
    return;
  }
  bellRings.push({ mode: result.mode, bellId: result.bell.id });
  if (sound.bell) sound.bell();
  burstSparks(result.bell.x, result.bell.y - 70, 36, ['#7fd4c9', '#ffe9b0', '#ffffff']);
  setBanner(result.mode === 'high'
    ? '🔔 TIDE HIGH — air naik! Jalan rendah banjir, jalur perahu terbuka 🌊'
    : '🔔 TIDE LOW — air surut! Jembatan pasir muncul, jalan kaki menyeberang 🏝', 4.2);
  hintText = result.mode === 'high'
    ? '🌊 Flooded roads — sail or glide (G), or ring B again to drain'
    : '🏝 Sandbars exposed — walk the causeways, ring B again to flood';
}

function launchKite() {
  if (glide.active) return;
  const launch = tryLaunchGlide(player, glide, keys);
  if (!launch) {
    const near = nearestLaunch(player, 99999);
    hintText = near
      ? `🪁 Kite launches are on high points — nearest ${near.name}, ${Math.round(near.dist / 12)} m (G)`
      : '🪁 Find a kite launch on a high point (G)';
    setBanner(hintText, 2.6);
    return;
  }
  burstSparks(player.x, player.y - 30, 24, ['#ff9ec4', '#ffd23e', '#7fd4c9']);
  setBanner(`🪁 Terbang dari ${launch.name} — WASD steer, Shift dive, land in a pink ring`, 3.4);
}

function onThrowableLanded(p) {
  throwLandings.push({ x: p.x, y: p.y }); // throw errands read this
  sound.landOnSurface(p.kind, groundAt(p.x, p.y, tide), rain);
  burstSparks(p.x, p.y, 8, ['#cfe8ff', '#e3c98f', '#ffffff']);
  for (const dog of dogs) {
    if (dist(dog.x, dog.y, p.x, p.y) <= 260) {
      dog.state = 'distracted';
      dog.tx = p.x;
      dog.ty = p.y;
      dog.distractTimer = 9;
      sound.dogBark(dist(player.x, player.y, dog.x, dog.y));
    }
  }
}

function updateThrowables(dt) {
  for (let i = throwables.length - 1; i >= 0; i--) {
    const p = throwables[i];
    const wasLanded = p.landed;
    if (updateThrowable(p, dt) && !wasLanded) onThrowableLanded(p);
    if (p.landed && (p.age = (p.age || 0) + dt) > 6) throwables.splice(i, 1);
  }
}

// Errands, relics and the sea, once per frame after the player has moved:
// pickups/completions from position + lit lanterns + throw landings, relic
// pickup on foot or from the hull, and current drift + wind on the boat.
function updateErrandsRelicsSea(dt) {
  if (player.inBoat) {
    seaInfo = applyCurrentsAndWind(boat, dt, playTime, tide);
    // Wind scales drive: tailwinds hurry her, headwinds make her labour.
    if (boat.speed > 4) {
      boat.speed = clamp(boat.speed * (1 + (seaInfo.windFactor - 1) * dt * 1.1), 0, 380);
    }
    // Currents carry the hull sideways of her heading (playerBoat owns
    // speed/angle, so drift is a separate displacement, land-checked).
    const cur = seaInfo.current;
    if (cur && (cur.vx || cur.vy)) {
      const nx = clamp(boat.x + cur.vx * dt * 0.6, 30, WORLD.w - 30);
      const ny = clamp(boat.y + cur.vy * dt * 0.6, 30, WORLD.h - 30);
      if (isWater(nx, boat.y, tide)) boat.x = nx;
      if (isWater(boat.x, ny, tide)) boat.y = ny;
      player.x = boat.x;
      player.y = boat.y;
    }
    boat.vx = Math.cos(boat.angle) * boat.speed + (cur ? cur.vx * 0.6 : 0);
    boat.vy = Math.sin(boat.angle) * boat.speed + (cur ? cur.vy * 0.6 : 0);
    player.vx = boat.vx;
    player.vy = boat.vy;
  } else {
    seaInfo = applyCurrentsAndWind(boat, 0, playTime, tide); // wind reading only
  }
  const picked = collectRelicsNear(relics, player.inBoat ? boat : player,
    { inBoat: !!player.inBoat });
  for (const ev of picked) {
    setBanner(ev.message, 2.8);
    hintText = `Relik ${relicCounts(relics).found}/${relicCounts(relics).total} — ${ev.name}`;
    burstSparks(player.x, player.y - 18, 16, ['#ffe9b0', '#7fd4c9', '#ffffff']);
    if (sound.bell) sound.bell();
  }
  const events = updateErrands(errands, player, {
    litLanternIds: lanternsLit,
    throwLandings: throwLandings.splice(0),
    relicsPicked: picked.length,
    boat,
    bellRings: bellRings.splice(0),
    glideLandings: glideLandings.splice(0),
  });
  for (const ev of events) {
    if (ev.type === 'errand-complete' || ev.type === 'errands-all-complete') {
      setBanner(ev.message, 4);
      burstSparks(player.x, player.y - 26, 30, ['#ffd34d', '#7fd4c9', '#fff3d6']);
      sound.lanternLit();
    } else if (ev.type === 'errand-pickup') {
      setBanner(ev.message, 3.2);
    } else if (ev.message) {
      hintText = ev.message;
    }
  }
}

function moveDogToward(dog, tx, ty, speed, dt) {
  const d = dist(dog.x, dog.y, tx, ty);
  if (d < 4) return true;
  const step = Math.min(d, speed * dt);
  dog.x += ((tx - dog.x) / d) * step;
  dog.y += ((ty - dog.y) / d) * step;
  dog.dir = tx >= dog.x ? 1 : -1;
  return d - step < 6;
}

function updateDogs(dt) {
  for (const dog of dogs) {
    dog.barkCooldown = Math.max(0, dog.barkCooldown - dt);
    const playerD = dist(player.x, player.y, dog.x, dog.y);
    if (dog.state === 'distracted') {
      dog.distractTimer -= dt;
      moveDogToward(dog, dog.tx, dog.ty, 210, dt);
      if (dog.distractTimer <= 0) dog.state = 'guard';
      continue;
    }
    // Rain muffles scent and sound: a wet dog stops caring.
    const watchful = rain < 0.5 && !player.inBoat;
    if (watchful && playerD < 260) {
      dog.state = 'alert';
      dog.dir = player.x >= dog.x ? 1 : -1;
      if (playerD > 95) moveDogToward(dog, player.x, player.y, 130, dt);
      if (dog.barkCooldown <= 0 && playerD < 200) {
        sound.dogBark(playerD);
        dog.barkCooldown = 2.4;
      }
    } else {
      dog.state = 'guard';
      moveDogToward(dog, dog.homeX, dog.homeY, 90, dt);
    }
  }
}

function rainAt(t) {
  // ~70s dry / ~70s wet cycle with soft shoulders.
  const c = t % 140;
  if (c < 45) return 0;
  if (c < 60) return 0.85 * smooth((c - 45) / 15);
  if (c < 95) return 0.85;
  if (c < 110) return 0.85 * (1 - smooth((c - 95) / 15));
  return 0;
}

function updateWeather(dt) {
  playTime += dt;
  const autoTide = 0.15 + 0.8 * clamp(playTime / TIDE_SECONDS, 0, 1);
  tide = updateTide(tideState, tide, dt, autoTide);
  rain = rainAt(playTime);
  if (tide > 0.7 && !tideWarned && !tideState.manual) {
    tideWarned = true;
    setBanner('The tide is high — low paths are drowning', 4);
  }
  audioTimer -= dt;
  if (started && audioTimer <= 0) {
    audioTimer = 0.25;
    sound.setRain(rain);
    sound.setWaves(0.3 + tide * 0.55);
  }
}

function dismissTitle() {
  if (started) return;
  started = true;
  if (titleCard) titleCard.classList.add('hidden');
  sound.unlock();
  sound.setRain(rain);
  sound.setWaves(0.3 + tide * 0.55);
  const d = districtAt(player.x, player.y);
  if (d) { currentDistrict = d; setBanner(d.name, 2.8); districtBannerTimer = 2.8; }
}

function toggleMap(force) {
  mapOpen = typeof force === 'boolean' ? force : !mapOpen;
  if (mapOverlay) mapOverlay.hidden = !mapOpen;
  if (mapOpen && fullmapCtx) drawFullMap(fullmapCtx, hudState());
}

const MOVE_KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    const move = MOVE_KEYS[e.code];
    if (move) { keys[move] = true; e.preventDefault(); dismissTitle(); return; }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { keys.run = true; return; }
    if (e.repeat) return;
    if (e.code === 'Enter') { dismissTitle(); return; }
    if (!started) { dismissTitle(); return; }
    if (e.code === 'KeyE') interact();
    else if (e.code === 'KeyQ') throwSelected(mouse.seen ? mouseAngle() : undefined);
    else if (e.code === 'Digit1') selectKind(0);
    else if (e.code === 'Digit2') selectKind(1);
    else if (e.code === 'Digit3') selectKind(2);
    else if (e.code === 'KeyN') {
      const next = pinNextErrand(errands);
      if (next) {
        const obj = errandObjective(errands, next);
        setBanner(`Titipan: ${next.title} — ${obj ? obj.label : next.hint}`, 3.4);
      } else setBanner('Semua titipan kampung selesai', 3);
    }
    else if (e.code === 'KeyB') ringBell();
    else if (e.code === 'KeyG') launchKite();
    else if (e.code === 'KeyM' || e.code === 'Tab') { e.preventDefault(); toggleMap(); }
    else if (e.code === 'Escape' && mapOpen) toggleMap(false);
  });
  window.addEventListener('keyup', (e) => {
    const move = MOVE_KEYS[e.code];
    if (move) keys[move] = false;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.run = false;
  });
  window.addEventListener('blur', () => {
    keys.up = keys.down = keys.left = keys.right = keys.run = false;
  });
}

function selectKind(index) {
  selectedKind = THROW_KIND_ORDER[index] || 'stone';
  player.throwKind = selectedKind;
  hintText = `${selectedKind[0].toUpperCase()}${selectedKind.slice(1)} selected — Q or click to throw`;
}

const mouseAngle = () => Math.atan2(camera.y + mouse.y / viewZoom - player.y,
  camera.x + mouse.x / viewZoom - player.x);

if (canvas && canvas.addEventListener) {
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    mouse.x = ((e.clientX - r.left) / r.width) * VIEW_W;
    mouse.y = ((e.clientY - r.top) / r.height) * VIEW_H;
    mouse.seen = true;
  });
  canvas.addEventListener('click', () => {
    if (!started) { dismissTitle(); return; }
    if (mapOpen) return;
    throwSelected(mouseAngle());
  });
}
if (titleCard && titleCard.addEventListener) titleCard.addEventListener('click', dismissTitle);
for (const [id, fn] of [['btn-bell', ringBell], ['btn-kite', launchKite]]) {
  const btn = $(id);
  if (btn && btn.addEventListener) btn.addEventListener('click', () => {
    if (!started) dismissTitle();
    fn();
  });
}

function taskText() {
  if (won) return 'Errand complete — every lantern burns';
  if (!target) return 'Light the five tide lanterns';
  const metres = Math.round(dist(player.x, player.y, target.x, target.y) / 12);
  return `Light ${target.name} — ${metres} m`;
}

function computeHint() {
  if (glide.active) return '🪁 Gliding — WASD steer · Shift dive · land in a pink ring';
  const bellNear = !player.inBoat && nearestBell(player);
  if (bellNear) {
    return tideState.mode === 'high'
      ? '🔔 B — ring the tide bell: drain to TIDE LOW, expose sandbars 🏝'
      : '🔔 B — ring the tide bell: flood to TIDE HIGH, open boat routes 🌊';
  }
  const kiteNear = !player.inBoat && nearestLaunch(player);
  if (kiteNear) return `🪁 G — launch the layangan kite from ${kiteNear.name}`;
  if (won) return 'Free roam: ring the bell, glide the bay, row home.';
  for (const l of LANTERNS) {
    if (!lanternsLit.has(l.id) && dist(player.x, player.y, l.x, l.y) < 90) {
      if (dogBlocks(l)) {
        return 'The guard dog watches — throw something (Q) or wait for rain';
      }
      return `E — light ${l.name}`;
    }
  }
  if (player.inBoat) {
    const nearPier = PIERS.some((p) => dist(boat.x, boat.y, p.x, p.y) < 190);
    if (nearPier) return 'E — step ashore';
    const sea = seaInfo && seaInfo.wind
      ? `Angin ke ${seaInfo.wind.label} · ${seaInfo.feel}` +
        (seaInfo.current && seaInfo.current.name ? ` · ${seaInfo.current.name}` : '')
      : 'Row toward a pier to land';
    return `${sea} · M chart · N titipan`;
  }
  if (dist(player.x, player.y, boat.x, boat.y) < 150) return 'E — board the boat';
  if (tide > 0.7) return '🌊 TIDE HIGH — low roads flooded · B at a bell drains them';
  if (hintText) return hintText;
  return `${selectedKind} in hand · Q/click throw · 1/2/3 swap · M map`;
}

function hudState() {
  return { player, boat, target, lanternsLit, tide, rain, time, task: taskText(),
    hint: computeHint(), tideRising: !tideState.manual && playTime < TIDE_SECONDS,
    tideMode: tideState.mode, gliding: glide.active, routePoints,
    dogs, npcs, throwables, errands, relics, sea: seaInfo,
    errandSummary: errandSummary(errands), relicCounts: relicCounts(relics) };
}

function paintHud() {
  const state = hudState();
  const taskEl = $('hud-task-text');
  if (!taskEl) { updateHud(state); return; } // fall back to the HUD module
  taskEl.textContent = state.task;
  const sub = $('hud-task-sub');
  if (sub) {
    const es = errandSummary(errands);
    const rc = relicCounts(relics);
    const pinned = activeErrand(errands);
    const obj = pinned ? errandObjective(errands, pinned) : null;
    sub.textContent = won
      ? `The shore paths glow · Titipan ${es.done}/${es.total} · Relik ${rc.found}/${rc.total} · 5 districts`
      : `${lanternsLit.size}/${LANTERNS.length} flames · Titipan ${es.done}/${es.total} · ` +
        `Relik ${rc.found}/${rc.total} · 5 districts` +
        (obj ? ` — ${obj.label} (N)` : '');
  }
  const tideEl = $('hud-tide-text');
  if (tideEl) {
    const pct = Math.round(tide * 100);
    const mode = tideModeLabel(tideState, tide);
    tideEl.textContent = mode === 'TIDE HIGH'
      ? `🔔 TIDE HIGH ${pct}% 🌊 jalan banjir`
      : mode === 'TIDE LOW'
        ? `🔔 TIDE LOW ${pct}% 🏝 pasir muncul`
        : `🔔 TIDE RISING ${pct}% — B at a bell flips it`;
  }
  const fill = $('tide-fill');
  if (fill) fill.style.width = `${Math.round(tide * 100)}%`;
  const lanternEl = $('hud-lanterns-text');
  if (lanternEl) {
    const lit = lanternsLit.size;
    lanternEl.textContent = `✦ ${lit} / ${LANTERNS.length} ${'●'.repeat(lit)}${'○'.repeat(LANTERNS.length - lit)}`;
  }
  const hintEl = $('hud-hint-text');
  if (hintEl) hintEl.textContent = state.hint;
}

function updateCamera(dt, snap = false) {
  const lookX = clamp((player.vx || 0) * 0.45, -110, 110);
  const lookY = clamp((player.vy || 0) * 0.45, -80, 80);
  const wantX = clamp(player.x + lookX + camBiasX - viewW() / 2, 0, Math.max(0, WORLD.w - viewW()));
  const wantY = clamp(player.y + lookY + camBiasY - viewH() / 2, 0, Math.max(0, WORLD.h - viewH()));
  if (snap) { camera.x = wantX; camera.y = wantY; return; }
  const k = 1 - Math.exp(-5.5 * dt);
  camera.x += (wantX - camera.x) * k;
  camera.y += (wantY - camera.y) * k;
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 130 * dt;
    p.vx *= Math.exp(-1.6 * dt);
  }
}

function drawParticles() {
  if (!ctx) return;
  ctx.save();
  for (const p of particles) {
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x - camera.x, p.y - camera.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function handlePlayerEvents(events) {
  for (const ev of events || []) {
    if (typeof ev !== 'string') continue;
    if (ev.startsWith('step:')) sound.footsteps(ev.slice(5), !!player.running);
    else if (ev === 'splash') sound.footsteps('water', !!player.running);
    else if (ev.includes('creak')) sound.footsteps('wood', false);
  }
}

function update(dt) {
  throwCooldown = Math.max(0, throwCooldown - dt);
  bannerTimer = Math.max(0, bannerTimer - dt);
  districtBannerTimer = Math.max(0, districtBannerTimer - dt);
  if (glide.active) {
    const landed = updateGlide(player, glide, keys, dt, tide);
    if (landed) {
      glideLandings.push({ x: landed.x, y: landed.y, zone: landed.zone });
      burstSparks(player.x, player.y - 16, 26, ['#ff9ec4', '#ffd23e', '#ffffff']);
      if (sound.bell) sound.bell();
      setBanner(landed.zoneName
        ? `🪁 Mendarat di ${landed.zoneName}!`
        : landed.water
          ? `🪁 Splash! Washed up at ${landed.washedTo || 'the shore'}`
          : '🪁 Mendarat — kite folded, feet dry', 3.2);
    }
  } else {
    const events = updatePlayer(player, boat, keys, dt, tide);
    handlePlayerEvents(events);
  }
  updateFishers(npcs, dt, player);
  updateDogs(dt);
  updateThrowables(dt);
  updateErrandsRelicsSea(dt);
  updateParticles(dt);
  updateWeather(dt);
  routeTimer -= dt;
  const freshTarget = nearestUnlit();
  if (routeTimer <= 0 || freshTarget !== target) refreshRoute();
  const d = districtAt(player.x, player.y);
  if (d && currentDistrict && d.id !== currentDistrict.id) {
    currentDistrict = d;
    setBanner(d.name, 2.8);
    districtBannerTimer = 2.8;
  } else if (d && !currentDistrict) currentDistrict = d;
  updateCamera(dt);
}

function render() {
  if (!ctx) return;
  const view = { w: viewW(), h: viewH() };
  ctx.save();
  if (viewZoom !== 1) ctx.scale(viewZoom, viewZoom);
  // Shot mode only: the renderer draws fishers at (x - camera) inside an
  // already camera-translated context, so staged NPCs would land a whole
  // camera-width off-frame; pre-offset copies put them where staged.
  const shotNpcs = shotMode
    ? npcs.map((n) => ({ ...n, x: n.x + camera.x, y: n.y + camera.y })) : npcs;
  drawWorld(ctx, { camera: { x: camera.x, y: camera.y, w: view.w, h: view.h },
    time, tide, rain, player, boat, target, lanternsLit,
    routePoints, dogs, npcs: shotNpcs, throwables, errands, relics, sea: seaInfo,
    gliding: glide.active,
    banner: bannerTimer > 0 ? bannerText : '',
    districtName: districtBannerTimer > 0 && currentDistrict ? currentDistrict.name : '' });
  // Sea + errand layer over the world: current arrows on the water, glinting
  // relics, and the pinned errand's pulsing target ring.
  drawTideSigns(ctx, camera, time, view, tide);
  drawKiteSpots(ctx, camera, time, view, player, glide.active);
  drawTideBells(ctx, camera, time, view, tideState, player);
  drawCurrentArrows(ctx, camera, time, tide, view);
  drawRelicMarkers(ctx, relics, camera, time, view);
  drawErrandTargetMarker(ctx, errands, camera, time, view);
  drawKiteGlide(ctx, player, glide, camera, time);
  if (glide.active) { // hero in front of kite + strings, big and readable
    drawCharacter(ctx, player.x - camera.x, player.y - 44 - camera.y,
      { dir: player.dir === 'left' ? -1 : 1, moving: true, time, scale: 1.85 });
  }
  drawParticles();
  ctx.restore();
  if (!mapOpen && shotMode !== 3 && shotMode !== 1) { // cover/boat: no panel over hero
    drawErrandsRelicsHud(ctx, errands, relics,
      { x: 14, y: VIEW_H - 196, w: 322, sea: player.inBoat ? seaInfo : null });
  }
  paintHud();
  if (minimapCtx && frameCount % 2 === 0) drawMinimap(minimapCtx, hudState());
  if (mapOpen && fullmapCtx && frameCount % 2 === 0) drawFullMap(fullmapCtx, hudState());
}

// Deterministic screenshot scenes (?shot=1..4): real state, tide/rain frozen.
const shotParam = typeof location !== 'undefined'
  ? new URLSearchParams(location.search).get('shot') : null;
const shotMode = ['1', '2', '3', '4'].includes(shotParam) ? Number(shotParam) : 0;

function stageShot(n) {
  started = true;
  if (titleCard) titleCard.classList.add('hidden');
  const byId = (id) => LANTERNS.find((l) => l.id === id);
  const hide = (...ids) => { for (const id of ids) { const el = $(id); if (el) el.style.display = 'none'; } };
  const seedProgress = (done, pinned, carrying, coins, shells, found) => {
    errands.completedIds = done;
    errands.pinnedId = pinned;
    errands.carrying = carrying;
    errands.coins = coins;
    errands.shells = shells;
    relics.collectedIds = found;
    relics.shells = found.filter((id) => id.includes('shell')).length;
    relics.value = found.length * 2;
  };
  const stageNpc = (i, x, y, activity, dirX = 1) => {
    const npc = npcs[i];
    if (npc) Object.assign(npc, { x, y, tx: x, ty: y, state: 'pause',
      activity, say: '', sayTimer: 0, timer: 999, dirX, dirY: 0 });
  };
  if (n === 1) {
    // Cover: hero gliding a layangan kite, big and centre, over the bay
    // shore road the tide bell has just flooded. Bell post left, lit
    // lighthouse + beam + lantern top-right, boat in the bay below,
    // landing ring on the flooded road, task counters + tide panel +
    // lanterns + minimap all readable, no banner over the centre.
    viewZoom = 0.95; // east-edge camera clamp centres the hero
    camBiasX = 88; // hero dead centre, bell left, lighthouse right
    camBiasY = -231; // kite centre, hero below it, tower + beam in frame
    lanternsLit.add(byId('lantern-village').id);
    lanternsLit.add(byId('lantern-pier').id);
    lanternsLit.add(byId('lantern-lighthouse').id);
    Object.assign(player, { x: 2950, y: 700, vx: -195, vy: 267, moving: true,
      inBoat: false, dir: 'left', faceAngle: 2.2, throwKind: 'stone' });
    Object.assign(boat, { x: 3300, y: 950, angle: -0.5, speed: 120,
      vx: 105, vy: -58 });
    // Real glide state mid-flight, trail streaming behind the hero.
    glide.active = true;
    glide.alt = 118;
    glide.angle = 2.2; // gliding SW, down to the landing ring
    glide.speed = 330;
    glide.fromId = 'kite-lighthouse';
    glide.trail = [];
    for (let i = 0; i < 26; i++) {
      const u = i / 25;
      glide.trail.push({ x: 2950 - Math.cos(2.2) * 330 * (1 - u) * 0.9,
        y: 700 - Math.sin(2.2) * 330 * (1 - u) * 0.9 - Math.sin(u * 9) * 9,
        alt: 150 - u * 32 });
    }
    // The bell has just been rung: sea at HIGH, roads under water.
    tideState.manual = true;
    tideState.mode = 'high';
    tideState.target = 0.92;
    tideState.rings = 3;
    tideState.lastBellId = 'bell-bay';
    tideState.pulse = 0.85;
    seedProgress(['errand-nets-to-racks', 'errand-rice-to-well',
      'errand-visit-watchtower', 'errand-bell-flood-bay',
      'errand-light-banyan', 'errand-sail-village-central'],
      'errand-glide-bay-landing', null, 47, 9,
      ['relic-banyan-shell', 'relic-well-coin', 'relic-market-bead',
       'relic-arch-shell', 'relic-watchtower-key', 'relic-south-compass',
       'relic-bay-sandbar-coin']);
    stageNpc(13, 2760, 715, 'watching the flood');
    stageNpc(16, 3180, 800, 'waiting for tide', -1);
    tide = 0.92;
    rain = 0;
    time = 4.36; // lighthouse beam sweeping SW across the frame
    playTime = 40;
    currentDistrict = DISTRICTS.find((x) => x.id === 'lighthouse');
    districtBannerTimer = 0;
    setBanner('', 0); // no banner covering the centre
    hide('hud-hint'); // counters, tide, lanterns, minimap, controls stay
  } else if (n === 2) {
    // Map shot: chart only — every other HUD panel hidden, nothing on top.
    player.x = SPAWN.x;
    player.y = SPAWN.y;
    player.dir = 'up';
    player.faceAngle = -Math.PI / 2;
    lanternsLit.add(byId('lantern-village').id);
    seedProgress(['errand-rice-to-well', 'errand-visit-watchtower'],
      'errand-nets-to-racks', null, 11, 3,
      ['relic-banyan-shell', 'relic-well-coin', 'relic-village-pier-shell', 'relic-coast-path-coin']);
    tide = 0.32;
    rain = 0;
    currentDistrict = districtAt(player.x, player.y);
    setBanner('', 0);
    hide('hud-task', 'hud-tide', 'hud-right', 'hud-hint', 'controls', 'btn-bell', 'btn-kite');
    refreshRoute();
    toggleMap(true);
  } else if (n === 3) {
    // Boat shot: wide sea crossing — hull low in the bay, wake astern,
    // current arrows around her, and the lighthouse (3220,300) standing
    // over the shore she is sailing toward. Zoomed out on purpose so
    // tower, lantern and water share one frame.
    viewZoom = 0.68;
    camBiasX = -87; // cancel look-ahead
    camBiasY = -435; // lift the frame: whole lighthouse in, hull low
    lanternsLit.add(byId('lantern-village').id);
    lanternsLit.add(byId('lantern-pier').id);
    lanternsLit.add(byId('lantern-market').id);
    Object.assign(boat, { x: 2930, y: 1080, angle: -0.5, speed: 195 });
    boat.vx = Math.cos(boat.angle) * boat.speed;
    boat.vy = Math.sin(boat.angle) * boat.speed;
    Object.assign(player, { inBoat: true, x: boat.x, y: boat.y,
      vx: boat.vx, vy: boat.vy, moving: true, dir: 'right', faceAngle: -0.5 });
    stageNpc(16, 1500, 1200, 'waiting for tide'); // keep the shore above her clear
    stageNpc(13, 2320, 815, 'watching the bay'); // elder whole in frame, not cropped
    seedProgress(['errand-nets-to-racks', 'errand-rice-to-well',
      'errand-sail-village-central', 'errand-visit-watchtower'],
      'errand-sail-bay-shortcut', null, 34, 8,
      ['relic-banyan-shell', 'relic-well-coin', 'relic-market-bead',
       'relic-south-compass', 'relic-deep-pearl', 'relic-village-offshore-shell',
       'relic-bay-pearl']); // already picked up: no marker crowding the hull
    tide = 0.62;
    rain = 0;
    playTime = 26; // wind veered partway, reading shows in the HUD panel
    seaInfo = applyCurrentsAndWind(boat, 0, playTime, tide);
    currentDistrict = DISTRICTS.find((x) => x.id === 'lighthouse');
    setBanner('', 0);
    hide('hud-right', 'hud-hint', 'controls', 'hud-task', 'hud-tide', 'btn-bell', 'btn-kite'); // tower clear
  } else if (n === 4) {
    // Market shot: plaza crowd around the lit market lantern, hero mid-throw,
    // errand/relic HUD panel bottom-left, counters in the task panel.
    viewZoom = 1.28;
    for (const id of ['lantern-village', 'lantern-pier', 'lantern-mangrove', 'lantern-market']) {
      lanternsLit.add(byId(id).id);
    }
    const market = byId('lantern-market');
    Object.assign(player, { x: market.x - 105, y: market.y + 85, vx: 60, vy: 0,
      moving: true, dir: 'right', faceAngle: 0 });
    selectedKind = 'bottle';
    player.throwKind = 'bottle';
    seedProgress(['errand-nets-to-racks', 'errand-rice-to-well',
      'errand-visit-watchtower', 'errand-light-banyan', 'errand-shells-for-stall'],
      'errand-lamp-oil-market', 'errand-lamp-oil-market', 41, 7,
      ['relic-banyan-shell', 'relic-well-coin', 'relic-market-bead',
       'relic-arch-shell', 'relic-watchtower-key', 'relic-racks-shell',
       'relic-coast-path-coin']);
    // Named market crowd ringed around hero + lit lantern, facing inward:
    // traders, sweepers and the lampkeeper, clear of stalls and HUD panels.
    stageNpc(4, 1540, 1135, 'selling');
    stageNpc(25, 1885, 1295, 'selling fish', -1);
    stageNpc(7, 1865, 1165, 'haggling', -1);
    stageNpc(23, 1495, 1285, 'sweeping');
    stageNpc(6, 1540, 1330, 'selling');
    stageNpc(19, 1815, 1335, 'tending lantern', -1);
    stageNpc(24, 1650, 1405, 'sweeping');
    const dog = dogGuarding(market);
    const landing = { x: market.x + 6, y: market.y + 178 }; // open path south
    if (dog) {
      Object.assign(dog, { state: 'distracted', tx: landing.x, ty: landing.y,
        x: landing.x - 26, y: landing.y - 34, dir: 1, distractTimer: 9 });
    }
    const bottle = throwThrowable(player, 'bottle', 0.7);
    if (bottle) {
      Object.assign(bottle, { x: player.x + 64, y: player.y + 84, z: 72,
        vx: 120, vy: 150, vz: 40, landed: false });
      throwables.push(bottle);
    }
    tide = 0.38;
    rain = 0.18;
    currentDistrict = DISTRICTS.find((x) => x.id === 'market');
    districtBannerTimer = 999;
    setBanner('', 0); // centred banner hides behind the tide panel
    hide('hud-hint', 'btn-bell', 'btn-kite');
  }
  refreshRoute();
  if (n === 1 || n === 3) routePoints = []; // cover/boat: no ribbon over hero
  updateCamera(0, true);
}

if (shotMode) stageShot(shotMode);
else {
  currentDistrict = districtAt(player.x, player.y);
  refreshRoute();
  updateCamera(0, true);
}

function summary() {
  return { player: { x: Math.round(player.x), y: Math.round(player.y) },
    lanternsLit: lanternsLit.size, inBoat: !!player.inBoat,
    target: target ? target.name : null, tide: Number(tide.toFixed(3)),
    rain: Number(rain.toFixed(3)), won,
    errandsDone: errands.completedIds.length,
    pinnedErrand: errands.pinnedId, carrying: errands.carrying,
    relicsFound: relics.collectedIds.length, coins: errands.coins,
    tideMode: tideState.mode, tideManual: tideState.manual, bellRings: tideState.rings,
    gliding: glide.active, glideAlt: Math.round(glide.alt),
    camera: { x: Math.round(camera.x), y: Math.round(camera.y), zoom: viewZoom },
    district: currentDistrict ? currentDistrict.name : null };
}
if (typeof window !== 'undefined') {
  window.__pelita = { get state() { return summary(); },
    get playerPos() { return { x: player.x, y: player.y }; },
    get lanternsLitCount() { return lanternsLit.size; },
    get inBoat() { return !!player.inBoat; },
    get targetName() { return target ? target.name : null; } };
}

let lastStamp = 0;
function frame(stamp) {
  const dt = lastStamp ? clamp((stamp - lastStamp) / 1000, 0, 0.05) : 0.016;
  lastStamp = stamp;
  if (!shotMode) time += dt; // frozen clock: deterministic screenshots
  frameCount += 1;
  // Shot mode: frozen tide/rain/dogs/throwables for deterministic frames.
  if (!shotMode && started && !mapOpen) update(dt);
  else { updateParticles(dt); updateCamera(dt); }
  render();
  if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(frame);
}
if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(frame);
render();