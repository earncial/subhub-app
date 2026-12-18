(function () {
'use strict';

/* ---- older phones (Android 6, 7 ...) ----
   Their WebView can be old. Small replacements here so one missing feature does not stop the whole page. */
const APP_VERSION = '2.0.0';                               // shown at the bottom of the profile page
const pad2 = n => (n < 10 ? '0' : '') + n;                 // instead of String.padStart
const settle = list => Promise.all(list.map(p => Promise.resolve(p).then(     // instead of Promise.allSettled
  value => ({ status: 'fulfilled', value: value }),
  reason => ({ status: 'rejected', reason: reason })
)));
/* Flex "gap" (Chrome 84 and newer) is missing in old WebViews: the page adds the class "nogap" and the
   CSS block for older phones uses margins instead. */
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
   1. HELPERS + ICONS (all offline, no libraries)
============================================================ */
const $ = id => document.getElementById(id);
const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const clone = o => JSON.parse(JSON.stringify(o));
const wait = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const naira = n => '\u20A6' + Number(n).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dataFmt = mb => mb >= 1024 ? (mb / 1024).toFixed(1) + ' GB' : mb + ' MB';
function ago(ts){
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'Just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' hr ago';
  const d = Math.floor(s / 86400);
  return d === 1 ? 'Yesterday' : d + ' days ago';
}
const mem = {};
const store = {
  get(k){ try { return localStorage.getItem(k); } catch(e){ return k in mem ? mem[k] : null; } },
  set(k,v){ try { localStorage.setItem(k,v); } catch(e){ mem[k] = String(v); } },
  del(k){ try { localStorage.removeItem(k); } catch(e){ delete mem[k]; } }
};
const readJSON = k => { try { return JSON.parse(store.get(k)); } catch(e){ return null; } };
/* ---------- config (same values as the other pages) ---------- */
const API_BASE = 'https://api.subhub.ng/api';
const TOKEN_KEY = 'sh_access_token';
const REFRESH_KEY = 'sh_refresh_token';
const DEVICE_KEY = 'sh_device_id';     // the key app.js saves the install id under. It is sent as X-Device-Id so "This device" is marked
const LOGIN_URL = '/index.html';
const DASH_URL = '/app/index.html';
const URLS = { root:'/', help:'https://subhub.ng/help.html', blog:'https://blog.subhub.ng', privacy:'https://subhub.ng/privacy', terms:'https://subhub.ng/terms', logo:'/logo.png' };
const EP = {
  refresh: '/auth/refresh-token',
  me: '/profile/me',
  avatar: '/profile/avatar',
  sessions: '/profile/sessions',
  session: id => '/profile/sessions/' + encodeURIComponent(id),
  verifyPin: '/profile/verify-pin',
  pinCodeCheck: '/profile/pin-code/check',
  changePassword: '/auth/change-password',
  setPin: '/auth/set-pin',
  changePin: '/auth/change-pin',
  forgotPin: '/auth/forgot-pin',
  resetPin: '/auth/verify-forgot-pin',
  resendVerify: '/auth/resend-verification',
  verifyEmail: '/auth/verify-email',
  logout: '/auth/logout',
  notifSettings: '/notifications/settings',
  notifDevices: '/notifications/devices',
  notifTest: '/notifications/test'
};
const API_ORIGIN = (() => { try { return new URL(API_BASE).origin; } catch (e) { return ''; } })();
const absUrl = p => !p ? '' : /^https?:/i.test(p) ? p : API_ORIGIN + (p.charAt(0) === '/' ? '' : '/') + p;   // photo links come back as /api/profile/avatar/...
const goTo = u => { window.location.href = u; };
const goLogin = () => { window.location.replace(LOGIN_URL); };

const P = {
  blog:'<path d="M4 5h13a1 1 0 0 1 1 1v13H6a2 2 0 0 1-2-2V5z"/><path d="M18 9h2v8a2 2 0 0 1-2 2"/><path d="M8 9h6M8 13h6"/>',
  star:'<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z"/>',
  refresh:'<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
  store:'<path d="M4 9l1.5-5h13L20 9"/><path d="M4 9a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0"/><path d="M5 12v8h14v-8"/>',
  code:'<path d="m8 8-5 4 5 4"/><path d="m16 8 5 4-5 4"/><path d="m14 5-4 14"/>',
  back:'<path d="M19 12H5M11 6l-6 6 6 6"/>', chev:'<path d="m9 6 6 6-6 6"/>', x:'<path d="M6 6l12 12M18 6 6 18"/>',
  moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  sliders:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
  at:'<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  phone:'<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  lock:'<rect x="5" y="11" width="14" height="9" rx="2.2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>',
  key:'<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2 20 3"/><path d="M17 6l3 3"/>',
  eye:'<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff:'<path d="M3 3l18 18"/><path d="M10.6 6.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.5 6.8C3.6 8.6 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 4-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  check:'<path d="M5 12.5 10 17 19 7"/>', checkc:'<circle cx="12" cy="12" r="9"/><path d="M8 12.3 10.6 15 16 9.3"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.8" r="1" fill="currentColor" stroke="none"/>',
  warn:'<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/>',
  finger:'<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M2 12a10 10 0 0 1 18-6"/><path d="M2 16h.01"/><path d="M21.8 16c.2-2 .131-5.354 0-6"/><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/><path d="M8.65 22c.21-.66.45-1.32.57-2"/><path d="M9 6.8a6 6 0 0 1 9 5.2v2"/>',
  shield:'<path d="M12 3.2 19 6v5c0 5-3.5 8.6-7 9.8-3.5-1.2-7-4.8-7-9.8V6l7-2.8z"/><path d="M9 12.2 11 14.2 15.2 10"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  pencil:'<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z"/><path d="M14.5 6.5l3 3"/>',
  camera:'<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
  copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  share:'<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.4"/><path d="m8.7 13.3 6.6 4.4"/>',
  logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
  device:'<rect x="7" y="2" width="10" height="20" rx="2.2"/><line x1="10.6" y1="18" x2="13.4" y2="18"/>',
  desktop:'<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  pin:'<path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bank:'<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"/><path d="M3 20h18"/>',
  crown:'<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5L3 8z"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 0 1 5 1c0 1.7-2.5 2-2.5 3.5"/><circle cx="12" cy="17" r=".8" fill="currentColor" stroke="none"/>',
  doc:'<path d="M7 2h7l4 4v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="13" y2="16"/>',
  send:'<path d="M22 2 11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
  gift:'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9"/><path d="M12 8v13"/><path d="M12 8H7.5a2.5 2.5 0 1 1 2.5-2.5V8"/><path d="M12 8h4.5A2.5 2.5 0 1 0 14 5.5V8"/>',
  wallet:'<path d="M3 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2h-3.2a2.2 2.2 0 0 0 0 4.4H19V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/><circle cx="16.4" cy="13.2" r="1" fill="currentColor" stroke="none"/>',
  wifi:'<path d="M2 8.5a15 15 0 0 1 20 0"/><path d="M5 12a10 10 0 0 1 14 0"/><path d="M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1" fill="currentColor" stroke="none"/>',
  call:'<path d="M4.5 3h3.8l1.7 4.4-2.3 2.3a12.5 12.5 0 0 0 6.1 6.1l2.3-2.3 4.4 1.7v3.8a1.8 1.8 0 0 1-2 1.8A16.5 16.5 0 0 1 2.7 5a1.8 1.8 0 0 1 1.8-2z"/>',
  tv:'<rect x="2" y="7" width="20" height="13" rx="2"/><path d="M17 2l-5 5-5-5"/>',
  bulb:'<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  cap:'<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/><path d="M22 10v6"/>',
  ticket:'<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
  message:'<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5z"/>',
  swap:'<path d="M4 7h13"/><path d="M14 3.8l3 3.2-3 3.2"/><path d="M20 17H7"/><path d="M10 13.8l-3 3.2 3 3.2"/>',
  tag:'<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" stroke="none"/>',
  userplus:'<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a6 6 0 0 1 6-6h2"/><path d="M19 8v6M16 11h6"/>',
  trash:'<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',
  backspace:'<path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="m16 9-5 6M11 9l5 6"/>',
  paste:'<rect x="8" y="3" width="8" height="4" rx="1"/><path d="M16 5h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/>'
};
const ico = (n, cls) => '<svg class="i ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>';
const fillIcons = root => (root || document).querySelectorAll('[data-ico]').forEach(e => { e.innerHTML = ico(e.dataset.ico); });

/* ============================================================
   2. NATIVE BRIDGES: the same ones the dashboard (app.js) and the login page use.
   Every call is feature detected, so the page also works in a normal browser.
     AndroidAuth       fingerprint. Slot 'login' keeps the refresh token, slot 'transaction' keeps the PIN.
     AndroidClipboard  setText(text), getText(id)
     AndroidFeedback   play('success' | 'error' | 'tap')
     AndroidApp        notificationsEnabled(), openNotificationSettings(), openAppSettings(), refreshDone(), getVersion()
============================================================ */
const isApp = () => !!window.AndroidAuth;
const BIO_OWNER_KEY = 'sh_bio_owner';      // keep the same as K.bioOwner in config.js (the login page remembers which account owns the fingerprint)

/* ---- fingerprint (copied from app.js) ---- */
function bioAvailable() { try { return !!(window.AndroidAuth && window.AndroidAuth.isBiometricAvailable && window.AndroidAuth.isBiometricAvailable()); } catch (e) { return false; } }
function bioStatus() {
  try {
    if (!window.AndroidAuth) return 'no-bridge';
    if (typeof window.AndroidAuth.biometricStatus === 'function') return String(window.AndroidAuth.biometricStatus() || 'unsupported');
    return bioAvailable() ? 'ok' : 'unsupported';
  } catch (e) { return 'unsupported'; }
}
const BIO_MSG = {
  'no-bridge': 'Fingerprint works in the SubHub Android app.',
  'none-enrolled': 'No fingerprint is saved on this phone yet. Add one in your phone settings, then try again.',
  'no-hardware': "This phone doesn't support fingerprint.",
  'hw-unavailable': 'Fingerprint is not available right now. Please try again in a moment.',
  'weak-only': "This phone's fingerprint sensor can't be used to protect payments, so fingerprint isn't supported on this phone.",
  'unsupported': "This phone doesn't support fingerprint."
};
function bioHas(slot) { try { return !!(window.AndroidAuth && window.AndroidAuth.hasBiometricCredential && window.AndroidAuth.hasBiometricCredential(slot)); } catch (e) { return false; } }
function bioEnable(slot, secret, title, subtitle) {
  return new Promise(resolve => {
    const A = window.AndroidAuth;
    if (!A) return resolve({ success: false, reason: 'no-bridge' });
    if (typeof A.enableBiometricCredentialCb !== 'function') {        // older app build: no answer comes back, so look again after a moment
      try { A.enableBiometricCredential(slot, secret, title, subtitle); } catch (e) { return resolve({ success: false, reason: 'error' }); }
      setTimeout(() => resolve({ success: bioHas(slot), reason: 'legacy' }), 2500);
      return;
    }
    const id = 'en_' + Date.now() + Math.random().toString(36).slice(2, 6);
    const prev = window.__subhubEnableCallback;
    let done = false, timer;
    const finish = (res) => { if (done) return; done = true; clearTimeout(timer); window.__subhubEnableCallback = prev; resolve(res); };
    timer = setTimeout(() => finish({ success: false, reason: 'timeout' }), 60000);
    window.__subhubEnableCallback = function (cbId, success, reason) {
      if (cbId === id) finish({ success: success === true || success === 'true', reason: reason });
      else if (typeof prev === 'function') prev(cbId, success, reason);
    };
    try { A.enableBiometricCredentialCb(slot, secret, title, subtitle, id); } catch (e) { finish({ success: false, reason: 'error' }); }
  });
}
const myUsername = () => String((S.user && S.user.username) || '').toLowerCase();
const bioOwnerGet = () => { try { const v = localStorage.getItem(BIO_OWNER_KEY); return v == null ? '' : String(v).replace(/^"|"$/g, '').toLowerCase(); } catch (e) { return ''; } };
const bioOwnerSet = () => { try { localStorage.setItem(BIO_OWNER_KEY, myUsername()); } catch (e) {} };
const bioOwnerDel = () => { try { localStorage.removeItem(BIO_OWNER_KEY); } catch (e) {} };

/* The page talks about 'login' and 'buy'. 'buy' is the 'transaction' slot of the app. */
const Bio = {
  available(){ return !!window.AndroidAuth; },                 // the rows always show in the app, tapping one explains if the phone cannot do it
  enabled(k){
    if (k === 'buy') return bioHas('transaction');
    if (!bioHas('login')) return false;
    const o = bioOwnerGet(); return !o || o === myUsername();    // a fingerprint saved for another account does not count
  },
  async enable(k, secret){
    const st = bioStatus();
    if (st !== 'ok') return { ok: false, message: BIO_MSG[st] || BIO_MSG.unsupported };
    const login = k === 'login';
    const sec = login ? rt() : String(secret || '');
    if (!sec) return { ok: false, message: 'Please log in again, then try once more.' };
    const r = await bioEnable(login ? 'login' : 'transaction', sec, login ? 'Turn on fingerprint login' : 'Enable fingerprint', login ? 'Confirm to log in faster next time' : 'Confirm to pay faster next time');
    if (r.success) { if (login) bioOwnerSet(); return { ok: true, message: '' }; }
    return { ok: false, message: r.reason === 'cancelled' ? '' : 'Could not turn on fingerprint. Please try again later.' };
  },
  disable(k){
    try { window.AndroidAuth.disableBiometricCredential(k === 'buy' ? 'transaction' : 'login'); } catch (e) {}
    if (k !== 'buy') bioOwnerDel();
  }
};

/* ---- clipboard (copied from app.js) ---- */
function readClipboard() {
  return new Promise(resolve => {
    if (window.AndroidClipboard && typeof window.AndroidClipboard.getText === 'function') {
      const id = 'clip_' + Date.now();
      const prev = window.__subhubClipboardCallback;
      let done = false, timer;
      const finish = (t) => { if (done) return; done = true; clearTimeout(timer); window.__subhubClipboardCallback = prev; resolve(t == null ? null : String(t)); };
      timer = setTimeout(() => finish(null), 1500);
      window.__subhubClipboardCallback = function (cb, text) { if (cb === id) finish(text); else if (typeof prev === 'function') prev(cb, text); };
      try { window.AndroidClipboard.getText(id); } catch (e) { finish(null); }
      return;
    }
    if (navigator.clipboard && navigator.clipboard.readText) { navigator.clipboard.readText().then(t => resolve(t), () => resolve(null)); return; }
    resolve(null);
  });
}

/* ---- notifications and phone settings (same calls as app.js) ---- */
function openAppSettings() {
  try { if (window.AndroidApp && window.AndroidApp.openAppSettings) { window.AndroidApp.openAppSettings(); return; } } catch (e) {}
  toast('Settings', 'Open your phone Settings, then Apps, SubHub, Permissions.', 'info');
}
function openNotifSettings() {
  try { if (window.AndroidApp && window.AndroidApp.openNotificationSettings) { window.AndroidApp.openNotificationSettings(); return; } } catch (e) {}
  openAppSettings();
}
const Push = {
  present(){ return isApp(); },
  status(){                                                    // the app cannot ask again after two refusals, so it is on ('granted') or off ('blocked')
    try { return !(window.AndroidApp && window.AndroidApp.notificationsEnabled) || window.AndroidApp.notificationsEnabled() !== false ? 'granted' : 'blocked'; }
    catch (e) { return 'granted'; }
  },
  openSettings(){ openNotifSettings(); },
  token(){                                                     // this phone's push token, saved by push-install.js, so "This phone" can be marked
    try {
      const l = JSON.parse(localStorage.getItem('subhubPushLink') || 'null'), i = JSON.parse(localStorage.getItem('subhubInstallSync') || 'null');
      return String((l && l.token) || (i && i.token) || '');
    } catch (e) { return ''; }
  }
};

/* what the screen shows (filled from the server) */
const S = { user:null, settings:null, devices:[], sessions:[] };
let view = { settings: null };

/* Processing loader: shows our logo while something is being done. Calls can overlap. */
let procN = 0, procEl = null;
function showProc(title, text){
  procN++;
  if (!procEl) {
    procEl = el('div', 'proc-ov'); procEl.setAttribute('role', 'alert'); procEl.setAttribute('aria-busy', 'true');
    procEl.innerHTML = '<div class="loader"><div class="loader-orb"><div class="loader-spin"></div><div class="loader-logo-wrap"></div></div><div class="loader-text"><strong></strong><span></span></div></div>';
    const wrap = procEl.querySelector('.loader-logo-wrap'), im = new Image();
    im.className = 'loader-logo'; im.alt = '';
    im.onerror = () => { wrap.innerHTML = '<div class="proc-fb">S</div>'; };   // logo missing: show an S
    im.src = URLS.logo; wrap.appendChild(im);
    document.body.appendChild(procEl);
  }
  procEl.querySelector('strong').textContent = title || 'Please wait';
  procEl.querySelector('span').textContent = text || 'Processing...';
  let done = false;
  return function hideProc(){ if (done) return; done = true; procN = Math.max(0, procN - 1); if (!procN && procEl) { procEl.remove(); procEl = null; } };
}

/* ---- requests, tokens, refresh, session expiry (same behaviour as the other pages) ---- */
function timedFetch(url, init, ms) {
  if (typeof AbortController === 'undefined') return fetch(url, init);          // old phone: no timeout, the request still works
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

/* One call: shows the logo loader if msg is given, returns the data, or throws an Error with
   status, code and retryAfter filled in. */
async function req(path, opts, msg){
  const hide = msg ? showProc(msg[0], msg[1]) : null;
  try {
    const r = await api(path, opts);
    if (!r.ok || (r.data && r.data.success === false)) {
      throw Object.assign(new Error(failMsg(r, 'Something went wrong, please try again')), { status:r.status, code:r.data && r.data.code, retryAfter:r.data && r.data.retryAfter, network:!!r.network });
    }
    return r.data;
  } finally { if (hide) hide(); }
}

const normSettings = x => {
  x = x || {};
  const p = Object.assign({ data:true, airtime:true, cable:true, electricity:true, exam:true, epin:true, sms:true, wallet:true, transactions:true, marketing:true }, x.notifPrefs || {});
  p.system = true;                                          // security alerts are always on
  return { notifEnabled: x.notifEnabled !== false, notifAppEnabled: x.notifAppEnabled !== false, notifWebEnabled: x.notifWebEnabled !== false, notifPrefs: p };
};
const stamp = v => { const t = typeof v === 'number' ? v : Date.parse(v); return isNaN(t) ? 0 : t; };
const sortDevices = list => {
  const mine = Push.token();
  return list.slice().sort((a, b) => (mine && b.token === mine) - (mine && a.token === mine) || stamp(b.lastSeenAt) - stamp(a.lastSeenAt));
};
const rt = () => { try { return localStorage.getItem(REFRESH_KEY) || ''; } catch (e) { return ''; } };

/* ---------- cache: the profile rarely changes, so it is kept on the phone ----------
   It shows at once on the next visit. Each part is refreshed quietly in the
   background only when it is older than its time below. */
const CACHE_KEY = 'sh_profile_cache', AVATAR_KEY = 'sh_profile_avatar', PINRESET_KEY = 'sh_pin_reset';
const TTL = { user: 10 * 60 * 1000, settings: 30 * 60 * 1000, devices: 2 * 60 * 1000, sessions: 2 * 60 * 1000 };
const tokenUid = () => {                                  // who is logged in (id inside the access token), so another account never sees this cache
  try { const p = (localStorage.getItem(TOKEN_KEY) || '').split('.')[1]; return p ? String(JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/'))).id || '') : ''; }
  catch (e) { return ''; }
};
const emptyCache = () => ({ ver: 1, uid: '', user: null, settings: null, devices: null, sessions: null });
let cache = emptyCache();
function loadCache(){ const c = readJSON(CACHE_KEY); if (c && c.ver === 1 && c.uid && c.uid === tokenUid()) cache = c; }
function persist(k, v){ cache.uid = tokenUid(); cache[k] = { v: v, ts: Date.now() }; store.set(CACHE_KEY, JSON.stringify(cache)); }
const fresh = k => !!cache[k] && Date.now() - cache[k].ts < TTL[k];
function clearCache(){ cache = emptyCache(); store.del(CACHE_KEY); store.del(AVATAR_KEY); store.del(PINRESET_KEY); store.del(MAILSENT_KEY); }

/* A code that was sent is remembered, so its sheet can come back after the app is closed.
   Same values and same storage key as the dashboard (app.js): the PIN code lives 10 minutes and can be asked for again after 30 seconds. */
const PIN_CODE_LIFE = 10 * 60 * 1000, PIN_RESEND_S = 30;
const MAIL_CODE_LIFE = 24 * 60 * 60 * 1000, MAIL_RESEND_S = 30;
const MAILSENT_KEY = 'sh_email_code';
const sentMemo = (key, life) => ({
  get(){
    const x = readJSON(key);
    const sent = x && (x.sentAt || (x.exp ? x.exp - life : 0));
    if (!x || !sent || (x.uid && x.uid !== tokenUid()) || Date.now() - sent > life) { if (x) store.del(key); return null; }
    return { uid: x.uid, sentAt: sent };
  },
  set(sentAt){ const t = sentAt || Date.now(); store.set(key, JSON.stringify({ uid: tokenUid(), sentAt: t, exp: t + life, email: (S.user && S.user.email) || '' })); },
  clear(){ store.del(key); }
});
const pinReset = sentMemo(PINRESET_KEY, PIN_CODE_LIFE);
const mailSent = sentMemo(MAILSENT_KEY, MAIL_CODE_LIFE);

const API = {
  profile: async () => { const d = await req(EP.me); S.user = d.user; persist('user', S.user); },
  settings: async () => { const x = normSettings((await req(EP.notifSettings)).settings); persist('settings', x); return x; },
  sessions: async () => { const d = await req(EP.sessions); S.sessions = d.sessions || []; persist('sessions', S.sessions); },
  devices: async () => { const d = await req(EP.notifDevices); S.devices = sortDevices(d.devices || []); persist('devices', S.devices); },
  patchSettings: async body => { const x = normSettings((await req(EP.notifSettings, { method:'PATCH', body })).settings); S.settings = x; persist('settings', x); return x; },
  removeDevice: async token => { await req(EP.notifDevices, { method:'DELETE', body:{ token } }, ['Removing device', 'Please wait...']); S.devices = S.devices.filter(d => d.token !== token); persist('devices', S.devices); },
  testPush: o => req(EP.notifTest, { method:'POST', body:{ type:'system', target:o.target, title:o.title, body:o.body } }, ['Sending test', 'Delivering your notification...']),
  updateName: async name => { const d = await req(EP.me, { method:'PATCH', body:{ fullName:name } }, ['Saving changes', 'Updating your profile...']); S.user = d.user; persist('user', S.user); },
  setAvatar: async url => {
    if (url) {
      const d = await req(EP.avatar, { method:'POST', body:{ image:url } }, ['Updating photo', 'This will only take a moment...']);
      S.user.profilePicture = d.profilePicture || '';
      if (S.user.profilePicture && url.length < 600000) store.set(AVATAR_KEY, JSON.stringify({ src: absUrl(S.user.profilePicture), data: url }));   // already on the phone, no download needed
    } else {
      await req(EP.avatar, { method:'DELETE' }, ['Removing photo', 'Please wait...']);
      S.user.profilePicture = ''; store.del(AVATAR_KEY);
    }
    persist('user', S.user);
  },
  changePassword: async (cur, next) => {
    await req(EP.changePassword, { method:'PUT', body:{ currentPassword:cur, newPassword:next, refreshToken: rt() || undefined } }, ['Updating password', 'Securing your account...']);
    API.sessions().catch(() => {});                          // other devices were logged out, refresh the list quietly
  },
  checkPin: pin => req(EP.verifyPin, { method:'POST', body:{ pin } }, ['Checking PIN', 'Please wait...']),
  setPin: async (pin, current) => {
    if (current) await req(EP.changePin, { method:'PUT', body:{ currentPin:current, newPin:pin } }, ['Saving your PIN', 'Please wait...']);
    else await req(EP.setPin, { method:'POST', body:{ pin } }, ['Saving your PIN', 'Please wait...']);
    S.user.transactionPinSet = true; persist('user', S.user);
  },
  sendPinCode: () => req(EP.forgotPin, { method:'POST', body:{} }, ['Sending code', 'Check your email in a moment...']),
  checkPinCode: code => req(EP.pinCodeCheck, { method:'POST', body:{ code } }, ['Checking code', 'Please wait...']),
  resetPin: async (code, pin) => { await req(EP.resetPin, { method:'POST', body:{ code, newPin:pin } }, ['Saving your new PIN', 'Please wait...']); S.user.transactionPinSet = true; persist('user', S.user); },
  resendCode: () => req(EP.resendVerify, { method:'POST', body:{ email:S.user.email } }, ['Sending code', 'Check your inbox shortly...']),
  verifyEmail: async code => { await req(EP.verifyEmail, { method:'POST', body:{ email:S.user.email, code } }, ['Verifying email', 'Checking your code...']); S.user.isVerified = true; persist('user', S.user); },
  revokeSession: async id => { await req(EP.session(id), { method:'DELETE' }, ['Logging out device', 'Please wait...']); S.sessions = S.sessions.filter(x => x.id !== id); persist('sessions', S.sessions); },
  logout: all => req(EP.logout, { method:'POST', body: all ? {} : { refreshToken: rt() } }, all ? ['Logging out everywhere', 'Signing out all devices...'] : ['Logging out', 'See you soon...'])
};

/* ============================================================
   3. TOAST, VIBRATION, SHEETS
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
const tap = () => feedback('tap');

function toast(title, msg, type, ms){
  type = type || 'info'; ms = ms || 3500;
  if (type === 'success') feedback('success'); else if (type === 'error' || type === 'warn') feedback('error');
  const icons = { success:'check', error:'x', info:'info', warn:'warn' };
  const t = el('div', 'toast ' + type);
  t.innerHTML = '<span class="t-i">' + ico(icons[type] || 'info') + '</span><div style="flex:1;min-width:0"><b>' + esc(title) + '</b>' + (msg ? '<span>' + esc(msg) + '</span>' : '') + '</div><i class="bar" style="animation-duration:' + ms + 'ms"></i>';
  const out = () => { if (t.classList.contains('out')) return; t.classList.add('out'); setTimeout(() => t.remove(), 260); };
  t.addEventListener('click', out); $('toasts').appendChild(t); setTimeout(out, ms);
}

let openOv = null;
function sheet(html, opts){
  opts = opts || {};
  closeSheet();
  const ov = el('div', 'ov'), sh = el('div', 'sheet' + (opts.center ? ' center' : ''));
  sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  sh.innerHTML = '<span class="grab"></span>' + (opts.noClose ? '' : '<button class="sheet-x" type="button" aria-label="Close">' + ico('x') + '</button>') + html;
  ov.appendChild(sh); document.body.appendChild(ov); document.body.classList.add('lock');
  fillIcons(sh);
  const ctl = { ov, sh, cleanups: [], locked: false, close(force){ if (ctl.locked && !force) return; ctl.cleanups.forEach(f => f()); ov.remove(); document.body.classList.remove('lock'); if (openOv === ctl) openOv = null; if (opts.onClose) opts.onClose(); } };
  const x = sh.querySelector('.sheet-x'); if (x) x.addEventListener('click', () => ctl.close());
  ov.addEventListener('click', e => { if (e.target === ov && !opts.noClose) ctl.close(); });
  openOv = ctl; return ctl;
}
function closeSheet(){ if (openOv) openOv.close(true); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && openOv && !openOv.locked) openOv.close(); });

function setLoading(btn, on){ btn.disabled = on; btn.classList.toggle('loading', on); }
const btnHtml = (id, label, cls) => '<button type="button" class="btn ' + (cls || 'btn-primary') + '" id="' + id + '"><span class="spinner"></span><span class="lbl">' + label + '</span></button>';

/* confirm sheet: action() runs only after the user agrees; errors show inside the sheet */
function confirmSheet(o){
  return new Promise(resolve => {
    const tone = o.tone === 'brand' ? 't-blue' : 't-red';
    const s = sheet('<div class="big-ico ' + tone + '">' + ico(o.icon || 'warn') + '</div><h3>' + esc(o.title) + '</h3><p class="lead">' + esc(o.text) + '</p>' +
      '<div class="form-err" id="cfErr" role="alert"></div>' + btnHtml('cfYes', esc(o.yes), o.tone === 'brand' ? 'btn-primary' : 'btn-danger') + '<div class="stack" style="margin-top:10px"><button type="button" class="btn btn-ghost" id="cfNo">Cancel</button></div>',
      { center: true, onClose: () => resolve(done) });
    let done = false;
    $('cfNo').addEventListener('click', () => s.close());
    $('cfYes').addEventListener('click', async () => {
      const yes = $('cfYes'); $('cfErr').classList.remove('show');
      setLoading(yes, true); $('cfNo').disabled = true; s.locked = true;
      try { if (o.action) await o.action(); done = true; s.locked = false; s.close(); }
      catch (e) { s.locked = false; setLoading(yes, false); $('cfNo').disabled = false; $('cfErr').textContent = e.message; $('cfErr').classList.add('show'); vibrate(); }
    });
    setTimeout(() => $('cfNo').focus(), 60);
  });
}

/* ---------- digit pad: 4-digit PIN (dots) or 6-digit code (numbers) ---------- */
function digitPad(len, o){
  o = o || {};
  const w = el('div');
  const keys = '123456789'.split('').map(n => '<button type="button" class="key" data-k="' + n + '">' + n + '</button>').join('');
  w.innerHTML = '<div class="dp-boxes' + (len === 6 ? ' six' : '') + '">' + '<span class="dp-box"></span>'.repeat(len) + '</div><div class="dp-err" role="alert"></div>' +
    '<div class="keypad">' + keys + '<button type="button" class="key ic" data-x="side" aria-label="' + (len === 6 ? 'Paste code' : 'Show PIN') + '">' + ico(len === 6 ? 'paste' : 'eye') + '</button>' +
    '<button type="button" class="key" data-k="0">0</button><button type="button" class="key ic" data-x="del" aria-label="Delete">' + ico('backspace') + '</button></div>';
  const row = w.querySelector('.dp-boxes'), boxes = [].slice.call(w.querySelectorAll('.dp-box')), err = w.querySelector('.dp-err');
  let val = '', locked = false, show = false;
  const api = {
    el: w,
    get value(){ return val; },
    paint(){ boxes.forEach((b, i) => { const f = i < val.length; b.classList.toggle('filled', f); b.classList.toggle('dot', f && !(show || len === 6)); b.classList.toggle('active', !locked && i === Math.min(val.length, len - 1)); b.textContent = f && (show || len === 6) ? val[i] : ''; }); },
    error(msg){ err.textContent = msg || ''; row.classList.toggle('err', !!msg); if (msg) { row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); vibrate(); } },
    clear(){ val = ''; api.paint(); },
    lock(b){ locked = b; api.paint(); },
    press(d){ if (locked || val.length >= len) return; api.error(''); val += d; api.paint(); const bx = boxes[val.length - 1]; bx.classList.remove('pop'); void bx.offsetWidth; bx.classList.add('pop'); if (val.length === len && o.onFull) setTimeout(() => o.onFull(val), 200); },
    del(){ if (locked || !val) return; api.error(''); val = val.slice(0, -1); api.paint(); },
    async fill(s){ for (const c of s.slice(0, len)) { api.press(c); await wait(70); } }
  };
  w.addEventListener('click', async e => {
    const b = e.target.closest('.key'); if (!b) return;
    if (b.dataset.k !== undefined) api.press(b.dataset.k);
    else if (b.dataset.x === 'del') api.del();
    else if (len === 6) { const t = await readClipboard(); if (t == null) { toast('Cannot paste here', 'Type the code with the keypad.', 'info'); return; } const d = (t.match(/\d/g) || []).join(''); if (d.length >= 6) { api.clear(); api.fill(d); } else toast('No code found', 'Copy the 6-digit code from your email first.', 'info'); }
    else { show = !show; b.innerHTML = ico(show ? 'eyeoff' : 'eye'); api.paint(); }
  });
  api.paint();
  api.keys = e => { if (/^[0-9]$/.test(e.key)) api.press(e.key); else if (e.key === 'Backspace') api.del(); };
  return api;
}
function bindPad(ctl, pad){ document.addEventListener('keydown', pad.keys); ctl.cleanups.push(() => document.removeEventListener('keydown', pad.keys)); }

/* ============================================================
   4. DRAW THE PAGE
============================================================ */
const U = () => S.user;
const initials = n => { const w = String(n || '?').trim().split(/\s+/); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); };
const TIER = { bronze:'Bronze', silver:'Silver', gold:'Gold', platinum:'Platinum' };

function setAvatar(box, u){                           // initials first, then the photo (from the phone if it was saved)
  box.textContent = initials(u.fullName);
  const id = (box._a = (box._a || 0) + 1), src = absUrl(u.profilePicture);
  if (!src) return;
  const show = url => {
    const im = new Image(); im.alt = '';
    im.onload = () => { if (box._a === id) { box.textContent = ''; box.appendChild(im); } };
    im.src = url;
  };
  const c = readJSON(AVATAR_KEY);
  if (c && c.src === src && c.data) { show(c.data); return; }
  (async () => {
    try {
      const r = await timedFetch(src, {}, 30000);
      if (!r.ok) throw new Error('photo');
      const blob = await r.blob();
      if (blob.type.indexOf('image/') !== 0) throw new Error('photo');
      const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
      if (data.length < 600000) store.set(AVATAR_KEY, JSON.stringify({ src, data }));
      show(data);
    } catch (e) { show(src); }                       // blocked or slow: let the browser load it by itself
  })();
}

function renderHero(first){
  const u = U();
  $('hero').innerHTML = '<div class="hero-top"></div><div class="avatar-wrap"><div class="avatar" id="avatar"></div><button class="cam" id="camBtn" aria-label="Change photo">' + ico('camera') + '</button></div>' +
    '<h2>' + esc(u.fullName) + '</h2><div class="handle">@' + esc(u.username) + '</div>' +
    '<div class="chips"><span class="chip tier-' + u.accountType + '">' + ico('crown') + TIER[u.accountType] + ' account</span>' +
    (u.isVerified ? '<span class="chip ok">' + ico('checkc') + 'Email verified</span>' : '<span class="chip warn">' + ico('warn') + 'Email not verified</span>') + '</div>';
  setAvatar($('avatar'), u);
}

function row(o){                                       // a normal tappable row
  return '<button type="button" class="row ' + (o.cls || '') + '" data-act="' + o.act + '"' + (o.data || '') + '><span class="ico ' + o.tint + '">' + ico(o.icon) + '</span><span class="row-main"><b>' + o.title + '</b>' + (o.sub ? '<small>' + o.sub + '</small>' : '') + '</span><span class="row-end">' + (o.end || ico('chev')) + '</span></button>';
}
function swRow(o){                                     // a switch row (the whole row is the switch)
  return '<div class="row" role="switch" tabindex="0" data-sw="' + o.key + '" aria-checked="' + (o.on ? 'true' : 'false') + '"' + (o.disabled ? ' aria-disabled="true"' : '') + '><span class="ico ' + o.tint + '">' + ico(o.icon) + '</span><span class="row-main"><b>' + o.title + '</b>' + (o.sub ? '<small>' + o.sub + '</small>' : '') + '</span><span class="sw"></span></div>';
}

function renderAccount(){
  const u = U();
  $('accountList').innerHTML =
    row({ act:'edit', tint:'t-blue', icon:'user', title:'Full name', sub:esc(u.fullName), end:ico('pencil') }) +
    row({ act:'copyUser', tint:'t-purple', icon:'at', title:'Username', sub:'@' + esc(u.username), end:ico('copy') }) +
    row({ act:'email', tint:'t-green', icon:'mail', title:'Email', sub:esc(u.email), end:u.isVerified ? '<span class="chip ok">Verified</span>' : '<span class="chip warn">Verify</span>' }) +
    row({ act:'phone', tint:'t-amber', icon:'phone', title:'Phone number', sub:esc(u.phone), end:ico('lock') }) +
    row({ act:'tier', tint:'t-pink', icon:'crown', title:'Account type', sub:'Your prices follow your account type', end:'<span class="chip tier-' + u.accountType + '">' + TIER[u.accountType] + '</span>' }) +
    row({ act:'noop', tint:'t-gray', icon:'clock', title:'Joined since', sub:new Date(u.createdAt).toLocaleDateString('en-GB', { day:'numeric', month:'long', year:'numeric' }), end:'' });
  renderVerify(); renderMenu();
}
function vboxHtml(){
  return U().isVerified ? '' : '<div class="vbox"><div class="top"><span class="vico">' + ico('mail') + '</span><div><b>Verify your email</b><p>Protect your account and be able to recover it if you forget your password.</p></div></div><button type="button" class="btn btn-primary" data-act="email">Verify email</button></div>';
}
function renderVerify(){ ['verifyBox', 'verifyBox2'].forEach(id => { const e = $(id); if (e) e.innerHTML = vboxHtml(); }); }
function renderMenu(){
  const u = U(), s = view.settings, m = $('menuList'), dev = S.sessions.length; if (!m) return;
  const go = (to, tint, icon, title, sub, chip) => row({ act:'go', data:' data-to="' + to + '"', tint, icon, title, sub, end:(chip || '') + ico('chev') });
  m.innerHTML =
    go('account', 't-blue', 'user', 'Account details', 'Name, email and phone') +
    go('security', 't-green', 'shield', 'Security', u.transactionPinSet ? 'Password, PIN and fingerprint' : 'Create your transaction PIN', u.transactionPinSet ? '' : '<span class="chip warn">PIN needed</span>') +
    go('sessions', 't-purple', 'device', 'Devices', dev + ' device' + (dev === 1 ? '' : 's') + ' logged in') +
    go('notifications', 't-amber', 'bell', 'Notifications', s.notifEnabled ? 'On' : 'Off (security alerts stay on)') +
    go('preferences', 't-gray', 'sliders', 'Preferences', 'Dark mode') +
    go('help', 't-pink', 'help', 'Help and support', 'Help Center, contact and rating') +
    go('legal', 't-gray', 'doc', 'Legal', 'Privacy policy and terms of use');
}


function renderSecurity(){
  const u = U();
  let h = row({ act:'password', tint:'t-blue', icon:'lock', title:'Change password', sub:'Use a strong password you do not use elsewhere' }) +
          row({ act:'forgotPwd', tint:'t-blue', icon:'lock', title:'Forgot password', sub:'Reset it from the login page' }) +
          row({ act:'pin', tint:'t-purple', icon:'key', title:u.transactionPinSet ? 'Change transaction PIN' : 'Create transaction PIN', sub:u.transactionPinSet ? '4-digit PIN that confirms your purchases' : 'Required before you can buy' }) +
          (u.transactionPinSet ? row({ act:'forgotPin', tint:'t-purple', icon:'key', title:'Forgot PIN', sub: !u.isVerified ? 'Verify your email first' : pinReset.get() ? 'Code sent. Tap to continue.' : 'We will send a 6-digit code to your email' }) : '');
  if (Bio.available()) {
    h += swRow({ key:'bioLogin', tint:'t-green', icon:'finger', title:'Fingerprint login', sub:'Log in with your fingerprint', on:Bio.enabled('login') }) +
         swRow({ key:'bioBuy', tint:'t-amber', icon:'finger', title:'Fingerprint for purchases', sub:u.transactionPinSet ? 'Confirm purchases without typing your PIN' : 'Create a PIN first', on:Bio.enabled('buy') && u.transactionPinSet, disabled:!u.transactionPinSet });
  }
  $('secBanner').innerHTML = u.isVerified ? '' : '<div class="banner"><span class="ico">' + ico('mail') + '</span><p><b>Verify your email first</b><br>PIN reset codes are sent to your email, so it must be verified.</p><button class="mini" data-act="email">Verify</button></div>';
  $('securityList').innerHTML = h;
  renderMenu();
}

function renderSessions(){
  $('sessionList').innerHTML = S.sessions.map(s =>
    '<div class="row"><span class="ico ' + (s.current ? 't-green' : 't-gray') + '">' + ico(s.kind === 'desktop' ? 'desktop' : 'device') + '</span><span class="row-main"><b>' + esc(s.device) + (s.current ? '<span class="tag">This device</span>' : '') + '</b><small>' + ico('pin') + ' ' + esc(s.place) + ' \u00B7 ' + (s.current ? 'Active now' : ago(s.lastUsedAt)) + '</small></span>' +
    (s.current ? '' : '<button class="rm" data-act="revoke" data-id="' + s.id + '">Log out</button>') + '</div>').join('') ||
    '<div class="row"><span class="row-main"><small>No other devices.</small></span></div>';
  $('logoutAllBtn').hidden = S.sessions.length <= 1;
  renderMenu();
}

/* ---------- notifications ---------- */
const SERVICES = {
  data:{ icon:'wifi', tint:'t-blue', t:'Data', d:'Data bundle purchases' },
  airtime:{ icon:'call', tint:'t-green', t:'Airtime', d:'Airtime top-ups' },
  cable:{ icon:'tv', tint:'t-purple', t:'Cable TV', d:'TV subscriptions' },
  electricity:{ icon:'bulb', tint:'t-amber', t:'Electricity', d:'Meter token purchases' },
  exam:{ icon:'cap', tint:'t-pink', t:'Exam PINs', d:'WAEC, NECO and NABTEB PINs' },
  epin:{ icon:'ticket', tint:'t-blue', t:'Recharge cards', d:'Recharge card PINs' },
  sms:{ icon:'message', tint:'t-green', t:'Bulk SMS', d:'SMS sending updates' },
  wallet:{ icon:'wallet', tint:'t-amber', t:'Wallet', d:'Wallet funding and balance' },
  transactions:{ icon:'swap', tint:'t-blue', t:'Transactions', d:'Receipts and status updates' },
  marketing:{ icon:'tag', tint:'t-pink', t:'Offers and news', d:'Discounts, promos and news' },
  system:{ icon:'shield', tint:'t-purple', t:'Security and system', d:'Login alerts and app updates' }
};
const openGroups = {};
const GROUPS = [['Purchases', ['data', 'airtime', 'cable', 'electricity', 'exam', 'epin', 'sms']], ['Money', ['wallet', 'transactions']], ['Updates', ['marketing']]];

function renderPerm(){
  const b = $('permBanner');
  if (!Push.present()) { b.innerHTML = ''; return; }          // browser: nothing to ask here
  const p = Push.status();
  if (p === 'granted') b.innerHTML = '<div class="banner ok"><span class="ico">' + ico('checkc') + '</span><p><b>Allowed on this phone</b><br>You will get alerts even when the app is closed.</p></div>';
  else if (p === 'blocked') b.innerHTML = '<div class="banner bad"><span class="ico">' + ico('bell') + '</span><p><b>Blocked in phone settings</b><br>Turn them on in Android settings to get alerts.</p><button class="mini" data-act="openSettings">Open settings</button></div>';
  else b.innerHTML = '<div class="banner"><span class="ico">' + ico('bell') + '</span><p><b>Notifications are off on this phone</b><br>Turn them on so you never miss a transaction.</p><button class="mini" data-act="askPerm">Turn on</button></div>';
}
function lockedRow(o){                                   // a switch that is ON and cannot be changed
  return '<div class="row locked" role="switch" tabindex="0" data-locked="' + o.key + '" aria-checked="true" aria-readonly="true"><span class="ico ' + o.tint + '">' + ico(o.icon) + '</span><span class="row-main"><b>' + o.title + '</b><small>' + o.sub + '</small></span><span class="row-end">' + ico('lock') + '</span></div>';
}
function renderNotifs(){
  const s = view.settings, on = s.notifEnabled;
  $('notifMain').innerHTML =
    swRow({ key:'n:notifEnabled', tint:'t-blue', icon:'bell', title:'Push notifications', sub:'Master switch. Security alerts always stay on.', on:s.notifEnabled }) +
    '<div class="' + (on ? '' : 'dim') + '">' +
    swRow({ key:'n:notifAppEnabled', tint:'t-green', icon:'device', title:'On the SubHub app', sub:'Notifications on your phone', on:s.notifAppEnabled }) +
    swRow({ key:'n:notifWebEnabled', tint:'t-purple', icon:'globe', title:'On the website', sub:'Notifications in your browser', on:s.notifWebEnabled }) + '</div>';
  $('notifGroups').innerHTML = GROUPS.map(g => {
    const n = g[1].filter(k => s.notifPrefs[k]).length;
    return '<div class="card acc ' + (openGroups[g[0]] ? 'open ' : '') + (on ? '' : 'dim') + '" style="margin-top:12px"><button type="button" class="acc-h" data-acc="' + g[0] + '" aria-expanded="' + !!openGroups[g[0]] + '"><span class="row-main"><b>' + g[0] + '</b><small>' + n + ' of ' + g[1].length + ' on</small></span>' + ico('chev') + '</button><div class="acc-b">' +
      g[1].map(k => swRow({ key:'p:' + k, tint:SERVICES[k].tint, icon:SERVICES[k].icon, title:SERVICES[k].t, sub:SERVICES[k].d, on:s.notifPrefs[k] })).join('') + '</div></div>';
  }).join('') +
    '<div class="card" style="margin-top:12px"><div class="group-title">Always on</div>' + lockedRow({ key:'system', tint:'t-purple', icon:'shield', title:'Security and system', sub:'Login alerts and important app updates' }) + '</div>' +
    '<p class="note">Security alerts keep your account safe, so they cannot be turned off.' + (on ? '' : ' Turn on push notifications to choose the others.') + '</p>';
  renderMenu();
}
function renderDevices(){
  const mine = Push.token();
  $('notifDevices').innerHTML =
    '<button type="button" class="row" data-act="testPush"><span class="ico t-green">' + ico('send') + '</span><span class="row-main"><b>Send a test notification</b><small>Choose where it goes and what it says</small></span><span class="row-end">' + ico('chev') + '</span></button>' +
    '<div class="group-title">Devices receiving notifications</div>' +
    (S.devices.map(d => {
      const me = !!mine && d.token === mine, web = d.platform === 'web';
      return '<div class="row"><span class="ico ' + (me ? 't-green' : 't-gray') + '">' + ico(web ? 'desktop' : 'device') + '</span><span class="row-main"><b>' + esc(d.label || (web ? 'Web browser' : 'Phone')) + (me ? '<span class="tag">This phone</span>' : '') + '</b><small>' + (web ? 'Browser' : d.platform === 'ios' ? 'iPhone app' : 'Android app') + ' \u00B7 ' + (me ? 'Active now' : ago(stamp(d.lastSeenAt))) + '</small></span><button class="rm" data-act="rmDevice" data-t="' + esc(d.token) + '">Remove</button></div>';
    }).join('') || '<div class="row"><span class="row-main"><small>No devices yet.</small></span></div>');
}

function renderPrefs(){
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  $('prefList').innerHTML = swRow({ key:'dark', tint:'t-gray', icon:'moon', title:'Dark mode', sub:'Easier on the eyes at night', on:dark });
}
const linkRow = (href, tint, icon, t, sub, blank) => '<a class="row" href="' + href + '"' + (blank ? ' target="_blank" rel="noopener"' : '') + ' style="text-decoration:none;color:inherit"><span class="ico ' + tint + '">' + ico(icon) + '</span><span class="row-main"><b>' + t + '</b><small>' + sub + '</small></span><span class="row-end">' + ico('chev') + '</span></a>';
function renderHelp(){
  const PLAY = 'https://play.google.com/store/apps/details?id=ng.subhub';
  $('helpList').innerHTML =
    linkRow(URLS.help, 't-pink', 'help', 'Help Center', 'Guides and answers to common questions', false) +
    linkRow(URLS.blog, 't-blue', 'blog', 'Blog', 'Tips, guides and news from SubHub', true) +
    linkRow('https://wa.me/2347040495661', 't-green', 'message', 'Contact support', 'Chat with us on WhatsApp', true) +
    linkRow('mailto:support@subhub.ng', 't-blue', 'mail', 'Email us', 'support@subhub.ng', false) +
    linkRow(PLAY, 't-purple', 'refresh', 'Check for update', 'Open SubHub on Google Play', true) +
    linkRow(PLAY, 't-amber', 'star', 'Rate us', 'Leave a review on Google Play', true);
  $('legalList').innerHTML =
    linkRow(URLS.privacy, 't-gray', 'doc', 'Privacy policy', 'How we handle your data', false) +
    linkRow(URLS.terms, 't-gray', 'doc', 'Terms of use', 'Rules for using SubHub', false);
  $('verLine').textContent = 'SubHub ' + APP_VERSION + ' \u00B7 by Earncial Global';
}

/* ---------- "Also from SubHub" carousel ---------- */
/* To use a real logo, add  logo:'/img/studio.png'  to a card below. */
/*const PROMOS = [
  { cls:'p-studio', icon:'store', tag:'SubHub Studio', title:'Start your own VTU business',
    text:'Want to start a VTU data selling business without building your own website or app? SubHub Studio is for you. Get a white-label website with your full brand, and start today on a free plan.',
    btn:'Start for free', url:'https://studio.subhub.ng' },
  { cls:'p-dev', icon:'code', tag:'SubHub Developer', title:'Power your app with SubHub',
    text:'Want SubHub to power your website or app? Use our developer platform to add data, airtime, cable and electricity purchases.',
    btn:'Explore developer platform', url:'https://developer.subhub.ng' }
];
let promoTimer, promoPaused = false, promoVisible = true;
function renderPromo(){
  const box = $('promo'); if (!box) return;
  box.innerHTML = '<div class="promo-track" id="promoTrack">' + PROMOS.map(p =>
    '<div class="promo ' + p.cls + '"><div class="promo-head"><span class="promo-logo">' + (p.logo ? '<img src="' + esc(p.logo) + '" alt="">' : ico(p.icon)) + '</span><div><div class="promo-tag">' + esc(p.tag) + '</div><h3>' + esc(p.title) + '</h3></div></div><p>' + esc(p.text) + '</p><a class="promo-btn" href="' + p.url + '" target="_blank" rel="noopener">' + esc(p.btn) + ico('chev') + '</a></div>').join('') +
    '</div><div class="promo-dots" id="promoDots">' + PROMOS.map((p, i) => '<button type="button" data-i="' + i + '" aria-label="Card ' + (i + 1) + '"></button>').join('') + '</div>';
  const tr = $('promoTrack'), dots = [].slice.call($('promoDots').children);
  const idx = () => Math.max(0, Math.min(PROMOS.length - 1, Math.round(tr.scrollLeft / (tr.clientWidth + 12))));
  const mark = () => dots.forEach((d, i) => d.classList.toggle('on', i === idx()));
  const go = i => {                                        // moves only the card strip, never the page
    const left = i * (tr.clientWidth + 12);
    if (tr.scrollTo) { try { tr.scrollTo({ left: left, behavior: 'smooth' }); return; } catch (e) {} }
    tr.scrollLeft = left;                                   // old phone: no smooth scrolling
  };
  tr.addEventListener('scroll', mark, { passive:true });
  tr.addEventListener('pointerdown', () => { promoPaused = true; });
  tr.addEventListener('pointerup', () => setTimeout(() => { promoPaused = false; }, 4000));
  tr.addEventListener('pointercancel', () => { promoPaused = false; });
  dots.forEach(d => d.addEventListener('click', () => go(+d.dataset.i)));
  if ('IntersectionObserver' in window) new IntersectionObserver(en => { promoVisible = en[0].isIntersecting; }, { threshold:.6 }).observe(box);
  clearInterval(promoTimer);
  promoTimer = setInterval(() => { if (cur !== 'main' || document.hidden || promoPaused || !promoVisible) return; go((idx() + 1) % PROMOS.length); }, 6000);
  mark();
}*/

function renderAll(first){
  renderHero(first); renderAccount(); renderSecurity(); renderSessions();
  renderPerm(); renderNotifs(); renderDevices(); renderPrefs(); renderHelp(); //renderPromo();
  fillIcons($('app'));
}

/* ============================================================
   5. SWITCHES (notifications save by themselves)
============================================================ */
let pending = {}, saveTimer = null, lastGood = clone(S.settings);
function pill(state, text){ const p = $('savePill'); p.className = 'save-pill show ' + state; p.innerHTML = (state === 'saving' ? '<i class="mini-spin"></i>' : state === 'saved' ? ico('check') : ico('warn')) + text; }
function queueSave(patch){
  if (patch.notifPrefs) { pending.notifPrefs = Object.assign(pending.notifPrefs || {}, patch.notifPrefs); delete patch.notifPrefs; }
  Object.assign(pending, patch);
  pill('saving', 'Saving...'); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 450);
}
async function flush(){
  const body = pending; pending = {};
  try { const s = await API.patchSettings(body); lastGood = clone(s); pill('saved', 'Saved'); setTimeout(() => $('savePill').classList.remove('show'), 1800); }
  catch (e) { view.settings = clone(lastGood); renderNotifs(); fillIcons($('notifMain')); pill('error', 'Not saved'); toast('Could not save', e.message, 'error'); }
}
function setSwitch(r, on){ r.setAttribute('aria-checked', on ? 'true' : 'false'); }

async function onSwitch(r){
  if (r.getAttribute('aria-disabled') === 'true' || r.classList.contains('busy')) return;
  const key = r.dataset.sw, next = r.getAttribute('aria-checked') !== 'true';
  tap();
  if (key === 'dark') { applyTheme(next); return; }
  if (key.indexOf('n:') === 0 || key.indexOf('p:') === 0) {
    const k = key.slice(2);
    if (key[0] === 'n') { view.settings[k] = next; queueSave({ [k]: next }); }
    else { view.settings.notifPrefs[k] = next; queueSave({ notifPrefs: { [k]: next } }); }
    setSwitch(r, next);
    if (key === 'n:notifEnabled') { renderNotifs(); fillIcons($('notifMain')); if (next && Push.present() && Push.status() !== 'granted') toast('Almost there', 'Allow notifications on this phone to receive them.', 'info'); }
    return;
  }
  if (key === 'bioLogin') {
    r.classList.add('busy');
    if (next) {
      const res = await Bio.enable('login');
      if (!res.ok) { r.classList.remove('busy'); toast('Fingerprint not turned on', res.message || 'Please try again.', 'warn'); return; }
    } else Bio.disable('login');
    setSwitch(r, next);
    toast(next ? 'Fingerprint login is on' : 'Fingerprint login is off', next ? 'Use your fingerprint next time you open the app.' : '', next ? 'success' : 'info');
    r.classList.remove('busy'); return;
  }
  if (key === 'bioBuy') {
    r.classList.add('busy');
    if (next) {
      const pin = await askPin('Confirm your PIN', 'Enter your transaction PIN to turn on fingerprint for purchases.');
      if (!pin) { r.classList.remove('busy'); return; }
      const res = await Bio.enable('buy', pin);
      if (!res.ok) { r.classList.remove('busy'); toast('Fingerprint not turned on', res.message || 'Please try again.', 'warn'); return; }
    } else Bio.disable('buy');
    setSwitch(r, next);
    toast(next ? 'Fingerprint for purchases is on' : 'Fingerprint for purchases is off', next ? 'Your PIN stays safe on this phone.' : '', next ? 'success' : 'info');
    r.classList.remove('busy');
  }
}

/* ask for the PIN (used before turning on fingerprint for purchases) */
function askPin(title, text){
  return new Promise(resolve => {
    let res = null;
    const s = sheet('<h3>' + esc(title) + '</h3><p class="lead">' + esc(text) + '</p><div id="apPad"></div>', { onClose: () => resolve(res) });
    const pad = digitPad(4, { onFull: async v => {
      pad.lock(true);
      try { await API.checkPin(v); res = v; s.close(); }
      catch (e) { pad.error(e.message); await wait(600); pad.clear(); pad.lock(false); }
    } });
    $('apPad').appendChild(pad.el); bindPad(s, pad);
  });
}

/* ============================================================
   6. FLOWS (each one is a bottom sheet)
============================================================ */
function editName(){
  const s = sheet('<h3>Edit profile</h3><p class="lead">This is the name shown on your receipts.</p>' +
    '<div class="field"><label for="enName">Full name</label><div class="input-wrap">' + ico('user') + '<input class="input" id="enName" value="' + esc(U().fullName) + '" autocomplete="name"></div></div><div class="err" id="enErr"></div>' + btnHtml('enSave', 'Save changes'));
  const inp = $('enName'); setTimeout(() => { inp.focus(); inp.select(); }, 150);
  const go = async () => {
    const v = inp.value.trim().replace(/\s+/g, ' '), w = v.split(' ');
    const bad = !/^[A-Za-z\s]+$/.test(v) ? 'Only letters and spaces are allowed.' : (w.length < 2 || w.length > 3) ? 'Enter 2 or 3 names (e.g. Abdulmalik Ahmad).' : w.some(x => x.length < 2) ? 'Each name must be at least 2 letters.' : '';
    if (bad) { inp.classList.add('invalid'); $('enErr').textContent = bad; $('enErr').classList.add('show'); vibrate(); return; }
    if (v === U().fullName) { s.close(); return; }
    setLoading($('enSave'), true); s.locked = true;
    try { await API.updateName(v); s.locked = false; s.close(); renderHero(false); renderAccount(); renderHelp(); fillIcons($('app')); toast('Profile updated', 'Your name was saved.', 'success'); }
    catch (e) { s.locked = false; setLoading($('enSave'), false); $('enErr').textContent = e.message; $('enErr').classList.add('show'); vibrate(); }
  };
  $('enSave').addEventListener('click', go); inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  inp.addEventListener('input', () => { inp.classList.remove('invalid'); $('enErr').classList.remove('show'); });
}

function photoSheet(){
  const has = !!U().profilePicture;
  const s = sheet('<h3>Profile photo</h3><p class="lead">A clear photo helps us keep your account yours.</p>' +
    '<button type="button" class="opt" id="phPick"><span class="ico t-blue">' + ico('camera') + '</span>Choose a photo</button>' +
    (has ? '<button type="button" class="opt" id="phDel"><span class="ico t-red">' + ico('trash') + '</span>Remove photo</button>' : ''));
  $('phPick').addEventListener('click', () => { s.close(); $('fileInput').click(); });
  if (has) $('phDel').addEventListener('click', async () => { s.close(); try { await API.setAvatar(''); renderHero(false); fillIcons($('hero')); toast('Photo removed', '', 'info'); } catch (e) { toast('Could not remove', e.message, 'error'); } });
}
$('fileInput').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  if (!/^image\//.test(f.type)) return toast('Not a photo', 'Please choose an image file.', 'error');
  if (f.size > 8 * 1024 * 1024) return toast('Photo is too big', 'Choose a photo under 8 MB.', 'error');
  const rd = new FileReader();
  rd.onload = () => {
    const im = new Image();
    im.onload = async () => {
      const c = document.createElement('canvas'), n = 256; c.width = c.height = n;
      const m = Math.min(im.width, im.height), sx = (im.width - m) / 2, sy = (im.height - m) / 2;
      c.getContext('2d').drawImage(im, sx, sy, m, m, 0, 0, n, n);
      const url = c.toDataURL('image/jpeg', .85);
      $('avatar').style.opacity = .5;
      try { await API.setAvatar(url); renderHero(false); fillIcons($('hero')); toast('Photo updated', 'Looking good!', 'success'); }
      catch (x) { $('avatar').style.opacity = 1; toast('Could not upload', x.message, 'error'); }
    };
    im.onerror = () => toast('Not a photo', 'That file could not be opened.', 'error'); im.src = rd.result;
  };
  rd.readAsDataURL(f);
});

function strengthOf(pw){ let s = 0; if (pw.length >= 8) s++; if (/[A-Z]/.test(pw)) s++; if (/[0-9]/.test(pw)) s++; if (/[^A-Za-z0-9]/.test(pw)) s++; return s; }
function pwField(id, label, ph, ac){ return '<div class="field"><label for="' + id + '">' + label + '</label><div class="input-wrap">' + ico('lock') + '<input class="input" type="password" id="' + id + '" placeholder="' + ph + '" autocomplete="' + ac + '"><button type="button" class="eye" data-eye="' + id + '" aria-label="Show password">' + ico('eye') + '</button></div></div>'; }
function changePassword(){
  const s = sheet('<h3>Change password</h3><p class="lead">You will stay logged in on this phone.</p>' + pwField('cpOld', 'Current password', 'Enter current password', 'current-password') +
    pwField('cpNew', 'New password', 'Min. 8 characters', 'new-password') + '<div class="strength" id="cpBar"><span></span><span></span><span></span><span></span></div><div class="strength-lbl" id="cpLbl"></div>' +
    '<div style="height:10px"></div>' + pwField('cpNew2', 'Re-enter new password', 'Re-enter new password', 'new-password') + '<div class="form-err" id="cpErr" role="alert"></div>' + btnHtml('cpSave', 'Update password') + '<button type="button" class="linkbtn mut" id="cpForgot">Forgot your current password?</button>');
  s.sh.querySelectorAll('[data-eye]').forEach(b => b.addEventListener('click', () => { const i = $(b.dataset.eye), h = i.type === 'password'; i.type = h ? 'text' : 'password'; b.innerHTML = ico(h ? 'eyeoff' : 'eye'); }));
  $('cpNew').addEventListener('input', () => { const sc = $('cpNew').value ? strengthOf($('cpNew').value) : 0; $('cpBar').className = 'strength' + (sc ? ' s' + sc : ''); $('cpLbl').textContent = ['', 'Weak', 'Fair', 'Good', 'Strong'][sc]; });
  const showErr = m => { $('cpErr').textContent = m; $('cpErr').classList.add('show'); vibrate(); };
  $('cpForgot').addEventListener('click', () => { s.close(); goTo(URLS.root); });
  $('cpSave').addEventListener('click', async () => {
    $('cpErr').classList.remove('show');
    const a = $('cpOld').value, b = $('cpNew').value, c = $('cpNew2').value;
    if (!a) return showErr('Enter your current password.');
    if (b.length < 8) return showErr('New password must be at least 8 characters.');
    if (b.length > 72) return showErr('Password must be 72 characters or less.');
    if (strengthOf(b) < 2) return showErr('Too weak. Add a capital letter, number or symbol.');
    if (b !== c) return showErr('The new passwords do not match.');
    setLoading($('cpSave'), true); s.locked = true;
    try { await API.changePassword(a, b); s.locked = false; s.close(); toast('Password changed', 'Use your new password next time you log in.', 'success'); }
    catch (e) { s.locked = false; setLoading($('cpSave'), false); showErr(e.message); }
  });
}

/* transaction PIN: current -> new -> confirm (create: new -> confirm) */
function changePin(){
  const has = U().transactionPinSet;
  const order = has ? ['cur', 'new', 'conf'] : ['new', 'conf'];
  let at = 0, cur = '', first = '';
  const TXT = { cur:['Enter your current PIN', 'Confirm it is you before changing your PIN.'], new:[has ? 'Choose a new PIN' : 'Create your PIN', 'This 4-digit PIN confirms every purchase on SubHub.'], conf:['Confirm your PIN', 'Enter the same PIN again.'] };
  const s = sheet('<div class="steps" id="pnSteps">' + order.map((x, i) => '<span class="' + (i === 0 ? 'on' : '') + '"></span>').join('') + '</div><h3 id="pnT"></h3><p class="lead" id="pnS"></p><div id="pnPad"></div>' + '<button type="button" class="linkbtn mut" id="pnForgot" ' + (has ? '' : 'hidden') + '>Forgot PIN?</button>');
  const weak = p => /^(\d)\1{3}$/.test(p) || '0123456789'.indexOf(p) >= 0 || '9876543210'.indexOf(p) >= 0;
  const pad = digitPad(4, { onFull: async v => {
    const step = order[at];
    pad.lock(true);
    if (step === 'cur') {
      try { await API.checkPin(v); cur = v; next(); } catch (e) { pad.error(e.message); await wait(650); pad.clear(); pad.lock(false); }
    } else if (step === 'new') {
      if (weak(v)) { pad.error('Choose a less obvious PIN (not 0000, 1111 or 1234).'); await wait(650); pad.clear(); pad.lock(false); return; }
      if (cur && v === cur) { pad.error('Your new PIN must be different from the old one.'); await wait(650); pad.clear(); pad.lock(false); return; }
      first = v; next();
    } else {
      if (v !== first) { pad.error('PINs do not match. Try again.'); await wait(650); pad.clear(); pad.lock(false); return; }
      s.locked = true;
      try { await API.setPin(v, cur); if (has) pinChanged(); s.locked = false; s.close(); renderSecurity(); fillIcons($('securityList')); toast(has ? 'PIN changed' : 'PIN created', 'Your new PIN is ready to use.', 'success'); }
      catch (e) { s.locked = false; pad.error(e.message); await wait(650); pad.clear(); pad.lock(false); }
    }
  } });
  function show(){ const k = order[at]; $('pnT').textContent = TXT[k][0]; $('pnS').textContent = TXT[k][1]; [].forEach.call($('pnSteps').children, (d, i) => d.classList.toggle('on', i === at)); pad.clear(); pad.lock(false); }
  function next(){ at++; show(); }
  $('pnPad').appendChild(pad.el); bindPad(s, pad); show();
  if (has) $('pnForgot').addEventListener('click', () => { s.close(); forgotPin(); });
}

/* "Resend code in 3:00" line shared by the two code sheets. resendS = how long before a new code may be asked for. */
function makeCooldown(res, isClosed, send, resendS){
  let timer = null;
  const fmt = n => Math.floor(n / 60) + ':' + pad2(n % 60);
  const cd = {
    stop(){ clearInterval(timer); },
    start(secs){
      let cool = secs; clearInterval(timer);
      const t = () => {
        if (isClosed()) { clearInterval(timer); return; }
        if (cool > 0) { res.textContent = 'You can ask for a new code in ' + fmt(cool); cool--; return; }
        clearInterval(timer);
        res.innerHTML = 'Did not get it? <button type="button" class="linkbtn" style="display:inline;margin:0" id="rsAgain">Resend code</button>';
        $('rsAgain').addEventListener('click', async () => {
          res.textContent = 'Sending...';
          try { await send(); toast('Code sent', 'Check your inbox and spam folder.', 'success'); cd.start(resendS); }
          catch (e) {
            const waitIt = e.status === 429 && e.retryAfter && e.retryAfter <= resendS;
            toast(e.status === 429 ? 'Please wait' : 'Could not send', e.message, e.status === 429 ? 'info' : 'error');
            cd.start(waitIt ? e.retryAfter : 0);
          }
        });
      };
      timer = setInterval(t, 1000); t();
    }
  };
  return cd;
}

/* the PIN reset code goes to the email, so the email must be verified first */
function needVerify(){
  const s = sheet('<div class="big-ico t-amber">' + ico('mail') + '</div><h3>Verify your email first</h3><p class="lead">We send the PIN reset code to your email, so it must be verified before you can reset your PIN.</p>' +
    '<button type="button" class="btn btn-primary" id="nvGo">Verify email</button><div class="stack" style="margin-top:10px"><button type="button" class="btn btn-ghost" id="nvNo">Not now</button></div>', { center: true });
  $('nvGo').addEventListener('click', () => { s.close(); verifyEmail(); });
  $('nvNo').addEventListener('click', () => s.close());
}
/* fingerprint for purchases keeps a copy of the PIN on the phone: after the PIN changes it must be turned off */
function pinChanged(){
  if (Bio.available() && Bio.enabled('buy')) {
    Bio.disable('buy');
    setTimeout(() => toast('Fingerprint for purchases is off', 'Your PIN changed. Turn it on again to use the new PIN.', 'info', 5000), 700);
  }
}

/* forgot PIN: 6-digit code from email (type or paste) -> new PIN -> confirm PIN -> backend.
   Once a code is sent, this sheet comes back by itself when the page loads (even after the app was closed)
   until the PIN is reset, the code runs out (15 minutes), or the person taps "Cancel this reset". */
async function forgotPin(){
  if (!U().isVerified) {                                  // the saved profile may be old: ask the server once before saying no
    const hide = showProc('Please wait', 'Checking your account...');
    try { await API.profile(); } catch (e) {} finally { hide(); }
    if (!U().isVerified) return needVerify();
    renderHero(false); renderAccount(); renderSecurity(); fillIcons($('app'));
  }
  const pending = pinReset.get();
  let step = 'code', code = '', first = '', pad = null, closed = false;
  const TXT = {
    code:['Enter the code', 'We sent a 6-digit code to <b>' + esc(U().email) + '</b>. It works for ' + Math.round(PIN_CODE_LIFE / 60000) + ' minutes.'],
    new:['Create a new PIN', 'Choose a new 4-digit PIN for your purchases.'],
    conf:['Confirm your PIN', 'Enter the same PIN again.']
  };
  const ORDER = ['code', 'new', 'conf'];
  const s = sheet('<div class="steps" id="fpSteps"><span class="on"></span><span></span><span></span></div><h3 id="fpT"></h3><p class="lead" id="fpS"></p><div id="fpPad"></div><div class="lead" id="fpRes" style="text-align:center;margin:4px 0 0"></div><button type="button" class="linkbtn mut" id="fpCancel">Cancel this reset</button>',
    { onClose: () => { closed = true; cd.stop(); renderSecurity(); fillIcons($('securityList')); } });
  const res = $('fpRes');
  const sendCode = async () => { const r = await API.sendPinCode(); pinReset.set(); return r; };
  const cd = makeCooldown(res, () => closed, sendCode, PIN_RESEND_S);
  $('fpCancel').addEventListener('click', () => { pinReset.clear(); s.close(); toast('Reset cancelled', 'You can start again any time.', 'info'); });
  const weak = p => /^(\d)\1{3}$/.test(p) || '0123456789'.indexOf(p) >= 0 || '9876543210'.indexOf(p) >= 0;
  const bad = async msg => { pad.error(msg); await wait(650); pad.clear(); pad.lock(false); };
  function show(){
    $('fpT').textContent = TXT[step][0]; $('fpS').innerHTML = TXT[step][1];
    [].forEach.call($('fpSteps').children, (d, i) => d.classList.toggle('on', i === ORDER.indexOf(step)));
    res.hidden = step !== 'code'; $('fpCancel').hidden = step !== 'code';
  }
  function mount(len, onFull){
    if (pad) document.removeEventListener('keydown', pad.keys);
    $('fpPad').innerHTML = ''; pad = digitPad(len, { onFull }); $('fpPad').appendChild(pad.el); bindPad(s, pad);
  }
  function codeStep(){
    step = 'code'; code = ''; first = ''; show();
    mount(6, async v => {
      pad.lock(true);
      try { await API.checkPinCode(v); code = v; cd.stop(); step = 'new'; show(); mount(4, onNew); }
      catch (e) { bad(e.message); }
    });
  }
  async function onNew(v){
    pad.lock(true);
    if (weak(v)) return bad('Choose a less obvious PIN (not 0000, 1111 or 1234).');
    first = v; step = 'conf'; show(); mount(4, onConf);
  }
  async function onConf(v){
    pad.lock(true);
    if (v !== first) return bad('PINs do not match. Try again.');
    s.locked = true;
    try { await API.resetPin(code, v); pinReset.clear(); pinChanged(); s.locked = false; s.close(); toast('PIN reset', 'Your new PIN is ready to use.', 'success'); }
    catch (e) { s.locked = false; toast('Could not reset PIN', e.message, 'error'); codeStep(); cd.start(0); }
  }
  codeStep();
  if (pending) {                                         // a code is already on its way: do not send another
    toast('Continue your reset', 'Enter the code we sent to your email.', 'info');
    cd.start(Math.max(0, Math.ceil(PIN_RESEND_S - (Date.now() - pending.sentAt) / 1000)));
  } else {
    API.sendPinCode().then(() => { pinReset.set(); if (closed) return; toast('Code sent', 'Check your email for the 6-digit code.', 'success'); cd.start(PIN_RESEND_S); })
      .catch(e => {
        if (e.status === 429 && e.retryAfter && e.retryAfter <= PIN_RESEND_S) {
          pinReset.set(Date.now() - (PIN_RESEND_S - e.retryAfter) * 1000);          // a code was sent a little while ago
          if (closed) return;
          toast('Check your email', 'A code was sent a little while ago. Use it, or resend when the timer ends.', 'info'); cd.start(e.retryAfter);
        } else if (!closed) { s.close(); toast('Could not send code', e.message, 'error'); }
      });
  }
}

/* email verification: a code is emailed when this opens, unless one was sent a moment ago */
function verifyEmail(){
  if (U().isVerified) return toast('Email verified', 'To change your email, contact support.', 'info');
  const pending = mailSent.get();
  let closed = false;
  const s = sheet('<div class="big-ico t-amber" style="margin-bottom:10px">' + ico('mail') + '</div><h3 style="padding:0">Enter the code</h3><p class="lead" style="margin-bottom:6px">We sent a 6-digit code to <b>' + esc(U().email) + '</b>.</p><div id="veBox"></div><div class="lead" id="veRes" style="text-align:center;margin:4px 0 0"></div>',
    { center: true, onClose: () => { closed = true; cd.stop(); } });
  const sendMail = async () => { const r = await API.resendCode(); mailSent.set(); return r; };
  const cd = makeCooldown($('veRes'), () => closed, sendMail, MAIL_RESEND_S);
  const pad = digitPad(6, { onFull: async v => {
    pad.lock(true);
    try { await API.verifyEmail(v); mailSent.clear(); s.close(); renderHero(false); renderAccount(); renderSecurity(); fillIcons($('app')); toast('Email verified', 'Thank you! Your account is safer now.', 'success'); }
    catch (e) { pad.error(e.message); await wait(650); pad.clear(); pad.lock(false); }
  } });
  $('veBox').appendChild(pad.el); bindPad(s, pad);
  if (pending) {
    toast('Code already sent', 'Check your email, or resend when the timer ends.', 'info');
    cd.start(Math.max(0, Math.ceil(MAIL_RESEND_S - (Date.now() - pending.sentAt) / 1000)));
  } else {
    API.resendCode().then(() => { mailSent.set(); if (closed) return; toast('Code sent', 'Check your inbox and spam folder.', 'success'); cd.start(MAIL_RESEND_S); })
      .catch(e => {
        if (e.status === 429 && e.retryAfter && e.retryAfter <= MAIL_RESEND_S) {
          mailSent.set(Date.now() - (MAIL_RESEND_S - e.retryAfter) * 1000);
          if (closed) return;
          toast('Check your email', 'A code was sent a moment ago.', 'info'); cd.start(e.retryAfter);
        } else if (!closed) { s.close(); toast('Could not send code', e.message, 'error'); }
      });
  }
}

function askPerm(){ Push.openSettings(); }

let lastTest = { target:'', title:'SubHub', body:'Test notification: your alerts are working' };
const deliveredCount = d => {                              // how many devices took it, if the server says
  const x = d && d.result; if (!x || typeof x !== 'object') return null;
  for (const k of ['sent', 'successCount', 'success', 'delivered', 'ok']) if (typeof x[k] === 'number') return x[k];
  return null;
};
function testPush(){
  const NONE = {
    app:'No phone is registered for notifications yet. Open the SubHub app, allow notifications and try again.',
    web:'No browser is registered for notifications yet.',
    both:'No device is registered for notifications yet. Open the SubHub app and allow notifications.'
  };
  const matching = t => S.devices.filter(d => t === 'both' || (t === 'web' ? d.platform === 'web' : d.platform !== 'web'));
  let target = lastTest.target || (Push.present() ? 'app' : 'web');
  const opts = [['app', 'Phone app'], ['web', 'Website'], ['both', 'Both']];
  const s = sheet('<h3>Send a test notification</h3><p class="lead">Check that alerts reach your devices. You choose where it goes and what it says.</p>' +
    '<div class="field"><label>Send to</label><div class="seg" id="tsSeg">' + opts.map(o => '<button type="button" data-v="' + o[0] + '" class="' + (target === o[0] ? 'on' : '') + '">' + o[1] + '</button>').join('') + '</div></div>' +
    '<div class="field"><label for="tsTitle">Title</label><input class="input plain" id="tsTitle" maxlength="100" autocomplete="off"></div>' +
    '<div class="field"><label for="tsBody">Message</label><textarea class="input plain" id="tsBody" maxlength="300" rows="3"></textarea></div>' +
    '<div class="form-err" id="tsNone" role="alert"></div><div class="form-err" id="tsErr" role="alert"></div>' + btnHtml('tsGo', 'Send test'));
  $('tsTitle').value = lastTest.title; $('tsBody').value = lastTest.body;
  const check = () => {                                    // no device for this choice: say so, send nothing
    if (!$('tsGo')) return;
    const none = !matching(target).length;
    $('tsNone').textContent = none ? NONE[target] : ''; $('tsNone').classList.toggle('show', none); $('tsGo').disabled = none;
  };
  check();
  API.devices().then(() => { renderDevices(); fillIcons($('notifDevices')); check(); }).catch(() => {});   // make sure the list is current
  $('tsSeg').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    target = b.dataset.v; $('tsSeg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('tsErr').classList.remove('show'); check();
  });
  const showErr = m => { $('tsErr').textContent = m; $('tsErr').classList.add('show'); vibrate(); };
  $('tsGo').addEventListener('click', async () => {
    $('tsErr').classList.remove('show');
    const st = view.settings, title = $('tsTitle').value.trim() || 'SubHub', body = $('tsBody').value.trim() || 'Test notification: your alerts are working';
    if (!matching(target).length) return check();
    if (!st.notifEnabled) return showErr('Push notifications are turned off. Turn them on first.');
    if (target === 'app' && !st.notifAppEnabled) return showErr('Notifications on the SubHub app are turned off.');
    if (target === 'web' && !st.notifWebEnabled) return showErr('Notifications on the website are turned off.');
    if ((target === 'app' || target === 'both') && Push.present() && Push.status() !== 'granted') return showErr('Allow notifications on this phone first.');
    setLoading($('tsGo'), true); s.locked = true;
    try {
      const d = await API.testPush({ target, title, body });
      lastTest = { target, title, body };
      s.locked = false;
      const n = deliveredCount(d);
      if (n === 0) { setLoading($('tsGo'), false); return showErr('Nothing was delivered. The device did not accept it. Check that notifications are allowed on that phone, then try again.'); }
      s.close(); toast('Test sent', n ? n + ' device' + (n === 1 ? '' : 's') + ' will get it in a few seconds.' : 'It should arrive in a few seconds.', 'success');
    } catch (e) { s.locked = false; setLoading($('tsGo'), false); showErr(e.message); }
  });
}

