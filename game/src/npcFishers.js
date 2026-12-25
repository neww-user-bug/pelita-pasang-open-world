// npcFishers.js — Pelita Pasang villagers: patrol, work, chat, hint.
// Self-contained; coordinates match worldMap.js (3600x2400) and its PATHS,
// so patrols walk the real lanes, pier decks and market plaza.
// Camera = {x,y} top-left offset. Dogs, gulls and chickens are ambient
// module state, drawn/updated through the same two calls.

export const ANCHORS = {
  village:    { x: 640,  y: 1520, r: 170 },  // SPAWN lane, banyan in sight
  banyan:     { x: 520,  y: 1420, r: 90 },
  well:       { x: 700,  y: 1600, r: 80 },
  market:     { x: 1740, y: 1160, r: 150 },  // Pasar Pelita plaza / lantern
  marketArch: { x: 1740, y: 900,  r: 90 },
  pier:       { x: 1685, y: 2050, r: 90 },   // Dermaga Utama deck
  villagePier:{ x: 550,  y: 1980, r: 80 },
  fishRacks:  { x: 2050, y: 1880, r: 90 },
  beach:      { x: 1200, y: 1895, r: 160 },  // coast path
  mangrove:   { x: 505,  y: 465,  r: 110 },
  lighthouse: { x: 3220, y: 405,  r: 100 },
  shrine:     { x: 2980, y: 520,  r: 80 },
  bayPier:    { x: 3015, y: 925,  r: 80 },
  watchtower: { x: 1160, y: 1100, r: 80 },
};

// Patrol routes follow worldMap PATHS node-for-node. A third element names
// a "stop": the villager lingers there doing that errand before moving on.
// loop:true circuits (plaza, village green); otherwise ping-pong.
const ROUTES = {
  coastFisher: { pts: [
    [550, 1960, 'fishing'], [550, 1900], [950, 1880], [1350, 1905, 'gathering shells'],
    [1685, 1930], [1685, 2050], [1685, 2160, 'fishing'],
  ] },
  pierHands: { pts: [
    [1685, 2160, 'fishing'], [1685, 2050], [1685, 1930], [2050, 1880, 'mending nets'],
    [2450, 1900], [2900, 1870, 'gathering shells'],
  ] },
  villagePier: { pts: [
    [640, 1520, 'chatting'], [590, 1720], [550, 1900], [550, 2040, 'fishing'],
  ] },
  marketCart: { pts: [
    [640, 1520, 'loading the cart'], [900, 1400], [1160, 1130, 'resting'],
    [1420, 1180], [1740, 1160, 'selling fish'],
  ] },
  plazaLoop: { loop: true, pts: [
    [1740, 1040, 'selling'], [1880, 1100], [1900, 1240, 'haggling'],
    [1740, 1300], [1580, 1240, 'selling'], [1560, 1100],
  ] },
  marketNorth: { pts: [
    [1740, 1160, 'selling'], [1740, 960], [1520, 900], [1250, 700],
    [900, 520], [505, 465, 'leaving an offering'],
  ] },
  villageGreen: { loop: true, pts: [
    [640, 1520, 'chatting'], [520, 1420, 'resting in the shade'], [470, 1560],
    [640, 1660], [760, 1580, 'drawing water'], [700, 1600, 'drawing water'],
  ] },
  childRun: { pts: [
    [520, 1420, 'climbing the banyan'], [640, 1520], [900, 1400],
    [1160, 1130, 'watching for boats'], [1420, 1180], [1740, 1160, 'buying snacks'],
  ] },
  childBeach: { pts: [
    [640, 1520, 'playing marbles'], [590, 1720], [550, 1900],
    [950, 1880, 'chasing gulls'], [1350, 1905],
  ] },
  elderHill: { pts: [
    [1740, 1160, 'buying tea'], [1980, 920], [2380, 620, 'resting'],
    [2750, 540], [2980, 520, 'leaving an offering'], [3220, 405, 'tending the shrine'],
  ] },
  bayBoat: { pts: [
    [1980, 920], [2350, 830], [2720, 800], [3015, 850], [3015, 960, 'mooring the boat'],
  ] },
  lampTour: { pts: [
    [585, 1365, 'checking the pelita'], [640, 1520], [900, 1400], [1160, 1130],
    [1420, 1180], [1740, 1160, 'checking the pelita'], [1720, 1450],
    [1685, 1750], [1685, 1930], [1685, 2140, 'checking the pelita'],
  ] },
  racksHand: { pts: [
    [2050, 1880, 'salting fish'], [1685, 1930], [1685, 2050, 'mending nets'],
    [1685, 1930], [2050, 1880, 'turning the drying fish'],
  ] },
};

const ROLE_LABEL = {
  fisher: 'Fisher', trader: 'Trader', child: 'Child', elder: 'Elder',
  boatman: 'Boatman', lampkeeper: 'Lamp-keeper', netmender: 'Net-mender',
  sweeper: 'Sweeper',
};

// Errand-flavoured hints: each line points at a real place or mechanic.
const LINES = {
  fisher: [
    'Errand: nets to the racks, east of the main pier.',
    'Five lanterns lit, and the boats find home.',
    'Throw a stone in the water. Fish jump, dogs look.',
    'Rain makes every sound softer. Use that.',
    'Pelita Dermaga burns at the end of the main pier.',
    'Tide is coming in — mind the low beach path.',
  ],
  trader: [
    'Fresh catch! Well… soon, once the lanterns burn.',
    'Errand: cart of fish from the village to Pasar Pelita.',
    'A bottle clinks loud on stone. Careful near dogs.',
    'Pelita Pasar stands mid-plaza, under watch. Careful!',
    'Market closes when the tide bell rings.',
    'Light the market lantern first, friend.',
  ],
  child: [
    'I counted the lanterns — there are five!',
    'Errand: snacks from the plaza, then race home!',
    'The dogs chase splashes. So funny!',
    'Race you to the pier!',
    'Grandma says the lighthouse one is last.',
    'Pelita Beringin is by the big tree, west of here.',
  ],
  elder: [
    'Pelita Pasang — lanterns against the tide.',
    'Errand: an offering at Sanggar Pasang, up the hill.',
    'In rain, footsteps hide. In quiet, they betray.',
    'Light them in any order, child. All five.',
    'The old bell still watches the harbour.',
    'Pelita Bakau hides deep in the mangrove, north-west.',
  ],
  boatman: [
    'No lantern, no landing. That is the rule.',
    'Errand: moor at Dermaga Teluk before the tide turns.',
    'Mud swallows sound. Grass only whispers.',
    'My boat waits for the fifth flame.',
    'Throw far, walk soft. That is the trick.',
    'Sail east from the bay — faster than the coast path.',
  ],
  lampkeeper: [
    'Errand: check every pelita, village to pier.',
    'Oil, wick, flame — in that order, always.',
    'Pelita Mercusuar is the long climb, far north-east.',
    'A lit lantern is a promise to the boats.',
    'Any order you like. Just light all five.',
  ],
  netmender: [
    'Errand: salted fish on the racks, east of the pier.',
    'A torn net catches nothing but excuses.',
    'Mud swallows sound; the pier boards creak.',
    'Pelita Dermaga is just south, end of the deck.',
    'Throw far, walk soft — dogs hear everything.',
  ],
  sweeper: [
    'Errand: sweep Pasar Pelita before the bell.',
    'Stone plaza, loud footsteps. Mind the watch.',
    'Pelita Pasar is right here — and well guarded.',
    'Dust, fish scales, lantern soot. Every day.',
    'Rain washes the plaza and hides your steps.',
  ],
};

