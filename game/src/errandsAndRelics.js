// errandsAndRelics.js — Pelita Pasang: village errands, tide relics,
// sea currents and the sailing wind.
//
// The five lanterns are the spine of the game; this module is the flesh
// around them. Fisherfolk and stall-keepers always need something carried,
// gathered, visited, lit, splashed or sailed across the coast, and every
// tide leaves shells and older, stranger things along the shore and under
// the boats. Out on the water the bay breathes out to sea, the south
// current runs east, and a slow-turning wind rewards the sailor who reads
// it before setting a heading.
//
// Pure simulation + canvas drawing helpers: no DOM, no audio, no imports
// beyond the static world map, so it loads headless under node. The main
// loop wires it in with three calls per frame:
//   const events = updateErrands(errands, player, context);
//   const picked = collectRelicsNear(relics, player.inBoat ? boat : player);
//   const sea = applyCurrentsAndWind(boat, dt, time, tide);
// and draws with drawRelicMarkers / drawCurrentArrows /
// drawErrandsRelicsHud. Every mutating call returns small event objects
// ({type, ...}) so the caller can toast, chime or score without this
// module knowing anything about the UI.
import { WORLD, LANDMARKS, LANTERNS, PIERS, groundAt, isWater } from './worldMap.js';

// ------------------------------------------------------------------ helpers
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
function landmark(id) {
  return LANDMARKS.find((l) => l.id === id) || { x: WORLD.w / 2, y: WORLD.h / 2, name: id };
}
function lantern(id) {
  return LANTERNS.find((l) => l.id === id) || { x: WORLD.w / 2, y: WORLD.h / 2, name: id };
}
function pier(id) {
  return PIERS.find((p) => p.id === id) || { x: WORLD.w / 2, y: WORLD.h / 2, name: id };
}
function spotOf(ref) {
  // Errand endpoints are named after real places so the HUD can say
  // "antar ke Jemuran Ikan" instead of pointing at bare coordinates.
  if (ref.landmark) { const l = landmark(ref.landmark); return { x: l.x, y: l.y, name: l.name }; }
  if (ref.lantern) { const l = lantern(ref.lantern); return { x: l.x, y: l.y, name: l.name }; }
  if (ref.pier) { const p = pier(ref.pier); return { x: p.x, y: p.y, name: p.name }; }
  return { x: finite(ref.x, 0), y: finite(ref.y, 0), name: ref.name || 'Pantai Pasang' };
}

// ------------------------------------------------------------- errand kinds
// Eight verbs, one per way the player moves through the world:
// carrying on foot, gathering along the shore, visiting a landmark,
// lighting a quest lantern, throwing for a splash, and sailing a leg.
export const ERRAND_KINDS = Object.freeze({
  deliver: { verb: 'Antar', icon: '◈', blurb: 'Pick the parcel up, then carry it to its door.' },
  gather: { verb: 'Kumpulkan', icon: '◎', blurb: 'Gather shells and relics until the basket is full.' },
  visit: { verb: 'Kunjungi', icon: '✦', blurb: 'Walk there and see it with your own eyes.' },
  light: { verb: 'Nyalakan', icon: '✧', blurb: 'Light the named tide lantern.' },
  throw: { verb: 'Lempar', icon: '➶', blurb: 'Land a throw inside the marked ring.' },
  sail: { verb: 'Berlayar', icon: '⛵', blurb: 'Sail the leg by boat; walking does not count.' },
  bell: { verb: 'Dentangkan', icon: '🔔', blurb: 'Ring a tide bell and flip the sea HIGH or LOW.' },
  glide: { verb: 'Terbang', icon: '🪁', blurb: 'Glide a layangan kite from a high point to the landing ring.' },
});

