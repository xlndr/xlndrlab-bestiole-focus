const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../www/logic.js');
const D = (y, m, d) => new Date(y, m - 1, d, 12);
const FIELD = 'sp', BASE = 'pepin';

test('skin de Noël : visible et gratuit seulement du 1er au 26 décembre', () => {
  assert.ok(L.skinsVisibles(D(2026, 12, 14)).some(k => k.id === 'noel'));
  assert.ok(!L.skinsVisibles(D(2026, 12, 27)).some(k => k.id === 'noel'));
  const s = L.freshState(() => 0.5);
  assert.equal(L.choisirSkin(s, 'noel', D(2027, 2, 1)), false, 'hors saison : refusé');
  assert.equal(L.choisirSkin(s, 'noel', D(2026, 12, 3)), true);
  assert.equal(s[FIELD], 'noel');
  const payant = (L.SKINS || L.SPECIES).find(k => !k.libre);
  assert.equal(L.choisirSkin(s, payant.id, D(2026, 12, 3)), false, 'skin payant : jamais via choisirSkin (mode mesure)');
});

test('saison : mise une fois par an, puis retour automatique au skin gratuit', () => {
  const s = L.freshState(() => 0.5);
  assert.equal(L.appliquerSaison(s, D(2026, 11, 30)), '');
  assert.equal(s[FIELD], BASE);
  assert.equal(L.appliquerSaison(s, D(2026, 12, 1)), 'debut');
  assert.equal(s[FIELD], 'noel');
  // la personne repasse au skin de base : on ne le force plus cette année
  assert.equal(L.choisirSkin(s, BASE, D(2026, 12, 2)), true);
  assert.equal(L.appliquerSaison(s, D(2026, 12, 3)), '');
  assert.equal(s[FIELD], BASE);
  // elle remet Noël, puis Noël se termine
  L.choisirSkin(s, 'noel', D(2026, 12, 20));
  const relu = L.loadState(JSON.stringify(s));
  assert.equal(relu[FIELD], 'noel');
  assert.equal(L.appliquerSaison(relu, D(2026, 12, 27)), 'fin');
  assert.equal(relu[FIELD], BASE);
  assert.equal(L.appliquerSaison(relu, D(2027, 1, 15)), '');
  // l'année suivante, le skin revient une fois
  assert.equal(L.appliquerSaison(relu, D(2027, 12, 1)), 'debut');
  assert.equal(relu[FIELD], 'noel');
});

test('compte xlndr lab premium : skin payant débloqué, retour après la saison gardé', () => {
  const s = L.defaults ? L.defaults() : {};
  const payant = (L.SKINS || L.SPECIES).find(k => !k.libre);
  const oui = () => true;
  assert.equal(L.choisirSkin(s, payant.id, D(2026, 12, 3)), false, 'sans premium : refusé');
  assert.equal(L.choisirSkin(s, payant.id, D(2026, 12, 3), oui), true, 'avec premium : accepté');
  assert.equal(L.choisirSkin(s, payant.id, D(2026, 12, 3), () => false), false, 'premium qui ne couvre pas ce skin : refusé');
});
