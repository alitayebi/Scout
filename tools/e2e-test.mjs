// e2e-test.mjs — تست سرتاسری ابزار اسکات با مرورگر headless
// اجرا: node tools/e2e-test.mjs   (نیازمند اجرای سرور محلی روی پورت 8123)
const DEBUG = 'http://127.0.0.1:9222';
const APP = 'http://127.0.0.1:8123/index.html';

function fail(msg) { console.error('❌ ' + msg); process.exitCode = 1; }
function ok(msg) { console.log('✅ ' + msg); }

const tabs = await fetch(DEBUG + '/json').then((r) => r.json());
const tab = tabs.find((t) => t.type === 'page');
if (!tab) { fail('تب مرورگر پیدا نشد'); process.exit(1); }

const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
};
function send(method, params = {}) {
  return new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })); });
}
async function evalJs(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result && r.result.exceptionDetails) {
    return { error: JSON.stringify(r.result.exceptionDetails) };
  }
  return r.result && r.result.result ? r.result.result.value : undefined;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await send('Page.enable');
await send('Runtime.enable');

// stub سراسری fetch برای GitHub — تست‌ها بدون شبکه‌ی واقعی و قطعی
const BOOTSTRAP = `
  window.__gist = { calls: [], id: null, store: null, rev: 1, fail: false, pub: null };
  window.fetch = function (url, opts) {
    const u = String(url);
    window.__gist.calls.push({ u, m: (opts && opts.method) || 'GET', hasAuth: !!(opts && opts.headers && opts.headers.Authorization), inm: (opts && opts.headers && opts.headers['If-None-Match']) || null });
    const H = () => ({ get: () => null });
    return Promise.resolve({ ok: true, status: 200, headers: H(), json: () => Promise.resolve([]), text: () => Promise.resolve('{}') });
  };
`;

// شروع تمیز
await send('Page.navigate', { url: APP });
await sleep(1200);
await evalJs(BOOTSTRAP);
await evalJs('localStorage.clear()');
await send('Page.navigate', { url: APP });

// صبر تا بارگذاری کامل صفحه
let loaded = false;
for (let i = 0; i < 30; i++) {
  await sleep(500);
  loaded = await evalJs('!!document.getElementById("cityName") && typeof window.__measure === "object"');
  if (loaded) break;
}
if (!loaded) { fail('صفحه بارگذاری نشد: ' + APP); process.exit(1); }
await evalJs(BOOTSTRAP);
await sleep(500);

// ۱) بارگذاری پایه
let v = await evalJs('document.getElementById("cityName").textContent');
v === 'شهر تهران' ? ok('شهر اول = شهر تهران') : fail('cityName = ' + v);

// راهنمای بار اول باید باز باشد، سپس می‌بندیمش
v = await evalJs('!document.getElementById("helpModal").classList.contains("hidden")');
v === true ? ok('راهنمای بار اول نمایش داده شد') : fail('help modal not shown');
await evalJs('document.querySelector(\'[data-close="helpModal"]\').click()');
await sleep(200);
v = await evalJs('document.getElementById("helpModal").classList.contains("hidden")');
v === true ? ok('راهنما بسته شد') : fail('help modal still open');

v = await evalJs('document.querySelectorAll(".city-row").length');
v === 382 ? ok('فهرست شهرها: ۳۸۲ ردیف') : fail('city rows = ' + v);

v = await evalJs('document.querySelectorAll(".strip-item").length');
v === 42 ? ok('نوار مکان‌ها: ۴۲ مکان') : fail('strip items = ' + v);

const c1 = await evalJs('document.getElementById("ptCoords").textContent');
c1 && typeof c1 === 'string' && c1.includes(',') ? ok('مختصات مکان اول: ' + c1) : fail('coords = ' + JSON.stringify(c1));

// ۲) ثبت «خوب» + پیمایش خودکار
await evalJs('document.getElementById("btnGood").click()');
await sleep(700);
let idx = await evalJs('document.getElementById("pointIndex").textContent');
idx === '۲' ? ok('بعد از «خوب» → مکان بعدی (۲)') : fail('pointIndex = ' + idx);

