// Pelita Pasang — Tide Lanterns: the static world map.
// Pure data + logic, no DOM. Everything spatial lives here so the renderer,
// physics, AI and quest code all agree on where things are.
//
// Layout (world units, origin top-left, +y south):
//   NW mangrove swamp        NE lighthouse hill
//   SW stilt village  centre market     <- bay cuts in from the east edge
//   south pier & boats, then open sea along the whole south edge.
// The bay is the boat shortcut: sail east out of the bay, round the
// south-eastern headland, and you reach the south piers far faster than
// walking the coast path. At high tide the sea and bay both creep inland,
// drowning the low beach and the mangrove mudflats.

export const WORLD = { w: 3600, h: 2400 };

// ---------------------------------------------------------------- districts
export const DISTRICTS = [
  {
    id: 'village', name: 'Kampung Panggung', x: 120, y: 1220, w: 780, h: 680,
    color: '#c98f4e',
    blurb: 'Stilt houses over the tidal flats, drying nets and cooking smoke.',
  },
  {
    id: 'market', name: 'Pasar Pelita', x: 1330, y: 820, w: 820, h: 680,
    color: '#b5542f',
    blurb: 'Lantern-lit stalls around a stone plaza; the heart of the coast.',
  },
  {
    id: 'pier', name: 'Dermaga Selatan', x: 1020, y: 1720, w: 1380, h: 520,
    color: '#4e7d8c',
    blurb: 'Fishing piers, moored prahu boats and racks of salted fish.',
  },
  {
    id: 'mangrove', name: 'Hutan Bakau', x: 70, y: 70, w: 980, h: 820,
    color: '#3f6b3a',
    blurb: 'A drowned mangrove forest where the mud never quite dries.',
  },
  {
    id: 'lighthouse', name: 'Bukit Mercusuar', x: 2520, y: 70, w: 1010, h: 730,
    color: '#8c7a4e',
    blurb: 'Wind-scoured hill crowned by the old lighthouse and its shrine.',
  },
];

// ---------------------------------------------------------------- landmarks
export const LANDMARKS = [
  { id: 'lighthouse', name: 'Mercusuar Tua', x: 3220, y: 300, kind: 'lighthouse' },
  { id: 'market-arch', name: 'Gerbang Pasar', x: 1740, y: 860, kind: 'market-arch' },
  { id: 'big-banyan', name: 'Beringin Raksasa', x: 520, y: 1420, kind: 'big-banyan' },
  { id: 'main-pier', name: 'Dermaga Utama', x: 1685, y: 2050, kind: 'pier' },
  { id: 'windmill', name: 'Kincir Angin', x: 2380, y: 560, kind: 'windmill' },
  { id: 'shrine', name: 'Sanggar Pasang', x: 2980, y: 520, kind: 'shrine' },
  { id: 'watchtower', name: 'Menara Jaga', x: 1160, y: 1080, kind: 'watchtower' },
  { id: 'fish-racks', name: 'Jemuran Ikan', x: 2050, y: 1880, kind: 'fish-drying-racks' },
  { id: 'mangrove-shrine', name: 'Pohon Keramat', x: 470, y: 430, kind: 'shrine' },
  { id: 'village-well', name: 'Sumur Kampung', x: 700, y: 1600, kind: 'well' },
];

const LANDMARK_RADIUS = {
  lighthouse: 62, 'market-arch': 30, 'big-banyan': 58, pier: 26,
  windmill: 44, shrine: 34, watchtower: 38, 'fish-drying-racks': 40, well: 26,
};

// ------------------------------------------------------- quest lanterns (5)
// Two are guarded: the market lantern sits in the open plaza under watch,
// and the mangrove lantern is deep in the swamp where things nest.
export const LANTERNS = [
  { id: 'lantern-village', name: 'Pelita Beringin', x: 585, y: 1365, district: 'village', guarded: false },
  { id: 'lantern-market', name: 'Pelita Pasar', x: 1740, y: 1160, district: 'market', guarded: true },
  { id: 'lantern-pier', name: 'Pelita Dermaga', x: 1685, y: 2185, district: 'pier', guarded: false },
  { id: 'lantern-mangrove', name: 'Pelita Bakau', x: 505, y: 465, district: 'mangrove', guarded: true },
  { id: 'lantern-lighthouse', name: 'Pelita Mercusuar', x: 3220, y: 405, district: 'lighthouse', guarded: false },
];