function endLocal(){
  sessionEnded = true; clearCache();
  try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(REFRESH_KEY); } catch (e) {}
  goLogin();
}
async function pushUnlink(){ try { if (window.SubHubPush && window.SubHubPush.unlink) await window.SubHubPush.unlink(); } catch (e) {} }
function logoutAll(){
  confirmSheet({ icon:'logout', title:'Log out from all devices?', text:'You will be signed out on every phone and browser where you are logged in, including this one. You will need your password to log in again.', yes:'Log out everywhere',
    action: async () => { await pushUnlink(); await API.logout(true); } }).then(ok => { if (ok) endLocal(); });
}
function logoutHere(){
  confirmSheet({ icon:'logout', title:'Log out?', text:'You can log in again with your password or fingerprint.', yes:'Log out',
    action: async () => {
      if (typeof window.subhubLogout === 'function') { clearCache(); await window.subhubLogout(); return; }     // same logout as the dashboard (logout.js)
      await pushUnlink();
      if (rt()) await API.logout(false);
    } }).then(ok => { if (ok) endLocal(); });
}

/* ============================================================
   7. CLICKS
============================================================ */
const HANDLERS = {
  edit: editName, email: verifyEmail, password: changePassword, pin: changePin, forgotPin, askPerm, testPush,
  forgotPwd: () => goTo(URLS.root),
  copyUser: () => copy(U().username, 'Username copied'),
  go: t => openSection(t.dataset.to),
  phone: () => toast('Phone number', 'To change your number, contact support.', 'info'),
  tier: () => toast('Account type', 'Your prices follow your account type. Spend more to move up.', 'info', 4200),
  openSettings: () => Push.openSettings(),
  noop: () => {},
  revoke: t => { const id = t.dataset.id, d = S.sessions.find(x => x.id === id); confirmSheet({ icon:'logout', title:'Log out this device?', text:(d ? d.device : 'This device') + ' will be signed out.', yes:'Log out device', action: async () => { await API.revokeSession(id); renderSessions(); fillIcons($('sessionList')); } }).then(ok => ok && toast('Device logged out', '', 'success')); },
  rmDevice: t => { const tk = t.dataset.t, d = S.devices.find(x => x.token === tk); confirmSheet({ icon:'bell', tone:'brand', title:'Stop notifications here?', text:(d ? (d.label || 'This device') : 'This device') + ' will stop receiving notifications until it logs in again.', yes:'Remove device', action: async () => { await API.removeDevice(tk); renderDevices(); fillIcons($('notifDevices')); } }).then(ok => ok && toast('Device removed', '', 'success')); }
};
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