// ------------------------------------------------------------ village errands
// Twenty-four errands threading every district: the stilt village, the
// market plaza, the south piers, the mangrove swamp and the lighthouse
// hill. Rewards are paid in koin pelita (coins) and kerang (shells);
// `radius` is how close counts as "there", tuned per place so a crowded
// plaza is forgiving and a splash ring is not.
export const VILLAGE_ERRANDS = Object.freeze([
  {
    id: 'errand-nets-to-racks', kind: 'deliver', district: 'pier',
    title: 'Jaring untuk Jemuran', giver: 'Pak Darma, nelayan',
    item: 'seikat jaring kering',
    from: { pier: 'pier-central' }, to: { landmark: 'fish-racks' },
    radius: 90, reward: { coins: 6, shells: 2 },
    hint: 'Ambil jaring di Dermaga Utama, antar ke Jemuran Ikan di timur.',
  },
  {
    id: 'errand-rice-to-well', kind: 'deliver', district: 'village',
    title: 'Beras ke Sumur Kampung', giver: 'Mak Sari',
    item: 'sekarung beras kecil',
    from: { landmark: 'big-banyan' }, to: { landmark: 'village-well' },
    radius: 80, reward: { coins: 5, shells: 1 },
    hint: 'Dari Beringin Raksasa jalan ke Sumur Kampung di tenggara kampung.',
  },
  {
    id: 'errand-lamp-oil-market', kind: 'deliver', district: 'market',
    title: 'Minyak Pelita Pasar', giver: 'Bu Ratna, penjaga pasar',
    item: 'sebotol minyak pelita',
    from: { landmark: 'market-arch' }, to: { lantern: 'lantern-market' },
    radius: 85, reward: { coins: 8, shells: 2 },
    hint: 'Bawa minyak dari Gerbang Pasar ke Pelita Pasar di tengah plaza.',
  },
  {
    id: 'errand-shells-for-stall', kind: 'gather', district: 'market',
    title: 'Kerang untuk Lapak', giver: 'Nia, penjual kerajinan',
    item: 'kerang pasang', need: 3,
    from: { landmark: 'market-arch' }, to: { landmark: 'market-arch' },
    radius: 95, reward: { coins: 10, shells: 0 },
    hint: 'Kumpulkan 3 kerang atau relik di pantai dan laut, lalu kembali ke Gerbang Pasar.',
  },
  {
    id: 'errand-visit-watchtower', kind: 'visit', district: 'market',
    title: 'Lihat dari Menara Jaga', giver: 'Pak Leman, penjaga jalan',
    to: { landmark: 'watchtower' },
    radius: 75, reward: { coins: 6, shells: 1 },
    hint: 'Naik jalan kampung–pasar sampai Menara Jaga, lihat teluk dari sana.',
  },
  {
    id: 'errand-visit-mangrove-shrine', kind: 'visit', district: 'mangrove',
    title: 'Salam ke Pohon Keramat', giver: 'Nenek Uti',
    to: { landmark: 'mangrove-shrine' },
    radius: 85, reward: { coins: 9, shells: 3 },
    hint: 'Susuri papan jalan ke utara sampai Pohon Keramat di Hutan Bakau.',
  },
  {
    id: 'errand-light-banyan', kind: 'light', district: 'village',
    title: 'Pelita di Bawah Beringin', giver: 'Mak Sari',
    to: { lantern: 'lantern-village' }, lanternId: 'lantern-village',
    radius: 90, reward: { coins: 8, shells: 2 },
    hint: 'Nyalakan Pelita Beringin di Kampung Panggung.',
  },
  {
    id: 'errand-light-mangrove', kind: 'light', district: 'mangrove',
    title: 'Cahaya di Bakau', giver: 'Nenek Uti',
    to: { lantern: 'lantern-mangrove' }, lanternId: 'lantern-mangrove',
    radius: 90, reward: { coins: 14, shells: 4 },
    hint: 'Pelita Bakau dijaga di rawa — dekati pelan-pelan, lempar untuk mengalihkan.',
  },
  {
    id: 'errand-light-lighthouse', kind: 'light', district: 'lighthouse',
    title: 'Pelita Mercusuar', giver: 'Pak Tua Mercusuar',
    to: { lantern: 'lantern-lighthouse' }, lanternId: 'lantern-lighthouse',
    radius: 90, reward: { coins: 14, shells: 4 },
    hint: 'Daki Bukit Mercusuar dan nyalakan pelita di kaki mercusuar.',
  },
  {
    id: 'errand-splash-well', kind: 'throw', district: 'village',
    title: 'Cipratan Sumur', giver: 'Anak-anak kampung',
    item: 'batu pipih', to: { x: 760, y: 1665, name: 'Kolam Sumur Kampung' },
    radius: 70, reward: { coins: 5, shells: 2 },
    hint: 'Lempar apa saja sampai mendarat di lingkaran kolam dekat Sumur Kampung.',
  },
  {
    id: 'errand-splash-bay', kind: 'throw', district: 'lighthouse',
    title: 'Tanda di Air Teluk', giver: 'Pak Tua Mercusuar',
    item: 'botol kosong', to: { x: 3120, y: 1080, name: 'Mulut Teluk' },
    radius: 95, reward: { coins: 9, shells: 3 },
    hint: 'Dari Dermaga Teluk, lempar ke lingkaran di air teluk — dengar cipratannya.',
  },
  {
    id: 'errand-sail-village-central', kind: 'sail', district: 'pier',
    title: 'Pelayaran Pagi', giver: 'Pak Darma, nelayan',
    from: { pier: 'pier-village' }, to: { pier: 'pier-central' },
    radius: 170, reward: { coins: 12, shells: 3 },
    hint: 'Berlayar dari Dermaga Kampung ke Dermaga Utama; arus selatan membantumu ke timur.',
  },
  {
    id: 'errand-sail-bay-shortcut', kind: 'sail', district: 'lighthouse',
    title: 'Jalan Pintas Teluk', giver: 'Bu Ratna, penjaga pasar',
    from: { pier: 'pier-bay' }, to: { pier: 'pier-central' },
    radius: 170, reward: { coins: 18, shells: 5 },
    hint: 'Keluar dari Dermaga Teluk, kelilingi tanjung tenggara, sandar di Dermaga Utama.',
  },
  {
    id: 'errand-herbs-to-shrine', kind: 'deliver', district: 'lighthouse',
    title: 'Daun Obat ke Sanggar', giver: 'Nenek Uti',
    item: 'seikat daun obat bakau',
    from: { landmark: 'mangrove-shrine' }, to: { landmark: 'shrine' },
    radius: 85, reward: { coins: 16, shells: 4 },
    hint: 'Ambil daun obat di Pohon Keramat, antar jauh ke Sanggar Pasang di bukit.',
  },
  {
    id: 'errand-visit-windmill', kind: 'visit', district: 'lighthouse',
    title: 'Angin di Kincir', giver: 'Pak Tua Mercusuar',
    to: { landmark: 'windmill' },
    radius: 85, reward: { coins: 8, shells: 2 },
    hint: 'Kunjungi Kincir Angin di jalan pasar–mercusuar dan rasakan anginnya.',
  },
  {
    id: 'errand-gather-relics', kind: 'gather', district: 'pier',
    title: 'Relik Pasang Surut', giver: 'Kolektor dermaga',
    item: 'relik pasang', need: 5,
    from: { pier: 'pier-central' }, to: { pier: 'pier-central' },
    radius: 110, reward: { coins: 22, shells: 0 },
    hint: 'Kumpulkan 5 kerang/relik di darat dan laut, serahkan di Dermaga Utama.',
  },
  {
    id: 'errand-bell-flood-bay', kind: 'bell', district: 'lighthouse', bellMode: 'high',
    title: 'Dentangkan Pasang Naik', giver: 'Pak Tua Mercusuar',
    to: { x: 2820, y: 600, name: 'Lonceng Teluk' },
    radius: 150, reward: { coins: 14, shells: 3 },
    hint: 'Tekan B di Lonceng Teluk: air naik, jalan rendah banjir, jalur perahu terbuka.',
  },
  {
    id: 'errand-bell-drain-sandbar', kind: 'bell', district: 'village', bellMode: 'low',
    title: 'Surutkan Air, Munculkan Pasir', giver: 'Mak Sari',
    to: { x: 610, y: 1615, name: 'Lonceng Kampung' },
    radius: 150, reward: { coins: 14, shells: 3 },
    hint: 'Tekan B di lonceng mana pun sampai TIDE LOW: jembatan pasir muncul untuk jalan kaki.',
  },
  {
    id: 'errand-glide-bay-landing', kind: 'glide', district: 'lighthouse',
    title: 'Layangan Menyeberangi Teluk', giver: 'Anak-anak kampung',
    to: { x: 2940, y: 785, name: 'Mendarat Dermaga Teluk' },
    radius: 105, reward: { coins: 18, shells: 4 },
    hint: 'Tekan G di Layangan Mercusuar, kemudikan WASD, mendarat di cincin Dermaga Teluk.',
  },
  {
    id: 'errand-glide-market-landing', kind: 'glide', district: 'market',
    title: 'Terbang ke Pasar Pelita', giver: 'Bu Ratna, penjaga pasar',
    to: { x: 1740, y: 1275, name: 'Mendarat Pasar Pelita' },
    radius: 110, reward: { coins: 16, shells: 4 },
    hint: 'Terbang dari Kincir Angin atau Menara Jaga, mendarat di cincin Pasar Pelita.',
  },
  {
    id: 'errand-visit-bay-sandbar', kind: 'visit', district: 'pier', onFootOnly: true,
    title: 'Jalan Kaki di Jembatan Pasir', giver: 'Kolektor dermaga',
    to: { x: 2650, y: 1075, name: 'Jembatan Pasir Teluk' },
    radius: 120, reward: { coins: 16, shells: 5 },
    hint: 'Surutkan air dengan lonceng (TIDE LOW), lalu jalan kaki menyeberangi pasir teluk.',
  },
  {
    id: 'errand-kite-string-windmill', kind: 'deliver', district: 'lighthouse',
    title: 'Benang Layangan ke Kincir', giver: 'Nia, penjual kerajinan',
    item: 'segulung benang layangan',
    from: { landmark: 'market-arch' }, to: { landmark: 'windmill' },
    radius: 90, reward: { coins: 12, shells: 3 },
    hint: 'Ambil benang di Gerbang Pasar, antar ke Kincir Angin — lalu terbang pulang dengan G.',
  },
  {
    id: 'errand-splash-sandbar', kind: 'throw', district: 'pier',
    title: 'Cipratan di Pasir Surut', giver: 'Anak-anak kampung',
    item: 'kerang pipih', to: { x: 1180, y: 2135, name: 'Jembatan Pasir Selatan' },
    radius: 95, reward: { coins: 10, shells: 4 },
    hint: 'Saat TIDE LOW, lempar ke lingkaran di jembatan pasir selatan.',
  },
  {
    id: 'errand-light-pier-lantern', kind: 'light', district: 'pier',
    title: 'Pelita di Ujung Dermaga', giver: 'Pak Darma, nelayan',
    to: { lantern: 'lantern-pier' }, lanternId: 'lantern-pier',
    radius: 90, reward: { coins: 12, shells: 3 },
    hint: 'Nyalakan Pelita Dermaga — banjir jalan pantai? Dentangkan lonceng atau berlayar.',
  },
].map((e) => Object.freeze({
  ...e,
  fromSpot: e.from ? spotOf(e.from) : null,
  toSpot: spotOf(e.to),
  targetName: spotOf(e.to).name,
})));

