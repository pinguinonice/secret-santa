import { firebaseConfig } from './config.js?v=11';
import { t, locale } from './i18n.js?v=11';
import {
  initializeApp, getAuth, connectAuthEmulator, getFirestore, connectFirestoreEmulator,
  doc, collection, getDocs, runTransaction, serverTimestamp, writeBatch
} from './vendor/firebase.js';

// ?emu=<name> runs against the local Firebase emulators in an isolated project (testing only).
const EMU_ID = new URLSearchParams(location.search).get('emu');
export const EMU = EMU_ID !== null;
const EMU_PROJECT = 'demo-' + ((EMU_ID || '').replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'amigo');
export const SANDBOX = EMU ? EMU_PROJECT : 'live';

export function init() {
  const cfg = EMU ? { apiKey: 'demo-key', authDomain: 'localhost', projectId: EMU_PROJECT } : firebaseConfig;
  if (!cfg) return null;
  const app = initializeApp(cfg);
  const auth = getAuth(app);
  const db = getFirestore(app);
  if (EMU) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  return { app, auth, db };
}

export const $ = id => document.getElementById(id);

export function nameKey(name) {
  const k = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
  if (k) return k;
  // names without latin letters (emoji, other alphabets): build a stable key from the code points
  const t = name.trim().toLowerCase();
  return t ? ('n-' + [...t].map(ch => ch.codePointAt(0).toString(36)).join('-')).slice(0, 60).replace(/-+$/g, '') : '';
}

// "  dona   maria " -> "Dona Maria" (keeps "da/de/do/dos/das/e" lowercase in the middle)
export function cleanName(s) {
  const small = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);
  return s.replace(/\s+/g, ' ').trim().split(' ').map((w, i) => {
    if (!w) return w;
    if (i > 0 && small.has(w.toLowerCase())) return w.toLowerCase();
    if (w !== w.toLowerCase() && w !== w.toUpperCase()) return w; // keep "McDonald", "JoãoPedro"
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  }).join(' ');
}

export const tidyWish = s => s.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();

export function say(el, text, kind, ms) {
  if (!el) return;
  clearTimeout(el._t);
  el.textContent = text || '';
  el.className = 'msg' + (kind ? ' ' + kind : '');
  if (ms && text) el._t = setTimeout(() => { el.textContent = ''; el.className = 'msg'; }, ms);
}

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- local memory (per sandbox) ----
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(SANDBOX + ':' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(SANDBOX + ':' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(SANDBOX + ':' + k); } catch {} },
};

// ---- the draw: one big circle, so nobody gets themselves ----
export async function runDraw(db, names) {
  const list = shuffle(names.map(p => ({ id: p.id, name: p.name })));
  if (list.length < 3) throw new Error('few');
  await runTransaction(db, async tx => {
    const st = await tx.get(doc(db, 'state', 'main'));
    const s = st.exists() ? st.data() : {};
    if (s.drawn) throw new Error('already');
    const round = (s.round || 0) + 1;
    list.forEach((g, i) => {
      const r = list[(i + 1) % list.length];
      tx.set(doc(db, 'matches', g.id), { receiverKey: r.id, receiverName: r.name, round, at: serverTimestamp() });
    });
    tx.set(doc(db, 'state', 'main'), { drawn: true, drawnAt: serverTimestamp(), round }, { merge: true });
  });
  return list.length;
}

// Slot a late joiner into the circle between a random giver and that giver's receiver.
// Returns the key of the one person whose match changed.
export async function slotIn(db, me, myName) {
  const all = await getDocs(collection(db, 'matches'));
  const givers = all.docs.map(d => d.id).filter(k => k !== me);
  if (givers.length < 2) throw new Error('few');
  const g = givers[Math.floor(Math.random() * givers.length)];
  return runTransaction(db, async tx => {
    const mine = await tx.get(doc(db, 'matches', me));
    if (mine.exists()) return null;                       // already included
    const gm = await tx.get(doc(db, 'matches', g));
    if (!gm.exists()) throw new Error('retry');
    const st = await tx.get(doc(db, 'state', 'main'));
    const round = (st.exists() && st.data().round) || 1;
    const old = gm.data();
    tx.set(doc(db, 'matches', g), { receiverKey: me, receiverName: myName, round, at: serverTimestamp() });
    tx.set(doc(db, 'matches', me), { receiverKey: old.receiverKey, receiverName: old.receiverName, round, at: serverTimestamp() });
    return g;
  });
}

