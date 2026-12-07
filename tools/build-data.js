// build-data.js — از پوشه geojson یک فایل داده سبک می‌سازد (data/locations.js + locations.json)
// اجرا: node tools/build-data.js
const fs = require('fs');
const path = require('path');
const { parseMeta } = require('./city-meta.js');

const ROOT = path.resolve(__dirname, '..');
const GEO_DIR = path.join(ROOT, 'geojson');
const OUT_DIR = path.join(ROOT, 'data');

const meta = parseMeta();
const files = fs.readdirSync(GEO_DIR).filter((f) => f.toLowerCase().endsWith('.geojson')).sort();

const cities = [];
const points = [];
const warnings = [];
const seenKeys = new Set();

for (const file of files) {
  const base = path.basename(file, '.geojson');
  let gj;
  try {
    gj = JSON.parse(fs.readFileSync(path.join(GEO_DIR, file), 'utf8'));
  } catch (e) {
    warnings.push(`JSON نامعتبر یا غیرقابل خواندن: ${file} — ${e.message}`);
    continue;
  }
  const m = meta.get(base);
  if (!m) warnings.push(`شهر در city-meta یافت نشد: ${base}`);

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const provCount = {};
  let kept = 0;

  for (const feat of gj.features || []) {
    const g = feat.geometry || {};
    const p = feat.properties || {};
    if (g.type !== 'Point' || !Array.isArray(g.coordinates) || g.coordinates.length < 2) {
      warnings.push(`ویژگی بدون مختصات در ${base} رد شد`);
      continue;
    }
    const x = Math.round(g.coordinates[0] * 1e6) / 1e6;
    const y = Math.round(g.coordinates[1] * 1e6) / 1e6;
    if (!isFinite(x) || !isFinite(y)) continue;

    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;

    const prov = (p.province || '').trim();
    if (prov) provCount[prov] = (provCount[prov] || 0) + 1;

    // کلید پایدار برای ذخیره بازبینی‌ها
    let key = p.poi_id ? `${base}|${p.poi_id}` : `${base}|${y},${x}`;
    if (seenKeys.has(key)) key += `|#${seenKeys.size}`;
    seenKeys.add(key);

    const pt = { k: key, c: base, x, y };
    if (p.name) pt.n = String(p.name);
    if (p.address) pt.a = String(p.address);
    if (p.category_id) pt.g = String(p.category_id);
    if (p.category) pt.t = String(p.category);
    if (p.category_group) pt.cg = String(p.category_group);
    if (p.phone) pt.p = String(p.phone);
    if (p.website) pt.w = String(p.website);
    if (p.poi_id) pt.q = String(p.poi_id);
    if (p.rating != null) pt.r = p.rating;
    if (p.votes != null) pt.v = p.votes;
    points.push(pt);
    kept++;
  }

  let prov = '';
  let best = 0;
  for (const k of Object.keys(provCount)) {
    if (provCount[k] > best) { best = provCount[k]; prov = k; }
  }

  cities.push({
    b: base,
    fa: m ? m.fa : base.replace(/_/g, ' '),
    en: gj.name || base,
    pop: m ? m.pop : 0,
    prov,
    n: kept,
    cx: kept ? Math.round(((minX + maxX) / 2) * 1e6) / 1e6 : 0,
    cy: kept ? Math.round(((minY + maxY) / 2) * 1e6) / 1e6 : 0,
    bbox: kept ? [minX, minY, maxX, maxY] : null,
    sp: base.startsWith('_') || base === 'مازندران' ? 1 : 0,
  });
}

// ترتیب پیش‌فرض: شهرهای بزرگ اول، فایل‌های خاص در انتها
cities.sort((a, b) => (a.sp - b.sp) || (b.pop - a.pop) || (b.n - a.n));

// بازسازی اشاره‌گر شهر هر نقطه پس از مرتب‌سازی
const idxMap = new Map();
cities.forEach((c, i) => idxMap.set(c.b, i));
for (const pt of points) pt.c = idxMap.get(pt.c);

const out = {
  generated: new Date().toISOString(),
  source: 'geojson/ (neshan.org + geoBoundaries.org)',
  totalCities: cities.length,
  totalPoints: points.length,
  cities,
  points,
};

fs.mkdirSync(OUT_DIR, { recursive: true });
const json = JSON.stringify(out);
fs.writeFileSync(path.join(OUT_DIR, 'locations.json'), json, 'utf8');
fs.writeFileSync(
  path.join(OUT_DIR, 'locations.js'),
  '/* ساخته‌شده با tools/build-data.js — ویرایش نکنید */\nwindow.SCOUT_DATA = ' + json + ';\n',
  'utf8'
);

console.log(`شهرها: ${cities.length}`);
console.log(`نقاط: ${points.length}`);
console.log(`حجم locations.js: ${(Buffer.byteLength(json) / 1024 / 1024).toFixed(2)} MB`);
if (warnings.length) {
  console.log(`\nهشدارها (${warnings.length}):`);
  for (const w of warnings.slice(0, 20)) console.log('  - ' + w);
}
