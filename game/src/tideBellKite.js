// tideBellKite.js — Pelita Pasang v4: the tide bell and the layangan kite.
//
// Two transformative verbs on top of the lantern coast:
//   * Ring a tide-bell post (B / on-screen button) and the whole sea
//     answers: HIGH floods the low roads and opens the boat routes,
//     LOW drains the bay and exposes sandbar causeways you can walk.
//   * Launch a layangan kite from a high point (G / button) and glide
//     across the bay, steering with WASD, to a marked landing ring.
// Pure simulation + canvas drawing: no DOM, so it loads headless.
import { WORLD, TIDE_BELLS, KITE_LAUNCHES, KITE_LANDINGS, SANDBARS,
  groundAt, isWater } from './worldMap.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export const TIDE_HIGH = 0.92; // roads drown, bay + sea routes open
export const TIDE_LOW = 0.08;  // sandbars surface, causeways walkable
export const TIDE_SWING_RATE = 0.14; // tide units per second after a ring
export const BELL_RANGE = 150;
export const KITE_RANGE = 140;

// ------------------------------------------------------------- tide bell
// Until the first ring the tide climbs on its own (the original clock);
// after that the bell owns it and every ring flips HIGH <-> LOW.
export function createTideState() {
  return { mode: 'rising', manual: false, target: TIDE_HIGH, rings: 0,
    lastBellId: null, pulse: 0 };
}