// Errand state: one errand is "pinned" (the HUD target) at a time, but
// progress is tracked for all of them, so wandering into a visit target
// or lighting a lantern early still counts when its turn comes.
export function createErrandState() {
  return {
    pinnedId: VILLAGE_ERRANDS[0].id,
    completedIds: [],
    carrying: null,        // errand id whose parcel is in hand
    gathered: {},          // errand id -> shells/relics counted toward it
    coins: 0,
    shells: 0,
    log: [],               // finished errand titles, newest last
  };
}

export function errandById(id) {
  return VILLAGE_ERRANDS.find((e) => e.id === id) || null;
}

export function activeErrand(state) {
  if (!state) return null;
  const pinned = errandById(state.pinnedId);
  if (pinned && !state.completedIds.includes(pinned.id)) return pinned;
  return VILLAGE_ERRANDS.find((e) => !state.completedIds.includes(e.id)) || null;
}

// Pin the next unfinished errand after `afterId` (wrapping), for a
// "next errand" key. Returns the newly pinned errand or null.
export function pinNextErrand(state, afterId) {
  if (!state) return null;
  const open = VILLAGE_ERRANDS.filter((e) => !state.completedIds.includes(e.id));
  if (!open.length) { state.pinnedId = null; return null; }
  const idx = open.findIndex((e) => e.id === (afterId || state.pinnedId));
  const next = open[(idx + 1) % open.length];
  state.pinnedId = next.id;
  return next;
}

// Where the player should head for an errand right now, plus a one-line
// objective. Deliveries point at the pickup until carried; gathers point
// home only once the basket is full.
export function errandObjective(state, errand) {
  if (!errand) return null;
  const done = state && state.completedIds.includes(errand.id);
  if (done) return { x: errand.toSpot.x, y: errand.toSpot.y, label: 'Selesai', done: true };
  if (errand.kind === 'deliver' && (!state || state.carrying !== errand.id)) {
    return {
      x: errand.fromSpot.x, y: errand.fromSpot.y, done: false,
      label: `Ambil ${errand.item} di ${errand.fromSpot.name}`,
    };
  }
  if (errand.kind === 'gather') {
    const have = (state && state.gathered[errand.id]) || 0;
    if (have < errand.need) {
      return {
        x: errand.toSpot.x, y: errand.toSpot.y, done: false,
        label: `Kumpulkan ${errand.item} (${have}/${errand.need})`,
      };
    }
    return {
      x: errand.toSpot.x, y: errand.toSpot.y, done: false,
      label: `Serahkan ke ${errand.giver} di ${errand.toSpot.name}`,
    };
  }
  if (errand.kind === 'bell') {
    return { x: errand.toSpot.x, y: errand.toSpot.y, done: false,
      label: `🔔 B di lonceng — jadikan TIDE ${errand.bellMode === 'high' ? 'HIGH 🌊' : 'LOW 🏝'}` };
  }
  if (errand.kind === 'glide') {
    return { x: errand.toSpot.x, y: errand.toSpot.y, done: false,
      label: `🪁 G dari tempat tinggi — mendarat di ${errand.targetName}` };
  }
  const verb = (ERRAND_KINDS[errand.kind] || {}).verb || 'Pergi ke';
  return {
    x: errand.toSpot.x, y: errand.toSpot.y, done: false,
    label: `${verb} ${errand.targetName}`,
  };
}

function completeErrand(state, errand, events) {
  state.completedIds.push(errand.id);
  state.coins += errand.reward.coins || 0;
  state.shells += errand.reward.shells || 0;
  if (state.carrying === errand.id) state.carrying = null;
  state.log.push(errand.title);
  events.push({
    type: 'errand-complete', errandId: errand.id, title: errand.title,
    giver: errand.giver, reward: { ...errand.reward },
    message: `${errand.title} selesai — terima kasih, kata ${errand.giver}.`,
  });
  if (state.pinnedId === errand.id) pinNextErrand(state, errand.id);
}

