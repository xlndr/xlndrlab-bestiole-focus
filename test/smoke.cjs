// Test navigateur local : parcours complet sans erreur console. Usage : node test/smoke.cjs (serveur sur :8080)
const { chromium } = require('playwright');
const D = process.env.SHOT_DIR || '/tmp';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  // horloge simulée (Playwright) : une séance de 25 min passe en quelques secondes, battements compris
  const p = await ctx.newPage();
  // Serveur du compte joint (offres pixous, compte) : l'atelier n'a pas de réseau, on répond « rien d'ouvert ».
  await ctx.route('https://compte.xlndrlab.online/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"offres":[]}' }));
  await p.clock.install({ time: new Date(2026, 5, 15, 12, 0, 0) }); // hors saison de Noël : sinon la neige du kit alourdit la simulation
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('http://localhost:8080/'); await p.clock.runFor(800);
  await p.click('#xc-r'); // fenêtre « Tes données, ton choix » du socle : refuser
  for (const b of ['[data-xs=themes]', '[data-xs=choix]']) if (!(await p.locator(b).count())) throw new Error('bouton du socle absent : ' + b);
  await p.screenshot({ path: D + '/1-accueil.png' });
  await p.click('#durs >> text=25 min'); await p.click('#go'); await p.clock.runFor(600);
  if (await p.isHidden('#busy')) throw new Error('séance non lancée');
  await p.clock.runFor(9 * 60000);
  await p.screenshot({ path: D + '/2-pousse.png' });
  await p.clock.runFor(8 * 60000);
  await p.screenshot({ path: D + '/3-jeune.png' });
  await p.clock.runFor(9 * 60000);
  if (await p.isVisible('#busy')) throw new Error('séance pas terminée');
  await p.clock.runFor(1800);
  if (await p.isHidden('#m-rate')) throw new Error('note fun non proposée');
  await p.screenshot({ path: D + '/4-adulte.png' });
  await p.click('#stars button:nth-child(5)');
  // séance abandonnée
  await p.click('#go'); await p.clock.runFor(300); await p.click('#quit'); await p.click('#quit'); await p.clock.runFor(600);
  await p.screenshot({ path: D + '/5-fanee.png' });
  // sortie de l'app trop longue (simulée)
  await p.click('#go'); await p.clock.runFor(300);
  const r = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('bf_v1')); return !!s.run; }); if (!r) throw new Error('run absent');
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('bf_v1')); s.run.start -= 5 * 60000; s.run.seen -= 5 * 60000; localStorage.setItem('bf_v1', JSON.stringify(s)); Storage.prototype.setItem = () => {}; });
  await p.reload(); await p.clock.runFor(600);
  if (await p.isVisible('#busy')) throw new Error('rechargement après 5 min : aurait dû faner');
  await p.click('nav >> text=JARDIN'); await p.clock.runFor(300);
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
  // le socle n'enregistre le service worker qu'en https : ici on l'enregistre à la main, puis on recharge pour qu'il prenne la main
  await p.evaluate(() => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)); await p.reload(); await p.clock.runFor(600);
  await p.context().setOffline(true); await p.reload(); await p.clock.runFor(500);
  if (!(await p.textContent('#go')).includes('PLANTER')) throw new Error('hors ligne');
  // raccourci d'icône « Lancer une séance » (hors ligne aussi) : séance lancée, adresse nettoyée, pas de double départ
  await p.goto('http://localhost:8080/?action=lancer'); await p.clock.runFor(500);
  if (await p.isHidden('#busy')) throw new Error('raccourci : séance non lancée');
  if (new URL(p.url()).search) throw new Error('adresse du raccourci non nettoyée');
  await p.goto('http://localhost:8080/?action=lancer'); await p.clock.runFor(500);
  if (!(await p.textContent('#toast')).includes('déjà')) throw new Error('raccourci : double départ');
  await b.close();
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  console.log('Parcours OK (séance réussie, abandon, sortie trop longue, jardin, offre, porte mystère, hors ligne, raccourci)');
})().catch(e => { console.error(e); process.exit(1); });
