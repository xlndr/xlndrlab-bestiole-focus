// Module commun « Pixous » : copie locale liée au compte, hors ligne, offres. Sans navigateur (vm).
const test = require('node:test'); const assert = require('node:assert');
const path = require('node:path'); const fs = require('node:fs'); const vm = require('node:vm');
function charger({ email, cache, reponse, enLigne, offresPubliques }) {
  const store = new Map(cache ? [['xlndr_pixous_v1', JSON.stringify(cache)]] : []);
  const ecoute = []; const appels = [];
  const compte = { email, etat: () => compte.email ? { connecte: true, email: compte.email } : { connecte: false }, surChangement: f => ecoute.push(f), ouvrir() {},
    appelAuth: (m, c, b) => { appels.push([m, c, b]); return compte.email ? Promise.resolve(typeof reponse === 'function' ? reponse(m, c, b) : reponse) : Promise.reject(new Error('non')); } };
  const window = { XlndrCompte: compte };
  const fetch = () => offresPubliques ? Promise.resolve({ ok: true, json: () => Promise.resolve({ offres: offresPubliques }) }) : Promise.reject(new Error('réseau'));
  const ctx = vm.createContext({ window, fetch, Date, navigator: { onLine: enLigne !== false }, document: {}, setTimeout, clearTimeout,
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'www', 'xlndr-pixous.js'), 'utf8'), ctx);
  return { P: window.XlndrPixous, compte, store, appels, changer: e => { compte.email = e; ecoute.forEach(f => f(compte.etat())); } };
}
const tic = () => new Promise(r => setTimeout(r, 5));
const moi = (solde, debl, offres) => ({ status: 200, json: { solde, deblocages: debl || [], offres: offres || [], mouvements: [] } });
const O = { app: 'demo', objet: 'pack:a', nom: 'Pack A', prix: 30 }, D = { app: 'demo', objet: 'pack:a', prix: 30 };

