# Bestiole focus (xlndr lab)

Lance un minuteur : ta bestiole pixel grandit si tu ne touches pas ton téléphone, elle fane sinon. PWA hors ligne, sans compte, sans serveur, sans pub.
Projet autonome n° 2 (idée I-026, tier S 31/35 de la tier list T-097). Hébergement : type A du standard DevOps (GitHub Pages), adresse publique `bestiole-focus.xlndrlab.online`.

- `www/` : l'app. `logic.js` = logique pure (testée), `app.js` = interface, `sw.js` = cache hors ligne (changer `VERSION` à chaque release).
- Stockage local `bf_v1` uniquement. Les séances sont archivées au jour près (pas d'heure) ; l'heure de début de la séance en cours reste en local et disparaît à la fin.
- Règle de jeu : sortir de l'app plus de 10 s (mode strict) ou 1 min (mode souple) fait faner la bestiole. Le navigateur ne distingue pas « écran éteint » et « autre app » : l'app garde l'écran allumé (Wake Lock) et propose un écran tamisé.
- Le Labo (note fun, Porte mystère « focus à plusieurs », clics sur l'offre) suit le format commun `xlndr-feedback/v1` et ne quitte le téléphone que par « Envoyer mes données ».
- Mode **mesure** jusqu'au SIREN : l'offre « Jardin à vie » est une fausse porte, prix tiré une fois par appareil parmi 1,99 / 2,99 / 3,99 €. Rien n'est vendu.

## Licence
Code visible mais **tous droits réservés** (voir `LICENSE`). Les polices restent sous OFL 1.1.

## Commandes
- `npm test` : tests unitaires (Node ≥ 22, aucune dépendance).
- `npx http-server www -p 8080 -s -c-1` puis `node test/smoke.cjs` : parcours navigateur complet (Playwright, horloge simulée).
- `node scripts/icons.cjs` : régénère les icônes depuis le sprite.

## Process (comme Gourde pixel)
- Une PR = une chose, CI verte, revue par un autre agent avant fusion.
- **Release / mise en prod = accord du pilote**, une par une : après son OK, l'équipe fusionne la nouvelle version (`VERSION` de `www/sw.js`) dans `main`, et le workflow publie puis crée la release et le tag `vX.Y.Z`. Plan B : publier la release depuis `releases/new?tag=vX.Y.Z&target=main`.
- Avant la 1re mise en prod : dépôt public, Pages activé (source « GitHub Actions »), DNS `bestiole-focus` CNAME → `xlndr.github.io` chez OVH, domaine perso dans Settings > Pages.

## Suite prévue
- v0.2 Android (Capacitor) : détection fiable écran éteint vs autre app, notification de fin en tâche de fond.
- Focus à plusieurs en local si la Porte mystère dit oui.
