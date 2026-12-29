#!/usr/bin/env node
/* Fabrique kit/droits.js (lu par l'app, tout de suite et hors ligne) depuis kit/droits.json (la source, copiée sur le serveur du compte).
 * Usage : node www/kit/outils/droits.js            écrit le fichier
 *         node www/kit/outils/droits.js --verifier  sort en erreur s'il n'est pas à jour ou si le catalogue est mauvais */
const fs = require('node:fs'), path = require('node:path');
const kit = path.join(__dirname, '..'), sortie = path.join(kit, 'droits.js');
const c = JSON.parse(fs.readFileSync(path.join(kit, 'droits.json'), 'utf8'));
const erreurs = require('../modules/droits-calcul.js').controler(c);
if (erreurs.length) { console.error('kit/droits.json refusé :\n- ' + erreurs.join('\n- ')); process.exit(1); }
const texte = '/* Fabriqué par kit/outils/droits.js depuis kit/droits.json. Ne pas modifier à la main. */\nwindow.XLNDR_DROITS=' + JSON.stringify(c) + ';\n';
if (!process.argv.includes('--verifier')) { fs.writeFileSync(sortie, texte); console.log('kit/droits.js écrit.'); }
else if (!fs.existsSync(sortie) || fs.readFileSync(sortie, 'utf8') !== texte) { console.error('kit/droits.js n’est pas à jour : lancer node www/kit/outils/droits.js'); process.exit(1); }
