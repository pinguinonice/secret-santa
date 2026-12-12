// Firestore rules tests for the trust-based model (name + browser, no password).
// Run from a folder with @firebase/rules-unit-testing + firebase installed, with the
// Firestore emulator on 127.0.0.1:8080 and test.rules = firestore.rules with
// ADMIN_EMAIL replaced by admin@example.com.
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, collection, serverTimestamp } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-rules2', firestore: { rules: readFileSync('test.rules', 'utf8'), host: '127.0.0.1', port: 8080 } });
await env.clearFirestore();
const anon = uid => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore();
const admin = env.authenticatedContext('adm', { email: 'admin@example.com', email_verified: true }).firestore();
const fake = env.authenticatedContext('bad', { email: 'other@example.com', email_verified: true }).firestore();
const nobody = env.unauthenticatedContext().firestore();
let pass = 0, failN = 0;
async function t(name, p) { try { await p; pass++; } catch (e) { failN++; console.log('FAIL:', name, (e.message || '').split('\n')[0]); } }

const join = (db, uid, key, name, wish = '') => { const b = writeBatch(db);
  b.set(doc(db, 'names', key), { name, wish, createdAt: serverTimestamp() });
  b.set(doc(db, 'sessions', uid), { key }); return b.commit(); };
const m = (r, n) => ({ receiverKey: r, receiverName: n, round: 1 });

const a = anon('ua'), b = anon('ub'), c = anon('uc'), x = anon('ux'), a2 = anon('ua2');
await t('A joins', assertSucceeds(join(a, 'ua', 'ana', 'Ana')));
await t('dup name refused', assertFails(join(b, 'ub', 'ana', 'Ana')));
await t('B joins', assertSucceeds(join(b, 'ub', 'bia', 'Bia', 'livros')));
await t('unauth join refused', assertFails(join(nobody, 'zz', 'dan', 'Dan')));
await t('bad key refused', assertFails(join(x, 'ux', 'Bad Key', 'X')));
await t('extra field refused', assertFails(setDoc(doc(x, 'names', 'xx'), { name: 'X', wish: '', createdAt: serverTimestamp(), admin: true })));
await t('too long wish refused', assertFails(join(x, 'ux', 'xx', 'X', 'a'.repeat(1501))));
await t('session for missing name refused', assertFails(setDoc(doc(x, 'sessions', 'ux'), { key: 'nobody' })));
await t('session for other uid refused', assertFails(setDoc(doc(x, 'sessions', 'ua'), { key: 'ana' })));
await t('public reads names', assertSucceeds(getDocs(collection(nobody, 'names'))));
await t('A edits own wish', assertSucceeds(updateDoc(doc(a, 'names', 'ana'), { wish: 'chá', wishAt: serverTimestamp() })));
await t('A cannot edit B wish', assertFails(updateDoc(doc(a, 'names', 'bia'), { wish: 'x' })));
await t('A cannot rename self', assertFails(updateDoc(doc(a, 'names', 'ana'), { name: 'Hacker' })));
await t('A reads own session', assertSucceeds(getDoc(doc(a, 'sessions', 'ua'))));
await t('A cannot read B session', assertFails(getDoc(doc(a, 'sessions', 'ub'))));
await t('2nd device picks Ana', assertSucceeds(setDoc(doc(a2, 'sessions', 'ua2'), { key: 'ana' })));
await t('2nd device edits wish', assertSucceeds(updateDoc(doc(a2, 'names', 'ana'), { wish: 'chá e livros' })));
await t('non-member cannot draw', assertFails(setDoc(doc(x, 'matches', 'ana'), m('bia', 'Bia'))));
await t('fake admin cannot draw', assertFails(setDoc(doc(fake, 'matches', 'ana'), m('bia', 'Bia'))));
await t('non-member cannot flip state', assertFails(setDoc(doc(x, 'state', 'main'), { drawn: true })));
await t('C joins', assertSucceeds(join(c, 'uc', 'caio', 'Caio')));
await t('member cannot give to self', assertFails(setDoc(doc(a, 'matches', 'ana'), m('ana', 'Ana'))));
await t('member cannot change event info', assertFails(setDoc(doc(a, 'state', 'main'), { budget: 'R$ 1' }, { merge: true })));
await t('member cannot close signup', assertFails(setDoc(doc(a, 'state', 'main'), { signupOpen: false }, { merge: true })));
await t('member draws', assertSucceeds((async () => { const w = writeBatch(a);
  w.set(doc(a, 'matches', 'ana'), m('bia', 'Bia')); w.set(doc(a, 'matches', 'bia'), m('caio', 'Caio'));
  w.set(doc(a, 'matches', 'caio'), m('ana', 'Ana'));
  w.set(doc(a, 'state', 'main'), { drawn: true, drawnAt: serverTimestamp(), round: 1 }, { merge: true }); await w.commit(); })()));
await t('member reads own match', assertSucceeds(getDoc(doc(b, 'matches', 'bia'))));
await t('non-member cannot read matches', assertFails(getDoc(doc(x, 'matches', 'ana'))));
await t('unauth cannot read matches', assertFails(getDoc(doc(nobody, 'matches', 'ana'))));
await t('admin lists matches', assertSucceeds(getDocs(collection(admin, 'matches'))));
await t('admin sets event info', assertSucceeds(setDoc(doc(admin, 'state', 'main'), { budget: 'R$ 100', place: 'Casa' }, { merge: true })));
const d = anon('ud');
await t('late join (open)', assertSucceeds(join(d, 'ud', 'dani', 'Dani')));
await t('late joiner slots in', assertSucceeds((async () => { const w = writeBatch(d);
  w.set(doc(d, 'matches', 'caio'), m('dani', 'Dani')); w.set(doc(d, 'matches', 'dani'), m('ana', 'Ana')); await w.commit(); })()));
await t('admin closes signup', assertSucceeds(setDoc(doc(admin, 'state', 'main'), { signupOpen: false }, { merge: true })));
const e = anon('ue');
await t('join refused when closed', assertFails(join(e, 'ue', 'edu', 'Edu')));
await t('admin can add when closed', assertSucceeds(setDoc(doc(admin, 'names', 'edu'), { name: 'Edu', wish: '', createdAt: serverTimestamp() })));
await t('B cannot delete A', assertFails(deleteDoc(doc(b, 'names', 'ana'))));
await t('D leaves (closes circle)', assertSucceeds((async () => { const w = writeBatch(d);
  w.set(doc(d, 'matches', 'caio'), m('ana', 'Ana')); w.delete(doc(d, 'matches', 'dani')); w.delete(doc(d, 'names', 'dani')); await w.commit(); })()));
await t('D no longer member', assertFails(getDoc(doc(d, 'matches', 'ana'))));
await t('admin removes Edu', assertSucceeds(deleteDoc(doc(admin, 'names', 'edu'))));
await t('admin undoes draw', assertSucceeds(setDoc(doc(admin, 'state', 'main'), { drawn: false, round: 2 }, { merge: true })));
console.log(`\n${pass} passed, ${failN} failed`);
await env.cleanup(); process.exit(failN ? 1 : 0);
