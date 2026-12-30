// Passage de l'ancienne version (0.1.11, copies locales du compte, des pixous, de la saison…) à la version sur le socle commun.
// Personne ne doit perdre une bestiole, des pixous, un réglage ni son historique. Usage :
//   node test/migration.cjs                 (Chromium, gabarits Pixel 5 et iPhone SE)
//   MOTEUR=webkit node test/migration.cjs   (le moteur de Safari)
// L'ancienne version vient de l'étiquette git v0.1.11 (ANCIEN=<dossier www> pour en prendre une autre). Aucun serveur PocketBase :
// le serveur du compte est simulé page par page, aucune fenêtre visible (navigateur sans écran).
const pw = require('playwright'), { devices } = pw, MOTEUR = process.env.MOTEUR || 'chromium';
const http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert'), { execFileSync } = require('node:child_process');
const NOUVEAU = path.join(__dirname, '..', 'www'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.txt': 'text/plain' };

function ancienDossier() {
  if (process.env.ANCIEN) return process.env.ANCIEN;
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-ancien-'));
  const depot = path.join(__dirname, '..'), git = (...a) => execFileSync('git', a, { cwd: depot, maxBuffer: 1 << 28 });
  for (const f of git('ls-tree', '-r', '--name-only', 'v0.1.11', 'www').toString().split('\n').filter(Boolean)) { // sans tar : marche pareil sous Windows et Linux
    fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), git('show', 'v0.1.11:' + f));
  }
  return path.join(d, 'www');
}
const ANCIEN = ancienDossier();
const RETOUR = (() => { // retour en arrière : l'ancien code, avec le service worker préparé par scripts/preparer-retour.cjs
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-retour-')); fs.cpSync(ANCIEN, d, { recursive: true });
  require('../scripts/preparer-retour.cjs').preparer(d); return d;
})();

const etatServeur = { racine: ANCIEN, panne: [], coupe: false }; // coupe : le serveur ne répond plus du tout (hors ligne ; setOffline plante WebKit avec un service worker) // panne : bouts de chemin dont la réponse est coupée (déploiement interrompu)
const site = http.createServer((q, r) => {
  const chemin = decodeURIComponent(q.url.split('?')[0]);
  if (etatServeur.coupe || etatServeur.panne.some(x => chemin.includes(x))) return q.socket.destroy();
  const f = path.join(etatServeur.racine, chemin.replace(/\/$/, '/index.html'));
  if (!f.startsWith(etatServeur.racine) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); r.end(fs.readFileSync(f));
});

const EMAIL = 'test@exemple.fr', ID = 'idtest01';
const CLE_JETON = 'tok' + 'en'; // évite qu'un outil de recherche de secrets prenne ce faux jeton de test pour un vrai
const compteTest = (o = {}) => ({ [CLE_JETON]: 'jeton-de-test', depuis: 1766000000000, record: { id: ID, email: EMAIL, pseudo: '', premium: !!o.premium, premium_depuis: o.premium ? '2026-12-01' : '', premium_versions: o.premium ? { 'bestiole-focus': o.version || '0.1.11' } : {}, themes: [], medailles: [] } });
const wait = ms => new Promise(r => setTimeout(r, ms));

// Serveur du compte simulé (réponses fixes, jamais de vrai appel).
async function simulerCompte(ctx, o) {
  await ctx.route(u => !String(u).startsWith(SITE), async r => {
    const u = new URL(r.request().url()), chemin = u.pathname;
    if (o.horsLigne) return r.abort();
    const json = b => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': r.request().headers().origin || SITE, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(b) });
    if (chemin === '/api/pixous/offres') return json({ offres: o.offres || [] });
    if (chemin === '/api/pixous/moi') return json({ solde: o.solde || 0, deblocages: o.deblocages || [], offres: o.offres || [], offerts: o.offerts || [], mouvements: [] });
    if (chemin.endsWith('/auth-refresh') && o.compte) return json({ token: o.compte.token, record: o.compte.record });
    if (chemin.startsWith('/api/donnees/')) return json({ ok: true });
    return json({});
  });
}
let SITE = '';

