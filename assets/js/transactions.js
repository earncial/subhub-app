/* ============================================================================
   SubHub  |  transactions.js   (real API, paginated backend)

   Runs inside the SubHub Android WebView and in a normal browser.
   Native bridges are feature detected: AndroidShare, AndroidDownload,
   AndroidClipboard, AndroidFeedback.

   BACKEND CONTRACT:
     GET /transactions?page&limit&type&status&from&to   (paginated list)
     GET /transactions/:requestId                       (full receipt detail)
   Type, status and date filters are sent to the server. Search and the
   money in/out filter run in the page over the loaded transactions, and the
   page keeps loading more pages while a search or money filter is active.
   The summary card loads the successful transactions of the chosen period.
============================================================================ */
(function () {
'use strict';

/* ============================================================================
   1. CONFIG
============================================================================ */
const API_BASE = 'https://api.subhub.ng/api';
const TOKEN_KEY = 'sh_access_token';
const REFRESH_KEY = 'sh_refresh_token';
const LOGIN_URL = '/';
const DASH_URL = '/app/index.html';
const REPORT_URL = '/app/report.html';                    // opened with ?ref=<reference>
const LOGO_URL = '/logo.png';                             // if it cannot load, the vector S is used
const EP = {
  refresh: '/auth/refresh-token',
  list: '/transactions',
  one: ref => '/transactions/' + encodeURIComponent(ref)
};
const PAGE = 20;                                          // list page size (backend max is 50)
const SUM_LIMIT = 50, SUM_MAX_PAGES = 20;                 // summary reads up to 1000 successful transactions
const POLL_MS = 15000, POLL_MAX = 24;                     // auto refresh of a pending receipt
const BUYABLE = ['data', 'airtime', 'cable', 'electricity', 'exam', 'epin', 'sms'];

/* where "Buy again" sends the user. The dashboard can read these query values. */
const buyAgainUrl = D => DASH_URL + '?buy=' + encodeURIComponent(D.type) +
  (D.product.network ? '&network=' + encodeURIComponent(D.product.network) : '') +
  (D.benef && D.benef.value ? '&to=' + encodeURIComponent(D.benef.value) : '') +
  (D.product.name ? '&plan=' + encodeURIComponent(D.product.name) : '');

/* ============================================================================
   2. HELPERS + OFFLINE ICONS
============================================================================ */
const $ = id => document.getElementById(id);
const el = (t, c) => { const e = document.createElement(t); if (c) e.className = c; return e; };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
const isNum = v => typeof v === 'number' && isFinite(v);
const cap = s => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const p2 = n => String(n).padStart(2, '0');
const naira = (n, d) => '\u20A6' + num(n).toLocaleString('en-NG', { minimumFractionDigits: d === 0 ? 0 : 2, maximumFractionDigits: d === 0 ? 0 : 2 });
const DAY = 86400000;
const store = { raw(k){ try { return localStorage.getItem(k); } catch(e){ return null; } }, setRaw(k,v){ try { localStorage.setItem(k,v); } catch(e){} } };
const goLogin = () => { window.location.replace(LOGIN_URL); };
const go = url => { window.location.href = url; };

const P = {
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
const ico = n => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>';
const fillIcons = r => (r || document).querySelectorAll('[data-ico]').forEach(e => { e.innerHTML = ico(e.dataset.ico); });

/* ============================================================================
   3. NATIVE FEEDBACK, TOAST, SHEET, COPY
============================================================================ */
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
function toast(title, msg, type, ms) {
  type = type || 'info'; ms = ms || 3500;
  if (type === 'success') feedback('success'); else if (type === 'error' || type === 'warn') feedback('error');
  const ic = { success:'check', error:'x', info:'info', warn:'warn' };
  const t = el('div', 'toast ' + type);
  t.innerHTML = '<span class="t-i">' + ico(ic[type] || 'info') + '</span><div style="flex:1;min-width:0"><b>' + esc(title) + '</b>' + (msg ? '<span class="m">' + esc(msg) + '</span>' : '') + '</div><i class="bar2" style="animation-duration:' + ms + 'ms"></i>';
  const out = () => { if (t.classList.contains('out')) return; t.classList.add('out'); setTimeout(() => t.remove(), 260); };
  t.addEventListener('click', out); $('toasts').appendChild(t); setTimeout(out, ms);
}
let openCtl = null, rcOpen = null, rcPushed = false;
function sheet(html, onClose) {
  if (openCtl) openCtl.close();
  const ov = el('div', 'ov'), sh = el('div', 'sheet');
  sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  sh.innerHTML = '<span class="grab"></span><button class="sheet-x" type="button" aria-label="Close">' + ico('x') + '</button>' + html;
  ov.appendChild(sh); document.body.appendChild(ov); document.body.classList.add('lock'); fillIcons(sh);
  const ctl = { ov, sh, close() { ov.remove(); if (!rcOpen) document.body.classList.remove('lock'); if (openCtl === ctl) openCtl = null; if (onClose) onClose(); } };
  sh.querySelector('.sheet-x').addEventListener('click', ctl.close);
  ov.addEventListener('click', e => { if (e.target === ov) ctl.close(); });
  openCtl = ctl; return ctl;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (openCtl) openCtl.close(); else if (rcOpen) closeReceipt(); } });

function copy(text, msg) {
  text = String(text == null ? '' : text);
  let ok = false;
  try { if (window.AndroidClipboard && window.AndroidClipboard.setText) { window.AndroidClipboard.setText(text); ok = true; } } catch (e) {}
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px';
      document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
      ok = document.execCommand('copy'); document.body.removeChild(ta);
    } catch (e) { ok = false; }
  }
  if (!ok && navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(() => toast(msg || 'Copied', '', 'success', 2000), () => toast('Copy it by hand', text, 'info', 4500)); return; }
  if (ok) toast(msg || 'Copied', '', 'success', 2000); else toast('Copy it by hand', text, 'info', 4500);
}

/* ============================================================================
   4. API  (tokens, refresh, session expiry). Same behaviour as app.js
============================================================================ */
function timedFetch(url, init, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  return fetch(url, Object.assign({}, init, { signal: ctl.signal })).finally(() => clearTimeout(t));
}
let sessionEnded = false;
function endSession(title, message) {
  if (sessionEnded) return;
  sessionEnded = true;
  try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(REFRESH_KEY); } catch (e) {}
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

