/* xlndr lab · « mesure anonyme » v1, identique dans chaque app (T-224). À charger après xlndr-labo.js.
 * Totaux de niveau 1 seulement : pas d'identifiant, pas d'adresse IP gardée. Information + refus (« Ne pas me compter »).
 * data-app = l'app · data-map = {"#selecteur":"cle"} compte un clic (facultatif). */
(function () {
  'use strict';
  var S = document.currentScript, APP = (S && S.dataset.app) || '', M = {};
  try { M = JSON.parse(S.dataset.map || '{}'); } catch (e) {}
  var K = 'xlndr-n1-' + APP;
  function lire(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function ecrire(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function refuse() { return lire(K) === 'non'; }
  function compter(cle) { if (!refuse() && window.XlndrLabo) XlndrLabo.compter(cle); }
  function choisir(oui) {
    ecrire(K, oui ? 'oui' : 'non');
    if (!oui && window.XlndrLabo) XlndrLabo.effacer();
    var d = document.getElementById('xn1'); if (d) d.remove();
  }
  function bandeau() {
    var d = document.createElement('div'); d.id = 'xn1'; d.setAttribute('role', 'region'); d.setAttribute('aria-label', 'Mesure anonyme');
    d.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;background:#fff;color:#222;padding:calc(12px + env(safe-area-inset-top)) 16px 12px;font:14px/1.4 system-ui,sans-serif;box-shadow:0 4px 16px #0005';
    var b = 'flex:1;min-height:44px;font:inherit;border:2px solid #222;background:#eee;color:#222;border-radius:6px';
    d.innerHTML = '<p style="margin:0 0 8px">On compte des totaux anonymes pour améliorer l\'app : aucun identifiant, aucune adresse IP gardée.</p>' +
      '<div style="display:flex;gap:8px"><button type="button" data-n="0" style="' + b + '">Ne pas me compter</button><button type="button" data-n="1" style="' + b + '">D\'accord</button></div>';
    d.addEventListener('click', function (e) { var n = e.target.getAttribute('data-n'); if (n !== null) { e.stopPropagation(); choisir(n === '1'); } });
    document.body.appendChild(d);
  }
  window.XlndrN1 = { compter: compter, choisir: choisir, refuse: refuse, ouvrir: function () { if (!document.getElementById("xn1")) bandeau(); } };
  compter('ouvertures');
  if (!lire(K + '-inst') && (navigator.standalone === true || matchMedia('(display-mode: standalone)').matches)) { compter('installations'); ecrire(K + '-inst', '1'); }
  document.addEventListener('click', function (e) {
    Object.keys(M).forEach(function (s) { if (e.target.closest && e.target.closest(s)) compter(M[s]); });
  }, true);
  function init() { if (lire(K) === null) bandeau(); }
  if (document.readyState !== 'loading') init(); else document.addEventListener('DOMContentLoaded', init);
})();