// name, role, outfit, route, start-fraction along route, prop
const ROSTER = [
  ['Pak Rahman', 'fisher', '#2e7d6b', 'coastFisher', 0.08, 'net'],
  ['Sari', 'fisher', '#4a9e57', 'pierHands', 0.55, 'basket'],
  ['Joko', 'fisher', '#5c7a3d', 'villagePier', 0.85, 'rod'],
  ['Dewi', 'fisher', '#2f8f83', 'coastFisher', 0.62, 'basket-head'],
  ['Mak Siti', 'trader', '#c2577a', 'plazaLoop', 0.05, 'tray'],
  ['Rina', 'trader', '#d4693b', 'marketCart', 0.45, 'cart'],
  ['Mbak Lilis', 'trader', '#a54d8a', 'plazaLoop', 0.52, 'basket-head'],
  ['Pak Darmawan', 'trader', '#b5542f', 'marketNorth', 0.15, 'bundle'],
  ['Dedi', 'child', '#e8a33d', 'childRun', 0.3, 'none'],
  ['Bima', 'child', '#4db6c9', 'childBeach', 0.55, 'bucket'],
  ['Ayu', 'child', '#e86a92', 'villageGreen', 0.2, 'none'],
  ['Putri', 'child', '#7ac74f', 'childRun', 0.8, 'lantern'],
  ['Nenek Aminah', 'elder', '#7a6fb0', 'villageGreen', 0.45, 'basket'],
  ['Pak Haji', 'elder', '#8a7a5c', 'elderHill', 0.35, 'staff'],
  ['Kakek Darma', 'elder', '#6b7f8a', 'villageGreen', 0.8, 'staff'],
  ['Nenek Lastri', 'elder', '#96705a', 'elderHill', 0.85, 'bundle'],
  ['Bang Udin', 'boatman', '#3d6ea5', 'bayBoat', 0.7, 'rope'],
  ['Tono', 'boatman', '#38618c', 'pierHands', 0.1, 'rope'],
  ['Rudi', 'boatman', '#2e5f6e', 'villagePier', 0.35, 'lantern'],
  ['Ibu Ratna', 'lampkeeper', '#c9862b', 'lampTour', 0.5, 'lantern-pole'],
  ['Pak Wira', 'lampkeeper', '#a55e2e', 'lampTour', 0.05, 'lantern-pole'],
  ['Mbak Yuni', 'netmender', '#4e7d8c', 'racksHand', 0.2, 'net'],
  ['Pak Slamet', 'netmender', '#5e7a52', 'racksHand', 0.75, 'basket'],
  ['Bu Tini', 'sweeper', '#8c5a7a', 'plazaLoop', 0.8, 'broom'],
  ['Gilang', 'sweeper', '#6e6ea8', 'plazaLoop', 0.3, 'broom'],
  ['Sinta', 'trader', '#cf4f4f', 'marketCart', 0.9, 'cart'],
];

const SKIN = ['#e8b98a', '#d99e6a', '#c98a56', '#a96f42', '#8a5a36'];
const HAIR = ['#2c2118', '#1c140e', '#4a3220', '#6e6e6e', '#d8d3c8'];
const ACCENT = ['#f2d16b', '#e4572e', '#f2e3c9', '#4db6c9', '#e86a92', '#7ac74f'];
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Point at fraction f along a route polyline; also returns segment index.
function pointAlong(pts, f) {
  let total = 0;
  const lens = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    lens.push(l); total += l;
  }
  let want = f * total;
  for (let i = 0; i < lens.length; i++) {
    if (want <= lens[i] || i === lens.length - 1) {
      const u = lens[i] ? Math.min(1, want / lens[i]) : 0;
      return {
        x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u,
        y: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u,
        seg: i,
      };
    }
    want -= lens[i];
  }
  return { x: pts[0][0], y: pts[0][1], seg: 0 };
}

export function createFishers() {
  return ROSTER.map(([name, role, color, routeId, frac, prop], i) => {
    const route = ROUTES[routeId];
    const p = pointAlong(route.pts, frac);
    const node = Math.min(route.pts.length - 1, p.seg + 1);
    const t = route.pts[node];
    // Some start mid-errand at a stop so every district reads alive at once.
    const atStop = t[2] && Math.hypot(t[0] - p.x, t[1] - p.y) < 190;
    return {
      name, role, color, prop, home: routeId,
      roleLabel: ROLE_LABEL[role] || role,
      x: p.x, y: p.y, tx: t[0], ty: t[1],
      route: routeId, node, dirSign: 1,
      lane: ((i * 37) % 25) - 12, // walk slightly off the path centreline
      speed: role === 'child' ? 74 : role === 'elder' ? 30
        : prop === 'cart' ? 38 : 46 + (i % 3) * 7,
      state: atStop && i % 2 === 0 ? 'pause' : 'walk',
      activity: atStop ? t[2] : '',
      timer: 2 + (i % 5),
      say: '', sayTimer: 0,
      dirX: 1, dirY: 0, phase: i * 1.37, lineIdx: i,
      // deterministic per-person look: no two villagers alike
      skin: SKIN[i % SKIN.length],
      hair: role === 'elder' ? HAIR[3 + (i % 2)] : HAIR[i % 3],
      accent: ACCENT[(i * 2 + 1) % ACCENT.length],
      build: 0.92 + ((i * 29) % 20) / 100,       // 0.92..1.11 body width/height
      pattern: i % 3,                             // 0 plain, 1 stripes, 2 sash
      hairStyle: i % 4,                           // 0 short, 1 bun, 2 long, 3 scarf
      beard: role === 'elder' && i % 2 === 0,
      skirt: i % 2 === 0,
    };
  });
}

