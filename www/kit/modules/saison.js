/* Skins de saison xlndr lab : module commun, identique dans chaque app (copier tel quel).
   Rôle : dire quelle saison est ouverte (Noël : du 1er au 26 décembre, heure locale),
   dessiner le bonnet de Noël en pixel art (dessin original xlndr lab) et poser l'ambiance
   (guirlande + neige pixel + couleurs) sur la page. Aucun réseau, aucune donnée envoyée.
   Navigateur : window.XS ; Node : require('./www/saison.js'). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.XS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Saisons : [mois, jour] de début et de fin, bornes incluses. Le 27/12, retour au skin de base. */
  const SAISONS = {
    noel: { id: 'noel', nom: 'Noël', du: [12, 1], au: [12, 26] }
  };

  const mj = d => (d.getMonth() + 1) * 100 + d.getDate();

  /** La saison `id` est-elle ouverte à la date `date` (par défaut : maintenant) ? */
  function ouverte(id, date) {
    const z = SAISONS[id];
    if (!z) return false;
    const v = mj(date || new Date());
    return v >= z.du[0] * 100 + z.du[1] && v <= z.au[0] * 100 + z.au[1];
  }

  /** Saison ouverte à cette date, ou null. */
  function active(date) {
    return Object.keys(SAISONS).find(id => ouverte(id, date)) || null;
  }

  /** Clé unique par saison et par année (ex. « noel-2026 ») : sert à ne proposer le skin qu'une fois par an. */
  function cle(id, date) { return id + '-' + (date || new Date()).getFullYear(); }

  /** Date de fin lisible (« 26/12 »). */
  function fin(id) {
    const z = SAISONS[id];
    return z ? String(z.au[1]).padStart(2, '0') + '/' + String(z.au[0]).padStart(2, '0') : '';
  }

  /**
   * Choix du skin d'ambiance.
   * pref : 'auto' (défaut : la saison s'allume toute seule), 'off' (la personne a choisi le skin de base).
   * Hors saison, toujours null : c'est le retour automatique au skin gratuit de base.
   */
  function ambianceChoisie(pref, date) {
    if (pref === 'off') return null;
    return active(date);
  }

  /* ---------- Pixel art : bonnet de Noël (12 × 7, original) ---------- */
  const BONNET = [
    '..........WW',
    '.......RRRWW',
    '.....RRRRr..',
    '...RRRRRRr..',
    '..RRRRRRRRr.',
    'WWWWWWWWWWWW',
    'wWWWWwWWWWWw'
  ];
  const TEINTES = { R: '#e8394a', r: '#a8192b', W: '#ffffff', w: '#d7e4f2' };

  /** Pixels du bonnet ({ x, y, c } avec c en hexa), coin haut gauche en (gauche, haut), contour compris. */
  function bonnet(gauche, haut, contour) {
    const px = [], plein = (x, y) => y >= 0 && y < BONNET.length && x >= 0 && x < 12 && BONNET[y][x] !== '.';
    for (let y = -1; y <= BONNET.length; y++) for (let x = -1; x <= 12; x++) {
      if (plein(x, y)) px.push({ x: gauche + x, y: haut + y, c: TEINTES[BONNET[y][x]] });
      else if (contour && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => plein(x + a, y + b)) && y < BONNET.length)
        px.push({ x: gauche + x, y: haut + y, c: contour });
    }
    return px;
  }

  /** Dessine le bonnet sur un contexte 2D. */
  function dessinerBonnet(ctx, gauche, haut, contour) {
    for (const p of bonnet(gauche, haut, contour)) { ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, 1, 1); }
  }

  /* ---------- Ambiance sur la page (navigateur seulement) ---------- */
  const AMB = { id: null, timer: 0, themeAvant: null, vars: [], fondAvant: null };

  // Styles posés par JavaScript (élément par élément) : compatible avec une CSP « style-src 'self' ».
  const GUIRLANDE_CSS = { position: 'fixed', left: '0', right: '0', top: 'env(safe-area-inset-top, 0px)', height: '12px', zIndex: '60',
    pointerEvents: 'none', backgroundRepeat: 'repeat-x', backgroundSize: '48px 12px', imageRendering: 'pixelated' };
  const NEIGE_CSS = { position: 'fixed', left: '0', top: '0', width: '100%', height: '100%', zIndex: '59', pointerEvents: 'none', imageRendering: 'pixelated' };

  function poserVars(opts) {
    const html = document.documentElement, body = document.body;
    for (const k of AMB.vars || []) html.style.removeProperty(k);
    if (AMB.fondAvant != null) { body.style.background = AMB.fondAvant; AMB.fondAvant = null; }
    AMB.vars = [];
    if (!opts) return;
    for (const [k, v] of Object.entries(opts.vars || {})) { html.style.setProperty(k, v); AMB.vars.push(k); }
    if (opts.fond) { AMB.fondAvant = body.style.background || ''; body.style.background = opts.fond; }
  }

  function guirlande(phase) {
    const c = document.createElement('canvas'); c.width = 16; c.height = 4;
    const x = c.getContext('2d');
    x.fillStyle = '#1f5e33';
    for (let i = 0; i < 16; i++) x.fillRect(i, i < 8 ? (i < 4 ? 0 : 1) : (i < 12 ? 1 : 0), 1, 1);
    const ampoules = phase ? ['#ffd34e', '#e8394a'] : ['#e8394a', '#4fd1ff'];
    [[3, 0], [11, 1]].forEach(([bx, by], i) => {
      x.fillStyle = '#0b1430'; x.fillRect(bx, by + 1, 2, 1);
      x.fillStyle = ampoules[i]; x.fillRect(bx, by + 2, 2, 2);
    });
    return c.toDataURL();
  }

  /* ---------- Flocons cliquables : un appui sur un flocon le fait éclater (« poop » ou « piout ») ---------- */
  let audioCtx = null;
  function sonCoupe() {
    try { if (globalThis.XlndrSon && globalThis.XlndrSon.coupe) return !!globalThis.XlndrSon.coupe(); } catch (e) {}
    try { return localStorage.getItem('xlndr-son-muet') === '1'; } catch (e) { return false; }
  }
  /** Petit bruitage synthétisé (aucun fichier) : « poop » grave qui tombe ou « piout » aigu qui monte. */
  function bruitPop(variante) {
    if (sonCoupe()) return;
    try {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
      audioCtx = audioCtx || new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t = audioCtx.currentTime, o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = variante ? 'triangle' : 'sine';
      if (variante) { o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(1500, t + .09); o.frequency.exponentialRampToValueAtTime(900, t + .16); }
      else { o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(110, t + .14); }
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.22, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + (variante ? .18 : .16));
      o.connect(g); g.connect(audioCtx.destination); o.start(t); o.stop(t + .2);
    } catch (e) {}
  }
  const INTERACTIF = 'a,button,input,select,textarea,label,summary,[role=button],[contenteditable]';
  /** Flocon le plus proche du point (x, y en pixels écran), à moins de `rayon` pixels, ou null. */
  function floconProche(flocons, echelle, x, y, rayon) {
    let best = null, d2 = rayon * rayon;
    for (const f of flocons) {
      if (f.mort) continue;
      const dx = (f.x + f.g / 2) * echelle - x, dy = (f.y + f.g / 2) * echelle - y, d = dx * dx + dy * dy;
      if (d <= d2) { d2 = d; best = f; }
    }
    return best;
  }
  function ecouterAppuis() {
    if (AMB.appuis) return; AMB.appuis = true;
    addEventListener('pointerup', e => { // pointerup : sur iPhone, c'est lui qui débloque le son (pointerdown ne compte pas comme geste)
      if (!AMB.id || !AMB.cv || !AMB.cv.isConnected || e.button > 0) return;
      if (e.target && e.target.closest && e.target.closest(INTERACTIF)) return; // on n'éclate pas un flocon en visant un bouton
      const f = floconProche(AMB.flocons, innerWidth / AMB.cv.width, e.clientX, e.clientY, 22);
      if (!f) return;
      f.mort = true; f.pop = 0; bruitPop(Math.random() < .5);
      setTimeout(() => { if (f.mort) { f.mort = false; f.y = -2; f.x = Math.random() * (AMB.cv ? AMB.cv.width : 100); AMB.dessiner && AMB.dessiner(); } }, 4000); // filet : revient aussi si les animations sont réduites
      AMB.dessiner && AMB.dessiner();
    }, { passive: true });
  }

  function demarrerNeige(cv, couleur) {
    const coul = couleur ? [couleur, couleur] : ['rgba(255,255,255,.85)', 'rgba(255,255,255,.6)'];
    const reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = cv.getContext('2d');
    let flocons = [];
    AMB.cv = cv;
    const taille = () => {
      cv.width = Math.max(60, Math.round(innerWidth / 4)); cv.height = Math.max(80, Math.round(innerHeight / 4));
      const n = Math.round(cv.width * cv.height / 500);
      flocons = Array.from({ length: n }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, v: .15 + Math.random() * .35, g: Math.random() < .25 ? 2 : 1, p: Math.random() * 6 }));
      AMB.flocons = flocons;
    };
    const dessiner = () => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (const f of flocons) {
        if (f.mort) { // éclat : 4 éclats qui s'écartent puis le flocon repart du haut
          if (f.pop < 7 && !reduit) {
            const r = 1 + f.pop * .8; ctx.fillStyle = coul[0];
            for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.fillRect(Math.round(f.x + a * r), Math.round(f.y + b * r), 1, 1);
          }
          continue;
        }
        ctx.fillStyle = f.g === 2 ? coul[0] : coul[1]; ctx.fillRect(Math.round(f.x), Math.round(f.y), f.g, f.g);
      }
    };
    AMB.dessiner = dessiner;
    taille(); dessiner(); ecouterAppuis();
    AMB.resize = () => { taille(); dessiner(); };
    if (!AMB.ecoute) { AMB.ecoute = true; addEventListener('resize', () => { if (AMB.id && AMB.resize) AMB.resize(); }); }
    if (reduit) return; // neige immobile si l'appareil demande moins d'animations
    let t = 0;
    const pas = () => {
      if (!AMB.id) return;
      if (!document.hidden) {
        t++;
        for (const f of flocons) {
          if (f.mort) { if (++f.pop > 40) { f.mort = false; f.y = -2; f.x = Math.random() * cv.width; } continue; }
          f.y += f.v; f.x += Math.sin((t + f.p * 20) / 30) * .15;
          if (f.y > cv.height) { f.y = -2; f.x = Math.random() * cv.width; }
        }
        dessiner();
      }
      AMB.timer = setTimeout(pas, 66); // ~15 images/s : léger pour la batterie
    };
    pas();
  }

  /**
   * Allume (id = 'noel') ou éteint (id = null) l'ambiance de saison.
   * opts : { vars: { '--bg': '#…' }, fond: 'css background du body', theme: '#couleur barre système', neige: true, couleurNeige: '#…' }
   */
  function ambiance(id, opts) {
    opts = opts || {};
    if (id && id === AMB.id && document.getElementById('xs-guirlande')) return id; // déjà affichée : on ne relance pas la neige
    const html = document.documentElement;
    if (AMB.id && AMB.id !== id) html.classList.remove('xs-' + AMB.id);
    clearTimeout(AMB.timer);
    ['xs-guirlande', 'xs-neige'].forEach(n => { const e = document.getElementById(n); if (e) e.remove(); });
    const meta = document.querySelector('meta[name=theme-color]');
    poserVars(null);
    if (!id || !SAISONS[id]) {
      if (meta && AMB.themeAvant) meta.content = AMB.themeAvant;
      AMB.id = null; return null;
    }
    AMB.id = id;
    poserVars(opts);
    html.classList.add('xs-' + id);
    if (meta && opts.theme) { if (AMB.themeAvant == null) AMB.themeAvant = meta.content; meta.content = opts.theme; }
    const g = document.createElement('div'); g.id = 'xs-guirlande'; g.setAttribute('aria-hidden', 'true');
    Object.assign(g.style, GUIRLANDE_CSS);
    const imgs = [guirlande(0), guirlande(1)]; let ph = 0;
    g.style.backgroundImage = 'url(' + imgs[0] + ')';
    document.body.appendChild(g);
    const clignote = () => { if (AMB.id !== id || !g.isConnected) return; ph ^= 1; g.style.backgroundImage = 'url(' + imgs[ph] + ')'; setTimeout(clignote, 800); };
    if (!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) setTimeout(clignote, 800);
    if (opts.neige !== false) {
      const cv = document.createElement('canvas'); cv.id = 'xs-neige'; cv.setAttribute('aria-hidden', 'true');
      Object.assign(cv.style, NEIGE_CSS);
      document.body.appendChild(cv); demarrerNeige(cv, opts.couleurNeige);
    }
    return id;
  }

  /* Une app qui pose elle-même l'ambiance (ex. un skin de saison à elle) la « réserve » : le kit des thèmes ne l'éteint plus et ne change plus la barre système.
     reserver(true) avant d'allumer, reserver(false) pour rendre la main au kit. */
  let RESERVEE = false;
  function reserver(oui) { RESERVEE = !!oui; }
  function reservee() { return RESERVEE; }
  return { SAISONS, ouverte, active, cle, fin, ambianceChoisie, BONNET, bonnet, dessinerBonnet, ambiance, reserver, reservee };
});