let rev = await evalJs('Object.values(JSON.parse(localStorage.getItem("scout.reviews.v1")||"{}")).filter(r=>r&&r.v==="good").length');
rev === 1 ? ok('قضاوت «خوب» در حافظه ذخیره شد') : fail('good reviews = ' + rev);

const c2 = await evalJs('document.getElementById("ptCoords").textContent');
c2 !== c1 ? ok('نقشه به مکان بعدی رفت') : fail('coords did not change');

// ۳) «شاید» و «بد»
await evalJs('document.getElementById("btnMaybe").click()');
await sleep(500);
await evalJs('document.getElementById("btnBad").click()');
await sleep(500);
rev = await evalJs('JSON.parse(localStorage.getItem("scout.reviews.v1")||"{}")');
const count = Object.keys(rev || {}).length;
count === 3 ? ok('سه قضاوت ذخیره شد (خوب/شاید/بد)') : fail('reviews count = ' + count);

// ۴) یادداشت
await evalJs('var n=document.getElementById("noteInput"); n.value="تست یادداشت"; n.dispatchEvent(new Event("change"))');
await sleep(500);
const note = await evalJs('Object.values(JSON.parse(localStorage.getItem("scout.reviews.v1")||"{}")).some(r=>r&&r.n==="تست یادداشت")');
note === true ? ok('یادداشت ذخیره شد') : fail('note not saved');

// ۵) بازگشت (Undo) با کیبورد
await evalJs('document.dispatchEvent(new KeyboardEvent("keydown",{code:"KeyU",key:"u",bubbles:true}))');
await sleep(500);
rev = await evalJs('Object.keys(JSON.parse(localStorage.getItem("scout.reviews.v1")||"{}")).length');
rev === 3 ? ok('Undo آخرین قضاوت را برگرداند (۴ → ۳)') : fail('after undo count = ' + rev);

// ۶) فیلتر «انجام‌نشده»
await evalJs('document.querySelector(\'[data-status="todo"]\').click()');
await sleep(700);
const tag = await evalJs('document.getElementById("filterTag").textContent');
tag && tag.includes('انجام‌نشده') ? ok('فیلتر انجام‌نشده فعال شد') : fail('filterTag = ' + tag);
const total = await evalJs('document.getElementById("pointTotal").textContent');
total === '۴۰' ? ok('فیلتر: ۴۲ − ۲ قضاوت فعال = ۴۰ مکان باقی‌مانده') : fail('filtered total = ' + total);

// ۷) جستجوی شهر
await evalJs('var s=document.getElementById("citySearch"); s.value="شیراز"; s.dispatchEvent(new Event("input"))');
await sleep(500);
const found = await evalJs('document.querySelectorAll(".city-row").length');
found >= 1 ? ok('جستجوی «شیراز» نتیجه داد (' + found + ' شهر)') : fail('search found = ' + found);

// ۸) رفتن به شهر بعدی با Shift+Arrow
await evalJs('document.dispatchEvent(new KeyboardEvent("keydown",{code:"ArrowLeft",key:"ArrowLeft",shiftKey:true,bubbles:true}))');
await sleep(800);
const cn = await evalJs('document.getElementById("cityName").textContent');
cn === 'شهر تهران' ? fail('شهر عوض نشد') : ok('رفتن به شهر بعدی: ' + cn);

// ۹) ابزار اندازه‌گیری طول
await evalJs('window.__measure.clear(); window.__measure.setMode("length");');
await sleep(200);
v = await evalJs('document.getElementById("maprow").classList.contains("measure-on")');
v === true ? ok('حالت اندازه‌گیری طول فعال شد') : fail('measure-on not set');