function advanceNode(n) {
  const route = ROUTES[n.route], pts = route.pts;
  let next = n.node + n.dirSign;
  if (route.loop) {
    next = (next + pts.length) % pts.length;
  } else if (next >= pts.length || next < 0) {
    n.dirSign *= -1;
    next = n.node + n.dirSign;
  }
  n.node = next;
  n.tx = pts[next][0]; n.ty = pts[next][1];
}

export function updateFishers(npcs, dt, player) {
  if (!Array.isArray(npcs) || !(dt > 0)) return npcs;
  clock += dt;
  for (const n of npcs) {
    n.phase += dt * (n.state === 'walk' ? 8 : 2.2);
    if (n.sayTimer > 0) { n.sayTimer -= dt; if (n.sayTimer <= 0) n.say = ''; }
    const pdx = player ? player.x - n.x : 9999, pdy = player ? player.y - n.y : 9999;
    const pDist = Math.hypot(pdx, pdy);
    // Face + greet a nearby player; children get extra excited.
    if (pDist < 96) {
      n.dirX = pdx / (pDist || 1); n.dirY = pdy / (pDist || 1);
      if (!n.say && Math.random() < dt * 0.6) {
        const lines = LINES[n.role] || LINES.fisher;
        n.say = lines[n.lineIdx++ % lines.length]; n.sayTimer = 4;
      }
      if (n.role !== 'child' || pDist < 56) { n.state = 'pause'; n.timer = Math.max(n.timer, 0.4); }
    }
    n.timer -= dt;
    if (n.state === 'pause') {
      if (n.timer <= 0 && pDist >= 96) { n.state = 'walk'; n.activity = ''; advanceNode(n); }
      else continue;
    }
    // Aim at the node, offset into this villager's lane.
    const dx0 = n.tx - n.x, dy0 = n.ty - n.y, d0 = Math.hypot(dx0, dy0) || 1;
    const gx = n.tx + (-dy0 / d0) * n.lane, gy = n.ty + (dx0 / d0) * n.lane;
    const dx = gx - n.x, dy = gy - n.y, dist = Math.hypot(dx, dy);
    if (dist < 10) { // arrived at a path node
      const stop = ROUTES[n.route].pts[n.node][2];
      if (stop) {
        n.state = 'pause'; n.activity = stop;
        n.timer = 3.5 + Math.random() * 5;
        if (Math.random() < 0.45) {
          const lines = LINES[n.role] || LINES.fisher;
          n.say = lines[n.lineIdx++ % lines.length]; n.sayTimer = 3.6;
        }
      } else {
        advanceNode(n);
      }
      continue;
    }
    const step = Math.min(dist, n.speed * dt);
    n.dirX = dx / dist; n.dirY = dy / dist;
    n.x += n.dirX * step; n.y += n.dirY * step;
  }
  updateAnimals(npcs, dt, player);
  return npcs;
}

// ------------------------------------------------------------ ambient life
let clock = 0;
const DOGS = [
  { name: 'Bimo', color: '#b98a4e', owner: 0, x: 600, y: 1560, tx: 600, ty: 1560, phase: 0, timer: 0 },
  { name: 'Cemong', color: '#5a4a3a', owner: 4, x: 1780, y: 1200, tx: 1780, ty: 1200, phase: 2, timer: 0 },
  { name: 'Putih', color: '#e8e2d4', owner: 17, x: 1700, y: 1980, tx: 1700, ty: 1980, phase: 4, timer: 0 },
  { name: 'Kopi', color: '#8a6435', owner: -1, x: 760, y: 1620, tx: 760, ty: 1620, phase: 1, timer: 0 },
];
const CHICKENS = Array.from({ length: 6 }, (_, i) => ({
  x: 560 + i * 46, y: 1580 + (i % 3) * 34, tx: 0, ty: 0,
  phase: i * 1.9, timer: i, color: ['#f2ead8', '#c9862b', '#8a5a36'][i % 3],
}));
const GULL_CENTRES = [
  { x: 1685, y: 2080, r: 150 }, { x: 3220, y: 380, r: 170 },
  { x: 1100, y: 1920, r: 190 }, { x: 3015, y: 980, r: 150 },
  { x: 550, y: 2000, r: 130 },
];

function updateAnimals(npcs, dt, player) {
  for (const d of DOGS) {
    d.phase += dt * 9; d.timer -= dt;
    const owner = d.owner >= 0 ? npcs[d.owner] : null;
    const anchor = owner || { x: 700, y: 1600 };
    if (d.timer <= 0) { // trot to a spot near the owner / the well
      d.timer = 1.6 + Math.random() * 2.6;
      const a = Math.random() * Math.PI * 2, r = 34 + Math.random() * 70;
      d.tx = anchor.x + Math.cos(a) * r; d.ty = anchor.y + Math.sin(a) * r * 0.7;
    }
    // Splash-chasing hint made visible: dogs look toward a close player.
    const dx = d.tx - d.x, dy = d.ty - d.y, dist = Math.hypot(dx, dy);
    if (dist > 6) {
      const step = Math.min(dist, 86 * dt);
      d.dirX = dx / dist; d.x += (dx / dist) * step; d.y += (dy / dist) * step;
      d.moving = true;
    } else d.moving = false;
    if (player && Math.hypot(player.x - d.x, player.y - d.y) < 90) d.dirX = Math.sign(player.x - d.x) || 1;
  }
  for (const c of CHICKENS) {
    c.phase += dt * 6; c.timer -= dt;
    if (c.timer <= 0) {
      c.timer = 1 + Math.random() * 2.4;
      c.tx = 480 + Math.random() * 420; c.ty = 1480 + Math.random() * 240;
    }
    const dx = c.tx - c.x, dy = c.ty - c.y, dist = Math.hypot(dx, dy);
    if (dist > 5) {
      const step = Math.min(dist, 30 * dt);
      c.dirX = dx / dist; c.x += (dx / dist) * step; c.y += (dy / dist) * step;
      c.moving = true;
    } else c.moving = false;
  }
}