// WebKit ignore les en-têtes CORS d'une réponse simulée : ces messages-là (jamais ceux du site) sont écartés de la console.
async function ouvrir(nav, nom, o = {}) {
  const ctx = await nav.newContext({ ...devices[nom], serviceWorkers: 'allow' }), errs = [], dehors = [];
  ctx.on('request', q => { const u = q.url(); if (!u.startsWith(SITE) && !u.startsWith('data:') && !u.startsWith('blob:')) dehors.push(new URL(u).origin + new URL(u).pathname); });
  await simulerCompte(ctx, o);
  const p = await ctx.newPage(); const bruit = /Failed to load resource|net::ERR|status of 404|access control checks|Access-Control-Allow-Origin/; // coupures réseau voulues et simulateur de serveur
  p.on('pageerror', e => !bruit.test(e.message) && errs.push(e.message)); p.on('console', m => m.type() === 'error' && !bruit.test(m.text()) && errs.push(m.text()));
  return { ctx, p, errs, dehors };
}
const ls = p => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
const refuserConsentement = async p => { if (await p.locator('#xc-r').count()) await p.click('#xc-r'); };
const onglet = (p, t) => p.click(`nav >> text=${t}`);
const marque = p => p.evaluate(() => !!window.XlndrSocle); // vrai = version sur le socle
async function attendreNouvelle(p) { // la 2e ouverture après la mise en ligne affiche la nouvelle version
  for (let i = 0; i < 40; i++) { await p.reload(); await wait(500); if (await marque(p)) return; await wait(500); }
  throw new Error('la nouvelle version ne s’affiche pas');
}
const caches = p => p.evaluate(() => caches.keys());
async function attendreCache(p, motif) { for (let i = 0; i < 40; i++) { if ((await caches(p)).some(k => motif.test(k))) return; await wait(300); } throw new Error('cache attendu : ' + motif + ' / ' + (await caches(p)).join(',')); }
const skinsEtat = p => p.evaluate(() => [...document.querySelectorAll('#skins .skin')].map(b => b.getAttribute('aria-label') + (b.classList.contains('on') ? ' *' : '')));
const lire = (st, k) => (st[k] === undefined ? undefined : JSON.parse(st[k]));

// Remplit l'ancienne version par ses écrans, comme une vraie personne.
async function remplirAncienne(p, o) {
  await p.goto(SITE + '/'); await wait(600);
  if (o.avant) await p.evaluate(av => { for (const [k, v] of Object.entries(av)) localStorage.setItem(k, v); }, o.avant);
  // Historique rempli comme après une semaine d'usage : séances réussies et fanées, journal du Labo, vote à la Porte mystère, prix testé.
  await p.evaluate(() => {
    const s = BF.loadState(localStorage.getItem(BF.STORE_KEY)), j = n => BF.addDays(BF.dayKey(), -n);
    s.sessions = [{ t: j(3), min: 25, ok: true, sp: 'pepin' }, { t: j(2), min: 15, ok: false, sp: 'pepin' }, { t: j(1), min: 40, ok: true, sp: 'pepin' }, { t: j(0), min: 25, ok: true, sp: 'pepin' }];
    s.dur = 40; s.mode = 'souple'; s.door = 'oui'; s.rated = j(1);
    BF.logEvent(s, 'ouverture', {}); BF.logEvent(s, 'session_fin', { min: 25, ok: true }); BF.logEvent(s, 'paywall', { depuis: 'jardin', action: 'ouvert', prix: s.price });
    localStorage.setItem(BF.STORE_KEY, JSON.stringify(s));
  });
  await p.reload(); await wait(700);
  await onglet(p, 'JARDIN');
  for (const idx of o.skinsChoisis || []) await p.click(`#skins .skin:nth-child(${idx})`);
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await wait(500); // l'ancienne version se met hors ligne
}