document.addEventListener('click', e => {
  const lk = e.target.closest('[data-locked]'); if (lk) { toast('Always on', 'Security alerts keep your account safe, so they cannot be turned off.', 'info', 3800); return; }
  const ac = e.target.closest('[data-acc]'); if (ac) { const k = ac.dataset.acc; openGroups[k] = !openGroups[k]; const c = ac.closest('.acc'); c.classList.toggle('open', !!openGroups[k]); ac.setAttribute('aria-expanded', !!openGroups[k]); return; }
  const sw = e.target.closest('[data-sw]'); if (sw) { onSwitch(sw); return; }
  const a = e.target.closest('[data-act]'); if (a && HANDLERS[a.dataset.act]) { HANDLERS[a.dataset.act](a); return; }
  const g = e.target.closest('[data-go]');
  if (g) { if (g.dataset.go === 'edit') editName(); else { const t = $(g.dataset.go); t.scrollIntoView({ behavior:'smooth', block:'start' }); const c = t.nextElementSibling && t.nextElementSibling.classList.contains('card') ? t.nextElementSibling : (t.parentElement.querySelector('#notifMain') || t); setTimeout(() => { c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); }, 350); } return; }
  if (e.target.closest('#camBtn')) photoSheet();
});
document.addEventListener('keydown', e => { const sw = e.target.closest && e.target.closest('[data-sw]'); if (sw && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onSwitch(sw); } });
document.addEventListener('click', e => { if (e.target.closest('button,.row,.opt,.key,.acc-h')) feedback('tap'); }, true);
$('logoutAllBtn').addEventListener('click', logoutAll);
$('logoutBtn').addEventListener('click', logoutHere);
$('backBtn').addEventListener('click', () => { if (cur !== 'main') backToMain(); else if (history.length > 1) history.back(); else goTo(DASH_URL); });
window.addEventListener('scroll', () => $('topbar').classList.toggle('scrolled', window.scrollY > 8), { passive:true });

