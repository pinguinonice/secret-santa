import { firebaseConfig } from './config.js';
import {
  initializeApp, getAuth, connectAuthEmulator, getFirestore, connectFirestoreEmulator
} from './vendor/firebase.js';

// ?emu=1 runs against the local Firebase emulators (for testing only).
const EMU_ID = new URLSearchParams(location.search).get('emu');
export const EMU = EMU_ID !== null;
// each ?emu=<name> gets its own isolated emulator project (demo-<name>)
const EMU_PROJECT = 'demo-' + ((EMU_ID || '').replace(/[^a-z0-9-]/gi, '').toLowerCase() || 'amigo');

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
  return name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
}

export const cleanName = s => s.replace(/\s+/g, ' ').trim();

export async function hashOf(key, code) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('amigo:' + key + ':' + code));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function say(el, text, kind) {
  el.textContent = text || '';
  el.className = 'msg' + (kind ? ' ' + kind : '');
}

export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
