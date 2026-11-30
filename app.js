import { firebaseConfig } from './config.js?v=1';

/* =========================================================
   Spotter — Phase 1
   Auth, team pairing, weekly goals, workout log, rings + pace,
   feed with reactions, nudges, settings.
   ========================================================= */

const DEMO = String(firebaseConfig.apiKey || '').startsWith('PASTE') || new URLSearchParams(location.search).has('demo');
const COLORS = { ember: '#FF6B3D', lagoon: '#22B8A8' };
const TYPES = [
  { id: 'lift', e: '🏋️', l: 'Lift' }, { id: 'run', e: '🏃', l: 'Run' },
  { id: 'walk', e: '🚶', l: 'Walk' }, { id: 'cycle', e: '🚴', l: 'Cycle' },
  { id: 'class', e: '🤸', l: 'Class' }, { id: 'yoga', e: '🧘', l: 'Yoga' },
  { id: 'sport', e: '⚽', l: 'Sport' }, { id: 'other', e: '✨', l: 'Other' }
];
const INTENSITY = ['Easy', 'Solid', 'Brutal'];
const REACTIONS = ['🔥', '💪', '👏', '😤'];
const HISTORY_DAYS = 120;
const NUDGE_COOLDOWN_MS = 60 * 60 * 1000;

const S = {
  user: null, hid: null, hh: null, workouts: [], workoutsLoaded: false,
  tab: 'home', onboard: 'choose', authMode: 'main', unsub: [],
  draft: null, ringPrev: {}, pendingRender: false, busy: false
};
let api;

/* ---------- Icons ---------- */
const I = {
  home: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
  feed: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>',
  user: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
  plus: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  flame: '<svg class="icon" style="width:14px;height:14px" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2s5 4.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 1-3.5S9 11 10.5 11C10.5 7 12 2 12 2z"/></svg>',
  copy: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  x: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  google: '<svg class="icon" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>'
};

/* ---------- Utils ---------- */
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const weekStart = (d) => { const x = startOfDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const dayIdx = (d) => (d.getDay() + 6) % 7; // Mon = 0
const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 86400000);
const firstName = (s) => String(s || '').trim().split(/\s+/)[0] || '';
const fmtShort = (d) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const fmtTime = (ms) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const makeCode = () => { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 6; i++) c += a[Math.floor(Math.random() * a.length)]; return c; };
function setPath(obj, path, val) {
  const keys = path.split('.'); let o = obj;
  for (let i = 0; i < keys.length - 1; i++) { o[keys[i]] = o[keys[i]] && typeof o[keys[i]] === 'object' ? o[keys[i]] : {}; o = o[keys[i]]; }
  o[keys[keys.length - 1]] = val;
}

/* ---------- Derived state ---------- */
const meId = () => S.user?.uid;
const partnerId = () => (S.hh?.members || []).find((u) => u !== meId()) || null;
const info = (uid) => ({ name: 'Partner', color: 'lagoon', goal: 4, ...(S.hh?.memberInfo?.[uid] || {}) });
const colorOf = (uid) => COLORS[info(uid).color] || COLORS.lagoon;
const minMinutes = () => S.hh?.settings?.minMinutes ?? 20;
const counts = (w) => Number(w.minutes) >= minMinutes();

function countedDays(uid, ws) {
  const a = ymd(ws), b = ymd(addDays(ws, 6));
  const set = new Set();
  for (const w of S.workouts) if (w.uid === uid && w.date >= a && w.date <= b && counts(w)) set.add(w.date);
  return set;
}
const weekCount = (uid, ws) => countedDays(uid, ws).size;

function pace(uid) {
  const goal = info(uid).goal || 4;
  const now = new Date(), ws = weekStart(now), ti = dayIdx(now);
  const days = countedDays(uid, ws), done = days.size;
  const left = goal - done;
  if (left <= 0) return { done, goal, cls: 's-win', text: done > goal ? `Goal hit +${done - goal}` : 'Goal hit' };
  const avail = (7 - ti) - (days.has(ymd(now)) ? 1 : 0);
  if (left > avail) return { done, goal, cls: 's-bad', text: 'Out of reach' };
  if (left === avail) return { done, goal, cls: 's-warn', text: avail === 1 ? 'Needs today' : 'No rest days left' };
  const expected = Math.floor((goal * ti) / 7);
  if (done >= expected) return { done, goal, cls: 's-go', text: 'On pace' };
  return { done, goal, cls: 's-warn', text: `Needs ${left} in ${plural(avail, 'day')}` };
}

function bothHit(ws) {
  const p = partnerId(); if (!p) return false;
  return weekCount(meId(), ws) >= info(meId()).goal && weekCount(p, ws) >= info(p).goal;
}
function streak() {
  if (!partnerId()) return 0;
  const cutoff = addDays(new Date(), -HISTORY_DAYS + 7);
  let s = 0, ws = addDays(weekStart(new Date()), -7);
  while (ws >= cutoff && bothHit(ws)) { s++; ws = addDays(ws, -7); }
  if (bothHit(weekStart(new Date()))) s++;
  return s;
}