/* ---------- theme ---------- */
function applyTheme(dark){
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light'); store.set('sh_dark', dark ? '1' : '0');
  $('themeIco').innerHTML = ico(dark ? 'sun' : 'moon');
  const r = document.querySelector('[data-sw="dark"]'); if (r) setSwitch(r, dark);
}
$('themeBtn').addEventListener('click', () => applyTheme(document.documentElement.getAttribute('data-theme') !== 'dark'));

/* ============================================================
   SECTIONS (screens). A link like  profile.html#notifications  opens that section directly.
============================================================ */
const SCREENS = ['main', 'account', 'security', 'sessions', 'notifications', 'preferences', 'help', 'legal'];
const TITLES = { main:'Profile', account:'Account details', security:'Security', sessions:'Devices', notifications:'Notifications', preferences:'Preferences', help:'Help and support', legal:'Legal' };
let cur = 'main', pushed = 0;
function route(){
  const n = (location.hash || '').replace('#', '') || 'main', name = SCREENS.indexOf(n) >= 0 ? n : 'main';
  if (name === cur && !$('s-' + name).hidden) return;
  closeSheet();
  const back = name === 'main'; cur = name;
  SCREENS.forEach(x => { const sc = $('s-' + x); sc.hidden = x !== name; sc.classList.remove('in-fwd', 'in-back'); });
  const sc = $('s-' + name); void sc.offsetWidth; sc.classList.add(back ? 'in-back' : 'in-fwd');
  $('pageTitle').textContent = TITLES[name];
  if (name === 'main') pushed = 0;
  const h = document.documentElement; h.style.scrollBehavior = 'auto'; window.scrollTo(0, 0); h.style.scrollBehavior = '';
  if (S.user) revalidate();
}
function openSection(n){ pushed++; location.hash = n; }
function backToMain(){ if (pushed > 0) { pushed--; history.back(); } else { history.replaceState(null, '', location.pathname + location.search); route(); } }
window.addEventListener('hashchange', route);
/* Same hooks as the dashboard (app.js). Back: true = the page closed something, false = the app goes back as usual. */
window.__subhubHandleBack = () => {
  if (procN) return true;                                                  // the loader is showing: ignore Back
  if (openOv) { if (!openOv.locked) openOv.close(); return true; }
  if (cur !== 'main') { backToMain(); return true; }
  return false;
};
window.SubHubBack = window.__subhubHandleBack;
/* pull to refresh: data is replaced in place, the page never reloads */
window.__subhubRefresh = function () {
  const busy = saveTimer || Object.keys(pending).length;
  settle([API.profile(), busy ? Promise.resolve() : API.settings().then(x => { S.settings = x; view.settings = clone(x); lastGood = clone(x); }), API.sessions(), API.devices()])
    .then(() => { if (S.user) renderAll(false); })
    .catch(() => {})
    .then(() => { try { if (window.AndroidApp && window.AndroidApp.refreshDone) window.AndroidApp.refreshDone(); } catch (e) {} });
  return true;
};
/* the user came back to the app (for example from the phone settings) */
window.__subhubAppResumed = function () {
  try {
    if (!S.user) return;
    renderPerm(); fillIcons($('permBanner'));
    renderSecurity(); fillIcons($('securityList'));
    revalidate();
    if (pinReset.get() && !openOv && !procN) forgotPin();
  } catch (e) {}
};
window.__subhubPinReset = function () { try { if (S.user && pinReset.get() && !openOv && !procN) forgotPin(); } catch (e) {} };

