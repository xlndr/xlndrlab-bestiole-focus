/* xlndr lab · kit commun · module « Pixous » v0.1.0 (identique dans chaque app).
 * Les pixous sont la monnaie des apps xlndr lab. Ils ne s'achètent pas : ils sont offerts (mode mesure, avant le SIREN).
 * Tout le calcul se fait sur le serveur du compte : ce module demande, affiche, et garde une copie pour le hors-ligne.
 * Il s'appuie sur xlndr-compte.js (v0.2.0 ou plus, fonction appelAuth) et ne lit jamais le jeton lui-même.
 *
 * Usage :
 *   <script src="kit/modules/xlndr-pixous.js" defer></script>   (après xlndr-compte.js)
 *   XlndrPixous.init({ app: 'party-quest', nom: 'Party Quest', onChange: etat => ... });
 *   XlndrPixous.solde();                  // dernier solde connu (0 sans compte)
 *   XlndrPixous.offre('pack:soiree');     // { objet, nom, prix } si l'objet est payant en ce moment, sinon null (connu même sans compte)
 *   XlndrPixous.possede('pack:soiree');   // vrai si débloqué (copie gardée sur le téléphone : marche hors ligne)
 *   XlndrPixous.debloquer('pack:soiree'); // fenêtre de confirmation puis appel serveur ; promesse -> true si débloqué
 *   XlndrPixous.ouvrir();                 // fenêtre « Mes pixous » (solde et historique)
 *   XlndrPixous.badge(bouton);            // affiche le solde dans ce bouton, caché tant qu'il n'y a rien à montrer
 * Un objet sans offre ouverte n'est pas payant : l'app le laisse ouvert comme avant.
 */
