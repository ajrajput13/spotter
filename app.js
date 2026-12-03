import { firebaseConfig } from './config.js?v=3';

/* =========================================================
   Spotter — Phase 2
   Phase 1: auth, pairing, goals, workout log, rings + pace, feed, reactions, nudges.
   Phase 2: weekly settlement, forfeit wheel, owed ledger, rest cards, date-night jar,
            weekly recap, Stakes tab.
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
const WEIGHTS = { 1: 'Rare', 2: 'Normal', 3: 'Common' };
const WHEEL_COLORS = ['#8E5BFF', '#FF6B3D', '#22B8A8', '#F5B83D', '#5B6CFF', '#E2557A'];
const DEFAULT_DECK = [
  { id: 'd1', text: 'Buy dinner', weight: 3 },
  { id: 'd2', text: 'Dishes for 3 days', weight: 3 },
  { id: 'd3', text: 'Coffee runs for a week', weight: 2 },
  { id: 'd4', text: 'Winner picks movies for a week', weight: 2 },
  { id: 'd5', text: '15-minute massage', weight: 2 },
  { id: 'd6', text: "Cook the winner's favorite meal", weight: 2 },
  { id: 'd7', text: 'Plan the next date', weight: 2 },
  { id: 'd8', text: 'Laundry for a week', weight: 1 },
  { id: 'd9', text: "Winner's choice", weight: 1 }
];
const HISTORY_DAYS = 120;
const NUDGE_COOLDOWN_MS = 60 * 60 * 1000;
const RESTS_PER_MONTH = 1;

const S = {
  user: null, hid: null, hh: null,
  workouts: [], workoutsLoaded: false,
  weeks: {}, weeksLoaded: false,
  ledger: [], ledgerLoaded: false,
  tab: 'home', onboard: 'choose', authMode: 'main', unsub: [],
  draft: null, ringPrev: {}, pendingRender: false, busy: false, maint: false, spinning: false
};
let api;

/* ---------- Icons ---------- */
const svg = (d, extra = '') => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const I = {
  home: svg('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'),
  feed: svg('<path d="M3 12h4l3-8 4 16 3-8h4"/>'),
  stakes: svg('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 'stroke-width="2.6"'),
  copy: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>', 'stroke-width="2.2"'),
  flame: '<svg class="icon" style="width:14px;height:14px" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2s5 4.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 1-3.5S9 11 10.5 11C10.5 7 12 2 12 2z"/></svg>',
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
const fmtRange = (id) => { const a = parseYmd(id), b = addDays(a, 6); return `${fmtShort(a)} – ${a.getMonth() === b.getMonth() ? b.getDate() : fmtShort(b)}`; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const makeCode = () => { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let c = ''; for (let i = 0; i < 6; i++) c += a[Math.floor(Math.random() * a.length)]; return c; };
const uid8 = () => Math.random().toString(36).slice(2, 10);
function setPath(obj, path, val) {
  const keys = path.split('.'); let o = obj;
  for (let i = 0; i < keys.length - 1; i++) { o[keys[i]] = o[keys[i]] && typeof o[keys[i]] === 'object' ? o[keys[i]] : {}; o = o[keys[i]]; }
  o[keys[keys.length - 1]] = val;
}
const isStandalone = () => window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

/* ---------- Derived state ---------- */
const meId = () => S.user?.uid;
const partnerId = () => (S.hh?.members || []).find((u) => u !== meId()) || null;
const members = () => [meId(), partnerId()].filter(Boolean);
const info = (uid) => ({ name: 'Partner', color: 'lagoon', goal: 4, ...(S.hh?.memberInfo?.[uid] || {}) });
const nameOf = (uid) => (uid === meId() ? 'You' : info(uid).name);
const colorOf = (uid) => COLORS[info(uid).color] || COLORS.lagoon;
const minMinutes = () => S.hh?.settings?.minMinutes ?? 20;
const counts = (w) => Number(w.minutes) >= minMinutes();
const deck = () => (Array.isArray(S.hh?.forfeitDeck) ? S.hh.forfeitDeck : DEFAULT_DECK);
const jarGoal = () => S.hh?.settings?.jarGoal ?? 5;
const jarCoins = () => S.hh?.jarCoins ?? 0;

const curWeekId = () => ymd(weekStart(new Date()));
const prevWeekId = () => ymd(addDays(weekStart(new Date()), -7));
// The goal that applies to a given week: snapshotted on the week doc so mid-week changes apply next week.
const goalFor = (uid, wid = curWeekId()) => S.weeks[wid]?.goals?.[uid] ?? info(uid).goal ?? 4;
const restFor = (uid, wid = curWeekId()) => !!S.weeks[wid]?.rest?.[uid];
const isSettled = (wid) => S.weeks[wid]?.status === 'settled';
// A week closes for edits at Tuesday 00:00 after it ends (Monday is the grace day for late logs).
const weekClosed = (wid) => new Date() >= addDays(parseYmd(wid), 8);

function countedDays(uid, ws) {
  const a = ymd(ws), b = ymd(addDays(ws, 6));
  const set = new Set();
  for (const w of S.workouts) if (w.uid === uid && w.date >= a && w.date <= b && counts(w)) set.add(w.date);
  return set;
}
const weekCount = (uid, ws) => countedDays(uid, ws).size;

function pace(uid) {
  const wid = curWeekId(), goal = goalFor(uid, wid);
  const now = new Date(), ws = weekStart(now), ti = dayIdx(now);
  const days = countedDays(uid, ws), done = days.size;
  if (done >= goal) return { done, goal, cls: 's-win', text: done > goal ? `Goal hit +${done - goal}` : 'Goal hit' };
  if (restFor(uid, wid)) return { done, goal, cls: 's-rest', text: 'Rest week 😴' };
  const left = goal - done;
  const avail = (7 - ti) - (days.has(ymd(now)) ? 1 : 0);
  if (left > avail) return { done, goal, cls: 's-bad', text: 'Out of reach' };
  if (left === avail) return { done, goal, cls: 's-warn', text: avail === 1 ? 'Needs today' : 'No rest days left' };
  const expected = Math.floor((goal * ti) / 7);
  if (done >= expected) return { done, goal, cls: 's-go', text: 'On pace' };
  return { done, goal, cls: 's-warn', text: `Needs ${left} in ${plural(avail, 'day')}` };
}

// Result of a week from current data (used to settle, and to preview an unsettled week).
function computeResult(wid) {
  const wk = S.weeks[wid] || {}, ws = parseYmd(wid);
  const goals = {}, results = {}, rest = { ...(wk.rest || {}) };
  for (const uid of members()) {
    const goal = wk.goals?.[uid] ?? info(uid).goal ?? 4;
    const done = weekCount(uid, ws), isRest = !!rest[uid];
    goals[uid] = goal;
    results[uid] = { done, hit: done >= goal || isRest, rest: isRest && done < goal };
  }
  const losers = members().filter((u) => !results[u].hit);
  const outcome = losers.length === 0 ? 'both' : losers.length === members().length ? 'none' : 'one';
  const coin = outcome === 'both' && !members().some((u) => results[u].rest);
  return { start: wid, goals, rest, forfeits: wk.forfeits || {}, results, losers, outcome, coin };
}
const weekOutcome = (wid) => (isSettled(wid) ? S.weeks[wid].outcome : S.weeks[wid] ? computeResult(wid).outcome : null);

function streak() {
  if (!partnerId()) return 0;
  let s = 0, ws = addDays(weekStart(new Date()), -7);
  for (let i = 0; i < 260; i++) {
    const id = ymd(ws);
    if (!S.weeks[id] || weekOutcome(id) !== 'both') break;
    s++; ws = addDays(ws, -7);
  }
  const cur = computeResult(curWeekId());
  if (S.weeks[curWeekId()] && members().every((u) => cur.results[u].done >= cur.goals[u])) s++;
  return s;
}

const settledWeeks = () => Object.values(S.weeks).filter((w) => w.status === 'settled').sort((a, b) => b.start.localeCompare(a.start));
const owedSpins = (uid = meId()) => settledWeeks().filter((w) => (w.losers || []).includes(uid) && !w.forfeits?.[uid]);
const openDebts = () => S.ledger.filter((l) => l.status === 'owed').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
function restsUsedThisMonth(uid) {
  const m = ymd(new Date()).slice(0, 7);
  return Object.values(S.weeks).filter((w) => w.rest?.[uid] && w.start.slice(0, 7) === m).length;
}
// Dates you can still log to: current week, or last week until it closes (Monday grace day).
const canLogDate = (d) => !weekClosed(ymd(weekStart(d)));

/* ---------- Week maintenance: open the current week, settle finished ones ---------- */
async function maintainWeeks() {
  if (S.maint || !partnerId() || !S.weeksLoaded || !S.workoutsLoaded || !S.hh) return;
  S.maint = true;
  try {
    const curId = curWeekId();
    if (!S.weeks[curId]) {
      const goals = {}; members().forEach((u) => { goals[u] = info(u).goal ?? 4; });
      await api.ensureWeek(S.hid, curId, { start: curId, goals, rest: {}, forfeits: {}, status: 'open', createdAt: Date.now() });
    }
    const ids = Object.keys(S.weeks).sort();
    if (ids.length) {
      const floor = addDays(weekStart(new Date()), -112);
      let ws = parseYmd(ids[0]); if (ws < floor) ws = floor;
      while (ws < weekStart(new Date())) {
        const id = ymd(ws);
        if (!isSettled(id) && weekClosed(id)) {
          await api.settleWeek(S.hid, id, { ...computeResult(id), status: 'settled', settledAt: Date.now() });
        }
        ws = addDays(ws, 7);
      }
    }
  } catch (e) { console.error('week maintenance', e); }
  finally { S.maint = false; }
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
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
  if (!root.innerHTML || S.spinning) return;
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
  if (!S.hh || !S.workoutsLoaded || !S.weeksLoaded || !S.ledgerLoaded) { app.innerHTML = splash(); return; }

  const root = document.documentElement.style;
  root.setProperty('--me', colorOf(meId()));
  root.setProperty('--them', partnerId() ? colorOf(partnerId()) : COLORS.lagoon);

  const views = { home: homeView, feed: feedView, stakes: stakesView, you: youView };
  const body = (views[S.tab] || homeView)();
  const badge = owedSpins().length + openDebts().filter((l) => l.owedBy !== meId()).length;
  app.innerHTML = `<main class="screen fade-in">${DEMO ? '<div class="demo-banner">Demo mode: sample data, nothing is saved.</div>' : ''}${body}</main>
    ${S.tab === 'feed' ? `<button class="fab" data-action="log" aria-label="Log workout">${I.plus}</button>` : ''}
    <nav class="nav"><div class="nav-inner">
      ${navBtn('home', 'Home', I.home)}${navBtn('feed', 'Feed', I.feed)}${navBtn('stakes', 'Stakes', I.stakes, badge)}${navBtn('you', 'You', I.user)}
    </div></nav>`;
  animateRings();
  maintainWeeks();
}
const navBtn = (id, label, icon, badge = 0) => `<button class="${S.tab === id ? 'on' : ''}" data-action="tab" data-tab="${id}" aria-label="${label}"><span class="nav-ic">${icon}${badge ? `<span class="nav-badge">${badge}</span>` : ''}</span><span>${label}</span></button>`;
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
        <button class="btn btn-text" data-action="reset-pw">Forgot password?</button>
        <button class="btn btn-text" data-action="auth-mode" data-mode="main">Back</button>
      </div>
      <p class="muted" style="font-size:13px;text-align:center;margin-top:6px">Signed up with Google? That account has no password. Use Continue with Google, or tap Forgot password to set one.</p>` : `
      <div class="err" id="auth-err"></div>
      <button class="btn btn-ghost" data-action="google">${I.google} Continue with Google</button>
      <div class="divider">or</div>
      <button class="btn btn-text" data-action="auth-mode" data-mode="email">Use email and password</button>`}
  </div>`;
}
function authError(e) {
  const map = {
    'auth/invalid-credential': 'Wrong email or password. If you signed up with Google, use Continue with Google instead.', 'auth/wrong-password': 'Wrong email or password.',
    'auth/missing-password': 'Enter your password.', 'auth/too-many-requests': 'Too many tries. Wait a minute and try again.',
    'auth/network-request-failed': 'No connection. Check your internet and try again.',
    'auth/requires-recent-login': 'For security, sign out and back in, then try again.',
    'auth/provider-already-linked': 'You already have a password.', 'auth/credential-already-in-use': 'That email is already used by another account.',
    'auth/user-not-found': 'No account with that email. Create one instead.', 'auth/email-already-in-use': 'That email already has an account (maybe through Google). Sign in, use Continue with Google, or tap Forgot password.',
    'auth/weak-password': 'Password needs at least 6 characters.', 'auth/invalid-email': 'That email doesn\'t look right.',
    'auth/popup-closed-by-user': 'Sign-in was closed. Try again.', 'auth/popup-blocked': 'Popup blocked. Use email and password instead.',
    'auth/unauthorized-domain': 'This domain isn\'t authorized in Firebase yet.',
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
    ${!isMe && !['s-win', 's-rest'].includes(p.cls) ? `<button class="nudge-btn" data-action="nudge">👀 Nudge</button>` : ''}
  </div>`;
}
function weekStrip() {
  const now = new Date(), ws = weekStart(now), ti = dayIdx(now);
  const head = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => `<div class="d ${i === ti ? 'today' : ''}">${d}</div>`).join('');
  const rows = members().map((uid) => {
    const days = countedDays(uid, ws);
    const cells = Array.from({ length: 7 }, (_, i) => {
      const d = ymd(addDays(ws, i));
      if (days.has(d)) return `<div class="dot" style="background:${colorOf(uid)}">✓</div>`;
      return `<div class="dot ${i > ti ? 'future' : ''}"></div>`;
    }).join('');
    return `<div class="who">${esc(nameOf(uid))}</div>${cells}`;
  }).join('');
  return `<div class="card"><div class="week"><div></div>${head}${rows}</div></div>`;
}
function recapCard() {
  const last = settledWeeks()[0];
  if (!last || lsGet(`spotter-recap-${last.start}`)) return '';
  const rows = members().map((u) => {
    const r = last.results?.[u]; if (!r) return '';
    const mark = r.rest ? '😴 rest' : r.hit ? '<span class="s-go">✓</span>' : '<span class="s-bad">✗</span>';
    return `<div class="recap-row"><span class="avatar sm" style="background:${colorOf(u)}">${esc(nameOf(u)[0])}</span><span class="grow">${esc(nameOf(u))}</span><b>${r.done}/${last.goals?.[u] ?? '?'}</b> ${mark}</div>`;
  }).join('');
  const line = last.outcome === 'both'
    ? (last.coin ? 'Both hit it. A coin went in the jar 🪙' : 'Both covered. The streak holds.')
    : last.outcome === 'none' ? 'Both missed. You each spin the wheel.'
      : `${esc(nameOf(last.losers[0]))} ${last.losers[0] === meId() ? 'spin' : 'spins'} the wheel.`;
  return `<div class="card recap fade-in">
    <div class="recap-head"><div><div class="eyebrow">${fmtRange(last.start)}</div><h3>Weekly recap</h3></div><button data-action="dismiss-recap" data-id="${last.start}" aria-label="Dismiss">${I.x}</button></div>
    ${rows}<p class="recap-line">${line}</p></div>`;
}
function homeView() {
  const now = new Date(), ws = weekStart(now), daysLeft = 7 - dayIdx(now);
  const p = partnerId(), st = streak(), set = S.hh.settings || {};
  const nudge = S.hh.nudges?.[meId()];
  const recent = sortedWorkouts().slice(0, 3);
  const spins = owedSpins(), debtsToMe = openDebts().filter((l) => l.owedBy !== meId());
  const graceDay = p && dayIdx(now) === 0 && S.weeks[prevWeekId()] && !isSettled(prevWeekId());
  const coins = jarCoins(), goal = jarGoal();
  return `
    <header class="topbar">
      <div><div class="eyebrow">Week of ${fmtShort(ws)} · ${plural(daysLeft, 'day')} left</div><h1 class="title">This week</h1></div>
      ${st > 0 ? `<span class="pill pill-gold">${I.flame} ${plural(st, 'week')}</span>` : ''}
    </header>
    <div class="stack">
      ${spins.length ? `<button class="banner banner-spin" data-action="open-wheel" data-week="${spins[0].start}"><span style="font-size:26px">🎡</span><div class="grow"><strong>You missed ${fmtRange(spins[0].start)}</strong>Time to spin the forfeit wheel</div><span class="go">Spin</span></button>` : ''}
      ${nudge ? `<div class="banner banner-nudge"><span style="font-size:24px">👀</span><div class="grow"><strong>${esc(info(nudge.from).name)} nudged you</strong>${fmtTime(nudge.at)} · time to move</div><button data-action="dismiss-nudge" aria-label="Dismiss">${I.x}</button></div>` : ''}
      ${graceDay ? `<div class="banner"><span style="font-size:22px">⏰</span><div class="grow"><strong>Last week closes tonight</strong>Log anything you missed before midnight.</div></div>` : ''}
      ${recapCard()}
      ${debtsToMe.length ? `<button class="banner" data-action="tab" data-tab="stakes"><span style="font-size:22px">🧾</span><div class="grow"><strong>${esc(info(p).name)} owes you ${plural(debtsToMe.length, 'forfeit')}</strong>${esc(debtsToMe[0].text)}${debtsToMe.length > 1 ? ' and more' : ''}</div><span class="go">View</span></button>` : ''}
      ${!p ? `<div class="card"><div class="eyebrow">Invite your partner</div><div class="big-code">${esc(S.hh.inviteCode)}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><button class="btn btn-ghost" data-action="copy-code">${I.copy} Copy</button><button class="btn btn-primary" data-action="share-code">Send code</button></div>
        <p class="muted" style="font-size:13px;margin:12px 2px 0">They open Spotter, choose "Join with a code", and enter this.</p></div>` : ''}
      <div class="rings">
        ${ringCard(meId(), true)}
        ${p ? ringCard(p, false) : `<div class="card ring-card" style="display:grid;place-items:center"><div><div style="font-size:34px">⏳</div><div class="ring-name" style="margin-top:8px">Waiting for partner</div><div class="status muted">Send them the code</div></div></div>`}
      </div>
      ${weekStrip()}
      <button class="stakes" data-action="tab" data-tab="stakes">
        <div class="lbl">On the line</div>
        <div class="what">Miss it, spin the wheel</div>
        <div class="sub">${deck().length} forfeits in the deck · Both hit it: jar +1</div>
        <div class="jar-mini">${Array.from({ length: goal }, (_, i) => `<span class="coin ${i < coins ? 'on' : ''}"></span>`).join('')}<span class="jar-label">${Math.min(coins, goal)}/${goal} → ${esc(set.jar || 'Date night out')}</span></div>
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

/* ---------- Stakes ---------- */
function stakesView() {
  const p = partnerId(), set = S.hh.settings || {};
  const coins = jarCoins(), goal = jarGoal(), full = coins >= goal;
  const spins = owedSpins();
  const debts = openDebts();
  const curWk = S.weeks[curWeekId()];
  const restsLeft = Math.max(0, RESTS_PER_MONTH - restsUsedThisMonth(meId()));
  const myPace = pace(meId());
  const monthName = new Date().toLocaleDateString(undefined, { month: 'long' });
  const weeks = settledWeeks().slice(0, 12);
  const allForfeits = S.ledger.filter((l) => l.type === 'forfeit');

  const debtRow = (l) => {
    const mine = l.owedBy === meId();
    return `<div class="debt">
      <span class="avatar sm" style="background:${colorOf(l.owedBy)}">${esc(nameOf(l.owedBy)[0])}</span>
      <div class="grow"><strong>${esc(l.text)}</strong><small>${mine ? 'You owe' : `${esc(info(l.owedBy).name)} owes you`} · ${fmtRange(l.weekId)}</small></div>
      ${mine ? '<span class="tag">Waiting</span>' : `<button class="mini-btn" data-action="mark-paid" data-id="${esc(l.id)}">Mark paid</button>`}
    </div>`;
  };

  return `
    <header class="topbar"><div><div class="eyebrow">Forfeits, rewards, history</div><h1 class="title">Stakes</h1></div></header>
    ${!p ? '<div class="card muted">Stakes start once your partner joins.</div>' : ''}

    ${spins.length ? `<button class="banner banner-spin" data-action="open-wheel" data-week="${spins[0].start}" style="margin-bottom:14px"><span style="font-size:26px">🎡</span><div class="grow"><strong>Spin for ${fmtRange(spins[0].start)}</strong>You missed your goal that week</div><span class="go">Spin</span></button>` : ''}

    <div class="card jar">
      <div class="jar-top"><div><div class="eyebrow">Date-night jar</div><h3>${esc(set.jar || 'Date night out')}</h3></div><div class="jar-count">${Math.min(coins, goal)}<small>/${goal}</small></div></div>
      <div class="coins">${Array.from({ length: goal }, (_, i) => `<span class="coin big ${i < coins ? 'on' : ''}">${i < coins ? '🪙' : ''}</span>`).join('')}</div>
      <p class="muted" style="font-size:13px;margin:10px 2px 0">${full ? 'The jar is full. Go enjoy it, then cash it in.' : 'A coin drops in every week you both hit your goals (rest weeks don\'t earn coins).'}</p>
      ${full ? `<button class="btn btn-primary" style="margin-top:12px;background:var(--gold)" data-action="cash-jar">We did it, cash in</button>` : ''}
      <label class="field" style="margin:14px 0 0"><span>Reward</span><input class="input" data-change="jar" value="${esc(set.jar || 'Date night out')}" maxlength="60"></label>
      <div class="row" style="padding-bottom:0"><div class="k">Coins to fill</div>${stepper('jargoal', goal, 'jar size')}</div>
    </div>

    <div class="section-label">Owed</div>
    ${debts.length ? `<div class="card list">${debts.map(debtRow).join('')}</div>` : '<div class="card muted" style="font-size:14px">All square. Nobody owes anything.</div>'}

    ${p ? `<div class="section-label">Rest card</div>
    <div class="card">
      <div class="row" style="padding:0;border:0">
        <div class="k">${restsLeft} left in ${monthName}<small>Excuses one week (sick, travel). No forfeit, streak holds, no jar coin.</small></div>
        ${restFor(meId()) ? '<span class="tag">Used this week</span>'
          : myPace.cls === 's-win' ? '<span class="tag tag-ok">Goal hit</span>'
            : restsLeft > 0 && curWk ? '<button class="mini-btn" data-action="use-rest">Use this week</button>'
              : '<span class="tag">None left</span>'}
      </div>
    </div>` : ''}

    <div class="section-label">Forfeit deck</div>
    <div class="card list">
      ${deck().map((f) => `<div class="deck-row">
        <span class="grow">${esc(f.text)}</span>
        <button class="weight w${f.weight}" data-action="deck-weight" data-id="${esc(f.id)}">${WEIGHTS[f.weight] || 'Normal'}</button>
        <button class="icon-btn" data-action="deck-del" data-id="${esc(f.id)}" aria-label="Remove ${esc(f.text)}">${I.x}</button>
      </div>`).join('')}
      <div class="deck-add"><input class="input" id="deck-new" maxlength="48" placeholder="Add a forfeit"><button class="mini-btn" data-action="deck-add">Add</button></div>
      <p class="muted" style="font-size:12px;margin:10px 2px 0">Common forfeits take up 3× the wheel space of rare ones. Tap the label to change it.</p>
    </div>

    ${weeks.length ? `<div class="section-label">History</div>
    <div class="card list">
      ${weeks.map((w) => `<div class="hist">
        <div class="hist-top"><strong>${fmtRange(w.start)}</strong><span class="tag ${w.outcome === 'both' ? 'tag-ok' : ''}">${w.outcome === 'both' ? (w.coin ? '🪙 Both hit' : 'Both covered') : w.outcome === 'none' ? 'Both missed' : 'One missed'}</span></div>
        <div class="hist-people">${Object.keys(w.results || {}).map((u) => {
          const r = w.results[u];
          return `<span class="hp" style="--c:${colorOf(u)}">${esc(nameOf(u))} ${r.done}/${w.goals?.[u] ?? '?'} ${r.rest ? '😴' : r.hit ? '✓' : '✗'}${w.forfeits?.[u] ? ` · ${esc(w.forfeits[u])}` : ''}</span>`;
        }).join('')}</div>
      </div>`).join('')}
    </div>
    ${p ? `<div class="tally">${members().map((u) => `<div class="card tally-card"><div class="eyebrow">${esc(nameOf(u))} owed</div><div class="tally-n" style="color:${colorOf(u)}">${allForfeits.filter((l) => l.owedBy === u).length}</div></div>`).join('')}</div>` : ''}` : ''}
  `;
}

/* ---------- Wheel ---------- */
function wheelSvg(items) {
  const total = items.reduce((s, f) => s + (f.weight || 2), 0);
  const cx = 150, cy = 150, r = 146;
  const pt = (a) => [cx + r * Math.sin(a * Math.PI / 180), cy - r * Math.cos(a * Math.PI / 180)];
  let a0 = 0, out = '';
  items.forEach((f, i) => {
    const span = (360 * (f.weight || 2)) / total, a1 = a0 + span, mid = a0 + span / 2;
    const col = WHEEL_COLORS[i % WHEEL_COLORS.length];
    if (items.length === 1) out += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}"/>`;
    else {
      const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
      out += `<path d="M${cx},${cy} L${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 ${span > 180 ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)} Z" fill="${col}" stroke="#14161F" stroke-width="2"/>`;
    }
    const label = f.text.length > 18 ? f.text.slice(0, 17) + '…' : f.text;
    out += `<g transform="rotate(${(mid - 90).toFixed(2)} ${cx} ${cy})"><text x="${cx + 28}" y="${cy}" dominant-baseline="middle" font-family="Manrope, sans-serif" font-weight="700" font-size="${span < 25 ? 9.5 : 11}" fill="#14161F">${esc(label)}</text></g>`;
    f._a0 = a0; f._a1 = a1; a0 = a1;
  });
  return `<svg viewBox="0 0 300 300" class="wheel-svg" id="wheel">${out}<circle cx="${cx}" cy="${cy}" r="22" fill="#14161F"/><circle cx="${cx}" cy="${cy}" r="8" fill="#F5B83D"/></svg>`;
}
function openWheel(weekId) {
  const items = deck().map((f) => ({ ...f }));
  if (!items.length) { toast('Add at least one forfeit to the deck first'); S.tab = 'stakes'; render(); return; }
  S.wheel = { weekId, items, result: null };
  openSheet(`
    <h2>Forfeit wheel</h2>
    <p class="muted" style="margin:-8px 0 16px">You missed ${fmtRange(weekId)}. Whatever it lands on, you owe ${esc(info(partnerId()).name)}.</p>
    <div class="wheel-wrap"><div class="wheel-pointer"></div><div class="wheel-rot" id="wheel-rot">${wheelSvg(items)}</div></div>
    <div id="wheel-result" class="wheel-result"></div>
    <div class="sheet-actions" id="wheel-actions">
      <button class="btn btn-primary" data-action="spin" style="background:var(--plum);color:#fff">Spin</button>
      <button class="btn btn-text" data-action="close-sheet">Later</button>
    </div>`);
}
function doSpin() {
  const W = S.wheel; if (!W || S.spinning || W.result) return;
  const total = W.items.reduce((s, f) => s + (f.weight || 2), 0);
  let roll = Math.random() * total, pick = W.items[W.items.length - 1];
  for (const f of W.items) { roll -= (f.weight || 2); if (roll <= 0) { pick = f; break; } }
  const landAt = pick._a0 + (pick._a1 - pick._a0) * (0.2 + Math.random() * 0.6);
  const rot = 360 * 6 + (360 - landAt);
  const el = $('#wheel-rot');
  S.spinning = true;
  $('#wheel-actions').innerHTML = '<div class="muted" style="text-align:center;padding:14px">Spinning…</div>';
  el.style.transition = 'transform 4.2s cubic-bezier(.12,.75,.15,1)';
  requestAnimationFrame(() => { el.style.transform = `rotate(${rot}deg)`; });
  const finish = async () => {
    el.removeEventListener('transitionend', finish);
    W.result = pick.text;
    try { await api.spin(S.hid, W.weekId, meId(), pick.text); }
    catch (e) { console.error(e); toast(e.message === 'already-spun' ? 'Already spun for that week' : 'Couldn\'t save. Check your connection.'); }
    S.spinning = false;
    if (navigator.vibrate) navigator.vibrate([20, 40, 20]);
    $('#wheel-result').innerHTML = `<div class="eyebrow">You owe ${esc(info(partnerId()).name)}</div><div class="wheel-won">${esc(pick.text)}</div>`;
    $('#wheel-actions').innerHTML = '<button class="btn btn-ghost" data-action="close-sheet">Fair enough</button>';
  };
  el.addEventListener('transitionend', finish);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
}

/* ---------- You / settings ---------- */
function stepper(action, value, label) {
  return `<div class="stepper"><button data-action="${action}" data-d="-1" aria-label="Decrease ${label}">−</button><span class="v">${value}</span><button data-action="${action}" data-d="1" aria-label="Increase ${label}">+</button></div>`;
}
function youView() {
  const m = info(meId());
  const light = document.documentElement.dataset.theme === 'light';
  const thisWeek = goalFor(meId());
  const pendingGoal = S.weeks[curWeekId()] && thisWeek !== m.goal;
  return `
    <header class="topbar"><div><div class="eyebrow">Profile and team</div><h1 class="title">You</h1></div></header>
    <div class="card">
      <div class="profile">
        <div class="avatar" style="background:${colorOf(meId())}">${esc((m.name || '?')[0].toUpperCase())}</div>
        <label class="field" style="flex:1;margin:0"><span>Display name</span><input class="input" data-change="name" value="${esc(m.name)}" maxlength="24"></label>
      </div>
      <div class="row" style="margin-top:6px"><div class="k">Your color<small>Your partner gets the other one</small></div>
        <div class="swatches">${Object.entries(COLORS).map(([k, v]) => `<button class="swatch ${m.color === k ? 'on' : ''}" style="background:${v}" data-action="color" data-color="${k}" aria-label="${k}"></button>`).join('')}</div></div>
      <div class="row"><div class="k">Weekly goal<small>${pendingGoal ? `This week stays at ${thisWeek}. New goal starts Monday.` : 'Days per week. Changes apply next week.'}</small></div>${stepper('goal', m.goal, 'goal')}</div>
    </div>

    <div class="section-label">Team rules</div>
    <div class="card">
      <div class="row"><div class="k">Minimum session<small>Shorter workouts are logged but don't count</small></div>${stepper('minmin', `${minMinutes()}m`, 'minimum minutes')}</div>
      <p class="muted" style="font-size:13px;margin:12px 2px 0">One session per day counts. Weeks run Monday to Sunday and lock Tuesday at midnight, so you can log a missed Sunday workout on Monday.</p>
    </div>

    ${!partnerId() ? `<div class="section-label">Invite</div><div class="card"><div class="big-code">${esc(S.hh.inviteCode)}</div><button class="btn btn-primary" data-action="share-code">Send code</button></div>` : ''}

    <div class="section-label">App</div>
    <div class="card">
      <div class="row"><div class="k">Light mode</div><button class="switch ${light ? 'on' : ''}" data-action="theme" role="switch" aria-checked="${light}" aria-label="Light mode"></button></div>
      <div class="row"><div class="k">Signed in<small>${esc(S.user.email || 'Demo')}</small></div><button class="btn-text" data-action="signout" style="font-weight:700">Sign out</button></div>
    </div>

    <div class="section-label">Sign-in methods</div>
    <div class="card">
      ${(() => {
        const prov = (S.user.providerData || []).map((p) => p.providerId);
        const hasPw = prov.includes('password'), hasG = prov.includes('google.com');
        return `<div class="row"><div class="k">Google</div><span class="tag ${hasG ? 'tag-ok' : ''}">${hasG ? '✓ Linked' : 'Not linked'}</span></div>
          <div class="row" style="${hasPw ? '' : 'border-bottom:0'}"><div class="k">Password<small>${hasPw ? 'You can sign in with email and password' : 'Backup way to sign in if Google acts up'}</small></div>${hasPw ? '<span class="tag tag-ok">✓ Set</span>' : ''}</div>
          ${hasPw || !S.user.email ? '' : `<div class="deck-add" style="border:0;padding-top:0"><input class="input" id="new-pw" type="password" autocomplete="new-password" placeholder="New password (6+ characters)"><button class="mini-btn" data-action="add-pw">Save</button></div>`}`;
      })()}
    </div>
    <p class="muted" style="text-align:center;font-size:12px;margin-top:22px">Spotter v2.1 · Phase 2</p>
  `;
}

/* ---------- Log sheet ---------- */
const DAY_OPTS = ['Today', 'Yesterday', '2 days ago'];
function openLog(existing) {
  if (existing) {
    if (weekClosed(ymd(weekStart(parseYmd(existing.date))))) { toast('That week is settled and locked'); return; }
    const off = daysBetween(parseYmd(existing.date), new Date());
    S.draft = { id: existing.id, type: existing.type, minutes: Number(existing.minutes), intensity: existing.intensity || 2, dayOffset: off, fixedDate: off > 2 ? existing.date : null, note: existing.note || '' };
  } else {
    S.draft = { type: 'lift', minutes: 45, intensity: 2, dayOffset: 0, fixedDate: null, note: '' };
  }
  openSheet(logSheetHtml());
}
function logSheetHtml() {
  const d = S.draft, editing = !!d.id, ok = d.minutes >= minMinutes();
  const opts = DAY_OPTS.map((l, i) => ({ l, i })).filter((o) => o.i === d.dayOffset || canLogDate(addDays(new Date(), -o.i)));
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
    ${d.fixedDate ? `<div class="muted">${dayLabel(d.fixedDate)}</div>` : `<div class="seg">${opts.map((o) => `<button class="${d.dayOffset === o.i ? 'on' : ''}" data-action="d-day" data-v="${o.i}">${o.l}</button>`).join('')}</div>`}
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
const confirmTap = (el, label) => { if (el.dataset.confirm) return true; el.dataset.confirm = '1'; el.textContent = label; setTimeout(() => { if (el.isConnected) { delete el.dataset.confirm; render(); } }, 3500); return false; };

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
    if (!canLogDate(parseYmd(date))) { toast('That week is settled and locked'); return; }
    const data = { type: d.type, minutes: d.minutes, intensity: d.intensity, date, note: d.note };
    const ws = weekStart(new Date()), goal = goalFor(meId());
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
  'delete-workout': (el) => {
    if (!S.draft?.id) return;
    if (!el.dataset.confirm) { el.dataset.confirm = '1'; el.textContent = 'Tap again to delete'; return; }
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
  'dismiss-recap': (el) => { lsSet(`spotter-recap-${el.dataset.id}`, '1'); render(); },

  // Stakes
  'open-wheel': (el) => openWheel(el.dataset.week),
  'spin': () => doSpin(),
  'mark-paid': (el) => {
    if (!confirmTap(el, 'Confirm')) return;
    api.updateLedger(S.hid, el.dataset.id, { status: 'paid', paidAt: Date.now() }).catch(fail);
    toast('Marked paid ✓');
  },
  'use-rest': (el) => {
    if (!confirmTap(el, 'Tap to confirm')) return;
    api.updateWeek(S.hid, curWeekId(), { [`rest.${meId()}`]: true }).catch(fail);
    toast('Rest card used. Feel better 😴');
  },
  'cash-jar': () => { hhUpdate({ jarCoins: Math.max(0, jarCoins() - jarGoal()), jarCashed: (S.hh.jarCashed || 0) + 1 }); confetti(); toast('Enjoy it 💛'); },
  'jargoal': (el) => { const g = Math.min(12, Math.max(2, jarGoal() + Number(el.dataset.d))); if (g !== jarGoal()) hhUpdate({ 'settings.jarGoal': g }); },
  'deck-weight': (el) => {
    const next = deck().map((f) => (f.id === el.dataset.id ? { ...f, weight: (f.weight % 3) + 1 } : f));
    hhUpdate({ forfeitDeck: next });
  },
  'deck-del': (el) => {
    if (deck().length <= 2) { toast('Keep at least 2 forfeits in the deck'); return; }
    hhUpdate({ forfeitDeck: deck().filter((f) => f.id !== el.dataset.id) });
  },
  'deck-add': () => {
    const inp = $('#deck-new'), text = (inp?.value || '').trim();
    if (!text) { toast('Type a forfeit first'); inp?.focus(); return; }
    if (deck().length >= 16) { toast('The deck is full (16 max)'); return; }
    inp.value = ''; inp.blur();
    hhUpdate({ forfeitDeck: [...deck(), { id: uid8(), text, weight: 2 }] });
  },

  // Settings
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
    lsSet('spotter-theme', light ? 'light' : 'dark');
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
  'reset-pw': async () => {
    const e = ($('#em')?.value || '').trim();
    if (!e) { $('#auth-err').textContent = 'Enter your email above first.'; return; }
    try { await api.resetPassword(e); $('#auth-err').textContent = ''; toast('Check your email for a reset link'); }
    catch (err) { authError(err); }
  },
  'add-pw': async () => {
    const pw = $('#new-pw')?.value || '';
    if (pw.length < 6) { toast('Password needs at least 6 characters'); return; }
    try { await api.addPassword(pw); toast('Password saved ✓'); render(); }
    catch (err) { console.error(err); toast(err?.code === 'auth/requires-recent-login' ? 'Sign out and back in, then try again' : 'Couldn\'t save the password'); }
  },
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
  if (e.key === 'Enter' && e.target.id === 'deck-new') actions['deck-add']();
  if (e.key === 'Enter' && e.target.id === 'ob-code') actions.join();
  if (e.key === 'Enter' && e.target.id === 'pw') actions['email-in']();
});
document.addEventListener('focusout', () => setTimeout(() => { if (S.pendingRender && !sheetOpen()) render(); }, 0));
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.hh) render(); }); // refresh pace + settle when reopened on a new day

