(function () {
'use strict';

/* ---- older phones (Android 6, 7 ...) ----
   Flex "gap" (Chrome 84 and newer) is missing in old WebViews: the page adds the class "nogap"
   and the CSS block for older phones uses margins instead. */
(function () {
  try {
    const d = document.createElement('div');
    d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
    d.appendChild(document.createElement('span')); d.appendChild(document.createElement('span'));
    document.body.appendChild(d);
    const ok = d.scrollHeight === 1;
    document.body.removeChild(d);
    if (!ok) document.documentElement.className += ' nogap';
  } catch (e) {}
})();

/* ============================================================
   1. HELPERS + CONFIG (same values as the other pages)
============================================================ */
const $ = id => document.getElementById(id);
const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const naira = n => '\u20A6' + Number(n || 0).toLocaleString('en-NG', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const naira2 = n => '\u20A6' + Number(n || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'k' : String(Math.round(n));
const mem = {};
const store = {
  get(k){ try { return localStorage.getItem(k); } catch(e){ return k in mem ? mem[k] : null; } },
  set(k,v){ try { localStorage.setItem(k,v); } catch(e){ mem[k] = String(v); } },
  del(k){ try { localStorage.removeItem(k); } catch(e){ delete mem[k]; } }
};
const readJSON = k => { try { return JSON.parse(store.get(k)); } catch(e){ return null; } };

const API_BASE = 'https://api.subhub.ng/api';
const TOKEN_KEY = 'sh_access_token';
const REFRESH_KEY = 'sh_refresh_token';
const DEVICE_KEY = 'sh_device_id';
const LOGIN_URL = '/';
const DASH_URL = '/app/index.html';
const LOGO_URL = '/logo.png';
const EP = { refresh: '/auth/refresh-token', analytics: '/analytics', budget: '/analytics/budget' };
const goTo = u => { window.location.href = u; };
const goLogin = () => { window.location.replace(LOGIN_URL); };

const P = {
  back:'<path d="M19 12H5M11 6l-6 6 6 6"/>', x:'<path d="M6 6l12 12M18 6 6 18"/>', chev:'<path d="m9 6 6 6-6 6"/>',
  moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  download:'<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  check:'<path d="M5 12.5 10 17 19 7"/>', info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.8" r="1" fill="currentColor" stroke="none"/>',
  warn:'<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/>',
  swap:'<path d="M4 7h13"/><path d="M14 3.8l3 3.2-3 3.2"/><path d="M20 17H7"/><path d="M10 13.8l-3 3.2 3 3.2"/>',
  trend:'<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  pie:'<path d="M12 3v9h9"/><path d="M20.5 15A9 9 0 1 1 9 3.5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  users:'<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17.5" cy="9" r="2.4"/><path d="M17 14.6c2.5.2 4 2 4 4.4"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
  bolt:'<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  bulb:'<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  shield:'<path d="M12 3l8 3v6c0 5-3.4 8.4-8 9-4.6-.6-8-4-8-9V6l8-3z"/><path d="m9 12 2 2 4-4"/>',
  wallet:'<path d="M3 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2h-3.2a2.2 2.2 0 0 0 0 4.4H19V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><circle cx="16.4" cy="13.2" r="1" fill="currentColor" stroke="none"/>',
  gift:'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9"/><path d="M12 8v13"/><path d="M12 8H7.5a2.5 2.5 0 1 1 2.5-2.5V8"/><path d="M12 8h4.5A2.5 2.5 0 1 0 14 5.5V8"/>',
  sheet:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  code:'<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
  inbox:'<path d="M3 13l3-8h12l3 8"/><path d="M3 13v6h18v-6h-5l-1 2h-6l-1-2H3z"/>'
};
const ico = n => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>';
const fillIcons = root => (root || document).querySelectorAll('[data-ico]').forEach(e => { e.innerHTML = ico(e.dataset.ico); });

/* Dates are shown in Nigerian time, the same time the server uses for days, weeks and months */
function fmt(ts, o){
  try { return new Date(ts).toLocaleDateString('en-GB', Object.assign({ timeZone: 'Africa/Lagos' }, o)); }
  catch (e) { return new Date(ts).toLocaleDateString('en-GB', o); }
}
const fmtD = ts => fmt(ts, { day: 'numeric', month: 'short' });

/* ============================================================
   2. NATIVE BRIDGES (feature detected, so the page also works in a normal browser)
============================================================ */
const lastFb = {};
function feedback(type) {
  const now = Date.now();
  if (lastFb[type] && now - lastFb[type] < 80) return;
  lastFb[type] = now;
  try {
    if (window.AndroidFeedback && window.AndroidFeedback.play) { window.AndroidFeedback.play(type); return; }
    if (navigator.vibrate) navigator.vibrate(type === 'error' ? [90, 50, 90, 50, 200] : type === 'success' ? [35, 60, 35] : 15);
  } catch (e) {}
}
const vibrate = () => feedback('error');

function downloadFile(url, name, b64, mime){
  try { if (window.AndroidDownload && window.AndroidDownload.saveFile) { window.AndroidDownload.saveFile(b64, name, mime); toast('Saved', 'Look in your Downloads folder.', 'success'); return; } } catch (e) {}
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); document.body.removeChild(a);
  toast('Downloaded', name, 'success');
}
function saveText(name, text, mime){ const b64 = btoa(unescape(encodeURIComponent(text))); downloadFile('data:' + mime + ';base64,' + b64, name, b64, mime); }

/* Processing loader: shows our logo while something is being done. Calls can overlap. */
let procN = 0, procEl = null;
function showProc(title, text){
  procN++;
  if (!procEl) {
    procEl = el('div', 'proc-ov'); procEl.setAttribute('role', 'alert'); procEl.setAttribute('aria-busy', 'true');
    procEl.innerHTML = '<div class="loader"><div class="loader-orb"><div class="loader-spin"></div><div class="loader-logo-wrap"></div></div><div class="loader-text"><strong></strong><span></span></div></div>';
    const wrap = procEl.querySelector('.loader-logo-wrap'), im = new Image();
    im.className = 'loader-logo'; im.alt = '';
    im.onerror = () => { wrap.innerHTML = '<div class="proc-fb">S</div>'; };
    im.src = LOGO_URL; wrap.appendChild(im);
    document.body.appendChild(procEl);
  }
  procEl.querySelector('strong').textContent = title || 'Please wait';
  procEl.querySelector('span').textContent = text || 'Processing...';
  let done = false;
  return function hideProc(){ if (done) return; done = true; procN = Math.max(0, procN - 1); if (!procN && procEl) { procEl.remove(); procEl = null; } };
}

/* ============================================================
   3. REQUESTS, TOKENS, REFRESH, SESSION EXPIRY (same behaviour as the other pages)
============================================================ */
function timedFetch(url, init, ms) {
  if (typeof AbortController === 'undefined') return fetch(url, init);
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  return fetch(url, Object.assign({}, init, { signal: ctl.signal })).then(
    r => { clearTimeout(t); return r; },
    e => { clearTimeout(t); throw e; }
  );
}
let sessionEnded = false;
function endSession(title, message) {
  if (sessionEnded) return;
  sessionEnded = true;
  try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(REFRESH_KEY); } catch (e) {}
  clearCache();
  toast(title || 'Session expired', message || 'Please login again', 'error');
  setTimeout(goLogin, 2500);
}
let refreshing = null;
function refreshAccess() {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const rt = localStorage.getItem(REFRESH_KEY);
    if (!rt) return { ok: false, expired: true };
    try {
      const res = await timedFetch(API_BASE + EP.refresh, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: rt }) }, 20000);
      let data = {}; try { data = await res.json(); } catch (e) {}
      if (res.ok && data.success && data.accessToken) {
        localStorage.setItem(TOKEN_KEY, data.accessToken);
        if (data.refreshToken) localStorage.setItem(REFRESH_KEY, data.refreshToken);
        return { ok: true };
      }
      if (res.status === 401 || data.code === 'REFRESH_TOKEN_EXPIRED' || data.code === 'INVALID_TOKEN') return { ok: false, expired: true };
      return { ok: false, expired: false };
    } catch (e) { return { ok: false, expired: false }; }
  })();
  const clear = () => { refreshing = null; };
  refreshing.then(clear, clear);
  return refreshing;
}
const netFail = e => ({ ok: false, status: 0, network: true, timeout: !!(e && e.name === 'AbortError'), data: { success: false, message: 'Connection problem. Please check your internet and try again.' } });
async function api(path, opts) {
  opts = opts || {};
  const send = async () => {
    const headers = { 'Accept': 'application/json' };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    const t = localStorage.getItem(TOKEN_KEY);
    if (t) headers['Authorization'] = 'Bearer ' + t;
    let did = ''; try { did = localStorage.getItem(DEVICE_KEY) || ''; } catch (e) {}
    if (did) headers['X-Device-Id'] = did;
    const res = await timedFetch(API_BASE + path, { method: opts.method || 'GET', headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined }, opts.timeout || 30000);
    let data = {}; try { data = await res.json(); } catch (e) {}
    return { ok: res.ok, status: res.status, data: data || {} };
  };
  let r;
  try { r = await send(); } catch (e) { return netFail(e); }
  if (r.status === 401) {
    const code = r.data && r.data.code;
    if (code === 'ACCOUNT_SUSPENDED') { endSession('Account suspended', r.data.message || 'Your account has been suspended, contact support'); return r; }
    if (code === 'ACCESS_TOKEN_EXPIRED' || code === 'INVALID_TOKEN') {
      const rf = await refreshAccess();
      if (rf.ok) {
        try { r = await send(); } catch (e) { return netFail(e); }
        const c2 = r.data && r.data.code;
        if (r.status === 401 && (c2 === 'ACCESS_TOKEN_EXPIRED' || c2 === 'INVALID_TOKEN')) endSession();
      } else if (rf.expired) endSession();
      else return netFail();
    }
  }
  return r;
}
const failMsg = (r, fallback) => r.network ? 'No connection. Check your internet and try again.' : ((r.data && r.data.message) || fallback);