export function nearestBell(point, maxDist = BELL_RANGE) {
  if (!point) return null;
  let best = null, bestD = Infinity;
  for (const b of TIDE_BELLS) {
    const d = dist(point.x, point.y, b.x, b.y);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best && bestD <= maxDist ? { ...best, dist: bestD } : null;
}

// Ring the bell: flip the sea. Returns the new mode, or null if the
// player is not standing at a bell post (the bell is a place, not a spell).
export function ringTideBell(state, player, currentTide) {
  const bell = nearestBell(player);
  if (!bell || !state) return null;
  const goingHigh = state.manual ? state.mode !== 'high' : currentTide <= 0.5;
  state.manual = true;
  state.mode = goingHigh ? 'high' : 'low';
  state.target = goingHigh ? TIDE_HIGH : TIDE_LOW;
  state.rings += 1;
  state.lastBellId = bell.id;
  state.pulse = 1;
  return { mode: state.mode, target: state.target, bell };
}

// Advance the tide one frame. `autoTide` is the old clock value, used
// only until the first ring. Returns the new tide level 0..1.
export function updateTide(state, tide, dt, autoTide) {
  if (!state || !state.manual) return clamp(autoTide, 0, 1);
  state.pulse = Math.max(0, state.pulse - dt * 0.5);
  const step = TIDE_SWING_RATE * dt;
  if (tide < state.target) return Math.min(state.target, tide + step);
  if (tide > state.target) return Math.max(state.target, tide - step);
  return tide;
}

export function tideModeLabel(state, tide) {
  if (state && state.manual) {
    return state.mode === 'high' ? 'TIDE HIGH' : 'TIDE LOW';
  }
  return tide > 0.7 ? 'TIDE HIGH' : 'TIDE RISING';
}

// Is this point a walkable sandbar right now / drowned right now?
export function sandbarAt(x, y) {
  for (const s of SANDBARS) {
    const nx = (x - s.x) / s.rx, ny = (y - s.y) / s.ry;
    if (nx * nx + ny * ny <= 1) return s;
  }
  return null;
}

// ------------------------------------------------------------ kite glide
export function createGlideState() {
  return { active: false, alt: 0, angle: 0, speed: 0, trail: [],
    fromId: null, flights: 0, landings: 0 };
}

export function nearestLaunch(point, maxDist = KITE_RANGE) {
  if (!point) return null;
  let best = null, bestD = Infinity;
  for (const l of KITE_LAUNCHES) {
    const d = dist(point.x, point.y, l.x, l.y);
    if (d < bestD) { bestD = d; best = l; }
  }
  return best && bestD <= maxDist ? { ...best, dist: bestD } : null;
}

export function landingZoneAt(x, y) {
  for (const z of KITE_LANDINGS) {
    if (dist(x, y, z.x, z.y) <= z.r) return z;
  }
  return null;
}

// Launch from a high point. Heading starts along the launch's facing
// (out over the water) unless the player is already steering.
export function tryLaunchGlide(player, glide, input) {
  if (!player || !glide || glide.active || player.inBoat) return null;
  const launch = nearestLaunch(player);
  if (!launch) return null;
  let angle = launch.angle;
  const ix = (input && input.right ? 1 : 0) - (input && input.left ? 1 : 0);
  const iy = (input && input.down ? 1 : 0) - (input && input.up ? 1 : 0);
  if (ix || iy) angle = Math.atan2(iy, ix);
  glide.active = true;
  glide.alt = launch.alt;
  glide.angle = angle;
  glide.speed = 320;
  glide.trail = [];
  glide.fromId = launch.id;
  glide.flights += 1;
  player.vx = Math.cos(angle) * glide.speed;
  player.vy = Math.sin(angle) * glide.speed;
  player.faceAngle = angle;
  player.moving = true;
  return launch;
}

// One glide frame: steer toward held keys, sink steadily, land at alt 0.
// Returns a landing event {type, zone, water, x, y} or null mid-flight.
// Landing in water splashes the player to the nearest dry landing ring.
export function updateGlide(player, glide, input, dt, tide) {
  if (!player || !glide || !glide.active) return null;
  const step = clamp(dt, 0, 0.05);
  const ix = (input && input.right ? 1 : 0) - (input && input.left ? 1 : 0);
  const iy = (input && input.down ? 1 : 0) - (input && input.up ? 1 : 0);
  if (ix || iy) {
    const wanted = Math.atan2(iy, ix);
    glide.angle += clamp(angleDelta(glide.angle, wanted), -2.4 * step, 2.4 * step);
  }
  glide.speed = clamp(glide.speed + (input && input.run ? 60 : -14) * step, 240, 400);
  glide.alt -= (input && input.run ? 26 : 17) * step; // dive with Shift
  player.x = clamp(player.x + Math.cos(glide.angle) * glide.speed * step, 24, WORLD.w - 24);
  player.y = clamp(player.y + Math.sin(glide.angle) * glide.speed * step, 24, WORLD.h - 24);
  player.vx = Math.cos(glide.angle) * glide.speed;
  player.vy = Math.sin(glide.angle) * glide.speed;
  player.faceAngle = glide.angle;
  player.dir = Math.cos(glide.angle) >= 0 ? 'right' : 'left';
  player.moving = true;
  glide.trail.push({ x: player.x, y: player.y, alt: glide.alt });
  if (glide.trail.length > 42) glide.trail.shift();
  if (glide.alt > 0) return null;
  glide.active = false;
  glide.alt = 0;
  glide.landings += 1;
  const zone = landingZoneAt(player.x, player.y);
  const water = isWater(player.x, player.y, tide);
  const event = { type: 'glide-landed', zone: zone ? zone.id : null,
    zoneName: zone ? zone.name : null, water, x: player.x, y: player.y };
  if (water && !zone) {
    // Splash: wash up at the nearest landing ring, kite soaked but fine.
    let best = KITE_LANDINGS[0], bestD = Infinity;
    for (const z of KITE_LANDINGS) {
      const d = dist(player.x, player.y, z.x, z.y);
      if (d < bestD) { bestD = d; best = z; }
    }
    player.x = best.x; player.y = best.y;
    event.washedTo = best.name;
  }
  player.vx = 0; player.vy = 0; player.moving = false;
  player.ground = groundAt(player.x, player.y, tide);
  return event;
}

// --------------------------------------------------------------- drawing
function inView(x, y, cam, view, pad = 160) {
  if (!view) return true;
  return x > cam.x - pad && x < cam.x + view.w + pad &&
    y > cam.y - pad && y < cam.y + view.h + pad;
}
function tag(ctx, text, x, y, size, fill) {
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 3.2);
  ctx.strokeStyle = 'rgba(20,14,34,0.88)'; ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill; ctx.fillText(text, x, y);
}