// ---------------------------------------------------------------- drawing
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function wrapText(ctx, text, maxW) {
  const words = text.split(' '), lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

function drawBubble(ctx, x, y, text, color) {
  ctx.font = '600 12px system-ui, sans-serif';
  const lines = wrapText(ctx, text, 168);
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 20;
  const h = lines.length * 15 + 12;
  const bx = x - w / 2, by = y - h - 12;
  ctx.fillStyle = 'rgba(20,24,20,0.35)'; // soft drop shadow for depth
  roundRect(ctx, bx + 2, by + 3, w, h, 9); ctx.fill();
  ctx.fillStyle = 'rgba(255,252,240,0.97)';
  ctx.strokeStyle = color; ctx.lineWidth = 2;
  roundRect(ctx, bx, by, w, h, 9); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 6, by + h - 1); ctx.lineTo(x + 6, by + h - 1);
  ctx.lineTo(x, by + h + 8); ctx.closePath();
  ctx.fillStyle = 'rgba(255,252,240,0.97)'; ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x - 6, by + h - 1); ctx.lineTo(x, by + h + 8);
  ctx.lineTo(x + 6, by + h - 1); ctx.stroke();
  ctx.fillStyle = '#33291c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, x, by + 13 + i * 15));
}

function drawTag(ctx, n, sx, sy, scale) {
  const text = `${n.name} · ${n.roleLabel}`;
  ctx.font = '700 10.5px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 22;
  const x = sx - w / 2, y = sy + 15 * scale;
  ctx.fillStyle = 'rgba(24,28,24,0.72)';
  roundRect(ctx, x, y, w, 16, 8); ctx.fill();
  ctx.fillStyle = n.color;
  ctx.beginPath(); ctx.arc(x + 10, y + 8, 4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#fff8ea'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 18, y + 8.5);
}

function drawActivityChip(ctx, n, sx, sy, scale, time) {
  if (!n.activity || n.state !== 'pause') return;
  const bob = Math.sin(time * 2.4 + n.phase) * 1.6;
  ctx.font = 'italic 600 10px system-ui, sans-serif';
  const w = ctx.measureText(n.activity).width + 16;
  const y = sy - 40 * scale + bob;
  ctx.fillStyle = 'rgba(255,248,225,0.88)';
  ctx.strokeStyle = 'rgba(120,90,40,0.55)'; ctx.lineWidth = 1;
  roundRect(ctx, sx - w / 2, y - 8, w, 16, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5a4626'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(n.activity, sx, y);
}

function drawBasket(ctx, x, y, s, fish) {
  ctx.fillStyle = '#b98a4e';
  ctx.beginPath();
  ctx.moveTo(x - 8 * s, y - 4 * s); ctx.lineTo(x + 8 * s, y - 4 * s);
  ctx.lineTo(x + 6 * s, y + 6 * s); ctx.lineTo(x - 6 * s, y + 6 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#7d5a2e'; ctx.lineWidth = 1.3 * s; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 7.4 * s, y + 1 * s); ctx.lineTo(x + 7.4 * s, y + 1 * s); ctx.stroke();
  if (fish) {
    ctx.fillStyle = '#b9cdd6';
    ctx.beginPath(); ctx.ellipse(x - 2 * s, y - 5 * s, 5 * s, 2.2 * s, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 3 * s, y - 5 * s, 4.4 * s, 2 * s, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#33526e';
    ctx.beginPath(); ctx.arc(x - 5.6 * s, y - 6 * s, 0.9 * s, 0, Math.PI * 2); ctx.fill();
  }
}

function drawLantern(ctx, x, y, s, time, seed) {
  const flicker = 0.82 + Math.sin(time * 9 + seed * 7) * 0.1 + Math.sin(time * 23 + seed) * 0.06;
  const glow = ctx.createRadialGradient(x, y, 1, x, y, 30 * s);
  glow.addColorStop(0, `rgba(255,196,86,${0.5 * flicker})`);
  glow.addColorStop(1, 'rgba(255,196,86,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, 30 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a3520';
  roundRect(ctx, x - 4.4 * s, y - 7 * s, 8.8 * s, 3 * s, 1.4 * s); ctx.fill();
  roundRect(ctx, x - 4.4 * s, y + 4.4 * s, 8.8 * s, 3 * s, 1.4 * s); ctx.fill();
  ctx.fillStyle = `rgba(255,${Math.round(190 * flicker + 40)},90,0.95)`;
  roundRect(ctx, x - 3.6 * s, y - 4.4 * s, 7.2 * s, 9 * s, 2.4 * s); ctx.fill();
  ctx.strokeStyle = 'rgba(74,53,32,0.8)'; ctx.lineWidth = 1 * s;
  ctx.beginPath(); ctx.moveTo(x, y - 4.4 * s); ctx.lineTo(x, y + 4.6 * s); ctx.stroke();
}

function drawProp(ctx, n, sx, y, s, time) {
  const side = n.dirX >= 0 ? 1 : -1;
  const walking = n.state === 'walk';
  if (n.prop === 'cart') { // handcart trailing behind, crates of fish
    const cx = sx - n.dirX * 30 * s, cy = y + 8 * s - n.dirY * 16 * s;
    ctx.strokeStyle = '#6e4f2c'; ctx.lineWidth = 2.6 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx - 6 * s, y + 6 * s); ctx.lineTo(cx + 12 * s, cy - 4 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx + 6 * s, y + 6 * s); ctx.lineTo(cx + 12 * s, cy + 3 * s); ctx.stroke();
    ctx.fillStyle = 'rgba(20,30,25,0.25)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 13 * s, 20 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a6435';
    roundRect(ctx, cx - 18 * s, cy - 8 * s, 36 * s, 13 * s, 2.4 * s); ctx.fill();
    ctx.strokeStyle = '#5f4423'; ctx.lineWidth = 1.4 * s; ctx.stroke();
    ctx.fillStyle = '#a87c44';
    roundRect(ctx, cx - 15 * s, cy - 17 * s, 15 * s, 10 * s, 1.6 * s); ctx.fill(); ctx.stroke();
    roundRect(ctx, cx + 1 * s, cy - 15 * s, 14 * s, 9 * s, 1.6 * s); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b9cdd6'; // fish tails poking out
    for (const fx of [-9, 7]) {
      ctx.beginPath();
      ctx.moveTo(cx + fx * s, cy - 16 * s); ctx.lineTo(cx + (fx + 4) * s, cy - 22 * s);
      ctx.lineTo(cx + (fx + 7) * s, cy - 15 * s); ctx.closePath(); ctx.fill();
    }
    for (const wx of [-12, 12]) { // spoked wheels, turning as it rolls
      const wy = cy + 9 * s;
      ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 2.2 * s;
      ctx.beginPath(); ctx.arc(cx + wx * s, wy, 7 * s, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.4 * s;
      for (let k = 0; k < 3; k++) {
        const a = n.phase * 0.7 + (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(cx + wx * s - Math.cos(a) * 6.4 * s, wy - Math.sin(a) * 6.4 * s);
        ctx.lineTo(cx + wx * s + Math.cos(a) * 6.4 * s, wy + Math.sin(a) * 6.4 * s);
        ctx.stroke();
      }
    }
  } else if (n.prop === 'net') { // draped fishing net over the shoulder
    const nx = sx - side * 13 * s, ny = y + 2 * s;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(nx, ny, 9 * s, 13 * s, side * 0.35, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(214,226,210,0.5)'; ctx.fillRect(nx - 11 * s, ny - 14 * s, 22 * s, 28 * s);
    ctx.strokeStyle = 'rgba(90,110,90,0.85)'; ctx.lineWidth = 0.9 * s;
    for (let k = -4; k <= 4; k++) {
      ctx.beginPath(); ctx.moveTo(nx + k * 3.4 * s - 8 * s, ny - 14 * s);
      ctx.lineTo(nx + k * 3.4 * s + 8 * s, ny + 14 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(nx + k * 3.4 * s + 8 * s, ny - 14 * s);
      ctx.lineTo(nx + k * 3.4 * s - 8 * s, ny + 14 * s); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(70,90,70,0.9)'; ctx.lineWidth = 1.4 * s;
    ctx.beginPath(); ctx.ellipse(nx, ny, 9 * s, 13 * s, side * 0.35, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#c9a86a'; // cork floats along the hem
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.arc(nx + (k - 1.5) * 5 * s, ny + 12.4 * s, 1.7 * s, 0, Math.PI * 2); ctx.fill();
    }
  } else if (n.prop === 'basket') {
    drawBasket(ctx, sx + side * 15 * s, y + 8 * s, s, true);
  } else if (n.prop === 'tray') { // market tray held out front
    const tx = sx + side * 14 * s, ty = y + 3 * s;
    ctx.fillStyle = '#8a6435';
    ctx.beginPath(); ctx.ellipse(tx, ty, 12 * s, 4.4 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5f4423'; ctx.lineWidth = 1.2 * s; ctx.stroke();
    const goods = ['#e4572e', '#f2d16b', '#7ac74f', '#e86a92', '#f28c3c'];
    goods.forEach((g, k) => {
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(tx + (k - 2) * 4.6 * s, ty - 3.4 * s - (k % 2) * 2 * s, 2.7 * s, 0, Math.PI * 2); ctx.fill();
    });
  } else if (n.prop === 'bundle') { // big cloth bundle on the back
    const bx = sx - side * 11 * s, by = y - 3 * s;
    ctx.fillStyle = n.accent;
    ctx.beginPath(); ctx.ellipse(bx, by, 9.4 * s, 11 * s, side * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(60,45,30,0.55)'; ctx.lineWidth = 1.3 * s; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx - 8 * s, by - 6 * s); ctx.lineTo(bx + 8 * s, by + 7 * s); ctx.stroke();
    ctx.beginPath(); ctx.arc(bx, by - 11 * s, 3 * s, 0, Math.PI * 2);
    ctx.fillStyle = n.accent; ctx.fill(); ctx.stroke();
  } else if (n.prop === 'rope') {
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2.6 * s;
    for (const rr of [5.4, 3.4]) {
      ctx.beginPath(); ctx.arc(sx - side * 14 * s, y + 8 * s, rr * s, 0, Math.PI * 2); ctx.stroke();
    }
  } else if (n.prop === 'bucket') {
    const bx = sx + side * 14 * s, by = y + 9 * s;
    ctx.fillStyle = '#7d8a94';
    ctx.beginPath();
    ctx.moveTo(bx - 6 * s, by - 5 * s); ctx.lineTo(bx + 6 * s, by - 5 * s);
    ctx.lineTo(bx + 4.6 * s, by + 6 * s); ctx.lineTo(bx - 4.6 * s, by + 6 * s);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4e5a62'; ctx.lineWidth = 1.2 * s; ctx.stroke();
    ctx.fillStyle = '#9fd4e8';
    ctx.beginPath(); ctx.ellipse(bx, by - 5 * s, 5.6 * s, 1.8 * s, 0, 0, Math.PI * 2); ctx.fill();
  } else if (n.prop === 'staff') {
    const gx = sx + side * 14 * s;
    ctx.strokeStyle = '#6e4f2c'; ctx.lineWidth = 2.6 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(gx, y - 12 * s); ctx.lineTo(gx + side * 2 * s, y + 15 * s); ctx.stroke();
    ctx.fillStyle = '#8a6435';
    ctx.beginPath(); ctx.arc(gx, y - 13 * s, 3 * s, 0, Math.PI * 2); ctx.fill();
  } else if (n.prop === 'broom') {
    const sweep = n.state === 'pause' ? Math.sin(time * 3.2 + n.phase) : 0.3;
    const hx = sx + side * 10 * s, hy = y + 2 * s;
    const ex = sx + side * (18 + sweep * 7) * s, ey = y + 15 * s;
    ctx.strokeStyle = '#8a6435'; ctx.lineWidth = 2.4 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx, hy - 8 * s); ctx.lineTo(ex, ey - 4 * s); ctx.stroke();
    ctx.strokeStyle = '#d8b878'; ctx.lineWidth = 1.6 * s;
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath(); ctx.moveTo(ex, ey - 4 * s);
      ctx.lineTo(ex + (k * 3 + sweep * 4) * s, ey + 3 * s); ctx.stroke();
    }
    if (n.state === 'pause') { // dust puffs
      ctx.fillStyle = 'rgba(210,195,165,0.5)';
      for (let k = 0; k < 3; k++) {
        const u = ((time * 0.9 + k / 3 + n.phase) % 1);
        ctx.beginPath();
        ctx.arc(ex + side * u * 14 * s, ey - u * 6 * s, (2 + u * 4) * s, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (n.prop === 'rod' && n.state === 'pause') { // fishing off the deck
    const hx = sx + side * 8 * s, hy = y + 2 * s;
    const tipX = sx + side * 34 * s, tipY = y - 16 * s;
    ctx.strokeStyle = '#5f4423'; ctx.lineWidth = 2 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx - side * 6 * s, hy + 6 * s);
    ctx.quadraticCurveTo(sx + side * 20 * s, y - 14 * s, tipX, tipY); ctx.stroke();
    const bobY = y + 20 * s + Math.sin(time * 2.2 + n.phase) * 2 * s;
    ctx.strokeStyle = 'rgba(240,248,255,0.85)'; ctx.lineWidth = 1 * s;
    ctx.beginPath(); ctx.moveTo(tipX, tipY); ctx.lineTo(tipX + side * 4 * s, bobY); ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.arc(tipX + side * 4 * s, bobY, 2.4 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(160,210,230,0.7)';
    ctx.beginPath(); ctx.ellipse(tipX + side * 4 * s, bobY + 2 * s,
      (6 + Math.sin(time * 2.2 + n.phase) * 2) * s, 2.2 * s, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (n.prop === 'lantern' || n.prop === 'lantern-pole') {
    const sway = walking ? Math.sin(n.phase) * 3 * s : Math.sin(time * 1.8 + n.phase) * 1.6 * s;
    if (n.prop === 'lantern-pole') { // lamp-keeper's tall pole, lantern high
      const px = sx + side * 13 * s;
      ctx.strokeStyle = '#5f4423'; ctx.lineWidth = 2.6 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px, y + 15 * s); ctx.lineTo(px + side * 3 * s, y - 34 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + side * 3 * s, y - 34 * s);
      ctx.lineTo(px + side * 12 * s, y - 34 * s); ctx.stroke();
      drawLantern(ctx, px + side * 12 * s + sway * 0.4, y - 26 * s, s, time, n.phase);
    } else {
      drawLantern(ctx, sx + side * 15 * s + sway, y + 8 * s, s, time, n.phase);
    }
  }
}

function drawOne(ctx, n, sx, sy, time) {
  const walking = n.state === 'walk';
  const hop = n.role === 'child' && walking ? Math.abs(Math.sin(n.phase)) * 3.4 : 0;
  const bob = (walking ? Math.abs(Math.sin(n.phase)) * 2.4
    : Math.sin(time * 2 + n.phase) * 0.7) + hop;
  const scale = (n.role === 'child' ? 0.74 : n.role === 'elder' ? 0.94 : 1.04) * n.build;
  const r = 12.5 * scale, y = sy - bob;
  const side = n.dirX >= 0 ? 1 : -1;

  // contact shadow (shrinks when a child hops)
  ctx.fillStyle = 'rgba(18,28,22,0.32)';
  ctx.beginPath();
  ctx.ellipse(sx, sy + 14 * scale, r * (1 - hop * 0.03), r * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();

  // legs / skirt hem + swinging feet
  const sw = walking ? Math.sin(n.phase) * 6 * scale : 0;
  if (n.skirt) {
    ctx.fillStyle = n.accent;
    ctx.beginPath();
    ctx.moveTo(sx - r * 0.62, y + 4 * scale); ctx.lineTo(sx + r * 0.62, y + 4 * scale);
    ctx.lineTo(sx + r * 0.95, y + 14 * scale); ctx.lineTo(sx - r * 0.95, y + 14 * scale);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(50,38,26,0.5)'; ctx.lineWidth = 1.2 * scale; ctx.stroke();
  } else {
    ctx.strokeStyle = '#4a3a2c'; ctx.lineWidth = 4.4 * scale; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx - 4 * scale, y + 7 * scale);
    ctx.lineTo(sx - 4 * scale + sw * 0.7, sy + 12 * scale - bob * 0.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx + 4 * scale, y + 7 * scale);
    ctx.lineTo(sx + 4 * scale - sw * 0.7, sy + 12 * scale - bob * 0.4); ctx.stroke();
  }
  ctx.fillStyle = '#3a2c1e';
  ctx.beginPath(); ctx.ellipse(sx - 4.4 * scale + sw * 0.7, sy + 13 * scale - bob * 0.4, 3.2 * scale, 2 * scale, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(sx + 4.4 * scale - sw * 0.7, sy + 13 * scale - bob * 0.4, 3.2 * scale, 2 * scale, 0, 0, Math.PI * 2); ctx.fill();

  // behind-body props first so the silhouette layers correctly
  if (n.prop === 'cart' || n.prop === 'bundle' || n.prop === 'net') {
    drawProp(ctx, n, sx, y, scale, time);
  }

  // torso with pattern + dark outline so villagers pop off any ground
  ctx.save();
  ctx.beginPath(); ctx.ellipse(sx, y + 2 * scale, r * 0.94, r * 1.08, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = n.color; ctx.fillRect(sx - r, y - r * 1.2, r * 2, r * 2.5);
  if (n.pattern === 1) {
    ctx.fillStyle = n.accent;
    for (let k = 0; k < 3; k++) ctx.fillRect(sx - r, y + (k * 6 - 4) * scale, r * 2, 2.6 * scale);
  } else if (n.pattern === 2) {
    ctx.strokeStyle = n.accent; ctx.lineWidth = 5 * scale;
    ctx.beginPath(); ctx.moveTo(sx - r, y - 6 * scale); ctx.lineTo(sx + r, y + 9 * scale); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; // sunlit shoulder
  ctx.beginPath(); ctx.ellipse(sx - r * 0.4, y - r * 0.55, r * 0.5, r * 0.34, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(42,32,22,0.65)'; ctx.lineWidth = 1.6 * scale;
  ctx.beginPath(); ctx.ellipse(sx, y + 2 * scale, r * 0.94, r * 1.08, 0, 0, Math.PI * 2); ctx.stroke();

  // arms: swing walking, wave selling, work when paused at an errand
  const selling = n.state === 'pause' && /sell|haggl/.test(n.activity || '');
  const working = n.state === 'pause' && n.activity && !selling;
  const armSwing = walking ? Math.sin(n.phase) * 5 * scale
    : selling ? Math.sin(time * 5 + n.phase) * 4 * scale
    : working ? Math.sin(time * 3.4 + n.phase) * 3.4 * scale : 0;
  ctx.strokeStyle = n.color; ctx.lineWidth = 4.6 * scale; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx - r * 0.82, y - 2 * scale);
  ctx.lineTo(sx - r * 1.22, y + 7 * scale + armSwing); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + r * 0.82, y - 2 * scale);
  ctx.lineTo(sx + r * 1.22, y + 7 * scale - (selling ? armSwing + 9 * scale : armSwing)); ctx.stroke();
  ctx.fillStyle = n.skin; // hands
  ctx.beginPath(); ctx.arc(sx - r * 1.22, y + 7 * scale + armSwing, 2.6 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(sx + r * 1.22, y + 7 * scale - (selling ? armSwing + 9 * scale : armSwing), 2.6 * scale, 0, Math.PI * 2); ctx.fill();

  // front props
  if (!['cart', 'bundle', 'net', 'basket-head', 'none'].includes(n.prop)) {
    drawProp(ctx, n, sx, y, scale, time);
  }

  // head, face toward dir, hair / hat by role and person
  const hx = sx + n.dirX * 2.4 * scale, hy = y - r * 1.02 + n.dirY * 1.5 * scale;
  const hr = r * 0.64;
  if (n.hairStyle === 2) { // long hair down the back
    ctx.fillStyle = n.hair;
    ctx.beginPath(); ctx.ellipse(hx - side * 2 * scale, hy + 6 * scale, hr * 0.95, hr * 1.5, side * 0.15, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = n.skin;
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(42,32,22,0.55)'; ctx.lineWidth = 1.3 * scale; ctx.stroke();
  if (n.beard) {
    ctx.fillStyle = n.hair;
    ctx.beginPath(); ctx.ellipse(hx + n.dirX * 2 * scale, hy + hr * 0.72, hr * 0.72, hr * 0.62, 0, 0, Math.PI); ctx.fill();
  }
  ctx.fillStyle = '#2c2118'; // eyes + smile
  const ex = hx + n.dirX * 3.2 * scale, ey = hy + n.dirY * 2 * scale;
  ctx.beginPath(); ctx.arc(ex - 2.7 * scale, ey, 1.25 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ex + 2.7 * scale, ey, 1.25 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,26,0.8)'; ctx.lineWidth = 1.1 * scale;
  ctx.beginPath(); ctx.arc(ex, ey + 2.4 * scale, 2.6 * scale, 0.25, Math.PI - 0.25); ctx.stroke();
  ctx.fillStyle = 'rgba(232,130,110,0.45)'; // cheeks
  ctx.beginPath(); ctx.arc(ex - 4.6 * scale, ey + 2.6 * scale, 1.9 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ex + 4.6 * scale, ey + 2.6 * scale, 1.9 * scale, 0, Math.PI * 2); ctx.fill();

  if (n.role === 'fisher' || n.role === 'netmender') { // conical straw hat
    ctx.fillStyle = '#e3c878';
    ctx.beginPath(); ctx.ellipse(hx, hy - hr * 0.55, hr * 1.75, hr * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(140,110,50,0.7)'; ctx.lineWidth = 1.1 * scale; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hx - hr * 0.9, hy - hr * 0.55);
    ctx.lineTo(hx, hy - hr * 1.85); ctx.lineTo(hx + hr * 0.9, hy - hr * 0.55);
    ctx.closePath(); ctx.fillStyle = '#eed48e'; ctx.fill(); ctx.stroke();
    ctx.strokeStyle = n.accent; ctx.lineWidth = 2.2 * scale; // hat band
    ctx.beginPath(); ctx.moveTo(hx - hr * 0.72, hy - hr * 0.82);
    ctx.lineTo(hx + hr * 0.72, hy - hr * 0.82); ctx.stroke();
  } else if (n.hairStyle === 3 || n.role === 'trader' || n.role === 'sweeper') { // headscarf
    ctx.fillStyle = n.accent;
    ctx.beginPath(); ctx.arc(hx, hy - hr * 0.22, hr * 1.08, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillRect(hx - hr * 1.08, hy - hr * 0.3, hr * 2.16, hr * 0.42);
    ctx.beginPath(); // scarf knot + tail
    ctx.moveTo(hx - side * hr * 0.9, hy - hr * 0.1);
    ctx.lineTo(hx - side * hr * 1.5, hy + hr * 0.9);
    ctx.lineTo(hx - side * hr * 0.55, hy + hr * 0.55);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; // scarf dots
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath(); ctx.arc(hx + k * hr * 0.55, hy - hr * 0.62, 1.3 * scale, 0, Math.PI * 2); ctx.fill();
    }
  } else if (n.role === 'elder') { // flat woven cap
    ctx.fillStyle = '#d8c9a3';
    ctx.beginPath(); ctx.ellipse(hx, hy - hr * 0.62, hr * 1.15, hr * 0.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(140,115,70,0.7)'; ctx.lineWidth = 1.1 * scale; ctx.stroke();
  } else { // cap with brim (child / boatman / lamp-keeper)
    ctx.fillStyle = n.role === 'child' ? '#e4572e' : n.role === 'lampkeeper' ? '#8a5a1e' : '#33526e';
    ctx.beginPath(); ctx.arc(hx, hy - hr * 0.28, hr * 1.02, Math.PI, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.ellipse(hx + n.dirX * hr * 1.05, hy - hr * 0.28 + n.dirY * hr * 0.3,
      hr * 0.72, hr * 0.26, 0, 0, Math.PI * 2); ctx.fill();
    if (n.hairStyle === 1) { // bun poking out behind the cap
      ctx.fillStyle = n.hair;
      ctx.beginPath(); ctx.arc(hx - side * hr * 0.95, hy - hr * 0.55, hr * 0.42, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (n.hairStyle === 1 && n.role !== 'child' && n.role !== 'boatman' && n.role !== 'lampkeeper') {
    ctx.fillStyle = n.hair;
    ctx.beginPath(); ctx.arc(hx - side * hr * 0.8, hy - hr * 0.9, hr * 0.45, 0, Math.PI * 2); ctx.fill();
  }

  if (n.prop === 'basket-head') { // balanced on top, steady while walking
    drawBasket(ctx, hx, hy - hr * 1.75, scale * 1.05, true);
  }

  drawTag(ctx, n, sx, sy, scale);
  if (n.say) drawBubble(ctx, sx, sy - 26 * scale, n.say, n.color);
  else drawActivityChip(ctx, n, sx, sy, scale, time);
}

function drawDog(ctx, d, sx, sy) {
  const dir = d.dirX >= 0 ? 1 : -1;
  const run = d.moving ? Math.sin(d.phase) * 3 : 0;
  ctx.fillStyle = 'rgba(18,28,22,0.3)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 8, 13, 4.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = d.color; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  for (const lx of [-8, 8]) { // legs
    ctx.beginPath(); ctx.moveTo(sx + lx, sy + 2);
    ctx.lineTo(sx + lx + (lx < 0 ? run : -run), sy + 8); ctx.stroke();
  }
  const wag = Math.sin(d.phase * 1.7) * 5; // tail
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(sx - dir * 12, sy - 3);
  ctx.quadraticCurveTo(sx - dir * 18, sy - 8, sx - dir * 17, sy - 13 + wag * 0.4); ctx.stroke();
  ctx.fillStyle = d.color; // body + pale belly patch
  ctx.beginPath(); ctx.ellipse(sx, sy - 2, 13.5, 7.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(42,32,22,0.55)'; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.fillStyle = 'rgba(255,250,238,0.75)';
  ctx.beginPath(); ctx.ellipse(sx + dir * 3, sy + 1.6, 8, 3.8, 0, 0, Math.PI * 2); ctx.fill();
  const hx = sx + dir * 14, hy = sy - 7; // head, ear, snout, collar
  ctx.fillStyle = d.color;
  ctx.beginPath(); ctx.arc(hx, hy, 6.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(hx + dir * 6, hy + 2, 4.4, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2c2118';
  ctx.beginPath(); ctx.arc(hx + dir * 9.6, hy + 1.4, 1.7, 0, Math.PI * 2); ctx.fill(); // nose
  ctx.beginPath(); ctx.arc(hx + dir * 2.4, hy - 1.6, 1.3, 0, Math.PI * 2); ctx.fill(); // eye
  ctx.fillStyle = d.color; // floppy ear
  ctx.beginPath(); ctx.ellipse(hx - dir * 3.4, hy - 2, 3, 5.4, dir * 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(42,32,22,0.5)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.strokeStyle = '#c93b3b'; ctx.lineWidth = 3; // red collar + tag
  ctx.beginPath(); ctx.moveTo(hx - dir * 5.4, hy + 3.4); ctx.lineTo(hx - dir * 1.4, hy + 6.4); ctx.stroke();
  ctx.fillStyle = '#f2d16b';
  ctx.beginPath(); ctx.arc(hx - dir * 2.6, hy + 7.6, 2, 0, Math.PI * 2); ctx.fill();
  ctx.font = '700 9px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(24,28,24,0.65)';
  const w = ctx.measureText(d.name).width + 12;
  roundRect(ctx, sx - w / 2, sy + 10, w, 13, 6.5); ctx.fill();
  ctx.fillStyle = '#fff8ea'; ctx.textBaseline = 'middle';
  ctx.fillText(d.name, sx, sy + 16.5);
}

function drawChicken(ctx, c, sx, sy, time) {
  const dir = c.dirX >= 0 ? 1 : -1;
  const peck = c.moving ? 0 : Math.max(0, Math.sin(time * 3 + c.phase)) * 3.4;
  ctx.fillStyle = 'rgba(18,28,22,0.26)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 6, 8, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9862b'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx - 2.4, sy + 2); ctx.lineTo(sx - 2.4, sy + 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + 2.4, sy + 2); ctx.lineTo(sx + 2.4, sy + 6); ctx.stroke();
  ctx.fillStyle = c.color;
  ctx.beginPath(); ctx.ellipse(sx, sy - 1, 8.6, 6.4, dir * -0.15, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(80,60,35,0.55)'; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.beginPath(); // tail feathers
  ctx.moveTo(sx - dir * 7.6, sy - 3); ctx.lineTo(sx - dir * 13, sy - 9);
  ctx.lineTo(sx - dir * 6, sy - 6.4); ctx.closePath(); ctx.fill();
  const hx = sx + dir * 8.4, hy = sy - 6.4 + peck;
  ctx.beginPath(); ctx.arc(hx, hy, 3.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e4572e'; // comb + beak
  ctx.beginPath(); ctx.arc(hx - 1.4, hy - 3.8, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx + 1.6, hy - 4.2, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2a33d';
  ctx.beginPath(); ctx.moveTo(hx + dir * 3.4, hy - 0.6);
  ctx.lineTo(hx + dir * 7.4, hy + 0.8); ctx.lineTo(hx + dir * 3.4, hy + 2.2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2c2118';
  ctx.beginPath(); ctx.arc(hx + dir * 1.2, hy - 0.8, 1, 0, Math.PI * 2); ctx.fill();
}

function drawGulls(ctx, camera, time) {
  for (let i = 0; i < 10; i++) {
    const c = GULL_CENTRES[i % GULL_CENTRES.length];
    const a = time * (0.16 + (i % 3) * 0.035) + i * 2.4;
    const gx = c.x + Math.cos(a) * c.r, gy = c.y + Math.sin(a) * c.r * 0.42;
    const sx = gx - camera.x, sy = gy - camera.y;
    if (sx < -60 || sy < -80 || sx > 2400 || sy > 1600) continue;
    const flap = Math.sin(time * 7 + i * 1.8) * 6;
    const dir = Math.cos(a) >= 0 ? -1 : 1; // heading along the circle
    // ground shadow, offset south-east: sells the height
    ctx.strokeStyle = 'rgba(25,40,45,0.28)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + 26 - 11, sy + 64 + flap * 0.4);
    ctx.quadraticCurveTo(sx + 26, sy + 58, sx + 26 + 11, sy + 64 + flap * 0.4);
    ctx.stroke();
    // white body, grey wings, orange beak
    ctx.strokeStyle = '#eef3f6'; ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(sx - 15, sy + flap);
    ctx.quadraticCurveTo(sx - 5, sy - 5, sx, sy);
    ctx.quadraticCurveTo(sx + 5, sy - 5, sx + 15, sy + flap);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,140,155,0.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sx - 15, sy + flap); ctx.quadraticCurveTo(sx - 5, sy - 3.4, sx, sy + 1.4);
    ctx.quadraticCurveTo(sx + 5, sy - 3.4, sx + 15, sy + flap);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(sx, sy + 1, 6.4, 3.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + dir * 6.4, sy - 0.6, 3.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f28c3c';
    ctx.beginPath(); ctx.moveTo(sx + dir * 9, sy - 1.4);
    ctx.lineTo(sx + dir * 14.4, sy); ctx.lineTo(sx + dir * 9, sy + 1.4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2c2118';
    ctx.beginPath(); ctx.arc(sx + dir * 7, sy - 1.4, 0.95, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawFishers(ctx, npcs, camera = { x: 0, y: 0 }, time = 0) {
  if (!ctx || !Array.isArray(npcs)) return;
  const t = time || clock;
  const items = [
    ...npcs.map((n) => ({ y: n.y, npc: n })),
    ...DOGS.map((d) => ({ y: d.y, dog: d })),
    ...CHICKENS.map((c) => ({ y: c.y, chicken: c })),
  ].sort((a, b) => a.y - b.y); // painter's order across people + animals
  for (const it of items) {
    if (it.npc) drawOne(ctx, it.npc, it.npc.x - camera.x, it.npc.y - camera.y, t);
    else if (it.dog) drawDog(ctx, it.dog, it.dog.x - camera.x, it.dog.y - camera.y);
    else drawChicken(ctx, it.chicken, it.chicken.x - camera.x, it.chicken.y - camera.y, t);
  }
  drawGulls(ctx, camera, t); // overhead, above everything
}
export default createFishers;
