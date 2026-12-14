// End-to-end test against the Firebase emulators (firestore 8080, auth 9099) and a static
// server on :8000 serving this repo. Usage: node tools/e2e.cjs [sandbox-name]
const { chromium } = require('playwright');
const EMU = process.argv[2] || 'e2e' + Date.now().toString(36);
const B = 'http://localhost:8000/';
const SHOTS = process.env.SHOTS || '.';
(async () => {
  const br = await chromium.launch();
  const errs = [];
  const ctx = async (vp = { width: 420, height: 900 }) => {
    const c = await br.newContext({ viewport: vp }); const p = await c.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.route(/fonts\.(googleapis|gstatic)|apis\.google\.com/, r => r.abort()); return p; };
  const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) process.exitCode = 1; };
  const step = async (msg, fn) => { try { await fn(); ok(true, msg); } catch (e) { ok(false, msg + ' — ' + e.message.split('\n')[0]); } };
  const T = { timeout: 8000 };

  const admin = await ctx({ width: 1200, height: 900 });
  await step('admin logs in', async () => {
    await admin.goto(B + 'admin.html?emu=' + EMU);
    await admin.click('#googleBtn'); await admin.waitForSelector('#panel:not([hidden])', T); });
  await step('admin saves event info', async () => {
    await admin.fill('#budget', 'R$ 100'); await admin.fill('#place', 'Casa da vó'); await admin.click('#infoBtn');
    await admin.waitForFunction(() => document.querySelector('#infoMsg').textContent.trim().length > 0, null, T); });

  const ppl = {};
  for (const [n, wish] of [['Ana Souza', 'Livros\nhttps://example.com/livro'], ['Bia', ''], ['Caio', 'Café']]) {
    await step('joins: ' + n, async () => {
      const p = await ctx(); ppl[n] = p;
      await p.goto(B + '?emu=' + EMU);
      await p.waitForSelector('#v-start:not([hidden])', T);
      await p.fill('#nameIn', n); await p.click('#joinBtn');
      await p.waitForSelector('#v-me:not([hidden])', T);
      if (wish) { await p.fill('#wishEdit', wish); await p.waitForFunction(() => /✓/.test(document.querySelector('#saved').textContent), null, T); } });
  }
  const ana = ppl['Ana Souza'];
  await step('event info chips visible to participants', () => ana.waitForFunction(() => document.querySelector('#info').textContent.includes('R$ 100'), null, T));

  await step('duplicate name (accents/case) offers to pick instead', async () => {
    const dup = await ctx(); await dup.goto(B + '?emu=' + EMU); await dup.waitForSelector('#v-start:not([hidden])', T);
    await dup.fill('#nameIn', 'ana  SOUZÁ'); await dup.click('#joinBtn');
    await dup.waitForSelector('#pickConfirm:not([hidden])', T);
    await dup.click('#pickNo'); });

  await step('wish autosave', async () => {
    await ppl['Bia'].fill('#wishEdit', 'Meias coloridas');
    await ppl['Bia'].waitForFunction(() => /Salvo/.test(document.querySelector('#saved').textContent), null, T); });

  await ana.screenshot({ path: SHOTS + '/e2e-waiting.png' });
  await step('participants see the count but no names', async () => {
    await ana.waitForFunction(() => document.querySelector('#count').textContent.trim() === '3', null, T);
    if (await ana.isVisible('#people')) throw new Error('names visible');
    if (await ana.isVisible('#drawBtn')) throw new Error('draw button visible'); });
  await step('admin draws (two taps)', async () => {
    await admin.waitForFunction(() => !document.querySelector('#drawBtn').disabled, null, T);
    await admin.click('#drawBtn'); await admin.click('#drawBtn');
    for (const p of Object.values(ppl)) await p.waitForSelector('#matchArea:not([hidden])', T); });

  const got = {};
  for (const [n, p] of Object.entries(ppl)) {
    await step('opens gift: ' + n, async () => {
      if (await p.isVisible('#openBtn')) await p.click('#openBtn');
      await p.waitForSelector('#opened:not([hidden])', T);
      got[n] = (await p.textContent('#matchName')).trim(); });
  }
  ok(Object.entries(got).every(([g, r]) => r && r !== g) && new Set(Object.values(got)).size === 3, 'valid circle: ' + JSON.stringify(got));
  const bia = ppl['Bia'];
  const wishOf = { 'Ana Souza': 'Livros', 'Bia': 'Meias', 'Caio': 'Café' };
  for (const [n, p] of Object.entries(ppl)) await step('sees receiver wish (private doc): ' + n, () =>
    p.waitForFunction(w => document.querySelector('#matchWish').textContent.includes(w), wishOf[got[n]], T));
  await step('admin page shows no wish text', async () => {
    const txt = await admin.textContent('#rows');
    if (/Café|Meias|Livros/.test(txt)) throw new Error(txt); });
  await step('admin makes Ana organizer, Ana sees the overview', async () => {
    await admin.click('#rows li:has-text("Ana Souza") .orgbtn');
    await ana.waitForSelector('#orgCard:not([hidden])', T);
    await ana.waitForSelector('#people li:has-text("Bia")', T);
    await ana.waitForFunction(() => document.querySelectorAll('#orgList li').length === 3 && /3 com lista/.test(document.querySelector('#orgSum').textContent), null, T); });
  await ana.evaluate(() => document.querySelector('#myWishCard').scrollIntoView());
  await ana.screenshot({ path: SHOTS + '/e2e-org.png', fullPage: true });
  await step('non-organizer has no overview', async () => { if (await bia.isVisible('#orgCard')) throw new Error('visible'); });
  await ana.screenshot({ path: SHOTS + '/e2e-match.png' });

  let dani;
  await step('late joiner is slotted in automatically', async () => {
    dani = await ctx(); await dani.goto(B + '?emu=' + EMU); await dani.waitForSelector('#v-start:not([hidden])', T);
    await dani.fill('#nameIn', 'Dani'); await dani.click('#joinBtn');
    await dani.waitForSelector('#matchArea:not([hidden])', T);
    if (await dani.isVisible('#openBtn')) await dani.click('#openBtn');
    await dani.waitForSelector('#opened:not([hidden])', T);
    got['Dani'] = (await dani.textContent('#matchName')).trim(); });
  await step('someone now gives to Dani (banner shown)', async () => {
    const pages = Object.values(ppl);
    await Promise.any(pages.map(p => p.waitForFunction(() => document.querySelector('#matchName').textContent.includes('Dani'), null, T))); });

  await step('same person on a 2nd device: pick name from the list', async () => {
    const p2 = await ctx(); await p2.goto(B + '?emu=' + EMU); await p2.waitForSelector('#v-start:not([hidden])', T);
    await p2.fill('#nameIn', 'caio'); await p2.click('#joinBtn'); await p2.click('#pickYes');
    await p2.waitForSelector('#v-me:not([hidden])', T);
    if (await p2.isVisible('#openBtn')) await p2.click('#openBtn');
    await p2.waitForSelector('#opened:not([hidden])', T); });

  await step('admin sees 4 people and can reveal pairs', async () => {
    await admin.waitForFunction(() => document.querySelector('#nPeople').textContent.trim() === '4', null, T);
    await admin.click('#revealBtn');
    await admin.waitForFunction(() => document.querySelector('#rows').textContent.includes('Dani'), null, T); });
  await admin.screenshot({ path: SHOTS + '/e2e-admin.png', fullPage: true });

  await step('Dani leaves, circle stays closed', async () => {
    await dani.click('#leaveBtn'); await dani.click('#leaveBtn');
    await dani.waitForSelector('#v-start:not([hidden])', T);
    await admin.waitForFunction(() => document.querySelector('#nPeople').textContent.trim() === '3', null, T);
    const names = Object.keys(ppl);
    for (const [n, p] of Object.entries(ppl)) await p.waitForFunction(() => !document.querySelector('#matchName').textContent.includes('Dani'), null, T);
    const now = {}; for (const [n, p] of Object.entries(ppl)) now[n] = (await p.textContent('#matchName')).trim();
    if (!(new Set(Object.values(now)).size === 3 && names.every(n => now[n] !== n && names.includes(now[n])))) throw new Error(JSON.stringify(now)); });

  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await br.close();
})();
