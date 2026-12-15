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