/* One call: shows the logo loader if msg is given, returns the data, or throws an Error with status and code filled in. */
async function req(path, opts, msg){
  const hide = msg ? showProc(msg[0], msg[1]) : null;
  try {
    const r = await api(path, opts);
    if (!r.ok || (r.data && r.data.success === false)) {
      throw Object.assign(new Error(failMsg(r, 'Something went wrong, please try again')), { status: r.status, code: r.data && r.data.code, network: !!r.network });
    }
    return r.data;
  } finally { if (hide) hide(); }
}

/* ---------- cache: the last answer is kept on the phone and shown at once; it is refreshed quietly ---------- */
const CACHE_KEY = 'sh_analytics_data', PREFS_KEY = 'sh_analytics_prefs', FRESH_MS = 45000, KEEP = 8;
const tokenUid = () => {                                  // who is logged in, so another account never sees this cache
  try { const p = (localStorage.getItem(TOKEN_KEY) || '').split('.')[1]; return p ? String(JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/'))).id || '') : ''; }
  catch (e) { return ''; }
};
let cache = { uid: '', items: {} };
function loadCache(){ const c = readJSON(CACHE_KEY); if (c && c.uid && c.uid === tokenUid() && c.items) cache = c; }
function cacheGet(k){ return cache.items[k] || null; }
function cacheSet(k, v){
  cache.uid = tokenUid(); cache.items[k] = { ts: Date.now(), v: v };
  const keys = Object.keys(cache.items);
  if (keys.length > KEEP) { keys.sort((a, b) => cache.items[a].ts - cache.items[b].ts); delete cache.items[keys[0]]; }
  store.set(CACHE_KEY, JSON.stringify(cache));
}
function clearCache(){ cache = { uid: '', items: {} }; store.del(CACHE_KEY); }

/* ============================================================
   4. TOAST + SHEET
============================================================ */
function toast(title, msg, type, ms){
  type = type || 'info'; ms = ms || 3500;
  if (type === 'success') feedback('success'); else if (type === 'error' || type === 'warn') feedback('error');
  const icons = { success:'check', error:'x', info:'info', warn:'warn' };
  const t = el('div', 'toast ' + type);
  t.innerHTML = '<span class="t-i">' + ico(icons[type] || 'info') + '</span><div style="flex:1;min-width:0"><b>' + esc(title) + '</b>' + (msg ? '<span class="m">' + esc(msg) + '</span>' : '') + '</div><i class="t-bar" style="animation-duration:' + ms + 'ms"></i>';
  const out = () => { if (t.classList.contains('out')) return; t.classList.add('out'); setTimeout(() => t.remove(), 260); };
  t.addEventListener('click', out); $('toasts').appendChild(t); setTimeout(out, ms);
}
let openOv = null;
function sheet(html, opts){
  opts = opts || {};
  closeSheet();
  const ov = el('div', 'ov'), sh = el('div', 'sheet');
  sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  sh.innerHTML = '<span class="grab"></span><button class="sheet-x" type="button" aria-label="Close">' + ico('x') + '</button>' + html;
  ov.appendChild(sh); document.body.appendChild(ov); document.body.classList.add('lock');
  fillIcons(sh);
  const ctl = { ov, sh, locked: false, close(force){ if (ctl.locked && !force) return; ov.remove(); document.body.classList.remove('lock'); if (openOv === ctl) openOv = null; if (opts.onClose) opts.onClose(); } };
  sh.querySelector('.sheet-x').addEventListener('click', () => ctl.close());
  ov.addEventListener('click', e => { if (e.target === ov) ctl.close(); });
  openOv = ctl; return ctl;
}
function closeSheet(){ if (openOv) openOv.close(true); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && openOv && !openOv.locked) openOv.close(); });
function setLoading(btn, on){ btn.disabled = on; btn.classList.toggle('loading', on); }
const btnHtml = (id, label) => '<button type="button" class="btn btn-primary" id="' + id + '"><span class="spinner"></span><span class="lbl">' + label + '</span></button>';

