// Pelita Pasang browser playtest + screenshot capture. Run: node playtest.mjs
import http from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.join(root, 'game');
const shotDir = path.join(root, 'screenshots');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };

const server = http.createServer(async (req, res) => {
  try {
    let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (rel === '/') rel = '/index.html';
    const file = path.join(gameDir, rel);
    if (!file.startsWith(gameDir)) throw new Error('escape');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const require = createRequire(import.meta.url);
const { chromium } = require('/opt/muse/assets/spaces/ts-runtime/dist/node_modules/playwright-core');
const exe = path.join(process.env.HOME,
  '.cache/ms-playwright/chromium_headless_shell-1148/chrome-linux/headless_shell');
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

await mkdir(shotDir, { recursive: true });
const names = ['1-village-route.jpg', '2-full-map.jpg', '3-boat-lighthouse.jpg', '4-guarded-lantern.jpg'];
const shots = [];
for (let n = 1; n <= 4; n++) {
  await page.goto(`${base}/?shot=${n}`, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  const file = path.join(shotDir, names[n - 1]);
  let size = Infinity;
  for (const quality of [78, 70, 60, 50, 40]) {
    await page.screenshot({ path: file, type: 'jpeg', quality });
    size = (await stat(file)).size;
    if (size <= 256 * 1024) break;
  }
  shots.push({ file: names[n - 1], bytes: size });
}

// normal mode: start, walk east, open map
await page.goto(`${base}/`, { waitUntil: 'load' });
await page.waitForTimeout(600);
const before = await page.evaluate(() => window.__pelita?.playerPos);
await page.keyboard.press('Enter');
await page.keyboard.press('b'); // ring village bell from spawn -> TIDE HIGH
await page.keyboard.down('d');
await page.waitForTimeout(600);
await page.keyboard.up('d');
const after = await page.evaluate(() => window.__pelita?.playerPos);
// v4: bell rung at spawn above; sea must now read HIGH
await page.waitForTimeout(400);
const bellState = await page.evaluate(() => window.__pelita?.state);
const buttons = await page.evaluate(() => ({
  bell: !!document.getElementById('btn-bell'),
  kite: !!document.getElementById('btn-kite'),
  tideHud: document.getElementById('hud-tide-text')?.textContent || '',
  taskSub: document.getElementById('hud-task-sub')?.textContent || '',
}));
await page.keyboard.press('m');
await page.waitForTimeout(300);
const mapVisible = await page.evaluate(() => {
  const el = document.getElementById('map-overlay');
  return !!el && !el.hidden && getComputedStyle(el).display !== 'none';
});

console.log(JSON.stringify({ errors, shots, bellState, buttons,
  moved: before && after ? Math.round(Math.hypot(after.x - before.x, after.y - before.y)) : null,
  before, after, mapVisible }, null, 1));
await browser.close();
server.close();
process.exit(errors.length || !mapVisible ||
  bellState?.tideMode !== 'high' || !buttons.bell || !buttons.kite ||
  !buttons.tideHud.includes('TIDE HIGH') ||
  !buttons.taskSub.includes('/24') || !buttons.taskSub.includes('/30') ? 1 : 0);
