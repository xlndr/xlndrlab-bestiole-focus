# Retour en arrière : de la version sur le socle (0.1.12) vers l'ancienne (0.1.11)

*À utiliser seulement si la version sur le socle pose un vrai problème. Rien n'est supprimé côté serveur du compte : les bestioles, les pixous et le premium restent sur le compte.*

**Pourquoi pas un simple « revert »** : l'ancien service worker (0.1.11) cherche dans *tous* les caches. Chez ceux qui ont déjà reçu 0.1.12, il continuerait à servir la page de 0.1.12 : le retour ne se verrait pas. Il faut un numéro **plus grand** et un service worker qui efface les caches de 0.1.12. Le script le fait, et `test/migration.cjs` le vérifie à chaque PR.

1. `git checkout -b retour-0.1.13 main && git checkout v0.1.11 -- www`
2. `node scripts/preparer-retour.cjs www 0.1.13`
3. Mettre `0.1.13` dans `www/logic.js` (`VERSION`) et `package.json`.
4. PR « Retour à l'ancienne version (0.1.13) » : tests verts, relecture, accord du pilote (la fusion = mise en ligne).
5. Résultat pour les personnes : à la 1re ouverture elles voient encore 0.1.12, à la 2e l'ancienne version. Leurs données (séances, bestiole choisie, réglages, Labo, mesure) sont gardées : l'ancienne version lit tout ce que la nouvelle a écrit (testé).

Ce qui reste après un retour : les clés de consentement et d'installation (`xlndr-consent-bestiole-focus`, `xlndr-install-bestiole-focus`, `xk-…`), inoffensives et ignorées par l'ancienne version.
