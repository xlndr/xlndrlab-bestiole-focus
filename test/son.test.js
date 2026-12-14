// Module son commun : réglage « couper le son » mémorisé, pistes disponibles.
const test = require('node:test'); const assert = require('node:assert');
const store = {}; globalThis.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
globalThis.dispatchEvent = () => {}; globalThis.CustomEvent = class { constructor(n, o) { this.type = n; this.detail = o && o.detail; } };
const S = require('../www/xlndr-son.js');

test('deux pistes douces disponibles', () => {
  assert.deepStrictEqual(S.pistes.map(p => p.id), ['cocon', 'lanterne']);
});
test('couper le son est mémorisé sur l’appareil', () => {
  assert.strictEqual(S.coupe(), false);
  S.couper(true); assert.strictEqual(S.coupe(), true); assert.strictEqual(store['xlndr-son-muet'], '1');
  S.couper(); assert.strictEqual(S.coupe(), false); assert.strictEqual(store['xlndr-son-muet'], '0');
});
test('pas de musique sans appui (aucun AudioContext créé au chargement)', () => {
  assert.strictEqual(S.joue(), false);
});