/* ============================================================
   5. STATE + CONSTANTS
============================================================ */
const PERIODS = [[7, '7 days', 'Last 7 days'], [30, '30 days', 'Last 30 days'], [90, '90 days', 'Last 90 days'], [365, '12 months', 'Last 12 months']];
const CHIPS = [['all', 'All'], ['data', 'Data'], ['airtime', 'Airtime'], ['cable', 'Cable'], ['electricity', 'Electricity'], ['exam', 'Exam'], ['epin', 'Recharge cards'], ['sms', 'SMS']];
const TYPES = {
  data:{ label:'Data', c:'#00aaff' }, airtime:{ label:'Airtime', c:'#00c07a' }, cable:{ label:'Cable TV', c:'#8b5cf6' },
  electricity:{ label:'Electricity', c:'#f59e0b' }, exam:{ label:'Exam PIN', c:'#ff4d8d' }, epin:{ label:'Recharge card', c:'#4fc4ff' }, sms:{ label:'Bulk SMS', c:'#35d49b' }
};
const NETS = { mtn:['MTN', '#ffcb05'], airtel:['Airtel', '#e4002b'], glo:['Glo', '#00a651'], '9mobile':['9mobile', '#006b3f'] };
const typeOf = t => TYPES[t] || { label: String(t || 'Other'), c: '#8096b8' };
const netOf = n => NETS[n] || [String(n || 'Other'), '#8096b8'];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const BLK = ['Morning', 'Afternoon', 'Evening', 'Night'];
const TINTS = ['t-blue', 't-green', 't-amber', 't-purple', 't-pink'];
const tintOf = n => TINTS[Array.from(String(n)).reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
const initials = n => String(n || '?').split(' ').slice(0, 2).map(w => w.charAt(0)).join('').toUpperCase();

const st = { p: 30, t: 'all', cmp: true };
let raw = null, views = {}, data = null, loading = true, failed = null, stale = false, reqId = 0, lastLoad = 0, CTX = null;

/* ============================================================
   6. DRAW THE PAGE
============================================================ */
function dl(cur, prev, lower){
  if (!st.cmp) return '';
  if (!prev) return cur ? '<span class="dl n">new</span>' : '';
  const p = (cur - prev) / prev * 100; if (Math.abs(p) < .5) return '<span class="dl n">0%</span>';
  const up = p > 0, cls = lower ? (up ? 'w' : 'g') : (up ? 'g' : 'b');
  return '<span class="dl ' + cls + '">' + (up ? '\u2191 ' : '\u2193 ') + Math.abs(Math.round(p)) + '%</span>';
}
function renderPeriod(){
  $('period').innerHTML = PERIODS.map(p => '<button role="tab" data-p="' + p[0] + '" class="' + (st.p === p[0] ? 'on' : '') + '" aria-selected="' + (st.p === p[0]) + '">' + p[1] + '</button>').join('');
}
function renderChips(){
  $('chips').innerHTML = '<button class="ch cmp ' + (st.cmp ? 'on' : '') + '" data-t="cmp">' + ico('swap') + 'Compare</button>' + CHIPS.map(c => '<button class="ch ' + (st.t === c[0] ? 'on' : '') + '" data-t="' + c[0] + '">' + c[1] + '</button>').join('');
}
function periodLabel(){ return PERIODS.filter(p => p[0] === st.p)[0][2]; }

function renderHero(){
  const H = $('hero');
  $('exportBtn').disabled = !data;
  if (!data) { H.hidden = !!failed; H.innerHTML = '<div class="sk" style="height:196px;background-color:rgba(255,255,255,.08);border-radius:14px"></div>'; return; }
  H.hidden = false;
  const t = data.totals;
  H.innerHTML = '<small>Total spent \u00B7 ' + periodLabel() + '</small><div class="big">' + naira(t.spent) + '</div>' + (st.cmp ? '<div class="vs">' + dl(t.spent, t.prevSpent, true) + '<span>vs ' + naira(t.prevSpent) + ' before</span></div>' : '') +
    '<div class="two"><div class="pill2"><small>Orders</small><b>' + t.count + '</b>' + dl(t.count, t.prevCount, false) + '</div><div class="pill2"><small>Avg order</small><b>' + naira(t.avg) + '</b>' + dl(t.avg, t.prevAvg, true) + '</div><div class="pill2"><small>Success rate</small><b>' + Math.round(t.successRate) + '%</b></div></div>' +
    '<div class="two"><div class="pill2"><small>Wallet funded</small><b>' + naira(t.funded) + '</b></div><div class="pill2"><small>Savings</small><b>' + naira(t.savings) + '</b></div><div class="pill2"><small>Largest</small><b>' + (t.largest ? naira(t.largest.amount) : '-') + '</b></div></div>';
}

/* ---- trend chart ---- */
const CW = 320, CH = 150, PL = 30, PR = 8, PT = 10, PB = 8;
function curve(p){
  if (p.length < 2) return ''; const f = v => v.toFixed(1); let d = 'M' + f(p[0][0]) + ',' + f(p[0][1]);
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2, cl = y => Math.min(CH - PB, Math.max(PT, y));
    d += ' C' + f(p1[0] + (p2[0] - p0[0]) / 6) + ',' + f(cl(p1[1] + (p2[1] - p0[1]) / 6)) + ' ' + f(p2[0] - (p3[0] - p1[0]) / 6) + ',' + f(cl(p2[1] - (p3[1] - p1[1]) / 6)) + ' ' + f(p2[0]) + ',' + f(p2[1]);
  }
  return d;
}
const bAxis = (b, mode, n) => mode === 'month' ? fmt(b.start, { month: 'short' }) : (mode === 'day' && n === 7) ? fmt(b.start, { weekday: 'short' }) : fmtD(b.start);
const bLabel = (b, mode) => mode === 'month' ? fmt(b.start, { month: 'long', year: 'numeric' }) : mode === 'week' ? fmtD(b.start) + ' - ' + fmtD(b.end) : fmt(b.start, { weekday: 'short', day: 'numeric', month: 'short' });
function trendHtml(d){
  const b = d.buckets, n = b.length, mode = d.range.mode;
  if (n < 2) return '';
  let top = 1; b.forEach(x => { if (x.spent > top) top = x.spent; if (st.cmp && x.prev > top) top = x.prev; });
  const mx = top * 1.1, X = i => PL + i * (CW - PL - PR) / (n - 1), Y = v => CH - PB - (v / mx) * (CH - PT - PB);
  CTX = { X: X, Y: Y };
  const pts = b.map((x, i) => [X(i), Y(x.spent)]), pp = b.map((x, i) => [X(i), Y(x.prev)]);
  const grid = [0, .5, 1].map(f => '<line x1="' + PL + '" x2="' + (CW - PR) + '" y1="' + Y(top * f).toFixed(1) + '" y2="' + Y(top * f).toFixed(1) + '" stroke="var(--border)" stroke-dasharray="3 4"/><text x="' + (PL - 5) + '" y="' + (Y(top * f) + 3).toFixed(1) + '" text-anchor="end" font-size="8.5" font-weight="600" fill="var(--muted)">' + (f ? compact(top * f) : '0') + '</text>').join('');
  const area = curve(pts) + ' L' + X(n - 1).toFixed(1) + ',' + (CH - PB) + ' L' + X(0).toFixed(1) + ',' + (CH - PB) + ' Z';
  const step = Math.ceil(n / 6);
  const xl = b.map((x, i) => (n - 1 - i) % step === 0 ? '<span style="left:' + (X(i) / CW * 100).toFixed(1) + '%">' + bAxis(x, mode, n) + '</span>' : '').join('');
  return '<section class="card sec rise" style="--d:40ms"><div class="sh"><span class="ib">' + ico('trend') + '</span><div><h3>Spending trend</h3><small>Touch the chart to see details</small></div></div>' +
    '<div class="cht" id="cht"><svg viewBox="0 0 ' + CW + ' ' + CH + '"><defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00aaff" stop-opacity=".32"/><stop offset="1" stop-color="#00aaff" stop-opacity="0"/></linearGradient></defs>' + grid +
    '<path d="' + area + '" fill="url(#ag)"/>' + (st.cmp ? '<path d="' + curve(pp) + '" fill="none" stroke="var(--muted)" stroke-width="1.6" stroke-dasharray="4 4" stroke-linecap="round"/>' : '') +
    '<path d="' + curve(pts) + '" fill="none" stroke="#00aaff" stroke-width="2.4" stroke-linecap="round"/><line id="vl" y1="' + PT + '" y2="' + (CH - PB) + '" stroke="var(--muted)" stroke-dasharray="2 3" opacity="0"/><circle id="dt" r="4.5" fill="#00aaff" stroke="var(--surface)" stroke-width="2" opacity="0"/></svg><div class="tip" id="tip" hidden></div></div>' +
    '<div class="xl">' + xl + '</div><div class="lg2"><span>This period</span>' + (st.cmp ? '<span class="pv">Previous</span>' : '') + '</div></section>';
}
function bindChart(){
  const box = $('cht'); if (!box || !data || !CTX) return;
  const svg = box.querySelector('svg'), vl = svg.querySelector('#vl'), dt = svg.querySelector('#dt'), tip = $('tip'), b = data.buckets, n = b.length, mode = data.range.mode;
  const show = e => {
    const r = box.getBoundingClientRect(), f = (e.clientX - r.left) / r.width * CW;
    let i = Math.round((f - PL) / ((CW - PL - PR) / (n - 1))); i = Math.max(0, Math.min(n - 1, i));
    const x = CTX.X(i), y = CTX.Y(b[i].spent);
    vl.setAttribute('x1', x); vl.setAttribute('x2', x); vl.setAttribute('opacity', 1); dt.setAttribute('cx', x); dt.setAttribute('cy', y); dt.setAttribute('opacity', 1);
    tip.hidden = false; tip.style.left = Math.min(82, Math.max(18, x / CW * 100)) + '%';
    tip.innerHTML = '<b>' + bLabel(b[i], mode) + '</b>' + naira(b[i].spent) + (st.cmp ? '<br><em>Before: ' + naira(b[i].prev) + '</em>' : '');
  };
  box.addEventListener('pointerdown', show);
  box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) show(e); });
  box.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { tip.hidden = true; vl.setAttribute('opacity', 0); dt.setAttribute('opacity', 0); } });
}