// Advance every open errand against the player's current situation.
// context: {
//   litLanternIds: iterable of lit lantern ids (for light errands),
//   throwLandings: [{x, y}] throws that landed this frame (throw errands),
//   relicsPicked: number picked up this frame (gather errands),
//   boat: the boat object, when sailing (sail errands check its position),
//   bellRings: [{mode}] tide-bell rings this frame (bell errands),
//   glideLandings: [{x, y}] kite landings this frame (glide errands),
// }
// Returns event objects: errand-pickup, errand-progress, errand-complete,
// errands-all-complete. Safe to call every frame with an empty context.
export function updateErrands(state, player, context = {}) {
  const events = [];
  if (!state || !player) return events;
  const ctx = context || {};
  const lit = new Set(ctx.litLanternIds || []);
  const landings = Array.isArray(ctx.throwLandings) ? ctx.throwLandings : [];
  const picked = Math.max(0, Math.floor(finite(ctx.relicsPicked, 0)));
  const boat = ctx.boat || null;
  const bellRings = Array.isArray(ctx.bellRings) ? ctx.bellRings : [];
  const glideLandings = Array.isArray(ctx.glideLandings) ? ctx.glideLandings : [];

  for (const errand of VILLAGE_ERRANDS) {
    if (state.completedIds.includes(errand.id)) continue;
    const nearTarget = distance(player.x, player.y, errand.toSpot.x, errand.toSpot.y) <= errand.radius;

    if (errand.kind === 'deliver') {
      if (state.carrying !== errand.id) {
        const nearPickup = distance(player.x, player.y, errand.fromSpot.x, errand.fromSpot.y) <= errand.radius;
        // Only one parcel in hand at a time keeps deliveries honest.
        if (nearPickup && !state.carrying) {
          state.carrying = errand.id;
          events.push({
            type: 'errand-pickup', errandId: errand.id, title: errand.title,
            message: `Mengambil ${errand.item} — antar ke ${errand.targetName}.`,
          });
        }
      } else if (nearTarget) {
        completeErrand(state, errand, events);
      }
    } else if (errand.kind === 'gather') {
      if (picked > 0) {
        const before = state.gathered[errand.id] || 0;
        state.gathered[errand.id] = Math.min(errand.need, before + picked);
        if (state.gathered[errand.id] !== before) {
          events.push({
            type: 'errand-progress', errandId: errand.id, title: errand.title,
            have: state.gathered[errand.id], need: errand.need,
            message: `${errand.title}: ${state.gathered[errand.id]}/${errand.need} terkumpul.`,
          });
        }
      }
      if ((state.gathered[errand.id] || 0) >= errand.need && nearTarget) {
        completeErrand(state, errand, events);
      }
    } else if (errand.kind === 'visit') {
      if (nearTarget && !(errand.onFootOnly && player.inBoat)) {
        completeErrand(state, errand, events);
      }
    } else if (errand.kind === 'bell') {
      if (bellRings.some((r) => r && r.mode === errand.bellMode)) {
        completeErrand(state, errand, events);
      }
    } else if (errand.kind === 'glide') {
      const landed = glideLandings.some(
        (p) => p && distance(p.x, p.y, errand.toSpot.x, errand.toSpot.y) <= errand.radius,
      );
      if (landed) completeErrand(state, errand, events);
    } else if (errand.kind === 'light') {
      if (lit.has(errand.lanternId)) completeErrand(state, errand, events);
    } else if (errand.kind === 'throw') {
      const landed = landings.some(
        (p) => p && distance(p.x, p.y, errand.toSpot.x, errand.toSpot.y) <= errand.radius,
      );
      if (landed) completeErrand(state, errand, events);
    } else if (errand.kind === 'sail') {
      // Must arrive by boat: the hull, not the swimmer, crosses the ring.
      const hull = boat && player.inBoat ? boat : null;
      if (hull && distance(hull.x, hull.y, errand.toSpot.x, errand.toSpot.y) <= errand.radius) {
        completeErrand(state, errand, events);
      }
    }
  }

  if (state.completedIds.length === VILLAGE_ERRANDS.length &&
      !state._allCompleteAnnounced) {
    state._allCompleteAnnounced = true;
    events.push({
      type: 'errands-all-complete',
      message: 'Semua titipan kampung selesai — pantai ini berutang padamu.',
    });
  }
  return events;
}

export function errandSummary(state) {
  const total = VILLAGE_ERRANDS.length;
  const done = state ? state.completedIds.length : 0;
  return {
    done, total,
    coins: state ? state.coins : 0,
    shells: state ? state.shells : 0,
    carrying: state && state.carrying ? errandById(state.carrying) : null,
    active: activeErrand(state),
  };
}