// Bell posts: timber frame, big bronze bell, wave crest, readable label.
// The nearest post glows and shows its key so the verb is discoverable.
export function drawTideBells(ctx, camera, time, view, tideState, player) {
  if (!ctx) return;
  const cam = camera || { x: 0, y: 0 };
  const near = player ? nearestBell(player, 260) : null;
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const b of TIDE_BELLS) {
    if (!inView(b.x, b.y, cam, view)) continue;
    const isNear = near && near.id === b.id;
    const swing = Math.sin(time * (tideState && tideState.pulse > 0 ? 7 : 1.6) + b.x) *
      (tideState && tideState.pulse > 0 ? 0.30 * tideState.pulse : 0.05);
    ctx.save();
    ctx.translate(b.x, b.y);
    if (isNear) {
      const pulse = 1 + Math.sin(time * 4) * 0.12;
      ctx.strokeStyle = 'rgba(127,212,201,0.9)'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.ellipse(0, 4, 52 * pulse, 17 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
    }
    // Stone plinth + timber A-frame.
    ctx.fillStyle = 'rgba(18,12,34,0.30)';
    ctx.beginPath(); ctx.ellipse(0, 5, 44, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a90a4';
    ctx.beginPath(); ctx.ellipse(0, 2, 40, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5e3c22'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(s * 34, 2); ctx.lineTo(s * 22, -92); ctx.stroke();
    }
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(-34, -92); ctx.lineTo(34, -92); ctx.stroke();
    // Roof cap.
    ctx.fillStyle = '#a34a3c';
    ctx.beginPath(); ctx.moveTo(-46, -92); ctx.lineTo(0, -122); ctx.lineTo(46, -92);
    ctx.quadraticCurveTo(0, -102, -46, -92); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(0, -124, 5, 0, Math.PI * 2); ctx.fill();
    // The bell itself, swinging from the beam.
    ctx.save();
    ctx.translate(0, -92); ctx.rotate(swing);
    ctx.strokeStyle = '#3d2c18'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 10); ctx.stroke();
    const grad = ctx.createLinearGradient(-24, 8, 24, 58);
    grad.addColorStop(0, '#ffe9a8'); grad.addColorStop(0.45, '#e8a33d');
    grad.addColorStop(1, '#9c6420');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-9, 10); ctx.quadraticCurveTo(-22, 26, -24, 48);
    ctx.quadraticCurveTo(-25, 56, -30, 58); ctx.lineTo(30, 58);
    ctx.quadraticCurveTo(25, 56, 24, 48); ctx.quadraticCurveTo(22, 26, 9, 10);
    ctx.quadraticCurveTo(0, 4, -9, 10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,55,10,0.7)'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,244,200,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 34, 15, Math.PI * 1.15, Math.PI * 1.75); ctx.stroke();
    ctx.fillStyle = '#5e3c22';
    ctx.beginPath(); ctx.arc(0, 64, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Wave crest plaque: this bell moves the sea.
    ctx.fillStyle = '#14506e';
    ctx.beginPath(); ctx.ellipse(0, -14, 30, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7fd4c9'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (const dy of [-4, 3]) {
      ctx.beginPath();
      ctx.moveTo(-20, -14 + dy);
      ctx.quadraticCurveTo(-10, -21 + dy, 0, -14 + dy);
      ctx.quadraticCurveTo(10, -7 + dy, 20, -14 + dy);
      ctx.stroke();
    }
    ctx.restore();
    tag(ctx, isNear ? '🔔 LONCENG PASANG · B' : '🔔 LONCENG PASANG',
      b.x, b.y - 142, isNear ? 19 : 16, '#bff3ea');
  }
  ctx.restore();
}