(function () {
  'use strict';
  var CLE = 'xlndr_pixous_v1';
  var cfg = { app: '', nom: 'cette app', onChange: null };
  var vide = function () { return { qui: '', solde: 0, deblocages: [], offres: [], mouvements: [] }; };
  var API = window.XLNDR_COMPTE_API || 'https://compte.xlndrlab.online'; // surcharge réservée aux tests
  var d = lire(), ecouteurs = [], badges = [], enCours = null, pourQui = '';
  var C = function () { return window.XlndrCompte; };
  var pret = function () { return !!(C() && C().appelAuth); };
  var moiEmail = function () { var e = C() && C().etat(); return e && e.connecte ? String(e.email || '') : ''; };

  // Copie locale abîmée ou d'une autre forme : on repart de zéro plutôt que de planter.
  function lire() {
    try {
      var j = JSON.parse(localStorage.getItem(CLE)) || {}, n = vide();
      n.qui = typeof j.qui === 'string' ? j.qui : ''; n.solde = j.solde | 0;
      if (Array.isArray(j.deblocages)) n.deblocages = j.deblocages.filter(function (x) { return x && typeof x.objet === 'string'; });
      if (Array.isArray(j.offres)) n.offres = j.offres.filter(function (x) { return x && typeof x.objet === 'string'; });
      return n;
    } catch (e) { return vide(); }
  }
  // Personne connecté : on ne garde que les offres (des prix publics), rien de personnel.
  function sansCompte() { var n = vide(); n.offres = d.offres; return n; }
  function ecrire(n) {
    d = n;
    try { if (n.qui || n.offres.length) localStorage.setItem(CLE, JSON.stringify({ qui: n.qui, solde: n.solde, deblocages: n.deblocages, offres: n.offres })); else localStorage.removeItem(CLE); } catch (e) {}
    prevenir();
  }
  function etat() { return { connecte: !!moiEmail(), solde: solde(), offres: offres(), deblocages: d.deblocages.slice() }; }
  function prevenir() {
    var e = etat();
    badges.forEach(peindre);
    if (cfg.onChange) try { cfg.onChange(e); } catch (x) {}
    ecouteurs.forEach(function (f) { try { f(e); } catch (x) {} });
  }
  // La copie locale appartient à UN compte : un autre compte (ou personne) sur ce téléphone n'hérite de rien.
  function aMoi() { var m = moiEmail(); return !!m && d.qui === m; }
  function solde() { return aMoi() ? d.solde : 0; }
  function offres() { return d.offres.filter(function (o) { return o.app === cfg.app; }); }
  function offre(objet) { var l = offres(); for (var i = 0; i < l.length; i++) if (l[i].objet === objet) return l[i]; return null; }
  function possede(objet) {
    if (!aMoi()) return false;
    return d.deblocages.some(function (x) { return x.app === cfg.app && x.objet === objet; });
  }

  function recu(m, sol, debl, off, mouv) {
    // les offres des autres apps déjà connues sont gardées ; celles de cette app sont remplacées
    var autres = d.offres.filter(function (o) { return o.app !== cfg.app; });
    ecrire({ qui: m, solde: sol, deblocages: debl, offres: autres.concat(Array.isArray(off) ? off : []), mouvements: mouv });
  }
  // Offres ouvertes : publiques, lues même sans compte, pour qu'un objet payant le reste pour tout le monde.
  function lireOffres() {
    if (typeof fetch !== 'function') return Promise.resolve(etat());
    return fetch(API + '/api/pixous/offres?app=' + encodeURIComponent(cfg.app)).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (j && Array.isArray(j.offres) && !moiEmail()) recu('', 0, [], j.offres, []);
      return etat();
    }, function () { return etat(); });
  }
  function rafraichir() {
    var m = moiEmail();
    if (d.qui && d.qui !== m) ecrire(sansCompte());
    if (!m || !pret()) return lireOffres();
    if (enCours && pourQui === m) return enCours;
    pourQui = m;
    var moi = enCours = C().appelAuth('GET', '/api/pixous/moi?app=' + encodeURIComponent(cfg.app)).then(function (r) {
      if (enCours === moi) enCours = null;
      if (r && r.status === 200 && r.json && moiEmail() === m) recu(m, r.json.solde | 0, Array.isArray(r.json.deblocages) ? r.json.deblocages : [], r.json.offres, Array.isArray(r.json.mouvements) ? r.json.mouvements : []);
      return etat();
    }, function () { if (enCours === moi) enCours = null; return etat(); }); // hors ligne : on garde la copie
    return moi;
  }

  /* ---------- Fenêtres (mêmes codes visuels que la fenêtre du compte) ---------- */
  var css = '.xp-fond{position:fixed;top:0;right:0;bottom:0;left:0;z-index:9999;background:rgba(10,8,24,.72);display:flex;align-items:flex-start;justify-content:center;overflow:auto;-webkit-overflow-scrolling:touch;padding:max(16px,env(safe-area-inset-top)) 12px 24px}' +
    '.xp-boite{background:#fffaf0;color:#1b1630;border:3px solid #1b1630;border-radius:12px;box-shadow:0 6px 0 #1b1630;max-width:420px;width:100%;padding:16px;font:16px/1.45 system-ui,-apple-system,sans-serif;margin:auto 0}' +
    '.xp-boite h2{font:800 19px/1.3 system-ui,-apple-system,sans-serif;color:#1b1630;text-shadow:none;letter-spacing:normal;text-transform:none;margin:0 0 8px}.xp-boite p{margin:8px 0}.xp-petit{font-size:13px;color:#4a4566}' +
    '.xp-b{display:block;width:100%;min-height:46px;font:inherit;font-weight:700;border:2px solid #1b1630;border-radius:8px;background:var(--xc-accent,#ffd166);color:#1b1630;margin:8px 0 0;cursor:pointer}.xp-b.xp-sec{background:#fff}.xp-b[disabled]{opacity:.55}' +
    '.xp-err{color:#b0003a;font-weight:600;min-height:1.2em}.xp-gros{font:800 28px/1.2 system-ui,-apple-system,sans-serif}' +
    '.xp-boite ul{margin:8px 0;padding-left:18px;font-size:14px;max-height:220px;overflow:auto}' +
    '.xp-piece{display:inline-block;width:.7em;height:.7em;background:#ffd166;border:2px solid #1b1630;border-radius:2px;box-shadow:inset -2px -2px 0 #e0a100;vertical-align:-.05em;margin-right:.3em}';
  var fond = null, boite = null, ouvreur = null, finir = null, tour = 0;

  function el(tag, attrs, enfants) {
    var n = document.createElement(tag);
    for (var k in (attrs || {})) { if (k === 'texte') n.textContent = attrs[k]; else if (k === 'classe') n.className = attrs[k]; else n.setAttribute(k, attrs[k]); }
    (enfants || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function bouton(texte, classe, action) { var b = el('button', { type: 'button', classe: 'xp-b ' + (classe || ''), texte: texte }); b.onclick = action; return b; }
  function style() { if (!document.getElementById('xp-style')) { var s = el('style', { id: 'xp-style' }); s.textContent = css; document.head.appendChild(s); } }
  function piece() { return el('span', { classe: 'xp-piece', 'aria-hidden': 'true' }); }
  function montrer(titre) {
    style();
    if (finir) { var f = finir; finir = null; f(false); } // une fenêtre en remplace une autre : la demande d'avant est close
    if (!fond) {
      fond = el('div', { classe: 'xp-fond' });
      boite = el('div', { classe: 'xp-boite', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'xp-titre' });
      fond.appendChild(boite);
      fond.addEventListener('click', function (e) { if (e.target === fond) fermer(); });
      document.addEventListener('keydown', function (e) { if (fond && fond.parentNode && e.key === 'Escape') fermer(); });
    }
    if (!fond.parentNode) { ouvreur = document.activeElement; document.body.appendChild(fond); }
    boite.textContent = '';
    var h = el('h2', { id: 'xp-titre', tabindex: '-1', texte: titre });
    boite.appendChild(h); setTimeout(function () { try { h.focus(); } catch (e) {} }, 30);
  }
  function fermer() {
    if (fond && fond.parentNode) fond.parentNode.removeChild(fond);
    if (ouvreur && ouvreur.focus) try { ouvreur.focus(); } catch (e) {}
    if (finir) { var f = finir; finir = null; f(false); }
  }
  var motifs = { don: 'offerts', correction: 'correction', depense: 'dépensés' };
  var jour = function (s) { return String(s || '').slice(0, 10).split('-').reverse().join('/'); };

  function ouvrir() {
    montrer('Mes pixous');
    if (!moiEmail()) {
      boite.appendChild(el('p', { texte: 'Les pixous sont la monnaie des apps xlndr lab. Ils vivent dans ton compte xlndr lab (facultatif). Ils ne s’achètent pas : ils sont offerts pendant la bêta.' }));
      boite.appendChild(bouton('Ouvrir mon compte', '', function () { fermer(); if (C()) C().ouvrir(); }));
      boite.appendChild(bouton('Plus tard', 'xp-sec', fermer));
      return;
    }
    var gros = el('p', { classe: 'xp-gros' }, [piece(), String(solde())]);
    var liste = el('ul'), info = el('p', { classe: 'xp-petit', texte: 'Les pixous sont offerts pendant la bêta. Ils ne s’achètent pas, n’ont pas de valeur en argent et ne s’échangent pas entre personnes.' });
    var remplir = function () {
      gros.textContent = ''; gros.append(piece(), String(solde()));
      liste.textContent = '';
      (d.mouvements || []).forEach(function (m) {
        liste.appendChild(el('li', { texte: (m.montant > 0 ? '+' : '') + m.montant + ' ' + (motifs[m.motif] || '') + (m.objet ? ' (' + m.app + ' : ' + m.objet + ')' : '') + ' · ' + jour(m.date) }));
      });
      if (!liste.firstChild) liste.appendChild(el('li', { texte: navigator.onLine === false ? 'Historique visible quand tu as du réseau.' : 'Aucun mouvement pour l’instant.' }));
    };
    remplir();
    boite.append(gros, info, el('p', { classe: 'xp-petit', texte: 'Historique (tout ce qu’on garde sur tes pixous) :' }), liste, bouton('Fermer', '', fermer),
      bouton('Mon compte xlndr lab', 'xp-sec', function () { fermer(); if (C()) C().ouvrir(); }));
    rafraichir().then(function () { if (fond && fond.parentNode && moiEmail()) remplir(); });
  }

  // Débloquer : confirmation avec le prix affiché, puis le serveur décide. Promesse -> true si l'objet est débloqué.
  function debloquer(objet) {
    return new Promise(function (resoudre) {
      if (possede(objet)) return resoudre(true);
      // Premium rendu : on ne laisse pas dépenser des pixous pour ce qui se reprend gratuitement.
      if (C() && C().etat().rendu) { window.alert('Tu as rendu ton premium : reprends-le (c’est gratuit) dans « Mon compte » avant de dépenser des pixous.'); return resoudre(false); }
      var o = offre(objet);
      if (!o) return resoudre(false); // pas d'offre ouverte : l'objet n'est pas payant
      montrer('Débloquer « ' + o.nom + ' »');
      var moi = ++tour; // une réponse du serveur arrivée après « Annuler » ne touche plus aux fenêtres
      finir = resoudre;
      var ok = function (v) { if (moi !== tour || finir !== resoudre) return; finir = null; fermer(); resoudre(v); };
      if (!moiEmail()) {
        boite.appendChild(el('p', {}, ['Prix : ', piece(), el('b', { texte: o.prix + ' pixous' }), '. Les pixous vivent dans ton compte xlndr lab (facultatif) et sont offerts pendant la bêta : rien à payer.']));
        boite.appendChild(bouton('Ouvrir mon compte', '', function () { ok(false); if (C()) C().ouvrir(); }));
        boite.appendChild(bouton('Plus tard', 'xp-sec', function () { ok(false); }));
        return;
      }
      var manque = o.prix - solde();
      boite.appendChild(el('p', {}, ['Prix : ', piece(), el('b', { texte: o.prix + ' pixous' }), ' · Tu as ', piece(), el('b', { texte: String(solde()) }), '.']));
      var err = el('p', { classe: 'xp-err', role: 'alert' });
      if (manque > 0) {
        compter('pixous_manque');
        boite.appendChild(el('p', { texte: 'Il te manque ' + manque + ' pixous. Ils sont offerts pendant la bêta : ils ne s’achètent pas.' }));
        boite.appendChild(bouton('Fermer', '', function () { ok(false); }));
        return;
      }
      boite.appendChild(el('p', { classe: 'xp-petit', texte: 'C’est à toi pour toujours, sur tous tes appareils, avec ton compte.' }));
      var go = bouton('Débloquer pour ' + o.prix + ' pixous', '', function () {
        go.disabled = true; err.textContent = '';
        C().appelAuth('POST', '/api/pixous/debloquer', { app: cfg.app, objet: objet, prix: o.prix }).then(function (r) {
          if (r.status === 200 && r.json && r.json.deblocage) {
            // le débit est fait côté serveur : on le note même si la fenêtre a été fermée entre-temps
            if (moiEmail()) {
              var debl = d.deblocages.filter(function (x) { return !(x.app === cfg.app && x.objet === objet); }).concat([r.json.deblocage]);
              ecrire({ qui: moiEmail(), solde: r.json.solde | 0, deblocages: debl, offres: d.offres, mouvements: d.mouvements });
              rafraichir();
            }
            ok(true); return;
          }
          if (moi !== tour) return;
          go.disabled = false;
          if (r.status === 409 || r.status === 404 || r.status === 402) { rafraichir(); err.textContent = r.status === 409 ? 'Le prix vient de changer. Ferme et réessaie.' : (r.status === 402 ? 'Pas assez de pixous.' : 'Cette offre n’est plus ouverte.'); }
          else if (r.status === 401) err.textContent = 'Reconnecte-toi à ton compte, puis réessaie.';
          else if (r.status === 429) err.textContent = 'Trop d’essais. Attends 5 minutes.';
          else err.textContent = 'Le compte ne répond pas pour l’instant. Rien n’a été dépensé si l’objet n’est pas débloqué.';
        }, function () { if (moi !== tour) return; go.disabled = false; err.textContent = 'Pas de réseau. Débloquer demande du réseau ; réessaie plus tard (un deuxième appui ne coûte jamais deux fois).'; });
      });
      boite.append(err, go, bouton('Annuler', 'xp-sec', function () { ok(false); }));
    });
  }
  // Compteur anonyme gardé sur le téléphone (niveau 1, mêmes règles que les clics du kit) : rien n'est envoyé d'ici.
  function compter(k) { try { var c = 'xk-clics-' + cfg.app, j = JSON.parse(localStorage.getItem(c)) || {}; j[k] = (j[k] || 0) + 1; localStorage.setItem(c, JSON.stringify(j)); } catch (e) {} }

  // Badge : visible seulement pour une personne connectée qui a des pixous ou quand une offre est ouverte dans cette app.
  function peindre(b) {
    var voir = !!moiEmail() && (solde() > 0 || offres().length > 0);
    b.hidden = !voir;
    if (!voir) return;
    style(); b.textContent = ''; b.append(piece(), String(solde()));
    b.setAttribute('aria-label', 'Mes pixous : ' + solde());
  }
  function badge(b) { if (!b) return; badges.push(b); b.addEventListener('click', ouvrir); peindre(b); }

  window.XlndrPixous = {
    init: function (o) {
      cfg.app = o.app; cfg.nom = o.nom || o.app; cfg.onChange = o.onChange || null;
      // connexion, déconnexion ou changement de compte : la copie suit le compte
      var avant = moiEmail();
      if (C() && C().surChangement) C().surChangement(function () { var m = moiEmail(); if (m !== avant) { avant = m; if (d.qui !== m) ecrire(sansCompte()); if (m) rafraichir(); } });
      if (d.qui && d.qui !== moiEmail()) ecrire(sansCompte()); else prevenir();
      if (navigator.onLine !== false) rafraichir();
      // retour du réseau ou retour dans l'app : un don reçu entre-temps apparaît sans relancer l'app (au plus une fois par minute)
      var vu = Date.now();
      var revoir = function () { if (navigator.onLine !== false && Date.now() - vu > 60000 && !(typeof document !== 'undefined' && document.hidden)) { vu = Date.now(); rafraichir(); } };
      if (typeof addEventListener === 'function') { addEventListener('online', function () { vu = 0; revoir(); }); if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', revoir); }
      return etat();
    },
    etat: etat, solde: solde, offre: offre, possede: possede, debloquer: debloquer, ouvrir: ouvrir, fermer: fermer,
    rafraichir: rafraichir, badge: badge,
    surChangement: function (f) { ecouteurs.push(f); }
  };
})();