/* ---- insights ---- */
function insightsHtml(d){
  const t = d.totals, a = [];
  if (d.services.length) { const s0 = d.services[0]; a.push(['pie', 'pu', '<b>' + esc(typeOf(s0.type).label) + '</b> is ' + Math.round(s0.share) + '% of your spending (' + naira(s0.spent) + ').']); }
  let best = null; d.heatmap.forEach((row, r) => row.forEach((c, k) => { if (!best || c.s > best.s) best = { s: c.s, r: r, k: k }; }));
  if (best && best.s > 0) a.push(['clock', 'am', 'You buy most on <b>' + DAYS[best.r] + ' ' + BLK[best.k].toLowerCase() + 's</b>.']);
  if (st.cmp && t.prevSpent > 0) { const diff = t.spent - t.prevSpent, p = Math.abs(Math.round(diff / t.prevSpent * 100)); a.push(['trend', diff > 0 ? 'am' : 'gr', 'Spending is <b>' + (diff > 0 ? 'up ' : 'down ') + p + '%</b> (' + naira(Math.abs(diff)) + ') compared with the previous period.']); }
  if (t.savings > 0) a.push(['gift', 'gr', 'You saved <b>' + naira(t.savings) + '</b>' + (t.discount > 0 && t.cashback > 0 ? ' (' + naira(t.discount) + ' in discounts and ' + naira(t.cashback) + ' cashback).' : t.cashback > 0 ? ' with cashback.' : ' with discounts.')]);
  if (t.largest) a.push(['wallet', 'pk', 'Your largest purchase was <b>' + naira(t.largest.amount) + '</b> (' + esc(t.largest.label) + ') on ' + fmtD(t.largest.ts) + '.']);
  if (!a.length) return '';
  return '<section class="card sec rise" style="--d:80ms"><div class="sh"><span class="ib am">' + ico('bulb') + '</span><div><h3>Insights</h3><small>What your numbers say</small></div></div>' + a.slice(0, 4).map((x, i) => '<div class="ins' + (i ? '' : ' first') + '"><span class="ib ' + x[1] + '">' + ico(x[0]) + '</span><div>' + x[2] + '</div></div>').join('') + '</section>';
}

