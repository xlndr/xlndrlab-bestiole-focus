/* Bestiole focus : interface. Toute la logique testable est dans logic.js (window.BF). */
(function () {
  'use strict';
  // Socle commun : une bestiole payante est un droit « skin:<id> » (kit/droits.json). Une seule question : XlndrPixous.possede().
  // Il couvre le premium (règle I-044 : une bestiole sortie après la version figée n'est pas incluse), un déblocage en pixous et un avantage offert.
  // Pixous : une bestiole verrouillée peut se débloquer en pixous quand son offre est ouverte côté serveur (« skin:<id> »).
  // Sans offre ouverte, rien ne change : la fenêtre de mesure d'avant reste.
  const pxObjet = k => 'skin:' + k.id;
  const pxOffre = k => window.XlndrPixous ? XlndrPixous.offre(pxObjet(k)) : null;
  const pxPossede = k => !!(window.XlndrPixous && XlndrPixous.possede(pxObjet(k)));
  const ACCES = pxPossede;
  const PREMIUM = () => !!(window.XlndrPixous && XlndrPixous.possede('statut:premium')); // premium « à vie » : un droit comme les autres
  const BF = window.BF;
  const $ = id => document.getElementById(id);
  const IS_ANDROID_APP = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const PLATEFORME = IS_ANDROID_APP ? 'android' : 'web';

  let s;
  try { s = BF.loadState(localStorage.getItem(BF.STORE_KEY)); } catch (e) { s = BF.freshState(); }
  const save = () => { try { localStorage.setItem(BF.STORE_KEY, JSON.stringify(s)); } catch (e) { /* stockage plein ou bloqué */ } };
  const log = (type, data) => { BF.logEvent(s, type, data); save(); };

  const COLORS = { contour: '#0f1a12', reflet: '#ffffff', joue: '#ff9cc0', terre: '#8a5a3b', terre2: '#a8724c', zzz: '#bfe9ff',
    fane: '#a8a08a', fane2: '#6f6a5a', larme: '#79b8ff', coeur: '#ff8a3d' };
  const spOf = id => BF.SPECIES.find(k => k.id === id) || BF.SPECIES[0];

  // Skin de saison : ambiance (guirlande, neige, couleurs) liée à l'espèce choisie.
  const SAISON_OPTS = { vars: { '--bg': '#10232a', '--pink': '#e8394a', '--bg2': '#1d3d33' },
    fond: 'radial-gradient(circle at 50% 25%,#2d5a45 0,#10232a 65%) fixed', theme: '#10232a' };
  // L'ambiance du skin de Noël est tenue par l'app (XS.reserver) : le kit des thèmes ne l'éteint pas. Dès que le skin change, la main revient au kit.
  let ambianceApp = false;
  function appliquerAmbiance() {
    if (!window.XS) return;
    const k = spOf(s.sp);
    if (k.saison && XS.ouverte(k.saison)) { XS.reserver(true); ambianceApp = true; XS.ambiance(k.saison, SAISON_OPTS); }
    else if (ambianceApp) { // rend la main au kit : il rallume son propre décor de saison s'il y en a un
      ambianceApp = false; XS.reserver(false); XS.ambiance(null, SAISON_OPTS);
      if (window.XK && XK.rafraichir) XK.rafraichir();
    }
  }
  function saison() {
    const r = BF.appliquerSaison(s, undefined, k => pxPossede(k) || !!(window.XlndrCompte && XlndrCompte.etat().rendu));
    if (r) { save(); log('skin_saison', { skin: s.sp, auto: r }); }
    appliquerAmbiance();
    return r;
  }

  function paint(cv, st, frame, fane, sp) {
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, 32, 32);
    for (const p of BF.sprite(st, frame, fane)) {
      ctx.fillStyle = sp[p.c] || COLORS[p.c] || '#f0f';
      ctx.fillRect(p.x, p.y, 1, 1);
    }
    if (sp.bonnet && !fane && st >= 2 && window.XS) { // skin de Noël : bonnet posé sur la tête
      const tete = BF.sprite(st, frame, fane).filter(p => p.c === 'corps' || p.c === 'ombre').reduce((m, p) => Math.min(m, p.y), 32);
      XS.dessinerBonnet(ctx, 10, tete - 6, COLORS.contour);
    }
  }

  const SAY = {
    idle: ['Plante-moi, je pousserai si tu restes avec moi.', 'Un petit focus ensemble ?', 'Je suis une graine pleine d’ambition.'],
    0: ['Zzz… je germe…', 'Chut, je prends racine.', 'Ne me regarde pas trop, je suis timide.'],
    1: ['Ça pousse ! Continue !', 'Une feuille ! Deux feuilles !', 'Je sens le soleil de ta concentration.'],
    2: ['J’ai des yeux maintenant !', 'On y est presque, tiens bon.', 'Je grandis grâce à toi.'],
    ok: ['TA-DA ! Je suis adulte !', 'Merci, je file dans ton jardin !', 'Quelle concentration, champion·ne !'],
    fane: ['Oh… je me suis fanée.', 'Tu es parti·e trop longtemps…', 'La prochaine fois, je compte sur toi.'],
    retour: ['Ouf, tu es revenu·e à temps !', 'Je t’ai vu partir… ne recommence pas !']
  };
  const pick = a => a[Math.floor(Math.random() * a.length)];

  let frame = 0, last = null; // last = { st, fane } de la dernière séance terminée (affichée au repos)
  let lastStage = -1;

  function fmt(sec) { const m = Math.floor(sec / 60), x = sec % 60; return String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0'); }

  function render() {
    const r = s.run;
    document.body.classList.toggle('running', !!r);
    $('idle').hidden = !!r; $('busy').hidden = !r;
    const st = r ? BF.stage(BF.progress(r)) : (last ? last.st : 0);
    const fane = !r && last ? last.fane : false;
    paint($('pet'), st, frame, fane, spOf(r ? r.sp : s.sp));
    if (r) {
      const rem = BF.remainingSec(r);
      $('timer').textContent = fmt(rem); $('dimT').textContent = fmt(rem);
      $('fill').style.width = Math.round(BF.progress(r) * 100) + '%';
      if (st !== lastStage) { $('say').textContent = pick(SAY[st]); lastStage = st; $('timerTxt').textContent = 'Encore ' + Math.ceil(rem / 60) + ' minute(s)'; }
      paint($('dimPet'), st, frame, false, spOf(r.sp));
    } else lastStage = -1;
    const n = BF.streak(s);
    $('streak').textContent = '🌱 ' + n + ' j';
    $('streak').setAttribute('aria-label', 'Série : ' + n + ' jour(s) d’affilée avec une bestiole adulte');
    document.querySelectorAll('#durs .btn').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.min) === s.dur)));
    $('go').textContent = 'PLANTER · ' + s.dur + ' MIN';
    $('graceTxt').textContent = s.mode === 'souple' ? '1 min' : '10 s';
  }

  setInterval(() => { frame++; if (!document.hidden) { if (s.run) heartbeat(); else render(); } }, 500);

  function toast(t) {
    const el = $('toast'); el.textContent = t; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2800);
  }

  // Durées
  for (const m of BF.DURATIONS) {
    const b = document.createElement('button');
    b.className = 'btn sky'; b.textContent = m + ' min'; b.dataset.min = m;
    b.onclick = () => { s.dur = m; save(); render(); };
    $('durs').appendChild(b);
  }
  $('custom').onclick = () => { $('customMin').value = s.dur; open('m-custom'); };
  $('customForm').onsubmit = e => {
    e.preventDefault();
    const v = Number($('customMin').value);
    if (Number.isInteger(v) && v >= BF.DUR_MIN && v <= BF.DUR_MAX) { s.dur = v; save(); close('m-custom'); render(); }
    else toast('Un nombre entier entre 1 et 120 minutes');
  };

  // Séance
  let wake = null;
  async function wakeOn() {
    try { if ('wakeLock' in navigator && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { wake = null; }
  }
  function wakeOff() { try { if (wake) wake.release(); } catch (e) { /* ignoré */ } wake = null; }

  $('go').onclick = () => {
    BF.start(s); save(); last = null; lastStage = -1;
    log('focus_debut', { duree: s.dur, mode: s.mode }); mesure('sessions');
    wakeOn(); render();
    if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(30);
  };

  // Mesure anonyme (totaux de la semaine) : rien si le Labo est coupé.
  function mesure(k) { if (window.XlndrLabo && s.labo !== false) XlndrLabo.compter(k); }
  // Labo déjà coupé : on efface les totaux en attente et on ne compte plus.
  if (s.labo === false && window.XlndrLabo) XlndrLabo.choisir(false);

  function ended(res) {
    mesure('sessions_fin.' + (res === 'ok' ? 'finie' : 'abandonnee'));
    if (res === 'ok') {
      last = { st: 3, fane: false };
      $('say').textContent = pick(SAY.ok);
      toast('Bestiole adulte ! Elle rejoint ton jardin 🌸');
      if (navigator.vibrate) navigator.vibrate([60, 60, 120]);
      maybeRate();
    } else if (res === 'fane') {
      last = { st: 2, fane: true };
      $('say').textContent = pick(SAY.fane);
      toast('Ta bestiole a fané : tu as quitté l’app trop longtemps.');
    }
    wakeOff(); closeDim(); render();
  }

  // Un autre onglet a changé l'état : on le reprend tel quel.
  window.addEventListener('storage', e => {
    if (e.key !== BF.STORE_KEY) return;
    s = BF.loadState(e.newValue); last = null; lastStage = -1; appliquerAmbiance(); syncSettings(); render();
  });
  function reload() { try { s = BF.loadState(localStorage.getItem(BF.STORE_KEY)); } catch (e) { /* on garde l'état en mémoire */ } }

  function heartbeat() {
    const res = (s.run.hiddenAt != null ? BF.show(s) : BF.tick(s)); save();
    if (res === 'ok' || res === 'fane') ended(res);
    else if (res === 'retour') { $('say').textContent = pick(SAY.retour); render(); }
    else render();
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) reload();
    if (!s.run) { render(); return; }
    if (document.hidden) { BF.hide(s); save(); }
    else {
      const res = BF.show(s); save();
      if (res === 'ok' || res === 'fane') ended(res);
      else { if (res === 'retour') { $('say').textContent = pick(SAY.retour); toast('Ouf ! Reste avec ta bestiole.'); } wakeOn(); render(); }
    }
  });
  window.addEventListener('pagehide', () => { if (s.run) { BF.hide(s); save(); } });

  let quitArmed = 0;
  $('quit').onclick = () => {
    if (Date.now() - quitArmed > 4000) { quitArmed = Date.now(); toast('Appuie encore pour abandonner (elle fanera)'); return; }
    quitArmed = 0; BF.giveUp(s); save(); ended('fane');
  };

  // Écran tamisé
  $('dimGo').onclick = () => { $('dim').hidden = false; $('dim').focus(); log('ecran_tamise', {}); };
  function closeDim() { if ($('dim').hidden) return; $('dim').hidden = true; (s.run ? $('dimGo') : $('go')).focus(); }
  $('dim').onclick = closeDim;
  $('dim').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); closeDim(); } };

  $('pet').onclick = () => {
    const r = s.run;
    $('say').textContent = pick(r ? SAY[BF.stage(BF.progress(r))] : last ? SAY[last.fane ? 'fane' : 'ok'] : SAY.idle);
  };
  $('pet').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('pet').onclick(); } };

  // Onglets
  document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
    document.querySelectorAll('nav button').forEach(x => { x.classList.toggle('on', x === b); if (x === b) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
    for (const t of ['home', 'garden', 'set']) $('s-' + t).hidden = t !== b.dataset.tab;
    if (b.dataset.tab === 'garden') renderGarden();
    window.scrollTo(0, 0);
  });

  // Jardin
  const JOURS = ['di', 'lu', 'ma', 'me', 'je', 've', 'sa'];
  function renderGarden() {
    const w = BF.week(s), max = Math.max(...w.map(d => d.min), 25);
    $('week').innerHTML = '';
    w.forEach((d, i) => {
      const col = document.createElement('div');
      const bar = document.createElement('b');
      bar.style.height = Math.round(d.min / max * 80) + 'px';
      const [y, m, dd] = d.k.split('-').map(Number);
      const lab = document.createElement('span');
      lab.textContent = JOURS[new Date(y, m - 1, dd).getDay()];
      if (i === 6) lab.className = 'today';
      col.title = d.k + ' : ' + d.min + ' min';
      col.setAttribute('role', 'img');
      col.setAttribute('aria-label', lab.textContent + ' ' + dd + ' : ' + d.min + ' minutes, ' + d.ok + ' bestiole(s) adulte(s)');
      col.append(bar, lab);
      $('week').appendChild(col);
    });
    const tot = BF.totals(s), wk = w.reduce((a, d) => a + d.min, 0);
    $('statTxt').textContent = wk + ' min de focus cette semaine · ' + tot.adultes + ' adulte(s), ' + tot.fanees + ' fanée(s) en tout · série : ' + BF.streak(s) + ' jour(s).';
    $('garden').innerHTML = '';
    const g = BF.garden(s, 36);
    for (const x of g) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 32; cv.className = 'px';
      paint(cv, x.ok ? 3 : 2, 0, !x.ok, spOf(x.sp));
      cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', (x.ok ? 'Adulte' : 'Fanée') + ', ' + x.min + ' min, le ' + x.t);
      cv.title = x.t + ' · ' + x.min + ' min';
      $('garden').appendChild(cv);
    }
    $('gardenTxt').textContent = g.length ? 'Les plus récentes d’abord.' : 'Ton jardin est vide : lance une première séance !';
    $('skins').innerHTML = '';
    for (const k of BF.skinsVisibles()) {
      const d = document.createElement('button');
      d.className = 'skin' + (s.sp === k.id ? ' on' : '');
      const ouvert = k.libre || ACCES(k), px = ouvert ? null : pxOffre(k);
      d.setAttribute('aria-label', k.nom + (ouvert ? '' : px ? ' (verrouillée, ' + px.prix + ' pixous)' : ' (verrouillée)'));
      const cv = document.createElement('canvas'); cv.width = cv.height = 32; cv.className = 'px';
      paint(cv, 3, 0, false, k);
      d.append(cv, document.createTextNode(k.nom));
      if (!ouvert) { const l = document.createElement('span'); l.className = 'lock'; l.textContent = px ? '🔒 ' + px.prix : '🔒'; d.appendChild(l); }
      d.onclick = () => {
        if (BF.choisirSkin(s, k.id, undefined, ACCES)) { save(); if (k.saison) log('skin_saison', { skin: k.id, auto: '' }); appliquerAmbiance(); renderGarden(); render(); }
        else if (px) XlndrPixous.debloquer(pxObjet(k)).then(ok => { if (ok) { log('skin_pixous', { skin: k.id, prix: px.prix }); d.onclick(); } });
        else openPaywall('espece-' + k.id);
      };
      $('skins').appendChild(d);
    }
  }

  // Offre « à vie » en mode mesure : rien n'est vendu.
  let payFrom = '';
  function openPaywall(from) {
    if (PREMIUM()) { XlndrCompte.ouvrir(); return; } // déjà premium : pas de fausse porte
    payFrom = from;
    $('price').textContent = s.price;
    log('paywall', { depuis: from, action: 'ouvert', prix: s.price });
    open('m-pay', '#payT');
  }
  $('buy').onclick = () => openPaywall('jardin');
  $('payGo').onclick = () => { log('paywall', { depuis: payFrom, action: 'achat_clic', prix: s.price }); close('m-pay'); open('m-soon'); };
  $('payNo').onclick = () => { log('paywall', { depuis: payFrom, action: 'ferme', prix: s.price }); close('m-pay'); };

  // Modales
  let opener = null;
  const focusables = m => [...m.querySelectorAll('button,input,textarea,select,a[href]')].filter(e => !e.disabled && e.offsetParent !== null);
  function open(id, focusSel) {
    if (!document.querySelector('.modal:not([hidden])')) opener = document.activeElement;
    $(id).hidden = false;
    const f = (focusSel && $(id).querySelector(focusSel)) || focusables($(id))[0];
    if (f) f.focus();
  }
  function close(id) {
    $(id).hidden = true;
    if (!document.querySelector('.modal:not([hidden])') && opener && opener.focus) { opener.focus(); opener = null; }
  }
  function closeTop() {
    const m = [...document.querySelectorAll('.modal:not([hidden])')].pop(); if (!m) return;
    if (m.id === 'm-pay') log('paywall', { depuis: payFrom, action: 'ferme', prix: s.price });
    if (m.id === 'm-rate') { s.rated = BF.dayKey(); save(); }
    close(m.id);
  }
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => closeTop());
  document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m) closeTop(); }));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeTop(); return; }
    const m = [...document.querySelectorAll('.modal:not([hidden])')].pop(); if (!m || e.key !== 'Tab') return;
    const f = focusables(m); if (!f.length) return;
    const first = f[0], lastF = f[f.length - 1];
    if (!f.includes(document.activeElement)) { e.preventDefault(); (e.shiftKey ? lastF : first).focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastF.focus(); }
    else if (!e.shiftKey && document.activeElement === lastF) { e.preventDefault(); first.focus(); }
  });

  // Note fun : proposée au plus une fois par jour, après une réussite, jamais bloquante.
  function maybeRate() {
    if (s.rated === BF.dayKey() || s.labo === false) return;
    setTimeout(() => { if (!s.run) openRate(); }, 1600);
  }
  function openRate() {
    $('stars').innerHTML = '';
    for (let i = 1; i <= 5; i++) {
      const b = document.createElement('button');
      b.textContent = '🌱'; b.setAttribute('aria-label', i + ' sur 5'); b.style.opacity = .35 + i * .13;
      b.onclick = () => { log('note_fun', { valeur: i }); mesure('fun.' + i); s.rated = BF.dayKey(); save(); close('m-rate'); toast(s.labo === false ? 'Labo coupé : rien n’est enregistré' : 'Merci pour ta note !'); };
      $('stars').appendChild(b);
    }
    open('m-rate');
  }
  $('rate').onclick = openRate;

  // Porte mystère
  document.querySelectorAll('[data-door]').forEach(b => b.onclick = () => {
    if (s.door === b.dataset.door) { toast('Ton vote est déjà noté.'); return; }
    s.door = b.dataset.door;
    s.log = s.log.filter(e => e.type !== 'porte_mystere');
    log('porte_mystere', { idee: 'focus-a-plusieurs', vote: s.door });
    save(); syncSettings(); toast('Vote noté, merci !');
  });

  // Envoyer mes données (partage natif, sinon copie)
  $('send').onclick = async () => {
    const ex = BF.feedbackExport(s, PLATEFORME);
    const txt = BF.feedbackSummary(ex) + '\n\n' + JSON.stringify(ex);
    try {
      if (navigator.share) { await navigator.share({ title: 'Bestiole focus · Labo', text: txt }); log('envoi', {}); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    $('sendTxt').value = txt; open('m-send');
  };
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText($('sendTxt').value); toast('Copié !'); log('envoi', {}); }
    catch (e) { $('sendTxt').select(); toast('Sélectionné : copie-le à la main'); }
  };

  let armed = 0;
  $('reset').onclick = () => {
    if (Date.now() - armed > 4000) { armed = Date.now(); toast('Appuie encore une fois pour tout effacer'); return; }
    armed = 0;
    const price = s.price, labo = s.labo; s = BF.freshState(); s.price = price; s.labo = labo; save(); last = null; render(); renderGarden(); syncSettings();
    toast('Tout est remis à zéro.');
  };

  // Réglages
  function syncSettings() {
    $('mode').value = s.mode;
    $('labo').checked = s.labo !== false;
    for (const id of ['door', 'rate', 'send']) $(id).hidden = s.labo === false;
    document.querySelectorAll('[data-door]').forEach(b => b.setAttribute('aria-pressed', String(s.door === b.dataset.door)));
  }
  $('mode').onchange = () => { s.mode = $('mode').value === 'souple' ? 'souple' : 'strict'; save(); render(); log('reglage', { mode: s.mode }); };
  $('labo').onchange = () => {
    s.labo = $('labo').checked;
    if (window.XlndrLabo) XlndrLabo.choisir(s.labo);
    if (!s.labo) { s.log = []; s.door = ''; s.rated = ''; }
    save(); syncSettings(); toast(s.labo ? 'Labo activé, merci !' : 'Labo coupé et vidé.');
  };

  if (IS_ANDROID_APP) $('kofi').hidden = true; // règle paiements Google Play
  $('ver').textContent = 'v' + BF.VERSION;
  // Compte xlndr lab (facultatif)
  function updCompte() {
    const e = window.XlndrCompte ? XlndrCompte.etat() : null;
    $('compteTxt').textContent = !e ? 'Compte indisponible.' : !e.connecte ? 'Facultatif : garde ton premium, tes thèmes et tes médailles dans toutes les apps xlndr lab.' : (e.premium ? '★ Premium · ' : 'Connecté·e · ') + e.email;
    $('compte').textContent = e && e.connecte ? 'MON COMPTE' : 'ME CONNECTER';
    $('buy').hidden = PREMIUM();
    if (!$('s-garden').hidden || !$('s-set').hidden) renderGarden();
  }
  // Compte, pixous, thèmes, consentement, installation, son, hors ligne : le socle (xlndr-socle.js) branche tout et ouvre les fenêtres des boutons data-xs.
  // Quand le compte ou les droits changent (connexion, déblocage, avantage offert ou retiré), il envoie « xs-droits » : on redessine.
  addEventListener('xs-droits', () => { updCompte(); saison(); render(); renderGarden(); });
  updCompte();
  // Comptage de niveau 1 déjà déclaré dans kit/collecte.json : ouvertures, et installations (une fois par appareil, même clé qu'avant : personne n'est recompté).
  mesure('ouvertures');
  try {
    const instKey = 'xlndr-n1-bestiole-focus-inst';
    if (!localStorage.getItem(instKey) && (navigator.standalone === true || matchMedia('(display-mode: standalone)').matches)) { mesure('installations'); localStorage.setItem(instKey, '1'); }
  } catch (e) { /* stockage bloqué */ }

  // Reprise d'une séance après fermeture ou rechargement
  $('say').textContent = pick(SAY.idle);
  let justEnded = false; // séance terminée pendant l'absence : on montre d'abord son résultat
  if (s.run) {
    const res = BF.resume(s); save();
    if (res === 'ok' || res === 'fane') { ended(res); justEnded = true; } else wakeOn();
  }
  saison(); syncSettings(); render();

  // Raccourcis d'icône (appui long sur l'icône, Android) : un geste, rien ne quitte le téléphone.
  const sc = BF.shortcutAction(location.search, s);
  if (sc) {
    history.replaceState(null, '', location.pathname); // un rechargement ne relance pas de séance
    log('raccourci', { action: sc.type });
    if (sc.type === 'lancer' && !justEnded) { $('go').onclick(); toast('Séance de ' + sc.dur + ' min lancée depuis le raccourci'); }
    else if (sc.type === 'deja') toast('Une séance est déjà en cours');
    else if (sc.type === 'jardin') { const b = document.querySelector('nav [data-tab=garden]'); if (b) b.click(); }
  }
  if (!s.log.some(e => e.type === 'ouverture' && e.t === BF.dayKey())) log('ouverture', {});

})();
