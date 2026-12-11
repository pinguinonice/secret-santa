const { chromium } = require('playwright');
const B = 'http://localhost:8000/';
(async () => {
  const br = await chromium.launch();
  const errs = [];
  const ctx = async () => { const c = await br.newContext({ viewport: { width: 420, height: 900 } }); const p = await c.newPage();
    p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort()); return p; };
  const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) process.exitCode = 1; };

  const admin = await ctx();
  await admin.goto(B + 'admin.html?emu=1');
  await admin.click('#googleBtn');
  await admin.waitForSelector('#panel:not([hidden])');
  ok(true, 'admin logs in');
  ok((await admin.textContent('#shareUrl')).includes('localhost:8000/?emu=1'), 'share link shown');

  const ppl = {};
  for (const [n, code, wish] of [['Ana Souza','abcd','Livros'],['Bia','bbbb',''],['Caio','cccc','Café'],['Dani','dddd','']]) {
    const p = await ctx(); ppl[n] = p;
    await p.goto(B + '?emu=1');
    await p.waitForSelector('#v-start:not([hidden])');
    await p.fill('#nameIn', n); await p.fill('#wishIn', wish); await p.fill('#codeIn', code);
    await p.click('#joinBtn');
    await p.waitForSelector('#v-me:not([hidden])');
  }
  ok(true, '4 people joined');
  await ppl['Ana Souza'].screenshot({ path: 'shot-waiting.png' });

  // duplicate name (different accents / case)
  const dup = await ctx(); await dup.goto(B + '?emu=1'); await dup.waitForSelector('#v-start:not([hidden])');
  await dup.fill('#nameIn', 'ana  SOUZÁ'); await dup.fill('#codeIn', 'zzzz'); await dup.click('#joinBtn');
  await dup.waitForFunction(() => document.querySelector('#joinMsg').textContent.includes('já está'));
  ok(true, 'duplicate name refused');

  // participant leaves before draw
  await ppl['Dani'].click('#leaveBtn'); await ppl['Dani'].click('#leaveBtn');
  await ppl['Dani'].waitForSelector('#v-start:not([hidden])');
  ok(true, 'Dani left');

  await admin.waitForFunction(() => document.querySelector('#count').textContent === '3');
  await admin.click('#drawBtn');
  await admin.waitForFunction(() => document.querySelector('#adminMsg').textContent.includes('Sorteio feito'));
  ok(true, 'draw done');

  const seen = {};
  for (const n of ['Ana Souza','Bia','Caio']) {
    const p = ppl[n];
    await p.waitForSelector('#matchBox:not([hidden])');
    seen[n] = await p.textContent('#matchName');
  }
  ok(Object.entries(seen).every(([g, r]) => g !== r) && new Set(Object.values(seen)).size === 3, 'everyone got a distinct match, nobody themselves: ' + JSON.stringify(seen));
  await ppl['Bia'].screenshot({ path: 'shot-match.png' });

  // second device login for Ana
  const ana2 = await ctx(); await ana2.goto(B + '?emu=1'); await ana2.waitForSelector('#v-start:not([hidden])');
  await ana2.click('#tabLogin'); await ana2.fill('#loginName', 'ana souza'); await ana2.fill('#loginCode', 'wrong');
  await ana2.click('#loginBtn'); await ana2.waitForFunction(() => document.querySelector('#loginMsg').textContent.includes('incorretos'));
  ok(true, 'wrong secret word refused');
  await ana2.fill('#loginCode', 'abcd'); await ana2.click('#loginBtn');
  await ana2.waitForSelector('#matchBox:not([hidden])');
  ok((await ana2.textContent('#matchName')) === seen['Ana Souza'], 'Ana sees same match on 2nd device');

  // wish list update flows live to the giver
  const giverOfCaio = Object.keys(seen).find(g => seen[g] === 'Caio');
  await ppl['Caio'].fill('#wishEdit', 'Café e meias'); await ppl['Caio'].click('#saveWish');
  await ppl[giverOfCaio].waitForFunction(() => document.querySelector('#matchWish').textContent === 'Café e meias');
  ok(true, 'wish update visible to giver live');

  // late joiner
  const eva = await ctx(); await eva.goto(B + '?emu=1'); await eva.waitForSelector('#v-start:not([hidden])');
  await eva.fill('#nameIn', 'Eva'); await eva.fill('#codeIn', 'eeee'); await eva.click('#joinBtn');
  await eva.waitForFunction(() => document.querySelector('#waitText').textContent.includes('depois do sorteio'));
  ok(true, 'late joiner sees waiting message');
  await admin.waitForSelector('#includeAllBtn:not([hidden])');
  await admin.click('#includeAllBtn');
  await eva.waitForSelector('#matchBox:not([hidden])');
  ok(true, 'late joiner included, got: ' + await eva.textContent('#matchName'));
  await admin.click('#revealBtn');
  await admin.screenshot({ path: 'shot-admin.png', fullPage: true });

  // check circle validity from admin table
  const pairs = await admin.$$eval('#rows tr', trs => trs.map(t => [t.cells[0].textContent.replace(' fora do sorteio',''), t.cells[2].textContent]));
  const m = Object.fromEntries(pairs);
  let cur = pairs[0][0], seenN = new Set();
  for (let i = 0; i < pairs.length; i++) { seenN.add(cur); cur = m[cur]; }
  ok(cur === pairs[0][0] && seenN.size === pairs.length, 'single circle over all ' + pairs.length + ': ' + JSON.stringify(m));

  // remove someone after draw: circle closes
  const victim = 'Bia';
  const row = (await admin.$$('#rows tr'))[pairs.findIndex(p => p[0] === victim)];
  const btn = await row.$('button'); await btn.click(); await btn.click();
  await admin.waitForFunction(() => document.querySelector('#count').textContent === '3');
  const pairs2 = await admin.$$eval('#rows tr', trs => trs.map(t => [t.cells[0].textContent, t.cells[2].textContent]));
  const m2 = Object.fromEntries(pairs2);
  ok(!Object.values(m2).includes(victim) && Object.entries(m2).every(([g, r]) => g !== r && m2[r] !== undefined), 'after removing Bia circle still valid: ' + JSON.stringify(m2));

  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await br.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