/* ---------- Toast / confetti ---------- */
let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = $('#confetti'), ctx = cv.getContext('2d'), dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.scale(dpr, dpr);
  const cols = [COLORS.ember, COLORS.lagoon, '#F5B83D', '#8E5BFF', '#F6F3EE'];
  const ps = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 13, vy: -Math.random() * 13 - 4,
    r: Math.random() * 6 + 4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
    c: cols[Math.floor(Math.random() * cols.length)]
  }));
  const t0 = performance.now();
  (function frame(t) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of ps) {
      p.vy += 0.38; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c;
      ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); ctx.restore();
    }
    if (t - t0 < 2200) requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(t0);
}

/* ---------- Sheet (iOS-safe scroll lock) ---------- */
let lockedY = 0;
function lockScroll() {
  lockedY = window.scrollY;
  Object.assign(document.body.style, { position: 'fixed', top: `-${lockedY}px`, left: '0', right: '0', width: '100%' });
}
function unlockScroll() {
  Object.assign(document.body.style, { position: '', top: '', left: '', right: '', width: '' });
  window.scrollTo(0, lockedY);
}
function openSheet(html) {
  const root = $('#sheet-root');
  root.innerHTML = `<div class="sheet-backdrop" data-action="close-sheet"></div>
    <div class="sheet" role="dialog" aria-modal="true"><div class="grabber"></div><div id="sheet-body">${html}</div></div>`;
  lockScroll();
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('sheet-open')));
}
function closeSheet() {
  const root = $('#sheet-root');
  if (!root.innerHTML) return;
  root.classList.remove('sheet-open'); S.draft = null;
  setTimeout(() => { root.innerHTML = ''; unlockScroll(); if (S.pendingRender) render(); }, 280);
}
const sheetOpen = () => !!$('#sheet-root').innerHTML;

/* ---------- Render ---------- */
function render() {
  const a = document.activeElement;
  if (a && a.closest && a.closest('#app') && /INPUT|TEXTAREA/.test(a.tagName)) { S.pendingRender = true; return; }
  S.pendingRender = false;
  const app = $('#app');
  if (!api) { app.innerHTML = splash(); return; }
  if (!S.user) { app.innerHTML = authView(); return; }
  if (!S.hid) { app.innerHTML = onboardView(); return; }
  if (!S.hh || !S.workoutsLoaded) { app.innerHTML = splash(); return; }

  const root = document.documentElement.style;
  root.setProperty('--me', colorOf(meId()));
  root.setProperty('--them', partnerId() ? colorOf(partnerId()) : COLORS.lagoon);

  const body = S.tab === 'feed' ? feedView() : S.tab === 'you' ? youView() : homeView();
  app.innerHTML = `<main class="screen fade-in">${DEMO ? '<div class="demo-banner">Demo mode: sample data. Add your Firebase config to go live.</div>' : ''}${body}</main>
    ${S.tab === 'feed' ? `<button class="fab" data-action="log" aria-label="Log workout">${I.plus}</button>` : ''}
    <nav class="nav"><div class="nav-inner">
      ${navBtn('home', 'Home', I.home)}${navBtn('feed', 'Feed', I.feed)}${navBtn('you', 'You', I.user)}
    </div></nav>`;
  animateRings();
}
const navBtn = (id, label, icon) => `<button class="${S.tab === id ? 'on' : ''}" data-action="tab" data-tab="${id}" aria-label="${label}">${icon}<span>${label}</span></button>`;
const splash = () => '<div class="splash"><img src="icons/logo.svg" alt="" width="72" height="72"></div>';

/* ---------- Auth ---------- */
function authView() {
  const email = S.authMode === 'email';
  return `<div class="auth fade-in">
    <img class="auth-logo" src="icons/logo.svg" alt="Spotter logo">
    <h1>Spotter</h1>
    <p class="tag">Keep each other honest.</p>
    ${email ? `
      <label class="field"><span>Email</span><input class="input" id="em" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com"></label>
      <label class="field"><span>Password</span><input class="input" id="pw" type="password" autocomplete="current-password" placeholder="At least 6 characters"></label>
      <div class="err" id="auth-err"></div>
      <div class="stack">
        <button class="btn btn-primary" data-action="email-in">Sign in</button>
        <button class="btn btn-ghost" data-action="email-up">Create account</button>
        <button class="btn btn-text" data-action="auth-mode" data-mode="main">Back</button>
      </div>` : `
      <div class="err" id="auth-err"></div>
      <button class="btn btn-ghost" data-action="google">${I.google} Continue with Google</button>
      <div class="divider">or</div>
      <button class="btn btn-text" data-action="auth-mode" data-mode="email">Use email and password</button>`}
  </div>`;
}
function authError(e) {
  const map = {
    'auth/invalid-credential': 'Wrong email or password.', 'auth/wrong-password': 'Wrong email or password.',
    'auth/user-not-found': 'No account with that email. Create one instead.', 'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
    'auth/weak-password': 'Password needs at least 6 characters.', 'auth/invalid-email': 'That email doesn\'t look right.',
    'auth/popup-closed-by-user': 'Sign-in was closed. Try again.', 'auth/popup-blocked': 'Popup blocked. Use email and password instead.',
    'auth/unauthorized-domain': 'This domain isn\'t authorized in Firebase yet (see setup step 4).',
    'auth/operation-not-supported-in-this-environment': 'Google sign-in isn\'t supported here. Use email and password.'
  };
  const el = $('#auth-err'); if (el) el.textContent = map[e?.code] || 'Something went wrong. Try again.';
  console.error(e);
}