await evalJs('window.__measure.addPoint(35.70, 51.40); window.__measure.addPoint(35.7009, 51.40);');
let mtxt = await evalJs('document.getElementById("mReadout").textContent');
mtxt && mtxt.includes('طول') && mtxt.includes('۱۰۰') ? ok('طول = ' + mtxt) : fail('length readout = ' + mtxt);

// حذف آخرین نقطه با Backspace
await evalJs('document.dispatchEvent(new KeyboardEvent("keydown",{code:"Backspace",key:"Backspace",bubbles:true}))');
await sleep(150);
mtxt = await evalJs('document.getElementById("mReadout").textContent');
mtxt && mtxt.includes('کلیک') ? ok('Backspace آخرین نقطه را حذف کرد') : fail('after backspace = ' + mtxt);

// پایان: نتیجه در یادداشت ثبت و اندازه‌گیری متوقف می‌شود
await evalJs('window.__measure.addPoint(35.7009, 51.40); window.__measure.finish();');
await sleep(150);
let lbl = await evalJs('document.querySelectorAll(".measure-label").length');
lbl === 1 ? ok('برچسب نتیجه روی نقشه ثبت شد') : fail('labels = ' + lbl);
const noteVal = await evalJs('document.getElementById("noteInput").value');
noteVal && noteVal.includes('طول') ? ok('نتیجه در یادداشت ثبت شد: ' + noteVal) : fail('note = ' + noteVal);
const modeOff = await evalJs('window.__measure.state.mode');
modeOff === 'off' ? ok('اندازه‌گیری متوقف شد') : fail('mode = ' + modeOff);

// ۱۰) بعد از پایان اندازه‌گیری، کیبورد دوباره کار می‌کند
const goodBefore = await evalJs('Object.values(JSON.parse(localStorage.getItem("scout.reviews.v1")||"{}")).filter(r=>r&&r.v==="good").length');
await evalJs('document.dispatchEvent(new KeyboardEvent("keydown",{code:"Digit1",key:"1",bubbles:true}))');
await sleep(600);
const goodAfter = await evalJs('Object.values(JSON.parse(localStorage.getItem("scout.reviews.v1")||"{}")).filter(r=>r&&r.v==="good").length');
goodAfter === goodBefore + 1 ? ok('کلید ۱ بعد از اندازه‌گیری کار کرد (کیبورد آزاد است)') : fail(`good ${goodBefore} -> ${goodAfter}`);

// ۱۱) اندازه‌گیری مساحت
await evalJs('window.__measure.setMode("area")');
await evalJs('window.__measure.addPoint(35.70,51.40); window.__measure.addPoint(35.70,51.4014); window.__measure.addPoint(35.7009,51.4014); window.__measure.addPoint(35.7009,51.40);');
mtxt = await evalJs('document.getElementById("mReadout").textContent');
mtxt && mtxt.includes('مساحت') && mtxt.includes('محیط') ? ok('مساحت و محیط = ' + mtxt) : fail('area readout = ' + mtxt);

await evalJs('window.__measure.finish();');
mtxt = await evalJs('document.getElementById("mReadout").textContent');
mtxt && mtxt.includes('مساحت') ? ok('نتیجه مساحت ثبت شد: ' + mtxt) : fail('area finish = ' + mtxt);
const note2 = await evalJs('document.getElementById("noteInput").value');
note2 && note2.includes('مساحت') ? ok('مساحت هم به یادداشت اضافه شد') : fail('note2 = ' + note2);

// ۱۲) پاک کردن اندازه‌گیری‌ها
await evalJs('window.__measure.clear();');
await sleep(150);
lbl = await evalJs('document.querySelectorAll(".measure-label").length');
const active2 = await evalJs('window.__measure.state.mode');
lbl === 0 && active2 === 'off' ? ok('پاک کردن اندازه‌گیری‌ها') : fail(`clear: labels=${lbl} mode=${active2}`);