const CLES_MOUVANTES = ['bf_v1', 'xlndr-labo-bestiole-focus', 'xlndr_pixous_v1'];
function comparerAvantApres(avant, apres, titre) {
  for (const [k, v] of Object.entries(avant)) {
    if (CLES_MOUVANTES.includes(k)) continue;
    assert.strictEqual(apres[k], v, `${titre} : la clé ${k} a changé`);
  }
  const a = JSON.parse(avant.bf_v1), n = JSON.parse(apres.bf_v1);
  for (const champ of ['v', 'dur', 'mode', 'sp', 'saisonVue', 'avantSaison', 'sessions', 'price', 'rated', 'door', 'labo'])
    assert.deepStrictEqual(n[champ], a[champ], `${titre} : bf_v1.${champ}`);
  assert.deepStrictEqual(n.log.slice(0, a.log.length), a.log, `${titre} : l’historique du Labo (journal local) est gardé tel quel`);
  if (avant['xlndr-labo-bestiole-focus']) { // les totaux en attente d'envoi ne diminuent jamais
    const A = JSON.parse(avant['xlndr-labo-bestiole-focus']), N = JSON.parse(apres['xlndr-labo-bestiole-focus'] || '{}');
    for (const [sem, cles] of Object.entries(A)) for (const [c, n1] of Object.entries(cles)) assert.ok((N[sem] || {})[c] >= n1, `${titre} : total ${sem}/${c} perdu`);
  }
  if (avant.xlndr_pixous_v1) { // la copie des pixous (déblocages) reste lisible et complète
    const A = JSON.parse(avant.xlndr_pixous_v1), N = JSON.parse(apres.xlndr_pixous_v1 || '{}');
    assert.strictEqual(N.qui, A.qui, `${titre} : pixous liés au même compte`);
    for (const d of A.deblocages) assert.ok((N.deblocages || []).some(x => x.app === d.app && x.objet === d.objet), `${titre} : déblocage ${d.objet} perdu`);
  }
}

const SCENARIOS = [
  { nom: 'sans compte, historique rempli', o: {}, sans: true },
  { nom: 'premium (4 bestioles) : même bestiole choisie, tout reste ouvert', o: { compte: compteTest({ premium: true }), premium: true, skinsChoisis: [3] }, ouvertes: ['Mousse', 'Braise', 'Givre', 'Cosmo'], choisie: 'Braise' },
  { nom: 'déblocage en pixous d’une seule bestiole, hors ligne ensuite', o: { compte: compteTest(), deblocages: [{ app: 'bestiole-focus', objet: 'skin:mousse', prix: 30 }], solde: 40, avant: { xlndr_compte_v1: JSON.stringify(compteTest()), xlndr_pixous_v1: JSON.stringify({ qui: EMAIL, solde: 40, deblocages: [{ app: 'bestiole-focus', objet: 'skin:mousse', prix: 30 }], offres: [] }) }, skinsChoisis: [2] }, ouvertes: ['Mousse'], fermees: ['Braise', 'Givre', 'Cosmo'], choisie: 'Mousse' },
  { nom: 'premium rendu sur cet appareil : reste rendu', o: { compte: compteTest({ premium: true }), premium: true, avant: { xlndr_compte_v1: JSON.stringify(compteTest({ premium: true })), xlndr_premium_rendu: ID } }, fermees: ['Mousse', 'Braise', 'Givre', 'Cosmo'], rendu: true },
  { nom: 'Labo coupé et refus de mesure : plus rien n’est compté', o: { avant: { 'xlndr-n1-bestiole-focus': 'non', 'xlndr-son-muet': '1' } }, refus: true }
];