/* ---------- Onboarding ---------- */
function onboardView() {
  const name = firstName(S.user.displayName) || '';
  if (S.onboard === 'join') {
    return `<div class="auth fade-in">
      <h1 style="font-size:34px">Join your partner</h1>
      <p class="tag">Enter the 6-character code from their Home screen.</p>
      <label class="field"><span>Your name</span><input class="input" id="ob-name" value="${esc(name)}" placeholder="Your first name" autocomplete="given-name"></label>
      <label class="field"><span>Invite code</span><input class="input code-input" id="ob-code" maxlength="6" autocapitalize="characters" autocomplete="off" placeholder="ABC234"></label>
      <div class="err" id="ob-err"></div>
      <div class="stack">
        <button class="btn btn-primary" data-action="join">Join team</button>
        <button class="btn btn-text" data-action="onboard" data-step="choose">Back</button>
      </div>
    </div>`;
  }
  return `<div class="auth fade-in">
    <h1 style="font-size:34px">${name ? `Hey ${esc(name)}` : 'Welcome'}</h1>
    <p class="tag">Spotter works in pairs. One of you starts the team, the other joins with a code.</p>
    <label class="field"><span>Your name</span><input class="input" id="ob-name" value="${esc(name)}" placeholder="Your first name" autocomplete="given-name"></label>
    <div class="err" id="ob-err"></div>
    <button class="choice" data-action="create"><span class="badge" style="background:rgba(255,107,61,.16)">🔥</span><span><strong>Start a team</strong><small>You'll get a code to send your partner</small></span></button>
    <button class="choice" data-action="onboard" data-step="join"><span class="badge" style="background:rgba(34,184,168,.16)">🔑</span><span><strong>Join with a code</strong><small>Your partner already started one</small></span></button>
    <button class="btn btn-text" data-action="signout">Sign out</button>
  </div>`;
}

/* ---------- Home ---------- */
function ringSvg(uid, done, goal) {
  const r = 54, c = 2 * Math.PI * r, pct = Math.min(done / Math.max(goal, 1), 1);
  const target = c * (1 - pct), start = S.ringPrev[uid] ?? c;
  return `<svg viewBox="0 0 132 132" aria-hidden="true">
    <circle class="track" cx="66" cy="66" r="${r}" fill="none" stroke-width="13"/>
    <circle class="prog" data-uid="${uid}" cx="66" cy="66" r="${r}" fill="none" stroke="${colorOf(uid)}" stroke-width="13" stroke-linecap="round"
      stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${start.toFixed(2)}" data-target="${target.toFixed(2)}" ${pct === 0 ? 'stroke-opacity="0"' : ''}/>
  </svg>`;
}
function animateRings() {
  requestAnimationFrame(() => document.querySelectorAll('.ring .prog').forEach((el) => {
    el.style.strokeDashoffset = el.dataset.target; S.ringPrev[el.dataset.uid] = Number(el.dataset.target);
  }));
}
function ringCard(uid, isMe) {
  const p = pace(uid);
  return `<div class="card ring-card ${p.cls === 's-win' ? 'hit' : ''}">
    <div class="ring">${ringSvg(uid, p.done, p.goal)}<div class="num"><span>${p.done}<small>/${p.goal}</small></span></div></div>
    <div class="ring-name">${isMe ? 'You' : esc(info(uid).name)}</div>
    <div class="status ${p.cls}">${p.text}</div>
    ${!isMe && p.cls !== 's-win' ? `<button class="nudge-btn" data-action="nudge">👀 Nudge</button>` : ''}
  </div>`;
}
function weekStrip() {
  const now = new Date(), ws = weekStart(now), ti = dayIdx(now);
  const people = [meId(), partnerId()].filter(Boolean);
  const head = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => `<div class="d ${i === ti ? 'today' : ''}">${d}</div>`).join('');
  const rows = people.map((uid) => {
    const days = countedDays(uid, ws);
    const cells = Array.from({ length: 7 }, (_, i) => {
      const d = ymd(addDays(ws, i));
      if (days.has(d)) return `<div class="dot" style="background:${colorOf(uid)}">✓</div>`;
      return `<div class="dot ${i > ti ? 'future' : ''}"></div>`;
    }).join('');
    return `<div class="who">${uid === meId() ? 'You' : esc(info(uid).name)}</div>${cells}`;
  }).join('');
  return `<div class="card"><div class="week"><div></div>${head}${rows}</div></div>`;
}
function homeView() {
  const now = new Date(), ws = weekStart(now), daysLeft = 7 - dayIdx(now);
  const p = partnerId(), st = streak(), set = S.hh.settings || {};
  const nudge = S.hh.nudges?.[meId()];
  const recent = sortedWorkouts().slice(0, 3);
  return `
    <header class="topbar">
      <div><div class="eyebrow">Week of ${fmtShort(ws)} · ${plural(daysLeft, 'day')} left</div><h1 class="title">This week</h1></div>
      ${st > 0 ? `<span class="pill pill-gold">${I.flame} ${plural(st, 'week')}</span>` : ''}
    </header>
    <div class="stack">
      ${nudge ? `<div class="banner banner-nudge"><span style="font-size:24px">👀</span><div class="grow"><strong>${esc(info(nudge.from).name)} nudged you</strong>${fmtTime(nudge.at)} · time to move</div><button data-action="dismiss-nudge" aria-label="Dismiss">${I.x}</button></div>` : ''}
      ${!p ? `<div class="card"><div class="eyebrow">Invite your partner</div><div class="big-code">${esc(S.hh.inviteCode)}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><button class="btn btn-ghost" data-action="copy-code">${I.copy} Copy</button><button class="btn btn-primary" data-action="share-code">Send code</button></div>
        <p class="muted" style="font-size:13px;margin:12px 2px 0">They open Spotter, choose "Join with a code", and enter this.</p></div>` : ''}
      <div class="rings">
        ${ringCard(meId(), true)}
        ${p ? ringCard(p, false) : `<div class="card ring-card" style="display:grid;place-items:center"><div><div style="font-size:34px">⏳</div><div class="ring-name" style="margin-top:8px">Waiting for partner</div><div class="status muted">Send them the code</div></div></div>`}
      </div>
      ${weekStrip()}
      <button class="stakes" data-action="tab" data-tab="you">
        <div class="lbl">On the line</div>
        <div class="what">${esc(set.stakes || 'Loser buys dinner')}</div>
        <div class="sub">Both hit it: ${esc(set.jar || 'Date night out')}</div>
      </button>
      <button class="btn btn-primary" data-action="log">${I.plus} Log workout</button>
    </div>
    ${recent.length ? `<div class="section-label">Recent</div>${recent.map(entryHtml).join('')}
      <button class="btn btn-text" data-action="tab" data-tab="feed">See all activity</button>` : ''}
  `;
}