/* ============================================================================
   5. TRANSACTION MODEL  (backend fields in, page fields out)
============================================================================ */
const TYPES = {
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
const OTHER = { icon:'file', tint:'t-gray', c:'#8096b8', label:'Other' };
const typeMeta = t => TYPES[t] || OTHER;
const CHIPS = [['all', 'All', 'all'], ['data', 'Data', 'wifi'], ['airtime', 'Airtime', 'call'], ['cable', 'Cable', 'tv'], ['electricity', 'Electricity', 'bulb'], ['exam', 'Exam', 'cap'], ['epin', 'Recharge cards', 'ticket'], ['sms', 'SMS', 'message'], ['wallet_fund', 'Funding', 'wallet'], ['wallet_transfer', 'Transfers', 'swap'], ['earncial_transfer', 'Earncial', 'swap'], ['cashback', 'Cashback', 'gift'], ['refund', 'Refunds', 'undo'], ['referral_bonus', 'Referrals', 'users']];
const NETKEY = { mtn:'mtn', airtel:'airtel', glo:'glo', '9mobile':'9mobile', etisalat:'9mobile' };
const STX = { success:['Successful', 'st-ok'], pending:['Pending', 'st-pending'], failed:['Failed', 'st-failed'], reversed:['Reversed', 'st-reversed'] };
const statusOf = s => STX[s] ? s : 'pending';
const colorOf = s => ({ success:'#00c07a', pending:'#f59e0b', failed:'#e8334a', reversed:'#8b5cf6' })[s] || '#8096b8';
const toTs = v => { const t = typeof v === 'number' ? v : Date.parse(v); return isNaN(t) ? 0 : t; };

/* list row */
function item(r) {
  const st = statusOf(r.status), first = String(r.title || '').trim().split(/\s+/)[0].toLowerCase();
  const phone = String(r.subtitle || ''), intl = /^0\d{10}$/.test(phone) ? ' 234' + phone.slice(1) : '';
  const x = {
    id: r.id || r.reference, ref: r.reference || r.id, type: r.type, category: r.category || typeMeta(r.type).label,
    title: r.title || 'Transaction', sub: r.subtitle || '', credit: r.direction === 'credit', amount: num(r.amount),
    amountText: r.amountFormatted || naira(r.amount), status: st, after: r.balanceAfter, hasDelivery: !!r.hasDelivery,
    ts: toTs(r.createdAt), net: NETKEY[first] || ''
  };
  x.hay = [x.title, x.sub + intl, x.ref, x.category, STX[st][0], x.amount, x.amountText, r.dateFormatted].join(' ').toLowerCase();
  return x;
}

/* full receipt */
function detailOf(d) {
  const st = statusOf(d.status), dt = d.dates || {}, bal = d.balance || {};
  return {
    id: d.id || d.reference, ref: d.reference || d.id, type: d.type, category: d.category || typeMeta(d.type).label,
    title: d.title || 'Transaction', desc: d.description || d.title || 'Transaction', message: d.message || '',
    status: st, credit: d.direction === 'credit', amount: num(d.amount), amountText: d.amountFormatted || naira(d.amount),
    discount: num(d.discount), cashback: num(d.cashback),
    before: bal.before == null ? null : num(bal.before), after: bal.after == null ? null : num(bal.after),
    benef: d.beneficiary || null, product: d.product || {}, channel: d.channel || '',
    ts: toTs(dt.createdAt), createdText: dt.createdAtFormatted || '', doneTs: toTs(dt.completedAt), doneText: dt.completedAtFormatted || '',
    refund: d.refund || null, delivery: d.delivery || null,
    ussd: Array.isArray(d.ussd) ? d.ussd : [], attempts: Array.isArray(d.attempts) ? d.attempts : []
  };
}

/* ============================================================================
   6. STATE, FILTERS, LOADING
============================================================================ */
const F = { period:'month', type:'all', status:'all', dir:'all', q:'', from:'', to:'' };
let items = [], page = 0, pages = 1, total = 0, loading = false, failed = null, moreFailed = false, reqId = 0, drawn = 0;
let sum = null, sumReq = 0;
const details = new Map();

const ymd = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const parseLocal = (s, end) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return null; return end ? new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0) : new Date(+m[1], +m[2] - 1, +m[3]); };
function bounds() {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth();
  if (F.period === 'month') return [new Date(y, m, 1), null];
  if (F.period === 'last') return [new Date(y, m - 1, 1), new Date(y, m, 0, 12, 0, 0)];
  if (F.period === 'd90') return [new Date(Date.now() - 90 * DAY), null];
  if (F.period === 'custom') return [parseLocal(F.from, false), parseLocal(F.to, true)];
  return [null, null];
}
const periodLabel = () => ({ month:'this month', last:'last month', d90:'the last 90 days', all:'all time', custom:'the selected dates' })[F.period];
const serverKey = () => [F.type, F.status, F.period, F.from, F.to].join('|');
const periodKey = () => [F.period, F.from, F.to].join('|');
const activeFilters = () => (F.status !== 'all') + (F.dir !== 'all') + (F.period === 'custom');

function query(p, limit, o) {
  o = o || {};
  const b = bounds(), q = new URLSearchParams({ page:p, limit:limit });
  const type = o.type || F.type, status = o.status || F.status;
  if (type !== 'all') q.set('type', type);
  if (status !== 'all') q.set('status', status);
  if (b[0]) q.set('from', b[0].toISOString());
  if (b[1]) q.set('to', b[1].toISOString());
  return q.toString();
}
async function fetchPages(qs, maxPages) {
  let p = 1, pg = 1, out = [], capped = false;
  while (p <= pg) {
    if (p > maxPages) { capped = true; break; }
    const r = await api(EP.list + '?' + qs(p));
    if (!r.ok || !r.data.success) throw new Error(failMsg(r, 'Could not load your transactions.'));
    pg = num(r.data.pages); out = out.concat((r.data.transactions || []).map(item)); p++;
  }
  return { list: out, capped };
}
async function fetchOne(ref) {
  const r = await api(EP.one(ref));
  if (!r.ok || !r.data.success || !r.data.transaction) throw new Error(failMsg(r, 'Could not load this transaction.'));
  const D = detailOf(r.data.transaction); details.set(D.id, D); return D;
}

function resetList() {
  reqId++; loading = false; items = []; page = 0; pages = 1; total = 0; failed = null; moreFailed = false; drawn = 0;
  loadPage();
}
async function loadPage() {
  if (loading || failed || moreFailed || page >= pages) return;
  loading = true; const my = ++reqId;
  if (!items.length) renderList();
  const r = await api(EP.list + '?' + query(page + 1, PAGE));
  if (my !== reqId) return;
  loading = false;
  if (!r.ok || !r.data.success) {
    const m = failMsg(r, 'Could not load your transactions.');
    if (!items.length) failed = m; else { moreFailed = true; toast('Could not load more', m, 'error'); }
    renderList(); return;
  }
  const seen = new Set(items.map(x => x.id));
  (r.data.transactions || []).map(item).forEach(x => { if (!seen.has(x.id)) items.push(x); });
  page = num(r.data.page) || page + 1; pages = num(r.data.pages); total = num(r.data.total);
  renderList(); renderTools(); checkMore();
}
function checkMore() { if (!rcOpen && $('sentinel').getBoundingClientRect().top < window.innerHeight + 400) loadPage(); }
new IntersectionObserver(es => { if (es[0].isIntersecting && !rcOpen) loadPage(); }, { rootMargin: '400px' }).observe($('sentinel'));

async function loadSummary() {
  const my = ++sumReq; sum = null; renderSummary();
  try {
    const r = await fetchPages(p => query(p, SUM_LIMIT, { type:'all', status:'success' }), SUM_MAX_PAGES);
    if (my !== sumReq) return; sum = r;
  } catch (e) { if (my !== sumReq) return; sum = { error:true }; }
  renderSummary();
}

function view() {
  const words = F.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(x => (F.dir === 'all' || (F.dir === 'in') === x.credit) && words.every(w => x.hay.indexOf(w) > -1));
}
function afterChange(sk, pk) {
  renderPeriod(); renderChips(); renderTools();
  if (periodKey() !== pk) loadSummary();
  if (serverKey() !== sk) resetList(); else { drawn = 0; renderList(); checkMore(); }
}