// ۱۳) Space = جابه‌جایی ماهواره ↔ نقشه
const label1 = await evalJs('document.getElementById("mapLabel").textContent');
await evalJs('document.dispatchEvent(new KeyboardEvent("keydown",{code:"Space",key:" ",bubbles:true}))');
await sleep(400);
const label2 = await evalJs('document.getElementById("mapLabel").textContent');
label1 !== label2 && label2.includes('نقشه') ? ok(`Space: ${label1} -> ${label2}`) : fail(`space: ${label1} -> ${label2}`);
await evalJs('document.dispatchEvent(new KeyboardEvent("keydown",{code:"Space",key:" ",bubbles:true}))');
await sleep(400);
const label3 = await evalJs('document.getElementById("mapLabel").textContent');
label3 === label1 ? ok('Space برگشت به ماهواره') : fail(`space back: ${label3}`);

// ۱۴) همگام‌سازی ابری (GitHub Gist) — با fetch شبیه‌سازی‌شده
await evalJs(`
  window.__gist = { calls: [], id: null, store: {} };
  window.fetch = function (url, opts) {
    const u = String(url); const m = (opts && opts.method) || 'GET';
    const body = opts && opts.body ? JSON.parse(opts.body) : null;
    window.__gist.calls.push({ u, m, hasAuth: !!(opts && opts.headers && opts.headers.Authorization) });
    if (m === 'POST') {
      window.__gist.id = 'gist-abc123';
      window.__gist.store = body.files;
      return Promise.resolve({ ok: true, status: 201, json: () => Promise.resolve({ id: 'gist-abc123', files: {} }) });
    }
    if (m === 'PATCH') {
      window.__gist.store = body.files;
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ id: window.__gist.id }) });
    }
    if (u.indexOf('/gists') >= 0 && m === 'GET') {
      if (!window.__gist.id) return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([]) });
      const f = {};
      for (const k in window.__gist.store) f[k] = { content: window.__gist.store[k].content };
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ id: window.__gist.id, files: f }) });
    }
    return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({ message: 'not found' }) });
  };
`);
await evalJs('var t=document.getElementById("setGhToken"); t.value="test-token"; t.dispatchEvent(new Event("change"));');
await evalJs('document.getElementById("btnSyncUpload").click()');
await sleep(600);
const gid = await evalJs('window.__gist.id');
gid === 'gist-abc123' ? ok('ساخت Gist و آپلود بازبینی‌ها') : fail('gist id = ' + gid);
const hasAuth = await evalJs('window.__gist.calls.every(c => c.hasAuth)');
hasAuth === true ? ok('توکن در همه‌ی درخواست‌ها ارسال شد') : fail('auth headers missing');

// ۱۵) دریافت و ادغام از ابر
await evalJs(`
  window.__gist.store = { 'scout-reviews.json': { content: JSON.stringify({ reviews: { 'remote-1': { v: 'good', n: 'از ابر', t: Date.now() + 100000 } } }) } };
  document.getElementById("btnSyncDownload").click();
`);
await sleep(700);
const merged = await evalJs('JSON.parse(localStorage.getItem("scout.reviews.v1")||"{}")["remote-1"]');
merged && merged.n === 'از ابر' ? ok('ادغام بازبینی‌های دریافتی از ابر') : fail('merged = ' + JSON.stringify(merged));

// آپلود دوم باید PATCH بزند (Gist از قبل ساخته شده)
await evalJs('document.getElementById("btnSyncUpload").click()');
await sleep(500);
const usedPatch = await evalJs('window.__gist.calls.some(c => c.m === "PATCH")');
usedPatch === true ? ok('آپلود بعدی از PATCH استفاده کرد') : fail('no PATCH call');

