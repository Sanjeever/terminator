// Build-time data preparation.
// Compacts Natural Earth GeoJSON into a small atlas and curates the city list
// from GeoNames (cities15000). Generated files in src/data are committed so the
// app and its single-file build do not need network access at runtime.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rawDir = join(root, '.tmp', 'raw');
const outDir = join(root, 'src', 'data');
mkdirSync(rawDir, { recursive: true });
mkdirSync(outDir, { recursive: true });

const NE_BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';
const SOURCES = {
  land: { file: 'ne_50m_land.geojson', url: `${NE_BASE}/ne_50m_land.geojson` },
  lakes: { file: 'ne_50m_lakes.geojson', url: `${NE_BASE}/ne_50m_lakes.geojson` },
  borders: { file: 'ne_50m_admin_0_boundary_lines_land.geojson', url: `${NE_BASE}/ne_50m_admin_0_boundary_lines_land.geojson` },
  cities: { file: 'cities15000.txt', url: 'https://download.geonames.org/export/dump/cities15000.zip' },
};

async function ensureFile(name) {
  const { file, url } = SOURCES[name];
  const dest = join(rawDir, file);
  if (existsSync(dest)) return dest;
  console.log(`fetching ${name}…`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download ${name}: ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (name === 'cities') {
    const zip = join(rawDir, 'cities15000.zip');
    writeFileSync(zip, bytes);
    const ok = spawnSync('unzip', ['-o', '-q', zip, file, '-d', rawDir], { stdio: 'inherit' });
    if (ok.status !== 0) {
      throw new Error('Could not extract cities15000.zip. Install unzip or extract it manually into .tmp/raw.');
    }
  } else {
    writeFileSync(dest, bytes);
  }
  return dest;
}

await Promise.all(Object.keys(SOURCES).map(ensureFile));

const round = (v, digits = 3) => {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
};

function normLon(lon) {
  let x = lon;
  while (x > 180) x -= 360;
  while (x < -180) x += 360;
  return x;
}

function flattenRing(ring) {
  const out = [];
  let px = NaN;
  let py = NaN;
  for (const [rawLon, rawLat] of ring) {
    const x = round(normLon(rawLon));
    const y = round(rawLat);
    if (x === px && y === py) continue;
    out.push(x, y);
    px = x;
    py = y;
  }
  if (out.length >= 6) return out;
  return null;
}

function polygonsOf(geometry) {
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

function linesOf(geometry) {
  if (geometry.type === 'LineString') return [geometry.coordinates];
  if (geometry.type === 'MultiLineString') return geometry.coordinates;
  return [];
}

function ringSpan(flat) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < flat.length; i += 2) {
    if (flat[i] < minX) minX = flat[i];
    if (flat[i] > maxX) maxX = flat[i];
    if (flat[i + 1] < minY) minY = flat[i + 1];
    if (flat[i + 1] > maxY) maxY = flat[i + 1];
  }
  return [maxX - minX, maxY - minY];
}

function compactPolygons(name, minSpan) {
  const geo = JSON.parse(readFileSync(join(rawDir, SOURCES[name].file), 'utf8'));
  const polygons = [];
  let points = 0;
  for (const feature of geo.features) {
    for (const polygon of polygonsOf(feature.geometry)) {
      const rings = [];
      for (const ring of polygon) {
        const flat = flattenRing(ring);
        if (!flat) continue;
        const [w, h] = ringSpan(flat);
        if (rings.length === 0 && Math.max(w, h) < minSpan) break;
        rings.push(flat);
        points += flat.length / 2;
      }
      if (rings.length) polygons.push(rings);
    }
  }
  console.log(`${name}: ${polygons.length} polygons, ${points} points`);
  return polygons;
}

function compactBorders() {
  const geo = JSON.parse(readFileSync(join(rawDir, SOURCES.borders.file), 'utf8'));
  const lines = [];
  let points = 0;
  for (const feature of geo.features) {
    for (const line of linesOf(feature.geometry)) {
      const pts = [];
      let px = NaN;
      let py = NaN;
      for (const [rawLon, rawLat] of line) {
        const x = round(normLon(rawLon));
        const y = round(rawLat);
        if (x === px && y === py) continue;
        pts.push(x, y);
        px = x;
        py = y;
      }
      if (pts.length >= 4) {
        lines.push(pts);
        points += pts.length / 2;
      }
    }
  }
  console.log(`borders: ${lines.length} lines, ${points} points`);
  return lines;
}

