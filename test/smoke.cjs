// Test navigateur local : parcours complet sans erreur console. Usage : node test/smoke.cjs (serveur sur :8080)
const { chromium } = require('playwright');
const D = process.env.SHOT_DIR || '/tmp';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  // horloge simulée : une séance de 25 min passe en quelques secondes
  await ctx.addInitScript(() => { const real = Date.now; let off = 0; window.__skip = ms => { off += ms; }; Date.now = () => real() + off; });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:8080/'); await p.waitForTimeout(800);
  await p.screenshot({ path: D + '/1-accueil.png' });
  await p.click('#durs >> text=25 min'); await p.click('#go'); await p.waitForTimeout(600);
  if (await p.isHidden('#busy')) throw new Error('séance non lancée');
  await p.evaluate(() => window.__skip(9 * 60000)); await p.waitForTimeout(700);
  await p.screenshot({ path: D + '/2-pousse.png' });
  await p.evaluate(() => window.__skip(8 * 60000)); await p.waitForTimeout(700);
  await p.screenshot({ path: D + '/3-jeune.png' });
  await p.evaluate(() => window.__skip(9 * 60000)); await p.waitForTimeout(900);
  if (await p.isVisible('#busy')) throw new Error('séance pas terminée');
  await p.waitForTimeout(1800);
  if (await p.isHidden('#m-rate')) throw new Error('note fun non proposée');
  await p.screenshot({ path: D + '/4-adulte.png' });
  await p.click('#stars button:nth-child(5)');
  // séance abandonnée
  await p.click('#go'); await p.waitForTimeout(300); await p.click('#quit'); await p.click('#quit'); await p.waitForTimeout(600);
  await p.screenshot({ path: D + '/5-fanee.png' });
  // sortie de l'app trop longue (simulée)
  await p.click('#go'); await p.waitForTimeout(300);
  const r = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('bf_v1')); return !!s.run; }); if (!r) throw new Error('run absent');
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('bf_v1')); s.run.start -= 40 * 60000; s.run.seen -= 40 * 60000; /* l’horloge simulée repart de zéro au rechargement */ localStorage.setItem('bf_v1', JSON.stringify(s)); Storage.prototype.setItem = () => {}; });
  await p.reload(); await p.waitForTimeout(600);
  if (await p.isVisible('#busy')) throw new Error('rechargement après 5 min : aurait dû faner');
  await p.click('nav >> text=JARDIN'); await p.waitForTimeout(300);
  const n = await p.locator('#garden canvas').count(); if (n !== 3) throw new Error('jardin=' + n);
  await p.screenshot({ path: D + '/6-jardin.png', fullPage: true });
  await p.click('.skin:nth-child(2)'); await p.click('#payGo'); await p.click('#m-soon [data-close]');
  await p.click('nav >> text=RÉGLAGES'); await p.click('[data-door=oui]');
  await p.screenshot({ path: D + '/7-reglages.png', fullPage: true });
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('bf_v1')));
  const types = st.log.map(e => e.type);
  for (const t of ['paywall', 'note_fun', 'porte_mystere', 'focus_ok', 'focus_fane', 'focus_debut']) if (!types.includes(t)) throw new Error('journal sans ' + t);
  if (JSON.stringify(st.sessions).match(/T\d\d:\d\d|\d{13}/) || JSON.stringify(st.log).match(/T\d\d:\d\d|\d{13}/)) throw new Error('heure dans les données');
  await p.click('nav >> text=FOCUS');
  await p.context().setOffline(true); await p.reload(); await p.waitForTimeout(500);
  if (!(await p.textContent('#go')).includes('PLANTER')) throw new Error('hors ligne');
  await b.close();
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  console.log('Parcours OK (séance réussie, abandon, sortie trop longue, jardin, offre, porte mystère, hors ligne)');
})().catch(e => { console.error(e); process.exit(1); });