/* ============================================================================
   7. RENDER: PERIOD, CHIPS, SUMMARY, LIST
============================================================================ */
function dayLabel(ts) {
  const d = new Date(ts), t = new Date(), y = new Date(Date.now() - DAY);
  const same = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (same(d, t)) return 'Today'; if (same(d, y)) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday:'short', day:'numeric', month:'short', year:'numeric' });
}
const timeOf = ts => new Date(ts).toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' });
const fullDate = ts => new Date(ts).toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' }) + ', ' + timeOf(ts);
const stamp = ts => { if (!ts) return ''; const d = new Date(ts); return p2(d.getDate()) + '-' + p2(d.getMonth() + 1) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const spaced = v => /^\d+$/.test(v) ? v.replace(/(\d{4})(?=\d)/g, '$1 ') : v;

function renderPeriod() {
  const P2 = [['month', 'This month'], ['last', 'Last month'], ['d90', '90 days'], ['all', 'All time']];
  if (F.period === 'custom') P2.push(['custom', 'Custom']);
  $('period').innerHTML = P2.map(p => '<button role="tab" data-p="' + p[0] + '" class="' + (F.period === p[0] ? 'on' : '') + '" aria-selected="' + (F.period === p[0]) + '">' + p[1] + '</button>').join('');
}
function renderChips() {
  $('chips').innerHTML = CHIPS.map(c => '<button class="ch ' + (F.type === c[0] ? 'on' : '') + '" data-t="' + c[0] + '">' + ico(c[2]) + c[1] + '</button>').join('');
}
function renderTools() {
  const n = activeFilters(); $('fCount').hidden = !n; $('fCount').textContent = n;
  $('qClear').hidden = !$('q').value;
}
function countUp(node, to, fmt) { const t0 = performance.now(); (function step(t) { const p = Math.min(1, (t - t0) / 800), e = 1 - Math.pow(1 - p, 3); node.textContent = fmt(to * e); if (p < 1) requestAnimationFrame(step); })(t0); }

function renderSummary() {
  const box = $('sum');
  if (!sum) {
    box.innerHTML = '<div class="sk" style="height:16px;width:90px"></div><div class="sk" style="height:38px;width:190px;margin-top:12px"></div><div class="sk" style="height:56px;margin-top:14px"></div><div class="sk" style="height:64px;margin-top:16px"></div>';
    return;
  }
  if (sum.error) {
    box.innerHTML = '<small>Summary unavailable</small><div class="chart-tip" style="margin-top:8px">We could not load your summary.</div><button class="btn btn-ghost sm" id="sumRetry" style="margin-top:12px">Try again</button>';
    return;
  }
  const l = sum.list, out = l.filter(x => !x.credit), inn = l.filter(x => x.credit), add = a => a.reduce((s, x) => s + x.amount, 0);
  const spent = add(out), funded = add(inn);
  /* money out bars */
  const b0 = bounds(), end = b0[1] ? new Date(b0[1].getFullYear(), b0[1].getMonth(), b0[1].getDate() + 1).getTime() - 1 : Date.now() + 1;
  const start = b0[0] ? b0[0].getTime() : (l.length ? Math.min.apply(null, l.map(x => x.ts)) : end - DAY);
  const span = Math.max(1, Math.round((end - start) / DAY));
  const n = F.period === 'd90' ? 13 : F.period === 'all' ? Math.max(3, Math.min(24, Math.ceil(span / 30))) : span <= 31 ? span : Math.min(26, Math.ceil(span / 7));
  const step = (end - start) / n, b = new Array(n).fill(0);
  out.forEach(x => { b[Math.min(n - 1, Math.max(0, Math.floor((x.ts - start) / step)))] += x.amount; });
  const mx = Math.max.apply(null, b.concat([1]));
  /* money out by service */
  const by = {}; out.forEach(x => { by[x.type] = (by[x.type] || 0) + x.amount; });
  const cats = Object.keys(by).sort((a, c) => by[c] - by[a]);
  box.innerHTML = '<small>Money out</small><div class="big" id="sSpent">' + naira(0) + '</div>' +
    '<div class="two"><div class="pill2"><small>Money in</small><b id="sFund">' + naira(0) + '</b></div><div class="pill2"><small>Successful transactions</small><b id="sCnt">0</b></div></div>' +
    '<div class="chart" id="chart">' + b.map((v, i) => '<i class="bar" data-i="' + i + '" data-v="' + v + '" style="height:3px"></i>').join('') + '</div><div class="chart-tip" id="tip">Tap a bar to see that period</div>' +
    '<div class="cat">' + cats.map(k => '<i style="background:' + typeMeta(k).c + ';width:0" data-w="' + (by[k] / (spent || 1) * 100).toFixed(1) + '"></i>').join('') + '</div>' +
    '<div class="legend">' + cats.slice(0, 4).map(k => '<span style="--c:' + typeMeta(k).c + '">' + esc(typeMeta(k).label) + ' ' + Math.round(by[k] / (spent || 1) * 100) + '%</span>').join('') + '</div>' +
    (sum.capped ? '<div class="sumnote">Based on your latest ' + l.length.toLocaleString('en-US') + ' successful transactions.</div>' : '');
  countUp($('sSpent'), spent, v => naira(v)); countUp($('sFund'), funded, v => naira(v)); countUp($('sCnt'), l.length, v => String(Math.round(v)));
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const ch = $('chart'); if (!ch) return;
    ch.querySelectorAll('.bar').forEach(e => { e.style.height = Math.max(3, (+e.dataset.v / mx) * 64) + 'px'; });
    box.querySelectorAll('.cat i').forEach(e => { e.style.width = e.dataset.w + '%'; });
  }));
  $('chart').addEventListener('click', ev => {
    const bar = ev.target.closest('.bar'); if (!bar) return;
    $('chart').querySelectorAll('.bar').forEach(x => x.classList.remove('on')); bar.classList.add('on');
    const i = +bar.dataset.i, a = new Date(start + i * step), c2 = new Date(start + (i + 1) * step - 1), fd = d => d.toLocaleDateString('en-GB', { day:'numeric', month:'short' });
    $('tip').textContent = (span <= 31 && F.period !== 'd90' ? fd(a) : fd(a) + ' to ' + fd(c2)) + ': ' + naira(+bar.dataset.v);
  });
}

function txHtml(x, i, prev) {
  const T = typeMeta(x.type), s = STX[x.status], anim = i >= prev;
  const attr = anim ? ' rise" style="--d:' + Math.min(i - prev, 10) * 30 + 'ms' : '';
  return '<button class="tx' + attr + '" data-id="' + esc(x.id) + '"><span class="ico ' + T.tint + '">' + ico(T.icon) + (x.net ? '<i class="net n-' + x.net + '">' + (x.net === '9mobile' ? '9' : x.net[0].toUpperCase()) + '</i>' : '') + '</span>' +
    '<span class="tx-main"><b>' + esc(x.title) + '</b><small>' + (x.hasDelivery ? '<span class="kico">' + ico('key') + '</span>' : '') + esc(x.sub || x.category) + ' \u00B7 ' + timeOf(x.ts) + '</small></span>' +
    '<span class="tx-end"><span class="amt ' + (x.credit ? 'in' : '') + '">' + (x.credit ? '+' : '-') + esc(x.amountText) + '</span><span class="st ' + s[1] + '">' + s[0] + '</span></span></button>';
}
function renderList() {
  const L = $('list');
  if (loading && !items.length) { L.innerHTML = [0, 1, 2, 3, 4, 5].map(i => '<div class="sk" style="height:68px;margin-top:10px;animation-delay:' + i * 80 + 'ms"></div>').join(''); return; }
  if (failed) { L.innerHTML = '<div class="card empty"><div class="ill" style="background:rgba(232,51,74,.1);color:var(--error)">' + ico('warn') + '</div><h3>Could not load</h3><p>' + esc(failed) + '</p><button class="btn btn-primary sm" id="retry">Try again</button></div>'; feedback('error'); return; }
  const v = view(), foot = moreFailed ? '<div class="more"><button class="btn btn-ghost sm" id="moreRetry">Tap to retry</button></div>' : page < pages ? '<div class="more"><i class="mini-spin"></i>' + (F.q || F.dir !== 'all' ? 'Searching your transactions...' : 'Loading more...') + '</div>' : '<div class="more">You are all caught up</div>';
  if (!v.length) {
    if (page < pages) { L.innerHTML = foot; return; }
    const act = F.q || F.type !== 'all' || activeFilters();
    L.innerHTML = '<div class="card empty rise"><div class="ill">' + ico('inbox') + '</div><h3>' + (act ? 'No matching transactions' : 'No transactions yet') + '</h3><p>' + (act ? 'Try a different search or clear your filters.' : 'When you buy data, airtime or fund your wallet, it will show up here.') + '</p>' + (act ? '<button class="btn btn-primary sm" id="clearF">Clear filters</button>' : '') + '</div>';
    return;
  }
  const prev = drawn, groups = [];
  v.forEach((x, i) => { const k = dayLabel(x.ts), g = groups[groups.length - 1]; if (g && g.k === k) g.items.push([x, i]); else groups.push({ k, items:[[x, i]] }); });
  L.innerHTML = groups.map(g => {
    const tot = g.items.reduce((s, p) => s + (p[0].credit || p[0].status !== 'success' ? 0 : p[0].amount), 0);
    return '<section class="grp"><h3 class="dh">' + esc(g.k) + (tot ? '<em>' + naira(tot, 0) + ' spent</em>' : '') + '</h3><div class="card">' + g.items.map(p => txHtml(p[0], p[1], prev)).join('') + '</div></section>';
  }).join('') + foot;
  drawn = v.length;
}