// ---------- Atlas ----------
const land = compactPolygons('land', 0);
const lakes = compactPolygons('lakes', 0.55);
const borders = compactBorders();

// Serializer that keeps compact flat coordinate arrays on single lines.
function serializeAtlas() {
  const ring = (r) => `[${r.join(',')}]`;
  const poly = (p) => `[${p.map(ring).join(',')}]`;
  return (
    '{"land":[' + land.map(poly).join(',') + '],' +
    '"lakes":[' + lakes.map(poly).join(',') + '],' +
    '"borders":[' + borders.map(ring).join(',') + ']}'
  );
}
writeFileSync(join(outDir, 'atlas.json'), serializeAtlas());

// ---------- Cities ----------
const txt = readFileSync(join(rawDir, 'cities15000.txt'), 'utf8');
const rows = txt
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const f = line.split('\t');
    return {
      id: `g${f[0]}`,
      name: f[1],
      ascii: f[2],
      lat: Number(f[4]),
      lon: Number(f[5]),
      fcode: f[7],
      cc: f[8],
      pop: Number(f[14]) || 0,
      tz: f[17],
    };
  });
const byAscii = new Map();
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
for (const row of rows) {
  for (const key of [`${row.cc}|${fold(row.ascii)}`, `${row.cc}|${fold(row.name)}`]) {
    if (!byAscii.has(key)) byAscii.set(key, row);
  }
}

const DENY = new Set([
  'brooklyn', 'queens', 'manhattan', 'staten island', 'iztapalapa', 'caloocan',
  'pimpri-chinchwad', 'thane', 'soweto', 'tangerang', 'bekasi', 'depok',
  'new taipei city', 'quezon city', 'ecatepec de morelos', 'saint paul',
  'the bronx', 'west rand', 'east london', 'south tangerang', 'kallakurichi',
  'rasapudipalem', 'camayenne', 'al mawsil al jadidah', 'kakamega', 'bayan nur',
]);

const chosen = new Map();
const keyOf = (c) => `${c.cc}|${c.name.toLowerCase()}`;
function add(c) {
  if (!c) return false;
  const k = keyOf(c);
  if (chosen.has(k)) return false;
  chosen.set(k, c);
  return true;
}

// 1. Every national capital in the dataset.
const capitals = rows.filter((c) => c.fcode === 'PPLC').sort((a, b) => b.pop - a.pop);
for (const c of capitals) add(c);

// 2. Large cities that are not already represented.
const dense = rows
  .filter((c) => ['PPLC', 'PPLA', 'PPLA2', 'PPL'].includes(c.fcode))
  .filter((c) => !DENY.has(c.ascii.toLowerCase()))
  .sort((a, b) => b.pop - a.pop);
let extraCount = 0;
for (const c of dense) {
  if (extraCount >= 235) break;
  if (add(c)) extraCount++;
}