// Take someone out of the game; if they were in the circle, close it around them.
// Returns { giver, next } (the giver now buys for `next`) or null.
export async function takeOut(db, key, { keepName = false } = {}) {
  const all = await getDocs(collection(db, 'matches'));
  const m = {}; all.docs.forEach(d => m[d.id] = d.data());
  const b = writeBatch(db);
  let changed = null;
  if (m[key]) {
    const giver = Object.keys(m).find(k => m[k].receiverKey === key);
    const next = m[key].receiverKey;
    if (Object.keys(m).length <= 3) throw new Error('small');
    if (giver && giver !== next) {
      b.set(doc(db, 'matches', giver), { receiverKey: next, receiverName: m[key].receiverName || '', round: m[giver].round || 1, at: serverTimestamp() });
      changed = { giver, next };
    }
    b.delete(doc(db, 'matches', key));
  }
  if (!keepName) { b.delete(doc(db, 'names', key)); b.delete(doc(db, 'wishes', key)); }
  await b.commit();
  return changed;
}

// ---- event info ----
export function daysUntil(iso) {
  if (!iso) return null;
  const [y, mo, d] = iso.split('-').map(Number);
  const t = new Date(y, mo - 1, d), now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((t - today) / 86400000);
}
export function fmtDate(iso) {
  if (!iso) return '';
  const [y, mo, d] = iso.split('-').map(Number);
  return new Date(y, mo - 1, d).toLocaleDateString(locale(), { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
}
export function countdownText(iso) {
  const n = daysUntil(iso);
  if (n === null) return '';
  if (n > 1) return t('countdown', n);
  if (n === 1) return t('tomorrow');
  if (n === 0) return t('today');
  return t('past');
}

// Fill a container with event chips (budget, date, place) using text only.
export function renderInfo(el, s) {
  el.innerHTML = '';
  const items = [];
  if (s.budget) items.push(['💰', s.budget]);
  if (s.date) items.push(['📅', fmtDate(s.date)]);
  if (s.place) items.push(['📍', s.place]);
  for (const [icon, text] of items) {
    const c = document.createElement('span');
    c.className = 'chip';
    const i = document.createElement('span'); i.setAttribute('aria-hidden', 'true'); i.textContent = icon + ' ';
    c.append(i, document.createTextNode(text));
    el.append(c);
  }
  el.hidden = items.length === 0;
}

// Render a wish list as bullet lines with tappable links (no innerHTML).
export function renderWish(el, text) {
  el.innerHTML = '';
  const lines = (text || '').split('\n').map(l => l.trim()).filter(Boolean);
  for (const line of lines) {
    const li = document.createElement('li');
    if (/^(🚫\s*)?(n[ãa]o quero|no quiero|bitte nicht|ich will nicht|keine?\b|please no|i don.?t want)/i.test(line)) li.className = 'no';
    const parts = line.split(/(https?:\/\/[^\s]+)/g);
    for (const part of parts) {
      if (/^https?:\/\//.test(part)) {
        const a = document.createElement('a');
        a.href = part; a.target = '_blank'; a.rel = 'noopener noreferrer';
        try { a.textContent = '🔗 ' + new URL(part).hostname.replace(/^www\./, ''); } catch { a.textContent = part; }
        li.append(a);
      } else if (part) li.append(document.createTextNode(part));
    }
    el.append(li);
  }
  return lines.length;
}

// ---- confetti (cheap, CSS-driven, skipped with reduced motion) ----
export function confetti(n = 36) {
  if (reduceMotion()) return;
  const box = document.createElement('div');
  box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  const bits = ['🎁', '⭐', '❄️', '🎄', '✨', '🎉', '🦜', '🍌', '👼', '☀️'];
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i');
    s.textContent = bits[i % bits.length];
    s.style.left = Math.random() * 100 + 'vw';
    s.style.animationDelay = (Math.random() * .6) + 's';
    s.style.animationDuration = (1.8 + Math.random() * 1.4) + 's';
    s.style.fontSize = (16 + Math.random() * 18) + 'px';
    box.append(s);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 4000);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.append(t); t.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {}
    t.remove(); return ok;
  }
}

// small floating note while the phone has no internet; Firestore keeps changes and sends them later
export function watchOnline() {
  const el = document.createElement('div');
  el.className = 'offline'; el.setAttribute('role', 'status'); el.hidden = navigator.onLine;
  el.dataset.t = 'offline'; el.textContent = t('offline');
  document.body.appendChild(el);
  addEventListener('offline', () => { el.hidden = false; });
  addEventListener('online', () => { el.hidden = true; });
}
