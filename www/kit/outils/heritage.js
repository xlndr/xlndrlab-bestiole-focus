#!/usr/bin/env node
/* Contrôle d'héritage : l'app a-t-elle tout le socle, intact, et ne refait-elle rien toute seule ? Publication refusée sinon.
 * Usage : node www/kit/outils/heritage.js [dossier web]     (sans dépendance ; tourne dans chaque dépôt d'app)
 * Une exception s'écrit dans la fiche de l'app (dépôt du socle), avec sa raison : { "piece": "consentement", "raison": "…" } */
'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), vm = require('node:vm');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
// Mécanismes communs qu'une app ne doit pas refaire. Cherchés seulement dans les fichiers propres à l'app.
const REFAITS = [
  ['compte', /auth-with-otp|request-otp|\/api\/collections\/users/, 'connexion refaite à la main : passer par XlndrCompte'],
  ['droits', /\baAcces\s*\(|etat\(\)\.premium|\/api\/pixous|xlndr_pixous_v1|xlndr_compte_v1/, 'droits ou premium décidés à la main : passer par XlndrPixous.possede(…)'],
  ['mesure', /\/api\/donnees\/envoi|sendBeacon\s*\(/, 'mesure envoyée à la main : passer par XlndrLabo.compter(…)'],
  ['mesure', /google-analytics|googletagmanager|gtag\s*\(|matomo|plausible\.io|posthog|sentry\.io|hotjar|facebook\.net|doubleclick\.net/i, 'pisteur interdit'],
  ['consentement', /['"`]xlndr-consent-/, 'consentement lu ou écrit à la main : passer par XlndrConsent'],
  ['branchement', /Xlndr(Compte|Pixous)\.init\s*\(/, 'compte ou droits branchés à la main : xlndr-socle.js s’en charge'],
  ['branchement', /serviceWorker\.register\s*\(/, 'hors ligne branché à la main : le socle s’en charge'],
  ['vente', /js\.stripe\.com|checkout\.stripe|api\.revenuecat|buy\.stripe|paypal\.com/i, 'paiement réel : interdit tant que le mode mesure est actif'],
  ['secret', /-----BEGIN [A-Z ]*PRIVATE KEY|\bsk_(live|test)_\w{8}|\bAKIA[0-9A-Z]{16}|\bghp_\w{30}|\bxkeysib-\w{10}|AGE-SECRET-KEY-/, 'secret dans le code'],
];
const HOTES = ['compte.xlndrlab.online', 'catalogue.xlndrlab.online', 'liens.xlndrlab.online', 'ko-fi.com', 'www.w3.org', 'localhost'];

/** Un fichier de sources (champ « sources » de la fiche) peut citer des adresses, à condition de ne faire que des liens à toucher : ni appel réseau, ni contenu chargé, ni départ automatique. Garde-fou contre l'oubli, pas une garantie : la relecture reste nécessaire. */
const CHARGE = /fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\bimport\s*\(|\bImage\b|\bWorker\b|innerHTML|outerHTML|insertAdjacentHTML|document\.write|\.src\b|srcset|setAttribute|url\(|location|window\.open|\.click\(|\.submit\(|http:\/\/|wss?:\/\/|<(?:script|iframe|img|link)|["'`](?:script|iframe|img|link|object|embed|video|audio|form)["'`]/;
function lister(dir, base) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => {
    const r = base ? base + '/' + d.name : d.name;
    return d.name === 'node_modules' || d.name.startsWith('.') ? [] : d.isDirectory() ? lister(path.join(dir, d.name), r) : [r];
  });
}
/** Seules données de niveau 2 permises sans fenêtre à côté de l'envoi direct : celles du compte, demandées par la personne qui se connecte. En ajouter une = accord du pilote. */
const DU_COMPTE = ['compte_id', 'progression'];
/** Envoi direct (accord du pilote, app par app) : des totaux anonymes, envoyés quand on quitte l'app, et au plus les données de DU_COMPTE, qui ne passent jamais par cet envoi. À la place de la fenêtre, le bandeau « Mesure anonyme » informe et permet de refuser. */
function avecBandeau(fiche, col) {
  return !fiche.serveur && !!col && col.envoi_auto_n1 === true && col.envoi_direct === true && Array.isArray(col.donnees) && col.donnees.some(d => d.niveau === 1) && col.donnees.every(d => d.niveau === 1 || (d.niveau === 2 && DU_COMPTE.includes(d.cle)));
}
/** Rien à accepter : pas de serveur, seulement des totaux anonymes (niveau 1), et aucun envoi. Dans tout autre cas, ou au moindre doute, la fenêtre est obligatoire. */
function sansFenetre(fiche, col) {
  return !fiche.serveur && !!col && col.envoi_auto_n1 === false && Array.isArray(col.donnees) && col.donnees.every(d => d.niveau === 1);
}
function controler(web) {
  const e = [], lire = f => { try { return fs.readFileSync(path.join(web, f), 'utf8'); } catch (_) { return null; } };
  const json = f => { try { return JSON.parse(lire(f)); } catch (_) { return null; } };
  const socle = json('kit/SOCLE.json'), fiche = json('kit/app.json'), html = lire('index.html') || '';
  if (!socle || socle.format !== 'xlndr-socle-pose/v1') return ['le socle n’est pas posé : kit/SOCLE.json manque (outil poser.js du dépôt du socle)'];
  if (!fiche || fiche.format !== 'xlndr-app/v1') return ['la fiche de l’app manque : kit/app.json'];
  const exc = {};
  for (const x of fiche.exceptions || []) {
    if (!x || (!socle.pieces[x.piece] && !REFAITS.some(r => r[0] === x.piece) && x.piece !== 'hote') || typeof x.raison !== 'string' || x.raison.trim().length < 20) e.push('exception sans vraie raison (20 caractères au moins) : ' + JSON.stringify(x));
    else if (x.piece === 'secret') e.push('un secret ne peut pas être une exception'); else exc[x.piece] = x.raison;
  }
  // 1. Le socle est là, au caractère près
  for (const [f, h] of Object.entries(socle.fichiers)) {
    let b = null; try { b = fs.readFileSync(path.join(web, f)); } catch (_) {}
    if (!b) e.push(f + ' manque'); else if (sha(b) !== h) e.push(f + ' a été modifié : changer le socle, pas la copie');
  }
  // 2. Chaque pièce est posée, chargée et utilisable
  const page = html.replace(/<!--(?!\s*socle:)[\s\S]*?-->/g, ''); // une balise en commentaire ne compte pas
  if (typeof socle.balises !== 'string' || !page.replace(/\r/g, '').includes(socle.balises)) e.push('index.html : le bloc de scripts du socle manque ou a été modifié (relancer poser.js)');
  const sansV = f => f.replace(/\?.*$/, ''), srcs = [...page.matchAll(/<script[^>]+src=["']([^"']+)["']/g)].map(m => m[1]).filter(x => !/^[a-z]+:|^\/\//i.test(x));
  const code = lister(web).filter(f => /\.(html|js|mjs|css|svg)$/.test(f) && !(f in socle.fichiers) && !['kit/droits.js', 'kit/sw-fichiers.js'].includes(f)), textes = code.map(f => [f, lire(f)]), tout = textes.map(x => x[1]).join('\n');
  for (const [id, p] of Object.entries(socle.pieces)) {
    if (exc[id]) continue;
    if (!p.posee) { if (!p.option) e.push('pièce manquante : ' + p.nom + ' (' + id + ')'); continue; }
    if (id !== 'hors-ligne') for (const f of p.fichiers.concat(p.genere || [])) if (!srcs.some(x => sansV(x) === f)) e.push(p.nom + ' : ' + f + ' n’est pas chargé dans index.html');
    if (p.ancre && !p.ancre.split('|').some(a => tout.includes(a))) e.push(p.nom + ' : rien dans l’app ne l’utilise (attendu : ' + p.ancre.split('|').join(' ou ') + ')');
  }
  // 3. Hors ligne : sw.js est vraiment lu, et tout ce qu'il annonce et tout ce que la page charge est là
  if (!exc['hors-ligne']) {
    const self = {}, vus = []; let err = '';
    try {
      const ctx = vm.createContext({ self, importScripts: (...l) => l.forEach(f => { vus.push(f); if (f === 'kit/sw-fichiers.js') vm.runInContext(lire(f) || '', ctx, { timeout: 500 }); }) });
      vm.runInContext(lire('sw.js') || '', ctx, { timeout: 500 });
    } catch (x) { err = String(x && x.message); }
    const A = self.XS_APP, S = self.XS_SOCLE;
    if (err || !A || !S || vus.join() !== 'kit/sw-fichiers.js,kit/sw-socle.js') e.push('Hors ligne : sw.js ne passe pas par kit/sw-socle.js' + (err ? ' (' + err + ')' : ' (self.XS_APP, puis importScripts des deux fichiers du socle)'));
    else {
      if (A.nom !== fiche.app) e.push('Hors ligne : sw.js porte le nom « ' + A.nom + ' » au lieu de ' + fiche.app);
      if (A.version !== fiche.version) e.push('Hors ligne : sw.js est en version ' + A.version + ', la fiche en ' + fiche.version + ' : sans la même version, les mises à jour n’arrivent pas');
      const liste = ['index.html', 'legal.html', 'manifest.webmanifest'].concat(A.fichiers || [], S.fichiers).map(sansV);
      for (const f of liste) if (f !== './' && !fs.existsSync(path.join(web, f))) e.push('Hors ligne : ' + f + ' est annoncé mais n’existe pas (rien ne serait gardé)');
      const styles = [...page.matchAll(/<link\b[^>]*>/g)].map(m => m[0]).filter(l => /rel=["']?stylesheet/.test(l)).map(l => (l.match(/href=["']([^"']+)/) || [])[1]).filter(x => x && !/^[a-z]+:|^\/\//i.test(x));
      for (const f of srcs.concat(styles)) if (!liste.includes(sansV(f).replace(/^\.\//, ''))) e.push('Hors ligne : ' + f + ' n’est pas gardé');
    }
  }
  // 4. Rien de refait, pas de secret, pas d'adresse inconnue
  for (const [f, t] of textes) {
    for (const [piece, re, dit] of REFAITS) if (!exc[piece] && re.test(t)) e.push(f + ' : ' + dit);
    // Toute adresse absolue, où qu'elle soit écrite. Dans la page légale, les liens cliquables sont permis.
    if (f === fiche.sources) {
      const m = CHARGE.exec(t); if (m) e.push(f + ' : un fichier de sources ne fait que des liens à toucher (trouvé : ' + m[0] + ')');
      if (!t.includes("rel='noopener noreferrer'") || !t.includes("target='_blank'")) e.push(f + ' : les liens s’ouvrent à part, sans dire d’où on vient (target=\'_blank\', rel=\'noopener noreferrer\')');
      continue;
    }
    if (!exc.hote) for (const m of (f === 'legal.html' ? t.replace(/<a\b[^>]*>/g, '') : t).matchAll(/(?:https?|wss?):\/\/([a-z0-9.-]+)|(?:src|href)=["']\/\/([a-z0-9.-]+)|(?:@import\s*["']?|url\(\s*["']?)\/\/([a-z0-9.-]+)/gi)) {
      const h = (m[1] || m[2] || m[3]).toLowerCase(); if (!HOTES.includes(h) && h !== fiche.adresse) e.push(f + ' : adresse inconnue du socle (' + h + ')');
    }
  }
  // 5. Fiche, collecte, droits, page légale
  const col = json('kit/collecte.json'), dr = json('kit/droits.json');
  if (!col || col.app !== fiche.app || col.format !== 'xlndr-collecte/v1') e.push('kit/collecte.json manque ou n’est pas celui de ' + fiche.app);
  else for (const m of tout.matchAll(/(?:XlndrLabo\.compter|\bLB)\(\s*['"]([a-z0-9_-]+)(\.|['"])/g)) if (!col.donnees.some(d => d.niveau === 1 && d.cle === m[1])) e.push('donnée comptée mais pas déclarée : ' + m[1]);
  if (!exc.consentement && socle.pieces.consentement && !socle.pieces.consentement.posee && !sansFenetre(fiche, col) && !(avecBandeau(fiche, col) && socle.pieces.bandeau && socle.pieces.bandeau.posee)) e.push('Consentement : l’app envoie ou garde autre chose que des totaux sur l’appareil, la fenêtre est obligatoire (relancer poser.js)');
  if (!exc.consentement && socle.pieces.consentement && !socle.pieces.consentement.posee && /\bXlndrConsent\s*(\?\.|\.)/.test(tout)) e.push('Consentement : l’app appelle XlndrConsent alors que la fenêtre n’est pas posée (retirer cet appel)');
  if (!exc.droits && socle.pieces.droits.posee && (!dr || dr.app !== fiche.app)) e.push('kit/droits.json manque ou n’est pas celui de ' + fiche.app);
  if (!exc.droits && socle.pieces.droits.posee && dr) { const er = require('../modules/droits-calcul.js').controler(dr); er.forEach(x => e.push('kit/droits.json : ' + x)); }
  if (col && col.envoi_direct === true && !avecBandeau(fiche, col)) e.push('collecte.json : « envoi_direct » demande l’envoi activé, seulement du niveau 1 (et les données du compte : ' + DU_COMPTE.join(', ') + ') et pas de serveur');
  const prog = socle.pieces.progression && socle.pieces.progression.posee;
  if (prog && !(socle.pieces.compte && socle.pieces.compte.posee)) e.push('Progression : elle demande le compte (option « compte »)');
  if (!!prog !== !!(col && col.progression && col.donnees.some(d => d.niveau === 2 && d.cle === 'progression'))) e.push('Progression : l’option de la fiche et la déclaration dans collecte.json (« progression » et donnée de niveau 2) vont ensemble');
  const legal = lire('legal.html');
  if (!legal) e.push('legal.html manque');
  else {
    // La page légale dit la vérité sur l'envoi : l'activer sans refaire la page est refusé, et l'inverse aussi.
    const envoi = !!col && col.envoi_auto_n1 === true;
    if (envoi && /ne les envoie nulle part/.test(legal)) e.push('legal.html dit que rien n’est envoyé, alors que l’envoi est activé (relancer poser.js)');
    if (envoi && !!(col.envoi_direct === true) !== /les envoie quand tu quittes/.test(legal) && fiche.legal === 'modele') e.push('legal.html ne dit pas le bon moment d’envoi (relancer poser.js)');
    if (!envoi && /puis les envoie/.test(legal)) e.push('legal.html annonce un envoi, alors qu’il est coupé (relancer poser.js)');
    for (const [mot, re] of [['éditeur', /Éditeur/i], ['hébergeur', /Hébergeur/i], ['données', /Tes données|Données/i]]) if (!re.test(legal)) e.push('legal.html : partie « ' + mot + ' » absente');
    if (!exc.compte && socle.pieces.compte.posee && (socle.legal ? !legal.replace(/\r/g, '').includes(socle.legal) : !/id="compte"/.test(legal))) e.push('legal.html : le texte commun sur le compte manque ou a été modifié');
    if (socle.extra && !legal.replace(/\r/g, '').includes(socle.extra)) e.push('legal.html : les paragraphes propres à l’app (legal-extra.html du socle) manquent ou ont été modifiés (relancer poser.js)');
    for (const n of socle.autres || []) if (n !== fiche.nom && [n + ' marche', 'dans ' + n, 'de ' + n + ' '].concat(/\s/.test(n) ? [n] : []).some(x => legal.includes(x))) e.push('legal.html parle d’une autre app : ' + n);
  }
  return e;
}
if (require.main === module) {
  const web = path.resolve(process.argv[2] || path.join(__dirname, '..', '..')), e = [...new Set(controler(web))];
  const f = (() => { try { return JSON.parse(fs.readFileSync(path.join(web, 'kit/app.json'), 'utf8')); } catch (_) { return {}; } })();
  const ex = (f.exceptions || []).map(x => '  · ' + x.piece + ' : ' + x.raison);
  if (ex.length) console.log('Exceptions écrites :\n' + ex.join('\n'));
  if (e.length) { console.error('❌ Publication refusée, ' + e.length + ' point(s) :\n- ' + e.join('\n- ')); process.exit(1); }
  console.log('✅ ' + (f.nom || web) + ' hérite de tout le socle.');
}
module.exports = { controler, sansFenetre, avecBandeau };