/* ---------- Feed ---------- */
function sortedWorkouts() {
  return [...S.workouts].sort((a, b) => (b.date.localeCompare(a.date)) || ((b.createdAt || 0) - (a.createdAt || 0)));
}
function dayLabel(dateStr) {
  const diff = daysBetween(parseYmd(dateStr), new Date());
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return parseYmd(dateStr).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}
function entryHtml(w) {
  const mine = w.uid === meId(), who = info(w.uid), t = TYPES.find((x) => x.id === w.type) || TYPES[7];
  const reactions = w.reactions || {};
  const got = Object.entries(reactions).filter(([u, r]) => u !== w.uid && r).map(([, r]) => r);
  const backdated = w.createdAt && ymd(new Date(w.createdAt)) !== w.date;
  return `<div class="entry" ${mine ? `data-action="edit" data-id="${esc(w.id)}" role="button" tabindex="0"` : ''}>
    <div class="avatar" style="background:${colorOf(w.uid)}">${esc((who.name || '?')[0].toUpperCase())}</div>
    <div class="body">
      <div class="line1"><span class="name">${mine ? 'You' : esc(who.name)}</span><span class="time">${backdated ? 'Backdated' : w.createdAt ? fmtTime(w.createdAt) : ''}</span></div>
      <div class="what">${t.e} ${t.l} · <b>${Number(w.minutes)}</b> min</div>
      ${w.note ? `<div class="note">${esc(w.note)}</div>` : ''}
      <div class="meta">
        <span class="tag">${INTENSITY[(w.intensity || 2) - 1]}</span>
        ${counts(w) ? '<span class="tag tag-ok">✓ Counts</span>' : `<span class="tag">Under ${minMinutes()} min</span>`}
        ${mine && got.length ? got.map((r) => `<span class="react-got">${r}</span>`).join('') : ''}
      </div>
      ${!mine ? `<div class="reacts">${REACTIONS.map((r) => `<button class="react ${reactions[meId()] === r ? 'on' : ''}" data-action="react" data-id="${esc(w.id)}" data-r="${r}" aria-label="React ${r}">${r}</button>`).join('')}</div>` : ''}
    </div>
  </div>`;
}
function feedView() {
  const list = sortedWorkouts();
  let html = `<header class="topbar"><div><div class="eyebrow">Both of you · last ${HISTORY_DAYS} days</div><h1 class="title">Feed</h1></div></header>`;
  if (!list.length) {
    return html + `<div class="empty"><div class="big">🏁</div><h3>Log your first workout</h3><p class="muted">Every session shows up here for both of you.</p>
      <button class="btn btn-primary" style="margin-top:18px" data-action="log">${I.plus} Log workout</button></div>`;
  }
  let last = '';
  for (const w of list) {
    if (w.date !== last) { html += `<div class="day-label">${dayLabel(w.date)}</div>`; last = w.date; }
    html += entryHtml(w);
  }
  return html;
}

