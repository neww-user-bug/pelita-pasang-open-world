// npcFishers.js — Pelita Pasang villagers: wander, chat, hint.
// Self-contained anchors; world coords, camera = {x,y} top-left offset.

export const ANCHORS = {
  village:    { x: 640,  y: 620,  r: 150 },
  market:     { x: 880,  y: 520,  r: 110 },
  pier:       { x: 1080, y: 820,  r: 90 },
  mangrove:   { x: 340,  y: 900,  r: 130 },
  lighthouse: { x: 1240, y: 300,  r: 100 },
  beach:      { x: 760,  y: 1020, r: 140 },
};
const ROUTES = {
  fisher:  ['pier', 'beach', 'mangrove', 'village'],
  trader:  ['market', 'village', 'pier'],
  child:   ['village', 'market', 'beach'],
  elder:   ['village', 'lighthouse', 'market'],
  boatman: ['pier', 'beach', 'village'],
};
const LINES = {
  fisher: [
    'Tide is coming in — mind the low path.',
    'Five lanterns lit, and the boats find home.',
    'Throw a stone in the water. Fish jump, dogs look.',
    'Rain makes every sound softer. Use that.',
  ],
  trader: [
    'Fresh catch! Well… soon, once the lanterns burn.',
    'A bottle clinks loud on stone. Careful near dogs.',
    'Market closes when the tide bell rings.',
    'Light the market lantern first, friend.',
  ],
  child: [
    'I counted the lanterns — there are five!',
    'The dogs chase splashes. So funny!',
    'Race you to the pier!',
    'Grandma says the lighthouse one is last.',
  ],
  elder: [
    'Pelita Pasang — lanterns against the tide.',
    'In rain, footsteps hide. In quiet, they betray.',
    'Light them in any order, child. All five.',
    'The old bell still watches the harbour.',
  ],
  boatman: [
    'No lantern, no landing. That is the rule.',
    'Mud swallows sound. Grass only whispers.',
    'My boat waits for the fifth flame.',
    'Throw far, walk soft. That is the trick.',
  ],
};
const ROSTER = [
  ['Pak Rahman', 'fisher', '#2e7d6b'], ['Mak Siti', 'trader', '#c2577a'],
  ['Dedi', 'child', '#e8a33d'], ['Nenek Aminah', 'elder', '#7a6fb0'],
  ['Bang Udin', 'boatman', '#3d6ea5'], ['Sari', 'fisher', '#4a9e57'],
  ['Pak Haji', 'elder', '#8a7a5c'], ['Rina', 'trader', '#d4693b'],
  ['Bima', 'child', '#4db6c9'], ['Joko', 'fisher', '#5c7a3d'],
  ['Mbak Lilis', 'trader', '#a54d8a'], ['Kakek Darma', 'elder', '#6b7f8a'],
  ['Tono', 'boatman', '#38618c'], ['Ayu', 'child', '#e86a92'],
];
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function nearAnchor(name) {
  const a = ANCHORS[name] || ANCHORS.village;
  const ang = Math.random() * Math.PI * 2, d = Math.random() * a.r;
  return { x: a.x + Math.cos(ang) * d, y: a.y + Math.sin(ang) * d * 0.72 };
}

export function createFishers() {
  return ROSTER.map(([name, role, color], i) => {
    const home = pick(ROUTES[role]), p = nearAnchor(home), t = nearAnchor(pick(ROUTES[role]));
    return {
      name, role, color, home,
      x: p.x, y: p.y, tx: t.x, ty: t.y,
      speed: role === 'child' ? 62 : role === 'elder' ? 26 : 40 + (i % 3) * 6,
      state: 'walk', timer: 0, say: '', sayTimer: 0,
      dirX: 1, dirY: 0, phase: Math.random() * Math.PI * 2, lineIdx: i,
    };
  });
}