/* ---- budget (the limit is saved on the server) ---- */
function budgetHtml(d){
  const b = d.budget; if (!b) return '';
  const lim = b.limit || 50000, pct = b.spent / lim * 100, over = b.projected - lim, cls = pct >= 100 ? 'rd' : pct >= 75 ? 'am' : '';
  const month = new Date().toLocaleDateString('en-GB', { month: 'long' });
  const msg = b.spent === 0 ? 'No spending yet this month.' : over > 0 ? 'At this pace you will spend <b>' + naira(b.projected) + '</b> by the end of ' + month + ', which is <b>' + naira(over) + ' over</b> your budget.' : 'At this pace you will spend <b>' + naira(b.projected) + '</b> by the end of ' + month + ', which is <b>' + naira(-over) + ' under</b> your budget.';
  return '<section class="card sec rise" style="--d:120ms"><div class="sh"><span class="ib gr">' + ico('target') + '</span><div><h3>Monthly budget</h3><small>' + (b.daysInMonth - b.day) + ' days left in ' + month + '</small></div></div>' +
    '<div class="bud-top"><div><small>Spent this month</small><b>' + naira(b.spent) + ' <em>of ' + naira(lim) + '</em></b></div><button class="cp" id="bEdit">' + ico('edit') + 'Edit</button></div>' +
    '<div class="bar-b"><i class="' + cls + '" data-w="' + Math.min(100, pct).toFixed(1) + '"></i><u style="left:' + Math.min(99, b.projected / lim * 100).toFixed(1) + '%"></u></div><p class="bud-n">' + msg + '</p></section>';
}
function budgetSheet(){
  const cur = data && data.budget ? data.budget.limit : 50000;
  const s = sheet('<h3>Monthly budget</h3><p class="lead">Set how much you want to spend each month. We will show your progress here.</p><div class="inp"><span>\u20A6</span><input id="bIn" type="number" inputmode="numeric" min="1000" step="1000" value="' + cur + '"></div><div class="opts">' + [20000, 50000, 100000, 200000].map(v => '<button type="button" class="opt" data-v="' + v + '">' + naira(v) + '</button>').join('') + '</div><div class="form-err" id="bErr" role="alert"></div>' + btnHtml('bSave', 'Save budget'));
  s.sh.querySelector('.opts').addEventListener('click', e => { const b = e.target.closest('.opt'); if (b) $('bIn').value = b.dataset.v; });
  $('bSave').addEventListener('click', async () => {
    const v = Math.round(Number($('bIn').value)), err = $('bErr'); err.classList.remove('show');
    if (!(v >= 1000)) { err.textContent = 'Enter at least \u20A61,000.'; err.classList.add('show'); vibrate(); return; }
    if (v > 100000000) { err.textContent = 'That is too high. Enter \u20A6100,000,000 or less.'; err.classList.add('show'); vibrate(); return; }
    setLoading($('bSave'), true); s.locked = true;
    try {
      const d = await req(EP.budget, { method: 'PUT', body: { limit: v } }, ['Saving budget', 'Please wait...']);
      const lim = d.limit || v;
      if (raw) { raw.budget.limit = lim; views = {}; setView(); }
      Object.keys(cache.items).forEach(k => { const b = cache.items[k].v.budget; if (b) b.limit = lim; }); store.set(CACHE_KEY, JSON.stringify(cache));
      s.locked = false; s.close(); render(); toast('Budget saved', naira(lim) + ' per month', 'success', 2400);
    } catch (e) { s.locked = false; setLoading($('bSave'), false); err.textContent = e.message; err.classList.add('show'); vibrate(); }
  });
}

/* ---- services donut ---- */
function servicesHtml(d){
  const sv = d.services; if (!sv.length) return '';
  const tot = sv.reduce((s, x) => s + x.spent, 0) || 1, R = 46, C = 2 * Math.PI * R; let off = 0;
  const segs = sv.map(s => { const len = C * s.spent / tot, o = off; off += len; return '<circle cx="60" cy="60" r="' + R + '" fill="none" stroke="' + typeOf(s.type).c + '" stroke-width="16" stroke-dasharray="0 ' + C.toFixed(1) + '" stroke-dashoffset="' + (-o).toFixed(1) + '" data-len="' + Math.max(0, len - 2).toFixed(1) + '" data-c="' + C.toFixed(1) + '" opacity="' + (st.t === 'all' || st.t === s.type ? 1 : .25) + '"/>'; }).join('');
  return '<section class="card sec rise" style="--d:40ms"><div class="sh"><span class="ib pu">' + ico('pie') + '</span><div><h3>Where your money goes</h3><small>Tap a service to filter the page</small></div></div>' +
    '<div class="dn"><div class="dn-w"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="46" fill="none" stroke="var(--surface2)" stroke-width="16"/>' + segs + '</svg><div class="dn-c"><b>' + naira(tot) + '</b><small>spent</small></div></div>' +
    '<div class="dn-l">' + sv.slice(0, 4).map(s => '<button class="lg-row ' + (st.t === 'all' || st.t === s.type ? '' : 'dim') + '" data-svc="' + esc(s.type) + '"><i style="background:' + typeOf(s.type).c + '"></i><span>' + esc(typeOf(s.type).label) + '</span><em>' + Math.round(s.share) + '%</em></button>').join('') + '</div></div>' +
    '<div class="sv-list">' + sv.map(s => '<button class="sv" data-svc="' + esc(s.type) + '"><i style="background:' + typeOf(s.type).c + '"></i><div><b>' + esc(typeOf(s.type).label) + '</b><small>' + s.count + ' order' + (s.count > 1 ? 's' : '') + '</small></div><strong>' + naira(s.spent) + '</strong></button>').join('') + '</div></section>';
}

/* ---- heatmap ---- */
function heatHtml(d){
  let mx = 1; d.heatmap.forEach(r => r.forEach(c => { if (c.s > mx) mx = c.s; }));
  return '<section class="card sec rise" style="--d:40ms"><div class="sh"><span class="ib">' + ico('clock') + '</span><div><h3>When you buy</h3><small>Darker means more spending</small></div></div><div class="hm"><span></span>' + BLK.map(b => '<span class="hh">' + b + '</span>').join('') +
    d.heatmap.map((row, r) => '<span class="hl">' + SHORT[r] + '</span>' + row.map((c, k) => '<button class="hc" data-hm="' + r + ',' + k + '" style="background:' + (c.s ? 'rgba(0,170,255,' + (.1 + .85 * c.s / mx).toFixed(2) + ')' : 'var(--surface2)') + '" aria-label="' + SHORT[r] + ' ' + BLK[k] + '"></button>').join('')).join('') +
    '</div><div class="hm-i" id="hmI">Tap a square to see the amount.</div></section>';
}

