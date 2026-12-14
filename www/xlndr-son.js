/* xlndr-son.js · module son commun xlndr lab (v1.0.1)
 * Musique de fond chiptune douce, jouée en direct par WebAudio (aucun fichier, hors ligne),
 * et bouton « couper le son » mémorisé sur l'appareil (localStorage « xlndr-son-muet »).
 * Branchement sans code :
 *   <script src="xlndr-son.js" data-piste="cocon" data-apres="#streak" defer></script>
 *   data-avant="<sélecteur>" data-classe="<classes>" : bouton juste avant cet élément, avec les classes de l'app.
 *   data-apres : sélecteur d'un élément à côté duquel poser le bouton ; sans lui, bouton flottant
 *   (data-coin="haut-droite" par défaut). data-bouton : sélecteur d'un bouton existant à réutiliser.
 * Usage :  XlndrSon.init({ piste: 'cocon' });            // musique au premier appui
 *          XlndrSon.bouton(document.querySelector('#x')) // ou XlndrSon.boutonFlottant()
 *          if (!XlndrSon.coupe()) jouerMonEffet();       // les effets suivent le même réglage
 */
(function (g) {
  'use strict';
  var KEY = 'xlndr-son-muet';
  var hz = function (n) { return 440 * Math.pow(2, (n - 69) / 12); };

  // Pistes originales xlndr lab. Notes en MIDI ; temps en croches.
  // [pas, note, durée]
  var PISTES = {
    cocon: { // lo-fi 16 bits, 76 BPM, 4/4 : Fmaj7 Em7 Dm7 Cmaj7
      nom: 'Cocon', bpm: 76, pas: 8, batterie: true,
      accords: [[41, 53, 57, 60, 64], [40, 52, 55, 59, 62], [38, 50, 53, 57, 60], [36, 48, 52, 55, 59]],
      melodie: [
        [[0, 69, 3], [3, 72, 1], [4, 71, 2], [6, 69, 2]],
        [[0, 67, 4], [4, 64, 2], [6, 67, 2]],
        [[0, 65, 3], [3, 69, 1], [4, 67, 2], [6, 65, 2]],
        [[0, 64, 6], [6, 62, 2]],
        [[0, 69, 2], [2, 72, 2], [4, 76, 3], [7, 74, 1]],
        [[0, 72, 2], [2, 71, 2], [4, 67, 4]],
        [[0, 65, 2], [2, 67, 2], [4, 69, 2], [6, 72, 2]],
        [[0, 71, 4], [4, 67, 4]]
      ]
    },
    lanterne: { // valse de village RPG, 84 BPM, 3/4 : Am F C G / Am F G E
      nom: 'Lanterne', bpm: 84, pas: 6, batterie: false,
      accords: [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62],
                [45, 57, 60, 64], [41, 57, 60, 65], [43, 55, 59, 62], [40, 56, 59, 64]],
      melodie: [
        [[0, 64, 3], [3, 69, 1], [4, 72, 2]],
        [[0, 72, 3], [3, 69, 1], [4, 65, 2]],
        [[0, 67, 4], [4, 64, 2]],
        [[0, 67, 2], [2, 71, 2], [4, 74, 2]],
        [[0, 72, 3], [3, 71, 1], [4, 69, 2]],
        [[0, 65, 2], [2, 69, 2], [4, 72, 2]],
        [[0, 71, 3], [3, 67, 1], [4, 62, 2]],
        [[0, 68, 4], [4, 64, 2]]
      ]
    }
  };

  var ctx = null, bus = null, musique = null, timer = null, prochain = 0, pas = 0;
  var piste = 'cocon', voulue = false, volume = 0.6, boutons = [];
  var coupe = false;
  try { coupe = localStorage.getItem(KEY) === '1'; } catch (e) {}

  function audio() {
    if (ctx) return ctx;
    var AC = g.AudioContext || g.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    bus = ctx.createGain(); bus.gain.value = coupe ? 0 : 1; bus.connect(ctx.destination);
    musique = ctx.createGain(); musique.gain.value = 0;
    // filtre passe-bas général : rien d'aigu ni de criard
    var doux = ctx.createBiquadFilter(); doux.type = 'lowpass'; doux.frequency.value = 2200; doux.Q.value = 0.3;
    // petit écho feutré pour l'ambiance
    var echo = ctx.createDelay(1); echo.delayTime.value = 0.36;
    var retour = ctx.createGain(); retour.gain.value = 0.28;
    var feutre = ctx.createBiquadFilter(); feutre.type = 'lowpass'; feutre.frequency.value = 1200;
    var humide = ctx.createGain(); humide.gain.value = 0.22;
    musique.connect(doux); doux.connect(bus);
    doux.connect(echo); echo.connect(feutre); feutre.connect(retour); retour.connect(echo); feutre.connect(humide); humide.connect(bus);
    return ctx;
  }

  // Une note douce : triangle (+ sinus une octave plus bas en option), attaque lente, fin arrondie.
  function note(t, n, dur, vol, o) {
    o = o || {};
    var osc = ctx.createOscillator(), gn = ctx.createGain();
    osc.type = o.type || 'triangle'; osc.frequency.setValueAtTime(hz(n), t);
    if (o.vibrato) {
      var lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(hz(n) * 0.006, t + 0.25);
      lfo.connect(lg); lg.connect(osc.frequency); lfo.start(t); lfo.stop(t + dur + 0.6);
    }
    var a = o.attaque || 0.03, r = o.relache || 0.25;
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.linearRampToValueAtTime(vol, t + a);
    gn.gain.setTargetAtTime(vol * (o.tenue == null ? 0.6 : o.tenue), t + a, dur * 0.4);
    gn.gain.setTargetAtTime(0.0001, t + dur, r / 3);
    osc.connect(gn); gn.connect(musique);
    osc.start(t); osc.stop(t + dur + r + 0.1);
  }
  function grosse(t) { // grosse caisse feutrée
    var o = ctx.createOscillator(), gn = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    gn.gain.setValueAtTime(0.22, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(gn); gn.connect(musique); o.start(t); o.stop(t + 0.3);
  }
  var bruit = null;
  function balai(t, v) { // balai sur caisse claire, très doux
    if (!bruit) {
      bruit = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
      var d = bruit.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
    s.buffer = bruit; f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.7;
    gn.gain.setValueAtTime(v, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    s.connect(f); f.connect(gn); gn.connect(musique); s.start(t); s.stop(t + 0.15);
  }

  function planifier() {
    var p = PISTES[piste], croche = 30 / p.bpm, mesures = p.melodie.length;
    while (prochain < ctx.currentTime + 0.25) {
      var t = prochain, k = pas % p.pas, m = Math.floor(pas / p.pas) % (mesures * 2), b = m % mesures;
      var section2 = m >= mesures, ac = p.accords[b % p.accords.length];
      // basse
      if (p.pas === 8 ? (k === 0 || k === 5) : k === 0)
        note(t, ac[0], croche * (p.pas === 8 ? (k === 0 ? 4 : 3) : 5), 0.13, { attaque: 0.01, tenue: 0.7, relache: 0.15 });
      // accompagnement
      if (p.pas === 8) {
        if (k === 0 || k === 3) for (var i = 1; i < ac.length; i++)
          note(t + i * 0.012, ac[i], croche * (k === 0 ? 3 : 4.5), 0.045, { type: 'sine', attaque: 0.02, tenue: 0.5, relache: 0.5 });
      } else if (k === 2 || k === 4) {
        for (var j = 1; j < ac.length; j++) note(t + j * 0.03, ac[j], croche * 1.6, 0.04, { type: 'sine', attaque: 0.015, tenue: 0.4, relache: 0.4 });
      }
      // mélodie (section 2 : une octave plus bas, plus feutrée)
      p.melodie[b].forEach(function (x) {
        if (x[0] === k) note(t, x[1] - (section2 ? 12 : 0), croche * x[2] * 0.95, section2 ? 0.12 : 0.11,
          { type: section2 ? 'sine' : 'triangle', vibrato: true, attaque: 0.04, tenue: 0.75, relache: 0.35 });
      });
      // batterie feutrée
      if (p.batterie) {
        if (k === 0 || k === 4) grosse(t);
        if (k === 2 || k === 6) balai(t, 0.05);
        if (k % 2 === 1) balai(t, 0.012);
      }
      prochain += croche; pas++;
    }
  }

  function lancer() {
    if (!audio()) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (timer) return;
    prochain = ctx.currentTime + 0.08; pas = 0;
    musique.gain.cancelScheduledValues(ctx.currentTime);
    musique.gain.setValueAtTime(0, ctx.currentTime);
    musique.gain.linearRampToValueAtTime(volume, ctx.currentTime + 1.5);
    planifier(); timer = setInterval(planifier, 60);
  }
  function arreter(vite) {
    if (!timer) return;
    clearInterval(timer); timer = null;
    var t = ctx.currentTime;
    musique.gain.cancelScheduledValues(t); musique.gain.setValueAtTime(musique.gain.value, t);
    musique.gain.linearRampToValueAtTime(0, t + (vite ? 0.05 : 0.6));
  }

  // ---------- bouton ----------
  var SVG_ON = '<svg viewBox="0 0 12 10" width="24" height="20" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M1 3h2v4H1zM3 3h1v4H3zM4 2h1v6H4zM5 1h1v8H5zM8 3h1v4H8zM10 1h1v8h-1zM9 2h1v1H9zM9 7h1v1H9z"/></svg>';
  var SVG_OFF = '<svg viewBox="0 0 12 10" width="24" height="20" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M1 3h2v4H1zM3 3h1v4H3zM4 2h1v6H4zM5 1h1v8H5zM7 3h1v1H7zM8 4h1v1H8zM9 5h1v1H9zM10 6h1v1h-1zM10 3h1v1h-1zM9 4h1v1H9zM8 5h1v1H8zM7 6h1v1H7z"/></svg>';
  function peindre() {
    boutons.forEach(function (b) {
      b.innerHTML = coupe ? SVG_OFF : SVG_ON;
      b.setAttribute('aria-pressed', coupe ? 'true' : 'false');
      b.setAttribute('aria-label', coupe ? 'Remettre le son' : 'Couper le son');
      b.title = coupe ? 'Remettre le son' : 'Couper le son';
    });
  }
  function regler(v) {
    coupe = !!v;
    try { localStorage.setItem(KEY, coupe ? '1' : '0'); } catch (e) {}
    if (ctx) {
      var t = ctx.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(bus.gain.value, t);
      bus.gain.linearRampToValueAtTime(coupe ? 0 : 1, t + 0.15);
    }
    if (coupe) arreter(true); else if (voulue) lancer();
    peindre();
    try { g.dispatchEvent(new CustomEvent('xlndr-son', { detail: { coupe: coupe } })); } catch (e) {}
  }

  var XlndrSon = {
    version: '1.0.1',
    pistes: Object.keys(PISTES).map(function (k) { return { id: k, nom: PISTES[k].nom }; }),
    // Démarre la musique au premier appui de l'utilisateur·ice (règle des navigateurs), sauf si le son est coupé.
    init: function (o) {
      o = o || {};
      if (o.piste && PISTES[o.piste]) piste = o.piste;
      if (o.volume != null) volume = o.volume;
      voulue = o.musique !== false;
      // Sur mobile, seul un appui terminé (pointerup / touchend / click) débloque l'audio :
      // l'écouteur reste en place et relance la musique tant que le contexte n'est pas « running »
      // (premier appui, retour d'arrière-plan, interruption iOS).
      var go = function () {
        if (coupe || !voulue) return;
        if (ctx && ctx.state === 'running' && timer) return;
        if (ctx && ctx.state !== 'running' && ctx.resume) ctx.resume();
        lancer();
      };
      ['pointerup', 'touchend', 'click', 'keydown'].forEach(function (ev) { g.addEventListener(ev, go, true); });
      document.addEventListener('visibilitychange', function () {
        if (!ctx) return;
        if (document.hidden) { arreter(true); ctx.suspend && ctx.suspend(); }
        else if (!coupe && voulue) { ctx.resume && ctx.resume(); lancer(); }
      });
      return XlndrSon;
    },
    jouer: function (id) { if (id && PISTES[id]) { if (id !== piste) { arreter(true); piste = id; } } voulue = true; if (!coupe) lancer(); },
    stop: function () { voulue = false; arreter(); },
    coupe: function () { return coupe; },
    couper: function (v) { regler(v == null ? !coupe : v); },
    joue: function () { return !!timer; },
    piste: function () { return piste; },
    // Transforme un bouton existant en bouton « couper le son ».
    bouton: function (el) {
      if (!el) return null;
      boutons.push(el); el.type = 'button';
      el.addEventListener('click', function (e) { e.stopPropagation(); regler(!coupe); });
      peindre(); return el;
    },
    // Ajoute un petit bouton pixel en coin d'écran.
    boutonFlottant: function (o) {
      o = o || {};
      var b = document.createElement('button');
      b.className = 'xlndr-son-btn';
      var s = b.style;
      s.position = 'fixed'; s.zIndex = '9999'; s[o.cote === 'gauche' ? 'left' : 'right'] = '10px';
      s[o.haut ? 'top' : 'bottom'] = 'calc(10px + env(safe-area-inset-' + (o.haut ? 'top' : 'bottom') + ', 0px))';
      s.width = '40px'; s.height = '40px'; s.padding = '0'; s.display = 'grid'; s.placeItems = 'center';
      s.border = '3px solid ' + (o.bord || '#1a1c2c'); s.background = o.fond || '#f4f4f4'; s.color = o.couleur || '#1a1c2c';
      s.boxShadow = '3px 3px 0 ' + (o.bord || '#1a1c2c'); s.cursor = 'pointer'; s.imageRendering = 'pixelated';
      (o.parent || document.body).appendChild(b);
      return XlndrSon.bouton(b);
    }
  };
  // Rendu hors ligne d'une piste (aperçus audio, tests) : renvoie une promesse d'AudioBuffer.
  XlndrSon._rendre = function (id, secondes, sr) {
    var OAC = g.OfflineAudioContext || g.webkitOfflineAudioContext; sr = sr || 44100;
    var sauve = [ctx, bus, musique, piste, prochain, pas, bruit, coupe];
    ctx = new OAC(2, Math.ceil(secondes * sr), sr); bus = musique = null; bruit = null; coupe = false;
    var c = ctx; ctx = null; var AC0 = g.AudioContext; g.AudioContext = function () { return c; };
    audio(); g.AudioContext = AC0; piste = id; prochain = 0.05; pas = 0;
    musique.gain.setValueAtTime(0, 0); musique.gain.linearRampToValueAtTime(volume, 1.5);
    var fin = secondes - 2.5; musique.gain.setValueAtTime(volume, fin); musique.gain.linearRampToValueAtTime(0, secondes - 0.2);
    // planifie toute la durée d'un coup (currentTime vaut 0 hors ligne)
    Object.defineProperty(ctx, 'currentTime', { value: secondes - 0.6, configurable: true });
    planifier();
    var r = ctx.startRendering();
    ctx = sauve[0]; bus = sauve[1]; musique = sauve[2]; piste = sauve[3]; prochain = sauve[4]; pas = sauve[5]; bruit = sauve[6]; coupe = sauve[7];
    return r;
  };
  g.XlndrSon = XlndrSon;

  // Branchement automatique par attributs data-* sur la balise <script>.
  var sc = typeof document !== 'undefined' && document.currentScript;
  if (sc && sc.hasAttribute('data-piste')) {
    var brancher = function () {
      var d = sc.dataset;
      XlndrSon.init({ piste: d.piste || 'cocon', volume: d.volume ? +d.volume : null, musique: d.musique !== 'non' });
      var cible = d.apres && document.querySelector(d.apres), avant = d.avant && document.querySelector(d.avant);
      if (d.bouton && document.querySelector(d.bouton)) XlndrSon.bouton(document.querySelector(d.bouton));
      else if (avant) { // bouton posé juste avant un élément, avec les classes de l'app (data-classe)
        var bt = document.createElement('button'); bt.className = 'xlndr-son-btn ' + (d.classe || '');
        avant.parentNode.insertBefore(bt, avant); XlndrSon.bouton(bt);
      } else if (cible) {
        var b = document.createElement('button'), box = document.createElement('span');
        b.className = 'xlndr-son-btn';
        b.style.cssText = 'width:36px;height:36px;padding:0;display:inline-grid;place-items:center;border:2px solid #000;' +
          'background:' + (d.fond || '#0007') + ';color:' + (d.couleur || '#ffcd75') + ';cursor:pointer;flex:none';
        box.style.cssText = 'display:inline-flex;align-items:center;gap:8px';
        cible.parentNode.insertBefore(box, cible); box.appendChild(cible); box.appendChild(b);
        XlndrSon.bouton(b);
      } else {
        var c = (d.coin || 'haut-droite').split('-');
        XlndrSon.boutonFlottant({ haut: c[0] === 'haut', cote: c[1], fond: d.fond, couleur: d.couleur, bord: d.bord });
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', brancher); else brancher();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = XlndrSon;
})(typeof window !== 'undefined' ? window : globalThis);
