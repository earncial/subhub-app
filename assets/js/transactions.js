/* ============================================================================
   SubHub  |  transactions.js   (ES5, runs on old and new Android WebView)

   Native bridges (all feature detected): AndroidShare, AndroidDownload,
   AndroidClipboard, AndroidFeedback, AndroidApp.refreshDone.
   Page hooks: __subhubHandleBack, SubHubBack, __subhubRefresh, __subhubAppResumed.

   BACKEND:  GET /transactions?page&limit   and   GET /transactions/:requestId
   The page loads ALL transactions once (50 per request, 3 at a time), keeps
   them on the phone, and does every filter and search itself, in real time.
============================================================================ */
(function () {
'use strict';

/* ============================================================================
   1. CONFIG
============================================================================ */
var API_BASE = 'https://api.subhub.ng/api';
var TOKEN_KEY = 'sh_access_token', REFRESH_KEY = 'sh_refresh_token', DEVICE_KEY = 'sh_device_id';
var LOGIN_URL = '/', DASH_URL = '/app/index.html', REPORT_URL = '/app/report.html';
var LOGO_URL = '/logo.png', LOGO_VER = '1';             // change LOGO_VER when you replace a logo file, so phones reload it
var NETLOGO = { mtn:'/assets/images/mtn.png', airtel:'/assets/images/airtel.png', glo:'/assets/images/glo.png', '9mobile':'/assets/images/9mobile.png' };
var CABLELOGO = { dstv:'/assets/images/cables/dstv.png', gotv:'/assets/images/cables/gotv.png', startimes:'/assets/images/cables/startimes.png' };
var EP = { refresh:'/auth/refresh-token', list:'/transactions', one:function (ref) { return '/transactions/' + encodeURIComponent(ref); } };
var LIMIT = 50, MAX_PAGES = 40, CONCURRENCY = 3, CHUNK = 30, CACHE_MAX = 500, PDF_MAX = 300;
var POLL_MS = 15000, POLL_MAX = 24;
var CACHE_KEY = 'sh_tx_cache', PROFILE_CACHE_KEY = 'sh_profile_cache';
var BUYABLE = ['data', 'airtime', 'cable', 'electricity', 'exam', 'epin', 'sms'];
var DAY = 86400000;
var SANS = 'Sora, system-ui, -apple-system, Segoe UI, Roboto, sans-serif', MONO = 'ui-monospace, Menlo, Consolas, monospace';

function buyAgainUrl(D) {
  return DASH_URL + '?buy=' + encodeURIComponent(D.type) +
    (D.product.network ? '&network=' + encodeURIComponent(D.product.network) : '') +
    (D.benef && D.benef.value ? '&to=' + encodeURIComponent(D.benef.value) : '') +
    (D.type === 'airtime' ? '&amount=' + encodeURIComponent(D.amount) : '') +
    (D.product.planType ? '&planType=' + encodeURIComponent(D.product.planType) : '') +
    (D.product.name ? '&plan=' + encodeURIComponent(D.product.name) : '');
}

/* ============================================================================
   2. HELPERS, POLYFILLS, ICONS
============================================================================ */
function $(id) { return document.getElementById(id); }
function el(t, c) { var e = document.createElement(t); if (c) e.className = c; return e; }
function each(l, f) { Array.prototype.forEach.call(l, f); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
function isNum(v) { return typeof v === 'number' && isFinite(v); }
function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
function zp(n, l) { var s = String(n); while (s.length < (l || 2)) s = '0' + s; return s; }
function commas(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function naira(n, d) {
  var v = num(n), neg = v < 0; v = Math.abs(v);
  var s = d === 0 ? String(Math.round(v)) : v.toFixed(2), p = s.split('.');
  return (neg ? '-' : '') + '\u20A6' + commas(p[0]) + (p[1] ? '.' + p[1] : '');
}
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
function readJSON(k) { try { return JSON.parse(lsGet(k)); } catch (e) { return null; } }
function goLogin() { window.location.replace(LOGIN_URL); }
function go(url) { window.location.href = url; }
var MATCH = Element.prototype.matches || Element.prototype.webkitMatchesSelector || Element.prototype.msMatchesSelector;
function closest(n, sel) { while (n && n.nodeType === 1) { if (MATCH.call(n, sel)) return n; n = n.parentNode; } return null; }
function sum(a, f) { var s = 0, i; for (i = 0; i < a.length; i++) s += f(a[i]); return s; }
if (!Object.assign) { Object.assign = function (t) { var i, k, s; for (i = 1; i < arguments.length; i++) { s = arguments[i]; for (k in s) if (Object.prototype.hasOwnProperty.call(s, k)) t[k] = s[k]; } return t; }; }

var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var MONF = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], DOWF = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function dmy(ts) { var d = new Date(ts); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); }
function timeOf(ts) { var d = new Date(ts), h = d.getHours(); return (h % 12 || 12) + ':' + zp(d.getMinutes()) + ' ' + (h < 12 ? 'AM' : 'PM'); }
function fullDate(ts) { return dmy(ts) + ', ' + timeOf(ts); }
function stamp(ts) { if (!ts) return ''; var d = new Date(ts); return zp(d.getDate()) + '-' + zp(d.getMonth() + 1) + ' ' + zp(d.getHours()) + ':' + zp(d.getMinutes()); }
function ymd(d) { return d.getFullYear() + '-' + zp(d.getMonth() + 1) + '-' + zp(d.getDate()); }
function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
function dayWord(ts) { var d = new Date(ts); if (sameDay(d, new Date())) return 'today'; if (sameDay(d, new Date(Date.now() - DAY))) return 'yesterday'; return ''; }
function dayLabel(ts) { var w = dayWord(ts); if (w) return cap(w); var d = new Date(ts); return DOW[d.getDay()] + ', ' + dmy(ts); }
function parseLocal(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }

var P = {
  back:'<path d="M19 12H5M11 6l-6 6 6 6"/>', x:'<path d="M6 6l12 12M18 6 6 18"/>', chev:'<path d="m9 6 6 6-6 6"/>',
  moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', filter:'<path d="M3 5h18l-7 8v6l-4-2v-4L3 5z"/>',
  download:'<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.4"/><path d="m8.7 13.3 6.6 4.4"/>',
  repeat:'<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 0 1 5 1c0 1.7-2.5 2-2.5 3.5"/><circle cx="12" cy="17" r=".8" fill="currentColor" stroke="none"/>',
  check:'<path d="M5 12.5 10 17 19 7"/>', info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.8" r="1" fill="currentColor" stroke="none"/>',
  warn:'<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/>',
  inbox:'<path d="M3 13l3-8h12l3 8"/><path d="M3 13v6h18v-6h-5l-1 2h-6l-1-2H3z"/>',
  all:'<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  wifi:'<path d="M2 8.5a15 15 0 0 1 20 0"/><path d="M5 12a10 10 0 0 1 14 0"/><path d="M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1" fill="currentColor" stroke="none"/>',
  call:'<path d="M4.5 3h3.8l1.7 4.4-2.3 2.3a12.5 12.5 0 0 0 6.1 6.1l2.3-2.3 4.4 1.7v3.8a1.8 1.8 0 0 1-2 1.8A16.5 16.5 0 0 1 2.7 5a1.8 1.8 0 0 1 1.8-2z"/>',
  tv:'<rect x="2" y="7" width="20" height="13" rx="2"/><path d="M17 2l-5 5-5-5"/>',
  bulb:'<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  cap:'<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/><path d="M22 10v6"/>',
  ticket:'<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
  message:'<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z"/>',
  wallet:'<path d="M3 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2h-3.2a2.2 2.2 0 0 0 0 4.4H19V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><circle cx="16.4" cy="13.2" r="1" fill="currentColor" stroke="none"/>',
  swap:'<path d="M7 7h13l-4-4"/><path d="M17 17H4l4 4"/>',
  gift:'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M5 12v8h14v-8"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
  undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14a6.5 6.5 0 0 1 3 6"/>',
  key:'<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/>',
  file:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/>',
  img:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-9 9"/>',
  code:'<path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14"/>',
  sheet:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>'
};
function ico(n) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>'; }
function fillIcons(r) { each((r || document).querySelectorAll('[data-ico]'), function (e) { e.innerHTML = ico(e.getAttribute('data-ico')); }); }

/* ============================================================================
   3. LOGOS (cached on the phone so they show at once)
============================================================================ */
var logoMem = {}, logoBusy = {};
function logoUrl(key) { return NETLOGO[key] || CABLELOGO[key] || LOGO_URL; }
function cacheLogo(url) {
  if (logoBusy[url]) return; logoBusy[url] = 1;
  var im = new Image();
  im.onload = function () {
    try {
      var w = im.naturalWidth, h = im.naturalHeight, s = Math.min(1, 160 / Math.max(w, h)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      var d = c.toDataURL('image/png');
      if (d.length < 150000) { logoMem[url] = d; lsSet('sh_logo' + LOGO_VER + ':' + url, d); }
    } catch (e) {}
  };
  im.src = url;
}
function logoSrc(url) {
  if (logoMem[url]) return logoMem[url];
  var c = lsGet('sh_logo' + LOGO_VER + ':' + url);
  if (c) { logoMem[url] = c; return c; }
  cacheLogo(url); return url;
}
function logoImg(key) { return '<img src="' + esc(logoSrc(logoUrl(key))) + '" alt="" data-fb="1">'; }
function preloadLogos() { var k; logoSrc(LOGO_URL); for (k in NETLOGO) logoSrc(NETLOGO[k]); for (k in CABLELOGO) logoSrc(CABLELOGO[k]); }
document.addEventListener('error', function (e) {                 // a logo that cannot load becomes logo.png
  var t = e.target;
  if (t && t.tagName === 'IMG' && t.getAttribute('data-fb')) { t.removeAttribute('data-fb'); t.src = LOGO_URL; }
}, true);
function brandOf(type, text) {
  var t = String(text || '').toLowerCase(), m;
  if (type === 'data' || type === 'airtime' || type === 'epin') { m = /\b(mtn|airtel|glo|9mobile|etisalat)\b/.exec(t); if (m) return m[1] === 'etisalat' ? '9mobile' : m[1]; }
  else if (type === 'cable') { m = /(dstv|gotv|startimes)/.exec(t.replace(/\s+/g, '')); if (m) return m[1]; }
  return '';
}
var NETNAME = { mtn:'MTN', airtel:'Airtel', glo:'Glo', '9mobile':'9mobile' };
var BRANDC = { mtn:['#ffd400', '#ffb300', '#1a1a1a'], airtel:['#ff2d4d', '#c4001f', '#ffffff'], glo:['#1fbf63', '#008a3d', '#ffffff'], '9mobile':['#0a8f55', '#005a33', '#ffffff'], def:['#00aaff', '#0059b8', '#ffffff'] };

/* ============================================================================
   4. FEEDBACK, TOAST, SHEET, LOADER, COPY
============================================================================ */
var lastFb = {};
function feedback(type) {
  var now = Date.now();
  if (lastFb[type] && now - lastFb[type] < 80) return;
  lastFb[type] = now;
  try {
    if (window.AndroidFeedback && window.AndroidFeedback.play) { window.AndroidFeedback.play(type); return; }
    if (navigator.vibrate) navigator.vibrate(type === 'error' ? [90, 50, 90, 50, 200] : type === 'success' ? [35, 60, 35] : 15);
  } catch (e) {}
}
function toast(title, msg, type, ms) {
  type = type || 'info'; ms = ms || 3500;
  if (type === 'success') feedback('success'); else if (type === 'error' || type === 'warn') feedback('error');
  var ic = { success:'check', error:'x', info:'info', warn:'warn' };
  var t = el('div', 'toast ' + type);
  t.innerHTML = '<span class="t-i">' + ico(ic[type] || 'info') + '</span><div style="flex:1;min-width:0"><b>' + esc(title) + '</b>' + (msg ? '<span class="m">' + esc(msg) + '</span>' : '') + '</div><i class="bar2" style="animation-duration:' + ms + 'ms"></i>';
  var out = function () { if (t.classList.contains('out')) return; t.classList.add('out'); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 260); };
  t.addEventListener('click', out); $('toasts').appendChild(t); setTimeout(out, ms);
}
var openCtl = null, rcOpen = null, procN = 0, procEl = null;
function sheet(html, onClose) {
  if (openCtl) openCtl.close(true);
  var ov = el('div', 'ov'), sh = el('div', 'sheet');
  sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  sh.innerHTML = '<span class="grab"></span><button class="sheet-x" type="button" aria-label="Close">' + ico('x') + '</button>' + html;
  ov.appendChild(sh); document.body.appendChild(ov); document.body.classList.add('lock'); fillIcons(sh);
  var ctl = {
    ov: ov, sh: sh, locked: false,
    close: function (force) {
      if (ctl.locked && !force) return;
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      if (!rcOpen) document.body.classList.remove('lock');
      if (openCtl === ctl) openCtl = null;
      if (onClose) onClose();
    }
  };
  sh.querySelector('.sheet-x').addEventListener('click', function () { ctl.close(); });
  ov.addEventListener('click', function (e) { if (e.target === ov) ctl.close(); });
  openCtl = ctl; return ctl;
}
function showProc(title, text) {
  procN++;
  if (!procEl) { procEl = el('div', 'proc-ov'); procEl.innerHTML = '<div class="loader"><div class="loader-spin"></div><strong></strong><span></span></div>'; document.body.appendChild(procEl); }
  procEl.querySelector('strong').textContent = title || 'Please wait';
  procEl.querySelector('span').textContent = text || '';
  var done = false;
  return function () { if (done) return; done = true; procN = Math.max(0, procN - 1); if (!procN && procEl) { if (procEl.parentNode) procEl.parentNode.removeChild(procEl); procEl = null; } };
}
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (openCtl) openCtl.close(); else if (rcOpen) closeReceipt(); } });