// 3. Places worth standing in: high latitudes, oceans, deserts, mountains.
const extras = [
  ['SJ', 'Longyearbyen'], ['NO', 'Tromsø'], ['NO', 'Bergen'], ['IS', 'Reykjavík'],
  ['GL', 'Nuuk'], ['AR', 'Ushuaia'], ['FK', 'Stanley'], ['AQ', 'McMurdo Station'],
  ['PF', 'Papeete'], ['ID', 'Pontianak'], ['BR', 'Macapá'], ['CN', 'Lhasa'],
  ['IN', 'Leh'], ['US', 'Anchorage'], ['US', 'Honolulu'], ['US', 'Fairbanks'],
  ['CA', 'Yellowknife'], ['CA', 'Iqaluit'], ['AU', 'Hobart'], ['AU', 'Darwin'],
  ['AU', 'Alice Springs'], ['NZ', 'Christchurch'], ['NZ', 'Auckland'],
  ['FJ', 'Suva'], ['PG', 'Port Moresby'], ['ZA', 'Cape Town'],
  ['US', 'San Francisco'], ['US', 'Seattle'], ['CA', 'Vancouver'], ['US', 'Boston'],
  ['US', 'Miami'], ['US', 'New Orleans'], ['US', 'Denver'], ['US', 'Las Vegas'],
  ['IT', 'Milan'], ['DE', 'Munich'], ['DE', 'Frankfurt am Main'], ['CH', 'Zürich'],
  ['CH', 'Geneva'], ['IT', 'Florence'], ['IT', 'Venice'], ['IT', 'Naples'],
  ['PT', 'Porto'], ['FR', 'Lyon'], ['FR', 'Marseille'], ['PL', 'Kraków'],
  ['SE', 'Gothenburg'], ['ES', 'Seville'], ['ES', 'Valencia'], ['JP', 'Nara'],
  ['JP', 'Naha'], ['TH', 'Chiang Mai'], ['VN', 'Da Nang'], ['VN', 'Huế'],
  ['EG', 'Luxor'], ['MA', 'Marrakesh'], ['KE', 'Mombasa'], ['TZ', 'Zanzibar'],
  ['IN', 'Varanasi'], ['IN', 'Kochi'], ['CN', 'Guilin'], ['ID', 'Denpasar'],
  ['MX', 'Cancún'], ['PE', 'Cusco'], ['CL', 'Valparaíso'], ['AR', 'Bariloche'],
  ['US', 'Sedona'], ['NO', 'Stavanger'],
];
const manual = [
  { id: 'x-barrow', name: 'Utqiaġvik', ascii: 'Utqiagvik', lat: 71.2906, lon: -156.7887, cc: 'US', pop: 4400, tz: 'America/Anchorage' },
  { id: 'x-iqaluit', name: 'Iqaluit', ascii: 'Iqaluit', lat: 63.7467, lon: -68.5170, cc: 'CA', pop: 7740, tz: 'America/Iqaluit' },
  { id: 'x-ayora', name: 'Puerto Ayora', ascii: 'Puerto Ayora', lat: -0.7434, lon: -90.3139, cc: 'EC', pop: 12000, tz: 'Pacific/Galapagos' },
  { id: 'x-nuuk', name: 'Nuuk', ascii: 'Nuuk', lat: 64.1835, lon: -51.7216, cc: 'GL', pop: 14798, tz: 'America/Nuuk' },
  { id: 'x-mcmurdo', name: 'McMurdo Station', ascii: 'McMurdo Station', lat: -77.8419, lon: 166.6863, cc: 'AQ', pop: 1200, tz: 'Antarctica/McMurdo' },
  { id: 'x-hangaroa', name: 'Hanga Roa', ascii: 'Hanga Roa', lat: -27.1547, lon: -109.4244, cc: 'CL', pop: 7750, tz: 'Pacific/Easter' },
  { id: 'x-funafuti', name: 'Funafuti', ascii: 'Funafuti', lat: -8.5243, lon: 179.1942, cc: 'TV', pop: 6320, tz: 'Pacific/Funafuti' },
  { id: 'x-palikir', name: 'Palikir', ascii: 'Palikir', lat: 6.9248, lon: 158.1611, cc: 'FM', pop: 7000, tz: 'Pacific/Pohnpei' },
  { id: 'x-majuro', name: 'Majuro', ascii: 'Majuro', lat: 7.0897, lon: 171.3803, cc: 'MH', pop: 30000, tz: 'Pacific/Majuro' },
  { id: 'x-yaren', name: 'Yaren', ascii: 'Yaren', lat: -0.5472, lon: 166.9208, cc: 'NR', pop: 1100, tz: 'Pacific/Nauru' },
  { id: 'x-ngerulmud', name: 'Ngerulmud', ascii: 'Ngerulmud', lat: 7.5006, lon: 134.6242, cc: 'PW', pop: 300, tz: 'Pacific/Palau' },
  { id: 'x-tarawa', name: 'South Tarawa', ascii: 'South Tarawa', lat: 1.3291, lon: 172.979, cc: 'KI', pop: 40311, tz: 'Pacific/Tarawa' },
];
const manualByKey = new Map(manual.map((c) => [`${c.cc}|${c.name.toLowerCase()}`, c]));
for (const [cc, name] of extras) {
  const c = byAscii.get(`${cc}|${fold(name)}`);
  if (c) add(c);
  else console.log(`extra not found in cities15000: ${name} (${cc})`);
}
for (const c of manual) add(c);

const cities = [...chosen.values()]
  .map((c) => ({
    id: c.id,
    name: c.name,
    cc: c.cc,
    lat: round(c.lat, 4),
    lon: round(c.lon, 4),
    tz: c.tz,
    pop: c.pop,
  }))
  .sort((a, b) => b.pop - a.pop);

writeFileSync(join(outDir, 'cities.json'), JSON.stringify(cities));
console.log(`cities: ${cities.length}`);
console.log('atlas bytes:', serializeAtlas().length, 'cities bytes:', JSON.stringify(cities).length);