// ۱۶) همگام‌سازی خودکار: با ثبت قضاوت، بدون دکمه آپلود می‌شود
await evalJs(`
  window.__gist.rev = window.__gist.rev || 1;
  window.__gist.fail = false;
  const oldFetch = window.fetch;
  window.fetch = function (url, opts) {
    const u = String(url); const m = (opts && opts.method) || 'GET';
    const body = opts && opts.body ? JSON.parse(opts.body) : null;
    const headers = (opts && opts.headers) || {};
    window.__gist.calls.push({ u, m, hasAuth: !!headers.Authorization, inm: headers['If-None-Match'] || null });
    const H = (etag) => ({ get: (k) => (k === 'ETag' ? etag : null) });
    if (window.__gist.fail) return Promise.resolve({ ok: false, status: 500, headers: H(null), json: () => Promise.resolve({ message: 'server error' }) });
    if (m === 'POST') {
      window.__gist.id = 'gist-abc123'; window.__gist.store = body.files; window.__gist.rev++;
      return Promise.resolve({ ok: true, status: 201, headers: H('W/"' + window.__gist.rev + '"'), json: () => Promise.resolve({ id: 'gist-abc123', files: {} }) });
    }
    if (m === 'PATCH') {
      window.__gist.store = body.files; window.__gist.rev++;
      return Promise.resolve({ ok: true, status: 200, headers: H('W/"' + window.__gist.rev + '"'), json: () => Promise.resolve({ id: window.__gist.id }) });
    }
    if (u.indexOf('/gists') >= 0 && m === 'GET') {
      if (u.indexOf('per_page') >= 0) {
        if (!window.__gist.id) return Promise.resolve({ ok: true, status: 200, headers: H(null), json: () => Promise.resolve([]) });
        return Promise.resolve({ ok: true, status: 200, headers: H(null), json: () => Promise.resolve([{ id: window.__gist.id, description: 'scout-reviews (اسکات مکان‌ها)', files: { 'scout-reviews.json': {} } }]) });
      }
      if (!window.__gist.id) return Promise.resolve({ ok: true, status: 200, headers: H(null), json: () => Promise.resolve([]) });
      const etag = 'W/"' + window.__gist.rev + '"';
      if (headers['If-None-Match'] === etag) return Promise.resolve({ ok: true, status: 304, headers: H(etag), json: () => Promise.resolve({}) });
      const f = {};
      for (const k in window.__gist.store) f[k] = { content: window.__gist.store[k].content };
      return Promise.resolve({ ok: true, status: 200, headers: H(etag), json: () => Promise.resolve({ id: window.__gist.id, files: f }) });
    }
    return Promise.resolve({ ok: false, status: 404, headers: H(null), json: () => Promise.resolve({ message: 'not found' }) });
  };
`);
await evalJs('var a=document.getElementById("setAuthor"); a.value="علی"; a.dispatchEvent(new Event("change"));');
await evalJs('window.__gist.calls = []; document.getElementById("btnGood").click();');
await sleep(6200);
const autoPushed = await evalJs('window.__gist.calls.some(c => c.m === "PATCH")');
const dirtyAfter = await evalJs('window.__sync.state.dirty');
autoPushed && dirtyAfter === false ? ok('قضاوت بدون دکمه به‌صورت خودکار آپلود شد') : fail(`autoPush=${autoPushed} dirty=${dirtyAfter}`);
const chipTxt = await evalJs('document.getElementById("syncChip").textContent');
chipTxt && chipTxt.includes('همگام') ? ok('وضعیت همگام‌سازی: ' + chipTxt) : fail('chip = ' + chipTxt);

// ۱۷) دریافت خودکار + تشخیص تعارض (جایگزینی ویرایش همگام‌نشده)
await evalJs(`
  window.__sync.reviews['conf-1'] = { v: 'good', n: 'محلی', t: Date.now(), by: 'علی' };
  window.__gist.store = { 'scout-reviews.json': { content: JSON.stringify({ reviews: { 'conf-1': { v: 'bad', n: 'از ابر', t: Date.now() + 5000, by: 'رضا' } } }) } };
  window.__sync.tick();
`);
await sleep(600);
const mg = await evalJs('({ over: window.__sync.lastMerge().overwritten.length, who: window.__sync.lastMerge().overwritten[0] && window.__sync.lastMerge().overwritten[0].remoteBy, v: window.__sync.reviews["conf-1"].v })');
mg && mg.over === 1 && mg.who === 'رضا' && mg.v === 'bad' ? ok('تعارض تشخیص داده شد و نسخه‌ی جدیدتر (رضا) برنده شد') : fail('merge = ' + JSON.stringify(mg));