// ------------------------------------------------------------- tide relics
// Shells wash up on the sand and the mangrove mud; the good stuff — a
// brass compass, a pearl the size of a thumb, a bell from a wreck —
// rests under the sailing routes where only a boat can reach it. `sea`
// marks the ones that need the hull overhead; land ones sit beside
// paths, piers and landmarks so a walker following errands finds them.
export const TIDE_RELICS = Object.freeze([
  // Kampung Panggung & the village shore
  { id: 'relic-banyan-shell', name: 'Kerang Beringin', kind: 'shell', x: 470, y: 1505, sea: false, value: 1, district: 'village' },
  { id: 'relic-well-coin', name: 'Koin Sumur Tua', kind: 'coin', x: 735, y: 1560, sea: false, value: 3, district: 'village' },
  { id: 'relic-village-pier-shell', name: 'Kerang Dermaga Kampung', kind: 'shell', x: 585, y: 1985, sea: false, value: 1, district: 'village' },
  // Pasar Pelita plaza and lanes
  { id: 'relic-market-bead', name: 'Manik Pasar', kind: 'bead', x: 1590, y: 1010, sea: false, value: 2, district: 'market' },
  { id: 'relic-arch-shell', name: 'Kerang Gerbang', kind: 'shell', x: 1815, y: 925, sea: false, value: 1, district: 'market' },
  { id: 'relic-watchtower-key', name: 'Kunci Menara Jaga', kind: 'key', x: 1210, y: 1145, sea: false, value: 4, district: 'market' },
  // Hutan Bakau mud and boardwalk
  { id: 'relic-mangrove-pearl', name: 'Mutiara Bakau', kind: 'pearl', x: 560, y: 520, sea: false, value: 5, district: 'mangrove' },
  { id: 'relic-boardwalk-shell', name: 'Kerang Papan Jalan', kind: 'shell', x: 455, y: 905, sea: false, value: 1, district: 'mangrove' },
  { id: 'relic-mud-bottle', name: 'Botol Pesan Lumpur', kind: 'bottle', x: 820, y: 640, sea: false, value: 3, district: 'mangrove' },
  // Bukit Mercusuar hill, windmill and shrine
  { id: 'relic-windmill-feather', name: 'Bulu Kincir', kind: 'feather', x: 2330, y: 625, sea: false, value: 2, district: 'lighthouse' },
  { id: 'relic-shrine-bell', name: 'Lonceng Sanggar', kind: 'bell', x: 2925, y: 575, sea: false, value: 5, district: 'lighthouse' },
  { id: 'relic-lighthouse-lens', name: 'Pecahan Lensa Mercusuar', kind: 'lens', x: 3150, y: 470, sea: false, value: 6, district: 'lighthouse' },
  // Dermaga Selatan beach and fish racks
  { id: 'relic-racks-shell', name: 'Kerang Jemuran', kind: 'shell', x: 1985, y: 1945, sea: false, value: 1, district: 'pier' },
  { id: 'relic-east-beach-shell', name: 'Kerang Pantai Timur', kind: 'shell', x: 2890, y: 1825, sea: false, value: 1, district: 'pier' },
  { id: 'relic-coast-path-coin', name: 'Koin Jalan Pantai', kind: 'coin', x: 1120, y: 1845, sea: false, value: 3, district: 'pier' },
  // Open sea along the south sailing route (boat required)
  { id: 'relic-south-compass', name: 'Kompas Kuningan', kind: 'compass', x: 1180, y: 2240, sea: true, value: 8, district: 'pier' },
  { id: 'relic-deep-pearl', name: 'Mutiara Laut Dalam', kind: 'pearl', x: 2050, y: 2305, sea: true, value: 9, district: 'pier' },
  { id: 'relic-wreck-bell', name: 'Lonceng Kapal Karam', kind: 'bell', x: 2920, y: 2210, sea: true, value: 10, district: 'pier' },
  { id: 'relic-village-offshore-shell', name: 'Kerang Lepas Kampung', kind: 'shell', x: 420, y: 2180, sea: true, value: 2, district: 'village' },
  // The bay channel and its mouth (boat required)
  { id: 'relic-bay-pearl', name: 'Mutiara Teluk', kind: 'pearl', x: 2960, y: 1120, sea: true, value: 7, district: 'lighthouse' },
  { id: 'relic-bay-mouth-coin', name: 'Koin Mulut Teluk', kind: 'coin', x: 3320, y: 1090, sea: true, value: 6, district: 'lighthouse' },
  { id: 'relic-headland-shell', name: 'Kerang Tanjung', kind: 'shell', x: 3380, y: 2080, sea: true, value: 3, district: 'lighthouse' },
  // Sandbar relics: dry and walkable only while the bell holds TIDE LOW
  { id: 'relic-bay-sandbar-coin', name: 'Koin Jembatan Pasir', kind: 'coin', x: 2650, y: 1075, sea: false, value: 6, district: 'pier' },
  { id: 'relic-south-sandbar-shell', name: 'Kerang Pasir Selatan', kind: 'shell', x: 1180, y: 2135, sea: false, value: 3, district: 'pier' },
  { id: 'relic-east-sandbar-pearl', name: 'Mutiara Pasir Timur', kind: 'pearl', x: 3230, y: 1995, sea: false, value: 6, district: 'pier' },
  // Village, market, mangrove and hill corners the errands pass by
  { id: 'relic-stilt-house-bead', name: 'Manik Rumah Panggung', kind: 'bead', x: 330, y: 1700, sea: false, value: 2, district: 'village' },
  { id: 'relic-market-lane-coin', name: 'Koin Gang Pasar', kind: 'coin', x: 1960, y: 1330, sea: false, value: 3, district: 'market' },
  { id: 'relic-deep-mangrove-bell', name: 'Lonceng Kecil Bakau', kind: 'bell', x: 250, y: 300, sea: false, value: 5, district: 'mangrove' },
  { id: 'relic-kite-tail-feather', name: 'Bulu Ekor Layangan', kind: 'feather', x: 2520, y: 430, sea: false, value: 4, district: 'lighthouse' },
  // One more under the south sailing route
  { id: 'relic-southwest-pearl', name: 'Mutiara Barat Daya', kind: 'pearl', x: 700, y: 2320, sea: true, value: 7, district: 'village' },
].map((r) => Object.freeze(r)));

export const RELIC_PICKUP_RADIUS = 46;      // on foot, arm's reach and a step
export const RELIC_BOAT_PICKUP_RADIUS = 78; // hull overhead, net over the side

export function createRelicState() {
  return { collectedIds: [], shells: 0, value: 0, lastFound: null };
}

export function relicCounts(state) {
  const found = state ? state.collectedIds.length : 0;
  return {
    found,
    total: TIDE_RELICS.length,
    remaining: TIDE_RELICS.length - found,
    seaRemaining: TIDE_RELICS.filter(
      (r) => r.sea && !(state && state.collectedIds.includes(r.id)),
    ).length,
    value: state ? state.value : 0,
  };
}

// Pickup detection: pass the player on land, the boat at sea (or the
// player with inBoat set — either point works). Sea relics only count
// from the boat, land relics only on foot, so neither route is skippable.
// Returns one event per relic collected this call.
export function collectRelicsNear(state, point, options = {}) {
  const events = [];
  if (!state || !point) return events;
  const inBoat = !!(options.inBoat || point.inBoat);
  const radius = finite(options.radius, inBoat ? RELIC_BOAT_PICKUP_RADIUS : RELIC_PICKUP_RADIUS);
  for (const relic of TIDE_RELICS) {
    if (state.collectedIds.includes(relic.id)) continue;
    if (relic.sea !== inBoat) continue;
    if (distance(point.x, point.y, relic.x, relic.y) > radius) continue;
    state.collectedIds.push(relic.id);
    state.value += relic.value;
    if (relic.kind === 'shell') state.shells += 1;
    state.lastFound = relic.name;
    events.push({
      type: 'relic-collected', relicId: relic.id, name: relic.name,
      kind: relic.kind, value: relic.value, sea: relic.sea,
      message: `Menemukan ${relic.name} (+${relic.value}).`,
    });
  }
  return events;
}