/* ---- beneficiaries, networks, reliability, wallet ---- */
function benefHtml(d){
  if (!d.beneficiaries.length) return '';
  return '<section class="card sec rise" style="--d:40ms"><div class="sh"><span class="ib pk">' + ico('users') + '</span><div><h3>Who you buy for</h3><small>Top numbers by spending</small></div></div>' +
    d.beneficiaries.map((x, i) => '<div class="li' + (i ? '' : ' first') + '"><span class="av ' + tintOf(x.label) + '">' + (/^\d/.test(x.label) ? ico('user') : esc(initials(x.label))) + '</span><div><b>' + esc(x.label) + '</b><small>' + esc(x.to) + ' \u00B7 ' + x.count + ' order' + (x.count > 1 ? 's' : '') + '</small></div><strong>' + naira(x.spent) + '</strong></div>').join('') + '</section>';
}
function netHtml(d){
  if (!d.networks.length) return '';
  return '<section class="card sec rise" style="--d:40ms"><div class="sh"><span class="ib gr">' + ico('bolt') + '</span><div><h3>Networks</h3><small>Data, airtime and recharge cards</small></div></div>' +
    d.networks.map(x => '<div class="nb"><div class="nb-h"><span><i style="background:' + netOf(x.network)[1] + '"></i>' + esc(netOf(x.network)[0]) + '</span><span>' + naira(x.spent) + ' <em>' + Math.round(x.share) + '%</em></span></div><div class="nb-t"><u style="background:' + netOf(x.network)[1] + '" data-w="' + Number(x.share).toFixed(1) + '"></u></div></div>').join('') + '</section>';
}
function relHtml(d){
  const r = d.reliability, tot = (r.success + r.pending + r.failed + r.reversed) || 1;
  const seg = (n, c) => n ? '<i style="width:' + (n / tot * 100) + '%;background:' + c + '"></i>' : '';
  return '<section class="card sec rise" style="--d:40ms"><div class="sh"><span class="ib gr">' + ico('shield') + '</span><div><h3>Delivery reliability</h3><small>How your purchases ended</small></div></div>' +
    '<div class="rel"><div class="rel-n">' + Math.round(d.totals.successRate) + '<small>%</small></div><div class="rel-s"><div class="stk">' + seg(r.success, 'var(--success)') + seg(r.pending, 'var(--warn)') + seg(r.failed, 'var(--error)') + seg(r.reversed, 'var(--purple)') + '</div>' +
    '<div class="rel-l"><span style="--c:var(--success)">' + r.success + ' successful</span><span style="--c:var(--warn)">' + r.pending + ' pending</span><span style="--c:var(--error)">' + r.failed + ' failed</span>' + (r.reversed ? '<span style="--c:var(--purple)">' + r.reversed + ' reversed</span>' : '') + '</div></div></div>' +
    (r.recovered ? '<div class="note">' + ico('bolt') + '<span>SubHub Engine saved <b>' + r.recovered + '</b> purchase' + (r.recovered > 1 ? 's' : '') + ' by switching providers automatically.</span></div>' : '') + '</section>';
}
function walletHtml(d){
  const w = d.wallet; if (!w) return '';
  const rows = [['Balance now', w.balance], ['Total funded', w.totalFunded], ['Total spent', w.totalSpent], ['Bonus earned', w.totalBonus], ['Cashback earned', w.totalCashback]];
  return '<section class="card sec rise" style="--d:40ms"><div class="sh"><span class="ib am">' + ico('wallet') + '</span><div><h3>Your wallet</h3><small>All time</small></div></div>' + rows.map((r, i) => '<div class="kv' + (i ? '' : ' first') + '"><span>' + r[0] + '</span><b>' + naira2(r[1]) + '</b></div>').join('') + '</section>';
}

function render(){
  renderHero();
  const V = $('view');
  if (!data) {
    if (failed) { V.innerHTML = '<div class="card empty"><div class="ill" style="background:rgba(232,51,74,.1);color:var(--error)">' + ico('warn') + '</div><h3>Could not load</h3><p>' + esc(failed) + '</p><button class="btn btn-primary sm" id="retry">Try again</button></div>'; vibrate(); }
    else V.innerHTML = [200, 120, 240, 200].map(h => '<div class="sk" style="height:' + h + 'px;margin-top:12px"></div>').join('');
    return;
  }
  const banner = (stale ? '<div class="banner">' + ico('warn') + '<p>Showing saved numbers. We could not refresh them.</p><button class="mini" id="reload">Refresh</button></div>' : '') + (raw && raw.truncated ? '<div class="banner">' + ico('info') + '<p>Very old purchases are left out because there are so many.</p></div>' : '');
  if (!data.totals.count) { V.innerHTML = banner + '<div class="card empty rise"><div class="ill">' + ico('inbox') + '</div><h3>No purchases here</h3><p>There is nothing to analyse for this period' + (st.t !== 'all' ? ' and service' : '') + ' yet.</p><button class="btn btn-primary sm" id="widen">' + (st.t !== 'all' ? 'Show all services' : st.p !== 365 ? 'Show 12 months' : 'Back to dashboard') + '</button></div>'; return; }
  V.innerHTML = banner + trendHtml(data) + insightsHtml(data) + budgetHtml(data) + servicesHtml(data) + heatHtml(data) + benefHtml(data) + netHtml(data) + relHtml(data) + walletHtml(data);
  bindChart();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    V.querySelectorAll('circle[data-len]').forEach(c => { c.setAttribute('stroke-dasharray', c.dataset.len + ' ' + c.dataset.c); });
    V.querySelectorAll('[data-w]').forEach(e => { e.style.width = e.dataset.w + '%'; });
  }));
}

/* ============================================================
   7. THE NUMBERS ARE WORKED OUT HERE, on the phone, from one saved answer.
   Changing the period, the service or "Compare" never asks the server again.
============================================================ */
const DAY = 86400000, LAGOS = 3600000;                       // Nigeria is UTC+1 all year, the server counts days the same way
const lagosT = t => t + LAGOS;
const startOfDay = t => Math.floor(lagosT(t) / DAY) * DAY - LAGOS;
const startOfMonth = (t, add) => { const d = new Date(lagosT(t)); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (add || 0), 1) - LAGOS; };
const SPANS = { 7: { n: 7, mode: 'day' }, 30: { n: 30, mode: 'day' }, 90: { n: 13, mode: 'week' }, 365: { n: 12, mode: 'month' } };
function edges(p, now){
  const c = SPANS[p], tomorrow = startOfDay(now) + DAY, cur = [], prev = [];
  for (let i = 0; i < c.n; i++) {
    if (c.mode === 'month') { const k = -(c.n - 1 - i); cur.push([startOfMonth(now, k), startOfMonth(now, k + 1)]); prev.push([startOfMonth(now, k - c.n), startOfMonth(now, k - c.n + 1)]); }
    else { const sz = c.mode === 'day' ? DAY : 7 * DAY, e = tomorrow - (c.n - 1 - i) * sz; cur.push([e - sz, e]); prev.push([e - sz - c.n * sz, e - c.n * sz]); }
  }
  return { cur: cur, prev: prev, mode: c.mode };
}
const mask = v => { const s = String(v || '').replace(/\s+/g, ''); return s.length >= 9 ? s.slice(0, 4) + '***' + s.slice(-4) : s; };
const last10 = v => String(v || '').replace(/\D/g, '').slice(-10);
const r2 = n => Math.round((Number(n) || 0) * 100) / 100;
const OKS = { success: 1, pending: 1 }, NET_T = { data: 1, airtime: 1, epin: 1 };

