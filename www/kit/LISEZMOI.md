# Kit commun xlndr lab (v0.2.0)

Un seul dossier `kit/`, identique dans chaque app. Il porte la direction artistique (DA), les thèmes, la saison et le son. Une consigne transverse se fait ici une fois, puis se copie dans chaque app.

```
kit/
  xlndr-kit.js          cœur : choix du thème, saison, sélecteur « Thèmes », achat (mode mesure)
  modules/xlndr-son.js  musique douce + bouton couper le son
  modules/saison.js     décor de saison (guirlande, neige pixel, bonnet)
  modules/xlndr-droits.js  jetons (code XlndrPixous) : solde, objets débloqués, fenêtre « Débloquer » (compte xlndr lab requis)
  themes/<id>/          une DA = un dossier : theme.json + theme.css (+ images si besoin)
  themes/themes.json    index des thèmes, regénéré par l'outil ci-dessous
  outils/index-themes.js
```

## Changer la DA de toute l'app
Dans `index.html`, changer `data-theme` :
```html
<script src="kit/xlndr-kit.js" data-app="party-quest" data-theme="party-quest"></script>
```

## Ajouter une DA (nouveau thème)
1. Copier un dossier de `kit/themes/` (ex. `pastel/`) sous un nouveau nom en minuscules (ex. `neon/`).
2. `theme.json` : `id` (= nom du dossier), `nom`, `acces` (`base` = identité de l'app, `offert`, `payant` avec `prix`), `apercu` (4 couleurs), option `saison` (`{"du":[12,1],"au":[12,26]}`), `decor` (`noel`), `accessoire` (`bonnet`, posé sur les mascottes), `barre` (couleur de la barre système).
3. `theme.css` : les 12 jetons `--xk-*` sous `:root[data-xk-theme="<id>"]`.
4. `npm run themes` (regénère l'index et vérifie le thème), puis monter `VERSION` dans `sw.js`.
5. `npm test`. Le thème apparaît dans le bouton 🎨 de l'app.

## Les 12 jetons
`--xk-fond`, `--xk-fond-2` (dégradé), `--xk-encre` (traits, texte sur papier), `--xk-texte` (texte sur fond), `--xk-papier` (cartes, fenêtres), `--xk-accent` à `--xk-accent-4`, `--xk-succes`, `--xk-alerte`. Une app ne lit que ces jetons, avec ses propres couleurs en secours :
```css
:root{--bg:var(--xk-fond,#1b1036);--ink:var(--xk-encre,#2b1b4a)}
```

## Comment le thème est choisi
- Le choix de la personne est gardé sur le téléphone (rien n'est envoyé).
- Mode auto (par défaut) : un thème de saison offert s'allume seul pendant sa saison (Noël du 1er au 26/12), puis retour au thème de l'app.
- Revenir au thème de l'app pendant une saison ne vaut que pour cette saison-là : Noël revient l'année suivante.
- Un thème peut poser un accessoire sur les mascottes (`accessoire: "bonnet"` pour Noël) : l'app appelle `XK.dessinerAccessoire(ctx, x, y, contour)` dans son dessin de sprite.
- Un thème payant non possédé n'est pas appliqué : le kit envoie l'évènement `xk-achat` et l'app ouvre sa fenêtre d'achat. En mode mesure (avant le SIREN), l'achat est factice et `XK.essayer(id)` montre le thème pour la session seulement.
- Après un vrai achat (RevenueCat ou Stripe, à la bascule) : `XK.debloquer(id)`.

## Monétisation
Thème à 0,99 €, pack de saison à 1,99 € (grille du socle design § 4). Achat direct, prix affiché, jamais de tirage au sort. Les clics sur un thème verrouillé sont comptés sur l'appareil (`xk-clics-<app>`).

## Brancher une autre app
0. Le plus simple : le mode d’emploi du dépôt `xlndrlab-socle` (fiche + `poser.js`). Les étapes suivantes disent ce que l’outil fait.
1. Copier `kit/` dans le dossier web de l’app.
2. Ajouter un dossier `kit/themes/<app>/` avec l'identité de l'app (`acces: "base"`).
3. Charger `kit/modules/saison.js` puis `kit/xlndr-kit.js` dans le `<head>`, avant les styles.
4. Remplacer les couleurs de l'app par les jetons `--xk-*` (avec secours), ajouter un bouton 🎨 qui appelle `XK.ouvrirSelecteur()`, écouter `xk-achat`.
5. Ajouter `kit/` au cache du service worker (`kit/themes/themes.json` liste les CSS à mettre en cache).

## Limites de la v0.2.0
- Les dessins en canvas (mascottes, salle) gardent leurs couleurs : un thème change l'interface et peut ajouter un accessoire, pas encore recolorer les sprites.
- Le kit vit dans le dépôt `xlndrlab-socle` et se pose avec `outils/poser.js`. Ne pas modifier la copie dans une app.

## Droits (`droits.json`)
Le catalogue de l'app : une ligne par avantage, avec sa version de sortie (`depuis`) et s'il est compris dans le premium. Un seul calcul, `modules/droits-calcul.js`, identique ici et sur le serveur du compte.
- Ajouter un avantage : une ligne dans `kit/droits.json`, puis `node www/kit/outils/droits.js`, puis la même copie dans `pb_hooks/catalogue/<app>.json` du dépôt `xlndrlab-compte`.
- Dans l'app, une seule question : `XlndrPixous.possede('pack:x')`. Ne jamais tester le premium à la main.

## Jetons (module `modules/xlndr-droits.js`, v0.4.0 ; le code garde le nom « Pixous »)
Les jetons sont la monnaie commune des apps. Le pilote les donne depuis l'admin du compte ; ils ne s'achètent pas : « Acheter des jetons · bientôt » est inerte (mode mesure jusqu'au SIREN). Le registre vit sur le serveur du compte : l'app ne fait que demander.
```html
<script src="xlndr-compte.js" defer></script>            <!-- v0.2.0 ou plus (appelAuth) -->
<script src="kit/modules/xlndr-droits.js" defer></script>
```
```js
XlndrPixous.badge(document.querySelector('#bPixous'));   // bouton caché tant qu'il n'y a rien à montrer
XlndrPixous.init({ app: 'party-quest', nom: 'Party Quest' });
// Rendre un objet payant : le pilote crée et ouvre l'offre (app, objet, prix) dans l'admin. Dans l'app :
if (XlndrPixous.offre('pack:soiree') && !XlndrPixous.possede('pack:soiree')) {
  XlndrPixous.debloquer('pack:soiree').then(ok => { if (ok) ouvrirLePack(); });
} else ouvrirLePack();   // pas d'offre ouverte = pas payant
```
- Hors ligne : ce qui est débloqué reste ouvert (copie sur le téléphone, liée au compte, effacée à la déconnexion). Débloquer demande le réseau.
- Safari iPhone peut effacer le stockage : tout revient à la reconnexion, le serveur fait foi.
- Chaque offre ouverte dans une app = décision de monétisation, donc accord du pilote, app par app.
- Brancher une app : copier le module, ajouter le bouton, le mettre dans le cache du service worker, ajouter le paragraphe « Jetons » à la politique de confidentialité.
- Party Quest (15/12/2026, choix du pilote) : objets `pack:<jeu>-<pack>` (ex. `pack:qui-trash`) et `theme:<id>` (ex. `theme:pastel`). Avec une offre ouverte, le verrou devient un vrai déblocage en pixous ; sans offre, la fenêtre de mesure d'avant reste. Le premium ouvre ce que `droits.json` marque `premium`.
- Droits à la carte (22/12/2026, T-235) : l'admin offre un avantage ou un niveau par personne et par app (atelier-c7 › « Avantages »). `possede(objet)` devient vrai ; `cadeaux()` donne la liste. Un avantage offert se retire : l'app demande `possede()` au moment d'ouvrir un verrou et ne recopie jamais la réponse. Thèmes offerts : `XK.preter(ids)`, pas `XK.debloquer`. Avantage sans offre en pixous (ex. `limite:cartes`) : le déclarer dans `droits-apps.js` du serveur du compte.
