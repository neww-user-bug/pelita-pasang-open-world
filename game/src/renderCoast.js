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
function hash(x, y) { let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); } function groundKind(x, y) { try { const g = groundAt(x, y);
if (typeof g === 'string') return g.toLowerCase(); if (g && typeof g === 'object') return String(g.type || g.kind || g.name || 'grass').toLowerCase();
if (typeof g === 'number') return ['water', 'sand', 'grass', 'wood', 'stone', 'mud'][g] || 'grass'; } catch (e) { /* fall through */ } return 'grass'; }
function label(ctx, text, x, y, size = 13, fill = '#fff3d6') { if (!text) return; ctx.font = `700 ${size}px system-ui, sans-serif`; ctx.textAlign = 'center';
ctx.textBaseline = 'middle'; ctx.lineWidth = Math.max(3, size / 3.5); ctx.strokeStyle = 'rgba(24,16,38,0.85)'; ctx.lineJoin = 'round'; ctx.strokeText(text, x, y);
ctx.fillStyle = fill; ctx.fillText(text, x, y); } function glow(ctx, x, y, r, inner = 'rgba(255,190,90,0.55)') { const g = ctx.createRadialGradient(x, y, 0, x, y, r);
g.addColorStop(0, inner); g.addColorStop(0.45, 'rgba(255,150,60,0.20)'); g.addColorStop(1, 'rgba(255,140,50,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
ctx.fill(); } function shadow(ctx, x, y, rx, ry = rx * 0.36, a = 0.30) { ctx.fillStyle = `rgba(18,12,34,${a})`; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
ctx.fill(); } function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
// ---------- terrain ----------
const TILE = 40; function drawTile(ctx, kind, x, y, time, tide) { const n = hash(x / TILE, y / TILE); const cx = x + TILE / 2, cy = y + TILE / 2;
if (kind.includes('water') || kind.includes('sea') || kind.includes('deep')) { const deep = kind.includes('deep'); const grad = ctx.createLinearGradient(x, y, x, y + TILE);
grad.addColorStop(0, deep ? '#14506e' : '#1b7f8c'); grad.addColorStop(1, deep ? '#0e3d5c' : '#146b7d'); ctx.fillStyle = grad; ctx.fillRect(x, y, TILE + 1, TILE + 1);
// Animated wave glints drifting with the tide.
ctx.strokeStyle = 'rgba(190,240,235,0.35)'; ctx.lineWidth = 2; ctx.lineCap = 'round'; for (let i = 0; i < 2; i++) {
const wy = y + 10 + i * 18 + Math.sin(time * 1.6 + x * 0.05 + i * 2.1) * 2.5; const wx = x + 6 + ((n * 17 + i * 13 + time * (6 + tide * 10)) % 20); ctx.beginPath();
ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 6, wy - 3, wx + 12, wy); ctx.stroke(); }
// Foam where water kisses land.
const dirs = [[TILE, 0], [-TILE, 0], [0, TILE], [0, -TILE]]; for (const [dx, dy] of dirs) { const g = groundKind(cx + dx, cy + dy);
if (!g.includes('water') && !g.includes('sea')) { ctx.strokeStyle = `rgba(255,250,235,${0.55 + 0.3 * Math.sin(time * 2.2 + x * 0.08 + y * 0.06)})`; ctx.lineWidth = 4;
ctx.beginPath(); if (dx > 0) { ctx.moveTo(x + TILE - 2, y); ctx.lineTo(x + TILE - 2, y + TILE); } if (dx < 0) { ctx.moveTo(x + 2, y); ctx.lineTo(x + 2, y + TILE); }
if (dy > 0) { ctx.moveTo(x, y + TILE - 2); ctx.lineTo(x + TILE, y + TILE - 2); } if (dy < 0) { ctx.moveTo(x, y + 2); ctx.lineTo(x + TILE, y + 2); } ctx.stroke(); } } return; }
if (kind.includes('sand') || kind.includes('beach')) { ctx.fillStyle = n > 0.5 ? '#eec98d' : '#e6bd7c'; ctx.fillRect(x, y, TILE + 1, TILE + 1);
ctx.fillStyle = 'rgba(190,140,80,0.5)'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x + 6 + hash(x + i, y) * 28, y + 6 + hash(x, y + i) * 28, 1.6, 0, TAU);
ctx.fill(); } return; } if (kind.includes('wood') || kind.includes('plank') || kind.includes('deck') || kind.includes('pier')) {
ctx.fillStyle = n > 0.5 ? '#9a6a42' : '#8d5f39'; ctx.fillRect(x, y, TILE + 1, TILE + 1); ctx.strokeStyle = 'rgba(70,42,22,0.65)'; ctx.lineWidth = 2;
for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x, y + i * 10); ctx.lineTo(x + TILE, y + i * 10); ctx.stroke(); } ctx.fillStyle = 'rgba(60,36,18,0.8)';
ctx.beginPath(); ctx.arc(x + 6, y + 5, 1.8, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(x + TILE - 6, y + TILE - 5, 1.8, 0, TAU); ctx.fill(); return; }
if (kind.includes('stone') || kind.includes('market') || kind.includes('tile') || kind.includes('cobble')) { ctx.fillStyle = n > 0.5 ? '#8f8aa3' : '#7f7a94';
ctx.fillRect(x, y, TILE + 1, TILE + 1); ctx.strokeStyle = 'rgba(52,46,72,0.55)'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4); ctx.beginPath();
ctx.moveTo(cx, y + 2); ctx.lineTo(cx, y + TILE - 2); ctx.moveTo(x + 2, cy); ctx.lineTo(x + TILE - 2, cy); ctx.stroke(); ctx.fillStyle = 'rgba(255,220,170,0.16)';
ctx.fillRect(x + 3, y + 3, TILE - 6, 7); return; } if (kind.includes('mud') || kind.includes('dirt') || kind.includes('path')) {
ctx.fillStyle = n > 0.5 ? '#7d5a40' : '#715035'; ctx.fillRect(x, y, TILE + 1, TILE + 1); ctx.fillStyle = 'rgba(90,120,130,0.35)'; ctx.beginPath();
ctx.ellipse(cx + (n - 0.5) * 14, cy + (hash(y, x) - 0.5) * 14, 8, 3.4, 0, 0, TAU); ctx.fill(); return; }
// Grass: two-tone checker with dusk-kissed blades.
const checker = ((x / TILE + y / TILE) % 2 + 2) % 2 === 0; ctx.fillStyle = checker ? '#4e9a52' : '#458c49'; if (n > 0.86) ctx.fillStyle = '#57a856';
ctx.fillRect(x, y, TILE + 1, TILE + 1); ctx.strokeStyle = 'rgba(30,90,40,0.55)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; for (let i = 0; i < 3; i++) {
const bx = x + 7 + hash(x + i * 3, y + i) * 26; const by = y + 10 + hash(x + i, y + i * 5) * 22; const sway = Math.sin(time * 1.8 + bx * 0.1) * 1.6; ctx.beginPath();
ctx.moveTo(bx, by); ctx.quadraticCurveTo(bx + sway, by - 5, bx + sway * 1.6, by - 8); ctx.stroke(); } } function drawTerrain(ctx, cam, time, tide) {
const x0 = Math.floor(cam.x / TILE) * TILE, y0 = Math.floor(cam.y / TILE) * TILE; for (let y = y0; y < cam.y + cam.h + TILE; y += TILE) {
for (let x = x0; x < cam.x + cam.w + TILE; x += TILE) { drawTile(ctx, groundKind(x + TILE / 2, y + TILE / 2), x, y, time, tide); } }
// Dusk gradient washing the whole view.
const g = ctx.createLinearGradient(cam.x, cam.y, cam.x, cam.y + cam.h); g.addColorStop(0, 'rgba(70,40,110,0.20)'); g.addColorStop(0.55, 'rgba(255,140,80,0.07)');
g.addColorStop(1, 'rgba(30,20,70,0.16)'); ctx.fillStyle = g; ctx.fillRect(cam.x, cam.y, cam.w, cam.h); }
// ---------- paths & route ----------
function polylineOf(p) { if (Array.isArray(p)) return p; if (p && Array.isArray(p.points)) return p.points; if (p && Array.isArray(p.pts)) return p.pts; return []; }
function strokePath(ctx, pts, width, style, dash) { if (pts.length < 2) return; ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
ctx.setLineDash(dash || []); ctx.beginPath(); ctx.moveTo(px(pts[0]), py(pts[0])); for (let i = 1; i < pts.length; i++) ctx.lineTo(px(pts[i]), py(pts[i])); ctx.stroke();
ctx.setLineDash([]); } function drawPaths(ctx) { for (const p of arr(PATHS)) { const pts = polylineOf(p); if (pts.length < 2) continue;
strokePath(ctx, pts, 34, 'rgba(150,105,62,0.55)'); strokePath(ctx, pts, 27, '#dcb87e'); strokePath(ctx, pts, 19, '#e8cb96');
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
shadow(ctx, 4, 3, 20); ctx.strokeStyle = '#8a5f3a'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(4, -26, 12, -46);
ctx.stroke(); ctx.strokeStyle = '#2f8f4e'; ctx.lineWidth = 4.5; for (let i = 0; i < 7; i++) {
const a = -Math.PI * 0.95 + i * (Math.PI * 0.95 / 6) + Math.sin(time * 1.3 + x) * 0.03; ctx.beginPath(); ctx.moveTo(12, -46);
ctx.quadraticCurveTo(12 + Math.cos(a) * 20, -46 + Math.sin(a) * 16 - 7, 12 + Math.cos(a) * 34, -46 + Math.sin(a) * 22 + 9); ctx.stroke(); } ctx.fillStyle = '#6d4a26';
ctx.beginPath(); ctx.arc(8, -42, 4.4, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(16, -41, 4, 0, TAU); ctx.fill();
} else if (k.includes('house') || k.includes('hut') || k.includes('stilt') || k.includes('home')) { shadow(ctx, 0, 6, 46, 12); ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 5;
for (const sx of [-30, -11, 11, 30]) { ctx.beginPath(); ctx.moveTo(sx, 8); ctx.lineTo(sx, -18); ctx.stroke(); }
ctx.fillStyle = ['#c98d5a', '#bd7f52', '#d29a66', '#c2845e'][v % 4]; rr(ctx, -40, -52, 80, 38, 3); ctx.fill(); ctx.strokeStyle = 'rgba(90,55,30,0.5)'; ctx.lineWidth = 2;
for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-40, -52 + i * 9.5); ctx.lineTo(40, -52 + i * 9.5); ctx.stroke(); }
// Roof: layered thatch in sunset rust.
ctx.fillStyle = ['#a34a3c', '#96503f', '#b05540', '#8f4a3a'][v % 4]; ctx.beginPath(); ctx.moveTo(-50, -50); ctx.lineTo(0, -84); ctx.lineTo(50, -50);
ctx.quadraticCurveTo(0, -40, -50, -50); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(70,30,24,0.45)'; ctx.lineWidth = 2.4;
ctx.beginPath(); ctx.moveTo(-34, -61); ctx.quadraticCurveTo(0, -53, 34, -61); ctx.stroke();
ctx.beginPath(); ctx.moveTo(-18, -72); ctx.quadraticCurveTo(0, -66, 18, -72); ctx.stroke();
// Door + glowing windows.
ctx.fillStyle = '#5e3c22'; rr(ctx, -9, -38, 18, 24, 6); ctx.fill(); for (const wx of [-28, 28]) { glow(ctx, wx, -36, 17, 'rgba(255,200,110,0.5)'); ctx.fillStyle = '#ffd98a';
rr(ctx, wx - 7, -43, 14, 14, 2); ctx.fill(); ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 2; ctx.strokeRect(wx - 7, -43, 14, 14); ctx.beginPath();
ctx.moveTo(wx, -43); ctx.lineTo(wx, -29); ctx.moveTo(wx - 7, -36); ctx.lineTo(wx + 7, -36); ctx.stroke(); }
// Porch lantern by the door.
glow(ctx, 16, -40, 13); ctx.fillStyle = '#ffca6a'; ctx.beginPath(); ctx.arc(16, -40, 3.6, 0, TAU); ctx.fill();
} else if (k.includes('stall') || k.includes('shop') || k.includes('stand')) { shadow(ctx, 0, 4, 38, 10); ctx.fillStyle = '#8a5f3a'; rr(ctx, -32, -26, 64, 28, 3); ctx.fill();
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
shadow(ctx, 0, 4, 26, 8, 0.22); ctx.strokeStyle = '#5e4230'; ctx.lineWidth = 4; ctx.lineCap = 'round'; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 11, 4);
ctx.quadraticCurveTo(i * 6, -14, i * 3, -30); ctx.stroke(); } ctx.fillStyle = '#2e7d46';
for (const [lx, ly, r] of [[-18, -42, 17], [14, -46, 19], [0, -58, 20], [-4, -38, 15]]) { ctx.beginPath(); ctx.arc(lx, ly, r, 0, TAU); ctx.fill(); } ctx.fillStyle = '#3f9e58';
for (const [lx, ly, r] of [[-10, -52, 12], [12, -56, 11]]) { ctx.beginPath(); ctx.arc(lx, ly, r, 0, TAU); ctx.fill(); } } else if (k.includes('flower')) {
const cols = ['#ff7eb0', '#ffd23e', '#ff8a4c', '#c39bff']; ctx.strokeStyle = '#2f7d3c'; ctx.lineWidth = 2; for (let i = 0; i < 5; i++) {
const fx = -12 + i * 6 + hash(x + i, y) * 4; const fy = -8 - hash(x, y + i) * 8; ctx.beginPath(); ctx.moveTo(fx, 0); ctx.lineTo(fx, fy); ctx.stroke();
ctx.fillStyle = cols[(i + v) % 4]; for (let j = 0; j < 5; j++) { const a = j / 5 * TAU; ctx.beginPath(); ctx.arc(fx + Math.cos(a) * 3.4, fy + Math.sin(a) * 3.4, 2.8, 0, TAU);
ctx.fill(); } ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, TAU); ctx.fill(); }
} else if (k.includes('grass') || k.includes('bush') || k.includes('tuft')) { ctx.strokeStyle = '#2f8f4e'; ctx.lineWidth = 3; ctx.lineCap = 'round';
for (let i = 0; i < 7; i++) { const bx = -13 + i * 4.4; const sway = Math.sin(time * 1.7 + x * 0.1 + i) * 2; ctx.beginPath(); ctx.moveTo(bx, 0);
ctx.quadraticCurveTo(bx + sway, -10, bx + sway * 1.8 + (i - 3) * 1.6, -16 - hash(x + i, y) * 7); ctx.stroke(); } } else if (k.includes('fence')) { ctx.fillStyle = '#8a5f3a';
for (const fx of [-22, 0, 22]) { rr(ctx, fx - 3.4, -24, 6.8, 26, 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(fx - 3.4, -24); ctx.lineTo(fx, -30); ctx.lineTo(fx + 3.4, -24);
ctx.closePath(); ctx.fill(); } ctx.fillStyle = '#a9744a'; rr(ctx, -27, -19, 54, 5, 2); ctx.fill(); rr(ctx, -27, -9, 54, 5, 2); ctx.fill(); } else if (k.includes('lamp')) {
shadow(ctx, 0, 2, 10); ctx.strokeStyle = '#3d3a4a'; ctx.lineWidth = 4.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -46); ctx.stroke();
glow(ctx, 0, -52, 34); ctx.fillStyle = '#ffd98a'; rr(ctx, -6, -60, 12, 15, 3); ctx.fill(); ctx.fillStyle = '#3d3a4a'; ctx.beginPath();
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
if (k.includes('lighthouse') || k.includes('light')) { shadow(ctx, 0, 6, 40, 12);
// Rotating beam first, behind the tower.
const a = time * 0.55; for (const s of [0, Math.PI]) { const ba = a + s; const grad = ctx.createLinearGradient(0, -150, Math.cos(ba) * 260, -150 + Math.sin(ba) * 260);
grad.addColorStop(0, 'rgba(255,230,160,0.40)'); grad.addColorStop(1, 'rgba(255,230,160,0)'); ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(0, -150);
ctx.lineTo(Math.cos(ba - 0.09) * 260, -150 + Math.sin(ba - 0.09) * 260); ctx.lineTo(Math.cos(ba + 0.09) * 260, -150 + Math.sin(ba + 0.09) * 260); ctx.closePath(); ctx.fill();
}
// Striped tapered tower.
for (let i = 0; i < 5; i++) { const yb = -i * 27, yt = -(i + 1) * 27; const wb = 30 - i * 3.2, wt = 30 - (i + 1) * 3.2; ctx.fillStyle = i % 2 ? '#e8546a' : '#fff3dc';
ctx.beginPath(); ctx.moveTo(-wb, yb); ctx.lineTo(wb, yb); ctx.lineTo(wt, yt); ctx.lineTo(-wt, yt); ctx.closePath(); ctx.fill(); } ctx.fillStyle = '#5e3c22';
rr(ctx, -8, -26, 16, 26, 7); ctx.fill(); ctx.fillStyle = '#3d3a4a'; rr(ctx, -24, -146, 48, 10, 3); ctx.fill(); glow(ctx, 0, -156, 58, 'rgba(255,225,150,0.65)');
ctx.fillStyle = '#ffe9a8'; rr(ctx, -13, -168, 26, 22, 3); ctx.fill(); ctx.strokeStyle = '#3d3a4a'; ctx.lineWidth = 3; ctx.strokeRect(-13, -168, 26, 22);
ctx.fillStyle = '#c23b4e'; ctx.beginPath(); ctx.moveTo(-19, -168); ctx.lineTo(0, -190); ctx.lineTo(19, -168); ctx.closePath(); ctx.fill(); ctx.restore();
label(ctx, name, x, y - 206, 15, '#ffe9a8'); return; } if (k.includes('arch') || k.includes('gate') || k.includes('market')) { shadow(ctx, 0, 5, 66, 12);
for (const sx of [-56, 56]) { ctx.fillStyle = '#8f8aa3'; rr(ctx, sx - 11, -92, 22, 94, 4); ctx.fill(); ctx.fillStyle = '#a7a2ba';
rr(ctx, sx - 14, -100, 28, 12, 3); ctx.fill(); glow(ctx, sx, -78, 24); ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(sx, -78, 5.4, 0, TAU); ctx.fill(); }
ctx.fillStyle = '#a34a3c'; ctx.beginPath(); ctx.moveTo(-78, -96); ctx.quadraticCurveTo(0, -128, 78, -96); ctx.lineTo(78, -82); ctx.quadraticCurveTo(0, -112, -78, -82);
ctx.closePath(); ctx.fill(); ctx.fillStyle = '#7c5830'; rr(ctx, -52, -116, 104, 26, 6); ctx.fill(); ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4;
rr(ctx, -52, -116, 104, 26, 6); ctx.stroke();
// Bunting strung under the arch.
const cols = ['#ff7eb0', '#ffd23e', '#2aa8a0', '#ff8a4c', '#c39bff']; for (let i = 0; i < 9; i++) { const t = i / 8; const bx = -48 + t * 96;
const by = -84 + Math.sin(t * Math.PI) * 13 + Math.sin(time * 2 + i) * 1.4; ctx.fillStyle = cols[i % 5]; ctx.beginPath();
ctx.moveTo(bx - 5, by); ctx.lineTo(bx + 5, by); ctx.lineTo(bx, by + 11); ctx.closePath(); ctx.fill(); } ctx.restore(); label(ctx, name, x, y - 103, 15, '#fff3d6'); return; }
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
ctx.beginPath(); ctx.arc(lx, ly, 4.4, 0, TAU); ctx.fill(); } ctx.restore(); label(ctx, name, x, y - 196, 15, '#d8f5c8'); return; }
if (k.includes('windmill') || k.includes('mill')) { shadow(ctx, 0, 6, 38, 11); ctx.fillStyle = '#e8dcc4'; ctx.beginPath();
ctx.moveTo(-30, 2); ctx.lineTo(30, 2); ctx.lineTo(17, -104); ctx.lineTo(-17, -104); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(160,130,95,0.5)'; ctx.beginPath();
ctx.moveTo(6, 2); ctx.lineTo(30, 2); ctx.lineTo(17, -104); ctx.lineTo(6, -104); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#5e3c22';
rr(ctx, -9, -30, 18, 32, 7); ctx.fill(); glow(ctx, 0, -62, 16); ctx.fillStyle = '#ffd98a'; rr(ctx, -7, -69, 14, 14, 2); ctx.fill(); ctx.fillStyle = '#a34a3c'; ctx.beginPath();
ctx.moveTo(-24, -102); ctx.lineTo(0, -130); ctx.lineTo(24, -102); ctx.closePath(); ctx.fill();
// Turning sails.
ctx.save(); ctx.translate(0, -112); ctx.rotate(time * 0.7); for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * Math.PI / 2); ctx.strokeStyle = '#7c5830';
ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -58); ctx.stroke(); ctx.fillStyle = 'rgba(255,243,220,0.94)'; ctx.beginPath();
ctx.moveTo(2, -56); ctx.lineTo(20, -50); ctx.lineTo(20, -18); ctx.lineTo(2, -14); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(124,88,48,0.6)'; ctx.lineWidth = 1.6;
ctx.stroke(); ctx.restore(); } ctx.fillStyle = '#5e3c22'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill(); ctx.restore(); ctx.restore();
label(ctx, name, x, y - 186, 15); return; } if (k.includes('shrine') || k.includes('temple') || k.includes('altar')) { shadow(ctx, 0, 5, 44, 11); ctx.fillStyle = '#8f8aa3';
rr(ctx, -42, -12, 84, 14, 3); ctx.fill(); rr(ctx, -34, -24, 68, 13, 3); ctx.fill(); ctx.fillStyle = '#c23b4e';
for (const sx of [-26, 26]) { rr(ctx, sx - 5, -76, 10, 54, 3); ctx.fill(); } ctx.beginPath(); ctx.moveTo(-46, -74); ctx.quadraticCurveTo(0, -96, 46, -74); ctx.lineTo(40, -64);
ctx.quadraticCurveTo(0, -84, -40, -64); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#8f2c3c'; rr(ctx, -34, -66, 68, 7, 3); ctx.fill();
// Inner glow + offerings.
glow(ctx, 0, -44, 34, 'rgba(255,210,130,0.6)'); ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(0, -46, 7, 0, TAU); ctx.fill(); ctx.fillStyle = '#ff8a4c';
for (const ox of [-16, 16]) { ctx.beginPath(); ctx.arc(ox, -28, 4.6, 0, TAU); ctx.fill(); }
// Incense smoke curls.
ctx.strokeStyle = 'rgba(240,240,255,0.5)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; for (let i = 0; i < 2; i++) { const sx = i ? 10 : -10; ctx.beginPath();
ctx.moveTo(sx, -30); ctx.bezierCurveTo(sx + Math.sin(time * 1.8 + i * 3) * 6, -46, sx - Math.sin(time * 1.5 + i) * 7, -60, sx + Math.sin(time * 1.2 + i * 2) * 9, -78);
ctx.stroke(); } ctx.restore(); label(ctx, name, x, y - 106, 15, '#ffd9c8'); return; } if (k.includes('watch') || k.includes('tower') || k.includes('lookout')) {
shadow(ctx, 0, 6, 36, 10); ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 6; ctx.lineCap = 'round'; for (const [bx, tx] of [[-30, -19], [30, 19], [-12, -8], [12, 8]]) {
ctx.beginPath(); ctx.moveTo(bx, 4); ctx.lineTo(tx, -96); ctx.stroke(); } ctx.lineWidth = 3.6; ctx.beginPath(); ctx.moveTo(-26, -34); ctx.lineTo(24, -66);
ctx.moveTo(26, -34); ctx.lineTo(-24, -66); ctx.stroke(); ctx.fillStyle = '#9a6a42'; rr(ctx, -32, -108, 64, 16, 3); ctx.fill(); ctx.fillStyle = '#b0814f';
for (let i = 0; i < 6; i++) rr(ctx, -32 + i * 11, -124, 7, 18, 2), ctx.fill(); ctx.strokeStyle = '#6b4527'; ctx.lineWidth = 4; for (const sx of [-28, 28]) {
ctx.beginPath(); ctx.moveTo(sx, -108); ctx.lineTo(sx, -140); ctx.stroke(); } ctx.fillStyle = '#96503f'; ctx.beginPath();
ctx.moveTo(-42, -138); ctx.lineTo(0, -166); ctx.lineTo(42, -138); ctx.quadraticCurveTo(0, -130, -42, -138); ctx.closePath(); ctx.fill(); glow(ctx, 0, -122, 26);
ctx.fillStyle = '#ffca6a'; ctx.beginPath(); ctx.arc(0, -122, 5, 0, TAU); ctx.fill(); ctx.restore(); label(ctx, name, x, y - 182, 15); return; }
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
if (lit) glow(ctx, lx, ly, 46 + Math.sin(time * 3.1 + x) * 4);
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
// ---------- main entry ----------
export function drawWorld(ctx, state) { const st = state || {}; const camIn = st.camera || {}; const cam = { x: num(camIn.x), y: num(camIn.y),
w: num(camIn.w, (ctx.canvas && ctx.canvas.width) || 960), h: num(camIn.h, (ctx.canvas && ctx.canvas.height) || 540), }; const time = num(st.time);
const tide = clamp(num(st.tide, 0.5), 0, 1); const rain = clamp(num(st.rain), 0, 1); const player = st.player || null; const boat = st.boat || null;
const target = st.target || null; const inView = (x, y, m = 90) => x > cam.x - m && x < cam.x + cam.w + m && y > cam.y - m && y < cam.y + cam.h + m;
ctx.save(); ctx.translate(-cam.x, -cam.y);
drawTerrain(ctx, cam, time, tide); drawPaths(ctx); drawRoute(ctx, arr(st.routePoints), time); for (const p of arr(PIERS)) {
if (inView(px(p) + num(p && p.w) / 2, py(p) + num(p && p.h) / 2, 260)) drawPierShape(ctx, p, time); } for (const d of arr(DISTRICTS)) {
if (inView(px(d), py(d), 320)) drawDistrictSign(ctx, d, time); }
// Y-sorted layer: props, landmarks, lanterns, dogs, boat, player.
const layer = []; for (const p of arr(PROPS)) if (inView(px(p), py(p), 130)) layer.push({ y: py(p), fn: () => drawProp(ctx, p, time) }); for (const lm of arr(LANDMARKS)) {
if (inView(px(lm), py(lm), 340)) layer.push({ y: py(lm), fn: () => drawLandmark(ctx, lm, time) }); } const lanterns = arr(LANTERNS); lanterns.forEach((l, i) => {
if (!inView(px(l), py(l), 130)) return; const isTarget = !!target && Math.hypot(px(l) - px(target), py(l) - py(target)) < 46;
layer.push({ y: py(l), fn: () => drawLantern(ctx, l, isLit(l, i, st.lanternsLit), time, isTarget) }); }); for (const dog of arr(st.dogs)) {
if (inView(px(dog), py(dog), 90)) layer.push({ y: py(dog), fn: () => drawDog(ctx, dog, time) }); } if (boat && inView(px(boat), py(boat), 180)) {
layer.push({ y: py(boat) + 8, fn: () => paintBoat(ctx, boat, time, player && player.inBoat ? player : null) }); } if (player && !player.inBoat) { layer.push({ y: py(player),
fn: () => drawCharacter(ctx, px(player), py(player), { dir: player.dir, moving: player.moving, running: player.running, throwKind: player.throwKind, time, }), }); }
layer.sort((a, b) => a.y - b.y); for (const item of layer) item.fn();
// NPC fishers (their own module owns their look).
try { drawFishers(ctx, arr(st.npcs), cam, time); } catch (e) { /* never break the frame */ }
for (const t of arr(st.throwables)) { if (inView(px(t), py(t), 90)) drawThrowable(ctx, t); }
// Target name floats above its lantern.
if (target && target.name && inView(px(target), py(target), 160)) { const bobY = Math.sin(time * 2.6) * 3;
label(ctx, target.name, px(target) + 13, py(target) - 88 + bobY, 16, '#ffe9a8'); }
// Current district whisper at the player's feet level of the world.
if (st.districtName && player) { label(ctx, st.districtName, px(player), py(player) + 34, 13, 'rgba(255,243,214,0.92)'); } ctx.restore();
// Screen-space weather + grade.
drawRain(ctx, cam.w, cam.h, rain, time); const vig = ctx.createRadialGradient(cam.w / 2, cam.h / 2, Math.min(cam.w, cam.h) * 0.42,
cam.w / 2, cam.h / 2, Math.max(cam.w, cam.h) * 0.78); vig.addColorStop(0, 'rgba(26,14,52,0)'); vig.addColorStop(1, 'rgba(26,14,52,0.42)'); ctx.fillStyle = vig;
ctx.fillRect(0, 0, cam.w, cam.h); const dusk = ctx.createLinearGradient(0, 0, 0, cam.h); dusk.addColorStop(0, 'rgba(88,48,140,0.14)');
dusk.addColorStop(0.5, 'rgba(255,150,90,0.04)'); dusk.addColorStop(1, 'rgba(24,16,64,0.12)'); ctx.fillStyle = dusk; ctx.fillRect(0, 0, cam.w, cam.h);
drawBanner(ctx, st.banner, cam.w); void WORLD; // world bounds reserved for future edge treatment
}