function copy(text, msg) {
  text = String(text == null ? '' : text);
  var ok = false;
  try { if (window.AndroidClipboard && window.AndroidClipboard.setText) { window.AndroidClipboard.setText(text); ok = true; } } catch (e) {}
  if (!ok) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px';
      document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
      ok = document.execCommand('copy'); document.body.removeChild(ta);
    } catch (e2) { ok = false; }
  }
  if (!ok && navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(function () { toast(msg || 'Copied', '', 'success', 2000); }, function () { toast('Copy it by hand', text, 'info', 4500); }); return; }
  if (ok) toast(msg || 'Copied', '', 'success', 2000); else toast('Copy it by hand', text, 'info', 4500);
}

/* ============================================================================
   5. API  (XHR, tokens, refresh, session expiry, X-Device-Id)
============================================================================ */
function xhr(method, url, headers, body, ms) {
  return new Promise(function (resolve, reject) {
    var x = new XMLHttpRequest(), k;
    x.open(method, url, true); x.timeout = ms;
    for (k in headers) if (Object.prototype.hasOwnProperty.call(headers, k)) x.setRequestHeader(k, headers[k]);
    x.onload = function () { var d = {}; try { d = JSON.parse(x.responseText); } catch (e) {} resolve({ ok: x.status >= 200 && x.status < 300, status: x.status, data: d || {} }); };
    x.onerror = function () { reject({ name: 'NetError' }); };
    x.ontimeout = function () { reject({ name: 'AbortError' }); };
    x.send(body || null);
  });
}
function netFail(e) { return { ok: false, status: 0, network: true, timeout: !!(e && e.name === 'AbortError'), data: { success: false, message: 'Connection problem. Please check your internet and try again.' } }; }
var sessionEnded = false;
function endSession(title, message) {
  if (sessionEnded) return;
  sessionEnded = true;
  lsDel(TOKEN_KEY); lsDel(REFRESH_KEY); lsDel(CACHE_KEY);
  toast(title || 'Session expired', message || 'Please login again', 'error');
  setTimeout(goLogin, 2500);
}
var refreshing = null;
function refreshAccess() {
  if (refreshing) return refreshing;
  var rt = lsGet(REFRESH_KEY);
  if (!rt) return Promise.resolve({ ok: false, expired: true });
  refreshing = xhr('POST', API_BASE + EP.refresh, { 'Content-Type': 'application/json', 'Accept': 'application/json' }, JSON.stringify({ refreshToken: rt }), 20000).then(function (r) {
    var d = r.data || {};
    if (r.ok && d.success && d.accessToken) { lsSet(TOKEN_KEY, d.accessToken); if (d.refreshToken) lsSet(REFRESH_KEY, d.refreshToken); return { ok: true }; }
    if (r.status === 401 || d.code === 'REFRESH_TOKEN_EXPIRED' || d.code === 'INVALID_TOKEN') return { ok: false, expired: true };
    return { ok: false, expired: false };
  }, function () { return { ok: false, expired: false }; });
  var clear = function () { refreshing = null; };
  refreshing.then(clear, clear);
  return refreshing;
}
function api(path, opts) {
  opts = opts || {};
  function send() {
    var h = { 'Accept': 'application/json' };
    if (opts.body !== undefined) h['Content-Type'] = 'application/json';
    var t = lsGet(TOKEN_KEY); if (t) h['Authorization'] = 'Bearer ' + t;
    var did = lsGet(DEVICE_KEY); if (did) h['X-Device-Id'] = did;
    return xhr(opts.method || 'GET', API_BASE + path, h, opts.body !== undefined ? JSON.stringify(opts.body) : null, opts.timeout || 30000);
  }
  return send().then(function (r) {
    if (r.status !== 401) return r;
    var code = r.data && r.data.code;
    if (code === 'ACCOUNT_SUSPENDED') { endSession('Account suspended', r.data.message || 'Your account has been suspended, contact support'); return r; }
    if (code === 'ACCESS_TOKEN_EXPIRED' || code === 'INVALID_TOKEN') {
      return refreshAccess().then(function (rf) {
        if (rf.ok) return send().then(function (r2) { var c2 = r2.data && r2.data.code; if (r2.status === 401 && (c2 === 'ACCESS_TOKEN_EXPIRED' || c2 === 'INVALID_TOKEN')) endSession(); return r2; }, netFail);
        if (rf.expired) { endSession(); return r; }
        return netFail();
      });
    }
    return r;
  }, netFail);
}
function failMsg(r, fb) { return r.network ? 'No connection. Check your internet and try again.' : ((r.data && r.data.message) || fb); }
function fetchPage(p) {
  return api(EP.list + '?page=' + p + '&limit=' + LIMIT).then(function (r) {
    if (!r.ok || !r.data.success) throw new Error(failMsg(r, 'Could not load your transactions.'));
    return r.data;
  });
}
var details = {};
function fetchOne(ref) {
  return api(EP.one(ref)).then(function (r) {
    if (!r.ok || !r.data.success || !r.data.transaction) throw new Error(failMsg(r, 'Could not load this transaction.'));
    var D = detailOf(r.data.transaction); details[D.id] = D; return D;
  });
}

/* ============================================================================
   6. MODEL
============================================================================ */
var TYPES = {
  data:{ icon:'wifi', tint:'t-blue', c:'#00aaff', label:'Data' },
  airtime:{ icon:'call', tint:'t-green', c:'#00c07a', label:'Airtime' },
  cable:{ icon:'tv', tint:'t-purple', c:'#8b5cf6', label:'Cable TV' },
  electricity:{ icon:'bulb', tint:'t-amber', c:'#f59e0b', label:'Electricity' },
  exam:{ icon:'cap', tint:'t-pink', c:'#ff4d8d', label:'Exam Pin' },
  epin:{ icon:'ticket', tint:'t-blue', c:'#4fc4ff', label:'E-Pin' },
  sms:{ icon:'message', tint:'t-green', c:'#35d49b', label:'Bulk SMS' },
  wallet_fund:{ icon:'wallet', tint:'t-green', c:'#00c07a', label:'Wallet Funding' },
  wallet_transfer:{ icon:'swap', tint:'t-blue', c:'#4fc4ff', label:'Transfer' },
  earncial_transfer:{ icon:'swap', tint:'t-purple', c:'#a78bfa', label:'Transfer' },
  cashback:{ icon:'gift', tint:'t-amber', c:'#fbbf24', label:'Cashback' },
  refund:{ icon:'undo', tint:'t-green', c:'#34d399', label:'Refund' },
  referral_bonus:{ icon:'users', tint:'t-pink', c:'#f472b6', label:'Referral Bonus' }
};
var OTHER = { icon:'file', tint:'t-gray', c:'#8096b8', label:'Other' };
function typeMeta(t) { return TYPES[t] || OTHER; }
var CHIPS = [['all', 'All', 'all'], ['data', 'Data', 'wifi'], ['airtime', 'Airtime', 'call'], ['cable', 'Cable', 'tv'], ['electricity', 'Electricity', 'bulb'], ['exam', 'Exam', 'cap'], ['epin', 'Recharge cards', 'ticket'], ['sms', 'SMS', 'message'], ['wallet_fund', 'Funding', 'wallet'], ['wallet_transfer', 'Transfers', 'swap'], ['earncial_transfer', 'Earncial', 'swap'], ['cashback', 'Cashback', 'gift'], ['refund', 'Refunds', 'undo'], ['referral_bonus', 'Referrals', 'users']];
var STX = { success:['Successful', 'st-ok'], pending:['Pending', 'st-pending'], failed:['Failed', 'st-failed'], reversed:['Reversed', 'st-reversed'] };
function statusOf(s) { return STX[s] ? s : 'pending'; }
function colorOf(s) { return ({ success:'#00c07a', pending:'#f59e0b', failed:'#e8334a', reversed:'#8b5cf6' })[s] || '#8096b8'; }
function toTs(v) { var t = typeof v === 'number' ? v : Date.parse(v); return isNaN(t) ? 0 : t; }

/* list row. Everything searchable is joined into one lowercase string (hay) once, so searching is instant. */
function item(r) {
  var st = statusOf(r.status), sub = String(r.subtitle || ''), title = r.title || 'Transaction', type = r.type;
  var cat = r.category || typeMeta(type).label, ts = toTs(r.createdAt);
  var x = {
    id: r.id || r.reference, ref: r.reference || r.id, type: type, category: cat, title: title, sub: sub,
    credit: r.direction === 'credit', amount: num(r.amount), amountText: r.amountFormatted || naira(r.amount), status: st,
    after: r.balanceAfter == null ? null : num(r.balanceAfter), hasDelivery: !!r.hasDelivery, ts: ts, cat: r.createdAt, dtext: r.dateFormatted || '',
    brand: brandOf(type, title + ' ' + sub)
  };
  var extra = /^0\d{10}$/.test(sub) ? ' 234' + sub.slice(1) + ' ' + sub.slice(1) : '', d = new Date(ts);
  x.hay = [title, sub + extra, x.ref, cat, STX[st][0], st, x.amountText, String(Math.round(x.amount * 100) / 100), x.credit ? 'credit received money in' : 'debit sent money out', x.dtext, MONF[d.getMonth()], DOWF[d.getDay()], dayWord(ts), String(type).replace(/_/g, ' ')].join(' ').toLowerCase();
  return x;
}
function compact(x) { return { id:x.id, reference:x.ref, type:x.type, category:x.category, title:x.title, subtitle:x.sub, direction:x.credit ? 'credit' : 'debit', amount:x.amount, amountFormatted:x.amountText, status:x.status, balanceAfter:x.after, hasDelivery:x.hasDelivery, createdAt:x.cat, dateFormatted:x.dtext }; }

/* full receipt */
function detailOf(d) {
  var st = statusOf(d.status), dt = d.dates || {}, bal = d.balance || {}, pr = d.product || {};
  return {
    id: d.id || d.reference, ref: d.reference || d.id, type: d.type, category: d.category || typeMeta(d.type).label,
    title: d.title || 'Transaction', desc: d.description || d.title || 'Transaction', message: d.message || '',
    status: st, credit: d.direction === 'credit', amount: num(d.amount), amountText: d.amountFormatted || naira(d.amount),
    discount: num(d.discount), cashback: num(d.cashback),
    before: bal.before == null ? null : num(bal.before), after: bal.after == null ? null : num(bal.after),
    benef: d.beneficiary || null, product: pr, channel: d.channel || '',
    ts: toTs(dt.createdAt), createdText: dt.createdAtFormatted || '', doneTs: toTs(dt.completedAt), doneText: dt.completedAtFormatted || '',
    refund: d.refund || null, delivery: d.delivery || null,
    ussd: Array.isArray(d.ussd) ? d.ussd : [], attempts: Array.isArray(d.attempts) ? d.attempts : [],
    brand: brandOf(d.type, ((d.delivery && d.delivery.network) || pr.network || '') + ' ' + (d.title || ''))
  };
}