// Nearest uncollected relic to a point, for a "glint on the horizon"
// hint. `sea` filters to boat-only or land-only; omit for either.
export function nearestRelic(state, point, sea) {
  if (!point) return null;
  let best = null;
  let bestDist = Infinity;
  for (const relic of TIDE_RELICS) {
    if (state && state.collectedIds.includes(relic.id)) continue;
    if (sea !== undefined && relic.sea !== sea) continue;
    const d = distance(point.x, point.y, relic.x, relic.y);
    if (d < bestDist) { bestDist = d; best = relic; }
  }
  return best ? { ...best, dist: Math.round(bestDist) } : null;
}

// ------------------------------------------------------- currents and wind
// Three named currents shape every sailing leg. The south current runs
// east along the open sea (the village-to-central-pier run is a gift,
// the return is work); the bay exhales eastward, stronger at high tide
// when the channel floods; and a slow eddy turns off the south-eastern
// headland, where the bay shortcut rounds the point. Strengths are in
// world units per second — a nudge against a 345 top speed, felt most
// when rowing slowly or holding station over a sea relic.
export const SEA_CURRENTS = Object.freeze([
  {
    id: 'current-south', name: 'Arus Selatan', kind: 'band',
    x: 0, y: 2060, w: WORLD.w, h: WORLD.h - 2060,
    vx: 42, vy: 0, tideBoost: 0.35,
    blurb: 'Eastward along the open sea; ride it to Dermaga Utama.',
  },
  {
    id: 'current-bay', name: 'Arus Keluar Teluk', kind: 'band',
    x: 2280, y: 850, w: WORLD.w - 2280, h: 450,
    vx: 55, vy: 6, tideBoost: 0.9,
    blurb: 'The bay breathing out to sea, strongest at high tide.',
  },
  {
    id: 'current-headland-eddy', name: 'Pusaran Tanjung', kind: 'eddy',
    x: 3260, y: 1560, r: 330, spin: 0.16, strength: 46, tideBoost: 0.25,
    blurb: 'A slow clockwise eddy off the south-eastern headland.',
  },
  {
    id: 'current-mangrove-creek', name: 'Arus Anak Bakau', kind: 'band',
    x: 0, y: 1900, w: 900, h: 500,
    vx: -18, vy: 22, tideBoost: 0.5,
    blurb: 'Mudflat water sliding south-west off the village shore.',
  },
].map((c) => Object.freeze(c)));

// The sailing wind: a steady trade wind that veers slowly through the
// day, so the fast heading home is never quite the fast heading out.
// Angle is where the wind blows TOWARD, in radians (0 = east, +y south,
// matching boat.angle). One full veer takes about four minutes.
export const SAILING_WIND = Object.freeze({
  baseAngle: -0.5,        // toward east-north-east at time zero
  veerRate: (Math.PI * 2) / 240,
  strength: 1,            // 0..1, scales every wind effect below
  tailwindBoost: 0.38,    // +38% drive with the wind astern
  headwindPenalty: 0.34,  // -34% drive beating straight into it
  beamBoost: 0.12,        // a reach across the wind still helps
});

export function windAt(time = 0) {
  const t = finite(time, 0);
  const angle = SAILING_WIND.baseAngle + t * SAILING_WIND.veerRate;
  // Gusts breathe on a slower cycle so speed is never perfectly flat.
  const gust = 0.82 + 0.18 * Math.sin(t * 0.11) * Math.sin(t * 0.043 + 1.3);
  return {
    angle,
    strength: SAILING_WIND.strength * gust,
    vx: Math.cos(angle),
    vy: Math.sin(angle),
    label: compassLabel(angle),
  };
}

export function compassLabel(angle) {
  const names = ['timur', 'tenggara', 'selatan', 'barat daya',
    'barat', 'barat laut', 'utara', 'timur laut'];
  const idx = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return names[idx];
}

// How much drive a heading gets from the wind: 1.38 running before it,
// ~1.12 on a beam reach, 0.66 beating into it. Multiply thrust or top
// speed by this; the curve is smooth so tacking feels continuous.
export function sailingWindFactor(heading, time = 0) {
  const wind = windAt(time);
  const align = Math.cos(angleDelta(wind.angle, finite(heading, 0))); // 1 astern, -1 ahead
  const s = wind.strength;
  if (align >= 0) {
    return 1 + s * (SAILING_WIND.beamBoost +
      (SAILING_WIND.tailwindBoost - SAILING_WIND.beamBoost) * align * align);
  }
  return 1 + s * (SAILING_WIND.beamBoost * (1 + align) +
    SAILING_WIND.headwindPenalty * align);
}

export function windFeelLabel(heading, time = 0) {
  const factor = sailingWindFactor(heading, time);
  if (factor >= 1.26) return 'angin buritan — laju!';
  if (factor >= 1.08) return 'angin samping — enak';
  if (factor >= 0.92) return 'angin lemah';
  return 'melawan angin — berat';
}

// Current velocity at a point. Bands fade at their edges, the eddy
// pushes tangentially, and everything strengthens a little at high
// tide. Returns {vx, vy, strength, name} — name of the strongest
// contributor, for the HUD ("Arus Selatan membawamu ke timur").
export function currentAt(x, y, tide = 0, time = 0) {
  const t = clamp(finite(tide, 0), 0, 1);
  let vx = 0;
  let vy = 0;
  let bestName = null;
  let bestMag = 0;
  for (const c of SEA_CURRENTS) {
    let cvx = 0;
    let cvy = 0;
    if (c.kind === 'band') {
      if (x < c.x || x > c.x + c.w || y < c.y || y > c.y + c.h) continue;
      // Feather the band edges so entering a current is a swell, not a step.
      const edge = Math.min(x - c.x, c.x + c.w - x, y - c.y, c.y + c.h - y);
      const fade = clamp(edge / 160, 0, 1);
      const scale = fade * (1 + c.tideBoost * t);
      cvx = c.vx * scale;
      cvy = c.vy * scale;
    } else if (c.kind === 'eddy') {
      const dx = x - c.x;
      const dy = y - c.y;
      const d = Math.hypot(dx, dy);
      if (d < 1 || d > c.r) continue;
      const ring = Math.sin((d / c.r) * Math.PI); // calm eye, calm rim
      const scale = (c.strength * ring * (1 + c.tideBoost * t)) / d;
      cvx = -dy * Math.sign(c.spin) * scale;
      cvy = dx * Math.sign(c.spin) * scale;
    }
    vx += cvx;
    vy += cvy;
    const mag = Math.hypot(cvx, cvy);
    if (mag > bestMag) { bestMag = mag; bestName = c.name; }
  }
  // A whisper of chop everywhere at sea keeps a becalmed boat honest.
  if (isWater(x, y, t)) {
    vx += Math.sin(finite(time, 0) * 0.5 + y * 0.004) * 3;
    vy += Math.cos(finite(time, 0) * 0.42 + x * 0.003) * 3;
  }
  return { vx, vy, strength: Math.hypot(vx, vy), name: bestMag > 4 ? bestName : null };
}

