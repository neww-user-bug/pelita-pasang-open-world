// playerBoat.js — Pelita Pasang: on-foot movement, rowing, boarding, throws.
// Pure simulation: no rendering, no DOM, no audio. Callers feed input and
// react to the small event strings returned by updatePlayer().
import { WORLD, COLLIDERS, PIERS, SPAWN, groundAt, isWater } from './worldMap.js';
// ------------------------------------------------------------------ tuning
const PLAYER_RADIUS = 14;
const WALK_SPEED = 230;
const RUN_SPEED = 360;
const FOOT_ACCEL = 1900;
const FOOT_FRICTION = 9.5; // exponential decay rate, per second
const STAMINA_DRAIN = 0.30; // per second while actually running
const STAMINA_REGEN = 0.20; // per second while not running
const STAMINA_RECOVER_AT = 0.28; // exhausted lock releases here
const BOAT_MAX_SPEED = 345;
const BOAT_THRUST = 285;
const BOAT_BRAKE = 420;
const BOAT_DRAG = 0.55;
const BOAT_IDLE_DRAG = 1.15;
const BOAT_TURN_RATE = 2.7; // radians per second
const BOAT_HULL = 26; // bow probe distance from boat centre
const BOARD_RANGE = 96; // player-to-boat distance that allows boarding
const DOCK_RANGE = 175; // boat-to-pier distance that counts as docked
const THROW_GRAVITY = 920; // px/s^2 pulling z back to the ground
const THROW_START_Z = 30;
export const THROW_KINDS = Object.freeze({
  stone: { speed: 430, vz: 265, spin: 9 },
  bottle: { speed: 385, vz: 300, spin: 13 },
  can: { speed: 405, vz: 285, spin: 15 },
  wood: { speed: 350, vz: 310, spin: 7 },
  brick: { speed: 330, vz: 255, spin: 6 },
  coconut: { speed: 365, vz: 295, spin: 8 },
});
const GROUND_FACTOR = { grass: 1, stone: 1.04, wood: 1, sand: 0.72, mud: 0.8 };
// ----------------------------------------------------------------- helpers
function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}
function finite(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}
function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}
function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function dirFromVector(vx, vy, fallback) {
  if (Math.abs(vx) < 1 && Math.abs(vy) < 1) return fallback;
  if (Math.abs(vx) > Math.abs(vy)) return vx > 0 ? 'right' : 'left';
  return vy > 0 ? 'down' : 'up';
}
function inputVector(input) {
  let x = (input && input.right ? 1 : 0) - (input && input.left ? 1 : 0);
  let y = (input && input.down ? 1 : 0) - (input && input.up ? 1 : 0);
  const len = Math.hypot(x, y);
  if (len > 0) { x /= len; y /= len; }
  return { x, y, active: len > 0 };
}
function hitsCollider(x, y) {
  for (const c of COLLIDERS) {
    const reach = PLAYER_RADIUS + (c.r || 0);
    const dx = x - c.x;
    if (dx > reach || dx < -reach) continue;
    const dy = y - c.y;
    if (dy > reach || dy < -reach) continue;
    if (dx * dx + dy * dy < reach * reach) return true;
  }
  return false;
}
function footBlocked(x, y, tide, escaping) {
  if (x < PLAYER_RADIUS || y < PLAYER_RADIUS) return true;
  if (x > WORLD.w - PLAYER_RADIUS || y > WORLD.h - PLAYER_RADIUS) return true;
  if (!escaping && isWater(x, y, tide)) return true;
  return hitsCollider(x, y);
}
// ---------------------------------------------------------------- factories
export function createPlayer() {
  return {
    x: SPAWN.x,
    y: SPAWN.y,
    vx: 0,
    vy: 0,
    dir: 'down',
    moving: false,
    running: false,
    inBoat: false,
    stamina: 1,
    throwKind: 'stone',
    faceAngle: Math.PI / 2, // facing down-screen, matching dir
    wakeSpeed: 0,
    ground: 'grass',
    _stepAcc: 0,
    _exhausted: false,
    _wasShallow: false,
  };
}
export function createBoat() {
  const pier = PIERS[0] || { id: null, boatX: SPAWN.x, boatY: SPAWN.y };
  return {
    x: pier.boatX,
    y: pier.boatY,
    vx: 0,
    vy: 0,
    angle: Math.PI / 2,
    speed: 0,
    wakeSpeed: 0,
    dockedAt: pier.id || null,
  };
}
// ------------------------------------------------------------------- piers
export function nearestPier(point, maxDist = 180) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  let best = null;
  let bestDist = Infinity;
  for (const pier of PIERS) {
    const d = Math.min(
      distance(point.x, point.y, pier.x, pier.y),
      distance(point.x, point.y, pier.boatX, pier.boatY),
    );
    if (d < bestDist) { bestDist = d; best = pier; }
  }
  if (!best || bestDist > maxDist) return null;
  return { ...best, dist: bestDist };
}
function dockedPier(boat) {
  return nearestPier(boat, DOCK_RANGE);
}
export function tryBoardOrLeave(player, boat, tide = 0) {
  if (!player || !boat) return 'none';
  if (!player.inBoat) {
    const nearBoat = distance(player.x, player.y, boat.x, boat.y) <= BOARD_RANGE;
    const pier = dockedPier(boat);
    if (!nearBoat || !pier) return 'none';
    player.inBoat = true;
    player.x = boat.x;
    player.y = boat.y;
    player.vx = 0;
    player.vy = 0;
    player.moving = false;
    player.running = false;
    boat.dockedAt = pier.id;
    return 'boarded';
  }
  const pier = dockedPier(boat);
  if (!pier) return 'none';
  player.inBoat = false;
  player.x = pier.x; // the wooden deck end
  player.y = pier.y;
  player.vx = 0;
  player.vy = 0;
  player.moving = false;
  player.running = false;
  player.wakeSpeed = 0;
  player.ground = groundAt(player.x, player.y, tide);
  player._wasShallow = player.ground === 'sand';
  boat.speed = 0;
  boat.vx = 0;
  boat.vy = 0;
  boat.wakeSpeed = 0;
  boat.dockedAt = pier.id;
  return 'left';
}
// --------------------------------------------------------------- on foot
function updateStamina(player, wantsRun, moving, dt) {
  if (player._exhausted && player.stamina >= STAMINA_RECOVER_AT) {
    player._exhausted = false;
  }
  const running = wantsRun && moving && !player._exhausted && player.stamina > 0;
  if (running) {
    player.stamina = clamp(player.stamina - STAMINA_DRAIN * dt, 0, 1);
    if (player.stamina <= 0) player._exhausted = true;
  } else {
    player.stamina = clamp(player.stamina + STAMINA_REGEN * dt, 0, 1);
  }
  return running;
}
function updateOnFoot(player, input, dt, tide, events) {
  const move = inputVector(input);
  const ground = groundAt(player.x, player.y, tide);
  const factor = GROUND_FACTOR[ground] ?? 1;
  const running = updateStamina(player, !!(input && input.run), move.active, dt);
  const topSpeed = (running ? RUN_SPEED : WALK_SPEED) * factor;
  if (move.active) {
    player.vx += move.x * FOOT_ACCEL * dt;
    player.vy += move.y * FOOT_ACCEL * dt;
    player.faceAngle = Math.atan2(move.y, move.x);
  } else {
    const decay = Math.exp(-FOOT_FRICTION * dt);
    player.vx *= decay;
    player.vy *= decay;
    if (Math.hypot(player.vx, player.vy) < 4) { player.vx = 0; player.vy = 0; }
  }
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > topSpeed) {
    player.vx = (player.vx / speed) * topSpeed;
    player.vy = (player.vy / speed) * topSpeed;
  }
  const escaping = isWater(player.x, player.y, tide);
  const nextX = player.x + player.vx * dt;
  if (!footBlocked(nextX, player.y, tide, escaping)) {
    player.x = nextX;
  } else {
    player.vx = 0;
  }
  const nextY = player.y + player.vy * dt;
  if (!footBlocked(player.x, nextY, tide, escaping)) {
    player.y = nextY;
  } else {
    player.vy = 0;
  }
  player.x = clamp(player.x, PLAYER_RADIUS, WORLD.w - PLAYER_RADIUS);
  player.y = clamp(player.y, PLAYER_RADIUS, WORLD.h - PLAYER_RADIUS);
  const realSpeed = Math.hypot(player.vx, player.vy);
  player.moving = realSpeed > 12;
  player.running = running && player.moving;
  player.wakeSpeed = 0;
  if (player.moving) player.dir = dirFromVector(player.vx, player.vy, player.dir);
  const nowGround = groundAt(player.x, player.y, tide);
  player.ground = nowGround;
  const shallow = nowGround === 'sand';
  if (shallow && !player._wasShallow && player.moving) events.push('splash');
  player._wasShallow = shallow;
  if (player.moving) {
    player._stepAcc += realSpeed * dt;
    const stride = player.running ? 58 : 42;
    if (player._stepAcc >= stride) {
      player._stepAcc %= stride;
      events.push(`step:${nowGround}`);
    }
  } else {
    player._stepAcc = Math.min(player._stepAcc, 20); // next step comes soon
  }
}
// ------------------------------------------------------------------- boat
function boatHitsLand(x, y, angle, tide) {
  const bowX = x + Math.cos(angle) * BOAT_HULL;
  const bowY = y + Math.sin(angle) * BOAT_HULL;
  return !isWater(x, y, tide) || !isWater(bowX, bowY, tide);
}
function updateInBoat(player, boat, input, dt, tide, events) {
  const move = inputVector(input);
  boat.speed = finite(boat.speed, 0);
  boat.angle = finite(boat.angle, Math.PI / 2);
  if (move.active) {
    const wanted = Math.atan2(move.y, move.x);
    const delta = angleDelta(boat.angle, wanted);
    const maxTurn = BOAT_TURN_RATE * dt;
    boat.angle += clamp(delta, -maxTurn, maxTurn);
    const alignment = Math.cos(angleDelta(boat.angle, wanted));
    if (alignment > 0.25) {
      boat.speed += BOAT_THRUST * alignment * dt;
    } else if (alignment < -0.25) {
      boat.speed -= BOAT_BRAKE * dt;
      if (boat.speed < 0) boat.speed = 0; // no reverse gear in a rowboat
    }
  }
  const drag = move.active ? BOAT_DRAG : BOAT_IDLE_DRAG;
  boat.speed *= Math.exp(-drag * dt);
  boat.speed = clamp(boat.speed, 0, BOAT_MAX_SPEED);
  if (boat.speed < 2 && !move.active) boat.speed = 0;
  const vx = Math.cos(boat.angle) * boat.speed;
  const vy = Math.sin(boat.angle) * boat.speed;
  const nextX = clamp(boat.x + vx * dt, BOAT_HULL, WORLD.w - BOAT_HULL);
  const nextY = clamp(boat.y + vy * dt, BOAT_HULL, WORLD.h - BOAT_HULL);
  if (boat.speed > 0 && boatHitsLand(nextX, nextY, boat.angle, tide)) {
    if (!boatHitsLand(nextX, boat.y, boat.angle, tide)) {
      boat.x = nextX;
      boat.speed *= 0.55;
    } else if (!boatHitsLand(boat.x, nextY, boat.angle, tide)) {
      boat.y = nextY;
      boat.speed *= 0.55;
    } else {
      if (boat.speed > 45) events.push('bump');
      boat.speed = 0;
    }
  } else {
    boat.x = nextX;
    boat.y = nextY;
  }
  boat.vx = Math.cos(boat.angle) * boat.speed;
  boat.vy = Math.sin(boat.angle) * boat.speed;
  boat.wakeSpeed = boat.speed; // renderers size the wake from this
  const pier = dockedPier(boat);
  boat.dockedAt = pier && boat.speed < 30 ? pier.id : null;
  player.x = boat.x;
  player.y = boat.y;
  player.vx = boat.vx;
  player.vy = boat.vy;
  player.faceAngle = boat.angle;
  player.moving = boat.speed > 12;
  player.running = false;
  player.wakeSpeed = boat.wakeSpeed;
  player.ground = 'water';
  player._wasShallow = false;
  player.stamina = clamp(player.stamina + STAMINA_REGEN * dt, 0, 1);
  if (player.moving) {
    player.dir = dirFromVector(boat.vx, boat.vy, player.dir);
  }
}
// ------------------------------------------------------------------ update
export function updatePlayer(player, boat, input, dt, tide = 0) {
  const events = [];
  if (!player) return events;
  const step = clamp(finite(dt, 0), 0, 0.05); // ignore tab-switch spikes
  if (step <= 0) return events;
  const safeTide = clamp(finite(tide, 0), 0, 1);
  if (player.inBoat && boat) {
    updateInBoat(player, boat, input, step, safeTide, events);
  } else {
    player.inBoat = false;
    updateOnFoot(player, input, step, safeTide, events);
  }
  return events;
}
// --------------------------------------------------------------- throwables
export function throwThrowable(player, kind, aimAngle) {
  const chosen = THROW_KINDS[kind] ? kind : 'stone';
  const spec = THROW_KINDS[chosen];
  const angle = finite(aimAngle, player ? finite(player.faceAngle, 0) : 0);
  const startX = player ? finite(player.x, SPAWN.x) : SPAWN.x;
  const startY = player ? finite(player.y, SPAWN.y) : SPAWN.y;
  if (player) {
    player.throwKind = chosen;
    player.faceAngle = angle;
    player.dir = dirFromVector(Math.cos(angle), Math.sin(angle), player.dir);
  }
  return {
    x: startX + Math.cos(angle) * 16,
    y: startY + Math.sin(angle) * 16,
    vx: Math.cos(angle) * spec.speed,
    vy: Math.sin(angle) * spec.speed,
    z: THROW_START_Z,
    vz: spec.vz,
    kind: chosen,
    spin: spec.spin,
    angle: 0,
    landed: false,
  };
}
export function updateThrowable(p, dt) {
  if (!p || p.landed) return true;
  const step = clamp(finite(dt, 0), 0, 0.05);
  if (step <= 0) return false;
  p.x += finite(p.vx, 0) * step;
  p.y += finite(p.vy, 0) * step;
  p.vz = finite(p.vz, 0) - THROW_GRAVITY * step;
  p.z = finite(p.z, 0) + p.vz * step;
  p.angle = finite(p.angle, 0) + finite(p.spin, 0) * step;
  if (p.z <= 0) {
    p.z = 0;
    p.vz = 0;
    p.vx = 0;
    p.vy = 0;
    p.spin = 0;
    p.landed = true;
    return true;
  }
  return false;
}