// ------------------------------------------------------------------- piers
// boatX/boatY is where the moored boat floats, just off the deck end.
export const PIERS = [
  { id: 'pier-village', name: 'Dermaga Kampung', x: 550, y: 2060, boatX: 620, boatY: 2090 },
  { id: 'pier-central', name: 'Dermaga Utama', x: 1685, y: 2190, boatX: 1765, boatY: 2215 },
  { id: 'pier-bay', name: 'Dermaga Teluk', x: 3015, y: 985, boatX: 3095, boatY: 1040 },
];

// Wooden deck rectangles (x, y, w, h) — groundAt reports 'wood' on these
// even where they stand over water, so you can walk out to the boats.
const DECKS = [
  { x: 518, y: 1840, w: 64, h: 300 },   // village pier, reaching south
  { x: 1650, y: 1880, w: 70, h: 340 },  // central pier, reaching south
  { x: 2982, y: 825, w: 66, h: 210 },   // bay pier, reaching south into the bay
  { x: 1960, y: 1835, w: 190, h: 90 },  // fish-drying platform by the racks
];

export const SPAWN = { x: 640, y: 1520 }; // village lane, banyan in sight

// ------------------------------------------------- tide bells & kite spots
// One bell post per district: ring it (B) and the sea flips HIGH (flood
// the low roads, open the boat routes) or LOW (drain the bay, expose the
// sandbar causeways). Kite launches sit on the high points; landing rings
// are the safe places to come down across the bay and the coast.
export const TIDE_BELLS = [
  { id: 'bell-village', name: 'Lonceng Kampung', x: 610, y: 1615, district: 'village' },
  { id: 'bell-market', name: 'Lonceng Pasar', x: 1855, y: 1045, district: 'market' },
  { id: 'bell-pier', name: 'Lonceng Dermaga', x: 1775, y: 1975, district: 'pier' },
  { id: 'bell-mangrove', name: 'Lonceng Bakau', x: 575, y: 755, district: 'mangrove' },
  { id: 'bell-bay', name: 'Lonceng Teluk', x: 2820, y: 600, district: 'lighthouse' },
];

export const KITE_LAUNCHES = [
  { id: 'kite-lighthouse', name: 'Layangan Mercusuar', x: 3145, y: 475, angle: Math.PI * 0.62, alt: 175 },
  { id: 'kite-windmill', name: 'Layangan Kincir', x: 2380, y: 500, angle: Math.PI * 0.30, alt: 150 },
  { id: 'kite-watchtower', name: 'Layangan Menara Jaga', x: 1160, y: 1015, angle: Math.PI * 0.15, alt: 140 },
  { id: 'kite-mangrove', name: 'Layangan Pohon Keramat', x: 545, y: 385, angle: Math.PI * 0.35, alt: 135 },
];

export const KITE_LANDINGS = [
  { id: 'land-bay-pier', name: 'Mendarat Dermaga Teluk', x: 2940, y: 785, r: 105 },
  { id: 'land-market', name: 'Mendarat Pasar Pelita', x: 1740, y: 1275, r: 110 },
  { id: 'land-south-beach', name: 'Mendarat Pantai Selatan', x: 2080, y: 1860, r: 110 },
  { id: 'land-village', name: 'Mendarat Kampung', x: 760, y: 1520, r: 105 },
];

// Sandbar causeways: dry, walkable sand at LOW tide, drowned at HIGH.
// The bay bar joins the bay's north and south shores on foot; the south
// bar reaches out toward the offshore relics. Boats ground on them at
// low tide — that trade (walk vs sail) is the bell's whole point.
export const SANDBARS = [
  { id: 'sandbar-bay', name: 'Jembatan Pasir Teluk', x: 2650, y: 1075, rx: 245, ry: 190, threshold: 0.45 },
  { id: 'sandbar-south', name: 'Jembatan Pasir Selatan', x: 1180, y: 2135, rx: 300, ry: 95, threshold: 0.42 },
  { id: 'sandbar-east', name: 'Jembatan Pasir Timur', x: 3230, y: 1995, rx: 260, ry: 90, threshold: 0.42 },
];