test('sans compte : solde 0, rien de possédé, aucun appel', async () => {
  const t = charger({}); t.P.init({ app: 'demo' }); await tic();
  assert.strictEqual(t.P.solde(), 0); assert.strictEqual(t.P.possede('pack:a'), false); assert.strictEqual(t.appels.length, 0);
});
test('connecté·e : le serveur fait foi, la copie est gardée', async () => {
  const t = charger({ email: 'a@b.fr', reponse: moi(120, [D], [O]) }); t.P.init({ app: 'demo' }); await tic();
  assert.strictEqual(t.P.solde(), 120); assert.ok(t.P.possede('pack:a')); assert.strictEqual(t.P.offre('pack:a').prix, 30);
  assert.strictEqual(t.P.offre('pack:z'), null);
  const c = JSON.parse(t.store.get('xlndr_pixous_v1')); assert.strictEqual(c.qui, 'a@b.fr'); assert.ok(!('mouvements' in c), 'historique jamais gardé sur le téléphone');
});
test('hors ligne : ce qui est débloqué reste ouvert', async () => {
  const t = charger({ email: 'a@b.fr', enLigne: false, cache: { qui: 'a@b.fr', solde: 50, deblocages: [D], offres: [O] } }); t.P.init({ app: 'demo' }); await tic();
  assert.strictEqual(t.appels.length, 0); assert.strictEqual(t.P.solde(), 50); assert.ok(t.P.possede('pack:a'));
});
test('réseau en panne : la copie est gardée', async () => {
  const t = charger({ email: 'a@b.fr', cache: { qui: 'a@b.fr', solde: 50, deblocages: [D], offres: [O] }, reponse: () => Promise.reject(new Error('réseau')) }); t.P.init({ app: 'demo' }); await tic();
  assert.strictEqual(t.P.solde(), 50); assert.ok(t.P.possede('pack:a'));
});
test('téléphone partagé : un autre compte, ou personne, n’hérite de rien', async () => {
  const cache = { qui: 'a@b.fr', solde: 50, deblocages: [D], offres: [O] };
  let t = charger({ cache }); t.P.init({ app: 'demo' });
  assert.strictEqual(t.P.solde(), 0); assert.strictEqual(t.P.possede('pack:a'), false);
  const reste = JSON.parse(t.store.get('xlndr_pixous_v1')); assert.deepStrictEqual([reste.qui, reste.solde, reste.deblocages.length], ['', 0, 0], 'seuls les prix publics restent');
  t = charger({ email: 'autre@b.fr', cache, enLigne: false }); t.P.init({ app: 'demo' });
  assert.strictEqual(t.P.solde(), 0); assert.strictEqual(t.P.possede('pack:a'), false);
});
test('déconnexion : la copie est effacée ; reconnexion : elle revient du serveur', async () => {
  const t = charger({ email: 'a@b.fr', reponse: moi(70, [D], [O]) }); t.P.init({ app: 'demo' }); await tic();
  t.changer(''); assert.strictEqual(t.P.solde(), 0); assert.ok(!t.P.possede('pack:a')); assert.ok(!/a@b\.fr|deblocages":\[\{/.test(t.store.get('xlndr_pixous_v1') || ''));
  assert.strictEqual(t.P.offre('pack:a').prix, 30, 'déconnecté·e : l’objet reste payant');
  t.changer('a@b.fr'); await tic(); assert.strictEqual(t.P.solde(), 70); assert.ok(t.P.possede('pack:a'));
});
test('les déblocages d’une autre app ne comptent pas ici', async () => {
  const t = charger({ email: 'a@b.fr', reponse: moi(10, [{ app: 'autre', objet: 'pack:a', prix: 1 }], []) }); t.P.init({ app: 'demo' }); await tic();
  assert.strictEqual(t.P.possede('pack:a'), false);
});
test('objet sans offre ouverte : debloquer rend faux sans rien demander au serveur', async () => {
  const t = charger({ email: 'a@b.fr', reponse: moi(10, [], []) }); t.P.init({ app: 'demo' }); await tic();
  const n = t.appels.length; assert.strictEqual(await t.P.debloquer('pack:a'), false); assert.strictEqual(t.appels.length, n);
});
test('ancien module compte sans appelAuth : le module reste inerte, sans erreur', async () => {
  const t = charger({ email: 'a@b.fr' }); delete t.compte.appelAuth; t.P.init({ app: 'demo' }); await tic();
  assert.strictEqual(t.P.solde(), 0);
});
test('sans compte : les offres ouvertes sont connues, l’objet payant le reste', async () => {
  const t = charger({ offresPubliques: [O] }); t.P.init({ app: 'demo' }); await tic();
  assert.strictEqual(t.P.offre('pack:a').prix, 30); assert.strictEqual(t.P.possede('pack:a'), false); assert.strictEqual(t.appels.length, 0);
});
test('copie locale abîmée : pas de plantage', async () => {
  for (const cache of [{ qui: 'a@b.fr', offres: null, deblocages: 'x' }, 'n’importe quoi', { qui: 5, solde: 'x', offres: [null, 3] }]) {
    const t = charger({ email: 'a@b.fr', enLigne: false, cache }); t.P.init({ app: 'demo' });
    assert.strictEqual(t.P.offre('pack:a'), null); assert.strictEqual(t.P.possede('pack:a'), false);
  }
});
test('changement de compte pendant un appel en vol : le nouveau compte est bien rafraîchi', async () => {
  let n = 0;
  const t = charger({ email: 'a@b.fr', reponse: () => new Promise(r => { const moi_ = ++n; setTimeout(() => r(moi(moi_ === 1 ? 111 : 222)), moi_ === 1 ? 20 : 1); }) });
  t.P.init({ app: 'demo' }); t.changer('c@d.fr'); await new Promise(r => setTimeout(r, 40));
  assert.strictEqual(t.P.solde(), 222);
});
