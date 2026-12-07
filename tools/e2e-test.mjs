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
// شروع تمیز
await send('Page.navigate', { url: APP });
await sleep(3000);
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

console.log('\nپایان تست');
ws.close();
process.exit(process.exitCode || 0);