// ۱۸) مسیر سریع ETag (304) و تلاش مجدد پس از خطا
await evalJs('window.__gist.calls = []; window.__sync.tick();');
await sleep(600);
const etagUsed = await evalJs('window.__gist.calls.some(c => c.inm)');
etagUsed === true ? ok('درخواست شرطی با ETag ارسال شد (مسیر سریع)') : fail('no If-None-Match');
await evalJs('window.__gist.fail = true; window.__sync.state.dirty = true; window.__sync.tick();');
await sleep(400);
const failState = await evalJs('({ n: window.__sync.state.failCount, e: !!window.__sync.state.lastError })');
failState && failState.n >= 1 && failState.e ? ok('خطا بی‌صدا ثبت و تلاش مجدد زمان‌بندی شد') : fail('fail state = ' + JSON.stringify(failState));
const errChip = await evalJs('document.getElementById("syncChip").textContent');
errChip && errChip.includes('خطا') ? ok('وضعیت خطا در چیپ نمایش داده شد: ' + errChip) : fail('chip = ' + errChip);
await evalJs('window.__gist.fail = false; window.__sync.state.dirty = true; window.__sync.tick();');
await sleep(600);
const rec = await evalJs('({ n: window.__sync.state.failCount, e: window.__sync.state.lastError })');
rec && rec.n === 0 && rec.e === null ? ok('پس از رفع مشکل، همگام‌سازی به حالت عادی برگشت') : fail('recovered = ' + JSON.stringify(rec));

// ۱۹) همگام‌سازی فوری بین تب‌ها (storage event)
await evalJs(`
  const all = Object.assign({}, window.__sync.reviews, { 'tab-1': { v: 'good', n: 'از تب دیگر', t: Date.now() } });
  window.dispatchEvent(new StorageEvent('storage', { key: 'scout.reviews.v1', newValue: JSON.stringify(all) }));
`);
await sleep(300);
const tabSynced = await evalJs('!!window.__sync.reviews["tab-1"]');
tabSynced === true ? ok('تغییر تب دیگر بلافاصله اعمال شد') : fail('tab sync failed');
await evalJs('window.__sync.stop()');

// ۲۰) نمایش زنده‌ی فقط-خواندنی — بدون توکن، رکوردها از Gist عمومی می‌آیند
await evalJs(`
  window.__sync.state.discoverCooldownUntil = 0;
  window.__gist.pub = { rev: 1, content: JSON.stringify({ reviews: { 'live-1': { v: 'good', n: 'رکورد زنده', t: Date.now() + 100000, by: 'رضا' } } }) };
  window.fetch = function (url, opts) {
    const u = String(url); const m = (opts && opts.method) || 'GET';
    const headers = (opts && opts.headers) || {};
    window.__gist.calls.push({ u, m, hasAuth: !!headers.Authorization, inm: headers['If-None-Match'] || null });
    const H = (etag) => ({ get: (k) => (k === 'ETag' ? etag : null) });
    if (u.indexOf('/users/') >= 0 && u.indexOf('/gists') >= 0) {
      return Promise.resolve({ ok: true, status: 200, headers: H(null), json: () => Promise.resolve([{ id: 'pub-1', description: 'scout-reviews (اسکات مکان‌ها)', public: true, files: { 'scout-reviews.json': {} } }]), text: () => Promise.resolve('') });
    }
    if (u.indexOf('gist.githubusercontent.com') >= 0) {
      const etag = 'W/"pub' + window.__gist.pub.rev + '"';
      if (headers['If-None-Match'] === etag) return Promise.resolve({ ok: true, status: 304, headers: H(etag), text: () => Promise.resolve(''), json: () => Promise.resolve({}) });
      return Promise.resolve({ ok: true, status: 200, headers: H(etag), text: () => Promise.resolve(window.__gist.pub.content), json: () => Promise.resolve({}) });
    }
    return Promise.resolve({ ok: false, status: 404, headers: H(null), json: () => Promise.resolve({ message: 'not found' }), text: () => Promise.resolve('') });
  };
`);
await evalJs('var t=document.getElementById("setGhToken"); t.value=""; t.dispatchEvent(new Event("change"));');
await sleep(200);
await evalJs('window.__sync.tick()');
await sleep(600);
const live1 = await evalJs('window.__sync.reviews["live-1"] && window.__sync.reviews["live-1"].n');
live1 === 'رکورد زنده' ? ok('نمایش زنده: رکوردها بدون توکن دریافت شد') : fail('live = ' + live1);
const ro1 = await evalJs('window.__sync.isReadOnly()');
ro1 === true ? ok('حالت فقط-خواندنی فعال شد') : fail('isReadOnly = ' + ro1);
const chipLive = await evalJs('document.getElementById("syncChip").textContent');
chipLive && chipLive.indexOf('فقط-خواندنی') >= 0 ? ok('وضعیت: ' + chipLive) : fail('chip = ' + chipLive);