function compute(p, type, now){
  const E = edges(p, now), cur = E.cur, prev = E.prev;
  const curStart = cur[0][0], curEnd = Math.min(cur[cur.length - 1][1], now + 1), prevStart = prev[0][0], prevEnd = prev[prev.length - 1][1];
  const A = [], B = [];
  raw.rows.forEach(r => { if (r.t >= curStart && r.t < curEnd) A.push(r); else if (r.t >= prevStart && r.t < prevEnd) B.push(r); });
  const sel = r => type === 'all' || r.y === type;
  const stat = list => {
    const x = { orders: 0, spent: 0, okCount: 0, success: 0, pending: 0, failed: 0, reversed: 0, discount: 0, cashback: 0, recovered: 0 };
    list.forEach(r => {
      if (!sel(r)) return;
      x.orders++; if (r.s === 'success' || r.s === 'pending' || r.s === 'failed' || r.s === 'reversed') x[r.s]++;
      if (OKS[r.s]) { x.spent += r.a; x.okCount++; x.discount += r.d || 0; x.cashback += r.c || 0; }
      if (r.r) x.recovered++;
    });
    return x;
  };
  const c = stat(A), pv = stat(B);
  const funded = (a, b) => raw.funded.reduce((s, f) => (f.t >= a && f.t < b ? s + f.a : s), 0);

  const buckets = cur.map(r => ({ start: r[0], end: r[1] - 1, spent: 0, prev: 0 }));
  const put = (list, edgeList, key) => list.forEach(r => {
    if (!sel(r) || !OKS[r.s]) return;
    for (let i = 0; i < edgeList.length; i++) if (r.t >= edgeList[i][0] && r.t < edgeList[i][1]) { buckets[i][key] += r.a; break; }
  });
  put(A, cur, 'spent'); put(B, prev, 'prev');
  buckets.forEach(b => { b.spent = r2(b.spent); b.prev = r2(b.prev); });

  const sv = {}; let svTot = 0;                                              // services ignore the service filter, so you can switch between them
  A.forEach(r => { if (!OKS[r.s]) return; const x = sv[r.y] || (sv[r.y] = { type: r.y, spent: 0, count: 0 }); x.spent += r.a; x.count++; svTot += r.a; });
  const services = Object.keys(sv).map(k => sv[k]).sort((a, b) => b.spent - a.spent).map(x => ({ type: x.type, spent: r2(x.spent), count: x.count, share: svTot ? r2(x.spent / svTot * 100) : 0 }));

  const nw = {}; let nwTot = 0;
  A.forEach(r => { if (!sel(r) || !OKS[r.s] || !r.n || !NET_T[r.y]) return; const x = nw[r.n] || (nw[r.n] = { network: r.n, spent: 0, count: 0 }); x.spent += r.a; x.count++; nwTot += r.a; });
  const networks = Object.keys(nw).map(k => nw[k]).sort((a, b) => b.spent - a.spent).map(x => ({ network: x.network, spent: r2(x.spent), count: x.count, share: nwTot ? r2(x.spent / nwTot * 100) : 0 }));

  const heatmap = []; for (let i = 0; i < 7; i++) heatmap.push([{ s: 0, c: 0 }, { s: 0, c: 0 }, { s: 0, c: 0 }, { s: 0, c: 0 }]);
  A.forEach(r => {
    if (!sel(r) || !OKS[r.s]) return;
    const d = new Date(lagosT(r.t)), h = d.getUTCHours(), col = h >= 5 && h < 11 ? 0 : h >= 11 && h < 16 ? 1 : h >= 16 && h < 21 ? 2 : 3, cell = heatmap[(d.getUTCDay() + 6) % 7][col];
    cell.s += r.a; cell.c++;
  });
  heatmap.forEach(row => row.forEach(x => { x.s = r2(x.s); }));

  const bm = {};
  A.forEach(r => { if (!sel(r) || !OKS[r.s] || !r.to) return; const x = bm[r.to] || (bm[r.to] = { to: r.to, y: r.y, b: r.b, count: 0, spent: 0 }); x.count++; x.spent += r.a; });
  const beneficiaries = Object.keys(bm).map(k => bm[k]).sort((a, b) => b.spent - a.spent).slice(0, 5).map(x => ({
    label: x.y === 'cable' ? (x.b ? x.b + ' card' : 'Cable card') : x.y === 'electricity' ? (x.b ? x.b + ' meter' : 'Meter') : (raw.me && last10(x.to) === raw.me ? 'Me' : mask(x.to)),
    to: mask(x.to), count: x.count, spent: r2(x.spent)
  }));

  let big = null; A.forEach(r => { if (sel(r) && OKS[r.s] && (!big || r.a > big.a)) big = r; });

  const ms = startOfMonth(now), nd = new Date(lagosT(now)), day = nd.getUTCDate(), dim = new Date(Date.UTC(nd.getUTCFullYear(), nd.getUTCMonth() + 1, 0)).getUTCDate();
  let mSpent = 0; raw.rows.forEach(r => { if (r.t >= ms && OKS[r.s]) mSpent += r.a; });

  return {
    range: { mode: E.mode, start: curStart, end: curEnd, days: cur.length },
    totals: {
      spent: r2(c.spent), prevSpent: r2(pv.spent), count: c.orders, prevCount: pv.orders,
      avg: c.okCount ? r2(c.spent / c.okCount) : 0, prevAvg: pv.okCount ? r2(pv.spent / pv.okCount) : 0,
      successRate: c.orders ? r2(c.success / c.orders * 100) : 0,
      funded: r2(funded(curStart, curEnd)), prevFunded: r2(funded(prevStart, prevEnd)),
      savings: r2(c.discount + c.cashback), discount: r2(c.discount), cashback: r2(c.cashback),
      largest: big ? { amount: big.a, label: big.k, ts: big.t } : null
    },
    buckets: buckets, services: services, networks: networks, heatmap: heatmap, beneficiaries: beneficiaries,
    reliability: { success: c.success, pending: c.pending, failed: c.failed, reversed: c.reversed, recovered: c.recovered },
    budget: { limit: (raw.budget && raw.budget.limit) || 50000, spent: r2(mSpent), day: day, daysInMonth: dim, projected: day ? r2(mSpent / day * dim) : 0 },
    wallet: raw.wallet || null
  };
}
/* the view for the chosen period and service (kept in memory, so going back and forth is instant) */
function setView(){
  if (!raw) { data = null; return; }
  const k = st.p + '|' + st.t;
  data = views[k] || (views[k] = compute(st.p, st.t, Date.now()));
}
const adopt = d => { raw = d; views = {}; setView(); };

/* ============================================================
   LOAD: ONE request for everything. Saved copy first, fresh data in the background.
============================================================ */
async function load(force){
  const id = ++reqId, c = cacheGet('all');
  failed = null; stale = false;
  if (c) { adopt(c.v); loading = false; render(); if (!force && Date.now() - c.ts < FRESH_MS) return; }
  else { raw = null; data = null; loading = true; render(); }
  try {
    const d = await req(EP.analytics);
    if (id !== reqId) return;
    if (!d || !Array.isArray(d.rows)) throw new Error('Unexpected answer from the server. Please try again.');
    d.funded = d.funded || []; d.budget = d.budget || { limit: 50000 }; d.me = d.me || '';
    cacheSet('all', d); lastLoad = Date.now();
    const changed = !c || JSON.stringify(c.v) !== JSON.stringify(d);
    loading = false; stale = false;
    if (changed || force) { adopt(d); render(); }
  } catch (e) {
    if (id !== reqId) return;
    loading = false;
    if (data) { stale = true; render(); if (force) toast('Could not refresh', e.message, 'warn'); }
    else { failed = e.message; render(); }
  }
}

