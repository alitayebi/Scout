/* ============================================================
   اسکات مکان‌ها — بازبینی سریع مکان‌ها روی ماهواره و نقشه
   ============================================================ */
(function () {
  'use strict';

  const D = window.SCOUT_DATA;
  const $ = (id) => document.getElementById(id);

  if (!D || !D.points) {
    document.body.innerHTML = '<div style="padding:40px;font-size:18px">فایل داده پیدا نشد. ابتدا <code>node tools/build-data.js</code> را اجرا کنید.</div>';
    return;
  }

  /* ---------------- ذخیره‌سازی ---------------- */
  const LS_REVIEWS = 'scout.reviews.v1';
  const LS_UI = 'scout.ui.v1';

  function loadJSON(key, fallback) {
    try {
      const s = localStorage.getItem(key);
      return s ? JSON.parse(s) : fallback;
    } catch (e) { return fallback; }
  }

  const reviews = loadJSON(LS_REVIEWS, {});
  const uiState = loadJSON(LS_UI, {});

  const settings = {
    autoAdvance: uiState.autoAdvance !== false,
    autoCity: uiState.autoCity !== false,
    zoom: uiState.zoom || 17,
    sort: uiState.sort || 'pop',
    statusFilter: uiState.statusFilter || 'all',
    autoSync: uiState.autoSync !== false,
    author: uiState.author || '',
    syncInterval: uiState.syncInterval || 30,
    gistPublic: uiState.gistPublic !== false,
  };

  let saveTimer = null;
  let saveFlash = false;
  function saveAll(flash) {
    // throttle: نوشتن حداکثر ۳۵۰ میلی‌ثانیه بعد — بدون تعویق مداوم
    if (flash) saveFlash = true;
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
      saveTimer = null;
      try {
        localStorage.setItem(LS_REVIEWS, JSON.stringify(reviews));
        uiState.autoAdvance = settings.autoAdvance;
        uiState.autoCity = settings.autoCity;
        uiState.zoom = settings.zoom;
        uiState.sort = settings.sort;
        uiState.statusFilter = settings.statusFilter;
        uiState.autoSync = settings.autoSync;
        uiState.author = settings.author;
        uiState.syncInterval = settings.syncInterval;
        uiState.gistPublic = settings.gistPublic;
        uiState.lastCity = D.cities[state.cityIdx] ? D.cities[state.cityIdx].b : null;
        uiState.lastKey = currentPoint() ? currentPoint().k : null;
        localStorage.setItem(LS_UI, JSON.stringify(uiState));
        if (saveFlash) flashSaved();
        saveFlash = false;
      } catch (e) { /* حافظه پر است */ }
    }, 350);
  }

  function flashSaved() {
    const el = $('savedHint');
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 700);
  }

  /* ---------------- وضعیت ---------------- */
  const state = {
    order: [],        // ترتیب نمایش شهرها (اندیس شهرها)
    cityIdx: 0,
    filtered: [],     // اندیس نقاطِ منطبق با فیلتر، در شهر جاری
    pos: 0,           // موقعیت در filtered
    undoStack: [],
  };

  // اندیس نقاط هر شهر
  const cityPointIdx = D.cities.map(() => []);
  D.points.forEach((p, i) => cityPointIdx[p.c].push(i));

  /* ---------------- کمکی‌ها ---------------- */
  function faNum(n) {
    try { return Number(n).toLocaleString('fa-IR'); } catch (e) { return String(n); }
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function currentPoint() { return D.points[state.filtered[state.pos]] || null; }
  function reviewOf(key) { return reviews[key] || null; }
  function verdictOf(key) { const r = reviews[key]; return r && r.v ? r.v : null; }

  const STATUS_LABEL = { all: 'همه', todo: 'انجام‌نشده', good: 'خوب', maybe: 'شاید', bad: 'بد' };
  const VERDICT_LABEL = { good: 'خوب', maybe: 'شاید', bad: 'بد' };

  /* ---------------- نقشه ---------------- */
  const ATTR_ESRI = 'نقشه: &copy; Esri — Maxar, Earthstar Geographics';
  const ATTR_OSM = 'نقشه: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  const ATTR_GOOGLE = 'تصاویر: Google';
  const ATTR_BING = 'تصاویر: Bing / Microsoft';

  function tile(url, opts) { return L.tileLayer(url, opts || {}); }

  // کلید چهارگوش برای کاشی‌های Bing
  function quadkey(x, y, z) {
    let q = '';
    for (let i = z; i > 0; i--) {
      let d = 0;
      const mask = 1 << (i - 1);
      if ((x & mask) !== 0) d += 1;
      if ((y & mask) !== 0) d += 2;
      q += String(d);
    }
    return q;
  }

  const layers = {
    google_sat: tile('https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}', { subdomains: ['mt0', 'mt1', 'mt2', 'mt3'], maxZoom: 20, attribution: ATTR_GOOGLE }),
    google_hyb: tile('https://{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', { subdomains: ['mt0', 'mt1', 'mt2', 'mt3'], maxZoom: 20, attribution: ATTR_GOOGLE }),
    bing: L.tileLayer('', {
      subdomains: ['t0', 't1', 't2', 't3'],
      maxZoom: 19,
      attribution: ATTR_BING,
    }),
    esri: tile('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: ATTR_ESRI }),
    esri_topo: tile('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: ATTR_ESRI }),
    osm_de: tile('https://tile.openstreetmap.de/{z}/{x}/{y}.png', { maxZoom: 18, attribution: ATTR_OSM }),
    osm_hot: tile('https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png', { maxZoom: 19, subdomains: 'abc', attribution: ATTR_OSM + ' — HOT' }),
    topo: tile('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', { maxZoom: 17, subdomains: 'abc', attribution: ATTR_OSM + ' — OpenTopoMap' }),
    osm_org: tile('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: ATTR_OSM }),
    esri_street: tile('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: ATTR_ESRI }),
  };
  layers.bing.getTileUrl = function (coords) {
    return 'https://ecn.' + this._getSubdomain(coords) + '.tiles.virtualearth.net/tiles/a' +
      quadkey(coords.x, coords.y, coords.z) + '.jpeg?g=1';
  };

  // خانواده‌ی هر لایه: ماهواره‌ای یا نقشه (برای جابه‌جایی با Space)
  const layerFamily = {
    google_sat: 'sat', google_hyb: 'sat', bing: 'sat', esri: 'sat',
    esri_topo: 'map', osm_de: 'map', osm_hot: 'map', topo: 'map', osm_org: 'map', esri_street: 'map',
  };

  const map = L.map('mapMain', { zoomControl: true, attributionControl: true, keyboard: false, zoomSnap: 0.5 });
  let curLayerKey = 'google_sat';
  let baseLayer = layers[curLayerKey].addTo(map);
  const lastOfFamily = { sat: 'google_sat', map: 'osm_de' };

  function setBaseLayer(key) {
    if (!layers[key]) return;
    map.removeLayer(baseLayer);
    curLayerKey = key;
    baseLayer = layers[key].addTo(map);
    lastOfFamily[layerFamily[key]] = key;
    if ($('mapLayer')) $('mapLayer').value = key;
    if ($('mapLabel')) $('mapLabel').textContent = layerFamily[key] === 'sat' ? '🛰️ ماهواره' : '🗺️ نقشه';
  }

  // Space: جابه‌جایی ماهواره ↔ نقشه
  function toggleSatMap() {
    const target = layerFamily[curLayerKey] === 'sat' ? lastOfFamily.map : lastOfFamily.sat;
    setBaseLayer(target);
    showToast(layerFamily[target] === 'sat' ? '🛰️ ماهواره' : '🗺️ نقشه');
  }

  // جابه‌جایی سریع ماهواره با/بدون برچسب (Google sat ↔ hybrid)
  function toggleLabels() {
    const k = curLayerKey === 'google_hyb' ? 'google_sat' : 'google_hyb';
    setBaseLayer(k);
    showToast(k === 'google_hyb' ? 'برچسب‌ها روشن شد' : 'برچسب‌ها خاموش شد');
  }

  function markerIcon() {
    return L.divIcon({
      className: 'scout-marker',
      html: '<div class="ring"></div><div class="dot"></div>',
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });
  }
  const mk = L.marker([35.7, 51.4], { icon: markerIcon(), interactive: false, keyboard: false }).addTo(map);
  const ci = L.circle([35.7, 51.4], { radius: 50, color: '#2563eb', weight: 1, fillOpacity: 0.06, interactive: false }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);

  function setViewTo(lat, lng, zoom) {
    map.setView([lat, lng], zoom, { animate: false });
    mk.setLatLng([lat, lng]);
    ci.setLatLng([lat, lng]);
  }

  function fitCity() {
    const c = D.cities[state.cityIdx];
    if (!c || !c.bbox) return;
    const b = c.bbox;
    map.fitBounds([[b[1], b[0]], [b[3], b[2]]], { animate: false, padding: [24, 24] });
  }

  /* ---------------- ابزار اندازه‌گیری طول / مساحت ---------------- */
  const MR = 6371008.8; // شعاع متوسط زمین (متر)

  function hav(a, b) {
    const rad = Math.PI / 180;
    const p1 = a[0] * rad, p2 = b[0] * rad;
    const dp = (b[0] - a[0]) * rad, dl = (b[1] - a[1]) * rad;
    const s = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * MR * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  function polyLength(pts) {
    let d = 0;
    for (let i = 1; i < pts.length; i++) d += hav(pts[i - 1], pts[i]);
    return d;
  }
  function polyArea(pts) {
    const rad = Math.PI / 180;
    let total = 0;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p1 = pts[i], p2 = pts[(i + 1) % n];
      total += (p2[1] - p1[1]) * rad * (2 + Math.sin(p1[0] * rad) + Math.sin(p2[0] * rad));
    }
    return Math.abs(total * MR * MR / 2);
  }
  function fmtLen(m) {
    if (!isFinite(m)) return '—';
    return m < 1000 ? faNum(Math.round(m)) + ' متر' : faNum((m / 1000).toFixed(2)) + ' کیلومتر';
  }
  function fmtArea(a) {
    if (!isFinite(a)) return '—';
    if (a < 10000) return faNum(Math.round(a)) + ' متر مربع';
    if (a < 1e6) return faNum((a / 1e4).toFixed(2)) + ' هکتار';
    return faNum((a / 1e6).toFixed(2)) + ' کیلومتر مربع';
  }

  const M = {
    mode: 'off',        // off | length | area
    pts: [],            // [lat, lng]
    cursor: null,
    shapeLayers: [],    // روی هر دو نقشه
    previewLayers: [],
    vertexLayers: [],   // به ازای هر نقطه: [لایه1, لایه2]
    finished: [],       // { text, layers }
  };

  function both(fn) { return [fn(map)]; } // تک‌نقشه — ساختار لایه‌ها یکسان می‌ماند
  function removeLayers(arr) {
    arr.forEach((l) => { if (!l) return; (Array.isArray(l) ? l : [l]).forEach((x) => { try { x.remove(); } catch (e) { /* */ } }); });
  }

  function mTeardownActive() {
    removeLayers(M.shapeLayers);
    removeLayers(M.previewLayers);
    removeLayers(M.vertexLayers);
    M.shapeLayers = [];
    M.previewLayers = [];
    M.vertexLayers = [];
  }

  function setMeasureMode(mode) {
    if (M.mode === mode) mode = 'off';
    mTeardownActive();
    M.mode = mode;
    M.pts = [];
    M.cursor = null;

    $('maprow').classList.toggle('measure-on', mode !== 'off');
    $('mBtnLength').classList.toggle('active', mode === 'length');
    $('mBtnArea').classList.toggle('active', mode === 'area');

    if (mode === 'off') { map.doubleClickZoom.enable(); map.getContainer().classList.remove('measure-cursor'); }
    else { map.doubleClickZoom.disable(); map.getContainer().classList.add('measure-cursor'); }

    if (mode !== 'off') {
      const shapeOpts = { color: '#f59e0b', weight: 3, dashArray: '6 6' };
      if (mode === 'area') shapeOpts.fillOpacity = 0.15;
      M.shapeLayers = both((mk) => (mode === 'area'
        ? L.polygon([], shapeOpts).addTo(mk)
        : L.polyline([], shapeOpts).addTo(mk)));
      const prevOpts = { color: '#d97706', weight: 2, dashArray: '2 8', opacity: .85, fillOpacity: .08, interactive: false };
      M.previewLayers = both((mk) => (mode === 'area'
        ? L.polygon([], prevOpts).addTo(mk)
        : L.polyline([], prevOpts).addTo(mk)));
      showToast(mode === 'length' ? '📏 اندازه‌گیری طول — روی نقشه کلیک کنید' : '📐 اندازه‌گیری مساحت — روی نقشه کلیک کنید');
    }
    mUpdateReadout();
  }

  function mShapePts() {
    return M.cursor ? M.pts.concat([M.cursor]) : M.pts.slice();
  }

  function mUpdateShape() {
    M.shapeLayers.forEach((l) => l.setLatLngs(M.pts.map((p) => [p[0], p[1]])));
  }

  function mUpdatePreview() {
    const pts = mShapePts().map((p) => [p[0], p[1]]);
    M.previewLayers.forEach((l) => l.setLatLngs(pts));
  }

  function mAddVertex(latlng) {
    if (M.mode === 'off') return;
    const ll = [latlng.lat, latlng.lng];
    const last = M.pts[M.pts.length - 1];
    if (last && hav(last, ll) < 0.5) return; // کلیک تکراریِ دوبار‌کلیک
    if (M.mode === 'area' && M.pts.length >= 3 && hav(M.pts[0], ll) < 0.5) { mFinish(); return; }

    M.pts.push(ll);
    const vOpts = { radius: 4.5, color: '#fff', weight: 2, fillColor: '#f59e0b', fillOpacity: 1, interactive: false };
    M.vertexLayers.push(both((mk) => L.circleMarker([ll[0], ll[1]], vOpts).addTo(mk)));
    mUpdateShape();
    mUpdatePreview();
    mUpdateReadout();
  }

  function mRemoveLastVertex() {
    if (M.mode === 'off') { showToast('ابزار اندازه‌گیری خاموش است'); return; }
    if (!M.pts.length) { showToast('نقطه‌ای برای حذف نیست'); return; }
    M.pts.pop();
    removeLayers(M.vertexLayers.pop());
    mUpdateShape();
    mUpdatePreview();
    mUpdateReadout();
  }

  function mUpdateReadout() {
    const el = $('mReadout');
    if (!el) return;
    const f = M.finished[M.finished.length - 1];

    if (M.mode === 'off') {
      el.className = f ? 'done' : '';
      el.textContent = f ? f.text : 'ابزار اندازه‌گیری — حالت آماده';
      return;
    }

    // بدون نقطه: نتیجه‌ی آخر را نگه می‌داریم
    if (M.pts.length === 0) {
      el.className = f ? 'done' : '';
      el.textContent = f ? f.text
        : (M.mode === 'length' ? 'برای شروع، روی نقشه کلیک کنید' : 'حداقل ' + faNum(3) + ' نقطه لازم است');
      return;
    }

    const pts = mShapePts();
    el.className = 'live';
    if (M.mode === 'length') {
      el.textContent = pts.length >= 2
        ? 'طول: ' + fmtLen(polyLength(pts))
        : 'یک نقطه دیگر کلیک کنید';
    } else {
      el.textContent = pts.length >= 3
        ? 'مساحت: ' + fmtArea(polyArea(pts)) + ' · محیط: ' + fmtLen(polyLength(pts.concat([pts[0]])))
        : 'حداقل ' + faNum(3) + ' نقطه لازم است (' + faNum(pts.length) + ' تا ثبت شده)';
    }
  }

  function mFinish() {
    if (M.mode === 'off') return;
    const need = M.mode === 'length' ? 2 : 3;
    if (M.pts.length < need) {
      showToast('برای پایان اندازه‌گیری حداقل ' + faNum(need) + ' نقطه لازم است', null, null, true);
      return;
    }
    const pts = M.pts.slice();
    let text, label;
    if (M.mode === 'length') {
      text = 'طول: ' + fmtLen(polyLength(pts));
      label = '📏 ' + fmtLen(polyLength(pts));
    } else {
      text = 'مساحت: ' + fmtArea(polyArea(pts)) + ' · محیط: ' + fmtLen(polyLength(pts.concat([pts[0]])));
      label = '📐 ' + fmtArea(polyArea(pts));
    }

    // برچسب نتیجه در مرکز شکل
    const cLat = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cLng = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const labels = both((m) => L.marker([cLat, cLng], {
      icon: L.divIcon({ className: 'measure-label', html: '<span>' + label + '</span>', iconSize: [160, 26], iconAnchor: [80, 13] }),
      interactive: false,
      keyboard: false,
    }).addTo(m));

    M.finished.push({ text, layers: M.shapeLayers.concat(M.vertexLayers, labels) });
    M.shapeLayers = [];
    M.vertexLayers = [];

    // ثبت نتیجه در یادداشت مکان فعلی و پایان اندازه‌گیری
    const noteEl = $('noteInput');
    if (isReadOnly()) {
      showToast('📏 نتیجه: ' + text + ' (فقط-خواندنی — در یادداشت ذخیره نشد)');
    } else if (currentPoint() && noteEl) {
      const cur = noteEl.value.trim();
      noteEl.value = cur ? cur + ' | ' + text : text;
      saveNote();
      showToast('✅ نتیجه در یادداشت ثبت شد: ' + text);
    }
    setMeasureMode('off');
  }

  function mReset() {
    // پاک کردن کامل اندازه‌گیری‌ها (مثلاً هنگام رفتن به مکان بعدی)
    mTeardownActive();
    M.finished.forEach((f) => removeLayers(f.layers));
    M.finished = [];
    M.pts = [];
    M.cursor = null;
    M.mode = 'off';
    if ($('maprow')) $('maprow').classList.remove('measure-on');
    if ($('mBtnLength')) $('mBtnLength').classList.remove('active');
    if ($('mBtnArea')) $('mBtnArea').classList.remove('active');
    map.doubleClickZoom.enable();
    map.getContainer().classList.remove('measure-cursor');
    mUpdateReadout();
  }

  function mClearAll() {
    const had = M.finished.length > 0 || M.pts.length > 0;
    mReset();
    if (had) showToast('اندازه‌گیری‌ها پاک شد');
  }

  function cycleMeasure() {
    const order = ['off', 'length', 'area'];
    setMeasureMode(order[(order.indexOf(M.mode) + 1) % order.length]);
  }

  // رویدادهای نقشه برای اندازه‌گیری
  map.on('click', (e) => mAddVertex(e.latlng));
  map.on('dblclick', () => mFinish());
  map.on('mousemove', (e) => {
    if (M.mode === 'off') return;
    M.cursor = [e.latlng.lat, e.latlng.lng];
    mUpdatePreview();
    mUpdateReadout();
  });
  map.on('mouseout', () => {
    if (M.mode === 'off') return;
    M.cursor = null;
    mUpdatePreview();
    mUpdateReadout();
  });

  // ابزار اندازه‌گیری به‌صورت کنترل روی خود نقشه
  const measureControl = L.control({ position: 'topright' });
  measureControl.onAdd = function () {
    const div = L.DomUtil.create('div', 'measure-control');
    div.innerHTML =
      '<div class="mc-row">' +
      '<button class="mbtn" id="mBtnLength" title="اندازه‌گیری طول (M)">📏 طول</button>' +
      '<button class="mbtn" id="mBtnArea" title="اندازه‌گیری مساحت">📐 مساحت</button>' +
      '<button class="mbtn" id="mBtnUndoV" title="حذف آخرین نقطه (Backspace)">↩ نقطه</button>' +
      '<button class="mbtn" id="mBtnClear" title="پاک کردن اندازه‌گیری‌ها">🗑 پاک</button>' +
      '</div>' +
      '<div id="mReadout">ابزار اندازه‌گیری — حالت آماده</div>' +
      '<div id="mHint">کلیک = نقطه • دوبار‌کلیک یا Enter = پایان و ثبت در یادداشت • Esc = لغو</div>';
    L.DomEvent.disableClickPropagation(div);
    L.DomEvent.disableScrollPropagation(div);
    return div;
  };
  measureControl.addTo(map);

  $('mBtnLength').addEventListener('click', () => setMeasureMode('length'));
  $('mBtnArea').addEventListener('click', () => setMeasureMode('area'));
  $('mBtnUndoV').addEventListener('click', mRemoveLastVertex);
  $('mBtnClear').addEventListener('click', mClearAll);

  // برای تست خودکار
  window.__measure = {
    addPoint: (lat, lng) => mAddVertex({ lat, lng }),
    finish: mFinish,
    clear: mClearAll,
    reset: mReset,
    setMode: setMeasureMode,
    state: M,
  };

  /* ---------------- فیلتر و ناوبری ---------------- */
  function computeFiltered() {
    const f = settings.statusFilter;
    const out = [];
    for (const i of cityPointIdx[state.cityIdx]) {
      const v = verdictOf(D.points[i].k);
      if (f === 'all') out.push(i);
      else if (f === 'todo') { if (!v) out.push(i); }
      else if (v === f) out.push(i);
    }
    return out;
  }

  function firstTodoPos() {
    for (let i = 0; i < state.filtered.length; i++) {
      if (!verdictOf(D.points[state.filtered[i]].k)) return i;
    }
    return 0;
  }

  function goPoint(pos, opts) {
    if (!state.filtered.length) {
      renderPoint();
      return;
    }
    state.pos = Math.max(0, Math.min(pos, state.filtered.length - 1));
    mReset(); // پاک شدن اندازه‌گیری‌های مکان قبلی
    renderPoint();
    renderStripActive();
    if (!opts || !opts.noView) {
      const p = currentPoint();
      if (p) setViewTo(p.y, p.x, Number(settings.zoom));
    }
    saveAll(false);
  }

  function next() {
    if (state.pos < state.filtered.length - 1) { goPoint(state.pos + 1); return; }
    // پایان لیست
    if (settings.autoCity) {
      const n = adjacentCity(1);
      if (n != null) {
        const from = { cityIdx: state.cityIdx, pos: state.pos };
        goCity(n, { firstTodo: true });
        showToast(`پایان شهر — رفتیم به «${esc(D.cities[n].fa)}»`, 'بازگشت', () => {
          state.cityIdx = from.cityIdx;
          afterCityChange(from.pos);
        });
      } else {
        showToast('🎉 به آخرین شهر رسیدید — همه شهرها بررسی شدند!');
      }
    } else {
      showToast('پایان این شهر — «شهر بعدی» را بزنید');
    }
  }

  function prev() {
    if (state.pos > 0) { goPoint(state.pos - 1); return; }
    const p = adjacentCity(-1);
    if (p != null) goCity(p, { last: true });
    else showToast('این اولین شهر است');
  }

  function adjacentCity(dir) {
    const idx = state.order.indexOf(state.cityIdx);
    const t = idx + dir;
    if (t < 0 || t >= state.order.length) return null;
    return state.order[t];
  }

  function goCity(cityIdx, opts) {
    state.cityIdx = cityIdx;
    afterCityChange(null, opts);
  }

  function afterCityChange(pos, opts) {
    state.filtered = computeFiltered();
    mReset(); // پاک شدن اندازه‌گیری‌ها هنگام جابه‌جایی
    if (!state.filtered.length && settings.statusFilter !== 'all') {
      // شهری با این فیلتر خالی است؛ فیلتر را نگه می‌داریم ولی پیام می‌دهیم
      showToast(`در «${esc(D.cities[state.cityIdx].fa)}» مکانی با فیلتر «${STATUS_LABEL[settings.statusFilter]}» نیست`);
    }
    if (pos != null) state.pos = Math.max(0, Math.min(pos, state.filtered.length - 1));
    else if (opts && opts.last) state.pos = Math.max(0, state.filtered.length - 1);
    else if (opts && opts.firstTodo) state.pos = firstTodoPos();
    else state.pos = 0;

    renderCityHeader();
    renderStrip();
    renderStripActive();
    renderPoint();
    renderCityListActive();
    updateCityRow(state.cityIdx);
    if (state.filtered.length) {
      const p = currentPoint();
      if (p) setViewTo(p.y, p.x, Number(settings.zoom));
    } else {
      fitCity();
    }
    saveAll(false);
    // اسکرول به شهر فعال در فهرست
    const row = $('cityList').querySelector('.city-row.active');
    if (row) row.scrollIntoView({ block: 'nearest' });
  }

  /* ---------------- قضاوت ---------------- */
  function setVerdict(v) {
    const p = currentPoint();
    if (!p) return;
    if (isReadOnly()) {
      showToast('🔒 حالت فقط-خواندنی — برای ثبت قضاوت، توکن را در ⚙ وارد کنید', null, null, true);
      return;
    }
    const prevR = reviews[p.k] ? Object.assign({}, reviews[p.k]) : null;
    state.undoStack.push({ key: p.k, prev: prevR, cityIdx: state.cityIdx, pos: state.pos });
    if (state.undoStack.length > 60) state.undoStack.shift();

    const entry = { v: v, t: Date.now() };
    if (settings.author) entry.by = settings.author;
    reviews[p.k] = Object.assign({}, reviews[p.k] || {}, entry);
    updateStats();
    updateCityRow(state.cityIdx);
    renderStripActive();
    renderPoint();
    saveAll(true);
    markDirty();

    if (settings.autoAdvance) {
      setTimeout(() => next(), 140);
    }
  }

  function undo() {
    const u = state.undoStack.pop();
    if (!u) { showToast('چیزی برای بازگشت نیست'); return; }
    if (u.prev) reviews[u.key] = u.prev;
    else delete reviews[u.key];
    if (u.cityIdx !== state.cityIdx) {
      state.cityIdx = u.cityIdx;
      afterCityChange(u.pos);
    } else {
      state.filtered = computeFiltered();
      const pos = state.filtered.indexOf(D.points.findIndex((x) => x.k === u.key));
      goPoint(pos >= 0 ? pos : u.pos, { noView: true });
    }
    updateStats();
    updateCityRow(u.cityIdx);
    showToast('قضاوت قبلی برگشت');
    saveAll(true);
    markDirty();
  }

  function saveNote() {
    const p = currentPoint();
    if (!p) return;
    if (isReadOnly()) {
      showToast('🔒 حالت فقط-خواندنی — یادداشت ذخیره نمی‌شود', null, null, true);
      return;
    }
    const txt = $('noteInput').value.trim();
    const r = reviews[p.k] || (reviews[p.k] = { v: null, t: Date.now() });
    if (txt) r.n = txt; else delete r.n;
    if (settings.author) r.by = settings.author;
    r.t = Date.now();
    if (!r.v && !r.n) delete reviews[p.k];
    renderStripActive();
    saveAll(true);
    markDirty();
  }

  /* ---------------- رندر ---------------- */
  function renderCityHeader() {
    const c = D.cities[state.cityIdx];
    $('cityName').textContent = c.fa;
    $('cityProv').textContent = c.prov || '—';
    $('cityPop').textContent = c.pop ? `جمعیت ~ ${faNum(c.pop)}` : 'جمعیت نامشخص';
    $('cityCount').textContent = `${faNum(c.n)} مکان`;

    const pts = cityPointIdx[state.cityIdx];
    let done = 0;
    for (const i of pts) if (verdictOf(D.points[i].k)) done++;
    $('cityProgressBar').style.width = (pts.length ? (done / pts.length) * 100 : 0) + '%';
  }

  function renderStrip() {
    const wrap = $('pointstrip');
    const frag = document.createDocumentFragment();
    const cityAll = cityPointIdx[state.cityIdx];
    $('stripInfo').textContent = settings.statusFilter === 'all'
      ? `(${faNum(cityAll.length)})`
      : `نمایش ${faNum(state.filtered.length)} از ${faNum(cityAll.length)} — فیلتر: ${STATUS_LABEL[settings.statusFilter]}`;

    state.filtered.forEach((pi, idx) => {
      const p = D.points[pi];
      const v = verdictOf(p.k);
      const r = reviewOf(p.k);
      const el = document.createElement('button');
      el.className = 'strip-item' + (v ? ' st-' + v : '') + (r && r.n ? ' has-note' : '');
      el.textContent = faNum(idx + 1);
      el.title = p.n ? `${p.n}${p.a ? ' — ' + p.a : ''}` : (p.a || '');
      el.dataset.pos = idx;
      el.addEventListener('click', () => goPoint(idx));
      frag.appendChild(el);
    });
    wrap.innerHTML = '';
    wrap.appendChild(frag);
  }

  function renderStripActive() {
    const items = $('pointstrip').children;
    for (let i = 0; i < items.length; i++) {
      const el = items[i];
      const pi = state.filtered[Number(el.dataset.pos)];
      const p = D.points[pi];
      if (!p) continue;
      const v = verdictOf(p.k);
      const r = reviewOf(p.k);
      el.classList.toggle('active', Number(el.dataset.pos) === state.pos);
      el.classList.toggle('st-good', v === 'good');
      el.classList.toggle('st-maybe', v === 'maybe');
      el.classList.toggle('st-bad', v === 'bad');
      el.classList.toggle('has-note', !!(r && r.n));
    }
  }

  function renderPoint() {
    const p = currentPoint();
    const c = D.cities[state.cityIdx];

    $('pointIndex').textContent = faNum(state.filtered.length ? state.pos + 1 : 0);
    $('pointTotal').textContent = faNum(state.filtered.length);
    $('filterTag').textContent = settings.statusFilter === 'all' ? '' : `فیلتر: ${STATUS_LABEL[settings.statusFilter]}`;

    if (!p) {
      $('ptName').textContent = 'مکانی با این فیلتر نیست';
      $('ptCat').textContent = '';
      $('ptRating').textContent = '';
      $('ptAddress').textContent = '';
      $('ptCounty').textContent = '';
      $('ptPhone').textContent = '';
      $('ptWebsite').innerHTML = '';
      $('ptCoords').textContent = '';
      $('noteInput').value = '';
      return;
    }

    $('ptName').textContent = p.n || '(بدون نام)';
    $('ptCat').textContent = p.t || p.g || '';
    $('ptRating').textContent = p.r ? `★ ${p.r}${p.v ? ` (${faNum(p.v)})` : ''}` : '';
    $('ptAddress').textContent = p.a || '';
    $('ptCounty').textContent = c.prov ? `استان ${c.prov}` : '';
    $('ptPhone').textContent = p.p ? `تلفن: ${p.p}` : '';
    $('ptWebsite').innerHTML = p.w ? `وبسایت: <a href="${esc(p.w)}" target="_blank" rel="noopener">${esc(p.w)}</a>` : '';
    $('ptCoords').textContent = `${p.y.toFixed(6)}, ${p.x.toFixed(6)}`;

    const q = `${p.y},${p.x}`;
    $('lnkGoogle').href = `https://www.google.com/maps/search/?api=1&query=${q}`;
    $('lnkGoogleSat').href = `https://www.google.com/maps/@${p.y},${p.x},${Math.max(15, Number(settings.zoom))}z/data=!3m1!1e3`;
    $('lnkBing').href = `https://www.bing.com/maps?cp=${p.y}~${p.x}&lvl=18&style=a`;
    $('lnkNeshan').href = `https://neshan.org/maps/@${p.y},${p.x},${Number(settings.zoom)}z`;
    $('lnkOsm').href = `https://www.openstreetmap.org/?mlat=${p.y}&mlon=${p.x}#map=${Math.max(15, Number(settings.zoom))}/${p.y}/${p.x}`;

    const v = verdictOf(p.k);
    $('btnGood').classList.toggle('selected', v === 'good');
    $('btnMaybe').classList.toggle('selected', v === 'maybe');
    $('btnBad').classList.toggle('selected', v === 'bad');

    const r = reviewOf(p.k);
    $('noteInput').value = (r && r.n) || '';
  }

  /* ---------------- فهرست شهرها ---------------- */
  function sortedCityOrder() {
    const arr = D.cities.map((c, i) => i);
    const s = settings.sort;
    arr.sort((a, b) => {
      const ca = D.cities[a], cb = D.cities[b];
      if (s === 'alpha') return ca.fa.localeCompare(cb.fa, 'fa');
      if (s === 'count') return (cb.n - ca.n) || (cb.pop - ca.pop);
      return (ca.sp - cb.sp) || (cb.pop - ca.pop) || (cb.n - ca.n);
    });
    return arr;
  }

  function renderCityList() {
    const q = $('citySearch').value.trim();
    const wrap = $('cityList');
    const frag = document.createDocumentFragment();
    let shown = 0;

    for (const ci of state.order) {
      const c = D.cities[ci];
      if (q && !(c.fa.includes(q) || (c.en && c.en.toLowerCase().includes(q.toLowerCase())) || (c.prov && c.prov.includes(q)))) continue;

      const pts = cityPointIdx[ci];
      let good = 0, maybe = 0, bad = 0;
      for (const i of pts) {
        const v = verdictOf(D.points[i].k);
        if (v === 'good') good++;
        else if (v === 'maybe') maybe++;
        else if (v === 'bad') bad++;
      }
      const done = good + maybe + bad;

      const row = document.createElement('div');
      row.className = 'city-row' + (ci === state.cityIdx ? ' active' : '');
      row.dataset.city = ci;

      const sub = [];
      if (c.prov) sub.push(c.prov);
      if (c.pop) sub.push('~' + faNum(c.pop));
      if (done) sub.push(`${faNum(done)} از ${faNum(pts.length)}`);

      row.innerHTML =
        `<div class="cr-name">${esc(c.fa)}</div>` +
        `<div class="cr-count">${faNum(pts.length)} مکان</div>` +
        `<div class="cr-sub">${esc(sub.join(' • '))}</div>` +
        `<div class="cr-bar">` +
        `<i class="b-good" style="width:${(good / pts.length) * 100 || 0}%"></i>` +
        `<i class="b-maybe" style="width:${(maybe / pts.length) * 100 || 0}%"></i>` +
        `<i class="b-bad" style="width:${(bad / pts.length) * 100 || 0}%"></i>` +
        `</div>`;
      row.addEventListener('click', () => goCity(ci, { firstTodo: true }));
      frag.appendChild(row);
      shown++;
    }

    wrap.innerHTML = '';
    wrap.appendChild(frag);
    $('cityListCount').textContent = faNum(shown);
    updateSideProgress();
  }

  function updateCityRow(ci) {
    const row = $('cityList').querySelector(`.city-row[data-city="${ci}"]`);
    if (!row) return;
    const pts = cityPointIdx[ci];
    let good = 0, maybe = 0, bad = 0;
    for (const i of pts) {
      const v = verdictOf(D.points[i].k);
      if (v === 'good') good++;
      else if (v === 'maybe') maybe++;
      else if (v === 'bad') bad++;
    }
    const bar = row.querySelector('.cr-bar');
    if (bar) {
      bar.children[0].style.width = ((good / pts.length) * 100 || 0) + '%';
      bar.children[1].style.width = ((maybe / pts.length) * 100 || 0) + '%';
      bar.children[2].style.width = ((bad / pts.length) * 100 || 0) + '%';
    }
  }

  function renderCityListActive() {
    const rows = $('cityList').querySelectorAll('.city-row');
    rows.forEach((r) => r.classList.toggle('active', Number(r.dataset.city) === state.cityIdx));
  }

  function updateSideProgress() {
    let done = 0;
    for (const k in reviews) if (reviews[k] && reviews[k].v) done++;
    $('sideProgress').textContent = `کل: ${faNum(done)} از ${faNum(D.points.length)}`;
  }

  function updateStats() {
    let good = 0, maybe = 0, bad = 0;
    for (const k in reviews) {
      const v = reviews[k] && reviews[k].v;
      if (v === 'good') good++;
      else if (v === 'maybe') maybe++;
      else if (v === 'bad') bad++;
    }
    $('statReviewed').textContent = faNum(good + maybe + bad);
    $('statTotal').textContent = faNum(D.points.length);
    $('statGood').textContent = faNum(good);
    $('statMaybe').textContent = faNum(maybe);
    $('statBad').textContent = faNum(bad);
    updateSideProgress();
  }

  /* ---------------- توست ---------------- */
  function showToast(text, actionLabel, actionFn, isErr) {
    const wrap = $('toastWrap');
    const el = document.createElement('div');
    el.className = 'toast' + (isErr ? ' err' : '');
    const span = document.createElement('span');
    span.innerHTML = text;
    el.appendChild(span);
    if (actionLabel) {
      const b = document.createElement('button');
      b.textContent = actionLabel;
      b.addEventListener('click', () => { el.remove(); if (actionFn) actionFn(); });
      el.appendChild(b);
    }
    wrap.appendChild(el);
    setTimeout(() => el.remove(), actionLabel ? 7000 : 3200);
    while (wrap.children.length > 4) wrap.firstChild.remove();
  }

  /* ---------------- خروجی / ورودی ---------------- */
  function exportCsv() {
    const rows = [[
      'city_fa', 'city_en', 'province', 'name', 'address', 'category', 'category_id',
      'lat', 'lng', 'verdict', 'verdict_fa', 'note', 'phone', 'website', 'google_maps', 'poi_id'
    ]];
    for (const p of D.points) {
      const c = D.cities[p.c];
      const r = reviewOf(p.k) || {};
      rows.push([
        c.fa, c.en, c.prov || '', p.n || '', p.a || '', p.t || '', p.g || '',
        p.y, p.x, r.v || '', r.v ? VERDICT_LABEL[r.v] : '', r.n || '', p.p || '', p.w || '',
        `https://www.google.com/maps/search/?api=1&query=${p.y},${p.x}`, p.q || '',
      ]);
    }
    const csv = '\uFEFF' + rows.map((r) => r.map((v) => {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(',')).join('\r\n');
    download(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `scout-reviews-${dateStamp()}.csv`);
    showToast('خروجی CSV ساخته شد');
  }

  function exportJson() {
    const data = { app: 'scout', version: 1, exportedAt: new Date().toISOString(), reviews };
    download(new Blob([JSON.stringify(data)], { type: 'application/json' }), `scout-reviews-${dateStamp()}.json`);
    showToast('خروجی JSON ساخته شد — نگه‌داری کنید');
  }

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 400);
  }

  function dateStamp() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function importJsonFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const imp = data.reviews || data;
        let n = 0;
        for (const k in imp) {
          if (imp[k] && typeof imp[k] === 'object') { reviews[k] = imp[k]; n++; }
        }
        saveAll(false);
        markDirty();
        afterCityChange(state.pos);
        renderCityList();
        updateStats();
        showToast(`${faNum(n)} بازبینی وارد شد`);
      } catch (e) {
        showToast('فایل نامعتبر است', null, null, true);
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  /* ---------------- همگام‌سازی ابری (GitHub Gist) ---------------- */
  const GIST_DESC = 'scout-reviews (اسکات مکان‌ها)';
  const GIST_FILE = 'scout-reviews.json';

  function ghToken() { return String(uiState.ghToken || '').trim(); }
  function gistId() { return uiState.gistId || null; }
  function gistUser() { return String(uiState.gistUser || 'alitayebi').trim(); }

  // حالت فقط-خواندنی: بدون توکن ولی با منبع عمومیِ در دسترس
  function liveViewOn() { return !!uiState.publicGistId; }
  function isReadOnly() { return !ghToken() && liveViewOn(); }

  function authHeaders(extra) {
    return Object.assign({
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + ghToken(),
      'X-GitHub-Api-Version': '2022-11-28',
    }, extra || {});
  }

  async function gistApi(method, url, body) {
    const res = await fetch(url, {
      method,
      headers: authHeaders(body ? { 'Content-Type': 'application/json' } : null),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      let msg = 'خطای ' + res.status;
      try { const j = await res.json(); if (j.message) msg += ' — ' + j.message; } catch (e) { /* */ }
      throw new Error(msg);
    }
    return res.status === 204 ? null : res.json();
  }

  function exportReviewsObject() {
    return {
      app: 'scout',
      version: 1,
      exportedAt: new Date().toISOString(),
      author: settings.author || undefined,
      reviews,
    };
  }

  // ادغام: برای هر مکان، جدیدترین بازبینی (t) برنده است؛ تعارض‌ها گزارش می‌شوند
  let lastMerge = { added: 0, updated: 0, overwritten: [], authors: [] };
  function mergeReviews(incoming) {
    const res = { added: 0, updated: 0, overwritten: [], authors: [] };
    const base = uiState.lastSync || 0;
    for (const k in incoming) {
      const r = incoming[k];
      if (!r || typeof r !== 'object') continue;
      const cur = reviews[k];
      if (!cur) {
        reviews[k] = r;
        res.added++;
        if (r.by) res.authors.push(r.by);
      } else if ((r.t || 0) > (cur.t || 0)) {
        // ویرایش همگام‌نشده‌ی محلی که توسط دیگری جایگزین شد → تعارض
        if ((cur.t || 0) > base && (cur.by || '') !== (r.by || '')) {
          res.overwritten.push({ key: k, localBy: cur.by || '', remoteBy: r.by || '' });
        }
        reviews[k] = r;
        res.updated++;
        if (r.by) res.authors.push(r.by);
      }
    }
    lastMerge = res;
    return res;
  }

  async function findGist() {
    const list = await gistApi('GET', 'https://api.github.com/gists?per_page=100');
    return (list || []).find((g) => g.description === GIST_DESC && g.files && g.files[GIST_FILE]) || null;
  }

  function requireToken() {
    if (ghToken()) return true;
    showToast('ابتدا توکن GitHub را در تنظیمات (⚙) وارد کنید', null, null, true);
    return false;
  }

  async function ensureGist() {
    let id = gistId();
    // اگر Gist فعلی مخفی است ولی Gist عمومی موجود است، به آن منتقل شو
    if (id && settings.gistPublic !== false && !uiState.publicGistId && uiState.gistIsPublic === false) {
      const pub = await discoverPublicGist(true);
      if (pub) { id = pub; uiState.gistId = pub; }
    }
    if (!id) {
      const found = await findGist();
      if (found) { id = found.id; uiState.gistId = id; }
    }
    return id;
  }

  // push: همیشه pull-merge-push تا تغییرات دیگران بازنویسی نشود
  async function pushReviews() {
    const payload = { content: JSON.stringify(exportReviewsObject()) };
    const id = await ensureGist();
    const wantPublic = settings.gistPublic !== false;

    // مهاجرت خودکار: Gist مخفی → ساخت Gist عمومی و فعال‌سازی نمایش زنده
    if (id && wantPublic && !uiState.publicGistId && uiState.gistIsPublic === false) {
      const g = await gistApi('POST', 'https://api.github.com/gists', {
        description: GIST_DESC,
        public: true,
        files: { [GIST_FILE]: payload },
      });
      uiState.gistId = g.id;
      uiState.publicGistId = g.id;
      uiState.gistIsPublic = true;
      showToast('🌐 نمایش زنده فعال شد — Gist عمومی ساخته شد');
      return;
    }

    if (id) {
      await gistApi('PATCH', 'https://api.github.com/gists/' + id, { files: { [GIST_FILE]: payload } });
    } else {
      const g = await gistApi('POST', 'https://api.github.com/gists', {
        description: GIST_DESC,
        public: wantPublic,
        files: { [GIST_FILE]: payload },
      });
      uiState.gistId = g.id;
      if (wantPublic) { uiState.publicGistId = g.id; uiState.gistIsPublic = true; }
    }
  }

  /* ---- نمایش زنده‌ی فقط-خواندنی (بدون توکن، از Gist عمومی) ---- */
  async function discoverPublicGist(force) {
    if (uiState.publicGistId) return uiState.publicGistId;
    if (!force && autoSync.discoverCooldownUntil && Date.now() < autoSync.discoverCooldownUntil) return null;
    try {
      const res = await fetch('https://api.github.com/users/' + gistUser() + '/gists?per_page=100');
      if (res.status === 403 || res.status === 429) {
        autoSync.discoverCooldownUntil = Date.now() + 10 * 60 * 1000; // محدودیت نرخ
        return null;
      }
      if (!res.ok) {
        autoSync.discoverCooldownUntil = Date.now() + 2 * 60 * 1000;
        return null;
      }
      const list = await res.json();
      const hit = (list || []).find((g) => g.description === GIST_DESC && g.files && g.files[GIST_FILE] && g.public);
      if (hit) {
        uiState.publicGistId = hit.id;
        saveAll(false);
        return hit.id;
      }
      autoSync.discoverCooldownUntil = Date.now() + 5 * 60 * 1000; // منبعی نیست — کمتر بپرس
      return null;
    } catch (e) {
      autoSync.discoverCooldownUntil = Date.now() + 2 * 60 * 1000;
      return null;
    }
  }

  async function pullPublic() {
    const id = await discoverPublicGist();
    if (!id) return false;
    const url = 'https://gist.githubusercontent.com/' + gistUser() + '/' + id + '/raw/' + GIST_FILE;
    const res = await fetch(url, {
      headers: autoSync.pubEtag ? { 'If-None-Match': autoSync.pubEtag } : undefined,
    });
    if (res.status === 304) return false;
    if (!res.ok) throw new Error('خطای ' + res.status);
    if (res.headers && res.headers.get) autoSync.pubEtag = res.headers.get('ETag') || autoSync.pubEtag;
    const data = JSON.parse(await res.text());
    const m = mergeReviews(data.reviews || {});
    if (m.added || m.updated) {
      saveAll(false);
      afterCityChange(state.pos);
      renderCityList();
      updateStats();
      notifyMerge(m);
    }
    return true;
  }

  // pull: دریافت شرطی با ETag و ادغام (useEtag برای پولینگ خودکار)
  async function pullAndMerge(useEtag) {
    const id = await ensureGist();
    if (!id) return false;
    const res = await fetch('https://api.github.com/gists/' + id, {
      headers: authHeaders(useEtag && autoSync.etag ? { 'If-None-Match': autoSync.etag } : null),
    });
    if (res.status === 304) return false;
    if (!res.ok) throw new Error('خطای ' + res.status);
    if (res.headers && res.headers.get) autoSync.etag = res.headers.get('ETag') || autoSync.etag;
    const g = await res.json();
    if (g && typeof g.public === 'boolean') uiState.gistIsPublic = g.public;
    const f = g.files && g.files[GIST_FILE];
    if (!f) return false;
    let content = f.content;
    if (f.truncated && f.raw_url) {
      const rr = await fetch(f.raw_url, { headers: authHeaders() });
      content = await rr.text();
    }
    const data = JSON.parse(content);
    const m = mergeReviews(data.reviews || {});
    if (m.added || m.updated) {
      saveAll(false);
      afterCityChange(state.pos);
      renderCityList();
      updateStats();
      notifyMerge(m);
    }
    return true;
  }

  function notifyMerge(m) {
    const names = [];
    for (const n of m.authors) if (n && names.indexOf(n) < 0) names.push(n);
    const who = names.length ? ' از «' + names.slice(0, 2).join('، ') + '»' : '';
    if (m.added || m.updated) {
      showToast(`☁️ به‌روزرسانی${who}: ${faNum(m.added + m.updated)} مورد`);
    }
    for (const o of m.overwritten.slice(0, 3)) {
      const pt = D.points.find((p) => p.k === o.key);
      showToast(`⚠️ ویرایش شما در «${esc(pt ? (pt.n || pt.a || '') : '')}» توسط «${esc(o.remoteBy || 'همکار')}» جایگزین شد`, null, null, true);
    }
  }

  /* ---- موتور همگام‌سازی خودکار ---- */
  const autoSync = {
    dirty: false, syncing: false, etag: null, pubEtag: null,
    debounce: null, timer: null, retryTimer: null,
    failCount: 0, lastError: null,
    discoverCooldownUntil: 0, hintShown: false,
  };

  function renderSyncStatus() {
    let text, cls = '';
    if (!ghToken()) {
      if (liveViewOn()) {
        text = uiState.lastSync ? '👁 نمایش زنده (فقط-خواندنی) • ' + hhmm(uiState.lastSync) : '👁 نمایش زنده (فقط-خواندنی)';
        cls = 'ok';
      } else {
        text = '👁 منبع زنده در دسترس نیست';
      }
    } else if (!settings.autoSync) text = '☁️ حالت دستی';
    else if (autoSync.syncing) text = '☁️ در حال همگام‌سازی…';
    else if (autoSync.lastError) { text = '⚠ خطا — تلاش مجدد'; cls = 'err'; }
    else if (autoSync.dirty) text = '☁️ در انتظار ارسال…';
    else if (uiState.lastSync) { text = '☁️ همگام • ' + hhmm(uiState.lastSync); cls = 'ok'; }
    else text = '☁️ آماده';

    const chip = $('syncChip');
    if (chip) { chip.textContent = text; chip.className = 'sync-chip ' + cls; }
    const st = $('syncStatus');
    if (st) { st.textContent = text; st.className = 'sync-status ' + cls; }
    const info = $('syncInfo');
    if (info) {
      info.textContent = (uiState.gistId ? 'Gist: ' + uiState.gistId + ' • ' : 'Gist: ساخته نشده • ') +
        (uiState.lastSync ? 'آخرین همگام‌سازی: ' + new Date(uiState.lastSync).toLocaleString('fa-IR') : 'هرگز همگام نشده');
    }
    applyMode();
  }

  function hhmm(t) {
    try { return new Date(t).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return ''; }
  }

  // قفل کردن ویرایش در حالت فقط-خواندنی
  function applyMode() {
    const ro = isReadOnly();
    const note = $('noteInput');
    if (note) note.readOnly = ro;
    for (const id of ['btnGood', 'btnMaybe', 'btnBad', 'btnUndo', 'btnResetCity', 'btnResetAll']) {
      const el = $(id);
      if (el) el.classList.toggle('locked', ro);
    }
  }

  function markDirty() {
    autoSync.dirty = true;
    if (!settings.autoSync || !ghToken()) { renderSyncStatus(); return; }
    clearTimeout(autoSync.debounce);
    autoSync.debounce = setTimeout(() => { syncTick(); }, 5000);
    renderSyncStatus();
  }

  function backoffMs() {
    return [5000, 15000, 60000][Math.min(Math.max(autoSync.failCount - 1, 0), 2)];
  }

  async function syncTick() {
    if (autoSync.syncing) { renderSyncStatus(); return; }

    // بدون توکن: فقط نمایش زنده از Gist عمومی (فقط-خواندنی)
    if (!ghToken()) {
      if (!settings.autoSync) { renderSyncStatus(); return; }
      autoSync.syncing = true;
      renderSyncStatus();
      try {
        await pullPublic();
        autoSync.failCount = 0;
        autoSync.lastError = null;
        uiState.lastSync = Date.now();
        saveAll(false);
        if (!liveViewOn() && !autoSync.hintShown) {
          autoSync.hintShown = true;
          showToast('👁 نمایش زنده هنوز فعال نیست — Gist همگام‌سازی باید عمومی (public) باشد؛ با وارد کردن توکن در ⚙، به‌صورت خودکار عمومی می‌شود', null, null, true);
        }
      } catch (e) {
        autoSync.failCount++;
        autoSync.lastError = e.message;
        clearTimeout(autoSync.retryTimer);
        autoSync.retryTimer = setTimeout(() => { syncTick(); }, backoffMs());
      } finally {
        autoSync.syncing = false;
        renderSyncStatus();
      }
      return;
    }

    if (!settings.autoSync) { renderSyncStatus(); return; }
    autoSync.syncing = true;
    renderSyncStatus();
    try {
      await pullAndMerge(true);
      if (autoSync.dirty || !gistId()) await pushReviews();
      autoSync.dirty = false;
      autoSync.failCount = 0;
      autoSync.lastError = null;
      uiState.lastSync = Date.now();
      saveAll(false);
    } catch (e) {
      autoSync.failCount++;
      autoSync.lastError = e.message;
      clearTimeout(autoSync.retryTimer);
      autoSync.retryTimer = setTimeout(() => { syncTick(); }, backoffMs());
    } finally {
      autoSync.syncing = false;
      renderSyncStatus();
    }
  }

  function startAutoSync() {
    clearInterval(autoSync.timer);
    autoSync.timer = null;
    if (settings.autoSync) {
      autoSync.timer = setInterval(() => { syncTick(); }, (settings.syncInterval || 30) * 1000);
    }
    renderSyncStatus();
  }

  // همگام‌سازی هنگام برگشتن به تب یا وصل شدن اینترنت
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncTick();
  });
  window.addEventListener('online', () => syncTick());

  // همگام‌سازی فوری بین تب‌های همین دستگاه (storage event)
  window.addEventListener('storage', (e) => {
    if (e.key === LS_REVIEWS && e.newValue) {
      try {
        const fresh = JSON.parse(e.newValue);
        for (const k in reviews) delete reviews[k];
        Object.assign(reviews, fresh);
        afterCityChange(state.pos);
        renderCityList();
        updateStats();
        showToast('☁️ از تب دیگر به‌روزرسانی شد');
      } catch (err) { /* */ }
    }
  });

  /* ---- دکمه‌های دستی ---- */
  async function syncUpload() {
    if (!requireToken()) return;
    try {
      await pullAndMerge(false); // جلوگیری از بازنویسی تغییرات دیگران
      await pushReviews();
      autoSync.dirty = false;
      autoSync.failCount = 0;
      autoSync.lastError = null;
      uiState.lastSync = Date.now();
      saveAll(false);
      renderSyncStatus();
      showToast('☁️ بازبینی‌ها در ابر ذخیره شد');
    } catch (e) {
      autoSync.lastError = e.message;
      renderSyncStatus();
      showToast('خطا در ذخیره‌ی ابری: ' + e.message, null, null, true);
    }
  }

  async function syncDownload() {
    if (!requireToken()) return;
    try {
      const changed = await pullAndMerge(false);
      autoSync.lastError = null;
      uiState.lastSync = Date.now();
      saveAll(false);
      renderSyncStatus();
      if (!changed && lastMerge.added + lastMerge.updated === 0) {
        showToast('همه‌چیز به‌روز است');
      } else {
        showToast(`☁️ دریافت شد: ${faNum(lastMerge.added)} جدید، ${faNum(lastMerge.updated)} به‌روزرسانی`);
      }
    } catch (e) {
      autoSync.lastError = e.message;
      renderSyncStatus();
      showToast('خطا در دریافت ابری: ' + e.message, null, null, true);
    }
  }

  // برای تست خودکار همگام‌سازی
  window.__sync = {
    tick: syncTick,
    markDirty,
    state: autoSync,
    lastMerge: () => lastMerge,
    reviews,
    ui: uiState,
    isReadOnly,
    stop: () => { clearInterval(autoSync.timer); clearTimeout(autoSync.debounce); clearTimeout(autoSync.retryTimer); },
  };

  /* ---------------- مودال‌ها ---------------- */
  function openModal(id) { $(id).classList.remove('hidden'); }
  function closeModal(id) { $(id).classList.add('hidden'); }
  function anyModalOpen() {
    return !$('helpModal').classList.contains('hidden') ||
      !$('settingsModal').classList.contains('hidden');
  }

  /* ---------------- رویدادها ---------------- */
  $('btnNext').addEventListener('click', next);
  $('btnPrev').addEventListener('click', prev);
  $('btnNextCity').addEventListener('click', () => {
    const n = adjacentCity(1);
    if (n != null) goCity(n, { firstTodo: true }); else showToast('آخرین شهر است');
  });
  $('btnPrevCity').addEventListener('click', () => {
    const p = adjacentCity(-1);
    if (p != null) goCity(p, { firstTodo: true }); else showToast('اولین شهر است');
  });
  $('btnFitCity').addEventListener('click', fitCity);

  $('btnGood').addEventListener('click', () => setVerdict('good'));
  $('btnMaybe').addEventListener('click', () => setVerdict('maybe'));
  $('btnBad').addEventListener('click', () => setVerdict('bad'));
  $('btnUndo').addEventListener('click', undo);

  $('noteInput').addEventListener('change', saveNote);
  $('noteInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); saveNote(); next(); }
  });

  $('btnCopyCoords').addEventListener('click', () => {
    const p = currentPoint();
    if (!p) return;
    copyText(`${p.y}, ${p.x}`);
    showToast('مختصات کپی شد');
  });

  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).catch(() => fallbackCopy(t));
    } else fallbackCopy(t);
  }
  function fallbackCopy(t) {
    const ta = document.createElement('textarea');
    ta.value = t;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* نادیده */ }
    ta.remove();
  }

  $('btnExportCsv').addEventListener('click', exportCsv);
  $('btnExportJson').addEventListener('click', exportJson);
  $('btnImportJson').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) importJsonFile(e.target.files[0]);
    e.target.value = '';
  });

  // همگام‌سازی ابری
  $('btnSync').addEventListener('click', syncUpload);
  $('btnSyncUpload').addEventListener('click', syncUpload);
  $('btnSyncDownload').addEventListener('click', syncDownload);
  $('setGhToken').addEventListener('change', (e) => {
    uiState.ghToken = e.target.value.trim();
    saveAll(false);
    startAutoSync();
    showToast(uiState.ghToken ? 'توکن ذخیره شد — همگام‌سازی خودکار فعال شد' : 'توکن پاک شد');
  });
  $('setAutoSync').addEventListener('change', (e) => {
    settings.autoSync = e.target.checked;
    saveAll(false);
    startAutoSync();
    if (settings.autoSync && ghToken()) syncTick();
  });
  $('setAuthor').addEventListener('change', (e) => {
    settings.author = e.target.value.trim();
    saveAll(false);
  });
  $('setSyncInterval').addEventListener('change', (e) => {
    settings.syncInterval = Number(e.target.value) || 30;
    saveAll(false);
    startAutoSync();
  });
  $('setGistPublic').addEventListener('change', (e) => {
    settings.gistPublic = e.target.checked;
    saveAll(false);
  });
  $('setGistUser').addEventListener('change', (e) => {
    uiState.gistUser = e.target.value.trim() || 'alitayebi';
    uiState.publicGistId = null; // جستجوی دوباره با کاربر جدید
    autoSync.pubEtag = null;
    saveAll(false);
    showToast('کاربر Gist تنظیم شد');
  });
  $('setPublicGistId').addEventListener('change', (e) => {
    const v = e.target.value.trim();
    uiState.publicGistId = v || null;
    autoSync.pubEtag = null;
    autoSync.discoverCooldownUntil = 0;
    saveAll(false);
    renderSyncStatus();
    showToast(v ? 'شناسه‌ی Gist عمومی تنظیم شد' : 'شناسه پاک شد — جستجوی خودکار فعال شد');
    if (v && !ghToken()) syncTick();
  });
  $('btnNewPublicGist').addEventListener('click', async () => {
    if (!requireToken()) return;
    try {
      await gistApi('POST', 'https://api.github.com/gists', {
        description: GIST_DESC,
        public: true,
        files: { [GIST_FILE]: { content: JSON.stringify(exportReviewsObject()) } },
      }).then((g) => {
        uiState.gistId = g.id;
        uiState.publicGistId = g.id;
      });
      autoSync.pubEtag = null;
      uiState.lastSync = Date.now();
      saveAll(false);
      renderSyncStatus();
      showToast('🌐 Gist عمومی جدید ساخته شد — نمایش زنده برای همه فعال شد');
    } catch (e) {
      showToast('خطا در ساخت Gist عمومی: ' + e.message, null, null, true);
    }
  });

  $('btnHelp').addEventListener('click', () => openModal('helpModal'));
  $('btnSettings').addEventListener('click', () => openModal('settingsModal'));
  document.querySelectorAll('.modal-close').forEach((b) => {
    b.addEventListener('click', () => closeModal(b.dataset.close));
  });
  document.querySelectorAll('.modal-backdrop').forEach((m) => {
    m.addEventListener('click', (e) => { if (e.target === m) m.classList.add('hidden'); });
  });

  // تنظیمات
  $('setAutoAdvance').checked = settings.autoAdvance;
  $('setAutoCity').checked = settings.autoCity;
  $('setZoom').value = String(settings.zoom);

  $('setAutoAdvance').addEventListener('change', (e) => { settings.autoAdvance = e.target.checked; saveAll(false); });
  $('setAutoCity').addEventListener('change', (e) => { settings.autoCity = e.target.checked; saveAll(false); });
  $('setZoom').addEventListener('change', (e) => { settings.zoom = Number(e.target.value); saveAll(false); });

  $('btnResetCity').addEventListener('click', () => {
    if (isReadOnly()) { showToast('🔒 حالت فقط-خواندنی', null, null, true); return; }
    if (!confirm('همه بازبینی‌های این شهر پاک شود؟')) return;
    for (const i of cityPointIdx[state.cityIdx]) delete reviews[D.points[i].k];
    saveAll(false);
    markDirty();
    afterCityChange(0);
    renderCityList();
    updateStats();
    showToast('بازبینی‌های این شهر پاک شد');
  });

  $('btnResetAll').addEventListener('click', () => {
    if (isReadOnly()) { showToast('🔒 حالت فقط-خواندنی', null, null, true); return; }
    if (!confirm('همه بازبینی‌های همه شهرها پاک شود؟ این کار برگشت‌پذیر نیست.')) return;
    for (const k in reviews) delete reviews[k];
    saveAll(false);
    markDirty();
    afterCityChange(0);
    renderCityList();
    updateStats();
    showToast('همه بازبینی‌ها پاک شد');
  });

  // جستجو و فیلترها
  $('citySearch').addEventListener('input', () => renderCityList());

  $('sortRow').querySelectorAll('.fbtn').forEach((b) => {
    b.addEventListener('click', () => {
      $('sortRow').querySelectorAll('.fbtn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      settings.sort = b.dataset.sort;
      state.order = sortedCityOrder();
      renderCityList();
      renderCityListActive();
      saveAll(false);
    });
    if (b.dataset.sort === settings.sort) {
      $('sortRow').querySelectorAll('.fbtn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
    }
  });

  $('statusRow').querySelectorAll('.fbtn').forEach((b) => {
    b.addEventListener('click', () => applyStatusFilter(b.dataset.status));
    if (b.dataset.status === settings.statusFilter) {
      $('statusRow').querySelectorAll('.fbtn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
    }
  });

  function applyStatusFilter(s) {
    settings.statusFilter = s;
    $('statusRow').querySelectorAll('.fbtn').forEach((x) => x.classList.toggle('active', x.dataset.status === s));
    afterCityChange(null, { firstTodo: true });
    saveAll(false);
  }

  function cycleFilter() {
    const order = ['all', 'todo', 'good', 'maybe', 'bad'];
    const i = order.indexOf(settings.statusFilter);
    applyStatusFilter(order[(i + 1) % order.length]);
    showToast(`فیلتر: ${STATUS_LABEL[settings.statusFilter]}`);
  }

  // لایه‌های نقشه
  $('mapLayer').addEventListener('change', (e) => setBaseLayer(e.target.value));
  $('btnToggleLabels').addEventListener('click', toggleLabels);

  $('btnZoomIn').addEventListener('click', () => map.zoomIn());
  $('btnZoomOut').addEventListener('click', () => map.zoomOut());

  $('btnToggleStrip').addEventListener('click', () => {
    const w = $('stripwrap');
    w.classList.toggle('collapsed');
    $('btnToggleStrip').textContent = w.classList.contains('collapsed') ? '▼' : '▲';
    setTimeout(() => map.invalidateSize(), 60);
  });

  // کیبورد
  document.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';

    if (e.key === 'Escape') {
      if (M.mode !== 'off') {
        const had = M.pts.length > 0;
        mTeardownActive();
        M.pts = []; M.cursor = null;
        setMeasureMode('off');
        if (had) showToast('اندازه‌گیری لغو شد');
        return;
      }
      document.querySelectorAll('.modal-backdrop').forEach((m) => m.classList.add('hidden'));
      return;
    }
    if (anyModalOpen() || typing) return;

    // در حالت اندازه‌گیری، کلیدها به ابزار اختصاص دارند
    if (M.mode !== 'off') {
      if (e.key === 'Backspace') { e.preventDefault(); mRemoveLastVertex(); return; }
      if (e.key === 'Enter') { e.preventDefault(); mFinish(); return; }
      return;
    }

    // اعداد با e.code تا روی صفحه‌کلید فارسی هم کار کند
    if (e.code === 'Digit1' || e.code === 'Numpad1') { e.preventDefault(); setVerdict('good'); return; }
    if (e.code === 'Digit2' || e.code === 'Numpad2') { e.preventDefault(); setVerdict('maybe'); return; }
    if (e.code === 'Digit3' || e.code === 'Numpad3') { e.preventDefault(); setVerdict('bad'); return; }

    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (e.shiftKey) { const n = adjacentCity(1); if (n != null) goCity(n, { firstTodo: true }); }
      else next();
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (e.shiftKey) { const p = adjacentCity(-1); if (p != null) goCity(p, { firstTodo: true }); }
      else prev();
      return;
    }
    if (e.key === ' ') { e.preventDefault(); toggleSatMap(); return; }
    if (e.key === '?' || (e.key === '/' && e.shiftKey)) { e.preventDefault(); openModal('helpModal'); return; }

    switch (e.code) {
      case 'KeyU': e.preventDefault(); undo(); break;
      case 'KeyF': e.preventDefault(); cycleFilter(); break;
      case 'KeyS': e.preventDefault(); $('citySearch').focus(); break;
      case 'KeyN': e.preventDefault(); $('noteInput').focus(); break;
      case 'KeyC': e.preventDefault(); $('btnCopyCoords').click(); break;
      case 'KeyG': e.preventDefault(); { const a = $('lnkGoogle'); if (a.href) window.open(a.href, '_blank', 'noopener'); } break;
      case 'KeyA': e.preventDefault(); settings.autoAdvance = !settings.autoAdvance; $('setAutoAdvance').checked = settings.autoAdvance; saveAll(false); showToast(`پیمایش خودکار: ${settings.autoAdvance ? 'روشن' : 'خاموش'}`); break;
      case 'KeyL': e.preventDefault(); toggleLabels(); break;
      case 'KeyM': e.preventDefault(); cycleMeasure(); break;
      default: break;
    }
  });

  /* ---------------- راه‌اندازی ---------------- */
  function init() {
    state.order = sortedCityOrder();

    // بازگشت به آخرین مکان بررسی‌شده
    let startCity = state.order[0];
    if (uiState.lastCity) {
      const idx = D.cities.findIndex((c) => c.b === uiState.lastCity);
      if (idx >= 0) {
        startCity = idx;
        if (uiState.lastKey) {
          const pi = D.points.findIndex((p) => p.k === uiState.lastKey);
          if (pi >= 0 && D.points[pi].c === idx) {
            state._lastPi = pi;
          }
        }
      }
    }

    state.cityIdx = startCity;
    state.filtered = computeFiltered();
    if (state._lastPi != null) {
      const pos = state.filtered.indexOf(state._lastPi);
      state.pos = pos >= 0 ? pos : firstTodoPos();
    } else {
      state.pos = 0;
    }

    renderCityList();
    renderCityHeader();
    renderStrip();
    renderPoint();
    updateStats();
    renderStripActive();

    // وضعیت همگام‌سازی ابری
    if ($('setGhToken')) $('setGhToken').value = uiState.ghToken || '';
    if ($('setAuthor')) $('setAuthor').value = settings.author || '';
    if ($('setAutoSync')) $('setAutoSync').checked = settings.autoSync;
    if ($('setSyncInterval')) $('setSyncInterval').value = String(settings.syncInterval);
    if ($('setGistPublic')) $('setGistPublic').checked = settings.gistPublic;
    if ($('setGistUser')) $('setGistUser').value = gistUser();
    if ($('setPublicGistId')) $('setPublicGistId').value = uiState.publicGistId || '';
    renderSyncStatus();
    startAutoSync();
    if (settings.autoSync) {
      // همگام‌سازی اولیه: دریافت تغییرات همکاران هنگام باز شدن صفحه
      setTimeout(() => { syncTick(); }, 2500);
    }

    const p = currentPoint();
    if (p) setViewTo(p.y, p.x, Number(settings.zoom));
    else fitCity();

    setTimeout(() => map.invalidateSize(), 120);

    // راهنمای بار اول
    if (!uiState.seenHelp) {
      openModal('helpModal');
      uiState.seenHelp = true;
      saveAll(false);
    }
  }

  init();
})();
