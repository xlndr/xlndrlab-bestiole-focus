#!/usr/bin/env node
/* Dans quelle voie passe ce changement ? 🟢 verte, 🟠 orange, 🔴 rouge. Décidé d'après les fichiers changés, jamais d'après ce qu'on en dit.
 * Usage : node <…>/voie.js [--base origin/main] [--type app|compte|socle]     (à lancer dans le dépôt ; --json pour une machine)
 * Un seul fichier rouge rend tout rouge. Un fichier inconnu n'est jamais vert. Règles en clair : VOIES.md du dépôt du socle. */
'use strict';
const { execFileSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path');
// Le contrôle du catalogue vient du calcul des droits : dans une app (kit/modules) ou sur le serveur (pb_hooks).
const calcul = ['../modules/droits-calcul.js', '../app/pb_hooks/droits-calcul.js'].map(f => path.join(__dirname, f)).find(f => fs.existsSync(f));
const RANG = { verte: 0, orange: 1, rouge: 2 }, SIGNE = { verte: '🟢', orange: '🟠', rouge: '🔴' };
const DOC = /(^|\/)(LISEZ-?MOI(-MEP)?|README)(\.(md|txt))?$|(^|\/)(LICENSE|VERSION|\.gitignore)$|^docs\/[^.]+\.md$/;
const THEME = /(^|\/)kit\/themes\/(themes\.json|[a-z0-9-]+\/theme\.(json|css))$/;
// Premier motif trouvé = voie. L'ordre compte.
const REGLES = {
  app: [
    [/(^|\/)kit\/collecte\.json$/, 'rouge', 'données collectées'],
    [/(^|\/)(legal|confidentialite|conditions|cgu|cgv|mentions)[^/]*\.html$/i, 'rouge', 'texte légal'],
    [/(^|\/)(pb_hooks|pb_migrations|server|serveur|preprod)\/|(^|\/)(Dockerfile|compose[^/]*\.ya?ml|docker-compose[^/]*|[^/]+\.(sh|caddy|sql))$/, 'rouge', 'serveur ou déploiement'],
    [/(^|\/)\.git(attributes|modules)$/, 'rouge', 'réglage de git'],
    [/(^|\/)kit\/droits\.json$/, 'catalogue', 'catalogue des droits'],
    [/(^|\/)kit\/droits\.js$/, 'verte', 'fabriqué depuis le catalogue'],
    [THEME, 'theme', 'thème'],
    [/(^|\/)(kit\/|xlndr-compte\.js$)/, 'rouge', 'socle commun'],
    [/^\.github\//, 'rouge', 'publication et contrôles automatiques'],
    [/\.(keystore|jks|pem|key|env)$|(^|\/)\.env/, 'rouge', 'secret possible'],
    [DOC, 'verte', 'mode d’emploi'],
    [/^test\//, 'orange', 'tests'],
    [/^(www\/|index\.html$|sw\.js$|manifest\.webmanifest$|[^/]+\.(js|css|png|svg|webmanifest)$)/, 'orange', 'écran ou code de l’app'],
  ],
  compte: [
    [/^app\/pb_hooks\/catalogue\/[a-z0-9-]+\.json$/, 'catalogue', 'catalogue des droits'],
    [DOC, 'verte', 'mode d’emploi'],
    [/^test\//, 'orange', 'tests'],
    [/^app\/pb_public\/admin\//, 'orange', 'écran de l’atelier'],
    [/./, 'rouge', 'serveur du compte (connexion, base, e-mails, droits ou déploiement)'],
  ],
  socle: [
    [/^apps\/[a-z0-9-]+\/droits\.json$/, 'catalogue', 'catalogue des droits'],
    [/^apps\/[a-z0-9-]+\/app\.json$/, 'fiche', 'fiche d’app'],
    [/^apps\/[a-z0-9-]+\/collecte\.json$/, 'rouge', 'données collectées'],
    [/^commun\/kit\/themes\/[a-z0-9-]+\/theme\.(json|css)$/, 'theme', 'thème'],
    [DOC, 'verte', 'mode d’emploi'], [/^VOIES\.md$/, 'rouge', 'règles des voies'],
    [/^test\//, 'orange', 'tests'],
    [/./, 'rouge', 'socle : touche toutes les apps'],
  ],
};
// Une ligne ajoutée dans le code d'une app qui touche à un sujet sensible fait passer l'app au rouge.
const SENSIBLE = [
  [/auth-with-otp|request-otp|\/api\/collections\/|authorization/i, 'connexion'], [/\/api\/pixous|xlndr_(compte|pixous)_v1|xlndr_premium_rendu|xlndr_cadeaux_rendus/, 'droits ou compte'],
  [/stripe|revenuecat|paypal|purchases\./i, 'paiement'], [/\/api\/donnees|sendBeacon|XMLHttpRequest|WebSocket|new Image\(\)\.src|geolocation|getUserMedia|PushManager|Notification\.requestPermission/, 'envoi ou collecte de données'],
  [/BEGIN [A-Z ]*PRIVATE KEY|\bsk_live_|AGE-SECRET-KEY-|\bxkeysib-/, 'secret'],
];
const CONNUS = ['compte.xlndrlab.online', 'catalogue.xlndrlab.online', 'liens.xlndrlab.online', 'ko-fi.com', 'www.w3.org'];
function sensible(texte) {
  const s = SENSIBLE.find(x => x[0].test(texte)); if (s) return s[1];
  for (const m of texte.matchAll(/(?:https?|wss?):\/\/([a-z0-9.-]*)|["'(=]\s*\/\/([a-z0-9-]+\.[a-z0-9.-]+)/gi)) { const h = (m[1] || m[2] || '').toLowerCase(); if (!CONNUS.includes(h)) return 'adresse extérieure (' + (h || 'fabriquée') + ')'; }
  return '';
}
/** Un thème vert ne fait que donner des couleurs aux jetons --xk-*. Tout le reste (masquer « Refuser », charger une image) se regarde. */
function theme(f, avant, neuf) {
  if (neuf === null) return ['orange', 'thème retiré'];
  if (/\.css$/.test(f)) return /^\s*:root\[data-xk-theme="[a-z0-9-]+"\]\s*\{(\s*--xk-[a-z0-9-]+\s*:\s*#[0-9a-f]{3,8}\s*;)+\s*\}\s*$/i.test(neuf.replace(/\/\*[\s\S]*?\*\//g, '')) ? ['verte', 'thème'] : ['orange', 'thème qui fait plus que des couleurs'];
  let a, n; try { n = JSON.parse(neuf); a = JSON.parse(avant || 'null'); } catch (_) { return ['orange', 'thème illisible']; }
  const ventes = x => JSON.stringify((x && x.themes || [x]).filter(Boolean).map(t => [t.id, t.acces, t.prix]).sort()), garde = new Set((a && a.themes || [a]).filter(Boolean).map(t => t.id));
  if (a && ventes(a) !== ventes({ themes: (n.themes || [n]).filter(t => garde.has(t.id)) })) return ['rouge', 'prix ou accès d’un thème existant'];
  return ['verte', 'thème'];
}
const v = s => String(s).split('.').map(Number), apres = (a, b) => { const x = v(a), y = v(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
/** Un catalogue qui ajoute est vert. Retirer, fermer au premium ou repousser une date de sortie peut faire perdre un droit : rouge. */
function catalogue(avant, neuf) {
  let a, n; try { n = JSON.parse(neuf); if (!Array.isArray(n.avantages)) throw 0; } catch (_) { return ['rouge', 'catalogue supprimé ou illisible']; }
  // Mal écrit, il est ignoré en entier par les apps et le serveur : tout le premium se ferme.
  const fautes = calcul ? require(calcul).controler(n) : ['calcul des droits introuvable']; if (fautes.length) return ['rouge', 'catalogue refusé : ' + fautes[0]];
  if (avant === null) return ['orange', 'premier catalogue de cette app'];
  try { a = JSON.parse(avant); } catch (_) { return ['orange', 'l’ancien catalogue était illisible']; }
  if (a.app !== n.app) return ['rouge', 'le catalogue change d’app'];
  const m = Object.fromEntries(n.avantages.map(x => [x.objet, x]));
  for (const x of a.avantages) {
    const y = m[x.objet];
    if (!y) return ['rouge', x.objet + ' est retiré'];
    if (x.premium && !y.premium) return ['rouge', x.objet + ' sort du premium'];
    if (apres(y.depuis, x.depuis)) return ['rouge', x.objet + ' : date de sortie repoussée'];
  }
  return ['verte', 'catalogue : rien n’est retiré'];
}
function fiche(avant, neuf) {
  let a, n; try { n = JSON.parse(neuf); } catch (_) { return ['rouge', 'fiche supprimée ou illisible']; }
  if (avant === null) return (n.exceptions || []).length ? ['rouge', 'nouvelle app avec une exception au socle'] : (n.origines || []).some(o => !/^https:\/\/[a-z0-9-]+\.xlndrlab\.online$/.test(o)) ? ['rouge', 'adresse hors de xlndrlab.online'] : ['orange', 'nouvelle app qui hérite du socle (sa déclaration sur le serveur sera rouge)'];
  try { a = JSON.parse(avant); } catch (_) { return ['orange', 'l’ancienne fiche était illisible']; }
  if (JSON.stringify(a.exceptions || []) !== JSON.stringify(n.exceptions || [])) return ['rouge', 'une exception au socle change'];
  if (JSON.stringify(a.origines || []) !== JSON.stringify(n.origines || [])) return ['rouge', 'une adresse autorisée sur le serveur change'];
  if (JSON.stringify(a.passe || null) !== JSON.stringify(n.passe || null)) return ['rouge', 'le droit de recevoir une connexion change'];
  return ['orange', 'fiche d’app'];
}
/** changements : [{ fichier, avant, apres, ajouts }] ; avant ou apres = null si le fichier n'existait pas ou n'existe plus. */
function classer(type, changements) {
  const raisons = changements.map(c => {
    const r = REGLES[type].find(x => x[0].test(c.fichier)); let voie = r ? r[1] : 'orange', dit = r ? r[2] : 'fichier inconnu';
    if (voie === 'catalogue') [voie, dit] = catalogue(c.avant, c.apres); else if (voie === 'fiche') [voie, dit] = fiche(c.avant, c.apres); else if (voie === 'theme') [voie, dit] = theme(c.fichier, c.avant, c.apres);
    if (c.lien) { voie = 'rouge'; dit = 'lien symbolique ou sous-module'; }
    if (type === 'app' && voie !== 'rouge' && !/^test\//.test(c.fichier) && !DOC.test(c.fichier) && !/kit\/droits\.js(on)?$/.test(c.fichier)) { const s = sensible(c.ajouts || ''); if (s) { voie = 'rouge'; dit = 'touche à : ' + s; } }
    return { fichier: c.fichier, voie, dit };
  });
  return { voie: raisons.reduce((m, r) => RANG[r.voie] > RANG[m] ? r.voie : m, 'verte'), raisons };
}
function lireGit(base) {
  const env = { ...process.env, GIT_LITERAL_PATHSPECS: '1' }, racine = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const git = (...a) => execFileSync('git', ['-c', 'core.quotePath=false', ...a], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'], cwd: racine, env });
  const pied = git('merge-base', base, 'HEAD').trim(), voir = (r, f) => { try { return git('show', r + ':' + f); } catch (_) { return null; } };
  // --raw : « :mode mode sha sha état\0fichier\0 »
  const brut = git('diff', '--raw', '--no-renames', '-z', pied, 'HEAD').split('\0').filter(Boolean), l = [];
  for (let i = 0; i + 1 < brut.length; i += 2) l.push({ fichier: brut[i + 1], lien: /^:\d+ (120000|160000)/.test(brut[i]) });
  return l.map(c => {
    const d = git('diff', '--no-renames', '--text', '--no-ext-diff', '--no-textconv', '-U0', pied, 'HEAD', '--', c.fichier), n = d.indexOf('\n@@');
    return { ...c, avant: voir(pied, c.fichier), apres: voir('HEAD', c.fichier), ajouts: n < 0 ? '' : d.slice(n).split('\n').filter(x => x[0] === '+').map(x => x.slice(1)).join('\n') };
  });
}
/** Une app dont l'écran change sans nouvelle version : les personnes déjà venues ne recevraient pas la mise à jour. */
function versionOubliee(changements, avant, apres) {
  if (!avant || !apres || !changements.some(c => !/^(test|docs|\.github)\//.test(c.fichier) && !DOC.test(c.fichier))) return false;
  try { return JSON.parse(avant).version === JSON.parse(apres).version; } catch (_) { return false; }
}
const SUITE = {
  verte: 'Tests verts suffisent, puis le « oui » du pilote (au début : ce oui pourra être levé quand la voie aura fait ses preuves).',
  orange: 'Tests verts et revue par un autre agent. Le pilote n’est pas sollicité si l’app est déjà en ligne et que rien de sensible ne change.',
  rouge: 'Tests verts, revue par un autre agent, puis accord du pilote avec 2 ou 3 points à vérifier.',
};
if (require.main === module) {
  const opt = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
  const type = opt('--type') || (fs.existsSync('app/pb_hooks') ? 'compte' : fs.existsSync('socle.json') ? 'socle' : 'app');
  if (!REGLES[type]) { console.error('type inconnu : ' + type); process.exit(2); }
  if (execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim()) { console.error('❌ Des changements ne sont pas enregistrés dans git (commit) : la voie ne les verrait pas.'); process.exit(1); }
  const changements = lireGit(opt('--base') || 'origin/main'), r = classer(type, changements);
  if (!changements.length) { console.error('❌ Aucun changement trouvé : rien à classer.'); process.exit(1); }
  if (process.argv.includes('--json')) console.log(JSON.stringify(r));
  else {
    const utiles = r.raisons.filter(x => x.voie === r.voie), groupes = {}; utiles.forEach(x => (groupes[x.dit] = groupes[x.dit] || []).push(x.fichier));
    const texte = `${SIGNE[r.voie]} Voie ${r.voie} (${r.raisons.length} fichier(s) changé(s))\n\n` + Object.entries(groupes).map(([d, f]) => `- ${d} : ${f.slice(0, 5).join(', ')}${f.length > 5 ? ` et ${f.length - 5} autre(s)` : ''}`).join('\n') + '\n\n' + SUITE[r.voie] + '\n';
    console.log(texte); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, texte);
  }
  if (type === 'app') {
    const racine = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim(), git = (...a) => execFileSync('git', a, { encoding: 'utf8', cwd: racine, stdio: ['ignore', 'pipe', 'ignore'] });
    const f = git('ls-files').split('\n').find(x => /(^|\/)kit\/app\.json$/.test(x)), voir = x => { try { return git('show', x + ':' + f); } catch (_) { return null; } };
    if (f && versionOubliee(changements, voir(git('merge-base', opt('--base') || 'origin/main', 'HEAD').trim()), voir('HEAD'))) { console.error('❌ L’app change mais pas sa version (fiche et sw.js) : les personnes déjà venues ne verraient pas la mise à jour.'); process.exit(1); }
  }
}
module.exports = { classer, catalogue, fiche, theme, versionOubliee };