/* ============================================================
   8. DOWNLOAD REPORT
============================================================ */
function exportSheet(){
  if (!data) return;
  const t = data.totals, d = data, name = 'subhub-analytics-' + st.p + 'd';
  const q = v => '"' + String(v).replace(/"/g, '""') + '"';
  const csvRows = [['SubHub analytics', periodLabel(), st.t === 'all' ? 'All services' : typeOf(st.t).label], [], ['Total spent', t.spent], ['Previous period', t.prevSpent], ['Orders', t.count], ['Average order', Math.round(t.avg)], ['Success rate %', Math.round(t.successRate)], ['Wallet funded', t.funded], ['Savings', t.savings], [], ['Period start', 'Spent', 'Previous']]
    .concat(d.buckets.map(b => [new Date(b.start).toISOString().slice(0, 10), b.spent, b.prev]), [[], ['Service', 'Spent', 'Orders']], d.services.map(s => [typeOf(s.type).label, s.spent, s.count]), [[], ['Who', 'Number', 'Orders', 'Spent']], d.beneficiaries.map(b => [b.label, b.to, b.count, b.spent]));
  const opts = [
    { icon: 'sheet', cls: 'gr', name: 'CSV', desc: 'Totals, trend, services and beneficiaries', run: () => saveText(name + '.csv', '\uFEFF' + csvRows.map(r => r.map(q).join(',')).join('\n'), 'text/csv') },
    { icon: 'code', cls: 'am', name: 'JSON', desc: 'Full report data', run: () => saveText(name + '.json', JSON.stringify(d, null, 2), 'application/json') }
  ];
  const s = sheet('<h3>Download report</h3><p class="lead">' + esc(periodLabel()) + (st.t === 'all' ? '' : ' \u00B7 ' + esc(typeOf(st.t).label)) + '. Download as:</p>' + opts.map((o, i) => '<button type="button" class="dl-o" data-i="' + i + '"><span class="ib ' + o.cls + '">' + ico(o.icon) + '</span><div><b>' + o.name + '</b><small>' + o.desc + '</small></div>' + ico('chev') + '</button>').join(''));
  s.sh.addEventListener('click', e => { const b = e.target.closest('.dl-o'); if (!b) return; const o = opts[+b.dataset.i]; s.close(); o.run(); });
}

/* ============================================================
   9. EVENTS, THEME, APP HOOKS
============================================================ */
const savePrefs = () => store.set(PREFS_KEY, JSON.stringify({ p: st.p, cmp: st.cmp }));
$('period').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b || st.p === +b.dataset.p) return; st.p = +b.dataset.p; savePrefs(); renderPeriod(); setView(); render(); });
$('chips').addEventListener('click', e => {
  const b = e.target.closest('[data-t]'); if (!b) return; const k = b.dataset.t;
  if (k === 'cmp') { st.cmp = !st.cmp; savePrefs(); renderChips(); if (data) render(); return; }
  if (st.t === k) return; st.t = k; renderChips(); setView(); render();
});
$('view').addEventListener('click', e => {
  const s = e.target.closest('[data-svc]'); if (s) { st.t = st.t === s.dataset.svc ? 'all' : s.dataset.svc; renderChips(); setView(); render(); return; }
  const h = e.target.closest('[data-hm]');
  if (h && data) {
    const p = h.dataset.hm.split(','), r = +p[0], k = +p[1], c = data.heatmap[r][k];
    [].forEach.call(document.querySelectorAll('.hc.on'), x => x.classList.remove('on')); h.classList.add('on');
    $('hmI').innerHTML = '<b>' + DAYS[r] + ' ' + BLK[k].toLowerCase() + '</b>: ' + (c.c ? naira(c.s) + ' across ' + c.c + ' order' + (c.c > 1 ? 's' : '') : 'no purchases'); return;
  }
  if (e.target.closest('#bEdit')) { budgetSheet(); return; }
  if (e.target.closest('#retry') || e.target.closest('#reload')) { load(true); return; }
  if (e.target.closest('#widen')) { if (st.t !== 'all') st.t = 'all'; else if (st.p !== 365) st.p = 365; else { goTo(DASH_URL); return; } renderPeriod(); renderChips(); setView(); render(); }
});
$('exportBtn').addEventListener('click', exportSheet);
$('backBtn').addEventListener('click', () => { if (history.length > 1) history.back(); else goTo(DASH_URL); });
document.addEventListener('click', e => { if (e.target.closest('button')) feedback('tap'); }, true);
window.addEventListener('scroll', () => $('topbar').classList.toggle('scrolled', window.scrollY > 8), { passive: true });

function applyTheme(dark){
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light'); store.set('sh_dark', dark ? '1' : '0');
  $('themeIco').innerHTML = ico(dark ? 'sun' : 'moon');
}
$('themeBtn').addEventListener('click', () => applyTheme(document.documentElement.getAttribute('data-theme') !== 'dark'));

/* Same hooks as the dashboard (app.js). Back: true = the page closed something, false = the app goes back as usual. */
window.__subhubHandleBack = () => {
  if (procN) return true;
  if (openOv) { if (!openOv.locked) openOv.close(); return true; }
  return false;
};
window.SubHubBack = window.__subhubHandleBack;
/* pull to refresh: the numbers are replaced in place, the page never reloads */
window.__subhubRefresh = function () {
  const done = () => { try { if (window.AndroidApp && window.AndroidApp.refreshDone) window.AndroidApp.refreshDone(); } catch (e) {} };
  load(true).then(done, done);
  return true;
};
/* the user came back to the app */
window.__subhubAppResumed = function () { try { if (Date.now() - lastLoad > 60000) load(true); } catch (e) {} };
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastLoad > 120000) load(true); });

/* ============================================================
   10. START
============================================================ */
(function init(){
  let token = ''; try { token = localStorage.getItem(TOKEN_KEY) || ''; } catch (e) {}
  if (!token) { goLogin(); return; }
  loadCache(); store.del('sh_analytics_cache');                  // the old per-filter cache is not used any more
  const pr = readJSON(PREFS_KEY);
  if (pr) { if ([7, 30, 90, 365].indexOf(pr.p) >= 0) st.p = pr.p; st.cmp = pr.cmp !== false; }
  fillIcons();
  $('themeIco').innerHTML = ico(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon');
  renderPeriod(); renderChips();
  load(false);
})();
})();