// One call for the boat update: currents carry the hull (velocity is
// eased toward the water's own motion, so a moored boat drifts and a
// fast boat is merely nudged), and the wind factor is returned for the
// caller to scale thrust/top-speed by. Mutates boat.vx/vy only, and
// only while the hull is actually afloat.
export function applyCurrentsAndWind(boat, dt, time = 0, tide = 0) {
  const wind = windAt(time);
  const idle = { wind, windFactor: 1, feel: 'di darat', current: null, drift: 0 };
  if (!boat || !Number.isFinite(boat.x) || !Number.isFinite(boat.y)) return idle;
  const heading = finite(boat.angle, Math.atan2(finite(boat.vy, 0), finite(boat.vx, 0)));
  const windFactor = sailingWindFactor(heading, time);
  if (!isWater(boat.x, boat.y, tide)) {
    return { wind, windFactor, feel: windFeelLabel(heading, time), current: null, drift: 0 };
  }
  const current = currentAt(boat.x, boat.y, tide, time);
  const step = clamp(finite(dt, 0), 0, 0.1);
  // Ease toward the current: full drift when still, a lean when fast.
  const grip = 1 - Math.exp(-0.55 * step);
  boat.vx = finite(boat.vx, 0) + (current.vx - finite(boat.vx, 0)) * grip * 0.35;
  boat.vy = finite(boat.vy, 0) + (current.vy - finite(boat.vy, 0)) * grip * 0.35;
  return {
    wind,
    windFactor,
    feel: windFeelLabel(heading, time),
    current,
    drift: Math.round(current.strength),
  };
}

// ------------------------------------------------------------ canvas drawing
// All drawing helpers take a 2d context and a camera {x, y} in world
// units; `view` is {w, h} of the canvas so off-screen work is skipped.
// They save/restore the context and never touch the DOM.
function inView(x, y, camera, view, pad = 90) {
  if (!view) return true;
  return x > camera.x - pad && x < camera.x + view.w + pad &&
    y > camera.y - pad && y < camera.y + view.h + pad;
}

const RELIC_GLYPHS = {
  shell: '◎', coin: '◉', bead: '●', key: '⚿', pearl: '○',
  bottle: '♒', feather: '❧', bell: '♪', lens: '◐', compass: '✛',
};

// Glinting markers over uncollected relics: a soft ring, a bobbing
// glyph, and — for sea relics — a faint anchor dot so sailors learn the
// difference at a glance. Collected relics vanish; the shore keeps no
// scoreboard of what is already in your pocket.
export function drawRelicMarkers(ctx, relicState, camera = { x: 0, y: 0 }, time = 0, view = null) {
  if (!ctx) return;
  const cam = camera || { x: 0, y: 0 };
  ctx.save();
  ctx.translate(-finite(cam.x, 0), -finite(cam.y, 0));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const relic of TIDE_RELICS) {
    if (relicState && relicState.collectedIds.includes(relic.id)) continue;
    if (!inView(relic.x, relic.y, cam, view)) continue;
    const bob = Math.sin(time * 2.1 + relic.x * 0.013 + relic.y * 0.017) * 3.5;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.6 + relic.x * 0.01);
    // Halo ring on the ground/water.
    ctx.beginPath();
    ctx.ellipse(relic.x, relic.y + 8, 17 + pulse * 4, 6.5 + pulse * 1.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = relic.sea ? 'rgba(120,220,235,0.20)' : 'rgba(255,214,130,0.24)';
    ctx.fill();
    ctx.strokeStyle = relic.sea ? 'rgba(160,235,245,0.55)' : 'rgba(255,225,160,0.6)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // The relic itself, glinting.
    ctx.font = '17px serif';
    ctx.fillStyle = 'rgba(40,26,10,0.55)';
    ctx.fillText(RELIC_GLYPHS[relic.kind] || '◎', relic.x + 1, relic.y + bob + 1);
    ctx.fillStyle = relic.sea ? '#c9f4fb' : '#ffe9b0';
    ctx.fillText(RELIC_GLYPHS[relic.kind] || '◎', relic.x, relic.y + bob);
    if (relic.sea) {
      ctx.font = '10px serif';
      ctx.fillStyle = 'rgba(200,240,250,0.8)';
      ctx.fillText('⚓', relic.x, relic.y + 20);
    }
  }
  ctx.restore();
}

