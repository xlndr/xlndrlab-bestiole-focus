/* xlndr lab · socle · branchement automatique v1.4.0 (identique dans chaque app). Une app n'écrit plus ce code elle-même.
 * Posé par l'outil du socle, en dernier : <script src="kit/modules/xlndr-socle.js" data-app="feuille-de-score" data-nom="Feuille de score" data-accent="#ffb703" defer></script>
 * Dans la page, un bouton suffit : data-xs="compte" | "pixous" | "themes" | "choix" | "mesure" | "nouveautes" | "boutique" | "signaler". Il reste caché si la pièce manque.
 * Fait tout seul : compte, pixous et droits, thèmes possédés ou prêtés, achat d'un thème en pixous, hors ligne.
 * Évènements pour l'app : « xs-droits » (quelque chose a changé, redessiner) ; « xs-achat » { objet, nom, prix } (rien à vendre en pixous : l'app montre sa fenêtre de mesure). */
(function () {
  'use strict';
  var S = document.currentScript, D = (S && S.dataset) || {}, APP = D.app || '', NOM = D.nom || APP;
  var dire = function (n, d) { try { window.dispatchEvent(new CustomEvent(n, { detail: d })); } catch (e) {} };
  var P = function () { return window.XlndrPixous; }, K = function () { return window.XK; };
  function themes() {
    if (!P() || !K()) return;
    var d = P().droits(), prets = [];
    Object.keys(d).forEach(function (o) { if (o.indexOf('theme:') !== 0) return; if (d[o] === 'achat') K().debloquer(o.slice(6)); else prets.push(o.slice(6)); });
    if (K().preter) K().preter(prets);
  }
  function change() { themes(); dire('xs-droits'); }
  function demarrer() {
    var actions = { compte: window.XlndrCompte && XlndrCompte.ouvrir, themes: K() && K().ouvrirSelecteur, choix: window.XlndrConsent && XlndrConsent.ouvrir, mesure: window.XlndrN1 && XlndrN1.ouvrir, nouveautes: window.XlndrNouveautes && XlndrNouveautes.ouvrir, boutique: window.XlndrBoutique && XlndrBoutique.ouvrir, signaler: window.XlndrSignal && XlndrSignal.ouvrir };
    Array.prototype.forEach.call(document.querySelectorAll('[data-xs]'), function (b) {
      var quoi = b.getAttribute('data-xs');
      if (quoi === 'pixous') { if (P()) P().badge(b); else b.hidden = true; return; }
      if (quoi === 'nouveautes' && actions[quoi]) XlndrNouveautes.badge(b);
      b.hidden = !actions[quoi] || (quoi === 'signaler' && !XlndrSignal.ios() && !b.hasAttribute('data-xs-tous')); // « Ça marche pas sur mon iPhone » : seulement sur iPhone/iPad
      if (b.hidden) b.style.display = 'none'; // un style « all: unset » sur le bouton l'emporterait sur hidden : bouton visible mais mort
    });
    // Un seul écouteur : un bouton dessiné plus tard par l'app marche aussi.
    document.addEventListener('click', function (e) { var b = e.target && e.target.closest && e.target.closest('[data-xs]'), q = b && b.getAttribute('data-xs'), f = b && actions[q]; if (q === 'signaler' && f && !XlndrSignal.ios() && !b.hasAttribute('data-xs-tous')) { b.hidden = true; b.style.display = 'none'; return; } if (f) f(); });
    if (window.XlndrCompte) XlndrCompte.init({ app: APP, nom: NOM, accent: D.accent, sans: D.sans, onChange: change });
    if (P()) P().init({ app: APP, nom: NOM, onChange: change });
    if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.Capacitor) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function () {});
  }
  window.addEventListener('xk-achat', function (e) {
    var t = e.detail || {}, o = 'theme:' + t.id;
    if (P() && P().possede(o)) { themes(); K().choisir(t.id); return; }
    if (P() && P().offre(o)) { P().debloquer(o).then(function (ok) { if (ok) { K().debloquer(t.id); K().choisir(t.id); } }); return; }
    dire('xs-achat', { objet: o, nom: t.nom, prix: t.prix, id: t.id });
  });
  window.XlndrSocle = { app: APP, possede: function (o) { return !!(P() && P().possede(o)); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
