const test = require('node:test');
const assert = require('node:assert/strict');
const BF = require('../www/logic.js');

const T0 = new Date(2027, 0, 5, 10).getTime();
const MIN = 60000;
const fixed = () => 0.5;
const fresh = () => { const s = BF.freshState(fixed); s.dur = 25; return s; };
/** Fait vivre la page visible de `from` à `to` (battement toutes les 2 s), renvoie le dernier résultat non vide. */
const live = (s, from, to) => { let r = ''; for (let t = from; t <= to && s.run; t += 2000) r = BF.tick(s, t) || r; return r || BF.tick(s, to); };

test('durée bornée', () => {
  assert.equal(BF.clampDur(0), BF.DUR_MIN);
  assert.equal(BF.clampDur(999), BF.DUR_MAX);
  assert.equal(BF.clampDur('x'), BF.DUR_DEFAULT);
});

test('stades de croissance', () => {
  assert.deepEqual([0, 0.3, 0.7, 1].map(BF.stage), [0, 1, 2, 3]);
});

test('séance réussie sans quitter l’app', () => {
  const s = fresh(); BF.start(s, T0);
  for (let t = T0; t < T0 + 25 * MIN; t += 2000) assert.equal(BF.tick(s, t), '');
  assert.equal(BF.tick(s, T0 + 25 * MIN), 'ok');
  assert.equal(s.run, null);
  assert.deepEqual(s.sessions[0], { t: '2027-01-05', min: 25, ok: true, sp: 'pepin' });
  assert.equal(BF.streak(s, new Date(T0)), 1);
});

test('courte sortie tolérée, longue sortie = fanée', () => {
  const s = fresh(); BF.start(s, T0);
  BF.hide(s, T0 + MIN); assert.equal(BF.show(s, T0 + MIN + 8000), 'retour');
  assert.equal(s.run.warn, 1);
  BF.hide(s, T0 + 5 * MIN); assert.equal(BF.show(s, T0 + 5 * MIN + 11000), 'fane');
  assert.equal(s.sessions[0].ok, false); assert.equal(s.sessions[0].min, 5);
  assert.equal(BF.streak(s, new Date(T0)), 0);
});

test('mode souple : 1 minute', () => {
  const s = fresh(); s.mode = 'souple'; BF.start(s, T0);
  BF.hide(s, T0 + MIN); assert.equal(BF.show(s, T0 + MIN + 50000), 'retour');
  BF.hide(s, T0 + 3 * MIN); assert.equal(BF.show(s, T0 + 5 * MIN), 'fane');
});

test('fin pendant une courte sortie = réussite', () => {
  const s = fresh(); BF.start(s, T0);
  BF.hide(s, T0 + 25 * MIN - 3000); assert.equal(BF.show(s, T0 + 40 * MIN), 'ok');
});

test('app tuée puis rouverte (pas de hide) = fanée', () => {
  const s = fresh(); BF.start(s, T0); live(s, T0, T0 + 2 * MIN);
  const s2 = BF.loadState(JSON.stringify(s), fixed);
  assert.equal(BF.resume(s2, T0 + 10 * MIN), 'fane');
  const s3 = fresh(); BF.start(s3, T0); live(s3, T0, T0 + MIN);
  assert.equal(BF.resume(s3, T0 + MIN + 5000), 'retour', 'rechargement rapide toléré');
  assert.equal(s2.sessions[0].min, 2);
});

test('abandon = fanée', () => {
  const s = fresh(); BF.start(s, T0); BF.giveUp(s, T0 + 3 * MIN);
  assert.equal(s.sessions[0].ok, false); assert.equal(s.log.at(-1).abandon, true);
});

test('semaine, totaux, jardin', () => {
  const s = fresh();
  live(BF.start(s, T0), T0, T0 + 25 * MIN);
  BF.start(s, T0 + 30 * MIN); BF.giveUp(s, T0 + 40 * MIN);
  const w = BF.week(s, new Date(T0));
  assert.equal(w.length, 7); assert.equal(w[6].min, 35); assert.equal(w[6].ok, 1);
  assert.deepEqual(BF.totals(s), { adultes: 1, fanees: 1, minutes: 35 });
  assert.equal(BF.garden(s)[0].ok, false);
});