// ۲۱) فقط-خواندنی: قضاوت/یادداشت ذخیره نمی‌شود + درخواست شرطی نمایش زنده
const cntBefore = await evalJs('Object.keys(window.__sync.reviews).length');
await evalJs('document.getElementById("btnGood").click();');
await sleep(300);
const cntAfter = await evalJs('Object.keys(window.__sync.reviews).length');
cntAfter === cntBefore ? ok('در حالت فقط-خواندنی قضاوت ثبت نمی‌شود') : fail(`count ${cntBefore} -> ${cntAfter}`);
const noteRO = await evalJs('document.getElementById("noteInput").readOnly');
noteRO === true ? ok('فیلد یادداشت قفل است') : fail('note readOnly = ' + noteRO);
await evalJs('window.__gist.calls = []; window.__sync.tick();');
await sleep(600);
const raw304 = await evalJs('window.__gist.calls.some(c => c.u.indexOf("gist.githubusercontent.com") >= 0 && !!c.inm)');
raw304 === true ? ok('درخواست شرطی (ETag) برای نمایش زنده ارسال شد') : fail('no If-None-Match on raw');

// ۲۲) با وارد کردن توکن، ویرایش دوباره فعال می‌شود
await evalJs('var t=document.getElementById("setGhToken"); t.value="test-token"; t.dispatchEvent(new Event("change"));');
await sleep(200);
const ro2 = await evalJs('window.__sync.isReadOnly()');
ro2 === false ? ok('با توکن، حالت ویرایش فعال شد') : fail('isReadOnly = ' + ro2);
const cntB2 = await evalJs('Object.keys(window.__sync.reviews).length');
await evalJs('document.getElementById("btnGood").click();');
await sleep(400);
const cntA2 = await evalJs('Object.keys(window.__sync.reviews).length');
cntA2 === cntB2 + 1 ? ok('قضاوت با توکن ثبت شد') : fail(`count ${cntB2} -> ${cntA2}`);