// Drifting arrows on the water showing which way each current runs.
// Sampled on a coarse grid, only where the current is worth feeling,
// each arrow sliding along its own direction so the flow reads as
// motion rather than decoration.
export function drawCurrentArrows(ctx, camera = { x: 0, y: 0 }, time = 0, tide = 0, view = null) {
  if (!ctx) return;
  const cam = camera || { x: 0, y: 0 };
  const step = 230;
  const x0 = Math.floor(finite(cam.x, 0) / step) * step;
  const y0 = Math.floor(finite(cam.y, 0) / step) * step;
  const x1 = cam.x + (view ? view.w : WORLD.w);
  const y1 = cam.y + (view ? view.h : WORLD.h);
  ctx.save();
  ctx.translate(-finite(cam.x, 0), -finite(cam.y, 0));
  ctx.lineCap = 'round';
  for (let gx = x0; gx <= x1; gx += step) {
    for (let gy = y0; gy <= y1; gy += step) {
      // Deterministic jitter so the grid never looks like graph paper.
      const jx = gx + ((gx * 37 + gy * 17) % 90) - 45;
      const jy = gy + ((gx * 13 + gy * 41) % 90) - 45;
      if (!isWater(jx, jy, tide)) continue;
      const current = currentAt(jx, jy, tide, time);
      if (current.strength < 9) continue;
      const ang = Math.atan2(current.vy, current.vx);
      const len = 20 + Math.min(26, current.strength * 0.55);
      const slide = ((time * (14 + current.strength * 0.5) + gx + gy) % 46) - 23;
      const cx = jx + Math.cos(ang) * slide;
      const cy = jy + Math.sin(ang) * slide;
      const alpha = clamp(0.16 + current.strength / 130, 0.16, 0.5);
      ctx.strokeStyle = `rgba(190,240,250,${alpha.toFixed(3)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(ang) * len * 0.5, cy - Math.sin(ang) * len * 0.5);
      ctx.lineTo(cx + Math.cos(ang) * len * 0.5, cy + Math.sin(ang) * len * 0.5);
      ctx.stroke();
      // Arrowhead.
      ctx.beginPath();
      const hx = cx + Math.cos(ang) * len * 0.5;
      const hy = cy + Math.sin(ang) * len * 0.5;
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx - Math.cos(ang - 0.45) * 9, hy - Math.sin(ang - 0.45) * 9);
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx - Math.cos(ang + 0.45) * 9, hy - Math.sin(ang + 0.45) * 9);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// A pulsing ring + label over the pinned errand's current objective,
// so "antar ke Jemuran Ikan" has a place in the world, not just the HUD.
export function drawErrandTargetMarker(ctx, errandState, camera = { x: 0, y: 0 }, time = 0, view = null) {
  if (!ctx || !errandState) return;
  const errand = activeErrand(errandState);
  if (!errand) return;
  const objective = errandObjective(errandState, errand);
  if (!objective || objective.done) return;
  const cam = camera || { x: 0, y: 0 };
  if (!inView(objective.x, objective.y, cam, view, 160)) return;
  const pulse = 0.5 + 0.5 * Math.sin(time * 3);
  ctx.save();
  ctx.translate(-finite(cam.x, 0), -finite(cam.y, 0));
  ctx.beginPath();
  ctx.ellipse(objective.x, objective.y + 6, errand.radius * (0.82 + pulse * 0.18),
    errand.radius * 0.34 * (0.82 + pulse * 0.18), 0, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(255,196,92,${(0.45 + pulse * 0.4).toFixed(3)})`;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([9, 7]);
  ctx.lineDashOffset = -time * 26;
  ctx.stroke();
  ctx.setLineDash([]);
  const bobY = objective.y - 34 + Math.sin(time * 2.4) * 4;
  ctx.font = 'bold 19px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(40,26,10,0.6)';
  ctx.fillText('▼', objective.x + 1, bobY + 1);
  ctx.fillStyle = '#ffc45c';
  ctx.fillText('▼', objective.x, bobY);
  ctx.restore();
}

// Compact errands/relics HUD panel, drawn in screen space. Shows the
// pinned errand with its objective and reward, errand + relic tallies,
// coins/shells in pocket, and — while sailing — the wind and current
// reading, so the sea's rules are legible instead of mysterious.
// options: {x, y, w, sea} where sea is the applyCurrentsAndWind result.
export function drawErrandsRelicsHud(ctx, errandState, relicState, options = {}) {
  if (!ctx) return;
  const opts = options || {};
  const x = finite(opts.x, 14);
  const y = finite(opts.y, 14);
  const w = finite(opts.w, 300);
  const summary = errandSummary(errandState);
  const relics = relicCounts(relicState);
  const errand = summary.active;
  const objective = errand ? errandObjective(errandState, errand) : null;
  const sea = opts.sea || null;
  const lines = [];
  if (errand) {
    const kind = ERRAND_KINDS[errand.kind] || {};
    lines.push({ text: `${kind.icon || '◈'} ${errand.title}`, bold: true, color: '#ffe9b0' });
    lines.push({ text: objective ? objective.label : errand.hint, color: '#f3e6cf' });
    lines.push({
      text: `dari ${errand.giver} · hadiah ${errand.reward.coins} koin` +
        (errand.reward.shells ? ` + ${errand.reward.shells} kerang` : ''),
      color: '#cbb894',
    });
  } else {
    lines.push({ text: '✦ Semua titipan selesai', bold: true, color: '#ffe9b0' });
  }
  lines.push({
    text: `Titipan ${summary.done}/${summary.total} · Relik ${relics.found}/${relics.total}` +
      (relics.seaRemaining ? ` (${relics.seaRemaining} di laut)` : ''),
    color: '#d8e8dd',
  });
  lines.push({
    text: `Koin ${summary.coins} · Kerang ${summary.shells + (relicState ? relicState.shells : 0)}` +
      (summary.carrying ? ` · membawa ${summary.carrying.item || 'titipan'}` : ''),
    color: '#d8e8dd',
  });
  if (sea && sea.wind) {
    lines.push({
      text: `Angin ke ${sea.wind.label} · ${sea.feel}` +
        (sea.current && sea.current.name ? ` · ${sea.current.name}` : ''),
      color: '#bfe6f2',
    });
  }
  const lineH = 19;
  const h = 16 + lines.length * lineH;
  ctx.save();
  ctx.beginPath();
  const r = 12;
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = 'rgba(24,30,34,0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,140,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  lines.forEach((line, i) => {
    ctx.font = line.bold ? 'bold 15px sans-serif' : '13px sans-serif';
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, x + 14, y + 17 + i * lineH, w - 26);
  });
  ctx.restore();
  return { x, y, w, h };
}

// Ground truth check used by tests and the wiring code: every land
// relic must sit on dry ground at mid tide, every sea relic in water.
export function relicPlacementReport(tide = 0.35) {
  return TIDE_RELICS.map((relic) => ({
    id: relic.id,
    sea: relic.sea,
    ground: groundAt(relic.x, relic.y, tide),
    ok: relic.sea ? isWater(relic.x, relic.y, tide) : !isWater(relic.x, relic.y, tide),
  }));
}

export default {
  ERRAND_KINDS, VILLAGE_ERRANDS, TIDE_RELICS, SEA_CURRENTS, SAILING_WIND,
  createErrandState, createRelicState, activeErrand, pinNextErrand,
  errandObjective, updateErrands, errandSummary,
  collectRelicsNear, nearestRelic, relicCounts,
  windAt, sailingWindFactor, windFeelLabel, currentAt, applyCurrentsAndWind,
  drawRelicMarkers, drawCurrentArrows, drawErrandTargetMarker,
  drawErrandsRelicsHud, relicPlacementReport,
};