/* ---------- Session wiring ---------- */
function cleanup() { S.unsub.forEach((u) => { try { u(); } catch (e) {} }); S.unsub = []; }
function attach(hid) {
  cleanup();
  Object.assign(S, { hid, hh: null, workouts: [], workoutsLoaded: false, weeks: {}, weeksLoaded: false, ledger: [], ledgerLoaded: false, tab: 'home' });
  const onErr = (e) => { console.error(e); toast(e?.code === 'permission-denied' ? 'Permission denied. Update your Firestore rules.' : 'Sync error. Check your connection.'); };
  const refresh = () => { if (sheetOpen()) S.pendingRender = true; else render(); };
  S.unsub.push(api.watchHousehold(hid, (d) => { S.hh = d; refresh(); }, onErr));
  S.unsub.push(api.watchWorkouts(hid, ymd(addDays(new Date(), -HISTORY_DAYS)), (list) => { S.workouts = list; S.workoutsLoaded = true; refresh(); }, onErr));
  S.unsub.push(api.watchWeeks(hid, (list) => { S.weeks = Object.fromEntries(list.map((w) => [w.id, w])); S.weeksLoaded = true; refresh(); }, onErr));
  S.unsub.push(api.watchLedger(hid, (list) => { S.ledger = list; S.ledgerLoaded = true; refresh(); }, onErr));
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
  const { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, onSnapshot, writeBatch, arrayUnion, runTransaction, increment } = F;
  const hhRef = (hid) => doc(db, 'households', hid);
  const sub = (hid, name) => collection(db, 'households', hid, name);
  const docs = (s) => s.docs.map((d) => ({ id: d.id, ...d.data() }));
  return {
    onAuth: (cb) => AU.onAuthStateChanged(auth, cb),
    // Home-screen app: full-page redirect keeps everything inside the app (requires authDomain == hosting domain).
    // Browser tab: popup, falling back to redirect if the popup is blocked.
    async google() {
      const provider = new AU.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      if (isStandalone()) return AU.signInWithRedirect(auth, provider);
      try { return await AU.signInWithPopup(auth, provider); }
      catch (e) {
        if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) return AU.signInWithRedirect(auth, provider);
        throw e;
      }
    },
    redirectResult: () => AU.getRedirectResult(auth),
    resetPassword: (email) => AU.sendPasswordResetEmail(auth, email),
    async addPassword(pw) {
      await AU.linkWithCredential(auth.currentUser, AU.EmailAuthProvider.credential(auth.currentUser.email, pw));
      await auth.currentUser.reload();
    },
    emailIn: (e, p) => AU.signInWithEmailAndPassword(auth, e, p),
    emailUp: (e, p) => AU.createUserWithEmailAndPassword(auth, e, p),
    signOut: () => AU.signOut(auth),
    async findHousehold(uid) { const s = await getDoc(doc(db, 'users', uid)); return s.exists() ? s.data().hid : null; },
    async createHousehold(uid, profile) {
      const ref = doc(collection(db, 'households'));
      const code = makeCode();
      const b = writeBatch(db);
      b.set(ref, { members: [uid], memberInfo: { [uid]: profile }, inviteCode: code, settings: { minMinutes: 20, jar: 'Date night out', jarGoal: 5 }, forfeitDeck: DEFAULT_DECK, jarCoins: 0, nudges: {}, createdAt: Date.now() });
      b.set(doc(db, 'invites', code), { hid: ref.id, createdBy: uid });
      b.set(doc(db, 'users', uid), { hid: ref.id });
      await b.commit();
      return ref.id;
    },
    async joinHousehold(uid, code, profile) {
      const inv = await getDoc(doc(db, 'invites', code));
      if (!inv.exists()) throw new Error('bad-code');
      const hid = inv.data().hid;
      await updateDoc(hhRef(hid), { members: arrayUnion(uid), [`memberInfo.${uid}`]: profile });
      await setDoc(doc(db, 'users', uid), { hid });
      deleteDoc(doc(db, 'invites', code)).catch(() => {});
      return hid;
    },
    watchHousehold: (hid, cb, err) => onSnapshot(hhRef(hid), (s) => cb(s.exists() ? s.data() : null), err),
    watchWorkouts: (hid, since, cb, err) => onSnapshot(query(sub(hid, 'workouts'), where('date', '>=', since)), (s) => cb(docs(s)), err),
    watchWeeks: (hid, cb, err) => onSnapshot(sub(hid, 'weeks'), (s) => cb(docs(s)), err),
    watchLedger: (hid, cb, err) => onSnapshot(sub(hid, 'ledger'), (s) => cb(docs(s)), err),
    updateHousehold: (hid, patch) => updateDoc(hhRef(hid), patch),
    addWorkout: (hid, w) => addDoc(sub(hid, 'workouts'), w),
    updateWorkout: (hid, id, patch) => updateDoc(doc(db, 'households', hid, 'workouts', id), patch),
    deleteWorkout: (hid, id) => deleteDoc(doc(db, 'households', hid, 'workouts', id)),
    updateWeek: (hid, wid, patch) => updateDoc(doc(db, 'households', hid, 'weeks', wid), patch),
    updateLedger: (hid, id, patch) => updateDoc(doc(db, 'households', hid, 'ledger', id), patch),
    // Create the week doc only if neither phone has yet.
    ensureWeek: (hid, wid, data) => runTransaction(db, async (tx) => {
      const ref = doc(db, 'households', hid, 'weeks', wid);
      const s = await tx.get(ref);
      if (!s.exists()) tx.set(ref, data);
    }),
    // Settle once: whichever phone gets there first wins; the jar coin is added in the same transaction.
    settleWeek: (hid, wid, payload) => runTransaction(db, async (tx) => {
      const ref = doc(db, 'households', hid, 'weeks', wid);
      const s = await tx.get(ref);
      if (s.exists() && s.data().status === 'settled') return;
      tx.set(ref, payload);
      if (payload.coin) tx.update(hhRef(hid), { jarCoins: increment(1) });
    }),
    // Record the forfeit and create the debt atomically; refuse a second spin.
    spin: (hid, wid, uid, text) => runTransaction(db, async (tx) => {
      const ref = doc(db, 'households', hid, 'weeks', wid);
      const s = await tx.get(ref);
      if (s.data()?.forfeits?.[uid]) throw new Error('already-spun');
      tx.update(ref, { [`forfeits.${uid}`]: text });
      tx.set(doc(sub(hid, 'ledger')), { type: 'forfeit', weekId: wid, owedBy: uid, text, status: 'owed', createdAt: Date.now() });
    })
  };
}