// Launch flags + landing rings, so both ends of a glide read at a glance.
export function drawKiteSpots(ctx, camera, time, view, player, gliding) {
  if (!ctx) return;
  const cam = camera || { x: 0, y: 0 };
  const near = !gliding && player ? nearestLaunch(player, 300) : null;
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const z of KITE_LANDINGS) {
    if (!inView(z.x, z.y, cam, view, 220)) continue;
    const pulse = 1 + Math.sin(time * 3 + z.x) * 0.05;
    ctx.strokeStyle = 'rgba(255,120,170,0.85)'; ctx.lineWidth = 4;
    ctx.setLineDash([14, 9]); ctx.lineDashOffset = -time * 30;
    ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r * pulse, z.r * 0.42 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,210,230,0.55)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r * 0.55, z.r * 0.23, 0, 0, Math.PI * 2); ctx.stroke();
    tag(ctx, `🪁 ${z.name}`, z.x, z.y - z.r * 0.42 - 16, 15, '#ffd6e8');
  }
  for (const l of KITE_LAUNCHES) {
    if (!inView(l.x, l.y, cam, view)) continue;
    const isNear = near && near.id === l.id;
    ctx.save();
    ctx.translate(l.x, l.y);
    if (isNear) {
      ctx.strokeStyle = 'rgba(255,150,190,0.95)'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.ellipse(0, 4, 50, 16, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = '#5e3c22'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, -74); ctx.stroke();
    // A waiting layangan on the pole, tail streaming.
    const flap = Math.sin(time * 5 + l.x) * 4;
    ctx.fillStyle = '#e8546a';
    ctx.beginPath(); ctx.moveTo(0, -96); ctx.lineTo(24, -74); ctx.lineTo(0, -50);
    ctx.lineTo(-24, -74); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.moveTo(0, -96); ctx.lineTo(24, -74); ctx.lineTo(0, -74);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2a8c8c';
    ctx.beginPath(); ctx.moveTo(0, -74); ctx.lineTo(-24, -74); ctx.lineTo(0, -50);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fff3dc'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, -96); ctx.lineTo(0, -50);
    ctx.moveTo(-24, -74); ctx.lineTo(24, -74); ctx.stroke();
    ctx.strokeStyle = '#ff8fa3'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(0, -50);
    ctx.quadraticCurveTo(8 + flap, -34, -2 + flap, -18);
    ctx.quadraticCurveTo(-10 + flap, -6, 2, 2); ctx.stroke();
    ctx.restore();
    tag(ctx, isNear ? '🪁 LAYANGAN · G' : '🪁 LAYANGAN', l.x, l.y - 116,
      isNear ? 19 : 16, '#ffd6e8');
  }
  ctx.restore();
}

