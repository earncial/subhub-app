/* ============================================================================
   SubHub  |  referrals.js   (real API, no demo code)

   Runs inside the SubHub Android WebView and in a normal browser.
   Only public facts about a friend are shown: full name, username, profile picture.

   ONE request: GET /auth/referrals  (the same pattern as the analytics page)
   {
     success: true,
     username: 'abdul',
     bonusAmount: 50,
     stats: { totalReferrals: 4, successfulReferrals: 0, totalEarned: 0 },
     referrals: [ { fullName, username, dateJoined, status: 'pending', bonus: 50 } ]
   }
   Search, status filter, counts, pending total and day groups are all worked out here
   on the phone, so changing a filter never asks the server again.
============================================================================ */
(function() {
  'use strict';

  /* ============================================================================
     1. CONFIG
  ============================================================================ */
  const referralAvailable = true; // false: the invite card is not shown at all (the list of friends stays)
  const BONUS = 50; // naira for each friend's first data purchase (the server value wins if it sends one)
  const PLAY_URL = 'https://play.google.com/store/apps/details?id=ng.subhub';
  const API_BASE = 'https://api.subhub.ng/api';
  const TOKEN_KEY = 'sh_access_token';
  const REFRESH_KEY = 'sh_refresh_token';
  const DEVICE_KEY = 'sh_device_id';
  const LOGIN_URL = '/index.html';
  const DASH_URL = '/app/index.html';
  const EP = {
    refresh: '/auth/refresh-token',
    list: '/auth/referrals',
    me: '/profile/me'
  };
  const PAGE = 30; // rows drawn at a time, the rest appear as you scroll
  const REVALIDATE_MS = 60 * 1000; // the saved list is refreshed quietly when it is older than this
  const CACHE_KEY = 'sh_ref_cache2';

  /* ============================================================================
     2. HELPERS + OFFLINE ICONS  (small replacements keep old Android phones working)
  ============================================================================ */
  const $ = id => document.getElementById(id);
  const el = (t, c) => {
    const e = document.createElement(t);
    if (c) e.className = c;
    return e;
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  } [c]));
  const num = v => {
    const n = Number(v);
    return isFinite(n) ? n : 0;
  };
  const isNum = v => typeof v === 'number' && isFinite(v);
  const pad2 = n => (n < 10 ? '0' : '') + n;
  const naira = (n, d) => '\u20A6' + num(n).toLocaleString('en-NG', {
    minimumFractionDigits: d === 0 ? 0 : 2,
    maximumFractionDigits: d === 0 ? 0 : 2
  });
  const DAY = 86400000,
    LAGOS = 3600000; // Nigeria is UTC+1 all year, the server counts days the same way

  /* localStorage with a memory fallback, so the page still works where storage is blocked */
  const mem = {};
  const store = {
    get(k) {
      try {
        return localStorage.getItem(k);
      } catch (e) {
        return k in mem ? mem[k] : null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, v);
      } catch (e) {
        mem[k] = String(v);
      }
    },
    del(k) {
      try {
        localStorage.removeItem(k);
      } catch (e) {
        delete mem[k];
      }
    }
  };
  const readJSON = k => {
    try {
      return JSON.parse(store.get(k));
    } catch (e) {
      return null;
    }
  };
  const goLogin = () => {
    window.location.replace(LOGIN_URL);
  };
  const go = url => {
    window.location.href = url;
  };
  const API_ORIGIN = (() => {
    try {
      return new URL(API_BASE).origin;
    } catch (e) {
      return '';
    }
  })();
  const absUrl = p => !p ? '' : /^https?:/i.test(p) ? p : API_ORIGIN + (p.charAt(0) === '/' ? '' : '/') + p;

  /* Dates are shown in Nigerian time, the same time the server uses for days, weeks and months */
  function fmt(ts, o) {
    try {
      return new Date(ts).toLocaleDateString('en-GB', Object.assign({
        timeZone: 'Africa/Lagos'
      }, o));
    } catch (e) {
      return new Date(ts).toLocaleDateString('en-GB', o);
    }
  }

  /* old WebViews have no flex "gap": the page adds the class "nogap" and the CSS uses margins instead */
  (function() {
    try {
      const d = document.createElement('div');
      d.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
      d.appendChild(document.createElement('span'));
      d.appendChild(document.createElement('span'));
      document.body.appendChild(d);
      const ok = d.scrollHeight === 1;
      document.body.removeChild(d);
      if (!ok) document.documentElement.className += ' nogap';
    } catch (e) {}
  })();

  const P = {
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.4"/><path d="m8.7 13.3 6.6 4.4"/>',
    check: '<path d="M5 12.5 10 17 19 7"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.8" r="1" fill="currentColor" stroke="none"/>',
    warn: '<path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4"/><circle cx="12" cy="17" r="1" fill="currentColor" stroke="none"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17.5" cy="9" r="2.4"/><path d="M17 14.6c2.5.2 4 2 4 4.4"/>',
    gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8"/><path d="M12 8v12"/><path d="M12 8S10.5 3.5 8 4.5 8 8 12 8zm0 0s1.5-4.5 4-3.5S16 8 12 8z"/>'
  };
  const ico = n => '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>';
  const fillIcons = r => (r || document).querySelectorAll('[data-ico]').forEach(e => {
    e.innerHTML = ico(e.dataset.ico);
  });

  /* ============================================================================
     3. FEEDBACK, TOAST, SHEET, COPY, SHARE
  ============================================================================ */
  const lastFb = {};

  function feedback(type) {
    const now = Date.now();
    if (lastFb[type] && now - lastFb[type] < 80) return;
    lastFb[type] = now;
    try {
      if (window.AndroidFeedback && window.AndroidFeedback.play) {
        window.AndroidFeedback.play(type);
        return;
      }
      if (navigator.vibrate) navigator.vibrate(type === 'error' ? [90, 50, 90, 50, 200] : type === 'success' ? [35, 60, 35] : 15);
    } catch (e) {}
  }

  function toast(title, msg, type, ms) {
    type = type || 'info';
    ms = ms || 3500;
    if (type === 'success') feedback('success');
    else if (type === 'error' || type === 'warn') feedback('error');
    const ic = {
      success: 'check',
      error: 'x',
      info: 'info',
      warn: 'warn'
    };
    const t = el('div', 'toast ' + type);
    t.innerHTML = '<span class="t-i">' + ico(ic[type] || 'info') + '</span><div style="flex:1;min-width:0"><b>' + esc(title) + '</b>' + (msg ? '<span class="m">' + esc(msg) + '</span>' : '') + '</div><i class="bar2" style="animation-duration:' + ms + 'ms"></i>';
    const out = () => {
      if (t.classList.contains('out')) return;
      t.classList.add('out');
      setTimeout(() => t.remove(), 260);
    };
    t.addEventListener('click', out);
    $('toasts').appendChild(t);
    setTimeout(out, ms);
  }
  let openCtl = null;

  function sheet(html, onClose) {
    if (openCtl) openCtl.close();
    const ov = el('div', 'ov'),
      sh = el('div', 'sheet');
    sh.setAttribute('role', 'dialog');
    sh.setAttribute('aria-modal', 'true');
    sh.innerHTML = '<span class="grab"></span><button class="sheet-x" type="button" aria-label="Close">' + ico('x') + '</button>' + html;
    ov.appendChild(sh);
    document.body.appendChild(ov);
    document.body.classList.add('lock');
    fillIcons(sh);
    const ctl = {
      ov,
      sh,
      close() {
        ov.remove();
        document.body.classList.remove('lock');
        if (openCtl === ctl) openCtl = null;
        if (onClose) onClose();
      }
    };
    sh.querySelector('.sheet-x').addEventListener('click', ctl.close);
    ov.addEventListener('click', e => {
      if (e.target === ov) ctl.close();
    });
    openCtl = ctl;
    return ctl;
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && openCtl) openCtl.close();
  });

  function copy(text, msg) {
    text = String(text == null ? '' : text);
    let ok = false;
    try {
      if (window.AndroidClipboard && window.AndroidClipboard.setText) {
        window.AndroidClipboard.setText(text);
        ok = true;
      }
    } catch (e) {}
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, text.length);
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e) {
        ok = false;
      }
    }
    if (!ok && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => toast(msg || 'Copied', '', 'success', 2000), () => toast('Copy it by hand', text, 'info', 4500));
      return;
    }
    if (ok) toast(msg || 'Copied', '', 'success', 2000);
    else toast('Copy it by hand', text, 'info', 4500);
  }

  /* The invite is for the Android app only: no website link, just the Play Store page and the username. */
  function inviteText(u) {
    return 'Hi! I use SubHub for cheap data, airtime, cable TV, electricity bills and more, and I think you will love it.\n\n' +
      'Please help me by downloading the app and signing up, and you can earn money too.\n\n' +
      'How to start:\n' +
      '1. Click ' + PLAY_URL + ' or search "SubHub" on the Play Store.\n' +
      '2. Tap Get started. In the box that says "Enter your referral username", enter: ' + u + '\n' +
      '3. Your dashboard opens and you receive your own account number. Fund your wallet and it is credited instantly.\n' +
      '4. Buy any available data plan.\n' +
      '5. Share your own username too and earn ' + naira(summary ? summary.bonus : BONUS, 0) + ' for every friend who buys their first data plan.\n\n' +
      'This is my referral username: ' + u;
  }
  async function shareInvite() {
    if (!uname) return;
    const text = inviteText(uname),
      A = window.AndroidShare;
    /* The Android bridge methods can report typeof 'object' on some WebViews, so no typeof check:
       call the method straight away and let try/catch move on when it does not exist. */
    if (A) {
      const names = ['shareText', 'share'];
      for (let i = 0; i < names.length; i++) {
        try {
          A[names[i]](text);
          return;
        } catch (e) {}
      }
    }
    if (navigator.share) {
      try {
        await navigator.share({
          text: text
        });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    copy(text, 'Invite message copied');
  }

  /* ============================================================================
     4. API  (tokens, refresh, session expiry: same behaviour as the other pages)
  ============================================================================ */
  function timedFetch(url, init, ms) {
    if (typeof AbortController === 'undefined') return fetch(url, init);
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    return fetch(url, Object.assign({}, init, {
      signal: ctl.signal
    })).then(
      r => {
        clearTimeout(t);
        return r;
      },
      e => {
        clearTimeout(t);
        throw e;
      }
    );
  }
  let sessionEnded = false;

  function endSession(title, message) {
    if (sessionEnded) return;
    sessionEnded = true;
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(REFRESH_KEY);
    } catch (e) {}
    store.del(CACHE_KEY);
    toast(title || 'Session expired', message || 'Please login again', 'error');
    setTimeout(goLogin, 2500);
  }
  let refreshing = null;

  function refreshAccess() {
    if (refreshing) return refreshing;
    refreshing = (async () => {
      const rt = localStorage.getItem(REFRESH_KEY);
      if (!rt) return {
        ok: false,
        expired: true
      };
      try {
        const res = await timedFetch(API_BASE + EP.refresh, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            refreshToken: rt
          })
        }, 20000);
        let data = {};
        try {
          data = await res.json();
        } catch (e) {}
        if (res.ok && data.success && data.accessToken) {
          localStorage.setItem(TOKEN_KEY, data.accessToken);
          if (data.refreshToken) localStorage.setItem(REFRESH_KEY, data.refreshToken);
          return {
            ok: true
          };
        }
        if (res.status === 401 || data.code === 'REFRESH_TOKEN_EXPIRED' || data.code === 'INVALID_TOKEN') return {
          ok: false,
          expired: true
        };
        return {
          ok: false,
          expired: false
        };
      } catch (e) {
        return {
          ok: false,
          expired: false
        };
      }
    })();
    const clear = () => {
      refreshing = null;
    };
    refreshing.then(clear, clear);
    return refreshing;
  }
  const netFail = e => ({
    ok: false,
    status: 0,
    network: true,
    timeout: !!(e && e.name === 'AbortError'),
    data: {
      success: false,
      message: 'Connection problem. Please check your internet and try again.'
    }
  });
  async function api(path, opts) {
    opts = opts || {};
    const send = async () => {
      const headers = {
        'Accept': 'application/json'
      };
      if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
      const t = localStorage.getItem(TOKEN_KEY);
      if (t) headers['Authorization'] = 'Bearer ' + t;
      let did = '';
      try {
        did = localStorage.getItem(DEVICE_KEY) || '';
      } catch (e) {}
      if (did) headers['X-Device-Id'] = did;
      const res = await timedFetch(API_BASE + path, {
        method: opts.method || 'GET',
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
      }, opts.timeout || 30000);
      let data = {};
      try {
        data = await res.json();
      } catch (e) {}
      return {
        ok: res.ok,
        status: res.status,
        data: data || {}
      };
    };
    let r;
    try {
      r = await send();
    } catch (e) {
      return netFail(e);
    }
    if (r.status === 401) {
      const code = r.data && r.data.code;
      if (code === 'ACCOUNT_SUSPENDED') {
        endSession('Account suspended', r.data.message || 'Your account has been suspended, contact support');
        return r;
      }
      if (code === 'ACCESS_TOKEN_EXPIRED' || code === 'INVALID_TOKEN') {
        const rf = await refreshAccess();
        if (rf.ok) {
          try {
            r = await send();
          } catch (e) {
            return netFail(e);
          }
          const c2 = r.data && r.data.code;
          if (r.status === 401 && (c2 === 'ACCESS_TOKEN_EXPIRED' || c2 === 'INVALID_TOKEN')) endSession();
        } else if (rf.expired) endSession();
        else return netFail();
      }
    }
    return r;
  }
  const failMsg = (r, fallback) => r.network ? 'No connection. Check your internet and try again.' : ((r.data && r.data.message) || fallback);

  /* ---- what the server sends -> what the page uses ---- */
  const toTs = v => {
    const t = typeof v === 'number' ? v : Date.parse(v);
    return isNaN(t) ? 0 : t;
  };

  /* The server sends 'pending' today. These other words are treated as paid or expired in case the backend uses them later. */
  function statusOf(s) {
    s = String(s || '').toLowerCase();
    if (['earned', 'credited', 'paid', 'success', 'successful', 'completed', 'rewarded'].indexOf(s) > -1) return 'earned';
    if (['expired', 'cancelled', 'canceled', 'failed', 'rejected'].indexOf(s) > -1) return 'expired';
    return 'pending';
  }

  function normItem(r, bonus, i) {
    const username = String(r.username || '').replace(/^@/, '');
    const name = String(r.fullName || r.name || username || 'SubHub user').trim();
    return {
      key: String(r.id || r._id || r.reference || username || 'row' + i),
      reference: r.reference ? String(r.reference) : '',
      name: name,
      username: username,
      pic: absUrl(r.profilePicture || r.picture || ''),
      status: statusOf(r.status),
      amount: r.bonus != null ? num(r.bonus) : r.amount != null ? num(r.amount) : bonus,
      ts: toTs(r.dateJoined || r.createdAt || r.joinedAt || r.ts),
      earnedAt: toTs(r.earnedAt || r.paidAt)
    };
  }

  /* totals the server does not send (pending money, counts per status) are worked out from the list */
  function parseList(d) {
    const bonus = d.bonusAmount != null ? num(d.bonusAmount) : BONUS;
    const st = d.stats || {};
    const list = (d.referrals || d.data || []).map((x, i) => normItem(x, bonus, i)).sort((a, b) => b.ts - a.ts);
    const counts = {
      earned: 0,
      pending: 0,
      expired: 0
    };
    let earnedSum = 0,
      pendingSum = 0;
    list.forEach(x => {
      counts[x.status]++;
      if (x.status === 'earned') earnedSum += x.amount;
      else if (x.status === 'pending') pendingSum += x.amount;
    });
    return {
      items: list,
      summary: {
        username: d.username ? String(d.username).replace(/^@/, '') : '',
        bonus: bonus,
        earned: st.totalEarned != null ? num(st.totalEarned) : earnedSum,
        pending: pendingSum,
        invited: st.totalReferrals != null ? num(st.totalReferrals) : list.length,
        counts: counts
      }
    };
  }
  const API = {
    async list() {
      const r = await api(EP.list);
      if (!r.ok || r.data.success === false) throw new Error(failMsg(r, 'Could not load your referrals.'));
      return parseList(r.data);
    },
    async me() {
      const r = await api(EP.me);
      return r.ok && r.data.success && r.data.user ? r.data.user : null;
    }
  };

  /* ============================================================================
     5. STATE, SAVED COPY, SUMMARY, INVITE, LIST
  ============================================================================ */
  const S = {
    status: 'all',
    q: ''
  };
  let all = [],
    summary = null,
    shownN = PAGE,
    loading = true,
    failed = null,
    stale = false,
    reqId = 0,
    sumDrawn = false,
    lastFetch = 0,
    uname = '',
    meTried = false;
  const SM = {
    earned: ['Earned', 'st-ok'],
    pending: ['Pending', 'st-pending'],
    expired: ['Expired', 'st-gone']
  };
  const TINTS = ['t-blue', 't-green', 't-amber', 't-purple', 't-pink'];
  const tintOf = n => TINTS[Array.from(String(n)).reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
  const initials = n => String(n).split(' ').slice(0, 2).map(w => w.charAt(0)).join('').toUpperCase() || '?';
  const timeOf = ts => {
    const o = {
      hour: 'numeric',
      minute: '2-digit'
    };
    try {
      return new Date(ts).toLocaleTimeString('en-US', Object.assign({
        timeZone: 'Africa/Lagos'
      }, o));
    } catch (e) {
      return new Date(ts).toLocaleTimeString('en-US', o);
    }
  };
  const fullDate = ts => fmt(ts, {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }) + ', ' + timeOf(ts);
  const stamp = n => {
    if (!n) return '';
    const d = new Date(n + LAGOS);
    return pad2(d.getUTCDate()) + '-' + pad2(d.getUTCMonth() + 1) + ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ':' + pad2(d.getUTCSeconds());
  };
  const dayKey = ts => Math.floor((ts + LAGOS) / DAY);

  function dayLabel(ts) {
    const k = dayKey(ts),
      t = dayKey(Date.now());
    if (k === t) return 'Today';
    if (k === t - 1) return 'Yesterday';
    return fmt(ts, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }
  const amtOf = x => x.status === 'earned' ? ['in', '+' + naira(x.amount)] : x.status === 'pending' ? ['pe', naira(x.amount)] : ['gone', naira(x.amount)];

  /* who is logged in (id inside the access token), so another account never sees a saved copy */
  const tokenUid = () => {
    try {
      const p = (localStorage.getItem(TOKEN_KEY) || '').split('.')[1];
      return p ? String(JSON.parse(atob(p.replace(/-/g, '+').replace(/_/g, '/'))).id || '') : '';
    } catch (e) {
      return '';
    }
  };

  function readCache() {
    const c = readJSON(CACHE_KEY);
    return c && c.uid && c.uid === tokenUid() && c.items && c.summary ? c : null;
  }

  function writeCache() {
    store.set(CACHE_KEY, JSON.stringify({
      uid: tokenUid(),
      ts: Date.now(),
      summary: summary,
      items: all
    }));
  }
  /* the username shown in the invite: from the server, else what the dashboard or profile page already saved */
  function savedUsername() {
    const d = readJSON('sh_cache_v1');
    if (d && d.user && d.user.username) return String(d.user.username);
    const p = readJSON('sh_profile_cache');
    if (p && p.user && p.user.v && p.user.v.username) return String(p.user.v.username);
    return '';
  }

  function setUname(v) {
    v = String(v || '').replace(/^@/, '');
    if (!v || v === uname) return;
    uname = v;
    renderInvite();
  }

  /* the list for the chosen status and search */
  function visible() {
    const q = S.q.trim().toLowerCase();
    return all.filter(x => (S.status === 'all' || x.status === S.status) && (!q || x.name.toLowerCase().indexOf(q) > -1 || x.username.toLowerCase().indexOf(q) > -1));
  }

  /* pictures: initials first, the photo replaces them when it has loaded */
  const picOk = {};

  function avHtml(x, extra) {
    const ok = x.pic && picOk[x.pic];
    return '<span class="ico av ' + (extra || '') + ' ' + tintOf(x.name) + '"' + (x.pic && !ok ? ' data-pic="' + esc(x.pic) + '"' : '') + '>' + (ok ? '<img src="' + esc(x.pic) + '" alt="">' : esc(initials(x.name))) + '</span>';
  }

  function hydrate(root) {
    (root || document).querySelectorAll('[data-pic]').forEach(node => {
      const u = node.getAttribute('data-pic');
      node.removeAttribute('data-pic');
      const im = new Image();
      im.alt = '';
      im.onload = () => {
        picOk[u] = 1;
        node.textContent = '';
        node.appendChild(im);
      };
      im.src = u;
    });
  }

  function countUp(node, to, f) {
    const t0 = performance.now();
    (function step(t) {
      const p = Math.min(1, (t - t0) / 800),
        e = 1 - Math.pow(1 - p, 3);
      node.textContent = f(to * e);
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  function renderSummary(animate) {
    if (!summary) return;
    const c = summary.counts,
      tot = (c.earned + c.pending + c.expired) || 1,
      showBar = summary.invited > 0 && (c.earned + c.pending + c.expired) > 0;
    const parts = [
      ['earned', '#35d49b', 'Earned'],
      ['pending', '#ffc857', 'Pending'],
      ['expired', 'rgba(255,255,255,.4)', 'Expired']
    ];
    $('sum').innerHTML = '<small>Total earned</small><div class="big" id="sEarn">' + naira(animate ? 0 : summary.earned) + '</div>' +
      '<div class="two"><div class="pill2"><small>Pending bonus</small><b id="sPend">' + naira(animate ? 0 : summary.pending) + '</b></div><div class="pill2"><small>Friends invited</small><b id="sInv">' + (animate ? 0 : summary.invited) + '</b></div></div>' +
      (showBar ? '<div class="cat">' + parts.map(p => '<i style="background:' + p[1] + ';width:' + (animate ? 0 : (c[p[0]] / tot * 100).toFixed(1)) + '%" data-w="' + (c[p[0]] / tot * 100).toFixed(1) + '"></i>').join('') + '</div>' +
        '<div class="legend">' + parts.filter(p => c[p[0]] > 0).map(p => '<span style="--c:' + p[1] + '">' + p[2] + ' ' + c[p[0]] + '</span>').join('') + '</div>' : '');
    if (animate) {
      countUp($('sEarn'), summary.earned, v => naira(v));
      countUp($('sPend'), summary.pending, v => naira(v));
      countUp($('sInv'), summary.invited, v => String(Math.round(v)));
      requestAnimationFrame(() => requestAnimationFrame(() => {
        $('sum').querySelectorAll('.cat i').forEach(e => {
          e.style.width = e.dataset.w + '%';
        });
      }));
    }
  }

  function renderInvite() {
    const box = $('inv');
    if (!referralAvailable) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const b = summary ? summary.bonus : BONUS,
      dis = uname ? '' : ' disabled';
    box.innerHTML = '<div class="inv-h"><span class="ico t-blue">' + ico('gift') + '</span><div><b>Invite friends, earn ' + naira(b, 0) + '</b><small>You earn ' + naira(b, 0) + ' when a friend you invite makes their first data purchase.</small></div></div>' +
      '<div class="code"><div><small>Your referral username</small>' + (uname ? '<code>' + esc(uname) + '</code>' : '<code class="sk" style="height:22px;width:130px"></code>') + '</div><button class="cp" id="cpName"' + dis + '>Copy</button></div>' +
      '<div class="grid2"><button class="btn btn-primary" id="shareBtn"' + dis + '>' + ico('share') + ' Share invite</button><button class="btn btn-ghost" id="cpMsg"' + dis + '>' + ico('copy') + ' Copy message</button></div>';
  }

  function renderChips() {
    const c = summary ? summary.counts : null;
    const list = [
      ['all', 'All', summary ? summary.invited : null],
      ['earned', 'Earned', c && c.earned],
      ['pending', 'Pending', c && c.pending],
      ['expired', 'Expired', c && c.expired]
    ];
    $('chips').innerHTML = list.filter(k => k[0] !== 'expired' || S.status === 'expired' || !c || c.expired > 0)
      .map(k => '<button class="ch ' + (S.status === k[0] ? 'on' : '') + '" data-t="' + k[0] + '">' + k[1] + (k[2] != null ? ' <em>' + k[2] + '</em>' : '') + '</button>').join('');
  }

  function renderTools() {
    $('qClear').hidden = !$('q').value;
  }

  function rowHtml(x, delay) {
    const s = SM[x.status],
      a = amtOf(x);
    return '<button class="rf rise" style="--d:' + delay + 'ms" data-key="' + esc(x.key) + '">' + avHtml(x) +
      '<span class="tx-main"><b>' + esc(x.name) + '</b><small>' + (x.username ? '@' + esc(x.username) : '') + (x.username && x.ts ? ' \u00B7 ' : '') + (x.ts ? timeOf(x.ts) : '') + '</small></span>' +
      '<span class="tx-end"><span class="amt ' + a[0] + '">' + a[1] + '</span><span class="st ' + s[1] + '">' + s[0] + '</span></span></button>';
  }

  function renderList(prev) {
    const L = $('list');
    if (loading) {
      L.innerHTML = [0, 1, 2, 3, 4, 5].map(i => '<div class="sk" style="height:68px;margin-top:10px;animation-delay:' + i * 80 + 'ms"></div>').join('');
      return;
    }
    if (failed) {
      L.innerHTML = '<div class="card empty" style="margin-top:10px"><div class="ill" style="background:rgba(232,51,74,.1);color:var(--error)">' + ico('warn') + '</div><h3>Could not load</h3><p>' + esc(failed) + '</p><button class="btn btn-primary sm" id="retry">Try again</button></div>';
      feedback('error');
      return;
    }
    const banner = stale ? '<div class="banner">' + ico('warn') + '<p>Showing saved numbers. We could not refresh them.</p><button class="mini" id="reload">Refresh</button></div>' : '';
    const list = visible();
    if (!list.length) {
      const act = S.q || S.status !== 'all';
      const text = act ? 'Try a different search or clear your filters.' :
        referralAvailable ? 'Share your referral username with friends. When they sign up and buy their first data plan, you earn here.' :
        'Nobody has joined with your referral username yet.';
      const btn = act ? '<button class="btn btn-primary sm" id="clearF">Clear filters</button>' : referralAvailable ? '<button class="btn btn-primary sm" id="emptyShare">Share invite</button>' : '';
      L.innerHTML = banner + '<div class="card empty rise" style="margin-top:10px"><div class="ill">' + ico('users') + '</div><h3>' + (act ? 'No matching referrals' : 'No referrals yet') + '</h3><p>' + text + '</p>' + btn + '</div>';
      return;
    }
    const shown = list.slice(0, shownN),
      groups = [];
    shown.forEach((x, i) => {
      const k = x.ts ? dayLabel(x.ts) : 'Earlier',
        g = groups[groups.length - 1];
      if (g && g.k === k) g.items.push([x, i]);
      else groups.push({
        k: k,
        items: [
          [x, i]
        ]
      });
    });
    L.innerHTML = banner + groups.map(g => {
      const tot = g.items.reduce((s, p) => s + (p[0].status === 'earned' ? p[0].amount : 0), 0);
      return '<section class="grp"><h3 class="dh">' + esc(g.k) + (tot ? '<em>' + naira(tot, 0) + ' earned</em>' : '') + '</h3><div class="card">' + g.items.map(p => rowHtml(p[0], prev !== undefined && p[1] < prev ? 0 : Math.min(p[1] - (prev || 0), 12) * 35)).join('') + '</div></section>';
    }).join('') + (shown.length < list.length ? '<div class="more"><i class="mini-spin"></i>Loading more...</div>' : '<div class="more">You are all caught up</div>');
    L.querySelectorAll('.rf.rise').forEach(e => {
      if (e.style.getPropertyValue('--d') === '0ms') {
        e.style.opacity = 1;
        e.style.animation = 'none';
      }
    });
    hydrate(L);
    checkMore();
  }

  function paint() {
    renderSummary(!sumDrawn);
    sumDrawn = true;
    renderInvite();
    renderChips();
    renderList();
    renderTools();
  }

  /* quiet = refresh in the background: nothing flickers. If it fails the saved numbers stay and a banner says so. */
  async function fetchFirst(quiet, force) {
    const id = ++reqId;
    if (!quiet || !all.length) {
      loading = true;
      failed = null;
      renderList();
    }
    try {
      const r = await API.list();
      if (id !== reqId) return;
      all = r.items;
      summary = r.summary;
      failed = null;
      stale = false;
      lastFetch = Date.now();
      writeCache();
      if (summary.username) setUname(summary.username);
    } catch (e) {
      if (id !== reqId) return;
      if (all.length) {
        stale = true;
        if (force) toast('Could not refresh', e.message, 'warn');
      } else failed = e.message;
    }
    loading = false;
    paint();
    if (!uname && !meTried) {
      meTried = true;
      API.me().then(u => {
        if (u) setUname(u.username);
      }).catch(() => {});
    }
  }

  function load() {
    const c = readCache();
    if (c) { // a saved copy: show it at once, refresh it if it is old
      ++reqId;
      all = c.items;
      summary = c.summary;
      loading = false;
      failed = null;
      lastFetch = c.ts;
      if (summary.username) uname = uname || summary.username;
      paint();
      if (Date.now() - c.ts > REVALIDATE_MS) fetchFirst(true);
      return;
    }
    fetchFirst(false);
  }

  /* all rows are already on the phone: scrolling only draws the next ones */
  function loadMore() {
    if (loading || failed) return;
    if (shownN >= visible().length) return;
    const prev = shownN;
    shownN += PAGE;
    renderList(prev);
  }

  function checkMore() {
    const s = $('sentinel');
    if (s && s.getBoundingClientRect().top < window.innerHeight + 400) loadMore();
  }
  if ($('sentinel')) {
    if ('IntersectionObserver' in window) new IntersectionObserver(es => {
      if (es[0].isIntersecting) loadMore();
    }, {
      rootMargin: '400px'
    }).observe($('sentinel'));
    else window.addEventListener('scroll', checkMore, {
      passive: true
    });
  }

  /* ============================================================================
     6. DETAIL SHEET
  ============================================================================ */
  function stepsOf(x) {
    const s = [{
      l: 'Signed up',
      t: stamp(x.ts),
      s: 'done'
    }];
    if (x.status === 'earned') s.push({
      l: 'Bonus paid',
      t: x.earnedAt ? stamp(x.earnedAt) : 'Done',
      s: 'done'
    });
    else if (x.status === 'pending') s.push({
      l: 'First data purchase',
      t: 'Waiting',
      s: 'pending'
    });
    else s.push({
      l: 'Expired',
      t: 'No bonus',
      s: 'failed'
    });
    return s;
  }

  function openDetail(key) {
    const x = all.find(i => i.key === key);
    if (!x) return;
    const s = SM[x.status],
      a = amtOf(x),
      first = x.name.split(' ')[0];
    const note = x.status === 'earned' ? ['ok', 'check', naira(x.amount) + ' was added to your wallet.'] :
      x.status === 'pending' ? ['warn', 'info', 'Waiting for ' + first + ' to make a first data purchase. You earn ' + naira(x.amount, 0) + ' when they do.'] :
      ['gone', 'info', 'This invite expired before the first data purchase, so no bonus was paid.'];
    const rows = [
      ['Name', x.name]
    ];
    if (x.username) rows.push(['Username', '@' + x.username]);
    if (x.ts) rows.push(['Signed up', fullDate(x.ts)]);
    rows.push(['Bonus', naira(x.amount)]);
    if (x.status === 'earned' && x.earnedAt) rows.push(['Bonus paid', fullDate(x.earnedAt)]);
    if (x.reference) rows.push(['Reference', x.reference, 'copy']);
    const trk = '<div class="trk">' + stepsOf(x).map((p, i) => '<div class="stp ' + p.s + '" style="--d:' + (i * 220) + 'ms"><span class="dot">' + (p.s === 'done' ? ico('check') : p.s === 'failed' ? ico('x') : '<i class="mini-spin"></i>') + '</span><b>' + esc(p.l) + '</b><small>' + esc(p.t) + '</small></div>').join('') + '</div>';
    const c = sheet('<div class="dt">' + avHtml(x, 'big') + '<div class="dn">' + esc(x.name) + '</div>' + (x.username ? '<div class="dp">@' + esc(x.username) + '</div>' : '') + '<div class="rc-amt ' + a[0] + '">' + a[1] + '</div><span class="pill ' + s[1] + '">' + s[0] + '</span></div>' + trk +
      '<div class="rc-card">' + rows.map(r => '<div class="rc-row"><span>' + r[0] + '</span>' + (r[2] ? '<b><button data-cp="' + esc(r[1]) + '">' + esc(r[1]) + ico('copy') + '</button></b>' : '<b>' + esc(r[1]) + '</b>') + '</div>').join('') + '</div>' +
      '<div class="note ' + note[0] + '">' + ico(note[1]) + '<span>' + esc(note[2]) + '</span></div>');
    hydrate(c.sh);
    c.sh.addEventListener('click', e => {
      const b = e.target.closest('[data-cp]');
      if (b) copy(b.dataset.cp, 'Copied');
    });
  }

  /* ============================================================================
     7. EVENTS + APP HOOKS
  ============================================================================ */
  function refilter() {
    shownN = PAGE;
    renderChips();
    renderList();
    renderTools();
  }
  $('chips').addEventListener('click', e => {
    const b = e.target.closest('[data-t]');
    if (!b || S.status === b.dataset.t) return;
    S.status = b.dataset.t;
    refilter();
  });
  let qT;
  $('q').addEventListener('input', () => {
    renderTools();
    clearTimeout(qT);
    qT = setTimeout(() => {
      if (S.q === $('q').value) return;
      S.q = $('q').value;
      refilter();
    }, 200);
  });
  $('q').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      clearTimeout(qT);
      if (S.q !== $('q').value) {
        S.q = $('q').value;
        refilter();
      }
      $('q').blur();
    }
  });
  $('qClear').addEventListener('click', () => {
    clearTimeout(qT);
    $('q').value = '';
    if (S.q) {
      S.q = '';
      refilter();
    }
    renderTools();
    $('q').focus();
  });
  $('backBtn').addEventListener('click', () => {
    if (history.length > 1) history.back();
    else go(DASH_URL);
  });
  $('inv').addEventListener('click', e => {
    if (e.target.closest('#cpName')) copy(uname, 'Username copied');
    else if (e.target.closest('#cpMsg')) copy(inviteText(uname), 'Invite message copied');
    else if (e.target.closest('#shareBtn')) shareInvite();
  });
  $('list').addEventListener('click', e => {
    const r = e.target.closest('.rf');
    if (r) {
      openDetail(r.dataset.key);
      return;
    }
    if (e.target.closest('#retry')) fetchFirst(false, true);
    else if (e.target.closest('#reload')) fetchFirst(true, true);
    else if (e.target.closest('#emptyShare')) shareInvite();
    else if (e.target.closest('#clearF')) {
      S.status = 'all';
      S.q = '';
      $('q').value = '';
      refilter();
    }
  });
  /* a small tap feedback on every button, same as the other pages */
  document.addEventListener('click', e => {
    if (e.target.closest('button')) feedback('tap');
  }, true);
  window.addEventListener('scroll', () => {
    const tb = $('topbar');
    if (tb) tb.classList.toggle('scrolled', window.scrollY > 8);
  }, {
    passive: true
  });

  function applyTheme(d) {
    document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light');
    store.set('sh_dark', d ? '1' : '0');
    $('themeBtn').innerHTML = ico(d ? 'sun' : 'moon');
  }
  $('themeBtn').addEventListener('click', () => applyTheme(document.documentElement.getAttribute('data-theme') !== 'dark'));

  /* Same hooks as the other pages. Back: true = the page closed something, false = the app goes back as usual. */
  window.__subhubHandleBack = () => {
    if (openCtl) {
      openCtl.close();
      return true;
    }
    return false;
  };
  window.SubHubBack = window.__subhubHandleBack;
  window.__subhubRefresh = function() { // pull to refresh: replaced in place, the page never reloads
    const done = () => {
      try {
        if (window.AndroidApp && window.AndroidApp.refreshDone) window.AndroidApp.refreshDone();
      } catch (e) {}
    };
    fetchFirst(true, true).then(done, done);
    return true;
  };
  /* the user came back to the app */
  window.__subhubAppResumed = function() {
    if (!loading && Date.now() - lastFetch > REVALIDATE_MS) fetchFirst(true);
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !loading && Date.now() - lastFetch > 120000) fetchFirst(true);
  });

  /* ============================================================================
     8. START
  ============================================================================ */
  if (!store.get(TOKEN_KEY)) {
    goLogin();
    return;
  }
  store.del('sh_ref_cache'); // the old cache had a different shape
  fillIcons();
  $('themeBtn').innerHTML = ico(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon');
  renderChips();
  renderTools();
  $('sum').innerHTML = '<div class="sk" style="height:150px;background-color:rgba(255,255,255,.08)"></div>';
  if (referralAvailable) {
    uname = savedUsername();
    $('inv').hidden = false;
    renderInvite();
  }
  load();
})();