// ------------------------------------------------------------------- paths
// The visible route network: dirt lanes linking districts, piers, lanterns.
export const PATHS = [
  // village -> market (past the watchtower)
  [{ x: 640, y: 1520 }, { x: 900, y: 1400 }, { x: 1160, y: 1130 },
   { x: 1420, y: 1180 }, { x: 1740, y: 1160 }],
  // market -> lighthouse hill, skirting north of the bay
  [{ x: 1740, y: 1160 }, { x: 1980, y: 920 }, { x: 2380, y: 620 },
   { x: 2750, y: 540 }, { x: 2980, y: 520 }, { x: 3220, y: 405 }],
  // market -> central pier
  [{ x: 1740, y: 1160 }, { x: 1720, y: 1450 }, { x: 1685, y: 1750 },
   { x: 1685, y: 2050 }, { x: 1685, y: 2185 }],
  // village -> village pier
  [{ x: 640, y: 1520 }, { x: 590, y: 1720 }, { x: 550, y: 1900 }, { x: 550, y: 2060 }],
  // coast path: village pier -> central pier along the beach
  [{ x: 550, y: 1900 }, { x: 950, y: 1880 }, { x: 1350, y: 1905 },
   { x: 1685, y: 1930 }],
  // village -> mangrove (boardwalk into the swamp)
  [{ x: 520, y: 1420 }, { x: 500, y: 1100 }, { x: 490, y: 760 }, { x: 505, y: 465 }],
  // mangrove -> market, the inland track
  [{ x: 505, y: 465 }, { x: 900, y: 520 }, { x: 1250, y: 700 },
   { x: 1520, y: 900 }, { x: 1740, y: 960 }],
  // lighthouse -> bay pier (down the hill to the boat shortcut)
  [{ x: 3220, y: 405 }, { x: 3120, y: 640 }, { x: 3015, y: 850 }, { x: 3015, y: 985 }],
  // market -> bay pier along the bay's north shore
  [{ x: 1980, y: 920 }, { x: 2350, y: 830 }, { x: 2720, y: 800 }, { x: 3015, y: 850 }],
  // central pier -> fish racks -> east beach
  [{ x: 1685, y: 1930 }, { x: 2050, y: 1880 }, { x: 2450, y: 1900 },
   { x: 2900, y: 1870 }, { x: 3300, y: 1900 }],
];

// ------------------------------------------------------------- water shapes
// South shoreline: a gentle wavy line. Land is north of it, sea south.
function shorelineY(x) {
  return 1990 + Math.sin(x * 0.0016) * 55 + Math.sin(x * 0.00043 + 1.7) * 70;
}

// The bay: a channel entering from the east edge, rounded at its west end.
// Returns signed distance-ish value: negative inside the water.
function bayDistance(x, y, tide) {
  const westEnd = 2450 - tide * 230;          // high tide pushes further west
  const halfWidth = 145 + tide * 135;          // ...and widens over the shore road
  const centreY = 1075 + Math.sin(x * 0.0011) * 40;
  if (x >= westEnd) return Math.abs(y - centreY) - halfWidth;
  const dx = x - westEnd, dy = y - centreY;   // rounded cap at the west end
  return Math.hypot(dx, dy) - halfWidth;
}

// How far inland the water reaches at a point, as a signed margin:
// negative = underwater. Tide 0..1 floods low ground first (beach, mud).
function waterMargin(x, y, tide) {
  const seaMargin = shorelineY(x) - tide * 190 - y; // + on land, - in sea
  const bayMargin = bayDistance(x, y, tide);
  return Math.min(seaMargin, bayMargin);
}

function inRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function districtAt(x, y) {
  for (const d of DISTRICTS) if (inRect(x, y, d)) return d;
  return null;
}

// Ground type under a point. tide is 0 (low) .. 1 (high).
export function groundAt(x, y, tide = 0) {
  const t = Math.max(0, Math.min(1, tide));
  for (const deck of DECKS) if (inRect(x, y, deck)) return 'wood';

  // Sandbars override the open water: exposed causeway at low tide,
  // drowned (and sailable) once the bell rings the sea back up.
  for (const s of SANDBARS) {
    const nx = (x - s.x) / s.rx, ny = (y - s.y) / s.ry;
    if (nx * nx + ny * ny <= 1) return t <= s.threshold ? 'sand' : 'water';
  }

  const margin = waterMargin(x, y, t);
  if (margin < 0) return 'water';

  const district = districtAt(x, y);
  if (district && district.id === 'market') return 'stone';   // paved plaza
  if (district && district.id === 'mangrove') return 'mud';    // swamp floor
  if (margin < 130) return 'sand';                             // beach band
  if (district && district.id === 'village' && margin < 320) return 'sand';
  if (y > 1620 && margin < 260) return 'sand';                 // south flats
  return 'grass';
}