async function scenario(nav, nomAppareil, sc) {
  etatServeur.racine = ANCIEN; etatServeur.panne = [];
  const o = { ...sc.o }; if (sc.o.premium) o.avant = { xlndr_compte_v1: JSON.stringify(sc.o.compte), ...(sc.o.avant || {}) };
  const { ctx, p, errs, dehors } = await ouvrir(nav, nomAppareil, o), t = `[${MOTEUR} · ${nomAppareil}] ${sc.nom}`;
  try {
    await remplirAncienne(p, o);
    if (sc.refus) { await onglet(p, 'RÉGLAGES'); await p.uncheck('#labo'); }
    const avant = await ls(p), streakAvant = await p.textContent('#streak');
    assert.ok(!(await marque(p)), t + ' : on part bien de l’ancienne version');
    if (sc.premium) assert.ok(JSON.parse(avant.xlndr_compte_v1).record.premium);
    // mise en ligne de la nouvelle version : 1re ouverture = ancienne version (cache d'abord), puis la nouvelle prend la main
    etatServeur.racine = NOUVEAU;
    await attendreNouvelle(p); await attendreCache(p, /^xs:bestiole-focus:0\.1\.12/);
    assert.ok(!(await caches(p)).some(k => k.startsWith('bf-')), t + ' : l’ancien cache bf-… est effacé');
    await refuserConsentement(p); await wait(500);
    assert.strictEqual(await p.textContent('#streak'), streakAvant, t + ' : même total de verres');
    // bestioles : ouvertes ou fermées comme avant
    await onglet(p, 'JARDIN'); const sk = await skinsEtat(p), txt = x => sk.find(s => s.startsWith(x));
    for (const x of sc.ouvertes || []) assert.ok(txt(x) && !/verrouillée/.test(txt(x)), `${t} : ${x} reste ouverte (${sk.join(' | ')})`);
    for (const x of sc.fermees || []) assert.ok(txt(x) && /verrouillée/.test(txt(x)), `${t} : ${x} reste fermée (${sk.join(' | ')})`);
    if (sc.choisie) assert.ok(sk.some(s => s.startsWith(sc.choisie) && s.endsWith(' *')), `${t} : bestiole choisie gardée (${sk.join(' | ')})`);
    if (sc.premium && !sc.rendu) assert.ok(await p.isHidden('#buy'), t + ' : le premium ne revoit pas la fausse porte');
    // le compte et les pixous du socle voient la même chose que l'ancien code
    const vue = await p.evaluate(() => ({ connecte: XlndrCompte.etat().connecte, premium: XlndrCompte.etat().premium, rendu: !!XlndrCompte.etat().rendu, mousse: XlndrPixous.possede('skin:mousse'), givre: XlndrPixous.possede('skin:givre') }));
    if (sc.premium) assert.deepStrictEqual([vue.connecte, vue.premium, vue.mousse, vue.givre], [true, !sc.rendu, !sc.rendu, !sc.rendu], t + ' : droits du compte ' + JSON.stringify(vue));
    // hors ligne : tout est encore là
    etatServeur.coupe = o.horsLigne = true; await p.reload(); await wait(700); await refuserConsentement(p);
    assert.strictEqual(await p.textContent('#streak'), streakAvant, t + ' : hors ligne, même total');
    await onglet(p, 'JARDIN'); assert.deepStrictEqual(await skinsEtat(p), sk, t + ' : hors ligne, mêmes bestioles');
    etatServeur.coupe = o.horsLigne = false;
    const apres = await ls(p); comparerAvantApres(avant, apres, t);
    if (sc.refus) { assert.strictEqual(apres['xlndr-n1-bestiole-focus'], 'non', t + ' : le refus est gardé'); assert.ok(!apres['xlndr-labo-bestiole-focus'] || !/"ouvertures"|"verres"/.test(apres['xlndr-labo-bestiole-focus']), t + ' : rien n’est compté après un refus'); }
    // relancer la migration (rouvrir plusieurs fois) ne change rien de plus
    await p.reload(); await wait(500); await refuserConsentement(p); const encore = await ls(p);
    for (const k of Object.keys(avant).filter(k => !CLES_MOUVANTES.includes(k))) assert.strictEqual(encore[k], apres[k], `${t} : 2e ouverture, la clé ${k} a changé`);
    assert.strictEqual(await p.textContent('#streak'), streakAvant);
    assert.deepStrictEqual(dehors.filter(u => !u.startsWith('https://compte.xlndrlab.online')), [], t + ' : aucun envoi ailleurs que chez le compte (simulé)');
    assert.deepStrictEqual(errs, [], t + ' : aucune erreur dans la console');
    console.log('OK ' + t);
  } finally { await ctx.close(); }
}

