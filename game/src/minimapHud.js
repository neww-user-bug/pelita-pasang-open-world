// Pelita Pasang — minimap, full-map overlay, route ribbon, HUD text.
// Drawn for small-size legibility: smoothed organic coast, blob districts,
// collision-free labels, bold amber route, oversized markers.
import { WORLD, DISTRICTS, LANDMARKS, LANTERNS, PIERS, PATHS, TIDE_BELLS, KITE_LAUNCHES, groundAt } from './worldMap.js';

const TERRAIN = { water: '#17617f', sand: '#ecd29a', grass: '#69a85e', wood: '#a4744a', stone: '#a8a49b', mud: '#57744e' };
const GOLD = '#ffd34d';
const AMBER = '#ffb020';
const INK = 'rgba(10,17,23,0.94)';

// ---------- small helpers ----------
function litSet(state) {
  const v = state && state.lanternsLit;
  return v instanceof Set ? v : new Set(Array.isArray(v) ? v : []);
}
function timeSec(state) {
  const t = state && typeof state.time === 'number' ? state.time : 0;
  return t > 10000 ? t / 1000 : t;
}
function tide01(state) {
  let t = state && typeof state.tide === 'number' ? state.tide : 0;
  if (t > 1) t /= 100;
  return Math.max(0, Math.min(1, t));
}
function pathPoints(p) {
  return Array.isArray(p) ? p : ((p && (p.points || p.pts || p.vertices)) || []);
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function bounds() {
  const W = WORLD || {};
  let minX = W.minX ?? W.x ?? 0;
  let minY = W.minY ?? W.y ?? 0;
  let maxX = W.maxX ?? (W.w || W.width ? minX + (W.w || W.width) : NaN);
  let maxY = W.maxY ?? (W.h || W.height ? minY + (W.h || W.height) : NaN);
  if (!isFinite(maxX) || !isFinite(maxY) || maxX <= minX || maxY <= minY) {
    minX = Infinity; minY = Infinity; maxX = -Infinity; maxY = -Infinity;
    for (const d of DISTRICTS || []) {
      minX = Math.min(minX, d.x); minY = Math.min(minY, d.y);
      maxX = Math.max(maxX, d.x + (d.w || 0)); maxY = Math.max(maxY, d.y + (d.h || 0));
    }
    for (const list of [LANDMARKS, LANTERNS, PIERS]) for (const o of list || []) {
      minX = Math.min(minX, o.x); minY = Math.min(minY, o.y);
      maxX = Math.max(maxX, o.x); maxY = Math.max(maxY, o.y);
    }
    if (!isFinite(minX)) { minX = 0; minY = 0; maxX = 100; maxY = 100; }
    const padX = (maxX - minX) * 0.04 + 1, padY = (maxY - minY) * 0.04 + 1;
    minX -= padX; maxX += padX; minY -= padY; maxY += padY;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}
function projector(ctx, pad) {
  const cw = ctx.canvas.width, ch = ctx.canvas.height, b = bounds();
  const scale = Math.min((cw - pad * 2) / b.w, (ch - pad * 2) / b.h);
  const w = b.w * scale, h = b.h * scale;
  const left = (cw - w) / 2, top = (ch - h) / 2;
  return { cw, ch, b, scale, left, top, w, h,
    px: (x) => left + (x - b.minX) * scale, py: (y) => top + (y - b.minY) * scale };
}
function font(size, bold) { return `${bold ? '800 ' : '600 '}${size}px system-ui, sans-serif`; }
function label(ctx, text, x, y, size, align = 'center', color = '#fff', bold = true) {
  if (!text) return;
  ctx.save();
  ctx.font = font(size, bold);
  const tw = ctx.measureText(text).width, m = 5;
  if (align === 'center') x = clamp(x, tw / 2 + m, ctx.canvas.width - tw / 2 - m);
  else if (align === 'left') x = clamp(x, m, ctx.canvas.width - tw - m);
  else x = clamp(x, tw + m, ctx.canvas.width - m);
  y = clamp(y, size / 2 + m, ctx.canvas.height - size / 2 - m);
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(3, size / 3);
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
  ctx.restore();
}
function dot(ctx, x, y, r, fill, ring = INK, ringW = 1.8) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill; ctx.fill();
  if (ringW > 0) { ctx.lineWidth = ringW; ctx.strokeStyle = ring; ctx.stroke(); }
  ctx.restore();
}
function seeded(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

// ---------- collision-free labels ----------
// Each placed label reserves its box; later (lower-priority) labels try a
// ring of candidate offsets and are dropped rather than overlapping.
function makeLabeler(ctx, reserved) {
  const boxes = reserved.slice();
  const hits = (b) => boxes.some((o) =>
    b.x < o.x + o.w + 3 && b.x + b.w + 3 > o.x && b.y < o.y + o.h + 3 && b.y + b.h + 3 > o.y);
  return function place(text, x, y, size, color, opts = {}) {
    if (!text) return false;
    ctx.save(); ctx.font = font(size, opts.bold !== false);
    const tw = ctx.measureText(text).width; ctx.restore();
    const bw = tw + (opts.pill ? 18 : 8), bh = size + (opts.pill ? 11 : 7);
    const dists = opts.dists || [0];
    const dirs = opts.dirs || [[0, 0]];
    for (const d of dists) for (const [dx, dy] of dirs) {
      const cx = clamp(x + dx * d, bw / 2 + 5, ctx.canvas.width - bw / 2 - 5);
      const cy = clamp(y + dy * d, bh / 2 + 5, ctx.canvas.height - bh / 2 - 5);
      const box = { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
      if (hits(box)) continue;
      boxes.push(box);
      if (opts.pill) {
        ctx.save();
        ctx.fillStyle = opts.pill; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(box.x, box.y, bw, bh, bh / 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      label(ctx, text, cx, cy + 0.5, size, 'center', color, opts.bold !== false);
      return true;
    }
    return false;
  };
}
const AROUND = [[0, 1], [0, -1], [1, 0], [-1, 0], [0.8, 0.8], [-0.8, 0.8], [0.8, -0.8], [-0.8, -0.8]];

// ---------- terrain: smoothed offscreen so the coast reads organic ----------
let terrainCache = null;
function drawTerrain(ctx, p, state, cols) {
  const rows = Math.max(8, Math.round(cols * p.h / p.w));
  const tide = tide01(state);
  ctx.save();
  const sea = ctx.createLinearGradient ? ctx.createLinearGradient(0, 0, 0, p.ch) : null;
  if (sea) { sea.addColorStop(0, '#1b6d8c'); sea.addColorStop(1, '#0f4a68'); ctx.fillStyle = sea; }
  else ctx.fillStyle = TERRAIN.water;
  ctx.fillRect(0, 0, p.cw, p.ch);
  const key = `${cols}x${rows}|${Math.round(tide * 20)}`;
  let off = terrainCache && terrainCache.key === key ? terrainCache.canvas : null;
  if (!off && typeof document !== 'undefined' && document.createElement) {
    try {
      off = document.createElement('canvas'); off.width = cols; off.height = rows;
      const g = off.getContext('2d');
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const wx = p.b.minX + (i + 0.5) / cols * p.b.w;
        const wy = p.b.minY + (j + 0.5) / rows * p.b.h;
        let t = 'water';
        try { t = groundAt(wx, wy, tide) || 'water'; } catch (e) { /* water */ }
        g.fillStyle = TERRAIN[t] || TERRAIN.grass;
        g.fillRect(i, j, 1, 1);
      }
      terrainCache = { key, canvas: off };
    } catch (e) { off = null; }
  }
  if (off) {
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, p.left, p.top, p.w, p.h);
  } else { // fallback: overlapping discs, still no hard blocks
    const cw = p.w / cols, ch = p.h / rows;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const wx = p.b.minX + (i + 0.5) / cols * p.b.w;
      const wy = p.b.minY + (j + 0.5) / rows * p.b.h;
      let t = 'water';
      try { t = groundAt(wx, wy, tide) || 'water'; } catch (e) { /* water */ }
      ctx.fillStyle = TERRAIN[t] || TERRAIN.grass;
      ctx.beginPath();
      ctx.arc(p.left + (i + 0.5) * cw, p.top + (j + 0.5) * ch, Math.max(cw, ch) * 0.78, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Deterministic texture: wave ticks on water, speckles on land.
  const step = Math.max(26, p.w / 30);
  ctx.lineCap = 'round';
  for (let gy = p.top + step * 0.5, j = 0; gy < p.top + p.h; gy += step, j++) {
    for (let gx = p.left + step * 0.5, i = 0; gx < p.left + p.w; gx += step, i++) {
      const r1 = seeded(i * 31 + j * 57), r2 = seeded(i * 17 + j * 91);
      const x = gx + (r1 - 0.5) * step * 0.8, y = gy + (r2 - 0.5) * step * 0.8;
      const wx = p.b.minX + (x - p.left) / p.scale, wy = p.b.minY + (y - p.top) / p.scale;
      let t = 'water';
      try { t = groundAt(wx, wy, tide); } catch (e) { /* water */ }
      if (t === 'water') {
        ctx.strokeStyle = 'rgba(190,230,245,0.4)'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(x, y, step * 0.16, Math.PI * 1.08, Math.PI * 1.72); ctx.stroke();
      } else if (t === 'grass' || t === 'mud') {
        ctx.fillStyle = t === 'mud' ? 'rgba(30,60,34,0.5)' : 'rgba(38,92,40,0.42)';
        ctx.beginPath(); ctx.arc(x, y, Math.max(2.2, step * 0.09), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

// ---------- districts as wobbly blobs, not rectangles ----------
function blobPath(ctx, p, d) {
  const x0 = p.px(d.x), y0 = p.py(d.y);
  const w = (d.w || 0) * p.scale, h = (d.h || 0) * p.scale;
  const cx = x0 + w / 2, cy = y0 + h / 2;
  const pts = [], N = 28, seed = (d.id || '').length * 7 + d.x * 0.01;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const wob = 0.9 + 0.1 * Math.sin(a * 3 + seed) + 0.05 * Math.sin(a * 5 + seed * 2);
    pts.push([cx + Math.cos(a) * (w / 2) * wob, cy + Math.sin(a) * (h / 2) * wob]);
  }
  ctx.beginPath();
  for (let i = 0; i < N; i++) {
    const [x, y] = pts[i], [nx, ny] = pts[(i + 1) % N];
    const mx = (x + nx) / 2, my = (y + ny) / 2;
    if (i === 0) ctx.moveTo(mx, my); else ctx.quadraticCurveTo(x, y, mx, my);
  }
  ctx.closePath();
}
function drawDistricts(ctx, p, alpha) {
  ctx.save();
  for (const d of DISTRICTS || []) {
    blobPath(ctx, p, d);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = typeof d.color === 'string' ? d.color : '#ffffff';
    ctx.fill();
    ctx.globalAlpha = Math.min(1, alpha + 0.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 6]); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
}
// Hand-tuned label anchors in open ground, away from icons.
const DISTRICT_ANCHOR = {
  village: [370, 1835], market: [1740, 1455], pier: [2220, 2125],
  mangrove: [575, 175], lighthouse: [2835, 175],
};
function drawDistrictLabels(place, p, size) {
  for (const d of DISTRICTS || []) {
    const a = DISTRICT_ANCHOR[d.id] || [d.x + (d.w || 0) / 2, d.y + 90];
    place(String(d.name || '').toUpperCase(), p.px(a[0]), p.py(a[1]), size, '#ffffff',
      { pill: 'rgba(12,20,26,0.55)', dists: [0, 26, 52], dirs: AROUND });
  }
}

// ---------- paths & route ----------
function smoothLine(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
}
function drawPaths(ctx, p, width) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [lw, style] of [[width + 3, 'rgba(74,50,26,0.8)'], [width, '#f6e7bd']]) {
    ctx.lineWidth = lw; ctx.strokeStyle = style;
    for (const path of PATHS || []) {
      const pts = pathPoints(path);
      if (pts.length < 2) continue;
      smoothLine(ctx, pts.map((v) => [p.px(v.x), p.py(v.y)]));
      ctx.stroke();
    }
  }
  ctx.restore();
}
function nearestVertex(pt) {
  let best = null;
  (PATHS || []).forEach((path, pi) => pathPoints(path).forEach((v, vi) => {
    const d = Math.hypot(v.x - pt.x, v.y - pt.y);
    if (!best || d < best.d) best = { pi, vi, x: v.x, y: v.y, d };
  }));
  return best;
}
export function routeRibbonPoints(player, target) {
  if (!player || !target) return [];
  const start = { x: player.x, y: player.y }, end = { x: target.x, y: target.y };
  const entry = nearestVertex(start), exit = nearestVertex(end);
  if (!entry || !exit) return [start, end];
  const pts = [start];
  if (entry.pi === exit.pi) {
    const verts = pathPoints(PATHS[entry.pi]);
    const step = entry.vi <= exit.vi ? 1 : -1;
    for (let i = entry.vi; ; i += step) {
      pts.push({ x: verts[i].x, y: verts[i].y });
      if (i === exit.vi) break;
    }
  } else {
    let cur = entry;
    const seen = new Set([`${cur.pi}:${cur.vi}`]);
    pts.push({ x: cur.x, y: cur.y });
    for (let hops = 0; hops < 24; hops++) {
      const curDist = Math.hypot(cur.x - exit.x, cur.y - exit.y);
      if (curDist < 1e-6) break;
      let next = null;
      (PATHS || []).forEach((path, pi) => pathPoints(path).forEach((v, vi) => {
        if (seen.has(`${pi}:${vi}`)) return;
        const toExit = Math.hypot(v.x - exit.x, v.y - exit.y);
        if (toExit >= curDist) return;
        const cost = Math.hypot(v.x - cur.x, v.y - cur.y) + toExit * 0.6;
        if (!next || cost < next.cost) next = { pi, vi, x: v.x, y: v.y, cost };
      }));
      if (!next) break;
      seen.add(`${next.pi}:${next.vi}`);
      pts.push({ x: next.x, y: next.y });
      cur = next;
    }
    if (Math.hypot(cur.x - exit.x, cur.y - exit.y) > 1e-6) pts.push({ x: exit.x, y: exit.y });
  }
  pts.push(end);
  return pts;
}
function drawRoute(ctx, p, state, scale = 1) {
  if (!state || !state.player || !state.target) return;
  const pts = routeRibbonPoints(state.player, state.target)
    .map((v) => [p.px(v.x), p.py(v.y)]);
  if (pts.length < 2) return;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  smoothLine(ctx, pts);
  ctx.strokeStyle = 'rgba(80,44,4,0.9)'; ctx.lineWidth = 15 * scale; ctx.stroke();
  smoothLine(ctx, pts);
  ctx.strokeStyle = AMBER; ctx.lineWidth = 9.5 * scale; ctx.stroke();
  smoothLine(ctx, pts);
  ctx.setLineDash([12 * scale, 10 * scale]);
  ctx.lineDashOffset = -timeSec(state) * 46 * scale;
  ctx.strokeStyle = '#fff7dd'; ctx.lineWidth = 3.6 * scale; ctx.stroke();
  ctx.setLineDash([]);
  // Direction chevrons marching toward the target.
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const len = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, bx - ax);
    for (let d = 34 * scale - acc; d < len; d += 52 * scale) {
      const x = ax + Math.cos(ang) * d, y = ay + Math.sin(ang) * d, s = 8 * scale;
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(s * 0.7, 0); ctx.lineTo(-s * 0.5, s * 0.62); ctx.lineTo(-s * 0.5, -s * 0.62);
      ctx.closePath();
      ctx.fillStyle = '#7a4a00'; ctx.fill();
      ctx.restore();
    }
    acc = (acc + len) % (52 * scale);
  }
  ctx.restore();
}

// ---------- markers (oversized, haloed: readable shrunk) ----------
function drawLanterns(ctx, p, state, r) {
  const lit = litSet(state), t = timeSec(state);
  for (const l of LANTERNS || []) {
    const x = p.px(l.x), y = p.py(l.y);
    if (lit.has(l.id)) {
      const glow = r * (2.6 + 0.4 * Math.sin(t * 3 + x * 0.05));
      if (ctx.createRadialGradient) {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, glow);
        grad.addColorStop(0, 'rgba(255,211,77,0.85)');
        grad.addColorStop(1, 'rgba(255,211,77,0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(x, y, glow, 0, Math.PI * 2); ctx.fill();
      }
      dot(ctx, x, y, r, GOLD, '#ffffff', 2.6);
      dot(ctx, x, y, r * 0.42, '#fff8e0', 'rgba(0,0,0,0)', 0);
    } else {
      dot(ctx, x, y, r * 0.92, '#5b6670', '#ffffff', 2.4);
      dot(ctx, x, y, r * 0.4, '#c7ced4', 'rgba(0,0,0,0)', 0);
      if (l.guarded) dot(ctx, x + r * 0.95, y - r * 0.95, r * 0.42, '#e05252', '#fff', 1.6);
    }
  }
}
function drawTargetRing(ctx, p, state, r) {
  const target = state && state.target;
  if (!target) return;
  const x = p.px(target.x), y = p.py(target.y);
  const pulse = 1 + 0.22 * Math.sin(timeSec(state) * 4.5);
  ctx.save();
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(4.5, r * 0.62);
  ctx.beginPath(); ctx.arc(x, y, r * 2.15 * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(3, r * 0.42);
  ctx.beginPath(); ctx.arc(x, y, r * 2.15 * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
function drawPiers(ctx, p, size) {
  for (const pier of PIERS || []) {
    const x = p.px(pier.x), y = p.py(pier.y);
    dot(ctx, x, y, size * 0.8, '#1d6fb8', '#ffffff', 2.4);
    label(ctx, '⚓', x, y + size * 0.05, size, 'center', '#fff');
  }
}
function triangle(ctx, x, y, size, angle, fill) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, size * 1.12, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
  ctx.translate(x, y); ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.82, size * 0.7);
  ctx.lineTo(-size * 0.4, 0);
  ctx.lineTo(-size * 0.82, -size * 0.7);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.fill(); ctx.stroke();
  ctx.restore();
}
function drawBellsKites(ctx, p, size) {
  for (const b of TIDE_BELLS || []) {
    const x = p.px(b.x), y = p.py(b.y);
    dot(ctx, x, y, size * 0.82, '#0e5a6e', '#7fd4c9', 2.2);
    label(ctx, '🔔', x, y + size * 0.06, size * 1.05, 'center', '#fff');
  }
  for (const l of KITE_LAUNCHES || []) {
    const x = p.px(l.x), y = p.py(l.y);
    dot(ctx, x, y, size * 0.82, '#7a2440', '#ff9ec4', 2.2);
    label(ctx, '🪁', x, y + size * 0.06, size * 1.05, 'center', '#fff');
  }
}
function drawBoat(ctx, p, state, size) {
  const boat = state && state.boat;
  if (boat) triangle(ctx, p.px(boat.x), p.py(boat.y), size, boat.angle ?? boat.dir ?? 0, '#12a594');
}
function drawPlayer(ctx, p, state, size) {
  const pl = state && state.player;
  if (!pl) return;
  const x = p.px(pl.x), y = p.py(pl.y);
  triangle(ctx, x, y, size, pl.angle ?? pl.dir ?? -Math.PI / 2, '#ffffff');
  dot(ctx, x, y, size * 0.3, '#e05252', '#fff', 1.6);
}
function drawFrameNorth(ctx, p, big) {
  ctx.save();
  ctx.strokeStyle = 'rgba(16,24,32,0.96)'; ctx.lineWidth = big ? 6 : 3.5;
  ctx.strokeRect(2, 2, p.cw - 4, p.ch - 4);
  ctx.strokeStyle = 'rgba(255,211,77,0.9)'; ctx.lineWidth = 1.6;
  const inset = big ? 7 : 5;
  ctx.strokeRect(inset, inset, p.cw - inset * 2, p.ch - inset * 2);
  ctx.restore();
  const nx = p.cw - (big ? 34 : 17), ny = big ? 38 : 18, s = big ? 15 : 9;
  dot(ctx, nx, ny + 4, s + (big ? 12 : 7), 'rgba(12,20,26,0.72)', 'rgba(255,211,77,0.8)', 1.4);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(nx, ny - s); ctx.lineTo(nx + s * 0.58, ny + s * 0.72);
  ctx.lineTo(nx, ny + s * 0.3); ctx.lineTo(nx - s * 0.58, ny + s * 0.72);
  ctx.closePath();
  ctx.fillStyle = GOLD; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
  ctx.fill(); ctx.stroke();
  ctx.restore();
  label(ctx, 'N', nx, ny + s + (big ? 12 : 8), big ? 16 : 11);
}

// ---------- public maps ----------
export function drawMinimap(ctx, state) {
  if (!ctx || !ctx.canvas) return;
  const p = projector(ctx, 4);
  const u = Math.max(4, Math.min(p.cw, p.ch) / 30);
  drawTerrain(ctx, p, state, 84);
  drawDistricts(ctx, p, 0.14);
  drawPaths(ctx, p, Math.max(1.8, u * 0.5));
  drawRoute(ctx, p, state, clamp(u / 7, 0.45, 0.8));
  drawPiers(ctx, p, u * 1.25);
  drawBellsKites(ctx, p, u * 1.15);
  drawLanterns(ctx, p, state, u * 0.85);
  drawBoat(ctx, p, state, u * 1.15);
  drawTargetRing(ctx, p, state, u * 0.95);
  drawPlayer(ctx, p, state, u * 1.4);
  drawFrameNorth(ctx, p, false);
}
const KIND_ICON = { lighthouse: '✦', 'market-arch': '∩', 'big-banyan': '♣', pier: '⚓',
  windmill: '✳', shrine: '✿', watchtower: '♜', 'fish-drying-racks': '≋', well: '◎',
  house: '⌂', home: '⌂', shop: '⚖', market: '⚖', tree: '♣', rock: '▲', bridge: '═', tower: '♜' };
function drawLandmarkIcons(ctx, p, r) {
  for (const lm of LANDMARKS || []) {
    const x = p.px(lm.x), y = p.py(lm.y);
    dot(ctx, x, y, r, 'rgba(16,26,34,0.88)', '#ffffff', 2);
    label(ctx, KIND_ICON[lm.kind] || '◆', x, y + 0.5, r * 1.25, 'center', GOLD);
  }
}
function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,18,25,0.86)';
  ctx.strokeStyle = 'rgba(255,211,77,0.75)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
  ctx.restore();
}
const LEGEND_ROWS = [['●', GOLD, 'Lantern lit'], ['●', '#9aa3ab', 'Lantern dark'],
  ['🔔', '#7fd4c9', 'Tide bell (B)'], ['🪁', '#ff9ec4', 'Kite launch (G)'],
  ['⚓', '#7db8e8', 'Pier'], ['▲', '#ffffff', 'You'], ['▶', '#2dd4bf', 'Boat'],
  ['━', AMBER, 'Route']];
function legendBox(p) {
  const w = 168, h = LEGEND_ROWS.length * 26 + 18;
  return { x: 16, y: p.ch - h - 16, w, h };
}
function drawLegend(ctx, p) {
  const b = legendBox(p);
  panel(ctx, b.x, b.y, b.w, b.h);
  LEGEND_ROWS.forEach((row, i) => {
    const ry = b.y + 22 + i * 26;
    label(ctx, row[0], b.x + 26, ry, 17, 'center', row[1]);
    label(ctx, row[2], b.x + 48, ry, 14.5, 'left', '#fff', false);
  });
}
function tideBox(p) {
  const w = 46, h = clamp(p.ch * 0.4, 120, 250);
  return { x: p.cw - w - 16, y: p.ch - h - 58, w, h };
}
function drawTideGauge(ctx, p, state) {
  const tide = tide01(state), b = tideBox(p);
  panel(ctx, b.x, b.y - 30, b.w, b.h + 74);
  const gx = b.x + 13, gw = 20, gy = b.y, gh = b.h;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(gx, gy, gw, gh, 9); ctx.fill();
  const fillH = (gh - 6) * tide;
  ctx.fillStyle = tide > 0.75 ? '#e05252' : '#35a9cf';
  ctx.beginPath();
  ctx.roundRect(gx + 3, gy + gh - 3 - fillH, gw - 6, Math.max(0, fillH), 6);
  ctx.fill(); ctx.restore();
  label(ctx, 'Tide', b.x + b.w / 2, b.y - 15, 13.5);
  label(ctx, `${Math.round(tide * 100)}%`, b.x + b.w / 2, b.y + b.h + 20, 15,
    'center', tide > 0.75 ? '#ff9a9a' : '#fff');
}
export function drawFullMap(ctx, state) {
  if (!ctx || !ctx.canvas) return;
  const p = projector(ctx, 8);
  const u = clamp(Math.min(p.cw, p.ch) / 58, 7, 15);
  const titleSize = clamp(p.cw / 40, 16, 24); // compact: never swallows top labels
  const task = (state && state.task) || (state && state.target && state.target.name
    ? `Tuju: ${state.target.name}` : 'Nyalakan semua pelita pesisir');
  // Reserve title / legend / tide / north so no label can collide with them.
  ctx.save(); ctx.font = font(titleSize, true);
  const titleW = Math.min(p.cw - 320, ctx.measureText('Tide Coast').width + 40);
  ctx.restore();
  const titleBox = { x: (p.cw - titleW) / 2, y: 10, w: titleW, h: titleSize + 38 };
  const reserved = [titleBox, legendBox(p),
    { x: tideBox(p).x - 4, y: tideBox(p).y - 34, w: tideBox(p).w + 8, h: tideBox(p).h + 82 },
    { x: p.cw - 72, y: 8, w: 64, h: 84 }];

  drawTerrain(ctx, p, state, 170);
  drawDistricts(ctx, p, 0.22);
  drawPaths(ctx, p, clamp(u * 0.42, 3, 5.5));
  drawRoute(ctx, p, state, clamp(u / 9, 0.8, 1.5));
  drawLandmarkIcons(ctx, p, u * 0.95);
  drawPiers(ctx, p, u * 1.35);
  drawBellsKites(ctx, p, u * 1.25);
  drawLanterns(ctx, p, state, u * 0.82);
  drawBoat(ctx, p, state, u * 1.3);
  drawTargetRing(ctx, p, state, u);
  drawPlayer(ctx, p, state, u * 1.55);

  // Labels by priority: districts > landmarks > piers > lanterns.
  const place = makeLabeler(ctx, reserved);
  drawDistrictLabels(place, p, clamp(p.cw / 52, 14, 20));
  const lmSize = clamp(p.cw / 70, 11.5, 15);
  for (const lm of LANDMARKS || []) {
    if (lm.name) place(lm.name, p.px(lm.x), p.py(lm.y), lmSize, '#ffffff',
      { dists: [u * 2.1, u * 3.1, u * 4.2], dirs: AROUND });
  }
  for (const pier of PIERS || []) {
    if (pier.name && !(LANDMARKS || []).some((lm) => lm.name === pier.name)) {
      place(pier.name, p.px(pier.x), p.py(pier.y), lmSize, '#cfe8ff',
        { bold: false, dists: [u * 2.3, u * 3.4, u * 4.6], dirs: AROUND });
    }
  }
  for (const l of LANTERNS || []) {
    if (l.name) place(l.name, p.px(l.x), p.py(l.y), clamp(p.cw / 76, 11, 14), '#ffe9a8',
      { bold: false, dists: [u * 2, u * 3, u * 4.2, u * 5.4], dirs: AROUND });
  }

  panel(ctx, titleBox.x, titleBox.y, titleBox.w, titleBox.h);
  label(ctx, 'Tide Coast', p.cw / 2, titleBox.y + titleSize * 0.72, titleSize, 'center', GOLD);
  label(ctx, task, p.cw / 2, titleBox.y + titleSize + 22, clamp(p.cw / 64, 12, 16), 'center', '#fff', false);
  drawLegend(ctx, p);
  drawTideGauge(ctx, p, state);
  drawFrameNorth(ctx, p, true);
}

// ---------- HUD ----------
export function updateHud(state) {
  if (typeof document === 'undefined' || !state) return;
  const set = (id, text) => {
    const el = document.getElementById(id);
    if (el && el.textContent !== text) el.textContent = text;
  };
  set('hud-task', state.task || (state.target && state.target.name
    ? `Tuju: ${state.target.name}` : 'Jelajahi pesisir, nyalakan pelita'));
  const tide = tide01(state);
  const rising = state.tideRising === true || state.rising === true
    || (typeof state.tideDir === 'number' && state.tideDir > 0);
  let tideText = `🌊 Pasang ${Math.round(tide * 100)}%`;
  if (rising && tide > 0.6) tideText += ' — ⚠ air naik, cari tempat tinggi!';
  else if (rising) tideText += ' — air sedang naik';
  else if (tide > 0.85) tideText += ' — ⚠ pasang tinggi!';
  set('hud-tide', tideText);
  const lit = litSet(state).size, total = (LANTERNS || []).length;
  const icons = total > 0 && total <= 14
    ? ' ' + '●'.repeat(Math.min(lit, total)) + '○'.repeat(Math.max(0, total - lit)) : '';
  set('hud-lanterns', `🏮 Pelita ${lit}/${total}${icons}`);
  set('hud-hint', state.hint || '');
}
