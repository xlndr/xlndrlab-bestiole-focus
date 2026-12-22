// Module commun « Compte xlndr lab » : règle I-044 et état hors ligne (sans réseau).
const test = require('node:test'); const assert = require('node:assert');
const path = require('node:path'); const fs = require('node:fs'); const vm = require('node:vm');
function charger(stock) {
  const store = new Map(stock ? [['xlndr_compte_v1', JSON.stringify(stock)]] : []);
  const window = {}; const ctx = vm.createContext({ window, navigator: { onLine: false }, document: { documentElement: { style: { setProperty() {} } } },
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }, setTimeout, clearTimeout });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'www', 'xlndr-compte.js'), 'utf8'), ctx);
  return window.XlndrCompte;
}
const rec = (o) => ({ token: 't', record: Object.assign({ id: 'x', email: 'a@b.fr', premium: false }, o) });
test('sans compte : rien de débloqué', () => {
  const C = charger(); C.init({ app: 'demo' });
  assert.strictEqual(C.etat().connecte, false); assert.strictEqual(C.aAcces('0.1.0'), false);
});
test('connecté sans premium : rien de débloqué', () => {
  const C = charger(rec({})); C.init({ app: 'demo' });
  assert.strictEqual(C.etat().connecte, true); assert.strictEqual(C.aAcces('0.1.0'), false);
});
test('premium figé en 0.1.6 : acquis jusqu’à 0.1.6 inclus, pas après (I-044)', () => {
  const C = charger(rec({ premium: true, premium_versions: { demo: '0.1.6' } })); C.init({ app: 'demo' });
  assert.ok(C.aAcces('0.1.0')); assert.ok(C.aAcces('0.1.6'));
  assert.ok(!C.aAcces('0.1.7')); assert.ok(!C.aAcces('0.2.0')); assert.ok(!C.aAcces('1.0.0'));
  assert.ok(C._cmp('0.1.10', '0.1.9') > 0);
});
test('premium pris avant la sortie de l’app : rien d’acquis dans cette app', () => {
  const C = charger(rec({ premium: true, premium_versions: { autre: '1.0.0' } })); C.init({ app: 'demo' });
  assert.strictEqual(C.aAcces('0.1.0'), false);
});

/* Connexion et déconnexion communes (témoin xl_etat). */
function monde(hote) {
  const etat = { cookie: '', allees: [], stock: new Map(), session: new Map() };
  function ouvrir(stockage, session, options) {
    const window = {}; const location = { hostname: hote, origin: 'https://' + hote, pathname: '/', search: '', hash: '' };
    Object.defineProperty(location, 'href', { set: u => etat.allees.push(u), get: () => location.origin + '/' });
    const boite = m => ({ getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) });
    const document = { documentElement: { style: { setProperty() {} } }, addEventListener() {} };
    Object.defineProperty(document, 'cookie', { get: () => etat.cookie, set: v => { etat.cookie = v.split(';')[0]; } });
    const ctx = vm.createContext({ window, document, location, navigator: { onLine: true }, localStorage: boite(stockage), sessionStorage: boite(session),
      history: { replaceState() {} }, URLSearchParams, crypto: require('node:crypto').webcrypto, fetch: () => Promise.resolve({ status: 200, json: () => Promise.resolve({ ok: true }) }), setTimeout: () => 0, clearTimeout });
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'www', 'xlndr-compte.js'), 'utf8'), ctx);
    window.XlndrCompte.init(Object.assign({ app: 'demo' }, options));
    return window.XlndrCompte;
  }
  return { etat, ouvrir };
}
const stock = depuis => new Map([['xlndr_compte_v1', JSON.stringify({ token: 't', depuis, record: { id: 'x', email: 'a@b.fr' } })]]);
test('connecté·e ailleurs : passage automatique par le Passe, une seule fois', async () => {
  const m = monde('gourde-pixel.xlndrlab.online'); m.etat.cookie = 'xl_etat=1.0'; const s = new Map(), t = new Map();
  const tic = () => new Promise(r => setImmediate(r));
  m.ouvrir(s, t); await tic(); await tic(); m.ouvrir(s, t); await tic(); await tic();
  assert.strictEqual(m.etat.allees.length, 1); assert.match(m.etat.allees[0], /\/passe\/\?retour=.*&auto=1$/);
});
test('déconnecté·e ailleurs : le jeton plus ancien est oublié, un plus récent est gardé', () => {
  const m = monde('gourde-pixel.xlndrlab.online'); m.etat.cookie = 'xl_etat=0.2000';
  const vieux = stock(1000); assert.strictEqual(m.ouvrir(vieux, new Map()).etat().connecte, false); assert.strictEqual(vieux.has('xlndr_compte_v1'), false);
  assert.strictEqual(m.ouvrir(stock(3000), new Map()).etat().connecte, true);
  assert.strictEqual(m.etat.allees.length, 0);
});
test('sans témoin (effacé, autre domaine) : rien ne change', () => {
  const m = monde('gourde-pixel.xlndrlab.online');
  assert.strictEqual(m.ouvrir(stock(1000), new Map()).etat().connecte, true);
  assert.strictEqual(m.ouvrir(new Map(), new Map()).etat().connecte, false);
  assert.strictEqual(m.etat.allees.length, 0);
});
test('app isolée (isole: true) : ni passage automatique ni déconnexion venue d’ailleurs', () => {
  const m = monde('gourde-pixel.xlndrlab.online'); m.etat.cookie = 'xl_etat=1.0';
  m.ouvrir(new Map(), new Map(), { isole: true }); assert.strictEqual(m.etat.allees.length, 0);
  m.etat.cookie = 'xl_etat=0.2000';
  assert.strictEqual(m.ouvrir(stock(1000), new Map(), { isole: true }).etat().connecte, true);
});

test('rendre son premium : vu sans, le droit reste, reprise gratuite', () => {
  const C = charger(rec({ premium: true, premium_versions: { demo: '0.1.6' } })); C.init({ app: 'demo' });
  assert.equal(C.rendrePremium(true), true);
  assert.equal(C.etat().premium, false);
  assert.equal(C.etat().rendu, true);
  assert.equal(C.aAcces('0.1.0'), false);
  assert.equal(C.rendrePremium(false), true);
  assert.equal(C.etat().premium, true);
  assert.equal(C.aAcces('0.1.0'), true);
});

test('rendre son premium : rien à rendre sans premium', () => {
  const C = charger(rec({})); C.init({ app: 'demo' });
  assert.equal(C.rendrePremium(true), false);
  assert.equal(C.etat().rendu, false);
});
