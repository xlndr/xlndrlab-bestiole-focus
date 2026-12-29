/* xlndr lab · « Ça marche pas sur mon iPhone » : un bouton data-xs="signaler" qui ouvre une petite fenêtre, puis la page d'avis
 * du catalogue (catalogue.xlndrlab.online/avis?app=<app>&type=bug), déjà prête sur l'app et sur « Ça bug ».
 * AUCUNE donnée ne part de l'app : pas de réseau ici, pas d'identifiant, pas de compteur. La personne arrive sur la page d'avis (anonyme, 12 mois au plus)
 * et écrit elle-même ce qu'elle veut ; la fenêtre lui suggère de dire son modèle d'iPhone et sa version d'iOS.
 * Le bouton n'apparaît que sur iPhone et iPad (data-xs-tous="1" sur le bouton : sur tous les appareils). */
(function () {
  'use strict';
  var S = document.currentScript, APP = (S && S.dataset.app) || (window.XlndrSocle && XlndrSocle.app) || '';
  var PAGE = 'https://catalogue.xlndrlab.online/avis';
  function ios() { var u = navigator.userAgent || ''; return /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1); }
  function adresse() { return PAGE + '?app=' + encodeURIComponent(APP) + '&type=bug'; }
  function ouvrir() {
    var dlg = document.createElement('dialog');
    dlg.style.cssText = 'background:var(--xk-papier,#f5ecd7);color:var(--xk-encre,#1e1b2e);border:4px solid var(--xk-encre,#0f0d1a);box-shadow:6px 6px 0 var(--xk-encre,#0f0d1a);max-width:360px;width:calc(100% - 32px);padding:16px;max-height:80vh;overflow:auto';
    var h = document.createElement('b'); h.textContent = 'Ça ne marche pas sur ton iPhone ?'; dlg.appendChild(h);
    var p = document.createElement('p'); p.style.cssText = 'margin:10px 0';
    p.textContent = 'Dis-nous ce qui ne va pas : ça ouvre la page d\u2019avis de xlndr lab, sur « Ça bug ». Écris ton modèle d\u2019iPhone et ta version d\u2019iOS si tu les connais, et ce que tu faisais. C\u2019est anonyme : ni nom ni contact. Rien n\u2019est envoyé depuis l\u2019app.';
    dlg.appendChild(p);
    var a = document.createElement('a'); a.href = adresse(); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Ouvrir la page d\u2019avis';
    a.style.cssText = 'display:block;box-sizing:border-box;text-align:center;min-height:44px;line-height:44px;border:2px solid var(--xk-encre,#0f0d1a);background:var(--xk-accent,#ffd166);color:var(--xk-encre,#0f0d1a);text-decoration:none;font-weight:700';
    dlg.appendChild(a);
    var x = document.createElement('button'); x.type = 'button'; x.textContent = 'Fermer'; x.style.cssText = 'display:block;width:100%;margin-top:8px;min-height:44px;font:inherit;cursor:pointer';
    dlg.appendChild(x);
    function fermer() { dlg.remove(); }
    x.onclick = fermer; a.addEventListener('click', function () { setTimeout(fermer, 0); }); dlg.addEventListener('cancel', function (e) { e.preventDefault(); fermer(); });
    document.body.appendChild(dlg); if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  }
  window.XlndrSignal = { ouvrir: ouvrir, ios: ios, adresse: adresse };
})();