export function updateFishers(npcs, dt, player) {
  if (!Array.isArray(npcs) || !(dt > 0)) return npcs;
  for (const n of npcs) {
    n.phase += dt * (n.state === 'walk' ? 7 : 2);
    if (n.sayTimer > 0) { n.sayTimer -= dt; if (n.sayTimer <= 0) n.say = ''; }
    const pdx = player ? player.x - n.x : 9999, pdy = player ? player.y - n.y : 9999;
    const pDist = Math.hypot(pdx, pdy);
    // Face + greet a nearby player; children get extra excited.
    if (pDist < 84) {
      n.dirX = pdx / (pDist || 1); n.dirY = pdy / (pDist || 1);
      if (!n.say && Math.random() < dt * 0.55) {
        const lines = LINES[n.role];
        n.say = lines[n.lineIdx++ % lines.length]; n.sayTimer = 3.6;
      }
      if (n.role !== 'child' || pDist < 52) { n.state = 'pause'; n.timer = Math.max(n.timer, 0.4); }
    }
    n.timer -= dt;
    if (n.state === 'pause') {
      if (n.timer <= 0 && pDist >= 84) n.state = 'walk';
      else continue;
    }
    const dx = n.tx - n.x, dy = n.ty - n.y, dist = Math.hypot(dx, dy);
    if (dist < 8) { // arrived: linger, sometimes chat, pick next anchor
      n.state = 'pause'; n.timer = 1.6 + Math.random() * 3.4;
      if (Math.random() < 0.3) {
        const lines = LINES[n.role];
        n.say = lines[n.lineIdx++ % lines.length]; n.sayTimer = 3.2;
      }
      const next = nearAnchor(pick(ROUTES[n.role])); n.tx = next.x; n.ty = next.y;
      continue;
    }
    const step = Math.min(dist, n.speed * dt);
    n.dirX = dx / dist; n.dirY = dy / dist;
    n.x += n.dirX * step; n.y += n.dirY * step;
  }
  return npcs;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawBubble(ctx, x, y, text) {
  ctx.font = '11px system-ui, sans-serif';
  const w = Math.min(210, ctx.measureText(text).width + 16);
  const bx = x - w / 2, by = y - 58;
  ctx.fillStyle = 'rgba(255,252,240,0.95)'; ctx.strokeStyle = 'rgba(90,70,40,0.5)';
  roundRect(ctx, bx, by, w, 24, 8); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 5, by + 24); ctx.lineTo(x + 5, by + 24); ctx.lineTo(x, by + 31);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3a2f22'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, by + 12, w - 10);
}
function drawOne(ctx, n, sx, sy, time) {
  const walking = n.state === 'walk';
  const bob = walking ? Math.abs(Math.sin(n.phase)) * 2.2 : Math.sin(time * 2 + n.phase) * 0.6;
  const scale = n.role === 'child' ? 0.72 : n.role === 'elder' ? 0.92 : 1;
  const r = 11 * scale, y = sy - bob;
  // shadow + feet
  ctx.fillStyle = 'rgba(20,30,25,0.28)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 12 * scale, r * 0.95, r * 0.36, 0, 0, Math.PI * 2); ctx.fill();
  if (walking) {
    ctx.fillStyle = '#4a3a2c';
    const sw = Math.sin(n.phase) * 5 * scale;
    ctx.beginPath(); ctx.arc(sx - 4 * scale + sw * 0.4, sy + 11 * scale, 2.6 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + 4 * scale - sw * 0.4, sy + 11 * scale, 2.6 * scale, 0, Math.PI * 2); ctx.fill();
  }
  // body (sarong/tunic) + arms swing
  ctx.fillStyle = n.color;
  ctx.beginPath(); ctx.ellipse(sx, y + 3 * scale, r * 0.92, r * 1.05, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = n.color; ctx.lineWidth = 4 * scale; ctx.lineCap = 'round';
  const arm = walking ? Math.sin(n.phase) * 4 * scale : 0;
  ctx.beginPath(); ctx.moveTo(sx - r * 0.8, y); ctx.lineTo(sx - r * 1.15, y + 7 * scale + arm); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + r * 0.8, y); ctx.lineTo(sx + r * 1.15, y + 7 * scale - arm); ctx.stroke();
  // basket / bundle by role
  if (n.role === 'fisher' || n.role === 'trader') {
    ctx.fillStyle = '#b98a4e';
    roundRect(ctx, sx + r * 0.75, y + 4 * scale, 10 * scale, 8 * scale, 2); ctx.fill();
    ctx.strokeStyle = '#8a6435'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#cfd8dc'; ctx.beginPath();
    ctx.ellipse(sx + r * 0.75 + 5 * scale, y + 4 * scale, 4 * scale, 2 * scale, -0.4, 0, Math.PI * 2); ctx.fill();
  }
  if (n.role === 'boatman') { // coiled rope
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2.4 * scale;
    ctx.beginPath(); ctx.arc(sx - r * 1.05, y + 8 * scale, 4.4 * scale, 0, Math.PI * 2); ctx.stroke();
  }
  // head, face toward dir
  const hx = sx + n.dirX * 2.2 * scale, hy = y - r * 0.95 + n.dirY * 1.4 * scale;
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath(); ctx.arc(hx, hy, r * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2c2118';
  ctx.beginPath(); ctx.arc(hx + n.dirX * 3 * scale - 2.4 * scale, hy + n.dirY * 2 * scale, 1.15 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx + n.dirX * 3 * scale + 2.4 * scale, hy + n.dirY * 2 * scale, 1.15 * scale, 0, Math.PI * 2); ctx.fill();
  // hats: conical for fisher/elder, cap for child/boatman, scarf for trader
  if (n.role === 'fisher' || n.role === 'elder') {
    ctx.fillStyle = n.role === 'elder' ? '#d8c9a3' : '#e3c878';
    ctx.beginPath(); ctx.ellipse(hx, hy - r * 0.42, r * 1.05, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(hx - r * 0.55, hy - r * 0.42); ctx.lineTo(hx, hy - r * 1.15);
    ctx.lineTo(hx + r * 0.55, hy - r * 0.42); ctx.closePath(); ctx.fill();
  } else if (n.role === 'trader') {
    ctx.fillStyle = '#f2e3c9';
    ctx.beginPath(); ctx.arc(hx, hy - r * 0.18, r * 0.68, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(hx - r * 0.68, hy - r * 0.22, r * 1.36, r * 0.3);
  } else {
    ctx.fillStyle = n.role === 'child' ? '#e4572e' : '#33526e';
    ctx.beginPath(); ctx.arc(hx, hy - r * 0.2, r * 0.64, Math.PI, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx + n.dirX * r * 0.7, hy - r * 0.2, r * 0.45, r * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  }
  // name tag (small, only when speaking to keep scene clean)
  if (n.say) {
    ctx.font = 'bold 10px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(30,25,18,0.75)';
    ctx.fillText(n.name, sx, sy + 24 * scale);
    drawBubble(ctx, sx, sy - 14 * scale, n.say);
  }
}

export function drawFishers(ctx, npcs, camera = { x: 0, y: 0 }, time = 0) {
  if (!ctx || !Array.isArray(npcs)) return;
  const sorted = [...npcs].sort((a, b) => a.y - b.y); // painter's order
  for (const n of sorted) drawOne(ctx, n, n.x - camera.x, n.y - camera.y, time);
}
export default createFishers;
