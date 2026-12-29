/* xlndr lab · calcul des droits v1.0.0 : LE seul endroit qui décide « cette personne a tel avantage dans telle app ».
 * Fonction pure (ni réseau, ni base, ni date), identique sur le serveur, dans les apps et dans les tests. Ne pas la recopier à la main.
 *
 * calculer({ app, catalogue, premium, versions, achats, offerts, premiumRendu, cadeauxRendus })
 *   -> { 'pack:qui-trash': 'achat', 'limite:cartes': 'premium', 'theme:pastel': 'offert' }   (objet -> raison)
 *   app        : 'party-quest'
 *   catalogue  : le fichier xlndr-droits/v1 de l'app. Absent ou illisible : le premium n'ouvre rien ici, achats et cadeaux restent.
 *   premium    : vrai si le compte a le premium ; versions : { 'party-quest': '0.3.3' }, figées le jour du don (règle I-044)
 *   achats, offerts : [{ app, objet }]
 *
 * Règles garanties (test/droits-calcul.test.js) : un achat n'est jamais perdu ; donner puis retirer ramène au départ ;
 * rendre son premium ou ses cadeaux ne cache jamais un achat ; changer le catalogue n'enlève ni achat ni cadeau.
 * Écrit en JavaScript ancien exprès : PocketBase et les vieux téléphones le lisent tel quel. */
(function (racine, fabrique) {
  if (typeof module === 'object' && module && module.exports) module.exports = fabrique();
  else racine.XlndrDroits = fabrique();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function cmp(a, b) {
    var x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number);
    for (var i = 0; i < 3; i++) { var d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; }
    return 0;
  }
  function a(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function liste(l, app) {
    return (Array.isArray(l) ? l : []).filter(function (x) { return x && x.app === app && typeof x.objet === 'string' && x.objet; })
      .map(function (x) { return x.objet; });
  }
  function calculer(p) {
    p = p || {};
    var out = {}, poser = function (objet, raison) { if (!a(out, objet)) out[objet] = raison; };
    liste(p.achats, p.app).forEach(function (o) { poser(o, 'achat'); });
    var v = p.versions && typeof p.versions === 'object' && a(p.versions, p.app) ? p.versions[p.app] : '';
    var cat = p.catalogue;
    if (p.premium === true && !p.premiumRendu && v && !controler(cat).length && cat.app === p.app) {
      cat.avantages.forEach(function (x) { if (x.premium && cmp(x.depuis, v) <= 0) poser(x.objet, 'premium'); });
    }
    if (!p.cadeauxRendus) liste(p.offerts, p.app).forEach(function (o) { poser(o, 'offert'); });
    return out;
  }
  /** Erreurs d'un catalogue, en clair. Liste vide = bon. */
  function controler(c) {
    var e = [], vus = {};
    if (!c || typeof c !== 'object' || c.format !== 'xlndr-droits/v1') return ['format xlndr-droits/v1 attendu'];
    if (!/^[a-z0-9-]{1,40}$/.test(c.app || '')) e.push('app : nom court en minuscules attendu');
    if (typeof c.nom !== 'string' || !c.nom || c.nom.length > 60) e.push('nom : 1 à 60 caractères');
    if (!Array.isArray(c.avantages) || !c.avantages.length || c.avantages.length > 100) return e.concat('avantages : 1 à 100 attendus');
    c.avantages.forEach(function (x, i) {
      var ou = 'avantage ' + (i + 1) + ' : ';
      if (!x || typeof x !== 'object') { e.push(ou + 'illisible'); return; }
      if (!/^[a-z0-9:._-]{1,60}$/.test(x.objet || '')) e.push(ou + 'objet invalide'); else if (a(vus, x.objet)) e.push(ou + x.objet + ' est en double'); else vus[x.objet] = 1;
      if (typeof x.nom !== 'string' || !x.nom || x.nom.length > 60 || /[<>]/.test(x.nom)) e.push(ou + 'nom invalide');
      if (!/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(x.depuis || '')) e.push(ou + 'depuis : version x.y.z attendue');
      if (typeof x.premium !== 'boolean') e.push(ou + 'premium : true ou false attendu');
    });
    return e;
  }
  /** Qui gagne, qui perd ? avant et apres : { personne: { app: [objets] } }. Rend des totaux, jamais de liste de personnes. */
  function comparer(avant, apres) {
    var r = { personnes: 0, gagnent: 0, perdent: 0, gains: {}, pertes: {} };
    var ens = function (o, u) { var s = {}; if (o && a(o, u)) Object.keys(o[u]).forEach(function (app) { o[u][app].forEach(function (x) { s[app + ' · ' + x] = 1; }); }); return s; };
    var tous = {}; [avant, apres].forEach(function (o) { Object.keys(o || {}).forEach(function (u) { tous[u] = 1; }); });
    Object.keys(tous).forEach(function (u) {
      var x = ens(avant, u), y = ens(apres, u);
      var g = Object.keys(y).filter(function (k) { return !a(x, k); }), p = Object.keys(x).filter(function (k) { return !a(y, k); });
      r.personnes++; if (g.length) r.gagnent++; if (p.length) r.perdent++;
      g.forEach(function (k) { r.gains[k] = (r.gains[k] || 0) + 1; }); p.forEach(function (k) { r.pertes[k] = (r.pertes[k] || 0) + 1; });
    });
    return r;
  }
  return { version: '1.0.0', calculer: calculer, controler: controler, comparer: comparer, cmp: cmp };
});