/* ---------- You / settings ---------- */
function stepper(action, value, label) {
  return `<div class="stepper"><button data-action="${action}" data-d="-1" aria-label="Decrease ${label}">−</button><span class="v">${value}</span><button data-action="${action}" data-d="1" aria-label="Increase ${label}">+</button></div>`;
}
function youView() {
  const m = info(meId()), set = S.hh.settings || {};
  const light = document.documentElement.dataset.theme === 'light';
  return `
    <header class="topbar"><div><div class="eyebrow">Profile and team</div><h1 class="title">You</h1></div></header>
    <div class="card">
      <div class="profile">
        <div class="avatar" style="background:${colorOf(meId())}">${esc((m.name || '?')[0].toUpperCase())}</div>
        <label class="field" style="flex:1;margin:0"><span>Display name</span><input class="input" data-change="name" value="${esc(m.name)}" maxlength="24"></label>
      </div>
      <div class="row" style="margin-top:6px"><div class="k">Your color<small>Your partner gets the other one</small></div>
        <div class="swatches">${Object.entries(COLORS).map(([k, v]) => `<button class="swatch ${m.color === k ? 'on' : ''}" style="background:${v}" data-action="color" data-color="${k}" aria-label="${k}"></button>`).join('')}</div></div>
      <div class="row"><div class="k">Weekly goal<small>Days per week</small></div>${stepper('goal', m.goal, 'goal')}</div>
    </div>

    <div class="section-label">Team rules</div>
    <div class="card">
      <div class="row"><div class="k">Minimum session<small>Shorter workouts are logged but don't count</small></div>${stepper('minmin', `${minMinutes()}m`, 'minimum minutes')}</div>
      <label class="field" style="margin-top:14px"><span>On the line (loser owes)</span><input class="input" data-change="stakes" value="${esc(set.stakes || 'Loser buys dinner')}" maxlength="60"></label>
      <label class="field" style="margin:0"><span>When you both hit it</span><input class="input" data-change="jar" value="${esc(set.jar || 'Date night out')}" maxlength="60"></label>
      <p class="muted" style="font-size:13px;margin:12px 2px 0">One session per day counts toward the goal. Weeks run Monday to Sunday.</p>
    </div>

    ${!partnerId() ? `<div class="section-label">Invite</div><div class="card"><div class="big-code">${esc(S.hh.inviteCode)}</div><button class="btn btn-primary" data-action="share-code">Send code</button></div>` : ''}

    <div class="section-label">App</div>
    <div class="card">
      <div class="row"><div class="k">Light mode</div><button class="switch ${light ? 'on' : ''}" data-action="theme" role="switch" aria-checked="${light}" aria-label="Light mode"></button></div>
      <div class="row"><div class="k">Signed in<small>${esc(S.user.email || 'Demo')}</small></div><button class="btn-text" data-action="signout" style="font-weight:700">Sign out</button></div>
    </div>
    <p class="muted" style="text-align:center;font-size:12px;margin-top:22px">Spotter v1 · Phase 1</p>
  `;
}

