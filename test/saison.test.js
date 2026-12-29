const test = require('node:test');
const assert = require('node:assert/strict');
const XS = require('../www/kit/modules/saison.js');
const D = (y, m, d) => new Date(y, m - 1, d, 12);

test('saison de Noël : du 1er au 26 décembre inclus', () => {
  assert.equal(XS.ouverte('noel', D(2026, 11, 30)), false);
  assert.equal(XS.ouverte('noel', D(2026, 12, 1)), true);
  assert.equal(XS.ouverte('noel', D(2026, 12, 14)), true);
  assert.equal(XS.ouverte('noel', D(2026, 12, 26)), true);
  assert.equal(XS.ouverte('noel', D(2026, 12, 27)), false, 'retour au skin de base après Noël');
  assert.equal(XS.ouverte('noel', D(2027, 1, 2)), false);
  assert.equal(XS.ouverte('inconnue', D(2026, 12, 14)), false);
  assert.equal(XS.active(D(2026, 12, 24)), 'noel');
  assert.equal(XS.active(D(2027, 6, 1)), null);
  assert.equal(XS.fin('noel'), '26/12');
  assert.equal(XS.cle('noel', D(2026, 12, 3)), 'noel-2026');
});

test('ambiance : auto en saison, coupable, toujours éteinte hors saison', () => {
  assert.equal(XS.ambianceChoisie('auto', D(2026, 12, 14)), 'noel');
  assert.equal(XS.ambianceChoisie(undefined, D(2026, 12, 14)), 'noel');
  assert.equal(XS.ambianceChoisie('off', D(2026, 12, 14)), null);
  assert.equal(XS.ambianceChoisie('auto', D(2026, 12, 27)), null);
});

test('bonnet : pixels dans la grille, contour autour', () => {
  const px = XS.bonnet(6, 0, '#000');
  assert.ok(px.length > 60);
  assert.ok(px.some(p => p.c === '#e8394a') && px.some(p => p.c === '#ffffff'));
  assert.ok(px.some(p => p.c === '#000'));
  assert.ok(XS.BONNET.every(l => l.length === 12));
});