/* ============================================================================
   7. STATE, CACHE, LOADING (everything is loaded once, then filtered in the page)
============================================================================ */
var F = { period:'month', type:'all', status:'all', dir:'all', q:'', from:'', to:'' };
var byId = {}, items = [], ver = 0, state = 'idle', loadErr = '', capped = false, loadP = null, shown = CHUNK, drawn = 0, ready = false, memo = { key: '', list: [] };

function tokenUid() {
  try { var p = (lsGet(TOKEN_KEY) || '').split('.')[1]; return p ? String(JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/'))).id || '') : ''; } catch (e) { return ''; }
}
function rebuild() {
  var a = [], k;
  for (k in byId) if (Object.prototype.hasOwnProperty.call(byId, k)) a.push(byId[k]);
  a.sort(function (p, q) { return q.ts - p.ts; });
  items = a; ver++;
}
function loadCache() {
  var c = readJSON(CACHE_KEY), i, x;
  if (!c || c.ver !== 1 || !c.uid || c.uid !== tokenUid() || !c.list || !c.list.length) return false;
  for (i = 0; i < c.list.length; i++) { x = item(c.list[i]); x.stale = true; byId[x.id] = x; }
  rebuild(); return true;
}
function saveCache() { lsSet(CACHE_KEY, JSON.stringify({ ver: 1, uid: tokenUid(), ts: Date.now(), list: items.slice(0, CACHE_MAX).map(compact) })); }

function absorb(d) {
  var l = d.transactions || [], i, x;
  for (i = 0; i < l.length; i++) { x = item(l[i]); byId[x.id] = x; }
}
function fetchRest(pages) {
  return new Promise(function (resolve) {
    var next = 2, active = 0, failed = null;
    function pump() {
      while (active < CONCURRENCY && next <= pages && !failed) {
        (function (p) {
          active++;
          fetchPage(p).then(function (d) { absorb(d); scheduleRender(); active--; pump(); }, function (e) { failed = e; active--; pump(); });
        })(next++);
      }
      if (active === 0) resolve(failed);
    }
    pump();
  });
}
function loadAll() {
  if (loadP) return loadP;
  state = 'loading'; loadErr = '';
  renderSummary(false); renderList();
  loadP = fetchPage(1).then(function (d) {
    absorb(d); rebuild(); renderSummary(false); renderList(); renderTools();
    var pages = num(d.pages); capped = pages > MAX_PAGES;
    return fetchRest(Math.min(pages, MAX_PAGES));
  }).then(function (err) {
    if (err) { loadErr = err.message; if (!items.length) state = 'error'; else { state = 'done'; toast('Could not load everything', err.message, 'warn'); } }
    else { var k; for (k in byId) if (Object.prototype.hasOwnProperty.call(byId, k) && byId[k].stale) delete byId[k]; state = 'done'; }
  }, function (e) {
    loadErr = e.message;
    if (!items.length) state = 'error'; else { state = 'done'; toast('Could not refresh', e.message, 'warn'); }
  }).then(function () {
    loadP = null; rebuild(); if (state === 'done') saveCache();
    renderSummary(false); renderList(); renderTools();
  });
  return loadP;
}
function syncLatest() {                                          // quick refresh of the newest transactions
  if (loadP || state !== 'done') return loadP || Promise.resolve();
  return fetchPage(1).then(function (d) { absorb(d); rebuild(); saveCache(); renderSummary(false); renderList(); }, function () {});
}
var rT = null;
function scheduleRender() { if (rT) return; rT = setTimeout(function () { rT = null; rebuild(); renderSummary(false); renderList(); renderTools(); }, 160); }

/* ---- period, filters ---- */
function pbPeriod() {
  var n = new Date(), y = n.getFullYear(), m = n.getMonth(), a, b;
  if (F.period === 'month') return [new Date(y, m, 1).getTime(), Infinity];
  if (F.period === 'last') return [new Date(y, m - 1, 1).getTime(), new Date(y, m, 1).getTime()];
  if (F.period === 'd90') return [Date.now() - 90 * DAY, Infinity];
  if (F.period === 'custom') { a = parseLocal(F.from); b = parseLocal(F.to); return [a ? a.getTime() : 0, b ? b.getTime() + DAY : Infinity]; }
  return [0, Infinity];
}
function periodLabel() { return ({ month:'This month', last:'Last month', d90:'Last 90 days', all:'All time', custom:(F.from || '...') + ' to ' + (F.to || 'today') })[F.period]; }
function words() { var q = F.q.toLowerCase().replace(/^\s+|\s+$/g, ''); return q ? q.split(/\s+/) : []; }
function activeFilters() { return (F.status !== 'all' ? 1 : 0) + (F.dir !== 'all' ? 1 : 0) + (F.period === 'custom' ? 1 : 0); }
function filtered() {
  var key = ver + '|' + F.period + F.type + F.status + F.dir + F.q + F.from + F.to;
  if (memo.key === key) return memo.list;
  var ws = words(), b = ws.length ? [0, Infinity] : pbPeriod(), out = [], i, j, x, ok;     // a search looks through ALL time
  for (i = 0; i < items.length; i++) {
    x = items[i];
    if (x.ts < b[0] || x.ts >= b[1]) continue;
    if (F.type !== 'all' && x.type !== F.type) continue;
    if (F.status !== 'all' && x.status !== F.status) continue;
    if (F.dir !== 'all' && (F.dir === 'in') !== x.credit) continue;
    ok = true; for (j = 0; j < ws.length; j++) if (x.hay.indexOf(ws[j]) < 0) { ok = false; break; }
    if (ok) out.push(x);
  }
  memo.key = key; memo.list = out; return out;
}
function incomplete() {                                          // older transactions may still be arriving
  if (state !== 'loading') return false;
  var b = words().length ? [0, Infinity] : pbPeriod();
  return !items.length || b[0] === 0 || items[items.length - 1].ts > b[0];
}
function refilter() { shown = CHUNK; drawn = 0; renderList(); renderTools(); }

/* ============================================================================
   8. SKELETONS (same layout as the real thing, every block shines)
============================================================================ */
function sk(w, h, extra) { return '<div class="sk" style="width:' + w + ';height:' + h + 'px;' + (extra || '') + '"></div>'; }
function sumSkeleton() {
  var bars = '', hs = [30, 44, 26, 52, 38, 60, 34, 46, 28, 54, 40, 32, 50, 36, 58, 30, 44, 48], i;
  for (i = 0; i < hs.length; i++) bars += '<div class="sk" style="flex:1;margin-right:3px;height:' + hs[i] + 'px;border-radius:4px 4px 2px 2px"></div>';
  return sk('70px', 12) + sk('180px', 34, 'margin-top:8px') +
    '<div class="two">' + '<div class="pill2"><div class="sk" style="width:60px;height:10px"></div>' + sk('88px', 16, 'margin-top:8px') + '</div><div class="pill2"><div class="sk" style="width:90px;height:10px"></div>' + sk('40px', 16, 'margin-top:8px') + '</div></div>' +
    '<div class="chart" style="align-items:flex-end">' + bars + '</div>' + sk('120px', 11, 'margin-top:10px') + sk('100%', 8, 'margin-top:12px;border-radius:99px') +
    '<div style="display:flex;margin-top:12px">' + sk('64px', 11, 'margin-right:14px') + sk('74px', 11, 'margin-right:14px') + sk('58px', 11) + '</div>';
}
function skRows(n) {
  var h = '', i;
  for (i = 0; i < n; i++) h += '<div class="sk-row"><div class="sk" style="width:42px;height:42px;border-radius:14px"></div><div class="sk-m">' + sk((52 + (i * 13) % 30) + '%', 13) + sk((30 + (i * 17) % 25) + '%', 10, 'margin-top:8px') + '</div><div class="sk-e">' + sk('74px', 13, 'margin-left:auto') + sk('46px', 10, 'margin:8px 0 0 auto') + '</div></div>';
  return h;
}
function skList() { return '<section class="grp">' + sk('70px', 11, 'margin:12px 4px 8px') + '<div class="card">' + skRows(3) + '</div></section><section class="grp">' + sk('96px', 11, 'margin:14px 4px 8px') + '<div class="card">' + skRows(4) + '</div></section>'; }
function skRc(n) { var h = '', i; for (i = 0; i < n; i++) h += '<div class="sk-rc">' + sk('76px', 12) + sk((90 + (i * 23) % 60) + 'px', 13) + '</div>'; return h; }
function rcSkeleton(x) {
  var h = '<section class="card hero">' + sk('64px', 56, 'margin:0 auto 12px') + sk('52%', 14, 'margin:0 auto') + sk('46%', 32, 'margin:12px auto 0') + sk('96px', 28, 'margin:12px auto 0;border-radius:99px') +
    '<div class="trk">' + [0, 1, 2].map(function () { return '<div class="stp"><div class="sk" style="width:28px;height:28px;border-radius:50%;margin:0 auto"></div>' + sk('60%', 11, 'margin:10px auto 0') + sk('44%', 9, 'margin:6px auto 0') + '</div>'; }).join('') + '</div>' +
    sk('100%', 54, 'margin-top:18px;border-radius:14px') + '</section>';
  if (x && x.hasDelivery) h += '<section><div class="vh2"><div>' + sk('120px', 14) + sk('90px', 10, 'margin-top:6px') + '</div>' + sk('38px', 38, 'margin-left:8px;border-radius:12px') + sk('38px', 38, 'margin-left:8px;border-radius:12px') + '</div><div class="card" style="padding:14px 16px"><div style="display:flex;align-items:center">' + sk('46px', 46, 'border-radius:14px;margin-right:12px') + '<div style="flex:1">' + sk('60%', 11) + sk('36%', 20, 'margin-top:8px') + '</div></div>' + sk('100%', 2, 'margin:16px 0') + sk('40px', 10) + sk('80%', 22, 'margin-top:8px') + sk('50%', 10, 'margin-top:10px') + '</div></section>';
  h += '<section class="card det" style="padding-bottom:6px">' + sk('140px', 15, 'margin-bottom:4px') + skRc(8) + '</section>';
  h += '<section class="card more-a">' + sk('110px', 15) + sk('100%', 18, 'margin:16px 0 14px') + sk('100%', 18, 'margin-bottom:14px') + '</section>';
  return h;
}
function rcFootSkeleton(x) { return x && x.status === 'pending' ? sk('100%', 52, 'border-radius:99px') : '<div class="grid2">' + sk('100%', 52, 'border-radius:99px') + sk('100%', 52, 'border-radius:99px') + '</div>'; }

/* ============================================================================
   9. RENDER: PERIOD, CHIPS, SUMMARY, LIST
============================================================================ */
function renderPeriod() {
  var P2 = [['month', 'This month'], ['last', 'Last month'], ['d90', '90 days'], ['all', 'All time']];
  if (F.period === 'custom') P2.push(['custom', 'Custom']);
  $('period').innerHTML = P2.map(function (p) { return '<button role="tab" data-p="' + p[0] + '" class="' + (F.period === p[0] ? 'on' : '') + '" aria-selected="' + (F.period === p[0]) + '">' + p[1] + '</button>'; }).join('');
}
function renderChips() { $('chips').innerHTML = CHIPS.map(function (c) { return '<button class="ch ' + (F.type === c[0] ? 'on' : '') + '" data-t="' + c[0] + '">' + ico(c[2]) + c[1] + '</button>'; }).join(''); }
function renderTools() { var n = activeFilters(); $('fCount').hidden = !n; $('fCount').textContent = n; $('qClear').hidden = !$('q').value; }
function countUp(node, to, fmt) { var t0 = Date.now(); (function step() { var p = Math.min(1, (Date.now() - t0) / 800), e = 1 - Math.pow(1 - p, 3); node.textContent = fmt(to * e); if (p < 1) requestAnimationFrame(step); })(); }

var lastSumKey = '';
function renderSummary(forceAnim) {
  var box = $('sum');
  if (!items.length) { box.innerHTML = state === 'error' ? '<small>Summary unavailable</small><div class="chart-tip" style="margin-top:8px">We could not load your transactions.</div>' : sumSkeleton(); return; }
  var b = pbPeriod(), l = [], i, x;
  for (i = 0; i < items.length; i++) { x = items[i]; if (x.status === 'success' && x.ts >= b[0] && x.ts < b[1]) l.push(x); }
  var out = l.filter(function (v) { return !v.credit; }), inn = l.filter(function (v) { return v.credit; });
  var spent = sum(out, function (v) { return v.amount; }), funded = sum(inn, function (v) { return v.amount; });
  var end = b[1] === Infinity ? Date.now() + 1 : b[1] - 1, minTs = l.length ? l[l.length - 1].ts : end - DAY;
  var start = b[0] > 0 ? b[0] : minTs, span = Math.max(1, Math.round((end - start) / DAY));
  var n = F.period === 'd90' ? 13 : F.period === 'all' ? Math.max(3, Math.min(24, Math.ceil(span / 30))) : span <= 31 ? span : Math.min(26, Math.ceil(span / 7));
  var step = (end - start) / n, bk = [], by = {}, cats, mx;
  for (i = 0; i < n; i++) bk.push(0);
  out.forEach(function (v) { bk[Math.min(n - 1, Math.max(0, Math.floor((v.ts - start) / step)))] += v.amount; by[v.type] = (by[v.type] || 0) + v.amount; });
  mx = Math.max.apply(null, bk.concat([1]));
  cats = Object.keys(by).sort(function (p, q) { return by[q] - by[p]; });
  var key = F.period + F.from + F.to, anim = forceAnim || key !== lastSumKey; lastSumKey = key;
  box.innerHTML = '<small>Money out</small><div class="big" id="sSpent">' + naira(anim ? 0 : spent) + '</div>' +
    '<div class="two"><div class="pill2"><small>Money in</small><b id="sFund">' + naira(anim ? 0 : funded) + '</b></div><div class="pill2"><small>Successful transactions</small><b id="sCnt">' + (anim ? 0 : l.length) + '</b></div></div>' +
    '<div class="chart" id="chart">' + bk.map(function (v, k) { return '<i class="bar" data-i="' + k + '" data-v="' + v + '" style="height:' + (anim ? 3 : Math.max(3, v / mx * 64)) + 'px"></i>'; }).join('') + '</div><div class="chart-tip" id="tip">Tap a bar to see that period</div>' +
    '<div class="cat">' + cats.map(function (k) { return '<i style="background:' + typeMeta(k).c + ';width:' + (anim ? 0 : (by[k] / (spent || 1) * 100).toFixed(1)) + '%" data-w="' + (by[k] / (spent || 1) * 100).toFixed(1) + '"></i>'; }).join('') + '</div>' +
    '<div class="legend">' + cats.slice(0, 4).map(function (k) { return '<span style="--c:' + typeMeta(k).c + '">' + esc(typeMeta(k).label) + ' ' + Math.round(by[k] / (spent || 1) * 100) + '%</span>'; }).join('') + '</div>' +
    (state === 'loading' ? '<div class="sumnote">Still loading older transactions...</div>' : capped ? '<div class="sumnote">Based on your latest ' + items.length + ' transactions.</div>' : '');
  if (anim) {
    countUp($('sSpent'), spent, function (v) { return naira(v); }); countUp($('sFund'), funded, function (v) { return naira(v); }); countUp($('sCnt'), l.length, function (v) { return String(Math.round(v)); });
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      each(box.querySelectorAll('.bar'), function (e) { e.style.height = Math.max(3, +e.getAttribute('data-v') / mx * 64) + 'px'; });
      each(box.querySelectorAll('.cat i'), function (e) { e.style.width = e.getAttribute('data-w') + '%'; });
    }); });
  }
  $('chart').addEventListener('click', function (ev) {
    var bar = closest(ev.target, '.bar'); if (!bar) return;
    each($('chart').querySelectorAll('.bar'), function (z) { z.classList.remove('on'); }); bar.classList.add('on');
    var k = +bar.getAttribute('data-i'), a = new Date(start + k * step), c2 = new Date(start + (k + 1) * step - 1), fd = function (d) { return d.getDate() + ' ' + MON[d.getMonth()]; };
    $('tip').textContent = (span <= 31 && F.period !== 'd90' ? fd(a) : fd(a) + ' to ' + fd(c2)) + ': ' + naira(+bar.getAttribute('data-v'));
  });
}