export function isWater(x, y, tide = 0) {
  return groundAt(x, y, tide) === 'water';
}

// ------------------------------------------------------------ seeded random
// mulberry32: tiny deterministic PRNG so every player sees the same coast.
function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Distance from a point to the nearest path segment (props keep off lanes).
function distanceToPaths(x, y) {
  let best = Infinity;
  for (const line of PATHS) {
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i], b = line[i + 1];
      const vx = b.x - a.x, vy = b.y - a.y;
      const lenSq = vx * vx + vy * vy || 1;
      const u = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / lenSq));
      const dx = x - (a.x + u * vx), dy = y - (a.y + u * vy);
      best = Math.min(best, Math.hypot(dx, dy));
    }
  }
  return best;
}

function nearPoint(x, y, points, radius) {
  return points.some((p) => Math.hypot(x - p.x, y - p.y) < radius);
}

// -------------------------------------------------------------------- props
// ~430 decorative props, generated once at module load with a fixed seed.
// Each prop: {kind, x, y, s (scale), rot (radians), hue (0..360)}.
function generateProps() {
  const rand = makeRng(20261224);
  const props = [];
  const keepClear = [...LANDMARKS, ...LANTERNS, SPAWN, ...PIERS];

  // Try to place `count` props of `kind` inside a sampler's zone.
  // `accept(x, y)` adds zone rules (ground type, path clearance, ...).
  function scatter(kind, count, sample, accept, scale = [0.8, 1.25], hue = [0, 360]) {
    let placed = 0, tries = 0;
    while (placed < count && tries < count * 40) {
      tries++;
      const { x, y } = sample();
      if (x < 30 || y < 30 || x > WORLD.w - 30 || y > WORLD.h - 30) continue;
      if (!accept(x, y)) continue;
      props.push({
        kind, x: Math.round(x), y: Math.round(y),
        s: scale[0] + rand() * (scale[1] - scale[0]),
        rot: rand() * Math.PI * 2,
        hue: Math.round(hue[0] + rand() * (hue[1] - hue[0])),
      });
      placed++;
    }
  }

  const inDistrict = (id) => {
    const d = DISTRICTS.find((v) => v.id === id);
    return () => ({ x: d.x + rand() * d.w, y: d.y + rand() * d.h });
  };
  const dryAndClear = (clearance = 42) => (x, y) =>
    !isWater(x, y, 0.35) && distanceToPaths(x, y) > clearance &&
    !nearPoint(x, y, keepClear, 85);
  const onGround = (types, clearance) => (x, y) =>
    types.includes(groundAt(x, y, 0.2)) && dryAndClear(clearance)(x, y);

  // Stilt houses clustered in the village, a few along the pier road.
  scatter('house-stilt', 34, inDistrict('village'), onGround(['sand', 'grass'], 55),
    [0.9, 1.35], [18, 45]);
  scatter('house-stilt', 6,
    () => ({ x: 1150 + rand() * 1100, y: 1560 + rand() * 180 }),
    onGround(['grass', 'sand'], 55), [0.9, 1.2], [18, 45]);

  // Market stalls ring the plaza; crates and barrels pile up around them.
  scatter('stall', 30, inDistrict('market'), onGround(['stone'], 48),
    [0.85, 1.2], [0, 360]);
  scatter('crate', 30, inDistrict('market'), onGround(['stone'], 34),
    [0.7, 1.15], [25, 45]);
  scatter('barrel', 22, inDistrict('market'), onGround(['stone'], 34),
    [0.8, 1.1], [20, 40]);
  scatter('crate', 16, inDistrict('pier'), onGround(['sand', 'grass', 'wood'], 30),
    [0.7, 1.15], [25, 45]);
  scatter('barrel', 14, inDistrict('pier'), onGround(['sand', 'grass'], 30),
    [0.8, 1.1], [20, 40]);

  // Palms lean over the south beach and the bay shore.
  scatter('palm', 28,
    () => { const x = 80 + rand() * 3440; return { x, y: shorelineY(x) - 40 - rand() * 260 }; },
    onGround(['sand', 'grass'], 38), [0.85, 1.4], [95, 140]);
  scatter('palm', 14,
    () => ({ x: 2350 + rand() * 1200, y: 700 + rand() * 620 }),
    onGround(['grass', 'sand'], 38), [0.85, 1.3], [95, 140]);

  // Mangrove thicket: dense in the swamp, thinning along the bay's south bank.
  scatter('mangrove', 48, inDistrict('mangrove'), onGround(['mud'], 30),
    [0.8, 1.45], [105, 150]);
  scatter('mangrove', 16,
    () => ({ x: 2450 + rand() * 1100, y: 1260 + rand() * 200 }),
    onGround(['grass', 'sand', 'mud'], 34), [0.8, 1.3], [105, 150]);

  // Rocks on the lighthouse hill and scattered through the swamp.
  scatter('rock', 26, inDistrict('lighthouse'), onGround(['grass'], 36),
    [0.6, 1.6], [30, 55]);
  scatter('rock', 12, inDistrict('mangrove'), onGround(['mud'], 30),
    [0.5, 1.1], [90, 130]);

  // Grass tufts and flowers wherever the ground is green.
  scatter('grass-tuft', 46,
    () => ({ x: 60 + rand() * 3480, y: 60 + rand() * 1900 }),
    onGround(['grass'], 20), [0.7, 1.3], [85, 140]);
  scatter('flower', 26,
    () => ({ x: 60 + rand() * 3480, y: 60 + rand() * 1750 }),
    onGround(['grass'], 18), [0.7, 1.2], [0, 360]);

  // Fences mark village yards and the market edge.
  scatter('fence', 20, inDistrict('village'), onGround(['sand', 'grass'], 40),
    [0.9, 1.2], [25, 42]);
  scatter('fence', 10, inDistrict('market'), onGround(['stone', 'grass'], 40),
    [0.9, 1.2], [25, 42]);

  // Lamp posts line the lanes — sampled along path segments, offset aside.
  let lamps = 0, lampTries = 0;
  while (lamps < 26 && lampTries < 600) {
    lampTries++;
    const line = PATHS[Math.floor(rand() * PATHS.length)];
    const i = Math.floor(rand() * (line.length - 1));
    const a = line[i], b = line[i + 1], u = rand();
    const side = rand() < 0.5 ? -1 : 1;
    const vx = b.x - a.x, vy = b.y - a.y, len = Math.hypot(vx, vy) || 1;
    const x = a.x + u * vx + (-vy / len) * 34 * side;
    const y = a.y + u * vy + (vx / len) * 34 * side;
    if (isWater(x, y, 0.35) || nearPoint(x, y, keepClear, 70)) continue;
    props.push({
      kind: 'lamp-post', x: Math.round(x), y: Math.round(y),
      s: 0.95 + rand() * 0.15, rot: rand() * Math.PI * 2,
      hue: Math.round(38 + rand() * 14),
    });
    lamps++;
  }

  // Net racks along the pier shore; moored boats bobbing just offshore.
  scatter('net-rack', 14,
    () => ({ x: 1050 + rand() * 1500, y: 1740 + rand() * 180 }),
    onGround(['sand', 'grass'], 36), [0.85, 1.2], [30, 50]);
  scatter('boat-moored', 7,
    () => { const x = 300 + rand() * 3000; return { x, y: shorelineY(x) + 90 + rand() * 220 }; },
    (x, y) => isWater(x, y, 0) && !nearPoint(x, y, PIERS, 150),
    [0.85, 1.25], [0, 360]);
  scatter('boat-moored', 4,
    () => ({ x: 2620 + rand() * 900, y: 980 + rand() * 190 }),
    (x, y) => isWater(x, y, 0) && !nearPoint(x, y, PIERS, 170),
    [0.85, 1.2], [0, 360]);

  return props;
}

export const PROPS = generateProps();

// ---------------------------------------------------------------- colliders
// Solid circles for houses, stalls, trees, rocks and landmarks. Small props
// (crates, flowers, fences...) stay walk-through decoration.
const PROP_RADIUS = {
  'house-stilt': 36, stall: 27, palm: 11, mangrove: 13, rock: 17,
  'lamp-post': 6, 'net-rack': 20,
};

export const COLLIDERS = [
  ...PROPS
    .filter((p) => PROP_RADIUS[p.kind] !== undefined)
    .map((p) => ({ x: p.x, y: p.y, r: Math.round(PROP_RADIUS[p.kind] * p.s) })),
  ...LANDMARKS
    .filter((l) => l.kind !== 'pier') // you can walk the pier deck freely
    .map((l) => ({ x: l.x, y: l.y, r: LANDMARK_RADIUS[l.kind] || 30 })),
];
