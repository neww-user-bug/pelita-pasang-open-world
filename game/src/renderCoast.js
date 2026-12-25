// renderCoast.js — Pelita Pasang: Tide Lanterns
// The visual heart: a dusk coastal village drawn entirely with canvas shapes.
// Warm lantern gold against deep teal water and plum dusk — readable at
// thumbnail size, gentle up close. Everything is defensive: any missing
// state field simply defaults, and world data shapes are normalised so
// slightly different field names still render.
import { WORLD, DISTRICTS, LANDMARKS, LANTERNS, PIERS, PROPS, PATHS, groundAt } from './worldMap.js'; import { drawFishers } from './npcFishers.js';
// ---------- tiny helpers ----------
const TAU = Math.PI * 2; const clamp = (v, a, b) => (v < a ? a : v > b ? b : v); const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const arr = (v) => (Array.isArray(v) ? v : []); const kindOf = (o) => String((o && (o.kind || o.type || o.name)) || '').toLowerCase();
const px = (o) => num(o && (o.x !== undefined ? o.x : o.cx)); const py = (o) => num(o && (o.y !== undefined ? o.y : o.cy));
// Deterministic hash noise so speckles never flicker between frames.
function hash(x, y) { let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); } function groundKind(x, y, tide = 0) { try { const g = groundAt(x, y, tide);
if (typeof g === 'string') return g.toLowerCase(); if (g && typeof g === 'object') return String(g.type || g.kind || g.name || 'grass').toLowerCase();
if (typeof g === 'number') return ['water', 'sand', 'grass', 'wood', 'stone', 'mud'][g] || 'grass'; } catch (e) { /* fall through */ } return 'grass'; }
function label(ctx, text, x, y, size = 13, fill = '#fff3d6') { if (!text) return; ctx.font = `700 ${size}px system-ui, sans-serif`; ctx.textAlign = 'center';
ctx.textBaseline = 'middle'; ctx.lineWidth = Math.max(3, size / 3.5); ctx.strokeStyle = 'rgba(24,16,38,0.85)'; ctx.lineJoin = 'round'; ctx.strokeText(text, x, y);
ctx.fillStyle = fill; ctx.fillText(text, x, y); } function glow(ctx, x, y, r, inner = 'rgba(255,190,90,0.55)') { const g = ctx.createRadialGradient(x, y, 0, x, y, r);
g.addColorStop(0, inner); g.addColorStop(0.45, 'rgba(255,150,60,0.20)'); g.addColorStop(1, 'rgba(255,140,50,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
ctx.fill(); } function shadow(ctx, x, y, rx, ry = rx * 0.36, a = 0.30) { ctx.fillStyle = `rgba(18,12,34,${a})`; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
ctx.fill(); } function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
// Smooth value noise: organic meadows and sand drifts, never a checkerboard.
function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fbm(x, y) { return vnoise(x, y) * 0.62 + vnoise(x * 2.7 + 13.1, y * 2.7 + 7.3) * 0.38; }
// Warm pool of lantern light spilling across the ground at dusk.
function pool(ctx, x, y, rx, a = 0.34) { const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
g.addColorStop(0, `rgba(255,196,96,${a})`); g.addColorStop(0.55, `rgba(255,150,64,${a * 0.42})`);
g.addColorStop(1, 'rgba(255,140,50,0)'); ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.42);
ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill(); ctx.restore(); }
// Long dusk shadow raking away from the low sun, for depth on every prop.
function longShadow(ctx, x, y, rx, a = 0.26) { ctx.save(); ctx.translate(x + rx * 0.55, y + 3);
ctx.rotate(0.10); ctx.fillStyle = `rgba(22,14,44,${a})`; ctx.beginPath();
ctx.ellipse(0, 0, rx * 1.25, rx * 0.30, 0, 0, TAU); ctx.fill(); ctx.restore();
shadow(ctx, x, y, rx * 0.8, rx * 0.26, a * 0.8); }
// ---------- terrain ----------
const TILE = 40; function drawTile(ctx, kind, x, y, time, tide) { const n = hash(x / TILE, y / TILE); const cx = x + TILE / 2, cy = y + TILE / 2;
if (kind.includes('water') || kind.includes('sea') || kind.includes('deep')) { const deep = kind.includes('deep'); const grad = ctx.createLinearGradient(x, y, x, y + TILE);
grad.addColorStop(0, deep ? '#14506e' : '#1b7f8c'); grad.addColorStop(1, deep ? '#0e3d5c' : '#146b7d'); ctx.fillStyle = grad; ctx.fillRect(x, y, TILE + 1, TILE + 1);
// Sunset sheen drifting in broad organic bands across the swell.
const sheen = fbm(cx * 0.0035 + time * 0.014, cy * 0.009);
if (sheen > 0.58) { ctx.fillStyle = `rgba(255,166,88,${(sheen - 0.58) * 0.55})`;
ctx.beginPath(); ctx.ellipse(cx, cy, TILE * 0.85, TILE * 0.30, -0.12, 0, TAU); ctx.fill(); }
if (fbm(cx * 0.005 + 40, cy * 0.005) > 0.66) { ctx.fillStyle = 'rgba(8,44,72,0.20)';
ctx.beginPath(); ctx.ellipse(cx + 8, cy + 6, TILE * 0.8, TILE * 0.42, 0.2, 0, TAU); ctx.fill(); }
// Readable wave arcs, two-tone, drifting with the tide.
ctx.lineCap = 'round'; for (let i = 0; i < 3; i++) {
const wy = y + 8 + i * 13 + Math.sin(time * 1.6 + x * 0.05 + i * 2.1) * 2.5;
const wx = x + 3 + ((n * 17 + i * 11 + time * (6 + tide * 11)) % 17);
ctx.strokeStyle = 'rgba(16,74,96,0.45)'; ctx.lineWidth = 3.2; ctx.beginPath();
ctx.moveTo(wx, wy + 2.4); ctx.quadraticCurveTo(wx + 8, wy - 2.4, wx + 16, wy + 2.4); ctx.stroke();
ctx.strokeStyle = i === 1 ? 'rgba(255,214,150,0.55)' : 'rgba(196,244,238,0.52)'; ctx.lineWidth = 2.1;
ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 8, wy - 4.4, wx + 16, wy); ctx.stroke(); }
// Sparkle flecks where the low sun catches the chop.
ctx.fillStyle = 'rgba(255,232,180,0.75)'; for (let i = 0; i < 2; i++) {
const sx2 = x + hash(x + i * 7, y + i) * TILE, sy2 = y + hash(x, y + i * 9) * TILE;
if (Math.sin(time * 2.6 + sx2 * 0.3 + sy2) > 0.55) { ctx.beginPath();
ctx.ellipse(sx2, sy2, 3.4, 1.1, 0, 0, TAU); ctx.fill(); } }
// Foam where water kisses land.
const dirs = [[TILE, 0], [-TILE, 0], [0, TILE], [0, -TILE]]; for (const [dx, dy] of dirs) { const g = groundKind(cx + dx, cy + dy, tide);
if (!g.includes('water') && !g.includes('sea')) {
// Scalloped lace of foam breathing in and out along the shore edge.
const breathe = 0.5 + 0.5 * Math.sin(time * 2.0 + (x + y) * 0.045);
for (let sIdx = 0; sIdx < 4; sIdx++) { const t = (sIdx + 0.5) / 4;
const fx = dx !== 0 ? x + (dx > 0 ? TILE - 3 - breathe * 5 : 3 + breathe * 5) : x + t * TILE;
const fy = dy !== 0 ? y + (dy > 0 ? TILE - 3 - breathe * 5 : 3 + breathe * 5) : y + t * TILE;
const fr = 5.5 + hash(x + sIdx * 3 + dx, y + dy) * 4 + breathe * 2.4;
ctx.fillStyle = `rgba(255,252,240,${0.34 + breathe * 0.30})`; ctx.beginPath();
ctx.ellipse(fx, fy, dx !== 0 ? fr * 0.55 : fr, dy !== 0 ? fr * 0.55 : fr, 0, 0, TAU); ctx.fill();
ctx.fillStyle = 'rgba(255,255,250,0.85)'; ctx.beginPath();
ctx.arc(fx + (hash(fx, fy) - 0.5) * 7, fy + (hash(fy, fx) - 0.5) * 7, 1.7, 0, TAU); ctx.fill(); }
// Wet-sand sheen just inland of the foam line.
ctx.fillStyle = 'rgba(255,226,170,0.16)';
if (dx > 0) ctx.fillRect(x + TILE - 9, y, 9, TILE); if (dx < 0) ctx.fillRect(x, y, 9, TILE);
if (dy > 0) ctx.fillRect(x, y + TILE - 9, TILE, 9); if (dy < 0) ctx.fillRect(x, y, TILE, 9); } } return; }
if (kind.includes('sand') || kind.includes('beach')) {
const sn = fbm(cx * 0.006, cy * 0.006);
ctx.fillStyle = ['#e2b574', '#eac07f', '#f0cb92', '#f4d6a2'][Math.min(3, Math.floor(sn * 4.4))];
ctx.fillRect(x, y, TILE + 1, TILE + 1);
// Wind ripples + a soft drift spilling over the tile edge.
ctx.strokeStyle = 'rgba(196,146,82,0.42)'; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
for (let i = 0; i < 3; i++) { const ry = y + 9 + i * 12 + hash(x + i, y) * 5; ctx.beginPath();
ctx.moveTo(x + 3, ry); ctx.quadraticCurveTo(cx, ry - 3.4, x + TILE - 3, ry + 1); ctx.stroke(); }
ctx.fillStyle = 'rgba(250,226,176,0.35)'; ctx.beginPath();
ctx.ellipse(cx + (n - 0.5) * 22, cy + (hash(y, x) - 0.5) * 22, 21, 8, n * 1.2, 0, TAU); ctx.fill();
// Shells and pebbles glinting in the last light.
for (let i = 0; i < 3; i++) { const shx = x + 6 + hash(x + i * 5, y) * 28, shy = y + 6 + hash(x, y + i * 5) * 28;
ctx.fillStyle = i ? 'rgba(255,244,224,0.9)' : 'rgba(255,183,165,0.9)'; ctx.beginPath();
ctx.ellipse(shx, shy, 2.7, 1.9, hash(shx, shy) * 3, 0, TAU); ctx.fill(); } return; } if (kind.includes('wood') || kind.includes('plank') || kind.includes('deck') || kind.includes('pier')) {
ctx.fillStyle = n > 0.5 ? '#9a6a42' : '#8d5f39'; ctx.fillRect(x, y, TILE + 1, TILE + 1); ctx.strokeStyle = 'rgba(70,42,22,0.65)'; ctx.lineWidth = 2;
for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x, y + i * 10); ctx.lineTo(x + TILE, y + i * 10); ctx.stroke(); } ctx.fillStyle = 'rgba(60,36,18,0.8)';
ctx.beginPath(); ctx.arc(x + 6, y + 5, 1.8, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(x + TILE - 6, y + TILE - 5, 1.8, 0, TAU); ctx.fill(); return; }
if (kind.includes('stone') || kind.includes('market') || kind.includes('tile') || kind.includes('cobble')) {
// Hand-laid cobbles: jittered rounded stones, warm-lit tops, plum gaps.
ctx.fillStyle = '#5d5774'; ctx.fillRect(x, y, TILE + 1, TILE + 1);
const cob = ['#948fa9', '#857fa0', '#a29bb4', '#7d7698', '#9a8fa8'];
for (let r2 = 0; r2 < 3; r2++) for (let c2 = 0; c2 < 3; c2++) {
const jx = (hash(x + c2 * 3, y + r2) - 0.5) * 4, jy = (hash(x, y + r2 * 3 + c2) - 0.5) * 4;
const sx3 = x + 7 + c2 * 13.4 + jx, sy3 = y + 7 + r2 * 13.4 + jy;
ctx.fillStyle = cob[Math.floor(hash(sx3, sy3) * cob.length)]; ctx.beginPath();
ctx.ellipse(sx3, sy3, 6.6, 5.4, hash(sy3, sx3) * 0.9, 0, TAU); ctx.fill();
ctx.fillStyle = 'rgba(255,216,168,0.30)'; ctx.beginPath();
ctx.ellipse(sx3 - 1.6, sy3 - 2.2, 3.8, 2.1, -0.3, 0, TAU); ctx.fill(); }
if (n > 0.78) { ctx.fillStyle = 'rgba(255,190,110,0.13)'; ctx.beginPath();
ctx.ellipse(cx, cy, 24, 11, 0.2, 0, TAU); ctx.fill(); } return; } if (kind.includes('mud') || kind.includes('dirt') || kind.includes('path')) {
const mn = fbm(cx * 0.007 + 31, cy * 0.007);
ctx.fillStyle = ['#65452f', '#715035', '#7d5a40', '#86664a'][Math.min(3, Math.floor(mn * 4.4))];
ctx.fillRect(x, y, TILE + 1, TILE + 1);
ctx.fillStyle = 'rgba(70,96,52,0.35)'; ctx.beginPath();
ctx.ellipse(cx + (hash(y, x) - 0.5) * 24, cy + (n - 0.5) * 24, 17, 7, n * 2, 0, TAU); ctx.fill();
// Mirror puddle catching the plum sky, ringed with reeds.
const pudX = cx + (n - 0.5) * 15, pudY = cy + (hash(y, x) - 0.5) * 15;
const pg = ctx.createLinearGradient(pudX, pudY - 6, pudX, pudY + 6);
pg.addColorStop(0, 'rgba(150,130,190,0.55)'); pg.addColorStop(1, 'rgba(70,110,130,0.45)');
ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(pudX, pudY, 10.5, 4.6, 0.15, 0, TAU); ctx.fill();
ctx.strokeStyle = 'rgba(255,220,180,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath();
ctx.ellipse(pudX, pudY, 6 + Math.sin(time * 1.7 + x * 0.1) * 1.4, 2.6, 0.15, 0, TAU); ctx.stroke();
ctx.strokeStyle = 'rgba(64,116,66,0.8)'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
for (let i = 0; i < 3; i++) { const rx2 = x + 6 + hash(x + i * 4, y) * 28, ry2 = y + 30 + hash(x, y + i) * 7;
ctx.beginPath(); ctx.moveTo(rx2, ry2); ctx.quadraticCurveTo(rx2 + 2, ry2 - 7, rx2 + Math.sin(time * 1.5 + rx2 * 0.1) * 3, ry2 - 11); ctx.stroke(); }
return; }
// Grass: organic meadow — broad noise drifts of green, sunlit patches
// spilling over tile edges, wildflower drifts, two-tone swaying blades.
const gn = fbm(cx * 0.0042, cy * 0.0042);
ctx.fillStyle = ['#3c7d44', '#448a49', '#4e9a52', '#5aa653', '#6ab25a'][Math.min(4, Math.floor(gn * 5.6))];
ctx.fillRect(x, y, TILE + 1, TILE + 1);
const patch = fbm(cx * 0.009 + 57, cy * 0.009 + 23);
if (patch > 0.60) { ctx.fillStyle = `rgba(168,214,110,${(patch - 0.60) * 0.85})`; ctx.beginPath();
ctx.ellipse(cx + (n - 0.5) * 26, cy + (hash(y, x) - 0.5) * 26, 25, 12, n * 2.4, 0, TAU); ctx.fill(); }
if (patch < 0.36) { ctx.fillStyle = 'rgba(30,84,52,0.30)'; ctx.beginPath();
ctx.ellipse(cx + (hash(y, x) - 0.5) * 24, cy + (n - 0.5) * 24, 22, 11, n * 1.8, 0, TAU); ctx.fill(); }
// Wildflower drift where the meadow noise blooms.
const bloom = fbm(cx * 0.006 + 91, cy * 0.006 + 47);
if (bloom > 0.64) { const cols = ['#ff9ec4', '#ffd23e', '#fff3f8', '#c39bff'];
for (let i = 0; i < 5; i++) { const fx2 = x + 5 + hash(x + i * 6, y + i) * 30, fy2 = y + 5 + hash(x + i, y + i * 6) * 30;
ctx.fillStyle = cols[Math.floor(hash(fx2, fy2) * 4)]; ctx.beginPath(); ctx.arc(fx2, fy2, 2.1, 0, TAU); ctx.fill();
ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(fx2, fy2, 0.85, 0, TAU); ctx.fill(); } }
ctx.lineCap = 'round'; for (let i = 0; i < 5; i++) {
const bx = x + 5 + hash(x + i * 3, y + i) * 30; const by = y + 9 + hash(x + i, y + i * 5) * 26;
const sway = Math.sin(time * 1.8 + bx * 0.1 + i) * 1.7;
ctx.strokeStyle = i % 2 ? 'rgba(28,88,40,0.55)' : 'rgba(140,210,110,0.55)'; ctx.lineWidth = 1.6;
ctx.beginPath(); ctx.moveTo(bx, by);
ctx.quadraticCurveTo(bx + sway, by - 5, bx + sway * 1.6, by - 8.5); ctx.stroke(); } } function drawTerrain(ctx, cam, time, tide) {
const x0 = Math.floor(cam.x / TILE) * TILE, y0 = Math.floor(cam.y / TILE) * TILE; for (let y = y0; y < cam.y + cam.h + TILE; y += TILE) {
for (let x = x0; x < cam.x + cam.w + TILE; x += TILE) { drawTile(ctx, groundKind(x + TILE / 2, y + TILE / 2, tide), x, y, time, tide); } }
// Broad dusk light/shade drifts so no corner of the view sits flat.
const cell = 290; const gx0 = Math.floor(cam.x / cell) * cell, gy0 = Math.floor(cam.y / cell) * cell;
for (let gy = gy0; gy < cam.y + cam.h + cell; gy += cell) for (let gx = gx0; gx < cam.x + cam.w + cell; gx += cell) {
const h1 = hash(gx / cell, gy / cell), h2 = hash(gy / cell + 9, gx / cell);
const px2 = gx + h1 * cell, py2 = gy + h2 * cell; const gk = groundKind(px2, py2, tide);
if (gk.includes('water') || gk.includes('sea')) {
// Golden sun-path glittering on the sea.
ctx.fillStyle = `rgba(255,170,92,${0.05 + h1 * 0.07})`; ctx.beginPath();
ctx.ellipse(px2, py2, 150, 26, -0.08, 0, TAU); ctx.fill();
} else if (h1 > 0.42) { ctx.fillStyle = `rgba(255,176,96,${0.04 + h2 * 0.06})`; ctx.beginPath();
ctx.ellipse(px2, py2, 165, 78, h1 * 2.2, 0, TAU); ctx.fill();
} else { ctx.fillStyle = 'rgba(44,34,92,0.07)'; ctx.beginPath();
ctx.ellipse(px2, py2, 150, 72, h2 * 2.2, 0, TAU); ctx.fill(); } }
// Dusk gradient washing the whole view.
const g = ctx.createLinearGradient(cam.x, cam.y, cam.x, cam.y + cam.h); g.addColorStop(0, 'rgba(70,40,110,0.20)'); g.addColorStop(0.55, 'rgba(255,140,80,0.07)');
g.addColorStop(1, 'rgba(30,20,70,0.16)'); ctx.fillStyle = g; ctx.fillRect(cam.x, cam.y, cam.w, cam.h); }
// ---------- paths & route ----------
function polylineOf(p) { if (Array.isArray(p)) return p; if (p && Array.isArray(p.points)) return p.points; if (p && Array.isArray(p.pts)) return p.pts; return []; }
function strokePath(ctx, pts, width, style, dash) { if (pts.length < 2) return; ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(px(pts[0]), py(pts[0])); for (let i = 1; i < pts.length; i++) ctx.lineTo(px(pts[i]), py(pts[i])); ctx.stroke();
ctx.setLineDash([]); } function drawPaths(ctx, tide = 0, time = 0) { for (const p of arr(PATHS)) { const pts = polylineOf(p); if (pts.length < 2) continue;
strokePath(ctx, pts, 34, 'rgba(150,105,62,0.55)'); strokePath(ctx, pts, 27, '#dcb87e'); strokePath(ctx, pts, 19, '#e8cb96');
// Flooded stretches: where the tide covers the lane, paint water + foam
// over the dirt so a drowned road reads as drowned, not as a causeway.
if (tide > 0.45) { ctx.lineCap = 'round'; for (let i = 0; i < pts.length - 1; i++) { const ax = px(pts[i]), ay = py(pts[i]), bx = px(pts[i + 1]), by = py(pts[i + 1]); const len = Math.hypot(bx - ax, by - ay) || 1; const steps = Math.ceil(len / 16); for (let k = 0; k < steps; k++) { const u0 = k / steps, u1 = (k + 1) / steps, mx = ax + (bx - ax) * (u0 + u1) / 2, my = ay + (by - ay) * (u0 + u1) / 2; let g = ''; try { g = groundAt(mx, my, tide); } catch (e) { g = ''; } if (g !== 'water') continue; ctx.strokeStyle = 'rgba(20,105,140,0.92)'; ctx.lineWidth = 35; ctx.beginPath(); ctx.moveTo(ax + (bx - ax) * u0, ay + (by - ay) * u0); ctx.lineTo(ax + (bx - ax) * u1, ay + (by - ay) * u1); ctx.stroke(); ctx.strokeStyle = `rgba(220,248,242,${0.35 + 0.25 * Math.sin(time * 2.4 + mx * 0.05)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ax + (bx - ax) * u0, ay + (by - ay) * u0 - 9); ctx.lineTo(ax + (bx - ax) * u1, ay + (by - ay) * u1 - 9); ctx.stroke(); } } }
// Edge stones dotted along both sides.
ctx.fillStyle = '#9b8f83'; for (let i = 0; i < pts.length - 1; i++) { const ax = px(pts[i]), ay = py(pts[i]), bx = px(pts[i + 1]), by = py(pts[i + 1]);
const len = Math.hypot(bx - ax, by - ay) || 1; const nx = -(by - ay) / len, ny = (bx - ax) / len; for (let d = 14; d < len; d += 34) { for (const s of [-1, 1]) {
const sx = ax + (bx - ax) * (d / len) + nx * 16 * s; const sy = ay + (by - ay) * (d / len) + ny * 16 * s; ctx.beginPath(); ctx.arc(sx, sy, 3 + hash(sx, sy) * 2, 0, TAU);
ctx.fill(); } } } } } function drawRoute(ctx, pts, time) { if (!pts || pts.length < 2) return; strokePath(ctx, pts, 22, 'rgba(255,180,60,0.34)'); ctx.save();
ctx.shadowColor = 'rgba(255,190,70,0.9)'; ctx.shadowBlur = 13; strokePath(ctx, pts, 7.5, '#ffe27a', [16, 10]); ctx.restore();
// Arrow chevrons marching toward the goal.
ctx.strokeStyle = '#fff6cf'; ctx.lineWidth = 4.8; ctx.lineCap = 'round'; for (let i = 0; i < pts.length - 1; i++) {
const ax = px(pts[i]), ay = py(pts[i]), bx = px(pts[i + 1]), by = py(pts[i + 1]); const len = Math.hypot(bx - ax, by - ay) || 1;
const ux = (bx - ax) / len, uy = (by - ay) / len; const start = 26 + ((time * 55) % 46); for (let d = start; d < len - 8; d += 46) {
const cxp = ax + ux * d, cyp = ay + uy * d; ctx.beginPath(); ctx.moveTo(cxp - ux * 10 - uy * 8.5, cyp - uy * 10 + ux * 8.5); ctx.lineTo(cxp + ux * 7, cyp + uy * 7);
ctx.lineTo(cxp - ux * 10 + uy * 8.5, cyp - uy * 10 - ux * 8.5); ctx.stroke(); } } }
// ---------- props ----------
function drawProp(ctx, p, time) { const k = kindOf(p); const x = px(p), y = py(p); const s = num(p.s !== undefined ? p.s : p.scale, 1) || 1;
const v = num(p.variant, Math.floor(hash(x, y) * 4)); ctx.save(); ctx.translate(x, y); ctx.scale(s, s); if (k.includes('palm') || k.includes('coconut')) {
longShadow(ctx, 4, 3, 24, 0.28); ctx.strokeStyle = '#8a5f3a'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(4, -26, 12, -46);
ctx.stroke(); ctx.strokeStyle = 'rgba(70,42,22,0.55)'; ctx.lineWidth = 2.2;
for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(i * 2.6 - 3, -i * 10);
ctx.quadraticCurveTo(i * 2.6 + 1, -i * 10 - 2, i * 2.6 + 4, -i * 10 - 1); ctx.stroke(); }
// Two-tone fronds: deep green under, sunlit tips over, feathered barbs.
for (const pass of [0, 1]) { ctx.strokeStyle = pass ? '#46b364' : '#256e3e';
ctx.lineWidth = pass ? 3.2 : 5; for (let i = 0; i < 8; i++) {
const a = -Math.PI * 0.98 + i * (Math.PI * 0.98 / 7) + Math.sin(time * 1.3 + x + i) * 0.035;
const ex = 12 + Math.cos(a) * (36 - pass * 5), ey = -46 + Math.sin(a) * 23 + 10 - pass * 3;
ctx.beginPath(); ctx.moveTo(12, -46);
ctx.quadraticCurveTo(12 + Math.cos(a) * 21, -46 + Math.sin(a) * 16 - 8, ex, ey); ctx.stroke();
if (pass) { ctx.lineWidth = 1.5; for (let bIdx = 1; bIdx < 4; bIdx++) { const t = bIdx / 4;
const bx3 = 12 + (ex - 12) * t, by3 = -46 + (ey + 46) * t - Math.sin(t * Math.PI) * 5;
ctx.beginPath(); ctx.moveTo(bx3, by3); ctx.lineTo(bx3 + Math.cos(a + 0.85) * 7, by3 + Math.sin(a + 0.85) * 7 + 3);
ctx.stroke(); } ctx.lineWidth = 3.2; } } }
// Golden date clusters under the crown.
ctx.fillStyle = '#e8a83e'; for (let i = 0; i < 6; i++) { ctx.beginPath();
ctx.arc(6 + (i % 3) * 5, -38 + Math.floor(i / 3) * 5, 2.4, 0, TAU); ctx.fill(); } ctx.fillStyle = '#6d4a26';
ctx.beginPath(); ctx.arc(8, -42, 4.4, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(16, -41, 4, 0, TAU); ctx.fill();
} else if (k.includes('house') || k.includes('hut') || k.includes('stilt') || k.includes('home')) {
// Every house its own: seeded width, wall tint, roof colour and shape,
// chimney smoke, laundry, pots — no two alike in the screenshot.
const sd = hash(x * 0.37 + 3, y * 0.91 + 7), sd2 = hash(x * 0.83, y * 0.29 + 11);
const hw = 68 + sd * 34, hh = 34 + sd2 * 12, roofH = 30 + hash(y, x) * 16;
const wallCols = ['#c98d5a', '#d9a86c', '#b87a52', '#e0b57e', '#c2845e', '#a8b8a0', '#d8c8a8'];
const roofCols = ['#a34a3c', '#2a7f7a', '#7a4a72', '#c26a34', '#54648c', '#8f4a3a', '#b05540', '#3f6b5a'];
const roofCol = roofCols[Math.floor(sd * roofCols.length) % roofCols.length];
pool(ctx, 4, 10, hw * 0.95, 0.30); longShadow(ctx, 0, 8, hw * 0.62, 0.30);
ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 5; ctx.lineCap = 'round';
for (const f of [-0.42, -0.15, 0.15, 0.42]) { ctx.beginPath();
ctx.moveTo(hw * f, 10); ctx.lineTo(hw * f * 0.94, -16); ctx.stroke(); }
ctx.strokeStyle = 'rgba(90,55,30,0.65)'; ctx.lineWidth = 3; ctx.beginPath();
ctx.moveTo(-hw * 0.44, -2); ctx.lineTo(hw * 0.44, -10); ctx.moveTo(-hw * 0.44, -10);
ctx.lineTo(hw * 0.44, -2); ctx.stroke();
// Walls with a shaded side face for depth.
ctx.fillStyle = wallCols[Math.floor(sd2 * wallCols.length) % wallCols.length];
rr(ctx, -hw / 2, -14 - hh, hw, hh, 3); ctx.fill();
ctx.fillStyle = 'rgba(70,40,60,0.22)'; rr(ctx, hw / 2 - hw * 0.24, -14 - hh, hw * 0.24, hh, 3); ctx.fill();
ctx.strokeStyle = 'rgba(90,55,30,0.45)'; ctx.lineWidth = 2;
for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-hw / 2, -14 - hh + i * hh / 4);
ctx.lineTo(hw / 2, -14 - hh + i * hh / 4); ctx.stroke(); }
// Porch deck + steps.
ctx.fillStyle = '#8a5f3a'; rr(ctx, -hw / 2 - 4, -16, hw + 8, 6, 2); ctx.fill();
ctx.fillStyle = '#75502f'; rr(ctx, -11, -10, 22, 4, 1.5); ctx.fill(); rr(ctx, -8, -6, 16, 4, 1.5); ctx.fill();
// Roof: three silhouettes — steep gable, swooping thatch, hipped cap.
const ry = -12 - hh, style = Math.floor(sd * 3) % 3;
ctx.fillStyle = roofCol; ctx.beginPath();
if (style === 0) { ctx.moveTo(-hw / 2 - 11, ry); ctx.lineTo(0, ry - roofH - 8);
ctx.lineTo(hw / 2 + 11, ry); ctx.quadraticCurveTo(0, ry + 9, -hw / 2 - 11, ry); }
else if (style === 1) { ctx.moveTo(-hw / 2 - 13, ry + 3);
ctx.quadraticCurveTo(-hw * 0.28, ry - roofH, 0, ry - roofH - 4);
ctx.quadraticCurveTo(hw * 0.28, ry - roofH, hw / 2 + 13, ry + 3);
ctx.quadraticCurveTo(0, ry + 12, -hw / 2 - 13, ry + 3); }
else { ctx.moveTo(-hw / 2 - 10, ry); ctx.lineTo(-hw * 0.22, ry - roofH);
ctx.lineTo(hw * 0.22, ry - roofH); ctx.lineTo(hw / 2 + 10, ry);
ctx.quadraticCurveTo(0, ry + 8, -hw / 2 - 10, ry); }
ctx.closePath(); ctx.fill();
ctx.fillStyle = 'rgba(255,190,120,0.28)'; ctx.beginPath();
ctx.moveTo(-hw / 2 - 11, ry); ctx.lineTo(0, ry - roofH - 6); ctx.lineTo(2, ry - 4);
ctx.quadraticCurveTo(-hw * 0.3, ry + 2, -hw / 2 - 11, ry); ctx.closePath(); ctx.fill();
ctx.strokeStyle = 'rgba(40,22,34,0.40)'; ctx.lineWidth = 2.4;
for (const f of [0.38, 0.68]) { ctx.beginPath();
ctx.moveTo(-hw * 0.5 * (1 - f * 0.7), ry - roofH * f);
ctx.quadraticCurveTo(0, ry - roofH * f + 7, hw * 0.5 * (1 - f * 0.7), ry - roofH * f); ctx.stroke(); }
// Ridge finial + chimney with curling cooking smoke on some houses.
ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(0, ry - roofH - 7, 3.2, 0, TAU); ctx.fill();
if (sd2 > 0.45) { const chx = hw * (sd > 0.5 ? 0.30 : -0.30);
ctx.fillStyle = '#8b8fa3'; rr(ctx, chx - 5, ry - roofH - 8, 10, 18, 2); ctx.fill();
ctx.fillStyle = 'rgba(240,236,248,0.55)';
for (let i = 0; i < 3; i++) { const drift = (time * 0.16 + i / 3 + sd) % 1;
ctx.save(); ctx.globalAlpha = (1 - drift) * 0.6; ctx.beginPath();
ctx.arc(chx + drift * 17 + Math.sin(time * 1.6 + i * 2) * 3, ry - roofH - 14 - drift * 30,
3.4 + drift * 6.5, 0, TAU); ctx.fill(); ctx.restore(); } }
// Door (offset varies) + glowing windows with shutters and flower boxes.
const doorX = (sd - 0.5) * hw * 0.4;
ctx.fillStyle = '#5e3c22'; rr(ctx, doorX - 9, -14 - hh * 0.68, 18, hh * 0.68, 6); ctx.fill();
ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(doorX + 5.4, -14 - hh * 0.34, 1.9, 0, TAU); ctx.fill();
for (const f of [-0.33, 0.33]) { const wx = hw * f; if (Math.abs(wx - doorX) < 20) continue;
glow(ctx, wx, -14 - hh * 0.58, 19, 'rgba(255,200,110,0.52)'); ctx.fillStyle = '#ffd98a';
rr(ctx, wx - 7.5, -21 - hh * 0.58, 15, 15, 2); ctx.fill();
ctx.fillStyle = roofCol; rr(ctx, wx - 13.5, -21 - hh * 0.58, 5, 15, 1.6); ctx.fill();
rr(ctx, wx + 8.5, -21 - hh * 0.58, 5, 15, 1.6); ctx.fill();
ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 2; ctx.strokeRect(wx - 7.5, -21 - hh * 0.58, 15, 15);
ctx.beginPath(); ctx.moveTo(wx, -21 - hh * 0.58); ctx.lineTo(wx, -6 - hh * 0.58); ctx.stroke();
ctx.fillStyle = '#7c4a2a'; rr(ctx, wx - 9, -5 - hh * 0.58, 18, 4.4, 1.6); ctx.fill();
ctx.fillStyle = '#ff8fb0'; for (let i = 0; i < 3; i++) { ctx.beginPath();
ctx.arc(wx - 5.5 + i * 5.5, -6.4 - hh * 0.58, 2.3, 0, TAU); ctx.fill(); } }
// Laundry line or clay pots beside the porch, by seed.
if (sd > 0.55) { ctx.strokeStyle = 'rgba(240,235,220,0.8)'; ctx.lineWidth = 1.6;
ctx.beginPath(); ctx.moveTo(-hw / 2 - 2, ry + 14); ctx.quadraticCurveTo(-hw / 2 - 17, ry + 20, -hw / 2 - 30, ry + 12); ctx.stroke();
const cloth = ['#ff8a6e', '#ffd23e', '#7ec8c0']; for (let i = 0; i < 3; i++) {
ctx.fillStyle = cloth[i]; const lx2 = -hw / 2 - 8 - i * 8.4;
const flap = Math.sin(time * 2.6 + i * 1.8 + x) * 1.8;
ctx.beginPath(); ctx.moveTo(lx2, ry + 15 + i * 1.2); ctx.lineTo(lx2 + 6.4, ry + 15.6 + i);
ctx.lineTo(lx2 + 5.6 + flap, ry + 26 + i); ctx.lineTo(lx2 + flap * 0.5, ry + 25 + i);
ctx.closePath(); ctx.fill(); } }
else { for (let i = 0; i < 3; i++) { const potX = hw / 2 + 3 + i * 9;
ctx.fillStyle = ['#b0503c', '#c26a34', '#96503f'][i]; ctx.beginPath();
ctx.moveTo(potX - 4.4, -2); ctx.quadraticCurveTo(potX - 5.4, -11, potX - 3, -13);
ctx.lineTo(potX + 3, -13); ctx.quadraticCurveTo(potX + 5.4, -11, potX + 4.4, -2);
ctx.closePath(); ctx.fill(); ctx.fillStyle = '#3f9e58'; ctx.beginPath();
ctx.arc(potX, -15.5, 4.6, 0, TAU); ctx.fill(); } }
// Porch lantern by the door.
glow(ctx, doorX + 15, -14 - hh * 0.62, 15); ctx.fillStyle = '#ffca6a';
ctx.beginPath(); ctx.arc(doorX + 15, -14 - hh * 0.62, 3.8, 0, TAU); ctx.fill();
} else if (k.includes('stall') || k.includes('shop') || k.includes('stand')) { pool(ctx, 0, 8, 62, 0.34); longShadow(ctx, 0, 5, 42, 0.28); ctx.fillStyle = '#8a5f3a'; rr(ctx, -32, -26, 64, 28, 3); ctx.fill();
ctx.fillStyle = '#a9744a'; rr(ctx, -32, -26, 64, 7, 3); ctx.fill();
// Goods: bright fruit piles.
const fruits = ['#ff8a4c', '#ffd23e', '#7ec850', '#ff5a6e']; for (let i = 0; i < 4; i++) { ctx.fillStyle = fruits[(i + v) % 4]; for (let j = 0; j < 3; j++) { ctx.beginPath();
ctx.arc(-24 + i * 16 + (j % 2) * 5, -30 - Math.floor(j / 2) * 6, 4.6, 0, TAU); ctx.fill(); } } ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 4; for (const sx of [-34, 34]) {
ctx.beginPath(); ctx.moveTo(sx, 2); ctx.lineTo(sx, -52); ctx.stroke(); }
// Striped awning with scalloped edge.
const stripe = ['#e8546a', '#2aa8a0', '#f2a541', '#7a5fd0'][v % 4]; for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#fff3dc' : stripe; ctx.beginPath();
ctx.moveTo(-40 + i * 13.4, -52); ctx.lineTo(-40 + (i + 1) * 13.4, -52); ctx.lineTo(-36 + (i + 1) * 13.4, -66); ctx.lineTo(-36 + i * 13.4, -66); ctx.closePath(); ctx.fill();
ctx.beginPath(); ctx.arc(-40 + (i + 0.5) * 13.4, -52, 6.4, 0, Math.PI); ctx.fill(); } } else if (k.includes('crate') || k.includes('box')) { shadow(ctx, 0, 3, 17);
ctx.fillStyle = '#b0814f'; rr(ctx, -15, -28, 30, 30, 2); ctx.fill(); ctx.strokeStyle = '#7c5830'; ctx.lineWidth = 3; ctx.strokeRect(-15, -28, 30, 30); ctx.beginPath();
ctx.moveTo(-15, -28); ctx.lineTo(15, 2); ctx.moveTo(15, -28); ctx.lineTo(-15, 2); ctx.stroke(); } else if (k.includes('barrel')) { shadow(ctx, 0, 3, 15);
ctx.fillStyle = '#96683e'; ctx.beginPath(); ctx.moveTo(-12, 0); ctx.quadraticCurveTo(-16, -16, -11, -30); ctx.lineTo(11, -30); ctx.quadraticCurveTo(16, -16, 12, 0);
ctx.closePath(); ctx.fill(); ctx.fillStyle = '#b0814f'; ctx.beginPath(); ctx.ellipse(0, -30, 11, 3.6, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#4c4a55'; ctx.lineWidth = 3;
for (const by of [-8, -22]) { ctx.beginPath(); ctx.moveTo(-14, by); ctx.quadraticCurveTo(0, by + 3, 14, by); ctx.stroke(); }
} else if (k.includes('rock') || k.includes('stone') || k.includes('boulder')) { shadow(ctx, 0, 3, 20); ctx.fillStyle = '#8b8fa3'; ctx.beginPath();
ctx.moveTo(-20, 0); ctx.lineTo(-14, -16); ctx.lineTo(-2, -24); ctx.lineTo(12, -18); ctx.lineTo(20, -4); ctx.lineTo(16, 0); ctx.closePath(); ctx.fill();
ctx.fillStyle = '#a7abc0'; ctx.beginPath(); ctx.moveTo(-14, -16); ctx.lineTo(-2, -24); ctx.lineTo(6, -12); ctx.lineTo(-6, -8); ctx.closePath(); ctx.fill();
ctx.fillStyle = 'rgba(90,160,90,0.7)'; ctx.beginPath(); ctx.ellipse(-4, -21, 7, 3, -0.3, 0, TAU); ctx.fill(); } else if (k.includes('mangrove')) {
longShadow(ctx, 0, 5, 30, 0.24); ctx.strokeStyle = '#5e4230'; ctx.lineWidth = 4; ctx.lineCap = 'round'; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 11, 4);
ctx.quadraticCurveTo(i * 6, -14, i * 3, -30); ctx.stroke(); }
// Layered canopy: deep shade base, mid green, sunlit crown, warm rim.
const canopy = [[-20, -40, 18], [16, -44, 20], [0, -60, 22], [-5, -36, 16], [24, -34, 13], [-27, -30, 12]];
ctx.fillStyle = '#1f5c34'; for (const [lx, ly, r] of canopy) { ctx.beginPath(); ctx.arc(lx, ly + 4, r, 0, TAU); ctx.fill(); }
ctx.fillStyle = '#2e7d46'; for (const [lx, ly, r] of canopy) { ctx.beginPath(); ctx.arc(lx, ly, r * 0.94, 0, TAU); ctx.fill(); }
ctx.fillStyle = '#43a85c'; for (const [lx, ly, r] of [[-12, -54, 13], [13, -58, 12], [0, -70, 13]]) { ctx.beginPath(); ctx.arc(lx, ly, r, 0, TAU); ctx.fill(); }
ctx.fillStyle = 'rgba(255,190,110,0.38)'; for (const [lx, ly, r] of [[-18, -64, 8], [8, -76, 7]]) { ctx.beginPath(); ctx.arc(lx, ly, r, 0, TAU); ctx.fill(); }
// Fireflies drifting in the swamp shade.
ctx.fillStyle = 'rgba(255,240,160,0.9)'; for (let i = 0; i < 3; i++) {
const fx3 = Math.sin(time * 0.9 + x + i * 2.4) * 24, fy3 = -26 - i * 9 + Math.cos(time * 1.3 + i * 3) * 5;
if (Math.sin(time * 2.2 + i * 2.1 + x) > 0.1) { ctx.beginPath(); ctx.arc(fx3, fy3, 1.9, 0, TAU); ctx.fill(); } } } else if (k.includes('flower')) {
const cols = ['#ff7eb0', '#ffd23e', '#ff8a4c', '#c39bff', '#fff3f8', '#ff5a6e'];
shadow(ctx, 0, 2, 19, 6, 0.20); ctx.strokeStyle = '#2f7d3c'; ctx.lineWidth = 2.1;
for (let i = 0; i < 9; i++) { const fx = -17 + i * 4.4 + hash(x + i, y) * 4;
const fy = -7 - hash(x, y + i) * 13; const sway2 = Math.sin(time * 1.9 + x * 0.1 + i * 1.3) * 1.8;
ctx.beginPath(); ctx.moveTo(fx, 1); ctx.quadraticCurveTo(fx + sway2 * 0.5, fy * 0.55, fx + sway2, fy); ctx.stroke();
ctx.fillStyle = '#3f9e58'; ctx.beginPath(); ctx.ellipse(fx + 2.6, fy * 0.5, 3.4, 1.7, 0.6, 0, TAU); ctx.fill();
ctx.fillStyle = cols[(i + v) % cols.length];
for (let j = 0; j < 6; j++) { const a = j / 6 * TAU + i; ctx.beginPath();
ctx.ellipse(fx + sway2 + Math.cos(a) * 3.9, fy + Math.sin(a) * 3.9, 3.3, 2.5, a, 0, TAU); ctx.fill(); }
ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(fx + sway2, fy, 2.5, 0, TAU); ctx.fill(); }
} else if (k.includes('grass') || k.includes('bush') || k.includes('tuft')) { ctx.strokeStyle = '#2f8f4e'; ctx.lineWidth = 3; ctx.lineCap = 'round';
for (let i = 0; i < 7; i++) { const bx = -13 + i * 4.4; const sway = Math.sin(time * 1.7 + x * 0.1 + i) * 2; ctx.beginPath(); ctx.moveTo(bx, 0);
ctx.quadraticCurveTo(bx + sway, -10, bx + sway * 1.8 + (i - 3) * 1.6, -16 - hash(x + i, y) * 7); ctx.stroke(); } } else if (k.includes('fence')) { ctx.fillStyle = '#8a5f3a';
for (const fx of [-22, 0, 22]) { rr(ctx, fx - 3.4, -24, 6.8, 26, 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(fx - 3.4, -24); ctx.lineTo(fx, -30); ctx.lineTo(fx + 3.4, -24);
ctx.closePath(); ctx.fill(); } ctx.fillStyle = '#a9744a'; rr(ctx, -27, -19, 54, 5, 2); ctx.fill(); rr(ctx, -27, -9, 54, 5, 2); ctx.fill(); } else if (k.includes('lamp')) {
pool(ctx, 0, 4, 58, 0.36); longShadow(ctx, 0, 2, 12, 0.26); ctx.strokeStyle = '#3d3a4a'; ctx.lineWidth = 4.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -46); ctx.stroke();
glow(ctx, 0, -52, 42); ctx.fillStyle = '#ffd98a'; rr(ctx, -6, -60, 12, 15, 3); ctx.fill(); ctx.fillStyle = '#3d3a4a'; ctx.beginPath();
ctx.moveTo(-9, -60); ctx.lineTo(0, -68); ctx.lineTo(9, -60); ctx.closePath(); ctx.fill(); } else if (k.includes('boat') || k.includes('canoe')) {
// Moored boat bobbing at rest.
const bob = Math.sin(time * 1.4 + x * 0.05) * 2; ctx.translate(0, bob); shadow(ctx, 0, 8, 34, 9, 0.2); ctx.fillStyle = ['#c2543e', '#2a7f8c', '#d98a3e', '#5a6fc0'][v % 4];
ctx.beginPath(); ctx.moveTo(-36, -6); ctx.lineTo(36, -6); ctx.lineTo(26, 8); ctx.lineTo(-24, 8); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#8a5f3a';
rr(ctx, -38, -11, 76, 6, 3); ctx.fill(); ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, -40); ctx.stroke();
ctx.fillStyle = 'rgba(255,243,220,0.92)'; ctx.beginPath(); ctx.moveTo(2, -40); ctx.lineTo(2, -12); ctx.lineTo(24, -12); ctx.closePath(); ctx.fill();
} else if (k.includes('net') || k.includes('rack')) { ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 4; for (const sx of [-26, 26]) {
ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, -44); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(-28, -44); ctx.lineTo(28, -44); ctx.stroke();
ctx.strokeStyle = 'rgba(230,235,225,0.75)'; ctx.lineWidth = 1.3; for (let i = 0; i <= 6; i++) {
ctx.beginPath(); ctx.moveTo(-26 + i * 8.7, -44); ctx.lineTo(-26 + i * 8.7, -8); ctx.stroke(); } for (let i = 0; i <= 4; i++) {
ctx.beginPath(); ctx.moveTo(-26, -44 + i * 9); ctx.lineTo(26, -44 + i * 9); ctx.stroke(); } ctx.fillStyle = '#e8e2d2'; for (let i = 0; i <= 6; i++) {
ctx.beginPath(); ctx.arc(-26 + i * 8.7, -6, 2.6, 0, TAU); ctx.fill(); } } else {
// Fallback: a friendly leafy bush so unknown props still look alive.
shadow(ctx, 0, 3, 17); ctx.fillStyle = '#357a42'; for (const [lx, ly, r] of [[-11, -10, 12], [11, -10, 12], [0, -19, 14]]) {
ctx.beginPath(); ctx.arc(lx, ly, r, 0, TAU); ctx.fill(); } ctx.fillStyle = '#469a54'; ctx.beginPath(); ctx.arc(-4, -20, 9, 0, TAU); ctx.fill(); } ctx.restore(); }
// ---------- landmarks ----------
function drawLandmark(ctx, lm, time) { const k = kindOf(lm); const x = px(lm), y = py(lm); const name = lm && lm.name; ctx.save(); ctx.translate(x, y);
// Landmarks read first in a screenshot: scale the heroes up, pier stays true.
const LS = k.includes('lighthouse') ? 1.30 : k.includes('windmill') || k.includes('mill') ? 1.34
: k.includes('shrine') || k.includes('temple') ? 1.42
: k.includes('arch') || k.includes('gate') || k.includes('market') ? 1.30
: k.includes('banyan') ? 1.16 : k.includes('watch') || k.includes('tower') ? 1.18
: k.includes('pier') || k.includes('dock') ? 1 : 1.12;
ctx.scale(LS, LS); pool(ctx, 0, 8, 86, 0.20);
if (k.includes('lighthouse') || k.includes('light')) { shadow(ctx, 0, 6, 40, 12);
// Rotating beam first, behind the tower.
const a = time * 0.55; for (const s of [0, Math.PI]) { const ba = a + s; const grad = ctx.createLinearGradient(0, -150, Math.cos(ba) * 330, -150 + Math.sin(ba) * 330);
grad.addColorStop(0, 'rgba(255,232,165,0.62)'); grad.addColorStop(1, 'rgba(255,230,160,0)'); ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(0, -150);
ctx.lineTo(Math.cos(ba - 0.10) * 330, -150 + Math.sin(ba - 0.10) * 330); ctx.lineTo(Math.cos(ba + 0.10) * 330, -150 + Math.sin(ba + 0.10) * 330); ctx.closePath(); ctx.fill();
}
// Rocky plinth + keeper's cottage with its own lit window.
ctx.fillStyle = '#6d7288'; ctx.beginPath(); ctx.moveTo(-58, 8); ctx.lineTo(-40, -14);
ctx.lineTo(-16, -6); ctx.lineTo(14, -12); ctx.lineTo(42, -4); ctx.lineTo(60, 8);
ctx.closePath(); ctx.fill(); ctx.fillStyle = '#8b90a6'; ctx.beginPath();
ctx.moveTo(-40, -14); ctx.lineTo(-16, -6); ctx.lineTo(-24, 4); ctx.lineTo(-46, 4);
ctx.closePath(); ctx.fill(); ctx.fillStyle = '#e8dcc4'; rr(ctx, 34, -34, 44, 30, 3); ctx.fill();
ctx.fillStyle = '#a34a3c'; ctx.beginPath(); ctx.moveTo(29, -32); ctx.lineTo(56, -52);
ctx.lineTo(83, -32); ctx.quadraticCurveTo(56, -25, 29, -32); ctx.closePath(); ctx.fill();
glow(ctx, 56, -20, 17); ctx.fillStyle = '#ffd98a'; rr(ctx, 49, -27, 14, 14, 2); ctx.fill();
ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 2; ctx.strokeRect(49, -27, 14, 14);
// Striped tapered tower.
for (let i = 0; i < 5; i++) { const yb = -i * 27, yt = -(i + 1) * 27; const wb = 30 - i * 3.2, wt = 30 - (i + 1) * 3.2; ctx.fillStyle = i % 2 ? '#e8546a' : '#fff3dc';
ctx.beginPath(); ctx.moveTo(-wb, yb); ctx.lineTo(wb, yb); ctx.lineTo(wt, yt); ctx.lineTo(-wt, yt); ctx.closePath(); ctx.fill(); } ctx.fillStyle = '#5e3c22';
rr(ctx, -8, -26, 16, 26, 7); ctx.fill(); ctx.fillStyle = '#3d3a4a'; rr(ctx, -24, -146, 48, 10, 3); ctx.fill(); glow(ctx, 0, -156, 58, 'rgba(255,225,150,0.65)');
ctx.fillStyle = '#ffe9a8'; rr(ctx, -13, -168, 26, 22, 3); ctx.fill(); ctx.strokeStyle = '#3d3a4a'; ctx.lineWidth = 3; ctx.strokeRect(-13, -168, 26, 22);
ctx.fillStyle = '#c23b4e'; ctx.beginPath(); ctx.moveTo(-19, -168); ctx.lineTo(0, -190); ctx.lineTo(19, -168); ctx.closePath(); ctx.fill(); ctx.restore();
label(ctx, name, x, y - 206 * LS - 14, 16, '#ffe9a8'); return; } if (k.includes('arch') || k.includes('gate') || k.includes('market')) { shadow(ctx, 0, 5, 66, 12);
for (const sx of [-56, 56]) { ctx.fillStyle = '#8f8aa3'; rr(ctx, sx - 11, -92, 22, 94, 4); ctx.fill(); ctx.fillStyle = '#a7a2ba';
rr(ctx, sx - 14, -100, 28, 12, 3); ctx.fill(); glow(ctx, sx, -78, 24); ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(sx, -78, 5.4, 0, TAU); ctx.fill(); }
ctx.fillStyle = '#a34a3c'; ctx.beginPath(); ctx.moveTo(-78, -96); ctx.quadraticCurveTo(0, -128, 78, -96); ctx.lineTo(78, -82); ctx.quadraticCurveTo(0, -112, -78, -82);
ctx.closePath(); ctx.fill(); ctx.fillStyle = '#7c5830'; rr(ctx, -52, -116, 104, 26, 6); ctx.fill(); ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4;
rr(ctx, -52, -116, 104, 26, 6); ctx.stroke();
// Vertical festival banners on the pillars + a sagging lantern string.
for (const sx of [-56, 56]) { ctx.fillStyle = sx < 0 ? '#c23b4e' : '#2a8c8c';
rr(ctx, sx - 8, -72, 16, 46, 3); ctx.fill(); ctx.fillStyle = '#ffd98a';
ctx.beginPath(); ctx.arc(sx, -58, 4.6, 0, TAU); ctx.fill();
ctx.beginPath(); ctx.moveTo(sx - 8, -26); ctx.lineTo(sx, -18); ctx.lineTo(sx + 8, -26);
ctx.closePath(); ctx.fill(); }
ctx.strokeStyle = 'rgba(60,40,30,0.75)'; ctx.lineWidth = 2; ctx.beginPath();
ctx.moveTo(-56, -80); ctx.quadraticCurveTo(0, -58, 56, -80); ctx.stroke();
for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7;
const lx4 = -56 + t * 112, ly4 = -80 + Math.sin(t * Math.PI) * 17 + Math.sin(time * 2 + i * 1.7) * 1.6;
glow(ctx, lx4, ly4 + 7, 15); ctx.fillStyle = ['#ffb84d', '#ff8a6e', '#ffd23e'][i % 3];
ctx.beginPath(); ctx.ellipse(lx4, ly4 + 7, 5.4, 6.8, 0, 0, TAU); ctx.fill(); }
// Bunting strung under the arch.
const cols = ['#ff7eb0', '#ffd23e', '#2aa8a0', '#ff8a4c', '#c39bff']; for (let i = 0; i < 9; i++) { const t = i / 8; const bx = -48 + t * 96;
const by = -84 + Math.sin(t * Math.PI) * 13 + Math.sin(time * 2 + i) * 1.4; ctx.fillStyle = cols[i % 5]; ctx.beginPath();
ctx.moveTo(bx - 5, by); ctx.lineTo(bx + 5, by); ctx.lineTo(bx, by + 11); ctx.closePath(); ctx.fill(); } ctx.restore(); label(ctx, name, x, y - 103 * LS, 16, '#fff3d6'); return; }
if (k.includes('banyan') || k.includes('tree')) { shadow(ctx, 0, 8, 74, 16, 0.26); ctx.strokeStyle = '#5e4230'; ctx.lineCap = 'round'; ctx.lineWidth = 15;
ctx.beginPath(); ctx.moveTo(0, 4); ctx.quadraticCurveTo(-4, -40, 0, -78); ctx.stroke(); ctx.lineWidth = 8;
for (const [ex, ey] of [[-52, -96], [52, -96], [-30, -118], [32, -118]]) { ctx.beginPath(); ctx.moveTo(0, -70); ctx.quadraticCurveTo(ex * 0.5, -92, ex, ey); ctx.stroke(); }
// Hanging aerial roots.
ctx.strokeStyle = 'rgba(110,80,55,0.8)'; ctx.lineWidth = 2.6; for (let i = 0; i < 9; i++) { const rx = -56 + i * 14; const sway = Math.sin(time * 1.1 + i * 1.7) * 3;
ctx.beginPath(); ctx.moveTo(rx, -92 - Math.abs(i - 4) * -4); ctx.quadraticCurveTo(rx + sway, -52, rx + sway * 1.4, -16 - hash(x + i, y) * 22); ctx.stroke(); }
const blobs = [[-58, -112, 38], [58, -112, 38], [0, -140, 48], [-30, -128, 36], [32, -128, 36], [0, -104, 40]]; ctx.fillStyle = '#2e7d46';
for (const [lx, ly, r] of blobs) { ctx.beginPath(); ctx.arc(lx, ly, r, 0, TAU); ctx.fill(); } ctx.fillStyle = '#3f9e58';
for (const [lx, ly, r] of [[-34, -132, 26], [30, -136, 24], [0, -150, 28]]) { ctx.beginPath(); ctx.arc(lx, ly, r, 0, TAU); ctx.fill(); }
ctx.fillStyle = 'rgba(255,190,110,0.5)'; for (const [lx, ly, r] of [[-44, -140, 13], [18, -158, 12]]) { ctx.beginPath(); ctx.arc(lx, ly, r, 0, TAU); ctx.fill(); }
// Lanterns hanging in the branches.
for (let i = 0; i < 5; i++) { const lx = -48 + i * 24; const ly = -84 + Math.sin(time * 1.6 + i * 2) * 2.4; glow(ctx, lx, ly, 17); ctx.fillStyle = '#ffca6a';
ctx.beginPath(); ctx.arc(lx, ly, 4.4, 0, TAU); ctx.fill(); } ctx.restore(); label(ctx, name, x, y - 196 * LS - 6, 16, '#d8f5c8'); return; }
if (k.includes('windmill') || k.includes('mill')) { shadow(ctx, 0, 6, 38, 11); ctx.fillStyle = '#e8dcc4'; ctx.beginPath();
ctx.moveTo(-30, 2); ctx.lineTo(30, 2); ctx.lineTo(17, -104); ctx.lineTo(-17, -104); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(160,130,95,0.5)'; ctx.beginPath();
ctx.moveTo(6, 2); ctx.lineTo(30, 2); ctx.lineTo(17, -104); ctx.lineTo(6, -104); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#5e3c22';
rr(ctx, -9, -30, 18, 32, 7); ctx.fill(); glow(ctx, 0, -62, 16); ctx.fillStyle = '#ffd98a'; rr(ctx, -7, -69, 14, 14, 2); ctx.fill(); ctx.fillStyle = '#a34a3c'; ctx.beginPath();
ctx.moveTo(-24, -102); ctx.lineTo(0, -130); ctx.lineTo(24, -102); ctx.closePath(); ctx.fill();
// Stone footing, grain sacks, tail beam and a sunflower patch.
ctx.fillStyle = '#8f8aa3'; ctx.beginPath(); ctx.moveTo(-38, 6); ctx.lineTo(-30, -8);
ctx.lineTo(30, -8); ctx.lineTo(38, 6); ctx.closePath(); ctx.fill();
ctx.fillStyle = '#a7a2ba'; for (let i = 0; i < 5; i++) { ctx.beginPath();
ctx.ellipse(-26 + i * 13, -1, 6, 3.6, 0, 0, TAU); ctx.fill(); }
ctx.fillStyle = '#c9a86a'; for (const [sx4, sy4] of [[34, -4], [44, -2], [39, -13]]) {
ctx.beginPath(); ctx.ellipse(sx4, sy4, 8.4, 6.4, 0.2, 0, TAU); ctx.fill(); }
ctx.strokeStyle = '#7c5830'; ctx.lineWidth = 4.4; ctx.lineCap = 'round'; ctx.beginPath();
ctx.moveTo(10, -96); ctx.lineTo(52, -58); ctx.stroke(); ctx.fillStyle = '#fff3dc';
ctx.beginPath(); ctx.moveTo(52, -70); ctx.lineTo(66, -52); ctx.lineTo(50, -46);
ctx.closePath(); ctx.fill();
for (let i = 0; i < 4; i++) { const fx4 = -48 + i * 9, fy4 = -12 - hash(x + i, y) * 8;
ctx.strokeStyle = '#2f7d3c'; ctx.lineWidth = 2.2; ctx.beginPath();
ctx.moveTo(fx4, 2); ctx.lineTo(fx4, fy4); ctx.stroke(); ctx.fillStyle = '#ffd23e';
for (let j = 0; j < 8; j++) { const a2 = j / 8 * TAU; ctx.beginPath();
ctx.ellipse(fx4 + Math.cos(a2) * 4.6, fy4 + Math.sin(a2) * 4.6, 3.4, 2, a2, 0, TAU); ctx.fill(); }
ctx.fillStyle = '#6d4a26'; ctx.beginPath(); ctx.arc(fx4, fy4, 3.4, 0, TAU); ctx.fill(); }
// Turning sails.
ctx.save(); ctx.translate(0, -112); ctx.rotate(time * 0.7); for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * Math.PI / 2); ctx.strokeStyle = '#7c5830';
ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -58); ctx.stroke(); ctx.fillStyle = 'rgba(255,243,220,0.94)'; ctx.beginPath();
ctx.moveTo(2, -56); ctx.lineTo(20, -50); ctx.lineTo(20, -18); ctx.lineTo(2, -14); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(124,88,48,0.6)'; ctx.lineWidth = 1.6;
ctx.stroke(); ctx.restore(); } ctx.fillStyle = '#5e3c22'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill(); ctx.restore(); ctx.restore();
label(ctx, name, x, y - 186 * LS - 8, 16); return; } if (k.includes('shrine') || k.includes('temple') || k.includes('altar')) { shadow(ctx, 0, 5, 44, 11); ctx.fillStyle = '#8f8aa3';
rr(ctx, -42, -12, 84, 14, 3); ctx.fill(); rr(ctx, -34, -24, 68, 13, 3); ctx.fill(); ctx.fillStyle = '#c23b4e';
for (const sx of [-26, 26]) { rr(ctx, sx - 5, -76, 10, 54, 3); ctx.fill(); } ctx.beginPath(); ctx.moveTo(-46, -74); ctx.quadraticCurveTo(0, -96, 46, -74); ctx.lineTo(40, -64);
ctx.quadraticCurveTo(0, -84, -40, -64); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#8f2c3c'; rr(ctx, -34, -66, 68, 7, 3); ctx.fill();
// Second sweeping roof tier + stone lanterns flanking the steps.
ctx.fillStyle = '#c23b4e'; ctx.beginPath(); ctx.moveTo(-36, -92);
ctx.quadraticCurveTo(0, -114, 36, -92); ctx.lineTo(31, -84);
ctx.quadraticCurveTo(0, -102, -31, -84); ctx.closePath(); ctx.fill();
ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(0, -108, 4, 0, TAU); ctx.fill();
ctx.fillStyle = '#fff3dc'; for (let i = 0; i < 5; i++) { const px3 = -24 + i * 12;
ctx.beginPath(); ctx.moveTo(px3, -66); ctx.lineTo(px3 + 5, -66); ctx.lineTo(px3 + 2.5, -56);
ctx.closePath(); ctx.fill(); }
for (const sx of [-52, 52]) { ctx.fillStyle = '#8f8aa3';
rr(ctx, sx - 4, -30, 8, 30, 2); ctx.fill(); rr(ctx, sx - 10, -44, 20, 15, 3); ctx.fill();
glow(ctx, sx, -36, 19); ctx.fillStyle = '#ffd98a'; rr(ctx, sx - 5.5, -41, 11, 10, 2); ctx.fill();
ctx.fillStyle = '#6d6884'; ctx.beginPath(); ctx.moveTo(sx - 13, -44); ctx.lineTo(sx, -55);
ctx.lineTo(sx + 13, -44); ctx.closePath(); ctx.fill(); }
// Inner glow + offerings.
glow(ctx, 0, -44, 34, 'rgba(255,210,130,0.6)'); ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(0, -46, 7, 0, TAU); ctx.fill(); ctx.fillStyle = '#ff8a4c';
for (const ox of [-16, 16]) { ctx.beginPath(); ctx.arc(ox, -28, 4.6, 0, TAU); ctx.fill(); }
// Incense smoke curls.
ctx.strokeStyle = 'rgba(240,240,255,0.5)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; for (let i = 0; i < 2; i++) { const sx = i ? 10 : -10; ctx.beginPath();
ctx.moveTo(sx, -30); ctx.bezierCurveTo(sx + Math.sin(time * 1.8 + i * 3) * 6, -46, sx - Math.sin(time * 1.5 + i) * 7, -60, sx + Math.sin(time * 1.2 + i * 2) * 9, -78);
ctx.stroke(); } ctx.restore(); label(ctx, name, x, y - 128 * LS - 8, 16, '#ffd9c8'); return; } if (k.includes('watch') || k.includes('tower') || k.includes('lookout')) {
shadow(ctx, 0, 6, 36, 10); ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 6; ctx.lineCap = 'round'; for (const [bx, tx] of [[-30, -19], [30, 19], [-12, -8], [12, 8]]) {
ctx.beginPath(); ctx.moveTo(bx, 4); ctx.lineTo(tx, -96); ctx.stroke(); } ctx.lineWidth = 3.6; ctx.beginPath(); ctx.moveTo(-26, -34); ctx.lineTo(24, -66);
ctx.moveTo(26, -34); ctx.lineTo(-24, -66); ctx.stroke(); ctx.fillStyle = '#9a6a42'; rr(ctx, -32, -108, 64, 16, 3); ctx.fill(); ctx.fillStyle = '#b0814f';
for (let i = 0; i < 6; i++) rr(ctx, -32 + i * 11, -124, 7, 18, 2), ctx.fill(); ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 4; for (const sx of [-28, 28]) {
ctx.beginPath(); ctx.moveTo(sx, -108); ctx.lineTo(sx, -140); ctx.stroke(); } ctx.fillStyle = '#96503f'; ctx.beginPath();
ctx.moveTo(-42, -138); ctx.lineTo(0, -166); ctx.lineTo(42, -138); ctx.quadraticCurveTo(0, -130, -42, -138); ctx.closePath(); ctx.fill(); glow(ctx, 0, -122, 26);
ctx.fillStyle = '#ffca6a'; ctx.beginPath(); ctx.arc(0, -122, 5, 0, TAU); ctx.fill(); ctx.restore(); label(ctx, name, x, y - 182 * LS - 6, 16); return; }
if (k.includes('pier') || k.includes('dock') || k.includes('jetty')) { drawPierShape(ctx, lm, time, true); ctx.restore(); label(ctx, name, x, y - 54, 14, '#c8ecf5'); return; }
if (k.includes('well')) { shadow(ctx, 0, 5, 34, 10); ctx.fillStyle = '#8f8aa3'; ctx.beginPath(); ctx.ellipse(0, -8, 30, 15, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#14506e';
ctx.beginPath(); ctx.ellipse(0, -11, 21, 9.5, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(190,240,235,0.6)'; ctx.lineWidth = 2; ctx.beginPath();
ctx.ellipse(0, -11, 12 + Math.sin(time * 2) * 2, 5, 0, 0, TAU); ctx.stroke(); ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 5; ctx.lineCap = 'round';
for (const sx of [-26, 26]) { ctx.beginPath(); ctx.moveTo(sx, -6); ctx.lineTo(sx, -56); ctx.stroke(); } ctx.lineWidth = 4;
ctx.beginPath(); ctx.moveTo(-26, -50); ctx.lineTo(26, -50); ctx.stroke(); ctx.fillStyle = '#a34a3c'; ctx.beginPath();
ctx.moveTo(-38, -54); ctx.lineTo(0, -78); ctx.lineTo(38, -54); ctx.quadraticCurveTo(0, -46, -38, -54); ctx.closePath(); ctx.fill();
// Bucket swaying on its rope.
const sway = Math.sin(time * 1.5 + x) * 4; ctx.strokeStyle = '#d8c8a8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -50); ctx.lineTo(sway, -28); ctx.stroke();
ctx.fillStyle = '#96683e'; ctx.beginPath(); ctx.moveTo(sway - 7, -28); ctx.lineTo(sway + 7, -28); ctx.lineTo(sway + 5.4, -17); ctx.lineTo(sway - 5.4, -17);
ctx.closePath(); ctx.fill(); glow(ctx, 26, -44, 16); ctx.fillStyle = '#ffca6a'; ctx.beginPath(); ctx.arc(26, -44, 3.6, 0, TAU); ctx.fill(); ctx.restore();
label(ctx, name, x, y - 94, 14, '#c8ecf5'); return; } if (k.includes('rack') || k.includes('drying') || k.includes('fish')) { shadow(ctx, 0, 6, 84, 13, 0.24);
for (let r = 0; r < 3; r++) { const ox = -62 + r * 62, oy = (r % 2) * 10 - 4; ctx.save(); ctx.translate(ox, oy); ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 4.4;
ctx.lineCap = 'round'; for (const sx of [-27, 27]) { ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, -58); ctx.stroke(); }
ctx.beginPath(); ctx.moveTo(-30, -58); ctx.lineTo(30, -58); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-30, -30); ctx.lineTo(30, -30); ctx.stroke();
// Rows of drying fish, tails flicking in the breeze.
for (let i = 0; i < 5; i++) { for (let j = 0; j < 2; j++) { const fx = -21 + i * 10.5, fy = -52 + j * 27; const flick = Math.sin(time * 2.6 + i * 1.9 + j * 3 + r) * 1.8;
ctx.fillStyle = j ? '#d98a5e' : '#b8c4cc'; ctx.beginPath(); ctx.ellipse(fx, fy + 8, 3.6, 8.4, flick * 0.06, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(fx, fy + 15);
ctx.lineTo(fx - 4.4 + flick, fy + 21); ctx.lineTo(fx + 4.4 + flick, fy + 21); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#33261e';
ctx.beginPath(); ctx.arc(fx + 1.4, fy + 3, 1.1, 0, TAU); ctx.fill(); } } ctx.restore(); } glow(ctx, 0, -70, 22); ctx.fillStyle = '#ffca6a';
ctx.beginPath(); ctx.arc(0, -70, 4, 0, TAU); ctx.fill(); ctx.restore(); label(ctx, name, x, y - 92, 14, '#ffe0c0'); return; }
// Fallback landmark: a carved standing stone with a lantern.
shadow(ctx, 0, 5, 26, 9); ctx.fillStyle = '#8b8fa3'; rr(ctx, -17, -74, 34, 76, 12); ctx.fill(); ctx.fillStyle = '#a7abc0'; rr(ctx, -17, -74, 13, 76, 10); ctx.fill();
glow(ctx, 0, -50, 26); ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(0, -50, 6, 0, TAU); ctx.fill(); ctx.restore(); label(ctx, name, x, y - 92, 14); }
function drawPierShape(ctx, p, time, alreadyTranslated = false) {
// Point form {x,y,boatX,boatY}: deck reaches from shore toward the boat.
if (p && p.boatX !== undefined && !p.w) { const bx = num(p.boatX), by = num(p.boatY); const dx = bx - px(p), dy = by - py(p); const len = Math.hypot(dx, dy) + 64; ctx.save();
if (alreadyTranslated) ctx.translate(-px(p), -py(p)); ctx.translate(px(p), py(p)); ctx.rotate(Math.atan2(dy, dx)); ctx.fillStyle = 'rgba(10,40,60,0.35)';
rr(ctx, -34, -16, len, 46, 7); ctx.fill(); ctx.fillStyle = '#9a6a42'; rr(ctx, -38, -23, len, 46, 6); ctx.fill(); ctx.strokeStyle = 'rgba(70,42,22,0.6)'; ctx.lineWidth = 2;
for (let d = -22; d < len - 38; d += 16) { ctx.beginPath(); ctx.moveTo(d, -21); ctx.lineTo(d, 21); ctx.stroke(); } ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 4;
rr(ctx, -38, -23, len, 46, 6); ctx.stroke(); ctx.fillStyle = '#5e3c22'; for (let d = -30; d < len - 30; d += 52) { for (const s of [-23, 23]) {
ctx.strokeStyle = `rgba(255,250,235,${0.35 + 0.2 * Math.sin(time * 2 + d * 0.1)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(d, s + 4, 9, 3.6, 0, 0, TAU); ctx.stroke();
ctx.beginPath(); ctx.arc(d, s, 5, 0, TAU); ctx.fill(); ctx.fillStyle = '#7c5830'; ctx.beginPath(); ctx.arc(d, s - 1.6, 3.4, 0, TAU); ctx.fill(); ctx.fillStyle = '#5e3c22'; } }
// Lantern at the pier head.
glow(ctx, len - 46, -30, 26); ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(len - 46, -20); ctx.lineTo(len - 46, -34); ctx.stroke();
ctx.fillStyle = '#ffca6a'; ctx.beginPath(); ctx.arc(len - 46, -38, 4.6, 0, TAU); ctx.fill(); ctx.restore(); return; }
// Rect form {x,y,w,h} / {x1,y1,x2,y2}, else a default deck at x,y.
let x = px(p), y = py(p), w = num(p && p.w, 0), h = num(p && p.h, 0); if (!w && p && p.x2 !== undefined) { w = num(p.x2) - x; h = num(p.y2) - y; }
if (!w) { w = 150; h = 44; x -= w / 2; y -= h / 2; } if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; } ctx.save();
if (alreadyTranslated) ctx.translate(-px(p), -py(p)); // back to world space
ctx.fillStyle = 'rgba(10,40,60,0.35)'; rr(ctx, x + 4, y + 8, w, h, 6); ctx.fill(); ctx.fillStyle = '#9a6a42'; rr(ctx, x, y, w, h, 5); ctx.fill();
ctx.strokeStyle = 'rgba(70,42,22,0.6)'; ctx.lineWidth = 2; const horiz = w >= h; const step = 16; for (let d = step; d < (horiz ? w : h); d += step) { ctx.beginPath();
if (horiz) { ctx.moveTo(x + d, y + 2); ctx.lineTo(x + d, y + h - 2); } else { ctx.moveTo(x + 2, y + d); ctx.lineTo(x + w - 2, y + d); } ctx.stroke(); }
ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 4; rr(ctx, x, y, w, h, 5); ctx.stroke();
// Posts dropping into the water with foam rings.
ctx.fillStyle = '#5e3c22'; const posts = Math.max(2, Math.floor((horiz ? w : h) / 52)); for (let i = 0; i <= posts; i++) { const t = i / posts; for (const s of [0, 1]) {
const qx = horiz ? x + t * w : x + s * w; const qy = horiz ? y + s * h : y + t * h; ctx.strokeStyle = `rgba(255,250,235,${0.35 + 0.2 * Math.sin(time * 2 + qx * 0.1)})`;
ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(qx, qy + 4, 9, 3.6, 0, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(qx, qy, 5, 0, TAU); ctx.fill();
ctx.fillStyle = '#7c5830'; ctx.beginPath(); ctx.arc(qx, qy - 1.6, 3.4, 0, TAU); ctx.fill(); ctx.fillStyle = '#5e3c22'; } } ctx.restore(); }
// ---------- lanterns ----------
function isLit(lantern, index, litSet) { if (lantern && lantern.lit) return true; if (!litSet) return false;
const id = lantern && lantern.id !== undefined ? lantern.id : index;
if (typeof litSet.has === 'function') return litSet.has(id) || litSet.has(index) || litSet.has(String(id));
if (Array.isArray(litSet)) return litSet.includes(id) || litSet.includes(index); return false; } function drawLantern(ctx, l, lit, time, isTarget) {
const x = px(l), y = py(l); shadow(ctx, x, y + 2, 11, 4, 0.26); ctx.strokeStyle = '#4a3520'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 42); ctx.stroke(); ctx.lineWidth = 3.4;
ctx.beginPath(); ctx.moveTo(x, y - 42); ctx.quadraticCurveTo(x + 9, y - 47, x + 13, y - 42); ctx.stroke(); const lx = x + 13, ly = y - 33;
if (lit) { pool(ctx, lx, y + 6, 96 + Math.sin(time * 3.1 + x) * 7, 0.42);
glow(ctx, lx, ly, 58 + Math.sin(time * 3.1 + x) * 5); }
// Hanging paper lantern body.
ctx.fillStyle = lit ? '#ffb84d' : '#8d8a96'; ctx.beginPath(); ctx.ellipse(lx, ly, 9.5, 11.5, 0, 0, TAU); ctx.fill();
ctx.strokeStyle = lit ? 'rgba(160,80,20,0.65)' : 'rgba(60,58,72,0.7)'; ctx.lineWidth = 1.6; for (const off of [-5.5, 0, 5.5]) { ctx.beginPath();
ctx.ellipse(lx + off * 0.4, ly, Math.max(2, 9.5 - Math.abs(off) * 1.15), 11.5, 0, 0, TAU); ctx.stroke(); } ctx.fillStyle = '#5e3c22';
rr(ctx, lx - 5, ly - 14.5, 10, 4.4, 2); ctx.fill(); rr(ctx, lx - 5, ly + 10.4, 10, 4.4, 2); ctx.fill(); if (lit) { const fl = Math.sin(time * 9 + x * 0.7) * 1.3;
ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.ellipse(lx + fl * 0.4, ly + 1, 3.6, 5.6 + fl, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#ff8a3e'; ctx.beginPath();
ctx.ellipse(lx, ly + 3.4, 2, 3, 0, 0, TAU); ctx.fill();
// Tassel.
ctx.strokeStyle = '#c23b4e'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(lx, ly + 15);
ctx.quadraticCurveTo(lx + Math.sin(time * 2.4 + x) * 3, ly + 21, lx + Math.sin(time * 2.4 + x) * 4, ly + 26); ctx.stroke(); } if (isTarget) {
const pulse = 1 + Math.sin(time * 3.4) * 0.16; ctx.strokeStyle = 'rgba(255,217,104,0.95)'; ctx.lineWidth = 3.4; ctx.beginPath();
ctx.ellipse(x, y + 3, 30 * pulse, 11 * pulse, 0, 0, TAU); ctx.stroke(); ctx.strokeStyle = 'rgba(255,217,104,0.45)'; ctx.lineWidth = 2.2; ctx.beginPath();
ctx.ellipse(x, y + 3, 42 * pulse, 15.5 * pulse, 0, 0, TAU); ctx.stroke();
// Bouncing marker arrow.
const bobY = ly - 34 + Math.sin(time * 3.4) * 4; ctx.fillStyle = '#ffd968'; ctx.beginPath(); ctx.moveTo(lx - 8, bobY); ctx.lineTo(lx + 8, bobY); ctx.lineTo(lx, bobY + 12);
ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(90,55,10,0.8)'; ctx.lineWidth = 1.8; ctx.stroke(); } }
// ---------- character & boat ----------
export function drawCharacter(ctx, x, y, opts = {}) { const o = opts || {}; const time = num(o.time); const dir = num(o.dir, 1) >= 0 ? 1 : -1; const moving = !!o.moving;
const running = !!o.running; const s = num(o.scale, 1) || 1; const speed = running ? 13 : 9;
const bob = moving ? Math.abs(Math.sin(time * speed)) * (running ? 3.4 : 2.4) : Math.sin(time * 2) * 0.7;
const swing = moving ? Math.sin(time * speed) * (running ? 7 : 5) : 0; const lean = moving ? (running ? 0.13 : 0.06) * dir : 0; ctx.save(); ctx.translate(x, y);
ctx.scale(s, s); shadow(ctx, 0, 3, 15, 5.4, 0.34);
// Hand lantern glow behind the body.
glow(ctx, dir * 17, -22 - bob, 38, 'rgba(255,195,100,0.5)'); ctx.rotate(lean);
// Legs + sandals.
ctx.strokeStyle = '#4a4a68'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-4, -16 - bob); ctx.lineTo(-4 + swing, -1); ctx.stroke();
ctx.beginPath(); ctx.moveTo(4, -16 - bob); ctx.lineTo(4 - swing, -1); ctx.stroke(); ctx.fillStyle = '#7c4a2a';
ctx.beginPath(); ctx.ellipse(-4 + swing + dir * 2, -0.5, 5, 2.4, 0, 0, TAU); ctx.fill();
ctx.beginPath(); ctx.ellipse(4 - swing + dir * 2, -0.5, 5, 2.4, 0, 0, TAU); ctx.fill();
// Sarong + tunic.
ctx.fillStyle = '#c2543e'; ctx.beginPath(); ctx.moveTo(-9, -30 - bob); ctx.lineTo(9, -30 - bob); ctx.lineTo(11, -13 - bob); ctx.lineTo(-11, -13 - bob);
ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffd23e'; ctx.fillRect(-10.4, -19 - bob, 20.8, 3.4); ctx.fillStyle = '#2a8c8c'; rr(ctx, -10, -47 - bob, 20, 19, 6); ctx.fill();
ctx.fillStyle = '#37a8a4'; rr(ctx, -10, -47 - bob, 8, 19, 6); ctx.fill();
// Scarf flowing behind.
ctx.fillStyle = '#ff8a4c'; const flutter = Math.sin(time * (moving ? 8 : 3)) * 3; ctx.beginPath(); ctx.moveTo(-dir * 6, -46 - bob);
ctx.quadraticCurveTo(-dir * (18 + (running ? 7 : 0)), -42 - bob + flutter, -dir * (24 + (running ? 9 : 0)), -33 - bob + flutter * 1.6);
ctx.quadraticCurveTo(-dir * 14, -34 - bob, -dir * 5, -38 - bob); ctx.closePath(); ctx.fill();
// Back arm.
ctx.strokeStyle = '#c98a5e'; ctx.lineWidth = 5.4; ctx.beginPath(); ctx.moveTo(-dir * 8, -43 - bob);
ctx.quadraticCurveTo(-dir * 13, -34 - bob, -dir * 11 - swing * 0.7, -26 - bob); ctx.stroke();
// Head.
ctx.fillStyle = '#d99a68'; ctx.beginPath(); ctx.arc(dir * 1.5, -56 - bob, 9.6, 0, TAU); ctx.fill(); ctx.fillStyle = '#3a2a20';
ctx.beginPath(); ctx.arc(dir * 5.4, -57 - bob, 1.7, 0, TAU); ctx.fill(); ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 1.7; ctx.beginPath();
ctx.arc(dir * 4.6, -52.4 - bob, 3.2, 0.15 * Math.PI, 0.75 * Math.PI); ctx.stroke(); ctx.fillStyle = 'rgba(255,130,110,0.55)';
ctx.beginPath(); ctx.arc(dir * 7.6, -53.4 - bob, 2.6, 0, TAU); ctx.fill();
// Woven hat.
ctx.fillStyle = '#e3b96a'; ctx.beginPath(); ctx.ellipse(dir * 1.5, -63 - bob, 16.5, 4.6, dir * -0.06, 0, TAU); ctx.fill(); ctx.fillStyle = '#d3a854'; ctx.beginPath();
ctx.ellipse(dir * 1.5, -64.5 - bob, 9.5, 6.4, 0, Math.PI, TAU); ctx.fill(); ctx.fillStyle = '#c2543e'; ctx.fillRect(dir * 1.5 - 9.5, -65.6 - bob, 19, 3);
// Front arm holding the lantern (or raised to throw).
const throwing = !!o.throwKind; const hx = dir * (throwing ? 13 : 15); const hy = (throwing ? -58 : -30) - bob; ctx.strokeStyle = '#d99a68'; ctx.lineWidth = 5.4;
ctx.beginPath(); ctx.moveTo(dir * 8, -43 - bob); ctx.quadraticCurveTo(dir * 14, -40 - bob, hx, hy + 4); ctx.stroke(); if (throwing) { ctx.fillStyle = '#8b8fa3';
ctx.beginPath(); ctx.arc(hx + dir * 2, hy, 4.6, 0, TAU); ctx.fill(); } else { const lx = hx + dir * 2, ly = hy + 12 + Math.sin(time * 3.2) * 1.4; ctx.strokeStyle = '#5e3c22';
ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hx, hy + 3); ctx.lineTo(lx, ly - 8); ctx.stroke(); ctx.fillStyle = '#ffb84d';
ctx.beginPath(); ctx.ellipse(lx, ly, 6.4, 8, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.ellipse(lx, ly + 0.6, 2.6, 4.2, 0, 0, TAU); ctx.fill();
ctx.fillStyle = '#5e3c22'; rr(ctx, lx - 3.6, ly - 10, 7.2, 3.2, 1.6); ctx.fill(); rr(ctx, lx - 3.6, ly + 7.2, 7.2, 3.2, 1.6); ctx.fill(); } ctx.restore(); }
function paintBoat(ctx, boat, time, player) { const x = px(boat), y = py(boat); const angle = num(boat && boat.angle); const speed = Math.abs(num(boat && boat.speed));
ctx.save(); ctx.translate(x, y);
// Wake trailing behind.
if (speed > 4) { const spread = clamp(speed / 130, 0.25, 1); ctx.save(); ctx.rotate(angle); for (let i = 0; i < 3; i++) {
ctx.strokeStyle = `rgba(220,245,240,${0.5 - i * 0.14})`; ctx.lineWidth = 3 - i * 0.6; ctx.lineCap = 'round'; const back = 34 + i * 26 + Math.sin(time * 4 - i) * 4;
ctx.beginPath(); ctx.moveTo(-26, -6); ctx.quadraticCurveTo(-back, -16 * spread - i * 7, -back - 26, -22 * spread - i * 9); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-26, 6);
ctx.quadraticCurveTo(-back, 16 * spread + i * 7, -back - 26, 22 * spread + i * 9); ctx.stroke(); } ctx.restore(); } const bob = Math.sin(time * 1.7 + x * 0.02) * 2.2;
const rock = Math.sin(time * 1.3 + y * 0.02) * 0.035; ctx.translate(0, bob); ctx.rotate(angle + rock); shadow(ctx, 0, 12, 46, 12, 0.24);
// Hull with painted stripe.
ctx.fillStyle = '#a34a3c'; ctx.beginPath(); ctx.moveTo(-48, -8); ctx.quadraticCurveTo(-30, 14, 0, 15); ctx.quadraticCurveTo(34, 14, 52, -10);
ctx.quadraticCurveTo(30, -2, 0, -2); ctx.quadraticCurveTo(-32, -2, -48, -8); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#2aa8a0'; ctx.beginPath(); ctx.moveTo(-44, 0);
ctx.quadraticCurveTo(0, 12, 46, -2); ctx.lineTo(42, 4); ctx.quadraticCurveTo(0, 16, -38, 6); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#8a5f3a';
rr(ctx, -50, -13, 104, 7, 3.5); ctx.fill();
// Mast + billowing sail.
ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 4.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(2, -8); ctx.lineTo(2, -76); ctx.stroke();
const billow = 8 + Math.sin(time * 2.1) * 3 + clamp(speed / 14, 0, 8); ctx.fillStyle = '#fff3dc'; ctx.beginPath(); ctx.moveTo(5, -74);
ctx.quadraticCurveTo(5 + 26 + billow, -48, 5, -16); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#f2a541'; ctx.beginPath(); ctx.moveTo(5, -74);
ctx.quadraticCurveTo(5 + 15 + billow * 0.6, -56, 5, -38); ctx.quadraticCurveTo(5 + 8 + billow * 0.4, -56, 5, -74); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#e8dcc4';
ctx.beginPath(); ctx.moveTo(-1, -70); ctx.quadraticCurveTo(-1 - 18 - billow * 0.6, -44, -1, -16); ctx.closePath(); ctx.fill();
// Pennant.
ctx.fillStyle = '#e8546a'; const flap = Math.sin(time * 7) * 3; ctx.beginPath(); ctx.moveTo(2, -76); ctx.lineTo(20, -72 + flap); ctx.lineTo(2, -67);
ctx.closePath(); ctx.fill();
// Bow lantern.
glow(ctx, 48, -18, 30); ctx.fillStyle = '#ffca6a'; ctx.beginPath(); ctx.arc(48, -18, 4.6, 0, TAU); ctx.fill(); ctx.restore();
// Rider sits above the hull, unrotated for readability.
if (player) { drawCharacter(ctx, x - 6, y - 12 + bob, { dir: Math.cos(angle) >= 0 ? 1 : -1, moving: false, time, scale: 0.92, }); } }
export function drawBoat(ctx, boat, camera, time) { if (!boat) return; const cam = camera || { x: 0, y: 0 }; ctx.save(); ctx.translate(-num(cam.x), -num(cam.y));
paintBoat(ctx, boat, num(time), null); ctx.restore(); }
// ---------- dogs & throwables ----------
function drawDog(ctx, dog, time) { const x = px(dog), y = py(dog); const st = String((dog && dog.state) || 'idle').toLowerCase();
const dir = num(dog && dog.dir, 1) >= 0 ? 1 : -1; const distracted = st.includes('distract') || st.includes('sleep') || st.includes('sit') || st.includes('eat');
const alert = st.includes('alert') || st.includes('bark') || st.includes('chase'); const hop = alert ? Math.abs(Math.sin(time * 9 + x)) * 3.4 : 0; ctx.save();
ctx.translate(x, y - hop); ctx.scale(dir, 1); shadow(ctx, 0, 3 + hop, 17, 5, 0.3);
const wag = distracted ? Math.sin(time * 2) * 0.14 : Math.sin(time * (alert ? 14 : 7) + x) * 0.45;
// Tail.
ctx.strokeStyle = '#b98a5e'; ctx.lineWidth = 4.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-15, -14); ctx.quadraticCurveTo(-24, -20 + wag * 8, -26, -28 + wag * 12);
ctx.stroke();
// Legs (folded when sitting).
ctx.strokeStyle = '#a87c52'; ctx.lineWidth = 5; if (distracted) { ctx.beginPath(); ctx.moveTo(9, -8); ctx.lineTo(15, -1); ctx.stroke();
ctx.beginPath(); ctx.moveTo(-8, -7); ctx.lineTo(-15, -1); ctx.stroke(); } else { const step = alert ? Math.sin(time * 11 + x) * 4 : 0;
ctx.beginPath(); ctx.moveTo(10, -10); ctx.lineTo(10 + step, -1); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-10, -10); ctx.lineTo(-10 - step, -1); ctx.stroke(); }
// Body + patch.
ctx.fillStyle = '#cfa06e'; ctx.beginPath(); ctx.ellipse(0, distracted ? -13 : -15, 17, 10.5, distracted ? -0.32 : 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#8a5f3a';
ctx.beginPath(); ctx.ellipse(-6, -18, 7.5, 5.4, -0.3, 0, TAU); ctx.fill(); ctx.fillStyle = '#f2e2c8'; ctx.beginPath(); ctx.ellipse(6, -10, 9, 5, 0, 0, TAU); ctx.fill();
// Head, ears, snout.
const hx = 17, hy = distracted ? -24 : -24; const tilt = distracted ? 0.38 : alert ? -0.14 : Math.sin(time * 1.6 + x) * 0.07; ctx.save(); ctx.translate(hx, hy);
ctx.rotate(tilt); ctx.fillStyle = '#cfa06e'; ctx.beginPath(); ctx.arc(0, 0, 9.4, 0, TAU); ctx.fill(); ctx.fillStyle = '#8a5f3a'; ctx.beginPath();
ctx.ellipse(-4, alert ? -9 : -5, 4.4, alert ? 7 : 8.4, alert ? -0.15 : 0.5, 0, TAU); ctx.fill(); ctx.fillStyle = '#f2e2c8';
ctx.beginPath(); ctx.ellipse(8, 3.4, 6.4, 4.6, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#33261e'; ctx.beginPath(); ctx.arc(13.4, 1.8, 2.7, 0, TAU); ctx.fill();
if (distracted) { ctx.strokeStyle = '#33261e'; ctx.lineWidth = 1.9; ctx.beginPath(); ctx.arc(3.4, -2.4, 3, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
// Tongue out, blissful.
ctx.fillStyle = '#ff8fa8'; ctx.beginPath(); ctx.ellipse(9.5, 7.6, 3.2, 4.6, 0.2, 0, TAU); ctx.fill(); } else { ctx.fillStyle = '#33261e';
ctx.beginPath(); ctx.arc(3.6, -2.6, 2, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(4.3, -3.3, 0.8, 0, TAU); ctx.fill(); }
// Red collar.
ctx.strokeStyle = '#c23b4e'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.arc(-3, 5, 7.6, 0.3, 2.4); ctx.stroke(); ctx.restore(); ctx.restore();
if (alert) label(ctx, '!', x, y - 52 - hop, 21, '#ffd23e'); if (distracted) { const drift = (time * 0.55 + hash(x, y)) % 1; ctx.save(); ctx.globalAlpha = 1 - drift * 0.75;
label(ctx, 'Z', x + 14 + drift * 9, y - 42 - drift * 17, 13 + drift * 7, '#cfe4ff'); ctx.restore(); } } function drawThrowable(ctx, t) {
const x = px(t), y = py(t), z = Math.max(0, num(t && t.z)); const k = kindOf(t); const shrink = clamp(1 - z / 190, 0.45, 1);
shadow(ctx, x, y + 2, 9 * shrink, 3.4 * shrink, 0.34 * shrink); const oy = y - z; ctx.save(); ctx.translate(x, oy); ctx.rotate(z * 0.045);
if (k.includes('bottle') || k.includes('glass')) { ctx.fillStyle = 'rgba(110,200,170,0.9)'; rr(ctx, -4, -9, 8, 17, 3); ctx.fill(); rr(ctx, -2, -15, 4, 7, 1.6); ctx.fill();
ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(-2.6, -7, 2.2, 11); } else if (k.includes('can') || k.includes('tin')) { ctx.fillStyle = '#c8ccd8';
rr(ctx, -5.4, -7, 10.8, 14, 2); ctx.fill(); ctx.fillStyle = '#e8546a'; ctx.fillRect(-5.4, -2.4, 10.8, 5); ctx.fillStyle = '#eef0f6';
ctx.beginPath(); ctx.ellipse(0, -7, 5.4, 2.2, 0, 0, TAU); ctx.fill(); } else if (k.includes('wood') || k.includes('stick') || k.includes('log')) { ctx.fillStyle = '#8a5f3a';
rr(ctx, -11, -3.4, 22, 6.8, 3.4); ctx.fill(); ctx.fillStyle = '#c9a06a'; ctx.beginPath(); ctx.ellipse(11, 0, 2.6, 3.4, 0, 0, TAU); ctx.fill();
ctx.beginPath(); ctx.ellipse(-11, 0, 2.6, 3.4, 0, 0, TAU); ctx.fill(); } else if (k.includes('brick')) { ctx.fillStyle = '#b0503c';
rr(ctx, -9, -5.4, 18, 10.8, 1.8); ctx.fill(); ctx.strokeStyle = 'rgba(80,32,24,0.6)'; ctx.lineWidth = 1.6;
ctx.beginPath(); ctx.moveTo(0, -5.4); ctx.lineTo(0, 5.4); ctx.stroke(); } else if (k.includes('coconut') || k.includes('shell')) { ctx.fillStyle = '#6d4a26';
ctx.beginPath(); ctx.arc(0, 0, 7.4, 0, TAU); ctx.fill(); ctx.fillStyle = '#4c3319'; for (const [dx, dy] of [[-2.6, -2], [2.6, -2], [0, 1.6]]) {
ctx.beginPath(); ctx.arc(dx, dy, 1.5, 0, TAU); ctx.fill(); } } else {
// Stone.
ctx.fillStyle = '#8b8fa3'; ctx.beginPath(); ctx.moveTo(-7, 3); ctx.lineTo(-4, -5); ctx.lineTo(3, -6.4); ctx.lineTo(7.4, 0); ctx.lineTo(5, 5); ctx.closePath(); ctx.fill();
ctx.fillStyle = '#a7abc0'; ctx.beginPath(); ctx.moveTo(-4, -5); ctx.lineTo(3, -6.4); ctx.lineTo(2, -1); ctx.lineTo(-3, 0); ctx.closePath(); ctx.fill(); } ctx.restore(); }
// ---------- signs, rain, banner ----------
function drawDistrictSign(ctx, d, time) { const name = d && d.name; if (!name) return; let x = px(d), y = py(d);
if (d && d.w && d.h && d.cx === undefined) { x += num(d.w) / 2; y += 46; } shadow(ctx, x, y + 3, 15, 4.6, 0.28); ctx.strokeStyle = '#5e3c22'; ctx.lineWidth = 5;
ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - 26, y); ctx.lineTo(x - 26, y - 34); ctx.stroke();
ctx.beginPath(); ctx.moveTo(x + 26, y); ctx.lineTo(x + 26, y - 34); ctx.stroke(); ctx.font = '700 14px system-ui, sans-serif';
const w = Math.max(74, ctx.measureText(name).width + 30); const sway = Math.sin(time * 1.4 + x * 0.05) * 0.012; ctx.save(); ctx.translate(x, y - 34); ctx.rotate(sway);
ctx.fillStyle = '#7c5830'; rr(ctx, -w / 2, -17, w, 32, 6); ctx.fill(); ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.2;
rr(ctx, -w / 2 + 3.4, -13.6, w - 6.8, 25.2, 4.4); ctx.stroke(); glow(ctx, -w / 2 + 9, -1, 13); glow(ctx, w / 2 - 9, -1, 13); ctx.fillStyle = '#ffca6a';
ctx.beginPath(); ctx.arc(-w / 2 + 9, -1, 3.2, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(w / 2 - 9, -1, 3.2, 0, TAU); ctx.fill(); label(ctx, name, 0, -0.6, 14, '#fff3d6');
ctx.restore(); } function drawRain(ctx, w, h, rain, time) { if (rain <= 0.01) return; const count = Math.floor(rain * 150); ctx.strokeStyle = 'rgba(190,220,255,0.5)';
ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.beginPath(); for (let i = 0; i < count; i++) { const seed = hash(i * 3.7, 9.1); const speed = 620 + seed * 260;
const rx = ((seed * (w + 160) + time * 130) % (w + 160)) - 80; const ry = ((hash(i, 4.3) * (h + 60) + time * speed) % (h + 60)) - 30; ctx.moveTo(rx, ry);
ctx.lineTo(rx - 4.5, ry + 15); } ctx.stroke();
// Splash rings where drops land.
ctx.strokeStyle = 'rgba(210,235,255,0.55)'; ctx.lineWidth = 1.5; const splashes = Math.floor(rain * 34); for (let i = 0; i < splashes; i++) {
const phase = (time * 1.9 + hash(i * 7.3, 2.2)) % 1; const sx = hash(i, 8.8) * w; const sy = hash(i * 5.1, 1.4) * h; ctx.save(); ctx.globalAlpha = (1 - phase) * 0.8;
ctx.beginPath(); ctx.ellipse(sx, sy, 2 + phase * 8, (2 + phase * 8) * 0.36, 0, 0, TAU); ctx.stroke(); ctx.restore(); } ctx.fillStyle = `rgba(50,60,110,${rain * 0.13})`;
ctx.fillRect(0, 0, w, h); } function drawBanner(ctx, text, w) { if (!text) return; ctx.font = '800 21px system-ui, sans-serif'; const tw = ctx.measureText(text).width;
const bw = tw + 76, bh = 46, bx = (w - bw) / 2, by = 20; ctx.save(); ctx.shadowColor = 'rgba(20,10,40,0.45)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
// Ribbon tails.
ctx.fillStyle = '#8f2c3c'; for (const s of [-1, 1]) { ctx.beginPath(); const ex = bx + (s < 0 ? 4 : bw - 4); ctx.moveTo(ex, by + 8); ctx.lineTo(ex + s * 26, by + 4);
ctx.lineTo(ex + s * 19, by + bh / 2); ctx.lineTo(ex + s * 26, by + bh - 4); ctx.lineTo(ex, by + bh - 8); ctx.closePath(); ctx.fill(); }
const grad = ctx.createLinearGradient(0, by, 0, by + bh); grad.addColorStop(0, '#c23b4e'); grad.addColorStop(1, '#9c2f42'); ctx.fillStyle = grad;
rr(ctx, bx, by, bw, bh, 10); ctx.fill(); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4;
rr(ctx, bx + 4, by + 4, bw - 8, bh - 8, 7); ctx.stroke(); glow(ctx, bx + 24, by + bh / 2, 17); glow(ctx, bx + bw - 24, by + bh / 2, 17); ctx.fillStyle = '#ffca6a';
ctx.beginPath(); ctx.arc(bx + 24, by + bh / 2, 4.4, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(bx + bw - 24, by + bh / 2, 4.4, 0, TAU); ctx.fill();
label(ctx, text, w / 2, by + bh / 2 + 1, 21, '#fff6e0'); ctx.restore(); }
// Soft foreground foliage framing the corners, so screenshots never have
// empty edges; kept translucent and clear of the play centre.
function drawFrameFoliage(ctx, w, h, time) { ctx.save();
const leaf = (lx, ly, r, rot, col) => { ctx.fillStyle = col; ctx.beginPath();
ctx.ellipse(lx, ly, r, r * 0.42, rot, 0, TAU); ctx.fill(); };
for (const [cx2, cy2, flip] of [[-30, -24, 1], [w + 30, -24, -1], [-36, h + 26, 1], [w + 36, h + 26, -1]]) {
for (let i = 0; i < 9; i++) { const sway3 = Math.sin(time * 1.1 + i * 1.9 + cx2) * 3;
const lx = cx2 + flip * (hash(i, cx2) * 120 + i * 7) + sway3;
const ly = cy2 + (cy2 < 0 ? 1 : -1) * (hash(cy2, i) * 62 + (i % 3) * 14);
leaf(lx, ly, 34 - i * 2.2, flip * (0.5 + hash(i * 3, cy2) * 0.9),
i % 3 ? 'rgba(24,52,44,0.34)' : 'rgba(38,84,58,0.30)'); } }
// A few warm embers drifting up through the frame.
ctx.fillStyle = 'rgba(255,205,120,0.65)';
for (let i = 0; i < 14; i++) { const seed = hash(i * 7.7, 3.3);
const ex2 = ((seed * w + Math.sin(time * 0.6 + i * 2.2) * 26) % w + w) % w;
const ey2 = h - ((time * (14 + seed * 16) + seed * h * 2) % (h + 30));
if (Math.sin(time * 2.4 + i * 2.7) > -0.2) { ctx.beginPath();
ctx.arc(ex2, ey2, 1.4 + seed * 1.5, 0, TAU); ctx.fill(); } }
ctx.restore(); }
// ---------- main entry ----------
export function drawWorld(ctx, state) { const st = state || {}; const camIn = st.camera || {}; const cam = { x: num(camIn.x), y: num(camIn.y),
w: num(camIn.w, (ctx.canvas && ctx.canvas.width) || 960), h: num(camIn.h, (ctx.canvas && ctx.canvas.height) || 540), }; const time = num(st.time);
const tide = clamp(num(st.tide, 0.5), 0, 1); const rain = clamp(num(st.rain), 0, 1); const player = st.player || null; const boat = st.boat || null;
const target = st.target || null; const inView = (x, y, m = 90) => x > cam.x - m && x < cam.x + cam.w + m && y > cam.y - m && y < cam.y + cam.h + m;
ctx.save(); ctx.translate(-cam.x, -cam.y);
drawTerrain(ctx, cam, time, tide); drawPaths(ctx, tide, time); drawRoute(ctx, arr(st.routePoints), time); for (const p of arr(PIERS)) {
if (inView(px(p) + num(p && p.w) / 2, py(p) + num(p && p.h) / 2, 260)) drawPierShape(ctx, p, time); } for (const d of arr(DISTRICTS)) {
if (inView(px(d), py(d), 320)) drawDistrictSign(ctx, d, time); }
// Y-sorted layer: props, landmarks, lanterns, dogs, boat, player.
const layer = []; for (const p of arr(PROPS)) if (inView(px(p), py(p), 130)) layer.push({ y: py(p), fn: () => drawProp(ctx, p, time) }); for (const lm of arr(LANDMARKS)) {
if (inView(px(lm), py(lm), 340)) layer.push({ y: py(lm), fn: () => drawLandmark(ctx, lm, time) }); } const lanterns = arr(LANTERNS); lanterns.forEach((l, i) => {
if (!inView(px(l), py(l), 130)) return; const isTarget = !!target && Math.hypot(px(l) - px(target), py(l) - py(target)) < 46;
layer.push({ y: py(l), fn: () => drawLantern(ctx, l, isLit(l, i, st.lanternsLit), time, isTarget) }); }); for (const dog of arr(st.dogs)) {
if (inView(px(dog), py(dog), 90)) layer.push({ y: py(dog), fn: () => drawDog(ctx, dog, time) }); } if (boat && inView(px(boat), py(boat), 180)) {
layer.push({ y: py(boat) + 8, fn: () => paintBoat(ctx, boat, time, player && player.inBoat ? player : null) }); } if (player && !player.inBoat) { layer.push({ y: py(player),
fn: () => drawCharacter(ctx, px(player), py(player) - (st.gliding ? 44 : 0), { dir: player.dir === 'left' ? -1 : 1, moving: player.moving, running: player.running, throwKind: st.gliding ? null : player.throwKind, time, scale: st.gliding ? 1.85 : 1 }), }); }
layer.sort((a, b) => a.y - b.y); for (const item of layer) item.fn();
// Fireflies wandering the dusk air across the whole view.
for (let i = 0; i < 22; i++) { const seed = hash(i * 13.7, 5.1);
const fx5 = cam.x + ((seed * (cam.w + 160) + time * (9 + seed * 13)) % (cam.w + 160)) - 80;
const fy5 = cam.y + hash(i, 8.4) * cam.h + Math.sin(time * 1.4 + i * 2.3) * 16;
const tw = 0.5 + 0.5 * Math.sin(time * 2.8 + i * 2.9);
if (tw > 0.35) { glow(ctx, fx5, fy5, 9 + tw * 7, `rgba(255,236,160,${0.24 * tw})`);
ctx.fillStyle = `rgba(255,246,190,${0.55 + tw * 0.45})`; ctx.beginPath();
ctx.arc(fx5, fy5, 1.8, 0, TAU); ctx.fill(); } }
// NPC fishers (their own module owns their look).
try { drawFishers(ctx, arr(st.npcs), cam, time); } catch (e) { /* never break the frame */ }
for (const t of arr(st.throwables)) { if (inView(px(t), py(t), 90)) drawThrowable(ctx, t); }
// Target name floats above its lantern.
if (target && target.name && inView(px(target), py(target), 160)) { const bobY = Math.sin(time * 2.6) * 3;
label(ctx, target.name, px(target) + 13, py(target) - 88 + bobY, 16, '#ffe9a8'); }
// Current district whisper at the player's feet level of the world.
if (st.districtName && player) { label(ctx, st.districtName, px(player), py(player) + 34, 13, 'rgba(255,243,214,0.92)'); } ctx.restore();
// Screen-space weather + grade.
drawFrameFoliage(ctx, cam.w, cam.h, time); drawRain(ctx, cam.w, cam.h, rain, time); const vig = ctx.createRadialGradient(cam.w / 2, cam.h / 2, Math.min(cam.w, cam.h) * 0.42,
cam.w / 2, cam.h / 2, Math.max(cam.w, cam.h) * 0.78); vig.addColorStop(0, 'rgba(26,14,52,0)'); vig.addColorStop(1, 'rgba(26,14,52,0.42)'); ctx.fillStyle = vig;
ctx.fillRect(0, 0, cam.w, cam.h); const dusk = ctx.createLinearGradient(0, 0, 0, cam.h); dusk.addColorStop(0, 'rgba(88,48,140,0.14)');
dusk.addColorStop(0.5, 'rgba(255,150,90,0.04)'); dusk.addColorStop(1, 'rgba(24,16,64,0.12)'); ctx.fillStyle = dusk; ctx.fillRect(0, 0, cam.w, cam.h);
drawBanner(ctx, st.banner, cam.w); void WORLD; // world bounds reserved for future edge treatment
}