function txHtml(x, i, prev) {
  var T = typeMeta(x.type), s = STX[x.status], anim = i >= prev;
  var attr = anim ? ' rise" style="--d:' + Math.min(i - prev, 10) * 30 + 'ms' : '';
  return '<button class="tx' + attr + '" data-id="' + esc(x.id) + '"><span class="ico lg">' + logoImg(x.brand) + '<i class="bdg ' + T.tint + '">' + ico(T.icon) + '</i></span>' +
    '<span class="tx-main"><b>' + esc(x.title) + '</b><small>' + (x.hasDelivery ? '<span class="kico">' + ico('key') + '</span>' : '') + esc(x.sub || x.category) + ' \u00B7 ' + timeOf(x.ts) + '</small></span>' +
    '<span class="tx-end"><span class="amt ' + (x.credit ? 'in' : '') + '">' + (x.credit ? '+' : '-') + esc(x.amountText) + '</span><span class="st ' + s[1] + '">' + s[0] + '</span></span></button>';
}
function renderList() {
  var L = $('list');
  if (!items.length && state !== 'done') {
    if (state === 'error') { L.innerHTML = '<div class="card empty"><div class="ill" style="background:rgba(232,51,74,.1);color:var(--error)">' + ico('warn') + '</div><h3>Could not load</h3><p>' + esc(loadErr) + '</p><button class="btn btn-primary sm" id="retry">Try again</button></div>'; return; }
    L.innerHTML = skList(); return;
  }
  var v = filtered(), more = shown < v.length, inc = incomplete();
  var foot = more ? '<div class="more"><i class="mini-spin"></i>Loading more...</div>' : inc ? '<div class="more"><i class="mini-spin"></i>Loading older transactions (' + items.length + ' so far)...</div>' : capped ? '<div class="more">Showing your latest ' + items.length + ' transactions</div>' : '<div class="more">You are all caught up</div>';
  if (!v.length) {
    if (inc) { L.innerHTML = '<div class="more"><i class="mini-spin"></i>Searching your transactions...</div>'; return; }
    var act = F.q || F.type !== 'all' || activeFilters();
    L.innerHTML = '<div class="card empty rise"><div class="ill">' + ico('inbox') + '</div><h3>' + (act ? 'No matching transactions' : 'No transactions yet') + '</h3><p>' + (act ? 'Try a different search or clear your filters.' : 'When you buy data, airtime or fund your wallet, it will show up here.') + '</p>' + (act ? '<button class="btn btn-primary sm" id="clearF">Clear filters</button>' : '') + '</div>';
    return;
  }
  var part = v.slice(0, shown), prev = drawn, groups = [];
  part.forEach(function (x, i) { var k = dayLabel(x.ts), g = groups[groups.length - 1]; if (g && g.k === k) g.items.push([x, i]); else groups.push({ k: k, items: [[x, i]] }); });
  var info = (F.q || F.type !== 'all' || activeFilters()) ? '<div class="rescount">' + v.length + ' result' + (v.length === 1 ? '' : 's') + (F.q ? ' \u00B7 searching all time' : '') + '</div>' : '';
  L.innerHTML = info + groups.map(function (g) {
    var tot = sum(g.items, function (p) { return p[0].credit || p[0].status !== 'success' ? 0 : p[0].amount; });
    return '<section class="grp"><h3 class="dh">' + esc(g.k) + (tot ? '<em>' + naira(tot, 0) + ' spent</em>' : '') + '</h3><div class="card">' + g.items.map(function (p) { return txHtml(p[0], p[1], prev); }).join('') + '</div></section>';
  }).join('') + foot;
  drawn = part.length;
  setTimeout(checkMore, 0);
}
function checkMore() {
  if (rcOpen || !ready) return;
  if ($('sentinel').getBoundingClientRect().top < window.innerHeight + 500 && shown < filtered().length) { shown += CHUNK; renderList(); }
}
if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { if (es[0].isIntersecting) checkMore(); }, { rootMargin: '500px' }).observe($('sentinel'));
var scT = null; window.addEventListener('scroll', function () { if (scT) return; scT = setTimeout(function () { scT = null; checkMore(); }, 120); });

/* ============================================================================
   10. RECEIPT SCREEN
============================================================================ */
function rowsOf(D) {                                               // the full list, for the person who made the purchase
  var r = [['Reference', D.ref, 'copy'], ['Service', D.category]], b = D.benef, p = D.product;
  if (D.createdText) r.push(['Date', D.createdText]);
  if (D.doneText && D.status !== 'pending') r.push(['Completed', D.doneText]);
  if (b && b.value) r.push([b.label, b.value, b.account ? '' : 'copy']);
  if (b && b.bank) r.push(['Bank', b.bank]);
  if (b && b.account) r.push(['Account number', b.account, 'copy']);
  if (p.network) r.push(['Network', p.network]);
  if (p.name) r.push(['Product', p.name]);
  if (p.planType) r.push(['Plan type', p.planType]);
  if (p.quantity) r.push(['Quantity', String(p.quantity)]);
  r.push(['Amount', D.amountText]);
  if (D.discount > 0) r.push(['Discount', naira(D.discount)]);
  if (D.cashback > 0) r.push(['Cashback', naira(D.cashback)]);
  if (D.channel) r.push(['Channel', cap(D.channel)]);
  if (isNum(D.before)) r.push(['Balance before', naira(D.before)]);
  if (isNum(D.after)) r.push(['Balance after', naira(D.after)]);
  if (D.refund) { r.push(['Refunded', D.refund.amountFormatted || naira(D.refund.amount)]); if (D.refund.at) r.push(['Refund date', fullDate(toTs(D.refund.at))]); }
  return r.filter(function (x) { return x[1] != null && x[1] !== ''; });
}
function shareRows(D) {                                            // only what a customer needs: no balance, discount, cashback or channel
  var r = [['Transaction type', D.category]], p = D.product, b = D.benef;
  var prod = [p.network, p.name].filter(Boolean).join(' ');
  if (prod) r.push(['Product', prod]);
  if (p.planType) r.push(['Plan type', p.planType]);
  if (p.quantity) r.push(['Quantity', String(p.quantity)]);
  if (b && b.value) r.push([b.label, b.value]);
  if (b && b.bank) r.push(['Bank', b.bank]);
  if (b && b.account) r.push(['Account number', b.account]);
  r.push(['Date', D.createdText || fullDate(D.ts)]);
  r.push(['Reference', D.ref]);
  return r;
}
function spaced(v) { return /^\d+$/.test(v) ? v.replace(/(\d{4})(?=\d)/g, '$1 ') : v; }
function vaultItems(D) {
  var v = D.delivery; if (D.status !== 'success' || !v) return [];
  if (D.type === 'epin') return (v.cards || []).map(function (c, i) { return { k:'Card ' + (i + 1), v:c.pin, f:c.pinFormatted || c.pin, serial:c.serial, dial:c.dial, code:c.rechargeCode }; });
  if (D.type === 'exam') return (v.pins || []).map(function (c, i) { return { k:'PIN ' + (i + 1), v:c.pin, f:spaced(c.pin), serial:c.serial }; });
  if (D.type === 'electricity' && v.token) return [{ k:'Token', v:v.token, f:v.tokenFormatted || v.token }];
  return [];
}
function stepsOf(D) {
  var a = D.credit ? ['Request received', 'Verifying', 'Wallet credited'] : ['Order placed', 'Processing', 'Delivered'];
  var t2 = D.attempts.length && D.attempts[0].at ? toTs(D.attempts[0].at) : D.ts;
  var s = [{ l:a[0], t:stamp(D.ts), s:'done' }, { l:a[1], t:stamp(t2), s:'done' }];
  if (D.status === 'pending') s.push({ l:'Delivering', t:'Please wait', s:'pending' });
  else if (D.status === 'failed') s.push({ l:'Failed', t:stamp(D.doneTs || D.ts), s:'failed' });
  else if (D.status === 'reversed') s.push({ l:'Reversed', t:stamp(D.doneTs || D.ts), s:'reversed' });
  else s.push({ l:a[2], t:stamp(D.doneTs || D.ts), s:'done' });
  return s;
}