// Déploiement interrompu : un fichier de la nouvelle version n'arrive pas. L'ancienne reste servie, rien n'est touché ; puis tout repart.
async function interrompu(nav, nomAppareil) {
  const t = `[${MOTEUR} · ${nomAppareil}] migration interrompue puis relancée`;
  etatServeur.racine = ANCIEN; etatServeur.panne = [];
  const o = { compte: compteTest({ premium: true }), premium: true, avant: { xlndr_compte_v1: JSON.stringify(compteTest({ premium: true })) }, skinsChoisis: [4] };
  const { ctx, p, errs } = await ouvrir(nav, nomAppareil, o);
  try {
    await remplirAncienne(p, o); const avant = await ls(p), ml = await p.textContent('#streak');
    etatServeur.racine = NOUVEAU; etatServeur.panne = ['xlndr-droits.js']; // un module du socle ne se télécharge pas
    for (let i = 0; i < 3; i++) { await p.reload().catch(() => {}); await wait(900); }
    assert.ok(!(await marque(p)), t + ' : pendant la panne, l’ancienne version reste servie');
    assert.strictEqual(await p.textContent('#streak'), ml); await onglet(p, 'JARDIN');
    assert.ok((await skinsEtat(p)).some(s => s.startsWith('Givre') && s.endsWith(' *')), t + ' : bestiole choisie gardée pendant la panne');
    comparerAvantApres(avant, await ls(p), t + ' (pendant la panne)'); // seuls les comptages d'ouverture de l'ancienne version avancent
    // la page se ferme en plein chargement de la nouvelle version, plusieurs fois
    const p2 = await ctx.newPage(); for (let i = 0; i < 3; i++) { p2.goto(SITE + '/').catch(() => {}); await wait(120); }
    await p2.close();
    etatServeur.panne = []; await attendreNouvelle(p); await attendreCache(p, /^xs:bestiole-focus:0\.1\.12/); await refuserConsentement(p);
    comparerAvantApres(avant, await ls(p), t);
    assert.strictEqual(await p.textContent('#streak'), ml); await onglet(p, 'JARDIN');
    assert.ok((await skinsEtat(p)).some(s => s.startsWith('Givre') && s.endsWith(' *') && !/verrouillée/.test(s)), t + ' : après la relance, bestiole choisie ouverte');
    // retour en arrière : on remet l'ancienne version (annulation de la fusion) sur des données déjà écrites par la nouvelle
    etatServeur.racine = RETOUR; await p.evaluate(() => navigator.serviceWorker.getRegistrations().then(l => Promise.all(l.map(r => r.update().catch(() => {})))));
    for (let i = 0; i < 12 && await marque(p); i++) { await wait(700); await p.reload(); await wait(500); }
    assert.ok(!(await marque(p)), t + ' : retour en arrière possible, l’ancienne version revient');
    assert.strictEqual(await p.textContent('#streak'), ml, t + ' : après le retour en arrière, mêmes verres'); await onglet(p, 'JARDIN');
    assert.ok((await skinsEtat(p)).some(s => s.startsWith('Givre') && s.endsWith(' *') && !/verrouillée/.test(s)), t + ' : après le retour en arrière, bestiole choisie ouverte');
    const retour = await ls(p); for (const k of ['dur', 'sessions', 'sp']) assert.deepStrictEqual(JSON.parse(retour.bf_v1)[k], JSON.parse(avant.bf_v1)[k], t + ' : bf_v1.' + k);
    assert.deepStrictEqual(errs, [], t + ' : aucune erreur dans la console');
    console.log('OK ' + t);
  } finally { await ctx.close(); }
}