function demoApi() {
  const user = { uid: 'me', displayName: 'Ansh', email: 'demo@spotter.app' };
  const hh = {
    members: ['me', 'her'],
    memberInfo: { me: { name: 'Ansh', color: 'ember', goal: 4 }, her: { name: 'Partner', color: 'lagoon', goal: 4 } },
    inviteCode: 'DEMO42', settings: { minMinutes: 20, jar: 'Date night out', jarGoal: 5 }, forfeitDeck: DEFAULT_DECK, jarCoins: 2, nudges: {}
  };
  const workouts = []; let n = 0;
  const now = new Date(), types = ['lift', 'run', 'walk', 'class', 'yoga', 'cycle'];
  const prevWs = addDays(weekStart(now), -14);
  for (let back = 27; back >= 0; back--) {
    const d = addDays(now, -back), i = dayIdx(d), inPrev = ymd(weekStart(d)) === ymd(prevWs);
    const mk = (uid, ti, mins, note) => workouts.push({ id: `w${++n}`, uid, type: types[ti % types.length], minutes: mins, intensity: 1 + (n % 3), date: ymd(d), note, reactions: n % 3 === 0 ? { [uid === 'me' ? 'her' : 'me']: '🔥' } : {}, createdAt: new Date(d).setHours(7 + (n % 12), 15, 0, 0) });
    if ([0, 2, 3, 5].includes(i) && !(inPrev && i === 5)) mk('me', back, 45, back === 0 ? 'Push day, felt strong' : ''); // demo: you missed a week by one
    if ([1, 2, 4, 6].includes(i) && back > 0) mk('her', back + 1, 35, back === 1 ? 'Hot girl walk + abs' : '');
  }
  const weeks = {};
  for (let k = 4; k >= 1; k--) { const id = ymd(addDays(weekStart(now), -7 * k)); weeks[id] = { start: id, goals: { me: 4, her: 4 }, rest: {}, forfeits: {}, status: 'open' }; }
  const ledger = [{ id: 'l1', type: 'forfeit', weekId: ymd(addDays(weekStart(now), -21)), owedBy: 'her', text: 'Buy dinner', status: 'owed', createdAt: Date.now() - 86400000 * 14 }];
  const L = { hh: [], w: [], wk: [], l: [] };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const emit = () => { L.hh.forEach((cb) => cb(clone(hh))); L.w.forEach((cb) => cb(clone(workouts))); L.wk.forEach((cb) => cb(Object.entries(weeks).map(([id, w]) => ({ id, ...clone(w) })))); L.l.forEach((cb) => cb(clone(ledger))); };
  const later = (fn) => { setTimeout(fn, 0); return () => {}; };
  return {
    onAuth: (cb) => { setTimeout(() => cb(user), 150); return () => {}; },
    google: async () => {}, emailIn: async () => {}, emailUp: async () => {}, signOut: async () => {},
    redirectResult: async () => null, resetPassword: async () => {}, addPassword: async () => {},
    findHousehold: async () => 'demo', createHousehold: async () => 'demo', joinHousehold: async () => 'demo',
    watchHousehold: (hid, cb) => { L.hh.push(cb); return later(emit); },
    watchWorkouts: (hid, since, cb) => { L.w.push(cb); return later(emit); },
    watchWeeks: (hid, cb) => { L.wk.push(cb); return later(emit); },
    watchLedger: (hid, cb) => { L.l.push(cb); return later(emit); },
    updateHousehold: async (hid, patch) => { for (const [k, v] of Object.entries(patch)) setPath(hh, k, v); emit(); },
    addWorkout: async (hid, w) => { workouts.push({ id: `w${++n}`, ...w }); emit(); },
    updateWorkout: async (hid, id, patch) => { const w = workouts.find((x) => x.id === id); if (w) { for (const [k, v] of Object.entries(patch)) setPath(w, k, v); emit(); } },
    deleteWorkout: async (hid, id) => { const i = workouts.findIndex((x) => x.id === id); if (i > -1) workouts.splice(i, 1); emit(); },
    updateWeek: async (hid, wid, patch) => { for (const [k, v] of Object.entries(patch)) setPath(weeks[wid], k, v); emit(); },
    updateLedger: async (hid, id, patch) => { Object.assign(ledger.find((l) => l.id === id), patch); emit(); },
    ensureWeek: async (hid, wid, data) => { if (!weeks[wid]) { weeks[wid] = data; emit(); } },
    settleWeek: async (hid, wid, payload) => { if (weeks[wid]?.status === 'settled') return; weeks[wid] = clone(payload); if (payload.coin) hh.jarCoins = (hh.jarCoins || 0) + 1; emit(); },
    spin: async (hid, wid, uid, text) => {
      if (weeks[wid]?.forfeits?.[uid]) throw new Error('already-spun');
      setPath(weeks[wid], `forfeits.${uid}`, text);
      ledger.push({ id: `l${Date.now()}`, type: 'forfeit', weekId: wid, owedBy: uid, text, status: 'owed', createdAt: Date.now() }); emit();
    }
  };
}

/* ---------- Boot ---------- */
(async function boot() {
  try { api = DEMO ? demoApi() : await firebaseApi(); }
  catch (e) { console.error(e); $('#app').innerHTML = '<div class="auth"><h1 style="font-size:30px">Can\'t reach Spotter</h1><p class="tag">Check your connection and reopen the app.</p></div>'; return; }
  render();
  api.redirectResult().catch((e) => { console.error(e); setTimeout(() => authError(e), 300); });
  api.onAuth(async (user) => {
    cleanup();
    Object.assign(S, { user, hid: null, hh: null, workouts: [], workoutsLoaded: false, weeks: {}, weeksLoaded: false, ledger: [], ledgerLoaded: false, onboard: 'choose' });
    if (!user) { render(); return; }
    try { const hid = await api.findHousehold(user.uid); if (hid) attach(hid); else render(); }
    catch (e) { console.error(e); render(); toast('Couldn\'t load your team. Check your Firestore rules.'); }
  });
})();