/* ============================================================
   8. START
============================================================ */
fillIcons();
$('themeIco').innerHTML = ico(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon');

function showLoadError(msg){
  $('skeleton').hidden = true; $('app').hidden = true; $('errBox').hidden = false;
  $('errBox').innerHTML = '<div class="card" style="padding:28px 20px;text-align:center;margin-top:14px"><div class="big-ico t-red">' + ico('warn') + '</div><h3 style="font-size:1.1rem;font-weight:800">Could not load your profile</h3><p style="margin:6px 0 18px;font-size:.86rem;line-height:1.55;color:var(--sub)">' + esc(msg) + '</p><button type="button" class="btn btn-primary" id="errRetry">Try again</button></div>';
  $('errRetry').addEventListener('click', () => location.reload());
}
/* coming back from phone settings: show the new notification permission */
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.user) { renderPerm(); fillIcons($('permBanner')); } });

/* refresh only what is old, quietly, and redraw only if something changed */
const inflight = {};
function once(k, fn){ if (inflight[k]) return; inflight[k] = true; fn().catch(() => {}).then(() => { inflight[k] = false; }); }
function revalidate(){
  if (!S.user) return;
  if (!fresh('user')) once('user', async () => {
    const old = JSON.stringify(S.user); await API.profile();
    if (JSON.stringify(S.user) !== old) { renderHero(false); renderAccount(); renderSecurity(); fillIcons($('app')); }
  });
  if (!fresh('settings')) once('settings', async () => {
    const x = await API.settings();
    if (saveTimer || Object.keys(pending).length) return;                     // a switch is being saved right now
    if (JSON.stringify(x) === JSON.stringify(view.settings)) return;
    S.settings = x; view.settings = clone(x); lastGood = clone(x); renderNotifs(); fillIcons($('app'));
  });
  if (!fresh('sessions')) once('sessions', async () => { await API.sessions(); renderSessions(); fillIcons($('app')); });
  if (!fresh('devices')) once('devices', async () => { await API.devices(); renderDevices(); fillIcons($('app')); });
}