/* ============================================================================
   8. RECEIPT (full screen + picture to share or download)
============================================================================ */
function rowsOf(D) {
  const r = [['Reference', D.ref, 'copy'], ['Service', D.category]];
  if (D.createdText) r.push(['Date', D.createdText]);
  if (D.doneText && D.status !== 'pending') r.push(['Completed', D.doneText]);
  const b = D.benef, p = D.product;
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
  return r.filter(x => x[1] != null && x[1] !== '');
}
function vaultItems(D) {
  const v = D.delivery; if (D.status !== 'success' || !v) return [];
  if (D.type === 'epin') return (v.cards || []).map((c, i) => ({ k:'Card ' + (i + 1), v:c.pin, f:c.pinFormatted || c.pin, serial:c.serial, dial:c.dial }));
  if (D.type === 'exam') return (v.pins || []).map((c, i) => ({ k:'PIN ' + (i + 1), v:c.pin, f:spaced(c.pin), serial:c.serial }));
  if (D.type === 'electricity' && v.token) return [{ k:'Token', v:v.token, f:v.tokenFormatted || v.token }];
  return [];
}
function stepsOf(D) {
  const a = D.credit ? ['Request received', 'Verifying', 'Wallet credited'] : ['Order placed', 'Processing', 'Delivered'];
  const t2 = D.attempts.length && D.attempts[0].at ? toTs(D.attempts[0].at) : D.ts;
  const s = [{ l:a[0], t:stamp(D.ts), s:'done' }, { l:a[1], t:stamp(t2), s:'done' }];
  if (D.status === 'pending') s.push({ l:'Delivering', t:'Please wait', s:'pending' });
  else if (D.status === 'failed') s.push({ l:'Failed', t:stamp(D.doneTs || D.ts), s:'failed' });
  else if (D.status === 'reversed') s.push({ l:'Reversed', t:stamp(D.doneTs || D.ts), s:'reversed' });
  else s.push({ l:a[2], t:stamp(D.doneTs || D.ts), s:'done' });
  return s;
}

