/* Bestiole focus : logique pure (sans DOM), testée par `npm test`.
   Navigateur : window.BF ; Node : require('./www/logic.js'). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./saison.js'));
  else root.BF = factory(root.XS);
})(typeof self !== 'undefined' ? self : this, function (XS) {
  'use strict';

  const APP = 'bestiole-focus';
  const VERSION = '0.1.7';
  const STORE_KEY = 'bf_v1';
  const LOG_MAX = 200, SESS_MAX = 1000;
  const DURATIONS = [10, 25, 45, 60]; // minutes proposées
  const DUR_MIN = 1, DUR_MAX = 120, DUR_DEFAULT = 25;
  const GRACE = { strict: 10, souple: 60 }; // secondes hors de l'app tolérées
  const PRICES = ['1,99 €', '2,99 €', '3,99 €'];

  /** Bestioles : Pépin est gratuit, les autres sont l'offre « à vie » (mode mesure). */
  const SPECIES = [
    { id: 'pepin', nom: 'Pépin', libre: true, corps: '#9be37a', ombre: '#5cae4c', feuille: '#2f8f46', fleur: '#ffd34e', graine: '#c98b4f' },
    { id: 'mousse', nom: 'Mousse', libre: false, corps: '#b8f0e0', ombre: '#6fc9b0', feuille: '#2a9d8f', fleur: '#ffffff', graine: '#8d6e63' },
    { id: 'braise', nom: 'Braise', libre: false, corps: '#ffb38a', ombre: '#e9775a', feuille: '#c0392b', fleur: '#ffe066', graine: '#6d4c41' },
    { id: 'givre', nom: 'Givre', libre: false, corps: '#d6e8ff', ombre: '#94b4ea', feuille: '#4a78d0', fleur: '#e7f2ff', graine: '#7f8fa6' },
    { id: 'cosmo', nom: 'Cosmo', libre: false, corps: '#d9c4ff', ombre: '#a284ee', feuille: '#5b3cc4', fleur: '#ff8fc8', graine: '#4a3f6b' },
    { id: 'noel', nom: 'Lutin', libre: true, saison: 'noel', bonnet: true, corps: '#3fae5a', ombre: '#24803f', feuille: '#1f5e33', fleur: '#ffd34e', graine: '#8d5a3b', coeur: '#fff3a8' }
  ];

  function dayKey(d) {
    d = d instanceof Date ? d : new Date(d == null ? Date.now() : d);
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function addDays(key, n) {
    const [y, m, d] = key.split('-').map(Number);
    return dayKey(new Date(y, m - 1, d + n));
  }
  function clampDur(m) {
    m = Math.round(Number(m));
    if (!Number.isFinite(m)) return DUR_DEFAULT;
    return Math.min(DUR_MAX, Math.max(DUR_MIN, m));
  }
  function randomPrice(rnd) {
    rnd = rnd || Math.random;
    return PRICES[Math.floor(rnd() * PRICES.length) % PRICES.length];
  }

  function freshState(rnd) {
    return {
      v: 1,
      dur: DUR_DEFAULT,
      mode: 'strict',
      sp: 'pepin',
      saisonVue: '',     // dernière saison où l'espèce de saison a été mise (ex. 'noel-2026')
      avantSaison: '',   // espèce gratuite à remettre à la fin de la saison
      sessions: [],   // { t: 'AAAA-MM-JJ', min, ok, sp } : jamais d'heure
      run: null,      // séance en cours { start, dur, sp, hiddenAt, seen, warn } (horodatage local, effacé à la fin)
      price: randomPrice(rnd),
      log: [],
      rated: '',
      door: '',
      labo: true
    };
  }

  function loadState(raw, rnd) {
    const s = freshState(rnd);
    let o = null;
    try { o = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { o = null; }
    if (!o || typeof o !== 'object') return s;
    if (o.dur != null) s.dur = clampDur(o.dur);
    if (o.mode === 'souple') s.mode = 'souple';
    if (SPECIES.some(k => k.id === o.sp)) s.sp = o.sp;
    if (typeof o.saisonVue === 'string') s.saisonVue = o.saisonVue;
    if (SPECIES.some(k => k.id === o.avantSaison && !k.saison)) s.avantSaison = o.avantSaison;
    if (Array.isArray(o.sessions)) s.sessions = o.sessions.filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(x.t) && Number.isFinite(x.min) && x.min >= 0 && x.min <= DUR_MAX)
      .map(x => ({ t: x.t, min: x.min, ok: !!x.ok, sp: SPECIES.some(k => k.id === x.sp) ? x.sp : 'pepin' })).slice(-SESS_MAX);
    const r = o.run;
    if (r && Number.isFinite(r.start) && Number.isFinite(r.dur)) {
      s.run = { start: r.start, dur: clampDur(r.dur), sp: SPECIES.some(k => k.id === r.sp) ? r.sp : s.sp,
        hiddenAt: Number.isFinite(r.hiddenAt) ? r.hiddenAt : null, seen: Number.isFinite(r.seen) ? r.seen : r.start, warn: Number(r.warn) || 0 };
    }
    if (PRICES.includes(o.price)) s.price = o.price;
    if (Array.isArray(o.log)) s.log = o.log.filter(safeEvent).slice(-LOG_MAX);
    if (typeof o.rated === 'string') s.rated = o.rated;
    if (o.door === 'oui' || o.door === 'non') s.door = o.door;
    if (o.labo === false) s.labo = false;
    return s;
  }

  /** Un événement du Labo n'a que des valeurs courtes, sans heure ni horodatage. */
  function safeEvent(e) {
    if (!e || typeof e !== 'object' || typeof e.type !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.t)) return false;
    return Object.keys(e).every(k => {
      const v = e[k];
      if (typeof v === 'number') return Number.isFinite(v) && Math.abs(v) < 1e6;
      if (typeof v === 'string') return v.length <= 40 && (k === 't' || !/\d{2}:\d{2}|T\d\d/.test(v));
      return typeof v === 'boolean';
    });
  }

  const graceMs = s => GRACE[s.mode] * 1000;
  const endOf = r => r.start + r.dur * 60000;

  function start(s, now) {
    now = now == null ? Date.now() : +now;
    s.run = { start: now, dur: s.dur, sp: s.sp, hiddenAt: null, seen: now, warn: 0 };
    return s;
  }

  /** Avancement 0..1 de la séance. */
  function progress(r, now) {
    if (!r) return 0;
    now = now == null ? Date.now() : +now;
    return Math.max(0, Math.min(1, (now - r.start) / (r.dur * 60000)));
  }
  function remainingSec(r, now) {
    if (!r) return 0;
    now = now == null ? Date.now() : +now;
    return Math.max(0, Math.ceil((endOf(r) - now) / 1000));
  }

  /** Stade de croissance : 0 graine, 1 pousse, 2 petite bestiole, 3 bestiole adulte (fin). */
  function stage(p) {
    if (p >= 1) return 3;
    if (p >= 0.6) return 2;
    if (p >= 0.25) return 1;
    return 0;
  }

  /** Termine la séance (réussie ou fanée) et l'archive au jour près. */
  function finish(s, ok, now) {
    const r = s.run; if (!r) return s;
    now = now == null ? Date.now() : +now;
    const min = ok ? r.dur : Math.min(r.dur, Math.floor(Math.max(0, Math.min(now, endOf(r)) - r.start) / 60000));
    s.sessions.push({ t: dayKey(new Date(r.start)), min, ok: !!ok, sp: r.sp });
    if (s.sessions.length > SESS_MAX) s.sessions.splice(0, s.sessions.length - SESS_MAX);
    logEvent(s, ok ? 'focus_ok' : 'focus_fane', { duree: r.dur, minutes: min, mode: s.mode, sorties: r.warn }, new Date(now));
    s.run = null;
    return s;
  }

  function giveUp(s, now) {
    if (!s.run) return s;
    const r = s.run; finish(s, false, now);
    s.log.length && (s.log[s.log.length - 1].abandon = true);
    return s;
  }

  /** L'app passe en arrière-plan. */
  function hide(s, now) {
    if (s.run && s.run.hiddenAt == null) s.run.hiddenAt = now == null ? Date.now() : +now;
    return s;
  }

  /**
   * L'app revient au premier plan (ou se rouvre). Renvoie 'ok' (finie pendant une courte absence),
   * 'fane' (absence trop longue), 'retour' (absence tolérée) ou '' (rien à signaler).
   */
  function show(s, now, reprise) {
    const r = s.run; if (!r) return '';
    now = now == null ? Date.now() : +now;
    const away = r.hiddenAt;
    r.hiddenAt = null;
    r.seen = now;
    if (away == null) return '';
    // horloge reculée pendant l'absence : impossible de mesurer, on fane par prudence
    if (now < away) { finish(s, false, away); return 'fane'; }
    const end = endOf(r);
    if (end <= away) { finish(s, true, now); return 'ok'; }
    const gap = Math.min(now, end) - away;
    if (gap > graceMs(s)) { finish(s, false, away); return 'fane'; }
    if (now >= end) { finish(s, true, now); return 'ok'; }
    if (!reprise) r.warn++;
    return 'retour';
  }

  /** Réouverture de l'app (rechargement, app tuée) : l'absence part du dernier signe de vie. */
  function resume(s, now) {
    const r = s.run; if (!r) return '';
    if (r.hiddenAt == null) r.hiddenAt = r.seen;
    return show(s, now, true);
  }

  /** Battement de cœur quand l'app est visible : renvoie 'ok' si la séance est terminée. */
  function tick(s, now) {
    const r = s.run; if (!r) return '';
    now = now == null ? Date.now() : +now;
    if (r.hiddenAt != null) return '';
    // horloge reculée : on décale le début pour ne pas rallonger la séance
    if (now < r.seen) { r.start += now - r.seen; r.seen = now; }
    // page gelée sans changement de visibilité (veille, système) : c'est une absence
    if (now - r.seen > graceMs(s) + 2000) { r.hiddenAt = r.seen; return show(s, now); }
    r.seen = now;
    if (now >= endOf(r)) { finish(s, true, now); return 'ok'; }
    return '';
  }

  function minutesOn(s, k) {
    return s.sessions.filter(x => x.t === k).reduce((a, x) => a + x.min, 0);
  }
  function okOn(s, k) { return s.sessions.some(x => x.t === k && x.ok); }

  /** Série de jours avec au moins une bestiole adulte (aujourd'hui compte s'il y en a une). */
  function streak(s, now) {
    let k = dayKey(now == null ? new Date() : now);
    if (!okOn(s, k)) k = addDays(k, -1);
    let n = 0;
    while (okOn(s, k) && n < 3650) { n++; k = addDays(k, -1); }
    return n;
  }

  function week(s, now) {
    const t = dayKey(now == null ? new Date() : now), out = [];
    for (let i = 6; i >= 0; i--) {
      const k = addDays(t, -i);
      out.push({ k, min: minutesOn(s, k), ok: s.sessions.filter(x => x.t === k && x.ok).length });
    }
    return out;
  }

  function totals(s) {
    const ok = s.sessions.filter(x => x.ok);
    return { adultes: ok.length, fanees: s.sessions.length - ok.length, minutes: s.sessions.reduce((a, x) => a + x.min, 0) };
  }

  /** Les dernières bestioles du jardin (réussies et fanées), la plus récente d'abord. */
  function garden(s, n) {
    return s.sessions.slice(-(n || 40)).reverse();
  }

  function logEvent(s, type, data, now) {
    if (s.labo === false) return s;
    s.log.push(Object.assign({ t: dayKey(now == null ? new Date() : now), type }, data || {}));
    if (s.log.length > LOG_MAX) s.log.splice(0, s.log.length - LOG_MAX);
    return s;
  }

  function feedbackExport(s, plateforme, now, rnd) {
    rnd = rnd || Math.random;
    const lot = Math.floor(rnd() * 0xffffff).toString(16).padStart(6, '0');
    const tot = totals(s);
    return {
      schema: 'xlndr-feedback/v1',
      app: APP, version: VERSION, plateforme: plateforme || 'web',
      lot, envoye_le: dayKey(now == null ? new Date() : now),
      resume: {
        jours_actifs: new Set(s.sessions.map(x => x.t)).size,
        bestioles_adultes: tot.adultes,
        bestioles_fanees: tot.fanees,
        minutes_focus: tot.minutes,
        duree_reglee: s.dur,
        mode: s.mode,
        prix_teste: s.price
      },
      evenements: s.log.slice()
    };
  }

  function feedbackSummary(ex) {
    const c = t => ex.evenements.filter(e => e.type === t).length;
    return 'Bestiole focus ' + ex.version + ' · ' + ex.resume.bestioles_adultes + ' bestiole(s) adulte(s), ' +
      ex.resume.bestioles_fanees + ' fanée(s), ' + ex.resume.minutes_focus + ' min de focus\n' +
      'Labo : ' + c('note_fun') + ' note(s), ' + c('porte_mystere') + ' vote(s), ' + c('paywall') + ' clic(s) offre\n' +
      'Aucun nom, aucune heure, aucun identifiant. Merci !';
  }

  /**
   * Bestiole sur une grille 24×24, construite par formes (pixel art original, aucun sprite copié).
   * st : 0..3 (stade), fane : true si la bestiole a fané. Rend [{ x, y, c }].
   */
  function sprite(st, frame, fane) {
    const W = 24, H = 24, px = [], f = frame || 0;
    const bob = (!fane && st >= 2 && f % 4 >= 2) ? 1 : 0;
    // pot de terre
    for (let x = 6; x <= 17; x++) px.push({ x, y: 20, c: 'contour' });
    for (let y = 21; y <= 23; y++) for (let x = 7 - (y === 21 ? 0 : 0); x <= 16; x++) {
      const edge = x === 7 || x === 16 || y === 23;
      px.push({ x, y, c: edge ? 'contour' : (y === 21 ? 'terre2' : 'terre') });
    }
    const set = (x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) px.push({ x, y, c }); };
    const blob = (cx, cy, rx, ry, body) => {
      const inside = (x, y) => { const dx = (x - cx) / rx, dy = (y - cy) / ry; return dx * dx + dy * dy <= 1; };
      for (let y = 0; y < 20; y++) for (let x = 0; x < W; x++) {
        if (inside(x, y)) set(x, y, (!inside(x + 1, y) || !inside(x, y + 1)) ? body[1] : body[0]);
        else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inside(x + a, y + b))) set(x, y, 'contour');
      }
    };
    if (st === 0) {
      // graine qui dort dans la terre
      blob(11.5, 17.5 - (f % 6 === 5 ? 1 : 0), 3.6, 2.6, ['graine', 'contour']);
      set(10, 17, 'reflet');
      set(12, 15 - (f % 2), 'zzz'); set(14, 13 - (f % 2), 'zzz');
      return px;
    }
    if (st === 1) {
      blob(11.5, 17.6, 3.6, 2.6, ['graine', 'contour']);
      // tige et deux feuilles
      for (let y = 11; y <= 15; y++) set(11 + (f % 4 === 3 && y < 13 ? 1 : 0), y, 'feuille');
      set(9, 11, 'feuille'); set(10, 11, 'feuille'); set(10, 12, 'feuille');
      set(13, 10, 'feuille'); set(14, 10, 'feuille'); set(12, 11, 'feuille');
      set(11, 17, 'contour'); set(12, 17, 'contour');
      return px;
    }
    const big = st === 3;
    const cy = (big ? 13.5 : 15) + (fane ? 2 : 0) + bob, rx = big ? 7.6 : 5.6, ry = big ? 6.2 : 4.6;
    blob(11.5, cy, rx, ry, fane ? ['fane', 'fane2'] : ['corps', 'ombre']);
    const top = Math.round(cy - ry) - 1;
    // feuille ou fleur sur la tête
    if (fane) {
      set(11, top, 'fane2'); set(12, top + 1, 'fane2'); set(13, top + 2, 'fane2'); set(14, top + 3, 'fane2');
    } else {
      set(11, top, 'feuille'); set(12, top, 'feuille'); set(11, top - 1, 'feuille');
      set(10, top - 2, 'feuille'); set(9, top - 2, 'feuille'); set(13, top - 1, 'feuille'); set(14, top - 2, 'feuille');
      if (big) {
        const fy = top - 4;
        set(11, fy, 'fleur'); set(13, fy, 'fleur'); set(12, fy - 1, 'fleur'); set(12, fy + 1, 'fleur'); set(12, fy, 'coeur');
      }
    }
    // yeux
    const ey = Math.round(cy) - 1, ex1 = big ? 8 : 9, ex2 = big ? 14 : 13;
    const blink = !fane && f % 12 === 11;
    for (const ex of [ex1, ex2]) {
      if (fane) { set(ex, ey + 1, 'contour'); set(ex + 1, ey + 1, 'contour'); }
      else if (blink) { set(ex, ey + 1, 'contour'); set(ex + 1, ey + 1, 'contour'); }
      else { set(ex, ey, 'contour'); set(ex + 1, ey, 'contour'); set(ex, ey + 1, 'contour'); set(ex + 1, ey + 1, 'contour'); set(ex, ey, 'reflet'); }
    }
    // joues et bouche
    const my = ey + 3;
    if (fane) {
      set(11, my, 'contour'); set(12, my, 'contour'); set(10, my + 1, 'contour'); set(13, my + 1, 'contour');
      set(ex2 + 3, ey, 'larme'); set(ex2 + 3, ey + 1, 'larme');
    } else {
      set(ex1 - 1, my - 1, 'joue'); set(ex2 + 2, my - 1, 'joue');
      if (big) { set(10, my, 'contour'); set(11, my + 1, 'contour'); set(12, my + 1, 'contour'); set(13, my, 'contour'); }
      else { set(11, my, 'contour'); set(12, my, 'contour'); }
      set(Math.round(11.5 - rx + 2), Math.round(cy) - 2, 'reflet');
    }
    return px;
  }

  /* ---------- Skins de saison (module commun saison.js) ---------- */
  const saisonOuverte = (k, now) => !k.saison || !!(XS && XS.ouverte(k.saison, now));

  /** Skins proposés à cette date : les skins de saison n'apparaissent que pendant leur saison. */
  function skinsVisibles(now) { return SPECIES.filter(k => saisonOuverte(k, now)); }

  /**
   * Début de saison : le skin de saison est mis une fois par an (on garde le skin d'avant).
   * Fin de saison : retour automatique au skin d'avant (gratuit), sinon au skin de base.
   * Renvoie 'debut', 'fin' ou ''.
   */
  // premium (facultatif) : fonction k => bool, vraie si le compte xlndr lab débloque ce skin (règle I-044).
  function appliquerSaison(s, now, premium) {
    const cur = SPECIES.find(k => k.id === s.sp);
    if (cur && cur.saison && !saisonOuverte(cur, now)) {
      const av = SPECIES.find(k => k.id === s.avantSaison && (k.libre || (premium && premium(k))) && !k.saison);
      s.sp = av ? av.id : 'pepin'; s.avantSaison = '';
      return 'fin';
    }
    const z = XS && XS.active(now);
    const sk = z && SPECIES.find(k => k.saison === z);
    if (sk && s.saisonVue !== XS.cle(z, now)) {
      s.saisonVue = XS.cle(z, now);
      if (s.sp !== sk.id) { s.avantSaison = s.sp; s.sp = sk.id; return 'debut'; }
    }
    return '';
  }

  /** Choix d'un skin par la personne (gratuit seulement) : renvoie false si refusé. */
  function choisirSkin(s, id, now, premium) {
    const k = SPECIES.find(x => x.id === id);
    if (!k || !(k.libre || (premium && premium(k))) || !saisonOuverte(k, now)) return false;
    if (k.saison) { if (!SPECIES.some(x => x.id === s.sp && x.saison)) s.avantSaison = s.sp; }
    else s.avantSaison = '';
    s.sp = id;
    return true;
  }

  /** Raccourci d'icône (appui long, manifeste « shortcuts ») : lit ?action=… et dit quoi faire.
   *  « lancer » démarre une séance de la durée choisie en dernier, sauf si une séance tourne déjà. */
  function shortcutAction(search, s) {
    let a = '';
    try { a = new URLSearchParams(search || '').get('action') || ''; } catch (e) { return null; }
    if (a === 'lancer') return s && s.run ? { type: 'deja' } : { type: 'lancer', dur: clampDur(s && s.dur) };
    if (a === 'jardin') return { type: 'jardin' };
    return null;
  }

  return {
    APP, VERSION, STORE_KEY, LOG_MAX, SESS_MAX, DURATIONS, DUR_MIN, DUR_MAX, DUR_DEFAULT, GRACE, PRICES, SPECIES, skinsVisibles, appliquerSaison, choisirSkin,
    dayKey, addDays, clampDur, freshState, loadState, start, progress, remainingSec, stage, finish, giveUp, hide, show, resume, tick,
    minutesOn, streak, week, totals, garden, logEvent, feedbackExport, feedbackSummary, sprite, shortcutAction
  };
});