/* recharge cards, exam PINs and tokens, drawn as proper cards */
function ticketColors(D) { return D.type === 'epin' ? (BRANDC[D.brand] || BRANDC.def) : D.type === 'exam' ? ['#ff4d8d', '#c2185b', '#ffffff'] : ['#f5a30b', '#d97706', '#ffffff']; }
function ticketTitle(D) {
  var v = D.delivery || {};
  if (D.type === 'epin') return (NETNAME[D.brand] || v.network || 'SubHub') + ' Recharge Card';
  if (D.type === 'exam') return (v.exam || D.product.name || 'Exam') + ' Result Checker';
  return (v.disco || D.product.network || 'Electricity') + ' Token';
}
function ticketValue(D) { var v = D.delivery || {}; return D.type === 'epin' ? (v.faceValue != null ? naira(v.faceValue, 0) : '') : D.type === 'electricity' ? D.amountText : ''; }
function ticketHtml(D, it, i) {
  var c = ticketColors(D);
  return '<div class="vcard" style="--c1:' + c[0] + ';--c2:' + c[1] + ';--tx:' + c[2] + '"><div class="vc-top"><span class="vc-logo">' + logoImg(D.type === 'epin' ? D.brand : '') + '</span><div class="vc-t"><small>' + esc(ticketTitle(D)) + '</small><b>' + esc(ticketValue(D) || D.category) + '</b></div><span class="vc-n">#' + (i + 1) + '</span></div>' +
    '<div class="vc-cut"><i></i><i></i></div><div class="vc-body"><small>' + esc(it.k.toUpperCase()) + '</small><code>' + esc(it.f) + '</code>' + (it.serial ? '<small class="sr">Serial: ' + esc(it.serial) + '</small>' : '') +
    '<div class="vc-act"><button type="button" class="cp" data-cp="' + esc(it.v) + '">Copy ' + (D.type === 'electricity' ? 'token' : 'PIN') + '</button>' + (it.serial ? '<button type="button" class="cp" data-cp="' + esc(it.serial) + '">Copy serial</button>' : '') + (it.dial ? '<a class="cp go" href="' + esc(it.dial) + '">Load card</a>' : '') + '</div>' +
    '<div class="vc-brand"><span class="wm"><b>Sub</b><i>Hub</i></span><em>' + (it.code ? esc(it.code) : D.type === 'electricity' && D.delivery && D.delivery.meterNumber ? 'Meter ' + esc(D.delivery.meterNumber) : 'Keep this safe') + '</em></div></div></div>';
}

function closeReceipt() {
  if (!rcOpen) return;
  clearInterval(rcOpen.timer);
  if (rcOpen.root.parentNode) rcOpen.root.parentNode.removeChild(rcOpen.root);
  rcOpen = null; if (!openCtl) document.body.classList.remove('lock');
}
function openReceipt(id) {
  if (rcOpen) closeReceipt();
  var root = el('div', 'rcs'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
  root.innerHTML = '<header class="rcs-top"><button class="icon-btn" data-a="back" aria-label="Back">' + ico('back') + '</button><h2>Transaction details</h2><button class="icon-btn" data-a="help" aria-label="Report a problem">' + ico('help') + '</button></header>' +
    '<div class="rcs-body"><div class="rcs-in" id="rcBody"></div></div><footer class="rcs-foot"><div class="rcs-in" id="rcFoot"></div></footer>';
  document.body.appendChild(root); document.body.classList.add('lock');
  rcOpen = { id: id, root: root, body: root.querySelector('.rcs-body'), D: null, timer: null };
  root.addEventListener('click', onReceiptClick);
  var cached = details[id], x = byId[id];
  if (cached) { paintReceipt(cached); if (cached.status === 'pending') refreshReceipt(true); return; }
  $('rcBody').innerHTML = rcSkeleton(x); $('rcFoot').innerHTML = rcFootSkeleton(x);
  fetchOne(id).then(paintReceipt, function (err) {
    if (!rcOpen || rcOpen.id !== id) return;
    $('rcBody').innerHTML = '<section class="card empty"><div class="ill" style="background:rgba(232,51,74,.1);color:var(--error)">' + ico('warn') + '</div><h3>Could not load</h3><p>' + esc(err.message) + '</p><button class="btn btn-primary sm" data-a="retry">Try again</button></section>';
    $('rcFoot').innerHTML = '';
  });
}
function paintReceipt(D) {
  if (!rcOpen || rcOpen.id !== D.id) return;
  rcOpen.D = D;
  var s = STX[D.status], its = vaultItems(D), keep = rcOpen.body.scrollTop;
  var kind = ({ success:['ok', 'check'], pending:['warn', 'warn'], failed:['bad', 'warn'], reversed:['warn', 'info'] })[D.status];
  var trk = '<div class="trk">' + stepsOf(D).map(function (p) { return '<div class="stp ' + p.s + '"><span class="dot">' + (p.s === 'done' ? ico('check') : p.s === 'pending' ? '<i class="mini-spin"></i>' : ico('x')) + '</span><b>' + esc(p.l) + '</b><small>' + esc(p.t) + '</small></div>'; }).join('') + '</div>';
  var hero = '<section class="card hero"><span class="hlogo">' + logoImg(D.brand) + '</span><div class="hsvc">' + esc(D.desc) + '</div><div class="rc-amt">' + (D.credit ? '+' : '') + esc(D.amountText) + '</div><div class="hs ' + s[1] + '">' + s[0] + '</div>' + trk +
    (D.message ? '<div class="note ' + kind[0] + '">' + ico(kind[1]) + '<span>' + esc(D.message) + '</span></div>' : '') + '</section>';
  var vault = '';
  if (its.length) {
    var vt = D.type === 'epin' ? 'Recharge cards' : D.type === 'exam' ? 'Result checker PINs' : 'Meter token';
    vault = '<section><div class="vh2"><div><b>' + vt + '</b><small>' + its.length + (its.length > 1 ? ' items' : ' item') + '</small></div><button class="vb" data-a="pcopy" aria-label="Copy all">' + ico('copy') + '</button><button class="vb" data-a="pdl" aria-label="Download">' + ico('download') + '</button></div>' +
      its.map(function (it, i) { return ticketHtml(D, it, i); }).join('') + '</section>';
  }
  var refund = D.refund ? '<section class="card banner"><span class="bi">' + ico('undo') + '</span><div><b>Refunded to your wallet</b><small>' + esc(D.refund.amountFormatted || naira(D.refund.amount)) + (D.refund.at ? ' \u00B7 ' + esc(fullDate(toTs(D.refund.at))) : '') + '</small></div></section>' : '';
  var det = '<section class="card det"><h4>Transaction details</h4>' + rowsOf(D).map(function (r) { return '<div class="rc-row"><span>' + esc(r[0]) + '</span>' + (r[2] ? '<b><button data-cp="' + esc(r[1]) + '">' + esc(r[1]) + ico('copy') + '</button></b>' : '<b>' + esc(r[1]) + '</b>') + '</div>'; }).join('') + '</section>';
  var ussd = D.ussd.length ? '<section class="card att"><h4>Useful codes</h4>' + D.ussd.map(function (u) { return '<div class="att-row"><div><b>' + esc(u.label) + '</b><small>' + esc(u.code) + '</small></div><button class="cp" data-cp="' + esc(u.code) + '">Copy</button><a class="cp go" href="' + esc(u.dial) + '">Dial</a></div>'; }).join('') + '</section>' : '';
  var att = D.attempts.length ? '<section class="card att"><h4>Delivery attempts</h4>' + (D.attempts.length > 1 ? '<p class="att-sub">SubHub Engine switched provider automatically.</p>' : '') + D.attempts.map(function (a, i) { var st = STX[statusOf(a.status)]; return '<div class="att-row"><span class="att-n ' + st[1] + '">' + (i + 1) + '</span><div><b>' + esc(a.provider) + '</b><small>' + (a.at ? esc(fullDate(toTs(a.at))) : '') + '</small></div><span class="st ' + st[1] + '">' + st[0] + '</span></div>'; }).join('') + '</section>' : '';
  var more = '<section class="card more-a"><h4>More actions</h4>' + (BUYABLE.indexOf(D.type) > -1 ? '<button class="mrow" data-a="again">' + ico('repeat') + '<span>Buy again</span>' + ico('chev') + '</button>' : '') + '<button class="mrow" data-a="help">' + ico('help') + '<span>Report a problem</span>' + ico('chev') + '</button></section>';
  $('rcBody').innerHTML = hero + vault + refund + det + ussd + att + more;
  $('rcFoot').innerHTML = D.status === 'pending' ? '<button class="btn btn-primary" data-a="chk"><span class="spinner"></span><span class="lbl">Check status</span></button>' : '<div class="grid2"><button class="btn btn-ghost" data-a="dl">' + ico('download') + ' Download</button><button class="btn btn-primary" data-a="share">' + ico('share') + ' Share receipt</button></div>';
  rcOpen.body.scrollTop = keep;
  setPoll();
}
function setPoll() {
  if (!rcOpen) return;
  clearInterval(rcOpen.timer); rcOpen.timer = null;
  if (!rcOpen.D || rcOpen.D.status !== 'pending') return;
  var n = 0, id = rcOpen.id;
  rcOpen.timer = setInterval(function () { if (!rcOpen || rcOpen.id !== id) return; if (++n > POLL_MAX) { clearInterval(rcOpen.timer); return; } refreshReceipt(true); }, POLL_MS);
}
function refreshReceipt(quiet) {
  if (!rcOpen) return Promise.resolve();
  var id = rcOpen.id;
  return fetchOne(id).then(function (U) {
    if (!rcOpen || rcOpen.id !== id) return;
    if (U.status === 'pending') { if (!quiet) toast('Still pending', 'Please check again in a few minutes.', 'info'); paintReceipt(U); }
    else announce(U);
  }, function (err) { if (!quiet) toast('Could not check', err.message, 'error'); });
}
function announce(U) {
  var x = byId[U.id]; if (x) { x.status = U.status; if (isNum(U.after)) x.after = U.after; x.hay = x.hay + ' ' + STX[U.status][0].toLowerCase(); }
  rebuild(); saveCache();
  if (U.status === 'success') toast('Transaction completed', U.title, 'success');
  else if (U.status === 'failed') toast('Transaction failed', 'Your money was returned to your wallet.', 'error');
  else if (U.status === 'reversed') toast('Transaction reversed', U.title, 'warn');
  paintReceipt(U); renderSummary(false); renderList();
}
function onReceiptClick(e) {
  var cp = closest(e.target, '[data-cp]'); if (cp) { copy(cp.getAttribute('data-cp'), 'Copied'); return; }
  var b = closest(e.target, '[data-a]'); if (!b || !rcOpen) return;
  var a = b.getAttribute('data-a'), D = rcOpen.D, id = rcOpen.id;
  if (a === 'back') closeReceipt();
  else if (a === 'retry') { closeReceipt(); openReceipt(id); }
  else if (a === 'help') go(REPORT_URL + '?ref=' + encodeURIComponent(D ? D.ref : id));
  else if (!D) return;
  else if (a === 'share') shareReceipt(D);
  else if (a === 'dl') dlSheet('Download receipt', 'Download as:', receiptOpts(D));
  else if (a === 'pdl') dlSheet('Download ' + (D.type === 'electricity' ? 'token' : 'PINs'), 'Download as:', itemsOpts(D));
  else if (a === 'pcopy') copy(vaultItems(D).map(function (i) { return i.k + ': ' + i.v + (i.serial ? ' (Serial ' + i.serial + ')' : ''); }).join('\n'), 'Copied all');
  else if (a === 'again') go(buyAgainUrl(D));
  else if (a === 'chk') { b.disabled = true; b.classList.add('loading'); refreshReceipt(false).then(function () { b.disabled = false; b.classList.remove('loading'); }); }
}

/* ============================================================================
   11. DOWNLOADS (receipt picture, PDF, statement)
============================================================================ */
function csvOf(rows) { return '\uFEFF' + rows.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); if (/^\d{9,}$/.test(v)) v = '\t' + v; return '"' + v.replace(/"/g, '""') + '"'; }).join(','); }).join('\n'); }
function downloadFile(url, name, b64, mime) {
  if (window.AndroidDownload) { window.AndroidDownload.saveFile(b64, name, mime); toast('Saved', 'Look in your Downloads folder.', 'success'); return; }
  var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); document.body.removeChild(a); toast('Downloaded', name, 'success');
}
function saveText(name, text, mime) { var b64 = btoa(unescape(encodeURIComponent(text))); downloadFile('data:' + mime + ';base64,' + b64, name, b64, mime); }
function dlSheet(title, lead, opts) {
  var c = sheet('<h3>' + title + '</h3><p class="lead">' + lead + '</p>' + opts.map(function (o, i) { return '<button type="button" class="dl-o" data-i="' + i + '"><span class="ico ' + o.tint + '">' + ico(o.icon) + '</span><span class="tx-main"><b>' + o.name + '</b><small>' + o.desc + '</small></span>' + ico('chev') + '</button>'; }).join(''));
  c.sh.addEventListener('click', function (e) { var b = closest(e.target, '.dl-o'); if (!b) return; var o = opts[+b.getAttribute('data-i')]; c.close(); o.run(); });
}
function itemsOpts(D) {
  var it = vaultItems(D), n = 'subhub-' + (D.type === 'electricity' ? 'token-' : 'pins-') + D.ref, iso = new Date(D.ts).toISOString();
  return [
    { icon:'sheet', tint:'t-green', name:'CSV', desc:'For Excel or Google Sheets', run:function () { saveText(n + '.csv', csvOf([['Label', 'Value', 'Serial', 'Reference', 'Service', 'Date']].concat(it.map(function (i) { return [i.k, i.v, i.serial || '', D.ref, D.title, iso]; }))), 'text/csv'); } },
    { icon:'code', tint:'t-amber', name:'JSON', desc:'For developers and apps', run:function () { saveText(n + '.json', JSON.stringify({ reference:D.ref, service:D.category, title:D.title, date:iso, items:it.map(function (i) { return { label:i.k, value:i.v, serial:i.serial || '' }; }) }, null, 2), 'application/json'); } },
    { icon:'file', tint:'t-gray', name:'Text (.txt)', desc:'Plain text, opens anywhere', run:function () { saveText(n + '.txt', 'SubHub \u00B7 ' + D.title + '\nReference: ' + D.ref + '\n\n' + it.map(function (i) { return i.k + ': ' + i.v + (i.serial ? ' (Serial ' + i.serial + ')' : ''); }).join('\n') + '\n', 'text/plain'); } }
  ];
}
function receiptOpts(D) {
  var n = 'subhub-receipt-' + D.ref, rows = shareRows(D), iso = new Date(D.ts).toISOString();
  return [
    { icon:'img', tint:'t-blue', name:'Image (PNG)', desc:'Best for sharing on WhatsApp', run:function () { downloadReceipt(D); } },
    { icon:'file', tint:'t-red', name:'PDF', desc:'Good for printing or email', run:function () {
      var hide = showProc('Preparing PDF', 'Please wait...');
      receiptCanvasP(D).then(function (c) { var b = pdfBuild([{ b64:c.toDataURL('image/jpeg', .95).split(',')[1], w:c.width, h:c.height }]); hide(); downloadFile('data:application/pdf;base64,' + b, n + '.pdf', b, 'application/pdf'); }, function () { hide(); toast('Could not create PDF', 'Please try again.', 'error'); });
    } },
    { icon:'sheet', tint:'t-green', name:'CSV', desc:'For Excel or Google Sheets', run:function () { saveText(n + '.csv', csvOf([rows.map(function (r) { return r[0]; }).concat(['Amount', 'Status']), rows.map(function (r) { return r[1]; }).concat([D.amountText, STX[D.status][0]])]), 'text/csv'); } },
    { icon:'code', tint:'t-amber', name:'JSON', desc:'For developers and apps', run:function () { var det = {}; rows.forEach(function (r) { det[r[0]] = r[1]; }); saveText(n + '.json', JSON.stringify({ reference:D.ref, date:iso, service:D.category, amount:D.amount, currency:'NGN', direction:D.credit ? 'credit' : 'debit', status:D.status, details:det }, null, 2), 'application/json'); } },
    { icon:'file', tint:'t-gray', name:'Text (.txt)', desc:'Plain text, opens anywhere', run:function () { saveText(n + '.txt', 'SubHub receipt\n' + D.title + ' \u00B7 ' + D.amountText + ' \u00B7 ' + STX[D.status][0] + '\n\n' + rows.map(function (r) { return r[0] + ': ' + r[1]; }).join('\n') + '\n', 'text/plain'); } }
  ];
}

/* ---- canvas helpers ---- */
var imgMem = {};
function loadImg(url) {
  if (!imgMem[url]) imgMem[url] = new Promise(function (res) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { res(null); }; im.src = url; });
  return imgMem[url];
}
function canvasReady() {
  try { if (document.fonts && document.fonts.load) return Promise.all(['800 28px Sora', '700 15px Sora', '600 15px Sora', '500 12px Sora'].map(function (f) { return document.fonts.load(f); })).then(function () {}, function () {}); } catch (e) {}
  return Promise.resolve();
}
function fnt(w, s) { return w + ' ' + s + 'px ' + SANS; }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function drawContain(g, im, x, y, mw, mh, right) {                 // draws a logo in its own original shape
  if (!im || !im.naturalWidth) return 0;
  var s = Math.min(mw / im.naturalWidth, mh / im.naturalHeight), w = im.naturalWidth * s, h = im.naturalHeight * s;
  g.drawImage(im, right ? x - w : x, y + (mh - h) / 2, w, h); return w;
}
function drawWM(g, x, y, size, right) {                            // SubHub: "Sub" navy black, "Hub" brand blue
  g.font = fnt(800, size); var a = g.measureText('Sub').width, b = g.measureText('Hub').width, sx = right ? x - (a + b) : x;
  g.textAlign = 'left'; g.fillStyle = '#0b1b3a'; g.fillText('Sub', sx, y); g.fillStyle = '#00aaff'; g.fillText('Hub', sx + a, y);
}
function wrap(m, t, w, font) {
  m.font = font; var out = [], cur = '';
  String(t).split(' ').forEach(function (word) {
    var tt = cur ? cur + ' ' + word : word, i, ch;
    if (m.measureText(tt).width <= w) { cur = tt; return; }
    if (cur) { out.push(cur); cur = ''; }
    if (m.measureText(word).width <= w) { cur = word; return; }
    for (i = 0; i < word.length; i++) { ch = word.charAt(i); if (m.measureText(cur + ch).width > w) { out.push(cur); cur = ch; } else cur += ch; }
  });
  if (cur) out.push(cur); return out.length ? out : [''];
}
function fit(g, t, w) { t = String(t); if (g.measureText(t).width <= w) return t; while (t.length > 1 && g.measureText(t + '...').width > w) t = t.slice(0, -1); return t + '...'; }