/* coming back to the page from the back/forward cache: bring the remembered reset sheet back too */
window.addEventListener('pageshow', e => { if (e.persisted && S.user && pinReset.get() && !openOv) forgotPin(); });

(async function init(){
  if (!localStorage.getItem(TOKEN_KEY)) { goLogin(); return; }
  loadCache();
  if (cache.user && cache.settings) {                                         // saved copy: show it at once
    S.user = cache.user.v; S.settings = normSettings(cache.settings.v);
    S.sessions = cache.sessions ? cache.sessions.v : []; S.devices = cache.devices ? sortDevices(cache.devices.v) : [];
  } else {                                                                    // first visit: load it
    const res = await settle([API.profile(), API.settings(), API.sessions(), API.devices()]);
    if (res[0].status === 'rejected') return showLoadError(res[0].reason.message);
    if (res[1].status === 'rejected') return showLoadError(res[1].reason.message);
    S.settings = res[1].value;
  }
  view.settings = clone(S.settings); lastGood = clone(S.settings);
  renderAll(true);
  $('skeleton').hidden = true; $('app').hidden = false;
  [].forEach.call($('s-main').children, (n, i) => { n.classList.add('rise'); n.style.setProperty('--d', (i * 55) + 'ms'); });
  setTimeout(() => [].forEach.call($('s-main').children, n => n.classList.remove('rise')), 1500);
  route();
  revalidate();
  if (pinReset.get()) forgotPin();                             // a PIN reset was started: bring the sheet back
})();
})();
