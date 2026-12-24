// Pelita Pasang — Tide Lanterns: integration layer wiring world, renderer,
// player/boat, sound, fishers and HUD into one open-world errand.
import { WORLD, DISTRICTS, LANDMARKS, LANTERNS, PIERS, SPAWN, groundAt, districtAt } from './worldMap.js';
import { drawWorld } from './renderCoast.js';
import { createPlayer, createBoat, updatePlayer, tryBoardOrLeave, throwThrowable, updateThrowable } from './playerBoat.js';
import { createSoundKit } from './throwAndSound.js';
import { createFishers, updateFishers } from './npcFishers.js';
import { drawMinimap, drawFullMap, routeRibbonPoints, updateHud } from './minimapHud.js';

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
const camera = { x: 0, y: 0, w: VIEW_W, h: VIEW_H };
let camBiasY = 0; // shot staging only: frame a landmark above the player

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

function onThrowableLanded(p) {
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
  tide = 0.15 + 0.8 * clamp(playTime / TIDE_SECONDS, 0, 1);
  rain = rainAt(playTime);
  if (tide > 0.7 && !tideWarned) {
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

const mouseAngle = () => Math.atan2(camera.y + mouse.y - player.y, camera.x + mouse.x - player.x);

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

function taskText() {
  if (won) return 'Errand complete — every lantern burns';
  if (!target) return 'Light the five tide lanterns';
  const metres = Math.round(dist(player.x, player.y, target.x, target.y) / 12);
  return `Light ${target.name} — ${metres} m`;
}

function computeHint() {
  if (won) return 'Free roam: row the bay, tease the dogs, watch the tide.';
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
    return nearPier ? 'E — step ashore' : 'Row toward a pier to land · M for the chart';
  }
  if (dist(player.x, player.y, boat.x, boat.y) < 150) return 'E — board the boat';
  if (tide > 0.7) return '⚠ High tide — low paths are under water';
  if (hintText) return hintText;
  return `${selectedKind} in hand · Q/click throw · 1/2/3 swap · M map`;
}

function hudState() {
  return { player, boat, target, lanternsLit, tide, rain, time, task: taskText(),
    hint: computeHint(), tideRising: playTime < TIDE_SECONDS, routePoints,
    dogs, npcs, throwables };
}

function paintHud() {
  const state = hudState();
  const taskEl = $('hud-task-text');
  if (!taskEl) { updateHud(state); return; } // fall back to the HUD module
  taskEl.textContent = state.task;
  const sub = $('hud-task-sub');
  if (sub) sub.textContent = won
    ? 'The shore paths glow from banyan to lighthouse.'
    : `${lanternsLit.size} of ${LANTERNS.length} flames lit — follow the amber ribbon.`;
  const tideEl = $('hud-tide-text');
  if (tideEl) {
    const pct = Math.round(tide * 100);
    tideEl.textContent = tide > 0.7 ? `⚠ Pasang ${pct}% — air naik, cari tempat tinggi!`
      : `Pasang ${pct}% — ${rain > 0.05 ? 'hujan' : 'senja tenang'}`;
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
  const wantX = clamp(player.x + lookX - VIEW_W / 2, 0, Math.max(0, WORLD.w - VIEW_W));
  const wantY = clamp(player.y + lookY + camBiasY - VIEW_H / 2, 0, Math.max(0, WORLD.h - VIEW_H));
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
  const events = updatePlayer(player, boat, keys, dt, tide);
  handlePlayerEvents(events);
  updateFishers(npcs, dt, player);
  updateDogs(dt);
  updateThrowables(dt);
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
  drawWorld(ctx, { camera, time, tide, rain, player, boat, target, lanternsLit,
    routePoints, dogs, npcs, throwables,
    banner: bannerTimer > 0 ? bannerText : '',
    districtName: districtBannerTimer > 0 && currentDistrict ? currentDistrict.name : '' });
  drawParticles();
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
  if (n === 1 || n === 2) {
    player.x = SPAWN.x;
    player.y = SPAWN.y;
    player.dir = 'up';
    player.faceAngle = -Math.PI / 2;
    lanternsLit.add(byId('lantern-village').id);
    tide = 0.32;
    rain = 0;
    const d = districtAt(player.x, player.y) || DISTRICTS.find((x) => x.id === 'village');
    currentDistrict = d;
    if (d) { setBanner(d.name, 999); districtBannerTimer = 999; }
    if (n === 2) toggleMap(true);
  } else if (n === 3) {
    lanternsLit.add(byId('lantern-village').id);
    lanternsLit.add(byId('lantern-pier').id);
    // North edge of the bay water east of the bay pier; camera biased north
    // so the lighthouse tower, pier deck, boat and sea share the frame.
    boat.x = 3350;
    boat.y = 905;
    boat.angle = -0.55; // bow north-east, out of the bay
    boat.speed = 120;
    Object.assign(player, { inBoat: true, x: boat.x, y: boat.y, vx: 0, vy: 0,
      dir: 'right', faceAngle: -0.55 });
    camBiasY = -310;
    tide = 0.7;
    rain = 0;
    setBanner('', 0); // task HUD + chart ring already name the lighthouse
  } else if (n === 4) {
    for (const id of ['lantern-village', 'lantern-pier', 'lantern-mangrove']) lanternsLit.add(byId(id).id);
    const market = byId('lantern-market');
    Object.assign(player, { x: market.x - 92, y: market.y + 58,
      dir: 'right', faceAngle: 0 });
    selectedKind = 'bottle';
    player.throwKind = 'bottle';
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
    rain = 0.35;
    setBanner('', 0); // centred banner hides behind the tide panel
  }
  refreshRoute();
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
  time += dt;
  frameCount += 1;
  // Shot mode: frozen tide/rain/dogs/throwables for deterministic frames.
  if (!shotMode && started && !mapOpen) update(dt);
  else { updateParticles(dt); updateCamera(dt); }
  render();
  if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(frame);
}
if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(frame);
render();