// Séance en cours au moment de la mise à jour : elle survit, et la fenêtre de consentement ne la gêne pas.
async function seanceEnCours(nav, nomAppareil) {
  const t = `[${MOTEUR} · ${nomAppareil}] séance en cours pendant la mise à jour`;
  etatServeur.racine = ANCIEN; etatServeur.panne = []; etatServeur.coupe = false;
  const { ctx, p, errs } = await ouvrir(nav, nomAppareil, {});
  try {
    await remplirAncienne(p, {});
    await onglet(p, 'FOCUS'); await p.click('#go'); await wait(500); // l'ancienne version plante une bestiole
    const avant = await p.evaluate(() => JSON.parse(localStorage.getItem('bf_v1')));
    assert.ok(avant.run && avant.run.start, t + ' : une séance tourne bien avant la mise à jour');
    assert.ok(!(await marque(p)), t + ' : on part bien de l’ancienne version');
    etatServeur.racine = NOUVEAU;
    await attendreNouvelle(p); await attendreCache(p, /^xs:bestiole-focus:0\.1\.12/);
    // la fenêtre de consentement est affichée, la séance tourne derrière sans être touchée
    const apres = await p.evaluate(() => JSON.parse(localStorage.getItem('bf_v1')));
    assert.ok(apres.run, t + ' : la séance est toujours là');
    assert.strictEqual(apres.run.start, avant.run.start, t + ' : même heure de départ');
    assert.strictEqual(apres.run.dur, avant.run.dur, t + ' : même durée');
    assert.strictEqual(apres.run.sp, avant.run.sp, t + ' : même bestiole');
    assert.strictEqual(apres.sessions.length, avant.sessions.length, t + ' : aucune séance comptée en trop ni perdue');
    assert.ok(await p.isVisible('#timer'), t + ' : le minuteur reste affiché');
    await refuserConsentement(p); await wait(1500);
    const fin = await p.evaluate(() => JSON.parse(localStorage.getItem('bf_v1')));
    assert.ok(fin.run && fin.run.start === avant.run.start, t + ' : la fenêtre de consentement n’a pas interrompu la séance');
    assert.strictEqual(fin.sessions.length, avant.sessions.length, t + ' : la séance n’est pas comptée comme fanée');
    assert.ok(await p.isVisible('#timer'), t + ' : le minuteur reste affiché après le choix');
    assert.deepStrictEqual(errs, [], t + ' : aucune erreur dans la console');
    console.log('OK ' + t);
  } finally { await ctx.close(); }
}

// Skin de Noël : l'ambiance tenue par l'app n'est pas éteinte par le kit des thèmes (rafraîchi toutes les minutes), et revient au kit après.
async function noel(nav, nomAppareil) {
  const t = `[${MOTEUR} · ${nomAppareil}] ambiance de Noël`;
  etatServeur.racine = NOUVEAU; etatServeur.panne = [];
  const { ctx, p, errs } = await ouvrir(nav, nomAppareil, {});
  try {
    await p.clock.install({ time: new Date(2026, 11, 10, 12, 0, 0) });
    await p.goto(SITE + '/'); await p.waitForFunction(() => window.XlndrSocle && XK.themes().then(l => l.length > 2)); await refuserConsentement(p);
    await p.clock.runFor(1500);
    assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('bf_v1')).sp), 'noel', t + ' : le skin de Noël se met seul le 10/12');
    assert.strictEqual(await p.locator('#xs-guirlande').count(), 1, t + ' : guirlande allumée');
    await p.clock.runFor(125000);
    assert.strictEqual(await p.locator('#xs-guirlande').count(), 1, t + ' : le kit ne l’éteint pas (2 min plus tard)');
    await onglet(p, 'JARDIN'); await p.click('#skins .skin:nth-child(1)'); // retour à Pépin
    await p.clock.runFor(500);
    assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('bf_v1')).sp), 'pepin');
    assert.strictEqual(await p.locator('#xs-guirlande').count(), 1, t + ' : la guirlande de saison est encore là après le retour au kit');
    assert.strictEqual(await p.evaluate(() => document.documentElement.getAttribute('data-xk-theme')), 'noel', t + ' : la main revient au kit, qui garde son décor de saison');
    assert.deepStrictEqual(errs, [], t + ' : aucune erreur dans la console');
    console.log('OK ' + t);
  } finally { await ctx.close(); }
}

(async () => {
  await new Promise(r => site.listen(0, '127.0.0.1', r)); SITE = 'http://127.0.0.1:' + site.address().port;
  const nav = await pw[MOTEUR].launch(); // sans écran : aucune fenêtre ne s'ouvre
  const appareils = MOTEUR === 'webkit' ? ['iPhone SE'] : ['Pixel 5', 'iPhone SE'];
  try {
    for (const a of appareils) {
      for (const sc of SCENARIOS) await scenario(nav, a, sc);
      await interrompu(nav, a);
      await seanceEnCours(nav, a);
    }
    await noel(nav, appareils[0]);
    console.log('Migration OK (' + MOTEUR + ')');
  } finally { await nav.close(); site.close(); }
})().catch(e => { console.error(e); process.exit(1); });