/* ---------- Log sheet ---------- */
function openLog(existing) {
  if (existing) {
    const off = daysBetween(parseYmd(existing.date), new Date());
    S.draft = { id: existing.id, type: existing.type, minutes: Number(existing.minutes), intensity: existing.intensity || 2, dayOffset: off, fixedDate: off > 2 ? existing.date : null, note: existing.note || '' };
  } else {
    S.draft = { type: 'lift', minutes: 45, intensity: 2, dayOffset: 0, fixedDate: null, note: '' };
  }
  openSheet(logSheetHtml());
}
function logSheetHtml() {
  const d = S.draft, editing = !!d.id, ok = d.minutes >= minMinutes();
  return `
    <h2>${editing ? 'Edit workout' : 'Log workout'}</h2>
    <div class="types">${TYPES.map((t) => `<button class="type ${d.type === t.id ? 'on' : ''}" data-action="d-type" data-v="${t.id}"><span class="e">${t.e}</span>${t.l}</button>`).join('')}</div>
    <div class="lbl">Duration</div>
    <div class="duration"><button data-action="d-min" data-d="-5" aria-label="Minus 5 minutes">−</button><div class="v">${d.minutes}<small>min</small></div><button data-action="d-min" data-d="5" aria-label="Plus 5 minutes">+</button></div>
    <div class="chips">${[20, 30, 45, 60, 90].map((m) => `<button class="chip ${d.minutes === m ? 'on' : ''}" data-action="d-minset" data-v="${m}">${m}</button>`).join('')}</div>
    <div class="counts-hint">${ok ? '<span class="s-go">✓ Counts toward your week</span>' : `Under ${minMinutes()} min: logged, but won't count`}</div>
    <div class="lbl">How hard</div>
    <div class="seg">${INTENSITY.map((l, i) => `<button class="${d.intensity === i + 1 ? 'on' : ''}" data-action="d-int" data-v="${i + 1}">${l}</button>`).join('')}</div>
    <div class="lbl">When</div>
    ${d.fixedDate ? `<div class="muted">${dayLabel(d.fixedDate)}</div>` : `<div class="seg">${['Today', 'Yesterday', '2 days ago'].map((l, i) => `<button class="${d.dayOffset === i ? 'on' : ''}" data-action="d-day" data-v="${i}">${l}</button>`).join('')}</div>`}
    <div class="lbl">Note</div>
    <input class="input" id="d-note" value="${esc(d.note)}" maxlength="140" placeholder="Leg day, new PR on squats">
    <div class="sheet-actions">
      <button class="btn btn-primary" data-action="save-workout">${editing ? 'Save changes' : 'Log it'}</button>
      ${editing ? '<button class="btn btn-danger" data-action="delete-workout">Delete workout</button>' : ''}
      <button class="btn btn-text" data-action="close-sheet">Cancel</button>
    </div>`;
}
function rerenderSheet() {
  const n = $('#d-note'); if (n && S.draft) S.draft.note = n.value;
  const b = $('#sheet-body'); if (b && S.draft) b.innerHTML = logSheetHtml();
}

/* ---------- Actions ---------- */
const fail = (e) => { console.error(e); toast(e?.code === 'permission-denied' ? 'Permission denied. Check your Firestore rules.' : 'Couldn\'t save. Check your connection.'); };
const hhUpdate = (patch) => api.updateHousehold(S.hid, patch).catch(fail);

const actions = {
  'tab': (el) => { S.tab = el.dataset.tab; render(); window.scrollTo(0, 0); },
  'close-sheet': () => closeSheet(),
  'log': () => openLog(),
  'edit': (el) => { const w = S.workouts.find((x) => x.id === el.dataset.id); if (w) openLog(w); },

  'd-type': (el) => { S.draft.type = el.dataset.v; rerenderSheet(); },
  'd-min': (el) => { S.draft.minutes = Math.min(300, Math.max(5, S.draft.minutes + Number(el.dataset.d))); rerenderSheet(); },
  'd-minset': (el) => { S.draft.minutes = Number(el.dataset.v); rerenderSheet(); },
  'd-int': (el) => { S.draft.intensity = Number(el.dataset.v); rerenderSheet(); },
  'd-day': (el) => { S.draft.dayOffset = Number(el.dataset.v); rerenderSheet(); },

  'save-workout': () => {
    const d = S.draft; if (!d) return;
    d.note = ($('#d-note')?.value || '').trim();
    const date = d.fixedDate || ymd(addDays(new Date(), -d.dayOffset));
    const data = { type: d.type, minutes: d.minutes, intensity: d.intensity, date, note: d.note };
    const ws = weekStart(new Date()), goal = info(meId()).goal;
    const before = weekCount(meId(), ws);
    if (d.id) {
      api.updateWorkout(S.hid, d.id, data).catch(fail);
      toast('Workout updated');
    } else {
      api.addWorkout(S.hid, { ...data, uid: meId(), reactions: {}, createdAt: Date.now() }).catch(fail);
      const isNewDay = date >= ymd(ws) && !countedDays(meId(), ws).has(date) && d.minutes >= minMinutes();
      if (isNewDay && before + 1 === goal) { setTimeout(confetti, 250); toast('Week goal hit 🎉'); }
      else toast(d.minutes >= minMinutes() ? 'Logged 💪' : 'Logged (doesn\'t count toward goal)');
    }
    closeSheet();
  },
  'delete-workout': () => {
    if (!S.draft?.id) return;
    const btn = $('[data-action="delete-workout"]');
    if (btn && !btn.dataset.confirm) { btn.dataset.confirm = '1'; btn.textContent = 'Tap again to delete'; return; }
    api.deleteWorkout(S.hid, S.draft.id).catch(fail); toast('Workout deleted'); closeSheet();
  },
  'react': (el) => {
    const w = S.workouts.find((x) => x.id === el.dataset.id); if (!w) return;
    const cur = w.reactions?.[meId()], next = cur === el.dataset.r ? null : el.dataset.r;
    api.updateWorkout(S.hid, w.id, { [`reactions.${meId()}`]: next }).catch(fail);
    if (navigator.vibrate) navigator.vibrate(10);
  },
  'nudge': () => {
    const p = partnerId(); if (!p) return;
    const prev = S.hh.nudges?.[p];
    if (prev && prev.from === meId() && Date.now() - prev.at < NUDGE_COOLDOWN_MS) { toast('Already nudged. Give it an hour.'); return; }
    hhUpdate({ [`nudges.${p}`]: { from: meId(), at: Date.now() } });
    toast(`Nudged ${info(p).name} 👀`);
  },
  'dismiss-nudge': () => hhUpdate({ [`nudges.${meId()}`]: null }),

  'goal': (el) => { const g = Math.min(7, Math.max(1, info(meId()).goal + Number(el.dataset.d))); if (g !== info(meId()).goal) hhUpdate({ [`memberInfo.${meId()}.goal`]: g }); },
  'minmin': (el) => { const m = Math.min(60, Math.max(10, minMinutes() + 5 * Number(el.dataset.d))); if (m !== minMinutes()) hhUpdate({ 'settings.minMinutes': m }); },
  'color': (el) => {
    const c = el.dataset.color, p = partnerId(); if (info(meId()).color === c) return;
    const patch = { [`memberInfo.${meId()}.color`]: c };
    if (p && info(p).color === c) patch[`memberInfo.${p}.color`] = c === 'ember' ? 'lagoon' : 'ember';
    hhUpdate(patch);
  },
  'theme': () => {
    const light = document.documentElement.dataset.theme !== 'light';
    if (light) document.documentElement.dataset.theme = 'light'; else delete document.documentElement.dataset.theme;
    try { localStorage.setItem('spotter-theme', light ? 'light' : 'dark'); } catch (e) {}
    document.querySelector('meta[name="theme-color"]').content = light ? '#F6F3EE' : '#14161F';
    render();
  },
  'copy-code': async () => { try { await navigator.clipboard.writeText(S.hh.inviteCode); toast('Code copied'); } catch (e) { toast(S.hh.inviteCode); } },
  'share-code': async () => {
    const text = `Join me on Spotter. Our team code is ${S.hh.inviteCode}\n${location.origin}${location.pathname}`;
    if (navigator.share) { try { await navigator.share({ title: 'Spotter', text }); } catch (e) {} }
    else { try { await navigator.clipboard.writeText(text); toast('Invite copied'); } catch (e) { toast(S.hh.inviteCode); } }
  },
  'signout': () => { if (DEMO) { toast('Demo mode: nothing to sign out of'); return; } api.signOut(); },

  'auth-mode': (el) => { S.authMode = el.dataset.mode; render(); },
  'google': () => api.google().catch(authError),
  'email-in': () => { const e = $('#em').value.trim(), p = $('#pw').value; api.emailIn(e, p).catch(authError); },
  'email-up': () => { const e = $('#em').value.trim(), p = $('#pw').value; api.emailUp(e, p).catch(authError); },

  'onboard': (el) => { S.onboard = el.dataset.step; render(); },
  'create': async () => {
    const name = ($('#ob-name')?.value || '').trim();
    if (!name) { $('#ob-err').textContent = 'Add your name first.'; return; }
    if (S.busy) return; S.busy = true;
    try { const hid = await api.createHousehold(meId(), { name, color: 'ember', goal: 4 }); attach(hid); }
    catch (e) { console.error(e); $('#ob-err').textContent = 'Couldn\'t create the team. Check your Firestore rules.'; }
    S.busy = false;
  },
  'join': async () => {
    const name = ($('#ob-name')?.value || '').trim();
    const code = ($('#ob-code')?.value || '').trim().toUpperCase();
    const err = $('#ob-err');
    if (!name) { err.textContent = 'Add your name first.'; return; }
    if (code.length !== 6) { err.textContent = 'Codes are 6 characters.'; return; }
    if (S.busy) return; S.busy = true;
    try { const hid = await api.joinHousehold(meId(), code, { name, color: 'lagoon', goal: 4 }); attach(hid); }
    catch (e) { console.error(e); err.textContent = e.message === 'bad-code' ? 'That code doesn\'t exist. Check it with your partner.' : e.code === 'permission-denied' ? 'That team is already full.' : 'Couldn\'t join. Try again.'; }
    S.busy = false;
  }
};

const changes = {
  name: (v) => { v = v.trim(); if (v && v !== info(meId()).name) hhUpdate({ [`memberInfo.${meId()}.name`]: v }); },
  stakes: (v) => { v = v.trim(); if (v) hhUpdate({ 'settings.stakes': v }); },
  jar: (v) => { v = v.trim(); if (v) hhUpdate({ 'settings.jar': v }); }
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]'); if (!el) return;
  const fn = actions[el.dataset.action]; if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]'); if (el && changes[el.dataset.change]) changes[el.dataset.change](el.value);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheetOpen()) closeSheet();
  if (e.key === 'Enter' && e.target.matches('input[data-change]')) e.target.blur();
  if (e.key === 'Enter' && e.target.id === 'ob-code') actions.join();
  if (e.key === 'Enter' && e.target.id === 'pw') actions['email-in']();
});
document.addEventListener('focusout', () => setTimeout(() => { if (S.pendingRender && !sheetOpen()) render(); }, 0));
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.hh) render(); }); // refresh pace when reopened on a new day

/* ---------- Session wiring ---------- */
function cleanup() { S.unsub.forEach((u) => { try { u(); } catch (e) {} }); S.unsub = []; }
function attach(hid) {
  cleanup();
  S.hid = hid; S.hh = null; S.workouts = []; S.workoutsLoaded = false; S.tab = 'home';
  const onErr = (e) => { console.error(e); toast('Sync error. Check your connection or rules.'); };
  S.unsub.push(api.watchHousehold(hid, (d) => { S.hh = d; if (sheetOpen()) S.pendingRender = true; else render(); }, onErr));
  S.unsub.push(api.watchWorkouts(hid, ymd(addDays(new Date(), -HISTORY_DAYS)), (list) => {
    S.workouts = list; S.workoutsLoaded = true;
    if (sheetOpen()) S.pendingRender = true; else render();
  }, onErr));
  render();
}

/* ---------- Data layers ---------- */
async function firebaseApi() {
  const base = 'https://www.gstatic.com/firebasejs/10.12.2';
  const [A, AU, F] = await Promise.all([import(`${base}/firebase-app.js`), import(`${base}/firebase-auth.js`), import(`${base}/firebase-firestore.js`)]);
  const app = A.initializeApp(firebaseConfig);
  const auth = AU.getAuth(app);
  let db;
  try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch (e) { db = F.getFirestore(app); }
  const { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, onSnapshot, writeBatch, arrayUnion } = F;
  return {
    onAuth: (cb) => AU.onAuthStateChanged(auth, cb),
    google: () => AU.signInWithPopup(auth, new AU.GoogleAuthProvider()),
    emailIn: (e, p) => AU.signInWithEmailAndPassword(auth, e, p),
    emailUp: (e, p) => AU.createUserWithEmailAndPassword(auth, e, p),
    signOut: () => AU.signOut(auth),
    async findHousehold(uid) { const s = await getDoc(doc(db, 'users', uid)); return s.exists() ? s.data().hid : null; },
    async createHousehold(uid, profile) {
      const ref = doc(collection(db, 'households'));
      const code = makeCode();
      const b = writeBatch(db);
      b.set(ref, { members: [uid], memberInfo: { [uid]: profile }, inviteCode: code, settings: { minMinutes: 20, stakes: 'Loser buys dinner', jar: 'Date night out' }, nudges: {}, createdAt: Date.now() });
      b.set(doc(db, 'invites', code), { hid: ref.id, createdBy: uid });
      b.set(doc(db, 'users', uid), { hid: ref.id });
      await b.commit();
      return ref.id;
    },
    async joinHousehold(uid, code, profile) {
      const inv = await getDoc(doc(db, 'invites', code));
      if (!inv.exists()) throw new Error('bad-code');
      const hid = inv.data().hid;
      await updateDoc(doc(db, 'households', hid), { members: arrayUnion(uid), [`memberInfo.${uid}`]: profile });
      await setDoc(doc(db, 'users', uid), { hid });
      deleteDoc(doc(db, 'invites', code)).catch(() => {});
      return hid;
    },
    watchHousehold: (hid, cb, err) => onSnapshot(doc(db, 'households', hid), (s) => cb(s.exists() ? s.data() : null), err),
    watchWorkouts: (hid, since, cb, err) => onSnapshot(query(collection(db, 'households', hid, 'workouts'), where('date', '>=', since)), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), err),
    updateHousehold: (hid, patch) => updateDoc(doc(db, 'households', hid), patch),
    addWorkout: (hid, w) => addDoc(collection(db, 'households', hid, 'workouts'), w),
    updateWorkout: (hid, id, patch) => updateDoc(doc(db, 'households', hid, 'workouts', id), patch),
    deleteWorkout: (hid, id) => deleteDoc(doc(db, 'households', hid, 'workouts', id))
  };
}

function demoApi() {
  const user = { uid: 'me', displayName: 'Ansh', email: 'demo@spotter.app' };
  const hh = {
    members: ['me', 'her'],
    memberInfo: { me: { name: 'Ansh', color: 'ember', goal: 4 }, her: { name: 'Partner', color: 'lagoon', goal: 4 } },
    inviteCode: 'DEMO42', settings: { minMinutes: 20, stakes: 'Loser buys sushi', jar: 'Date night out' }, nudges: {}
  };
  const workouts = []; let n = 0;
  const now = new Date(), types = ['lift', 'run', 'walk', 'class', 'yoga', 'cycle'];
  for (let back = 27; back >= 0; back--) {
    const d = addDays(now, -back), i = dayIdx(d);
    const mk = (uid, ti, mins, note) => workouts.push({ id: `w${++n}`, uid, type: types[ti % types.length], minutes: mins, intensity: 1 + (n % 3), date: ymd(d), note, reactions: n % 3 === 0 ? { [uid === 'me' ? 'her' : 'me']: '🔥' } : {}, createdAt: d.setHours(7 + (n % 12), 15, 0, 0) });
    if ([0, 2, 3, 5].includes(i)) mk('me', back, 45, back === 0 ? 'Push day, felt strong' : '');
    if ([1, 2, 4, 6].includes(i) && back > 0) mk('her', back + 1, 35, back === 1 ? 'Hot girl walk + abs' : '');
  }
  const L = { hh: [], w: [] };
  const emitH = () => L.hh.forEach((cb) => cb(structuredClone(hh)));
  const emitW = () => L.w.forEach((cb) => cb(structuredClone(workouts)));
  return {
    onAuth: (cb) => { setTimeout(() => cb(user), 150); return () => {}; },
    google: async () => {}, emailIn: async () => {}, emailUp: async () => {}, signOut: async () => {},
    findHousehold: async () => 'demo', createHousehold: async () => 'demo', joinHousehold: async () => 'demo',
    watchHousehold: (hid, cb) => { L.hh.push(cb); setTimeout(emitH, 0); return () => {}; },
    watchWorkouts: (hid, since, cb) => { L.w.push(cb); setTimeout(emitW, 0); return () => {}; },
    updateHousehold: async (hid, patch) => { for (const [k, v] of Object.entries(patch)) setPath(hh, k, v); emitH(); },
    addWorkout: async (hid, w) => { workouts.push({ id: `w${++n}`, ...w }); emitW(); },
    updateWorkout: async (hid, id, patch) => { const w = workouts.find((x) => x.id === id); if (w) { for (const [k, v] of Object.entries(patch)) setPath(w, k, v); emitW(); } },
    deleteWorkout: async (hid, id) => { const i = workouts.findIndex((x) => x.id === id); if (i > -1) workouts.splice(i, 1); emitW(); }
  };
}

/* ---------- Boot ---------- */
(async function boot() {
  try { api = DEMO ? demoApi() : await firebaseApi(); }
  catch (e) { console.error(e); $('#app').innerHTML = '<div class="auth"><h1 style="font-size:30px">Can\'t reach Spotter</h1><p class="tag">Check your connection and reopen the app.</p></div>'; return; }
  render();
  api.onAuth(async (user) => {
    cleanup();
    S.user = user; S.hid = null; S.hh = null; S.workouts = []; S.workoutsLoaded = false; S.onboard = 'choose';
    if (!user) { render(); return; }
    try { const hid = await api.findHousehold(user.uid); if (hid) attach(hid); else render(); }
    catch (e) { console.error(e); render(); toast('Couldn\'t load your team. Check your Firestore rules.'); }
  });
})();
