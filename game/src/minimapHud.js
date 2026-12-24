// Pelita Pasang — minimap, full-map overlay, route ribbon, HUD text.
// Original module; defensive about optional fields so maps never crash play.
import { WORLD, DISTRICTS, LANDMARKS, LANTERNS, PIERS, PATHS, groundAt } from './worldMap.js';

const TERRAIN = { water: '#1d5f7a', sand: '#e3c98f', grass: '#5d9c59', wood: '#9a6b43', stone: '#8d9299', mud: '#6e5a44' };
const GOLD = '#ffd34d';
const INK = 'rgba(12,18,24,0.92)';

// ---------- small helpers ----------
function litSet(state) {
  const v = state && state.lanternsLit;
  return v instanceof Set ? v : new Set(Array.isArray(v) ? v : []);
}
function timeSec(state) { // accept seconds or milliseconds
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
function projector(ctx, pad) { // fit world into canvas, keep aspect
  const cw = ctx.canvas.width, ch = ctx.canvas.height, b = bounds();
  const scale = Math.min((cw - pad * 2) / b.w, (ch - pad * 2) / b.h);
  const w = b.w * scale, h = b.h * scale;
  const left = (cw - w) / 2, top = (ch - h) / 2;
  return { cw, ch, b, scale, left, top, w, h,
    px: (x) => left + (x - b.minX) * scale, py: (y) => top + (y - b.minY) * scale };
}
function label(ctx, text, x, y, size, align = 'center', color = '#fff', bold = true) {
  if (!text) return;
  ctx.save();
  ctx.font = `${bold ? '700 ' : ''}${size}px system-ui, sans-serif`;
  const tw = ctx.measureText(text).width, m = 4;
  if (align === 'center') x = Math.max(tw / 2 + m, Math.min(ctx.canvas.width - tw / 2 - m, x));
  else if (align === 'left') x = Math.max(m, Math.min(ctx.canvas.width - tw - m, x));
  else x = Math.max(tw + m, Math.min(ctx.canvas.width - m, x));
  y = Math.max(size / 2 + m, Math.min(ctx.canvas.height - size / 2 - m, y));
  ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, size / 3.5);
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
  ctx.restore();
}
function dot(ctx, x, y, r, fill, ring = INK, ringW = 1.5) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill; ctx.fill();
  if (ringW > 0) { ctx.lineWidth = ringW; ctx.strokeStyle = ring; ctx.stroke(); }
  ctx.restore();
}