// ۲۳) مهاجرت خودکار: Gist مخفی → Gist عمومی (فعال‌سازی نمایش زنده بدون اقدام کاربر)
await evalJs(`
  window.__gist.calls = [];
  window.__gist.store = null;
  window.__sync.ui.gistIsPublic = false;
  window.__sync.ui.publicGistId = null;
  window.__sync.state.discoverCooldownUntil = 0;
  window.fetch = function (url, opts) {
    const u = String(url); const m = (opts && opts.method) || 'GET';
    const body = opts && opts.body ? JSON.parse(opts.body) : null;
    window.__gist.calls.push({ u, m, pub: body ? body.public : null });
    const H = () => ({ get: () => null });
    if (u.indexOf('/users/') >= 0) return Promise.resolve({ ok: true, status: 200, headers: H(), json: () => Promise.resolve([]), text: () => Promise.resolve('') });
    if (m === 'POST') { window.__gist.id = 'pub-mig-1'; window.__gist.store = body.files; return Promise.resolve({ ok: true, status: 201, headers: H(), json: () => Promise.resolve({ id: 'pub-mig-1', files: {} }), text: () => Promise.resolve('') }); }
    if (m === 'PATCH') { window.__gist.store = body.files; return Promise.resolve({ ok: true, status: 200, headers: H(), json: () => Promise.resolve({ id: window.__gist.id }), text: () => Promise.resolve('') }); }
    if (u.indexOf('/gists') >= 0) return Promise.resolve({ ok: true, status: 200, headers: H(), json: () => Promise.resolve({ id: 'old-secret', public: false, files: { 'scout-reviews.json': { content: JSON.stringify({ reviews: {} }) } } }), text: () => Promise.resolve('') });
    return Promise.resolve({ ok: false, status: 404, headers: H(), json: () => Promise.resolve({ message: 'nf' }), text: () => Promise.resolve('') });
  };
`);
await evalJs('document.getElementById("btnSyncUpload").click();');
await sleep(800);
const mig = await evalJs('({ pid: window.__sync.ui.publicGistId, made: window.__gist.calls.some(c => c.m === "POST" && c.pub === true) })');
mig && mig.pid === 'pub-mig-1' && mig.made ? ok('مهاجرت خودکار: Gist عمومی ساخته شد و نمایش زنده فعال شد') : fail('migration = ' + JSON.stringify(mig));

// ۲۴) محدودیت نرخ: جستجوی منبع عمومی با cooldown تکرار نمی‌شود
await evalJs(`
  window.__sync.ui.publicGistId = null;
  window.__sync.ui.gistIsPublic = undefined;
  window.__sync.state.discoverCooldownUntil = 0;
  window.__gist.calls = [];
  var t=document.getElementById("setGhToken"); t.value=""; t.dispatchEvent(new Event("change"));
  window.__sync.tick();
`);
await sleep(500);
await evalJs('window.__sync.tick();');
await sleep(500);
const disc = await evalJs('window.__gist.calls.filter(c => c.u.indexOf("/users/") >= 0).length');
disc <= 1 ? ok('جستجوی منبع عمومی با cooldown مدیریت می‌شود (' + disc + ' درخواست)') : fail('discovery calls = ' + disc);

// ۲۵) شناسه‌ی دستی Gist عمومی — بدون هیچ درخواست API
await evalJs(`
  window.__gist.calls = [];
  window.__sync.state.discoverCooldownUntil = Date.now() + 600000;
  window.__sync.ui.publicGistId = 'pub-9';
  window.__sync.state.pubEtag = null;
  window.fetch = function (url, opts) {
    const u = String(url);
    window.__gist.calls.push({ u, m: (opts && opts.method) || 'GET' });
    const H = () => ({ get: () => null });
    if (u.indexOf('gist.githubusercontent.com') >= 0 && u.indexOf('pub-9') >= 0) {
      return Promise.resolve({ ok: true, status: 200, headers: H(), text: () => Promise.resolve(JSON.stringify({ reviews: { 'manual-1': { v: 'maybe', n: 'با شناسه دستی', t: Date.now() } } })), json: () => Promise.resolve({}) });
    }
    return Promise.resolve({ ok: false, status: 404, headers: H(), text: () => Promise.resolve(''), json: () => Promise.resolve({ message: 'nf' }) });
  };
  window.__sync.tick();
`);
await sleep(600);
const manual = await evalJs('({ got: !!window.__sync.reviews["manual-1"], api: window.__gist.calls.some(c => c.u.indexOf("/users/") >= 0) })');
manual && manual.got && manual.api === false ? ok('شناسه‌ی دستی Gist بدون جستجوی API کار می‌کند') : fail('manual = ' + JSON.stringify(manual));
await evalJs('window.__sync.stop();');

console.log('\nپایان تست');
ws.close();
process.exit(process.exitCode || 0);