test('série sur plusieurs jours', () => {
  const s = fresh();
  for (const d of [3, 4, 5]) { const t = new Date(2027, 0, d, 10).getTime(); BF.start(s, t); live(s, t, t + 25 * MIN); }
  assert.equal(BF.streak(s, new Date(2027, 0, 5, 20)), 3);
  assert.equal(BF.streak(s, new Date(2027, 0, 6, 9)), 3, 'aujourd’hui pas encore joué');
  assert.equal(BF.streak(s, new Date(2027, 0, 7, 9)), 0);
});

test('chargement robuste et export sans heure', () => {
  assert.equal(BF.loadState('pas du json', fixed).dur, BF.DUR_DEFAULT);
  const s = BF.loadState({ dur: 45, mode: 'souple', sp: 'inconnu', sessions: [{ t: 'x' }, { t: '2027-01-01', min: 10, ok: 1 }], price: 'gratuit' }, fixed);
  assert.equal(s.dur, 45); assert.equal(s.mode, 'souple'); assert.equal(s.sp, 'pepin'); assert.equal(s.sessions.length, 1);
  assert.ok(BF.PRICES.includes(s.price));
  BF.start(s, T0); live(s, T0, T0 + 45 * MIN);
  const ex = BF.feedbackExport(s, 'web', new Date(T0), fixed);
  assert.equal(ex.schema, 'xlndr-feedback/v1');
  assert.equal(ex.resume.bestioles_adultes, 2);
  assert.doesNotMatch(JSON.stringify(ex), /T\d\d:\d\d|\d{13}/);
  assert.match(BF.feedbackSummary(ex), /Bestiole focus/);
});

test('Labo coupé : aucun événement', () => {
  const s = fresh(); s.labo = false; BF.start(s, T0); live(s, T0, T0 + 25 * MIN);
  assert.equal(s.log.length, 0);
});

test('sprite dans la grille 24×24, pour tous les stades', () => {
  for (const st of [0, 1, 2, 3]) for (const f of [false, true]) {
    const px = BF.sprite(st, 3, f);
    assert.ok(px.length > 30);
    for (const p of px) assert.ok(p.x >= 0 && p.x < 24 && p.y >= 0 && p.y < 24);
  }
});

test('page gelée sans changement de visibilité = absence', () => {
  const s = fresh(); s.dur = 10; BF.start(s, T0); BF.tick(s, T0 + 1000);
  assert.equal(BF.tick(s, T0 + 601000), 'fane');
});

test('horloge reculée : la séance n’est pas rallongée, une absence à rebours fane', () => {
  const s = fresh(); s.dur = 10; BF.start(s, T0); live(s, T0, T0 + 60000);
  const back = T0 + 60000 - 3600000;
  assert.equal(BF.tick(s, back + 500), '');
  assert.ok(BF.remainingSec(s.run, back + 500) <= 9 * 60);
  BF.hide(s, back + 1000); assert.equal(BF.show(s, back + 1000 - 3600000), 'fane');
});

test('reprise sans compter de sortie, journal relu filtré', () => {
  const s = fresh(); BF.start(s, T0); BF.tick(s, T0 + 1000);
  assert.equal(BF.resume(s, T0 + 4000), 'retour'); assert.equal(s.run.warn, 0);
  const l = BF.loadState({ log: [{ t: '2027-01-01', type: 'x', at: '2027-01-01T10:00' }, { t: '2027-01-01', type: 'y', ts: 1797264394000 }, { t: '2027-01-01', type: 'ok', valeur: 4 }] }, fixed).log;
  assert.deepEqual(l.map(e => e.type), ['ok']);
});

test('raccourcis d’icône : action lue dans l’adresse', () => {
  const s = BF.freshState(() => 0.5);
  s.dur = 45;
  assert.deepEqual(BF.shortcutAction('?action=lancer', s), { type: 'lancer', dur: 45 });
  s.run = { start: 1 };
  assert.deepEqual(BF.shortcutAction('?action=lancer', s), { type: 'deja' });
  assert.deepEqual(BF.shortcutAction('?action=jardin', s), { type: 'jardin' });
  assert.equal(BF.shortcutAction('', s), null);
  assert.equal(BF.shortcutAction('?action=pirate', s), null);
});