// ---------- map layers ----------
function drawTerrain(ctx, p, state, cols) {
  const rows = Math.max(8, Math.round(cols * p.h / p.w));
  const cw = p.w / cols, ch = p.h / rows, tide = tide01(state);
  ctx.save();
  ctx.fillStyle = TERRAIN.water; ctx.fillRect(0, 0, p.cw, p.ch);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const wx = p.b.minX + (i + 0.5) / cols * p.b.w;
    const wy = p.b.minY + (j + 0.5) / rows * p.b.h;
    let g = 'water';
    try { g = groundAt(wx, wy, tide) || 'water'; } catch (e) { /* keep water */ }
    ctx.fillStyle = TERRAIN[g] || TERRAIN.grass;
    ctx.fillRect(p.left + i * cw, p.top + j * ch, cw + 1, ch + 1);
  }
  ctx.restore();
}
function drawDistricts(ctx, p, labelSize, alpha) {
  ctx.save();
  for (const d of DISTRICTS || []) {
    const x = p.px(d.x), y = p.py(d.y);
    const w = (d.w || 0) * p.scale, h = (d.h || 0) * p.scale;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = typeof d.color === 'string' ? d.color : '#ffffff';
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = Math.min(1, alpha + 0.25);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.globalAlpha = 1;
    if (labelSize > 0 && w > labelSize * 3) {
      const anchor = { market: [0.5, 0.93], lighthouse: [0.6, 0.08] }[d.id] || [0.5, 0.09];
      label(ctx, String(d.name || '').toUpperCase(),
        x + w * anchor[0], y + h * anchor[1], labelSize, 'center',
        'rgba(255,255,255,0.58)');
    }
  }
  ctx.restore();
}
function drawPaths(ctx, p, width) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [lw, style] of [[width + 2.5, 'rgba(60,42,24,0.75)'], [width, '#f2e2b6']]) {
    ctx.lineWidth = lw; ctx.strokeStyle = style;
    for (const path of PATHS || []) {
      const pts = pathPoints(path);
      if (pts.length < 2) continue;
      ctx.beginPath(); ctx.moveTo(p.px(pts[0].x), p.py(pts[0].y));
      for (let i = 1; i < pts.length; i++) ctx.lineTo(p.px(pts[i].x), p.py(pts[i].y));
      ctx.stroke();
    }
  }
  ctx.restore();
}
function drawLanterns(ctx, p, state, r) {
  const lit = litSet(state), t = timeSec(state);
  for (const l of LANTERNS || []) {
    const x = p.px(l.x), y = p.py(l.y);
    if (lit.has(l.id)) {
      const glow = r * (2.1 + 0.35 * Math.sin(t * 3 + x * 0.05));
      const grad = ctx.createRadialGradient(x, y, 0, x, y, glow);
      grad.addColorStop(0, 'rgba(255,211,77,0.75)');
      grad.addColorStop(1, 'rgba(255,211,77,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(x, y, glow, 0, Math.PI * 2); ctx.fill();
      dot(ctx, x, y, r, GOLD);
      dot(ctx, x, y, r * 0.45, '#fff6d8', 'rgba(0,0,0,0)', 0);
    } else {
      dot(ctx, x, y, r * 0.85, '#9aa3ab');
      if (l.guarded) dot(ctx, x + r * 0.9, y - r * 0.9, r * 0.38, '#e05252');
    }
  }
}
function drawTargetRing(ctx, p, state, r) {
  const target = state && state.target;
  if (!target) return;
  const x = p.px(target.x), y = p.py(target.y);
  const pulse = 1 + 0.28 * Math.sin(timeSec(state) * 4.5);
  ctx.save();
  ctx.strokeStyle = GOLD; ctx.lineWidth = Math.max(2, r * 0.45);
  ctx.beginPath(); ctx.arc(x, y, r * 2.1 * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(x, y, r * 2.75 * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}
function drawPiers(ctx, p, size) {
  for (const pier of PIERS || []) {
    const x = p.px(pier.x), y = p.py(pier.y);
    dot(ctx, x, y, size * 0.72, '#2b6cb0');
    label(ctx, '⚓', x, y + size * 0.06, size, 'center', '#fff');
  }
}
function triangle(ctx, x, y, size, angle, fill) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.8, size * 0.66);
  ctx.lineTo(-size * 0.42, 0);
  ctx.lineTo(-size * 0.8, -size * 0.66);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
  ctx.fill(); ctx.stroke();
  ctx.restore();
}
function drawBoat(ctx, p, state, size) {
  const boat = state && state.boat;
  if (boat) triangle(ctx, p.px(boat.x), p.py(boat.y), size, boat.angle ?? boat.dir ?? 0, '#38b2ac');
}
function drawPlayer(ctx, p, state, size) {
  const pl = state && state.player;
  if (!pl) return;
  const x = p.px(pl.x), y = p.py(pl.y);
  triangle(ctx, x, y, size, pl.angle ?? pl.dir ?? -Math.PI / 2, '#ffffff');
  dot(ctx, x, y, size * 0.24, '#e05252', '#fff', 1.2);
}
function drawFrameNorth(ctx, p, big) {
  ctx.save();
  ctx.strokeStyle = 'rgba(20,28,36,0.95)'; ctx.lineWidth = big ? 5 : 3;
  ctx.strokeRect(1.5, 1.5, p.cw - 3, p.ch - 3);
  ctx.strokeStyle = 'rgba(255,211,77,0.85)'; ctx.lineWidth = 1.2;
  const inset = big ? 6 : 4.5;
  ctx.strokeRect(inset, inset, p.cw - inset * 2, p.ch - inset * 2);
  ctx.restore();
  const nx = p.cw - (big ? 30 : 15), ny = big ? 34 : 16, s = big ? 13 : 8;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(nx, ny - s); ctx.lineTo(nx + s * 0.55, ny + s * 0.7);
  ctx.lineTo(nx, ny + s * 0.3); ctx.lineTo(nx - s * 0.55, ny + s * 0.7);
  ctx.closePath();
  ctx.fillStyle = GOLD; ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
  ctx.fill(); ctx.stroke();
  ctx.restore();
  label(ctx, 'N', nx, ny + s + (big ? 11 : 8), big ? 15 : 10);
}

// ---------- route ----------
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
  if (entry.pi === exit.pi) { // walk along the shared path
    const verts = pathPoints(PATHS[entry.pi]);
    const step = entry.vi <= exit.vi ? 1 : -1;
    for (let i = entry.vi; ; i += step) {
      pts.push({ x: verts[i].x, y: verts[i].y });
      if (i === exit.vi) break;
    }
  } else { // greedy hop between vertices, always closing on the exit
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
function drawRoute(ctx, p, state) {
  if (!state || !state.player || !state.target) return;
  const pts = routeRibbonPoints(state.player, state.target);
  if (pts.length < 2) return;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(p.px(pts[0].x), p.py(pts[0].y));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(p.px(pts[i].x), p.py(pts[i].y));
  ctx.strokeStyle = 'rgba(255,211,77,0.35)'; ctx.lineWidth = 9; ctx.stroke();
  ctx.setLineDash([11, 8]); ctx.lineDashOffset = -timeSec(state) * 42;
  ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.restore();
}

// ---------- public maps ----------
export function drawMinimap(ctx, state) {
  if (!ctx || !ctx.canvas) return;
  const p = projector(ctx, 4);
  const u = Math.max(3, Math.min(p.cw, p.ch) / 34); // marker unit, thumbnail-readable
  drawTerrain(ctx, p, state, 46);
  drawDistricts(ctx, p, 0, 0.16); // minimap: tints + icons only, no text
  drawPaths(ctx, p, Math.max(1.4, u * 0.42));
  drawPiers(ctx, p, u * 1.15);
  drawLanterns(ctx, p, state, u * 0.72);
  drawBoat(ctx, p, state, u * 1.05);
  drawTargetRing(ctx, p, state, u * 0.85);
  drawPlayer(ctx, p, state, u * 1.25);
  drawFrameNorth(ctx, p, false);
}
const KIND_ICON = { lighthouse: '✦', house: '⌂', home: '⌂', shop: '⚖', market: '⚖',
  tree: '♣', forest: '♣', rock: '▲', shrine: '✿', well: '◎', bridge: '═',
  tower: '♜', cave: '◗', dock: '⚓', pier: '⚓' };
function drawLandmarks(ctx, p) {
  for (const lm of LANDMARKS || []) {
    const x = p.px(lm.x), y = p.py(lm.y);
    dot(ctx, x, y, 9, 'rgba(20,28,36,0.78)', 'rgba(255,255,255,0.8)', 1.2);
    label(ctx, KIND_ICON[lm.kind] || '◆', x, y + 0.5, 11, 'center', GOLD);
    const above = lm.id === 'lighthouse' || lm.id === 'mangrove-shrine';
    if (lm.name) label(ctx, lm.name, x, y + (above ? -16 : 17), 10.5, 'center', '#fff', false);
  }
}
function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(12,18,24,0.82)';
  ctx.strokeStyle = 'rgba(255,211,77,0.7)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.stroke();
  ctx.restore();
}
function drawLegend(ctx, p) {
  const rows = [['●', GOLD, 'Lantern lit'], ['●', '#9aa3ab', 'Lantern dark'],
    ['⚓', '#7db8e8', 'Pier'], ['▲', '#ffffff', 'You'], ['▶', '#38b2ac', 'Boat']];
  const w = 152, h = rows.length * 24 + 16, x = 14, y = p.ch - h - 14;
  panel(ctx, x, y, w, h);
  rows.forEach((row, i) => {
    const ry = y + 20 + i * 24;
    label(ctx, row[0], x + 22, ry, 16, 'center', row[1]);
    label(ctx, row[2], x + 42, ry, 13.5, 'left', '#fff', false);
  });
}
function drawTideGauge(ctx, p, state) {
  const tide = tide01(state);
  const w = 20, h = Math.min(240, p.ch * 0.42);
  const x = p.cw - w - 16, y = p.ch - h - 52;
  panel(ctx, x, y, w, h);
  const fillH = (h - 6) * tide;
  ctx.save();
  ctx.fillStyle = tide > 0.75 ? '#e05252' : '#3fa7c4';
  ctx.beginPath();
  ctx.roundRect(x + 3, y + h - 3 - fillH, w - 6, Math.max(0, fillH), 5);
  ctx.fill(); ctx.restore();
  label(ctx, 'Tide', x + w / 2, y - 14, 12);
  label(ctx, `${Math.round(tide * 100)}%`, x + w / 2, y + h + 16, 14,
    'center', tide > 0.75 ? '#ff9a9a' : '#fff');
}
export function drawFullMap(ctx, state) {
  if (!ctx || !ctx.canvas) return;
  const p = projector(ctx, 10);
  drawTerrain(ctx, p, state, 110);
  drawDistricts(ctx, p, Math.max(10, Math.min(11.5, p.cw / 76)), 0.2);
  drawPaths(ctx, p, 3.2);
  drawRoute(ctx, p, state);
  drawLandmarks(ctx, p);
  drawPiers(ctx, p, 13);
  for (const pier of PIERS || []) if (pier.name
      && !(LANDMARKS || []).some((lm) => lm.name === pier.name)) {
    const dx = pier.id === 'pier-village' ? 80 : 0;
    label(ctx, pier.name, p.px(pier.x) + dx, p.py(pier.y) - 17, 10.5, 'center', '#cfe8ff', false);
  }
  drawLanterns(ctx, p, state, 7);
  for (const l of LANTERNS || []) if (l.name) {
    label(ctx, l.name, p.px(l.x), p.py(l.y) + 15, 10, 'center', '#ffe9a8', false);
  }
  drawBoat(ctx, p, state, 12);
  drawTargetRing(ctx, p, state, 9);
  drawPlayer(ctx, p, state, 14);
  label(ctx, 'Pelita Pasang — Tide Coast', p.cw / 2, 30,
    Math.max(20, Math.min(34, p.cw / 26)), 'center', GOLD);
  const task = (state && state.task) || (state && state.target && state.target.name
    ? `Tuju: ${state.target.name}` : 'Nyalakan semua pelita pesisir');
  label(ctx, task, p.cw / 2, 30 + Math.max(24, Math.min(38, p.cw / 22)), 16, 'center', '#fff', false);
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