/* ---- the receipt picture: clean, square-ish, nothing private on it ---- */
function drawTicketCanvas(g, x, y, w, D, it, imgs) {
  var c = ticketColors(D), H = 146;
  g.save(); rr(g, x, y, w, H, 18); g.clip(); g.fillStyle = '#fff'; g.fillRect(x, y, w, H);
  var gr = g.createLinearGradient(x, y, x + w, y + 58); gr.addColorStop(0, c[0]); gr.addColorStop(1, c[1]); g.fillStyle = gr; g.fillRect(x, y, w, 58); g.restore();
  g.strokeStyle = '#dfe9f6'; g.lineWidth = 1.5; rr(g, x, y, w, H, 18); g.stroke();
  g.fillStyle = '#fff'; rr(g, x + 14, y + 9, 40, 40, 12); g.fill();
  drawContain(g, imgs.svc, x + 20, y + 15, 28, 28, false);
  g.textAlign = 'left'; g.fillStyle = c[2]; g.font = fnt(700, 12); g.fillText(fit(g, ticketTitle(D), w - 150), x + 64, y + 26);
  g.font = fnt(800, 20); g.fillText(ticketValue(D) || D.category, x + 64, y + 48);
  g.fillStyle = '#8096b8'; g.font = fnt(800, 11); g.fillText(it.k.toUpperCase(), x + 18, y + 84);
  g.fillStyle = '#0d1a2e'; g.font = '800 22px ' + MONO; g.fillText(fit(g, it.f, w - 36), x + 18, y + 110);
  if (it.serial) { g.fillStyle = '#4d6480'; g.font = fnt(600, 11); g.fillText('Serial: ' + it.serial, x + 18, y + 132); }
  drawWM(g, x + w - 16, y + 133, 14, true);
}
function loadReceiptImgs(D) { return Promise.all([loadImg(LOGO_URL), loadImg(logoUrl(D.brand))]).then(function (a) { return { brand: a[0], svc: a[1] }; }); }
function receiptCanvasP(D) { return canvasReady().then(function () { return loadReceiptImgs(D); }).then(function (imgs) { return receiptCanvas(D, imgs); }); }
function receiptCanvas(D, imgs) {
  var W = 640, P0 = 40, K = 2, rows = shareRows(D), its = vaultItems(D), col = colorOf(D.status), cx = W / 2;
  var m = document.createElement('canvas').getContext('2d');
  var R = rows.map(function (r) { var L = wrap(m, r[1], W - P0 * 2 - 170, fnt(700, 15)); return { l: r[0], L: L, h: Math.max(50, 28 + L.length * 22) }; });
  var rowsH = sum(R, function (r) { return r.h; }), itemsH = its.length ? its.length * 162 + 6 : 0, top = 396;
  var H = top + rowsH + itemsH + 132;
  var c = document.createElement('canvas'); c.width = W * K; c.height = H * K;
  var g = c.getContext('2d'); g.scale(K, K); g.textBaseline = 'alphabetic';
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  /* top bar */
  var bg = g.createLinearGradient(0, 0, W, 0); bg.addColorStop(0, '#00aaff'); bg.addColorStop(1, '#0059b8'); g.fillStyle = bg; g.fillRect(0, 0, W, 8);
  var lw = drawContain(g, imgs.brand, P0, 26, 120, 46, false);
  drawWM(g, P0 + (lw ? lw + 12 : 0), 62, 30, false);
  g.textAlign = 'right'; g.fillStyle = '#8096b8'; g.font = fnt(700, 13); g.fillText('TRANSACTION RECEIPT', W - P0, 56);
  g.strokeStyle = '#e6eef8'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(P0, 96); g.lineTo(W - P0, 96); g.stroke();
  /* status */
  g.fillStyle = col + '22'; g.beginPath(); g.arc(cx, 160, 46, 0, 7); g.fill();
  g.fillStyle = col; g.beginPath(); g.arc(cx, 160, 34, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
  if (D.status === 'success') { g.moveTo(cx - 14, 160); g.lineTo(cx - 4, 170); g.lineTo(cx + 15, 149); }
  else if (D.status === 'pending') { g.moveTo(cx, 146); g.lineTo(cx, 161); g.lineTo(cx + 10, 168); }
  else if (D.status === 'reversed') { g.moveTo(cx + 13, 160); g.lineTo(cx - 13, 160); g.moveTo(cx - 3, 150); g.lineTo(cx - 13, 160); g.lineTo(cx - 3, 170); }
  else { g.moveTo(cx - 12, 148); g.lineTo(cx + 12, 172); g.moveTo(cx + 12, 148); g.lineTo(cx - 12, 172); }
  g.stroke();
  g.textAlign = 'center'; g.fillStyle = '#0d1a2e'; g.font = fnt(800, 46); g.fillText((D.credit ? '+' : '') + D.amountText, cx, 264);
  var lab = STX[D.status][0]; g.font = fnt(800, 14); var pw = g.measureText(lab).width + 38;
  g.fillStyle = col + '22'; rr(g, cx - pw / 2, 282, pw, 32, 16); g.fill(); g.fillStyle = col; g.fillText(lab, cx, 304);
  /* service line: network logo + title */
  g.font = fnt(700, 17); var tt = fit(g, D.title, W - P0 * 2 - 60), tw = g.measureText(tt).width, sw = 0;
  if (imgs.svc) sw = imgs.svc.naturalWidth * Math.min(34 / imgs.svc.naturalHeight, 90 / imgs.svc.naturalWidth) + 10;
  var sx = cx - (sw + tw) / 2; if (sw) drawContain(g, imgs.svc, sx, 330, 90, 34, false);
  g.textAlign = 'left'; g.fillStyle = '#4d6480'; g.fillText(tt, sx + sw, 353);
  /* rows */
  g.strokeStyle = '#d5e3f3'; g.lineWidth = 1.5; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(P0, top - 12); g.lineTo(W - P0, top - 12); g.stroke(); g.setLineDash([]);
  var y = top;
  R.forEach(function (r) {
    g.textAlign = 'left'; g.fillStyle = '#8096b8'; g.font = fnt(600, 15); g.fillText(r.l, P0, y + 30);
    g.textAlign = 'right'; g.fillStyle = '#0d1a2e'; g.font = fnt(700, 15); r.L.forEach(function (ln, i) { g.fillText(ln, W - P0, y + 30 + i * 22); });
    g.strokeStyle = '#e9f0f9'; g.lineWidth = 1; g.beginPath(); g.moveTo(P0, y + r.h); g.lineTo(W - P0, y + r.h); g.stroke(); y += r.h;
  });
  its.forEach(function (it, i) { drawTicketCanvas(g, P0, y + 16 + i * 162, W - P0 * 2, D, it, imgs); });
  /* footer */
  g.textAlign = 'center'; g.fillStyle = '#4d6480'; g.font = fnt(700, 14); g.fillText('Thank you for choosing SubHub', cx, H - 82);
  g.fillStyle = '#8096b8'; g.font = fnt(500, 12); g.fillText('This is a system generated receipt. Keep the reference for any enquiry.', cx, H - 58); g.fillText('Powered by Earncial Global  \u00B7  subhub.com.ng', cx, H - 38);
  g.fillStyle = bg; g.fillRect(0, H - 10, W, 10);
  return c;
}
function downloadReceipt(D) {
  var hide = showProc('Preparing receipt', 'Please wait...');
  receiptCanvasP(D).then(function (c) { var url = c.toDataURL('image/png'); hide(); downloadFile(url, 'subhub-receipt-' + D.ref + '.png', url.split(',')[1], 'image/png'); }, function () { hide(); toast('Could not create receipt', 'Please try again.', 'error'); });
}
function dataUrlToBlob(url) { var p = url.split(','), bin = atob(p[1]), u = new Uint8Array(bin.length), i; for (i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Blob([u], { type: 'image/png' }); }
function shareReceipt(D) {
  var hide = showProc('Preparing receipt', 'Please wait...');
  receiptCanvasP(D).then(function (c) {
    hide();
    var url = c.toDataURL('image/png'), b64 = url.split(',')[1], name = 'subhub-receipt-' + D.ref + '.png';
    if (window.AndroidShare) { window.AndroidShare.shareImage(b64, name); return; }
    try {
      var f = new File([dataUrlToBlob(url)], name, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: 'SubHub receipt' }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    downloadFile(url, name, b64, 'image/png');
  }, function () { hide(); toast('Could not create receipt', 'Please try again.', 'error'); });
}

/* ---- PDF (any number of pages, each page is one picture) ---- */
function b64ToBytes(b64) { var bin = atob(b64), u = new Uint8Array(bin.length), i; for (i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
function pdfBuild(pages) {
  var parts = [], offs = [], len = 0, i, kids = [];
  function addS(s) { var u = new Uint8Array(s.length), k; for (k = 0; k < s.length; k++) u[k] = s.charCodeAt(k) & 255; parts.push(u); len += u.length; }
  function addB(u) { parts.push(u); len += u.length; }
  function obj(n, fn) { offs[n] = len; addS(n + ' 0 obj\n'); fn(); addS('\nendobj\n'); }
  for (i = 0; i < pages.length; i++) kids.push((3 + i * 3) + ' 0 R');
  addS('%PDF-1.4\n');
  obj(1, function () { addS('<< /Type /Catalog /Pages 2 0 R >>'); });
  obj(2, function () { addS('<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + pages.length + ' >>'); });
  pages.forEach(function (p, k) {
    var pw = 595, ph = Math.round(595 * p.h / p.w), jpg = b64ToBytes(p.b64), pg = 3 + k * 3, cs = 'q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im0 Do Q';
    obj(pg, function () { addS('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] /Resources << /XObject << /Im0 ' + (pg + 1) + ' 0 R >> >> /Contents ' + (pg + 2) + ' 0 R >>'); });
    obj(pg + 1, function () { addS('<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n'); addB(jpg); addS('\nendstream'); });
    obj(pg + 2, function () { addS('<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream'); });
  });
  var total = 3 + pages.length * 3, xr = len, x = 'xref\n0 ' + total + '\n0000000000 65535 f \n', n;
  for (n = 1; n < total; n++) x += zp(offs[n], 10) + ' 00000 n \n';
  addS(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xr + '\n%%EOF');
  var out = new Uint8Array(len), p0 = 0; parts.forEach(function (u) { out.set(u, p0); p0 += u.length; });
  var s = '', j; for (j = 0; j < out.length; j += 8192) s += String.fromCharCode.apply(null, Array.prototype.slice.call(out.subarray(j, j + 8192)));
  return btoa(s);
}

/* ============================================================================
   12. STATEMENT (professional PDF, CSV, Excel) of exactly what the filters show
============================================================================ */
function holderName() { var c = readJSON(PROFILE_CACHE_KEY); return c && c.user && c.user.v && c.user.v.fullName ? String(c.user.v.fullName) : ''; }
function stmtTotals(list) {
  var ok = list.filter(function (x) { return x.status === 'success'; });
  return { inn: sum(ok.filter(function (x) { return x.credit; }), function (x) { return x.amount; }), out: sum(ok.filter(function (x) { return !x.credit; }), function (x) { return x.amount; }), count: list.length };
}
function statementSheet() {
  var l = filtered(), t = stmtTotals(l), label = words().length ? 'Search results' : periodLabel();
  var opts = [
    { icon:'file', tint:'t-red', name:'PDF statement', desc: l.length > PDF_MAX ? 'Latest ' + PDF_MAX + ' of ' + l.length + ' transactions' : 'Professional, ready to print or email', run:function () { statementPdf(l, t, label); } },
    { icon:'sheet', tint:'t-green', name:'CSV', desc:'Every transaction, for Excel or Google Sheets', run:function () { statementCsv(l); } },
    { icon:'sheet', tint:'t-blue', name:'Excel (.xls)', desc:'Opens directly in Excel', run:function () { statementXls(l); } }
  ];
  var c = sheet('<h3>Download statement</h3><p class="lead">' + esc(label) + (F.type !== 'all' || activeFilters() ? ' (with your filters)' : '') + '</p>' +
    '<div class="stat3"><div><small>Money in</small><b>' + naira(t.inn, 0) + '</b></div><div><small>Money out</small><b>' + naira(t.out, 0) + '</b></div><div><small>Transactions</small><b>' + t.count + '</b></div></div>' +
    (l.length ? opts.map(function (o, i) { return '<button type="button" class="dl-o" data-i="' + i + '"><span class="ico ' + o.tint + '">' + ico(o.icon) + '</span><span class="tx-main"><b>' + o.name + '</b><small>' + o.desc + '</small></span>' + ico('chev') + '</button>'; }).join('') : '<p class="lead" style="margin-top:12px">There are no transactions to download for this selection.</p>'));
  c.sh.addEventListener('click', function (e) { var b = closest(e.target, '.dl-o'); if (!b) return; var o = opts[+b.getAttribute('data-i')]; c.close(); o.run(); });
}
function stmtRows(l) { return l.map(function (x) { return [new Date(x.ts).toISOString(), x.ref, x.category, x.title, x.sub, x.amount.toFixed(2), x.credit ? 'Credit' : 'Debit', STX[x.status][0], x.after == null ? '' : x.after.toFixed(2)]; }); }
function statementCsv(l) { saveText('subhub-statement.csv', csvOf([['Date', 'Reference', 'Service', 'Description', 'Details', 'Amount (NGN)', 'Direction', 'Status', 'Balance after (NGN)']].concat(stmtRows(l))), 'text/csv'); }
function statementXls(l) {
  var head = ['Date', 'Reference', 'Service', 'Description', 'Details', 'Amount (NGN)', 'Direction', 'Status', 'Balance after (NGN)'];
  var html = '<html><meta charset="utf-8"><table border="1"><tr>' + head.map(function (h) { return '<th style="background:#0b1b3a;color:#fff">' + h + '</th>'; }).join('') + '</tr>' +
    stmtRows(l).map(function (r) { return '<tr>' + r.map(function (v, i) { return '<td' + (i === 1 || i === 4 ? ' style="mso-number-format:\'\\@\'"' : '') + '>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></html>';
  saveText('subhub-statement.xls', html, 'application/vnd.ms-excel');
}

/* A4 page at 794 x 1123, drawn at 1.5x. Page 1 has the header block, the others a slim header. */
var SW = 794, SH = 1123, SK = 1.5, SROW = 40, SPAD = 32;
function statementPlan(list) {
  var rows = list.slice(0, PDF_MAX), first = Math.floor((SH - 336 - 70) / SROW), rest = Math.floor((SH - 112 - 70) / SROW), plan = [rows.slice(0, first)], i = first;
  while (i < rows.length) { plan.push(rows.slice(i, i + rest)); i += rest; }
  return plan;
}
function drawStatementPage(rows, idx, total, meta, logo) {
  var c = document.createElement('canvas'); c.width = SW * SK; c.height = SH * SK;
  var g = c.getContext('2d'); g.scale(SK, SK); g.textBaseline = 'alphabetic';
  g.fillStyle = '#fff'; g.fillRect(0, 0, SW, SH);
  var bg = g.createLinearGradient(0, 0, SW, 0); bg.addColorStop(0, '#00aaff'); bg.addColorStop(1, '#0059b8'); g.fillStyle = bg; g.fillRect(0, 0, SW, 8);
  var lw = drawContain(g, logo, SPAD, 24, 90, 38, false); drawWM(g, SPAD + (lw ? lw + 10 : 0), 54, 26, false);
  g.textAlign = 'right'; g.fillStyle = '#0b1b3a'; g.font = fnt(800, 18); g.fillText('Account Statement', SW - SPAD, 44);
  g.fillStyle = '#8096b8'; g.font = fnt(600, 11); g.fillText('Generated ' + fullDate(Date.now()), SW - SPAD, 62);
  var y = 92;
  if (idx === 0) {
    g.fillStyle = '#f4f9ff'; rr(g, SPAD, y, SW - SPAD * 2, 84, 14); g.fill();
    g.textAlign = 'left';
    var info = [['ACCOUNT HOLDER', meta.name || '-'], ['PERIOD', meta.label], ['TRANSACTIONS', String(meta.t.count)]];
    info.forEach(function (p, i) { var x = SPAD + 18 + i * 236; g.fillStyle = '#8096b8'; g.font = fnt(800, 10); g.fillText(p[0], x, y + 28); g.fillStyle = '#0d1a2e'; g.font = fnt(700, 13); g.fillText(fit(g, p[1], 210), x, y + 52); });
    y += 100;
    var cards = [['Money in', naira(meta.t.inn), '#00c07a'], ['Money out', naira(meta.t.out), '#0b1b3a'], ['Net', naira(meta.t.inn - meta.t.out), '#00aaff']], cw = (SW - SPAD * 2 - 24) / 3;
    cards.forEach(function (p, i) {
      var x = SPAD + i * (cw + 12); g.fillStyle = '#fff'; rr(g, x, y, cw, 70, 14); g.fill(); g.strokeStyle = '#dfe9f6'; g.lineWidth = 1.5; rr(g, x, y, cw, 70, 14); g.stroke();
      g.fillStyle = p[2]; g.fillRect(x + 14, y + 16, 22, 4); g.textAlign = 'left'; g.fillStyle = '#8096b8'; g.font = fnt(700, 11); g.fillText(p[0], x + 14, y + 38); g.fillStyle = '#0d1a2e'; g.font = fnt(800, 17); g.fillText(fit(g, p[1], cw - 28), x + 14, y + 59);
    });
    y += 90;
  } else y = 90;
  /* table head */
  var cols = [{ x: SPAD, w: 100, t: 'Date' }, { x: SPAD + 100, w: 196, t: 'Description' }, { x: SPAD + 296, w: 128, t: 'Reference' }, { x: SPAD + 424, w: 92, t: 'Money out', r: 1 }, { x: SPAD + 516, w: 92, t: 'Money in', r: 1 }, { x: SPAD + 608, w: 122, t: 'Balance', r: 1 }];
  g.fillStyle = '#0b1b3a'; rr(g, SPAD, y, SW - SPAD * 2, 30, 8); g.fill();
  g.fillStyle = '#fff'; g.font = fnt(800, 10.5);
  cols.forEach(function (cl) { g.textAlign = cl.r ? 'right' : 'left'; g.fillText(cl.t.toUpperCase(), cl.r ? cl.x + cl.w - 10 : cl.x + 10, y + 19); });
  y += 34;
  rows.forEach(function (x, i) {
    if (i % 2 === 0) { g.fillStyle = '#f7faff'; g.fillRect(SPAD, y, SW - SPAD * 2, SROW); }
    var ok = x.status === 'success', dim = ok ? '#0d1a2e' : '#8096b8';
    g.textAlign = 'left'; g.fillStyle = dim; g.font = fnt(700, 11.5); g.fillText(dmy(x.ts), cols[0].x + 10, y + 17);
    g.fillStyle = '#8096b8'; g.font = fnt(500, 10.5); g.fillText(timeOf(x.ts), cols[0].x + 10, y + 31);
    g.fillStyle = dim; g.font = fnt(700, 11.5); g.fillText(fit(g, x.title, cols[1].w - 14), cols[1].x + 10, y + 17);
    g.font = fnt(500, 10.5); g.fillStyle = ok ? '#8096b8' : colorOf(x.status); g.fillText(fit(g, ok ? (x.sub || x.category) : STX[x.status][0], cols[1].w - 14), cols[1].x + 10, y + 31);
    g.fillStyle = '#4d6480'; g.font = '600 10px ' + MONO; g.fillText(fit(g, x.ref, cols[2].w - 12), cols[2].x + 10, y + 24);
    g.textAlign = 'right'; g.font = fnt(700, 11.5);
    if (!x.credit) { g.fillStyle = ok ? '#0d1a2e' : '#8096b8'; g.fillText(naira(x.amount), cols[3].x + cols[3].w - 10, y + 24); }
    else { g.fillStyle = ok ? '#00a067' : '#8096b8'; g.fillText(naira(x.amount), cols[4].x + cols[4].w - 10, y + 24); }
    g.fillStyle = '#4d6480'; g.font = fnt(600, 11); g.fillText(ok && isNum(x.after) ? naira(x.after) : '-', cols[5].x + cols[5].w - 10, y + 24);
    y += SROW;
  });
  /* footer */
  g.strokeStyle = '#e6eef8'; g.lineWidth = 1; g.beginPath(); g.moveTo(SPAD, SH - 56); g.lineTo(SW - SPAD, SH - 56); g.stroke();
  g.textAlign = 'left'; g.fillStyle = '#8096b8'; g.font = fnt(500, 10); g.fillText('System generated statement \u00B7 Powered by Earncial Global \u00B7 subhub.com.ng', SPAD, SH - 34);
  g.textAlign = 'right'; g.fillStyle = '#4d6480'; g.font = fnt(700, 10.5); g.fillText('Page ' + (idx + 1) + ' of ' + total, SW - SPAD, SH - 34);
  g.fillStyle = bg; g.fillRect(0, SH - 8, SW, 8);
  return c;
}
function statementPdf(list, t, label) {
  var hide = showProc('Preparing statement', 'Building your PDF...'), plan = statementPlan(list), out = [], meta = { name: holderName(), label: label, t: t };
  function next(i, logo) {
    if (i >= plan.length) return Promise.resolve();
    return new Promise(function (res) {
      setTimeout(function () { var c = drawStatementPage(plan[i], i, plan.length, meta, logo); out.push({ b64: c.toDataURL('image/jpeg', .85).split(',')[1], w: c.width, h: c.height }); res(); }, 20);
    }).then(function () { return next(i + 1, logo); });
  }
  canvasReady().then(function () { return loadImg(LOGO_URL); }).then(function (logo) { return next(0, logo); }).then(function () {
    var b = pdfBuild(out); hide();
    downloadFile('data:application/pdf;base64,' + b, 'subhub-statement.pdf', b, 'application/pdf');
    if (list.length > PDF_MAX) toast('PDF holds the latest ' + PDF_MAX, 'Use CSV to get every transaction.', 'info', 4500);
  }, function () { hide(); toast('Could not create statement', 'Please try again.', 'error'); });
}

/* ============================================================================
   13. FILTER SHEET + EVENTS
============================================================================ */
function filterSheet() {
  var draft = { status: F.status, dir: F.dir }, today = ymd(new Date());
  function grp(k, label, list) { return '<div class="lbl-s">' + label + '</div><div class="opts" data-k="' + k + '">' + list.map(function (i) { return '<button type="button" class="opt ' + (draft[k] === i[0] ? 'on' : '') + '" data-v="' + i[0] + '">' + i[1] + '</button>'; }).join('') + '</div>'; }
  var c = sheet('<h3>Filters</h3>' + grp('status', 'Status', [['all', 'All'], ['success', 'Successful'], ['pending', 'Pending'], ['failed', 'Failed'], ['reversed', 'Reversed']]) + grp('dir', 'Money', [['all', 'All'], ['out', 'Money out'], ['in', 'Money in']]) +
    '<div class="lbl-s">Date range</div><div class="dates"><label><small>From</small><input type="date" id="dFrom" max="' + today + '" value="' + esc(F.from) + '"></label><label><small>To</small><input type="date" id="dTo" max="' + today + '" value="' + esc(F.to) + '"></label></div>' +
    '<div class="grid2" style="margin-top:22px"><button class="btn btn-ghost" id="fReset">Reset</button><button class="btn btn-primary" id="fApply">Show results</button></div>');
  c.sh.addEventListener('click', function (e) { var b = closest(e.target, '.opt'); if (!b) return; var k = b.parentNode.getAttribute('data-k'); draft[k] = b.getAttribute('data-v'); each(b.parentNode.querySelectorAll('.opt'), function (o) { o.classList.toggle('on', o === b); }); });
  c.sh.querySelector('#fReset').addEventListener('click', function () { F.status = 'all'; F.dir = 'all'; F.from = ''; F.to = ''; if (F.period === 'custom') F.period = 'month'; c.close(); renderPeriod(); renderSummary(true); refilter(); });
  c.sh.querySelector('#fApply').addEventListener('click', function () {
    var from = c.sh.querySelector('#dFrom').value, to = c.sh.querySelector('#dTo').value;
    if (from && to && from > to) { var t = from; from = to; to = t; }
    F.status = draft.status; F.dir = draft.dir;
    if (from || to) { F.period = 'custom'; F.from = from; F.to = to; } else if (F.period === 'custom') { F.period = 'month'; F.from = ''; F.to = ''; }
    c.close(); renderPeriod(); renderSummary(true); refilter();
  });
}
$('period').addEventListener('click', function (e) {
  var b = closest(e.target, '[data-p]'); if (!b || F.period === b.getAttribute('data-p') || b.getAttribute('data-p') === 'custom') return;
  F.period = b.getAttribute('data-p'); F.from = ''; F.to = ''; renderPeriod(); renderSummary(true); refilter(); window.scrollTo(0, 0);
});
$('chips').addEventListener('click', function (e) { var b = closest(e.target, '[data-t]'); if (!b || F.type === b.getAttribute('data-t')) return; F.type = b.getAttribute('data-t'); renderChips(); refilter(); });
var qRaf = 0;
function applyQ() { qRaf = 0; if (F.q === $('q').value) return; F.q = $('q').value; refilter(); }
$('q').addEventListener('input', function () { renderTools(); if (!qRaf) qRaf = requestAnimationFrame(applyQ); });       // real time: runs on every key
$('q').addEventListener('keydown', function (e) { if (e.key === 'Enter') { applyQ(); $('q').blur(); } });
$('qClear').addEventListener('click', function () { $('q').value = ''; applyQ(); renderTools(); $('q').focus(); });
$('fBtn').addEventListener('click', filterSheet);
$('exportBtn').addEventListener('click', statementSheet);
$('backBtn').addEventListener('click', function () { if (rcOpen) { closeReceipt(); return; } if (history.length > 1) history.back(); else go(DASH_URL); });
$('list').addEventListener('click', function (e) {
  var t = closest(e.target, '.tx'); if (t) { openReceipt(t.getAttribute('data-id')); return; }
  if (closest(e.target, '#retry')) { state = 'idle'; loadAll(); }
  if (closest(e.target, '#clearF')) { F.type = 'all'; F.status = 'all'; F.dir = 'all'; F.q = ''; F.from = ''; F.to = ''; if (F.period === 'custom') F.period = 'month'; $('q').value = ''; renderPeriod(); renderChips(); renderSummary(true); refilter(); }
});
function applyTheme(d) { document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light'); lsSet('sh_dark', d ? '1' : '0'); $('themeBtn').innerHTML = ico(d ? 'sun' : 'moon'); }
$('themeBtn').addEventListener('click', function () { applyTheme(document.documentElement.getAttribute('data-theme') !== 'dark'); });
document.addEventListener('click', function (e) { if (closest(e.target, 'button,.tx,.opt,.dl-o,.cp')) feedback('tap'); }, true);

/* ============================================================================
   14. ANDROID APP HOOKS (same names as the dashboard and profile pages)
============================================================================ */
window.__subhubHandleBack = function () {
  if (procN) return true;                                          // something is being prepared: ignore Back
  if (openCtl) { if (!openCtl.locked) openCtl.close(); return true; }
  if (rcOpen) { closeReceipt(); return true; }
  return false;                                                    // nothing to close: the app goes back as usual
};
window.SubHubBack = window.__subhubHandleBack;
window.__subhubRefresh = function () {
  var done = function () { try { if (window.AndroidApp && window.AndroidApp.refreshDone) window.AndroidApp.refreshDone(); } catch (e) {} };
  (state === 'loading' ? Promise.resolve() : (state = 'idle', loadAll())).then(done, done);
  return true;
};
window.__subhubAppResumed = function () {
  if (!ready) return;
  syncLatest();
  if (rcOpen && rcOpen.D && rcOpen.D.status === 'pending') refreshReceipt(true);
};

/* ============================================================================
   15. START
============================================================================ */
if (!lsGet(TOKEN_KEY)) { goLogin(); return; }
fillIcons();
$('themeBtn').innerHTML = ico(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon');
renderPeriod(); renderChips(); renderTools();
if (loadCache()) state = 'done';                                   // saved copy: show it at once, refresh in the background
renderSummary(true); renderList();
ready = true;
loadAll();
setTimeout(preloadLogos, 400);
/* deep link: transactions.html?ref=<reference> opens that receipt (push notifications can use it) */
var deepRef = (/[?&]ref=([^&]+)/.exec(location.search) || [])[1];
if (deepRef) openReceipt(decodeURIComponent(deepRef));
})();