// The gliding hero's kite: big layangan overhead, string to the hands,
// ribbon trail behind. Drawn after the world so it flies over everything.
export function drawKiteGlide(ctx, player, glide, camera, time) {
  if (!ctx || !player || !glide || !glide.active) return;
  const cam = camera || { x: 0, y: 0 };
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  // Ground shadow: altitude you can read.
  const shScale = clamp(1.15 - glide.alt / 260, 0.35, 1.15);
  ctx.fillStyle = `rgba(18,12,34,${0.30 * shScale})`;
  ctx.beginPath();
  ctx.ellipse(player.x + 26, player.y + 30, 30 * shScale, 10 * shScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ribbon trail.
  const trail = glide.trail || [];
  for (let i = 1; i < trail.length; i++) {
    const t = i / trail.length;
    ctx.strokeStyle = i % 2 ? `rgba(255,120,160,${0.25 + t * 0.7})` : `rgba(255,210,62,${0.25 + t * 0.7})`;
    ctx.lineWidth = 3 + t * 5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(trail[i - 1].x, trail[i - 1].y - trail[i - 1].alt * 0.55);
    ctx.lineTo(trail[i].x, trail[i].y - trail[i].alt * 0.55);
    ctx.stroke();
  }
  const lift = 92 + glide.alt * 0.55;
  const kx = player.x - Math.cos(glide.angle) * 58 + Math.sin(time * 2.2) * 7;
  const ky = player.y - lift + Math.cos(time * 2.7) * 5;
  // Strings down to the hero's hands.
  ctx.strokeStyle = 'rgba(255,243,220,0.9)'; ctx.lineWidth = 2.2;
  for (const off of [-30, 0, 30]) {
    ctx.beginPath();
    ctx.moveTo(kx + off, ky + 18);
    ctx.quadraticCurveTo((kx + player.x) / 2 + off * 0.3, (ky + player.y) / 2,
      player.x + 10, player.y - 78);
    ctx.stroke();
  }
  // Layangan sail: four bright panels, spar cross, streaming tail bows.
  ctx.save();
  ctx.translate(kx, ky);
  ctx.rotate(Math.sin(time * 1.9) * 0.09 + clamp(Math.sin(glide.angle), -1, 1) * 0.10);
  const panels = [
    ['#e8546a', [[0, -58], [52, 0], [0, 0]]],
    ['#ffd23e', [[52, 0], [0, 66], [0, 0]]],
    ['#2a8c8c', [[0, 66], [-52, 0], [0, 0]]],
    ['#7c5cd6', [[-52, 0], [0, -58], [0, 0]]],
  ];
  for (const [fill, pts] of panels) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.lineTo(pts[1][0], pts[1][1]);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = '#fff3dc'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -58); ctx.lineTo(0, 66);
  ctx.moveTo(-52, 0); ctx.lineTo(52, 0); ctx.stroke();
  ctx.strokeStyle = 'rgba(60,30,60,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -58); ctx.lineTo(52, 0); ctx.lineTo(0, 66);
  ctx.lineTo(-52, 0); ctx.closePath(); ctx.stroke();
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
  // Tail with bows.
  ctx.strokeStyle = '#ff8fa3'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, 66);
  for (let i = 1; i <= 4; i++) {
    ctx.quadraticCurveTo(Math.sin(time * 4 + i * 1.4) * 16, 66 + i * 22,
      Math.sin(time * 4 + i * 1.4 + 1) * 12, 66 + (i + 0.5) * 22);
  }
  ctx.stroke();
  for (let i = 1; i <= 4; i++) {
    const bx = Math.sin(time * 4 + i * 1.4) * 13, by = 66 + i * 24;
    ctx.fillStyle = i % 2 ? '#ffd23e' : '#7fd4c9';
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - 11, by - 6);
    ctx.lineTo(bx - 11, by + 6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 11, by - 6);
    ctx.lineTo(bx + 11, by + 6); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.restore();
}

// Sandbar / flooded-road signs that flip with the water, teaching the rule.
export function drawTideSigns(ctx, camera, time, view, tide) {
  if (!ctx) return;
  const cam = camera || { x: 0, y: 0 };
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const s of SANDBARS) {
    if (!inView(s.x, s.y, cam, view, 320)) continue;
    if (tide <= s.threshold) {
      tag(ctx, '🏝 JEMBATAN PASIR — jalan kaki!', s.x, s.y - s.ry * 0.55, 17, '#ffe9b0');
    } else if (tide > 0.7) {
      tag(ctx, '🌊 pasir tenggelam — berlayar / terbang', s.x, s.y - s.ry * 0.55, 15, '#bff3ea');
    }
  }
  if (tide > 0.7 && inView(2820, 795, cam, view, 320)) {
    tag(ctx, '🌊 JALAN BANJIR — FLOODED ROAD', 2820, 795, 18, '#bff3ea');
  }
  ctx.restore();
}