/* ---- download as ---- */
const csvOf = rows => '\uFEFF' + rows.map(r => r.map(v => { v = String(v); if (/^\d{9,}$/.test(v)) v = '\t' + v; return '"' + v.replace(/"/g, '""') + '"'; }).join(',')).join('\n');
function saveText(name, text, mime) { const b64 = btoa(unescape(encodeURIComponent(text))); downloadFile('data:' + mime + ';base64,' + b64, name, b64, mime); }
function dlSheet(title, lead, opts) {
  const c = sheet('<h3>' + title + '</h3><p class="lead">' + lead + '</p>' + opts.map((o, i) => '<button type="button" class="dl-o" data-i="' + i + '"><span class="ico ' + o.tint + '">' + ico(o.icon) + '</span><span class="tx-main"><b>' + o.name + '</b><small>' + o.desc + '</small></span>' + ico('chev') + '</button>').join(''));
  c.sh.addEventListener('click', e => { const b = e.target.closest('.dl-o'); if (!b) return; const o = opts[+b.dataset.i]; c.close(); o.run(); });
}
function itemsOpts(D) {
  const it = vaultItems(D), n = 'subhub-' + (D.type === 'electricity' ? 'token-' : 'pins-') + D.ref, iso = new Date(D.ts).toISOString();
  const sr = i => i.serial ? i.serial : '';
  return [
    { icon:'sheet', tint:'t-green', name:'CSV', desc:'For Excel or Google Sheets', run:() => saveText(n + '.csv', csvOf([['Label', 'Value', 'Serial', 'Reference', 'Service', 'Date']].concat(it.map(i => [i.k, i.v, sr(i), D.ref, D.title, iso]))), 'text/csv') },
    { icon:'sheet', tint:'t-blue', name:'Excel (.xls)', desc:'Opens directly in Excel', run:() => saveText(n + '.xls', '<html><meta charset="utf-8"><table border="1"><tr><th>Label</th><th>Value</th><th>Serial</th><th>Reference</th></tr>' + it.map(i => '<tr><td>' + esc(i.k) + '</td><td style="mso-number-format:\'\\@\'">' + esc(i.v) + '</td><td style="mso-number-format:\'\\@\'">' + esc(sr(i)) + '</td><td>' + esc(D.ref) + '</td></tr>').join('') + '</table></html>', 'application/vnd.ms-excel') },
    { icon:'code', tint:'t-amber', name:'JSON', desc:'For developers and apps', run:() => saveText(n + '.json', JSON.stringify({ reference:D.ref, service:D.category, title:D.title, date:iso, items:it.map(i => ({ label:i.k, value:i.v, serial:sr(i) })) }, null, 2), 'application/json') },
    { icon:'file', tint:'t-gray', name:'Text (.txt)', desc:'Plain text, opens anywhere', run:() => saveText(n + '.txt', 'SubHub \u00B7 ' + D.title + '\nReference: ' + D.ref + '\n\n' + it.map(i => i.k + ': ' + i.v + (i.serial ? ' (Serial ' + i.serial + ')' : '')).join('\n') + '\n', 'text/plain') }
  ];
}
function receiptOpts(D) {
  const n = 'subhub-receipt-' + D.ref, rows = rowsOf(D), iso = new Date(D.ts).toISOString();
  return [
    { icon:'img', tint:'t-blue', name:'Image (PNG)', desc:'Best for sharing on WhatsApp', run:() => downloadReceipt(D) },
    { icon:'file', tint:'t-red', name:'PDF', desc:'Good for printing or email', run:async () => { await canvasReady(); const c = receiptCanvas(D), b64 = pdfFromJpg(c.toDataURL('image/jpeg', .95).split(',')[1], c.width, c.height); downloadFile('data:application/pdf;base64,' + b64, n + '.pdf', b64, 'application/pdf'); } },
    { icon:'sheet', tint:'t-green', name:'CSV', desc:'For Excel or Google Sheets', run:() => saveText(n + '.csv', csvOf([rows.map(r => r[0]), rows.map(r => r[1])]), 'text/csv') },
    { icon:'code', tint:'t-amber', name:'JSON', desc:'For developers and apps', run:() => saveText(n + '.json', JSON.stringify({ reference:D.ref, date:iso, service:D.category, description:D.desc, amount:D.amount, currency:'NGN', direction:D.credit ? 'credit' : 'debit', status:D.status, details:Object.fromEntries(rows.map(r => [r[0], r[1]])), items:vaultItems(D).map(i => ({ label:i.k, value:i.v, serial:i.serial || '' })) }, null, 2), 'application/json') },
    { icon:'file', tint:'t-gray', name:'Text (.txt)', desc:'Plain text, opens anywhere', run:() => saveText(n + '.txt', 'SubHub receipt\n' + D.desc + ' \u00B7 ' + D.amountText + ' \u00B7 ' + STX[D.status][0] + '\n\n' + rows.map(r => r[0] + ': ' + r[1]).join('\n') + '\n', 'text/plain') }
  ];
}

/* ---- full screen receipt ---- */
const LOGO = '<svg viewBox="0 0 48 48"><defs><linearGradient id="lgS" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00aaff"/><stop offset="1" stop-color="#0059b8"/></linearGradient></defs><rect width="48" height="48" rx="14" fill="url(#lgS)"/><path d="M30 17.5c-1.4-1.6-3.6-2.5-6-2.5-3.4 0-6 1.8-6 4.6 0 6.6 12.5 3.4 12.5 9.6 0 2.7-2.7 4.3-6.4 4.3-2.6 0-5-.9-6.6-2.7" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/></svg>';
function closeReceipt(fromPop) {
  if (!rcOpen) return;
  clearInterval(rcOpen.timer); rcOpen.root.remove(); rcOpen = null;
  if (!openCtl) document.body.classList.remove('lock');
  if (fromPop) rcPushed = false; else if (rcPushed) { rcPushed = false; history.back(); }
}
window.addEventListener('popstate', () => { if (rcOpen) closeReceipt(true); });

function openReceipt(id) {
  if (rcOpen) { clearInterval(rcOpen.timer); rcOpen.root.remove(); rcOpen = null; }
  if (!rcPushed) { try { history.pushState({ rc:1 }, ''); rcPushed = true; } catch (e) {} }
  const root = el('div', 'rcs'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true');
  root.innerHTML = '<header class="rcs-top"><button class="icon-btn" data-a="back" aria-label="Back">' + ico('back') + '</button><h2>Transaction details</h2><button class="icon-btn" data-a="help" aria-label="Report a problem">' + ico('help') + '</button></header>' +
    '<div class="rcs-body"><div class="rcs-in" id="rcBody"></div></div><footer class="rcs-foot"><div class="rcs-in" id="rcFoot"></div></footer>';
  document.body.appendChild(root); document.body.classList.add('lock');
  rcOpen = { id, root, body:root.querySelector('.rcs-body'), D:null, timer:null };
  root.addEventListener('click', onReceiptClick);
  const cached = details.get(id);
  if (cached) { paintReceipt(cached); if (cached.status === 'pending') fetchOne(id).then(U => { if (rcOpen && rcOpen.id === id && U.status !== 'pending') announce(U); }, () => {}); return; }
  rcBusy('<section class="card sk" style="height:300px"></section><section class="card sk" style="height:220px"></section>');
  fetchOne(id).then(D => paintReceipt(D), err => {
    if (!rcOpen || rcOpen.id !== id) return;
    rcBusy('<section class="card empty"><div class="ill" style="background:rgba(232,51,74,.1);color:var(--error)">' + ico('warn') + '</div><h3>Could not load</h3><p>' + esc(err.message) + '</p><button class="btn btn-primary sm" data-a="retry">Try again</button></section>');
  });
}
function rcBusy(html) { $('rcBody').innerHTML = html; $('rcFoot').innerHTML = ''; }

function paintReceipt(D) {
  if (!rcOpen || rcOpen.id !== D.id) return;
  rcOpen.D = D;
  const s = STX[D.status], items = vaultItems(D), keep = rcOpen.body.scrollTop;
  const kind = ({ success:['ok', 'check'], pending:['warn', 'warn'], failed:['bad', 'warn'], reversed:['warn', 'info'] })[D.status];
  const trk = '<div class="trk">' + stepsOf(D).map((p, i) => '<div class="stp ' + p.s + '" style="--d:' + (i * 220) + 'ms"><span class="dot">' + (p.s === 'done' ? ico('check') : p.s === 'pending' ? '<i class="mini-spin"></i>' : ico('x')) + '</span><b>' + esc(p.l) + '</b><small>' + esc(p.t) + '</small></div>').join('') + '</div>';
  const hero = '<section class="card hero rise"><span class="logo"><img src="' + LOGO_URL + '" alt="SubHub"></span><div class="hsvc">' + esc(D.desc) + '</div><div class="rc-amt">' + (D.credit ? '+' : '') + esc(D.amountText) + '</div><div class="hs ' + s[1] + '">' + s[0] + '</div>' + trk +
    (D.message ? '<div class="note ' + kind[0] + '">' + ico(kind[1]) + '<span>' + esc(D.message) + '</span></div>' : '') + '</section>';
  let vault = '';
  if (items.length) {
    const v = D.delivery, title = D.type === 'epin' ? 'Recharge cards' : D.type === 'exam' ? 'Result checker PINs' : 'Meter token';
    const subt = D.type === 'epin' ? [v.network, v.faceValue != null ? naira(v.faceValue, 0) + ' each' : ''].filter(Boolean).join(' \u00B7 ') : D.type === 'electricity' ? [v.disco, v.meterNumber ? 'Meter ' + v.meterNumber : ''].filter(Boolean).join(' \u00B7 ') : v.exam || '';
    vault = '<section class="card vault rise" style="--d:100ms"><div class="vh"><div><b>' + title + '</b><small>' + esc([items.length + (items.length > 1 ? ' items' : ' item'), subt].filter(Boolean).join(' \u00B7 ')) + '</small></div><button class="vb" data-a="pcopy" aria-label="Copy all">' + ico('copy') + '</button><button class="vb" data-a="pdl" aria-label="Download">' + ico('download') + '</button></div><div class="vlist">' +
      items.map(i => '<div class="vi"><div><small>' + esc(i.k) + '</small><code>' + esc(i.f) + '</code>' + (i.serial ? '<small class="sr">Serial: ' + esc(i.serial) + '</small>' : '') + '</div><div class="vact"><button class="cp" data-cp="' + esc(i.v) + '">Copy</button>' + (i.dial ? '<a class="cp go" href="' + esc(i.dial) + '">Load</a>' : '') + '</div></div>').join('') + '</div></section>';
  }
  const refund = D.refund ? '<section class="card banner rise" style="--d:130ms"><span class="bi">' + ico('undo') + '</span><div><b>Refunded to your wallet</b><small>' + esc(D.refund.amountFormatted || naira(D.refund.amount)) + (D.refund.at ? ' \u00B7 ' + esc(fullDate(toTs(D.refund.at))) : '') + '</small></div></section>' : '';
  const det = '<section class="card det rise" style="--d:160ms"><h4>Transaction details</h4>' + rowsOf(D).map(r => '<div class="rc-row"><span>' + esc(r[0]) + '</span>' + (r[2] ? '<b><button data-cp="' + esc(r[1]) + '">' + esc(r[1]) + ico('copy') + '</button></b>' : '<b>' + esc(r[1]) + '</b>') + '</div>').join('') + '</section>';
  const ussd = D.ussd.length ? '<section class="card att rise" style="--d:190ms"><h4>Useful codes</h4>' + D.ussd.map(u => '<div class="att-row"><div><b>' + esc(u.label) + '</b><small>' + esc(u.code) + '</small></div><button class="cp" data-cp="' + esc(u.code) + '">Copy</button><a class="cp go" href="' + esc(u.dial) + '">Dial</a></div>').join('') + '</section>' : '';
  const att = D.attempts.length ? '<section class="card att rise" style="--d:210ms"><h4>Delivery attempts</h4>' + (D.attempts.length > 1 ? '<p class="att-sub">SubHub Engine switched provider automatically.</p>' : '') + D.attempts.map((a, i) => { const st = STX[statusOf(a.status)]; return '<div class="att-row"><span class="att-n ' + st[1] + '">' + (i + 1) + '</span><div><b>' + esc(a.provider) + '</b><small>' + (a.at ? esc(fullDate(toTs(a.at))) : '') + '</small></div><span class="st ' + st[1] + '">' + st[0] + '</span></div>'; }).join('') + '</section>' : '';
  const more = '<section class="card more-a rise" style="--d:230ms"><h4>More actions</h4>' + (BUYABLE.indexOf(D.type) > -1 ? '<button class="mrow" data-a="again">' + ico('repeat') + '<span>Buy again</span>' + ico('chev') + '</button>' : '') + '<button class="mrow" data-a="help">' + ico('help') + '<span>Report a problem</span>' + ico('chev') + '</button></section>';
  $('rcBody').innerHTML = hero + vault + refund + det + ussd + att + more;
  $('rcFoot').innerHTML = D.status === 'pending' ? '<button class="btn btn-primary" data-a="chk"><span class="spinner"></span><span class="lbl">Check status</span></button>' : '<div class="grid2"><button class="btn btn-ghost" data-a="dl">' + ico('download') + ' Download</button><button class="btn btn-primary" data-a="share">' + ico('share') + ' Share receipt</button></div>';
  rcOpen.root.querySelectorAll('.logo img').forEach(im => im.addEventListener('error', () => { im.parentNode.innerHTML = LOGO; }));
  rcOpen.body.scrollTop = keep;
  setPoll();
}

/* a pending receipt refreshes itself every few seconds */
function setPoll() {
  if (!rcOpen) return;
  clearInterval(rcOpen.timer); rcOpen.timer = null;
  if (!rcOpen.D || rcOpen.D.status !== 'pending') return;
  const id = rcOpen.id; let n = 0;
  rcOpen.timer = setInterval(async () => {
    if (!rcOpen || rcOpen.id !== id) return;
    if (++n > POLL_MAX) { clearInterval(rcOpen.timer); return; }
    try { const U = await fetchOne(id); if (rcOpen && rcOpen.id === id && U.status !== 'pending') announce(U); } catch (e) {}
  }, POLL_MS);
}
function announce(U) {
  const i = items.findIndex(x => x.id === U.id); if (i > -1) { items[i].status = U.status; items[i].after = U.after; }
  if (U.status === 'success') toast('Transaction completed', U.title, 'success');
  else if (U.status === 'failed') toast('Transaction failed', 'Your money was returned to your wallet.', 'error');
  else if (U.status === 'reversed') toast('Transaction reversed', U.title, 'warn');
  paintReceipt(U); renderList(); loadSummary();
}
async function onReceiptClick(e) {
  const cp = e.target.closest('[data-cp]'); if (cp) { copy(cp.dataset.cp, 'Copied'); return; }
  const b = e.target.closest('[data-a]'); if (!b || !rcOpen) return;
  const a = b.dataset.a, D = rcOpen.D, id = rcOpen.id;
  if (a === 'back') closeReceipt();
  else if (a === 'retry') { const root = rcOpen.root; closeReceipt(true); openReceipt(id); root.remove(); }
  else if (a === 'help') go(REPORT_URL + '?ref=' + encodeURIComponent(D ? D.ref : id));
  else if (!D) return;
  else if (a === 'share') shareReceipt(D);
  else if (a === 'dl') dlSheet('Download receipt', 'Download as:', receiptOpts(D));
  else if (a === 'pdl') dlSheet('Download ' + (D.type === 'electricity' ? 'token' : 'PINs'), 'Download as:', itemsOpts(D));
  else if (a === 'pcopy') copy(vaultItems(D).map(i => i.k + ': ' + i.v + (i.serial ? ' (Serial ' + i.serial + ')' : '')).join('\n'), 'Copied all');
  else if (a === 'again') go(buyAgainUrl(D));
  else if (a === 'chk') {
    b.disabled = true; b.classList.add('loading');
    try {
      const U = await fetchOne(id);
      if (U.status === 'pending') { toast('Still pending', 'Please check again in a few minutes.', 'info'); paintReceipt(U); }
      else announce(U);
    } catch (err) { b.disabled = false; b.classList.remove('loading'); toast('Could not check', err.message, 'error'); }
  }
}

/* the picture: drawn on a canvas, light theme always (looks right when shared on WhatsApp) */
let logoImg = null;
(function () { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { logoImg = im; }; im.src = LOGO_URL; })();
const SPATH = 'M30 17.5c-1.4-1.6-3.6-2.5-6-2.5-3.4 0-6 1.8-6 4.6 0 6.6 12.5 3.4 12.5 9.6 0 2.7-2.7 4.3-6.4 4.3-2.6 0-5-.9-6.6-2.7';
async function canvasReady() { try { await Promise.all(['800 28px Sora', '700 15px Sora', '600 15px Sora', '500 12px Sora'].map(f => document.fonts.load(f))); } catch (e) {} }
function receiptCanvas(D) {
  const W = 640, pad = 40, k = 2, rows = rowsOf(D), items = vaultItems(D), col = colorOf(D.status);
  const SANS = 'Sora, system-ui, -apple-system, Segoe UI, Roboto, sans-serif', MONO = 'ui-monospace, Menlo, Consolas, monospace';
  const f = (w, s) => w + ' ' + s + 'px ' + SANS, m = document.createElement('canvas').getContext('2d');
  const wrap = (t, w, font) => {
    m.font = font; const out = []; let cur = '';
    String(t).split(' ').forEach(word => {
      const tt = cur ? cur + ' ' + word : word;
      if (m.measureText(tt).width <= w) { cur = tt; return; }
      if (cur) { out.push(cur); cur = ''; }
      if (m.measureText(word).width <= w) { cur = word; return; }
      for (const ch of word) { if (m.measureText(cur + ch).width > w) { out.push(cur); cur = ch; } else cur += ch; }
    });
    if (cur) out.push(cur); return out.length ? out : [''];
  };
  const R = rows.map(r => { const L = wrap(r[1], W - pad * 2 - 190, f('700', 15)); return { l:r[0], L, h:Math.max(48, 24 + L.length * 22) }; });
  const rowsH = R.reduce((s, r) => s + r.h, 0), itemH = i => i.serial ? 74 : 54, itemsH = items.length ? items.reduce((s, i) => s + itemH(i), 0) + 12 : 0, top = 356;
  const H = top + rowsH + (itemsH ? itemsH + 14 : 0) + 150;
  const c = document.createElement('canvas'); c.width = W * k; c.height = H * k;
  const g = c.getContext('2d'); g.scale(k, k);
  const rr = (X, Y, w, h, r) => { g.beginPath(); g.moveTo(X + r, Y); g.arcTo(X + w, Y, X + w, Y + h, r); g.arcTo(X + w, Y + h, X, Y + h, r); g.arcTo(X, Y + h, X, Y, r); g.arcTo(X, Y, X + w, Y, r); g.closePath(); };
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  /* header */
  const gr = g.createLinearGradient(0, 0, W, 160); gr.addColorStop(0, '#00aaff'); gr.addColorStop(1, '#0059b8'); g.fillStyle = gr; g.fillRect(0, 0, W, 160);
  g.fillStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.arc(W - 40, 10, 110, 0, 7); g.fill();
  g.save(); g.translate(pad, 34); g.scale(52 / 48, 52 / 48); g.fillStyle = '#fff'; rr(0, 0, 48, 48, 14); g.fill();
  if (logoImg) { const sc = Math.min(36 / logoImg.naturalWidth, 36 / logoImg.naturalHeight), iw = logoImg.naturalWidth * sc, ih = logoImg.naturalHeight * sc; g.drawImage(logoImg, 24 - iw / 2, 24 - ih / 2, iw, ih); }
  else { g.strokeStyle = '#0a8de0'; g.lineWidth = 3.6; g.lineCap = 'round'; g.stroke(new Path2D(SPATH)); }
  g.restore();
  g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = f('800', 28); g.fillText('Sub', pad + 68, 66); const sw = g.measureText('Sub').width; g.fillStyle = '#c8ecff'; g.fillText('Hub', pad + 68 + sw, 66);
  g.fillStyle = 'rgba(255,255,255,.85)'; g.font = f('600', 14); g.fillText('Transaction receipt', pad + 68, 88);
  g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = f('700', 14); g.fillText(new Date(D.ts).toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' }), W - pad, 60);
  g.fillStyle = 'rgba(255,255,255,.8)'; g.font = f('600', 13); g.fillText(timeOf(D.ts), W - pad, 82);
  /* status badge */
  const cx = W / 2; g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, 160, 44, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(cx, 160, 34, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
  if (D.status === 'success') { g.moveTo(cx - 14, 160); g.lineTo(cx - 4, 170); g.lineTo(cx + 15, 149); }
  else if (D.status === 'pending') { g.moveTo(cx, 146); g.lineTo(cx, 161); g.lineTo(cx + 10, 168); }
  else if (D.status === 'reversed') { g.moveTo(cx + 13, 160); g.lineTo(cx - 13, 160); g.moveTo(cx - 3, 150); g.lineTo(cx - 13, 160); g.lineTo(cx - 3, 170); }
  else { g.moveTo(cx - 12, 148); g.lineTo(cx + 12, 172); g.moveTo(cx + 12, 148); g.lineTo(cx - 12, 172); }
  g.stroke();
  g.textAlign = 'center'; g.fillStyle = '#0d1a2e'; g.font = f('800', 40); g.fillText((D.credit ? '+' : '') + D.amountText, cx, 256);
  g.fillStyle = '#4d6480'; g.font = f('600', 17); let tt = D.desc; while (g.measureText(tt).width > W - pad * 2 && tt.length > 8) tt = tt.slice(0, -2); if (tt !== D.desc) tt += '...'; g.fillText(tt, cx, 286);
  const lab = STX[D.status][0]; g.font = f('800', 14); const lw = g.measureText(lab).width + 36;
  g.fillStyle = col + '22'; rr(cx - lw / 2, 300, lw, 30, 15); g.fill(); g.fillStyle = col; g.fillText(lab, cx, 320);
  /* watermark */
  g.save(); g.translate(cx, top + rowsH / 2 + 20); g.rotate(-0.38); g.font = f('800', 84); g.fillStyle = col + '12'; g.fillText(lab.toUpperCase(), 0, 0); g.restore();
  /* rows */
  let y = top; g.strokeStyle = '#d5e3f3'; g.lineWidth = 1.5; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(pad, y - 6); g.lineTo(W - pad, y - 6); g.stroke();
  R.forEach(r => {
    g.setLineDash([]); g.textAlign = 'left'; g.fillStyle = '#8096b8'; g.font = f('600', 15); g.fillText(r.l, pad, y + 29);
    g.textAlign = 'right'; g.fillStyle = '#0d1a2e'; g.font = f('700', 15); r.L.forEach((ln, i) => g.fillText(ln, W - pad, y + 29 + i * 22));
    g.strokeStyle = '#e6eef8'; g.lineWidth = 1; g.setLineDash([4, 5]); g.beginPath(); g.moveTo(pad, y + r.h); g.lineTo(W - pad, y + r.h); g.stroke(); y += r.h;
  });
  g.setLineDash([]);
  /* PINs / token */
  if (itemsH) {
    y += 14; g.fillStyle = '#eef7ff'; rr(pad, y, W - pad * 2, itemsH, 16); g.fill(); g.textAlign = 'left';
    let yy = y + 6;
    items.forEach(it => {
      g.fillStyle = '#8096b8'; g.font = f('800', 11); g.fillText(it.k.toUpperCase(), pad + 18, yy + 20);
      g.fillStyle = '#0d1a2e'; g.font = '700 20px ' + MONO; g.fillText(it.f, pad + 18, yy + 44);
      if (it.serial) { g.fillStyle = '#4d6480'; g.font = f('600', 12); g.fillText('Serial: ' + it.serial, pad + 18, yy + 63); }
      yy += itemH(it);
    });
    y += itemsH;
  }
  /* footer */
  g.textAlign = 'center'; g.fillStyle = '#4d6480'; g.font = f('700', 14); g.fillText('Thank you for choosing SubHub', cx, H - 86);
  g.fillStyle = '#8096b8'; g.font = f('500', 12); g.fillText('This is a system generated receipt. Keep the reference for any enquiry.', cx, H - 62); g.fillText('Powered by Earncial Global  \u00B7  subhub.com.ng', cx, H - 40);
  const bs = g.createLinearGradient(0, 0, W, 0); bs.addColorStop(0, '#00aaff'); bs.addColorStop(1, '#0059b8'); g.fillStyle = bs; g.fillRect(0, H - 10, W, 10);
  return c;
}
function pdfFromJpg(b64, w, h) {
  const jpg = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), pw = 595, ph = Math.round(595 * h / w), enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const add = d => { const u = typeof d === 'string' ? enc.encode(d) : d; parts.push(u); len += u.length; };
  const obj = (n, fn) => { offs[n] = len; add(n + ' 0 obj\n'); fn(); add('\nendobj\n'); };
  add('%PDF-1.4\n');
  obj(1, () => add('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'));
  obj(4, () => { add('<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n'); add(jpg); add('\nendstream'); });
  const cs = 'q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im0 Do Q';
  obj(5, () => add('<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream'));
  const xr = len; add('xref\n0 6\n0000000000 65535 f \n' + [1, 2, 3, 4, 5].map(n => String(offs[n]).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xr + '\n%%EOF');
  const out = new Uint8Array(len); let p = 0; parts.forEach(u => { out.set(u, p); p += u.length; });
  let s = ''; for (let i = 0; i < out.length; i += 8192) s += String.fromCharCode.apply(null, out.subarray(i, i + 8192));
  return btoa(s);
}
function downloadFile(url, name, b64, mime) {
  if (window.AndroidDownload) { window.AndroidDownload.saveFile(b64, name, mime); toast('Saved', 'Look in your Downloads folder.', 'success'); return; }
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); toast('Downloaded', name, 'success');
}
async function receiptPng(D) { await canvasReady(); return receiptCanvas(D).toDataURL('image/png'); }
async function downloadReceipt(D) { const url = await receiptPng(D); downloadFile(url, 'subhub-receipt-' + D.ref + '.png', url.split(',')[1], 'image/png'); }
async function shareReceipt(D) {
  const url = await receiptPng(D), b64 = url.split(',')[1], name = 'subhub-receipt-' + D.ref + '.png';
  if (window.AndroidShare) { window.AndroidShare.shareImage(b64, name); return; }
  try {
    const blob = await (await fetch(url)).blob(), f = new File([blob], name, { type:'image/png' });
    if (navigator.canShare && navigator.canShare({ files:[f] })) { await navigator.share({ files:[f], title:'SubHub receipt' }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  downloadFile(url, name, b64, 'image/png');
}

/* ============================================================================
   9. STATEMENT (CSV of everything that matches the current filters)
============================================================================ */
function exportStatement() {
  const withF = activeFilters() || F.type !== 'all' || F.q;
  const c = sheet('<h3>Download statement</h3><p class="lead">Your statement covers <b>' + periodLabel() + '</b>' + (withF ? ' with your current filters' : '') + '. Every matching transaction is included, not only the ones on screen.</p><button class="btn btn-primary" id="stGo"><span class="spinner"></span><span class="lbl">' + ico('download') + ' Download CSV</span></button><p class="lead" id="stMsg" style="margin:12px 0 0;font-size:.78rem">Opens in Excel or Google Sheets.</p>');
  const go2 = c.sh.querySelector('#stGo'), msg = c.sh.querySelector('#stMsg');
  go2.addEventListener('click', async () => {
    go2.disabled = true; go2.classList.add('loading'); msg.textContent = 'Preparing your statement...';
    try {
      const words = F.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const r = await fetchPages(p => query(p, SUM_LIMIT), SUM_MAX_PAGES);
      const l = r.list.filter(x => (F.dir === 'all' || (F.dir === 'in') === x.credit) && words.every(w => x.hay.indexOf(w) > -1));
      if (!l.length) { go2.disabled = false; go2.classList.remove('loading'); msg.textContent = 'No transactions match these filters.'; return; }
      const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      const csv = ['Date,Reference,Service,Description,Details,Amount (NGN),Direction,Status,Balance after (NGN)'].concat(l.map(x => [new Date(x.ts).toISOString(), x.ref, x.category, x.title, x.sub, x.amount.toFixed(2), x.credit ? 'Credit' : 'Debit', STX[x.status][0], isNum(Number(x.after)) && x.after != null ? num(x.after).toFixed(2) : ''].map(q).join(','))).join('\n');
      const b64 = btoa(unescape(encodeURIComponent('\uFEFF' + csv)));
      c.close(); downloadFile('data:text/csv;base64,' + b64, 'subhub-statement.csv', b64, 'text/csv');
      if (r.capped) toast('Statement is partial', 'It holds your latest ' + l.length.toLocaleString('en-US') + ' matching transactions.', 'warn', 4500);
    } catch (err) { go2.disabled = false; go2.classList.remove('loading'); msg.textContent = err.message; }
  });
}

/* ============================================================================
   10. FILTER SHEET + EVENTS
============================================================================ */
function filterSheet() {
  const draft = { status:F.status, dir:F.dir }, today = ymd(new Date());
  const grp = (k, label, list) => '<div class="lbl-s">' + label + '</div><div class="opts" data-k="' + k + '">' + list.map(i => '<button type="button" class="opt ' + (draft[k] === i[0] ? 'on' : '') + '" data-v="' + i[0] + '">' + i[1] + '</button>').join('') + '</div>';
  const c = sheet('<h3>Filters</h3>' + grp('status', 'Status', [['all', 'All'], ['success', 'Successful'], ['pending', 'Pending'], ['failed', 'Failed'], ['reversed', 'Reversed']]) + grp('dir', 'Money', [['all', 'All'], ['out', 'Money out'], ['in', 'Money in']]) +
    '<div class="lbl-s">Date range</div><div class="dates"><label><small>From</small><input type="date" id="dFrom" max="' + today + '" value="' + esc(F.from) + '"></label><label><small>To</small><input type="date" id="dTo" max="' + today + '" value="' + esc(F.to) + '"></label></div>' +
    '<div class="grid2" style="margin-top:22px"><button class="btn btn-ghost" id="fReset">Reset</button><button class="btn btn-primary" id="fApply">Show results</button></div>');
  c.sh.addEventListener('click', e => { const b = e.target.closest('.opt'); if (!b) return; const k = b.parentElement.dataset.k; draft[k] = b.dataset.v; b.parentElement.querySelectorAll('.opt').forEach(o => o.classList.toggle('on', o === b)); });
  c.sh.querySelector('#fReset').addEventListener('click', () => {
    const sk = serverKey(), pk = periodKey();
    F.status = 'all'; F.dir = 'all'; F.from = ''; F.to = ''; if (F.period === 'custom') F.period = 'month';
    c.close(); afterChange(sk, pk);
  });
  c.sh.querySelector('#fApply').addEventListener('click', () => {
    const sk = serverKey(), pk = periodKey();
    let from = c.sh.querySelector('#dFrom').value, to = c.sh.querySelector('#dTo').value;
    if (from && to && from > to) { const t = from; from = to; to = t; }
    F.status = draft.status; F.dir = draft.dir;
    if (from || to) { F.period = 'custom'; F.from = from; F.to = to; }
    else if (F.period === 'custom') { F.period = 'month'; F.from = ''; F.to = ''; }
    c.close(); afterChange(sk, pk);
  });
}

$('period').addEventListener('click', e => {
  const b = e.target.closest('[data-p]'); if (!b || F.period === b.dataset.p || b.dataset.p === 'custom') return;
  const sk = serverKey(), pk = periodKey(); F.period = b.dataset.p; F.from = ''; F.to = '';
  afterChange(sk, pk); window.scrollTo({ top: 0, behavior: 'smooth' });
});
$('chips').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b || F.type === b.dataset.t) return; const sk = serverKey(), pk = periodKey(); F.type = b.dataset.t; afterChange(sk, pk); });
let qT; const applyQ = () => { if (F.q === $('q').value) return; F.q = $('q').value; renderList(); checkMore(); };
$('q').addEventListener('input', () => { renderTools(); clearTimeout(qT); qT = setTimeout(applyQ, 200); });
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(qT); applyQ(); $('q').blur(); } });
$('qClear').addEventListener('click', () => { clearTimeout(qT); $('q').value = ''; applyQ(); renderTools(); $('q').focus(); });
$('fBtn').addEventListener('click', filterSheet);
$('exportBtn').addEventListener('click', exportStatement);
$('backBtn').addEventListener('click', () => { if (rcOpen) { closeReceipt(); return; } if (history.length > 1) history.back(); else go(DASH_URL); });
$('list').addEventListener('click', e => {
  const t = e.target.closest('.tx'); if (t) { openReceipt(t.dataset.id); return; }
  if (e.target.closest('#retry')) resetList();
  if (e.target.closest('#moreRetry')) { moreFailed = false; renderList(); loadPage(); }
  if (e.target.closest('#clearF')) { const sk = serverKey(), pk = periodKey(); Object.assign(F, { type:'all', status:'all', dir:'all', q:'' }); $('q').value = ''; afterChange(sk, pk); }
});
$('sum').addEventListener('click', e => { if (e.target.closest('#sumRetry')) loadSummary(); });
function applyTheme(d) { document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light'); store.setRaw('sh_dark', d ? '1' : '0'); $('themeBtn').innerHTML = ico(d ? 'sun' : 'moon'); }
$('themeBtn').addEventListener('click', () => applyTheme(document.documentElement.getAttribute('data-theme') !== 'dark'));

/* ============================================================================
   11. START
============================================================================ */
if (!store.raw(TOKEN_KEY)) { goLogin(); return; }
fillIcons();
$('themeBtn').innerHTML = ico(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon');
renderPeriod(); renderChips(); renderTools(); renderSummary();
resetList(); loadSummary();
/* deep link: transactions.html?ref=<reference> opens that receipt (push notifications can use it) */
const deepRef = new URLSearchParams(location.search).get('ref');
if (deepRef) openReceipt(deepRef);
})();
