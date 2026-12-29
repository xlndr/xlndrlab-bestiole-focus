/* xlndr lab · socle · hors ligne v1.3.0 (identique dans chaque app). sw.js de l'app tient en deux lignes :
 *   self.XS_APP = { nom: 'feuille-de-score', version: '0.2.0', fichiers: ['icon-192.png'] };   // même version que la fiche ; anciens: ['pq-'] = débuts des vieux noms de cache à effacer ; reseau: ['/api/'] = chemins jamais mis en cache (app avec serveur)
 *   importScripts('kit/sw-fichiers.js', 'kit/sw-socle.js');
 * Pages : réseau d'abord, copie si hors ligne. Le reste : copie d'abord. Les modules du socle portent ?v=<empreinte> : une page neuve ne tourne jamais
 * avec un ancien module. Chaque app n'efface que ses propres copies (plusieurs apps peuvent partager une adresse). Seulement les fichiers de l'app, jamais le compte. */
(function () {
  'use strict';
  var A = self.XS_APP, S = self.XS_SOCLE, MOI = 'xs:' + A.nom + ':', NOM = MOI + A.version + '-s' + S.version;
  var FICHIERS = ['./', 'index.html', 'legal.html', 'manifest.webmanifest'].concat(A.fichiers || [], S.fichiers).filter(function (f, i, l) { return l.indexOf(f) === i; });
  // Un thème manquant ou un index illisible ne doit jamais faire échouer l'installation.
  var themes = function () { return fetch('kit/themes/themes.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : { themes: [] }; })
    .then(function (j) { return (j.themes || []).map(function (t) { return 'kit/themes/' + t.id + '/theme.css'; }); }).catch(function () { return []; }); };
  self.addEventListener('install', function (e) { e.waitUntil(caches.open(NOM).then(function (c) {
    return c.addAll(FICHIERS.map(function (f) { return new Request(f, { cache: 'reload' }); })).then(themes).then(function (l) { return Promise.all(l.map(function (u) { return c.add(u).catch(function () {}); })); });
  }).then(function () { return self.skipWaiting(); })); });
  self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (k) {
    return Promise.all(k.filter(function (n) { return n !== NOM && [MOI].concat(A.anciens || []).some(function (d) { return n.indexOf(d) === 0; }); }).map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); })); });
  // Un appui sur une notification locale (rappel d'une app) ramène vers l'app déjà ouverte, sinon l'ouvre. Rien n'est envoyé : la notification vient de l'app elle-même.
  self.addEventListener('notificationclick', function (e) { e.notification.close();
    e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) { return l.length && l[0].focus ? l[0].focus() : self.clients.openWindow('./'); })); });
  self.addEventListener('fetch', function (e) {
    var q = e.request, chemin = new URL(q.url).pathname; if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return;
    if ((A.reseau || []).some(function (d) { return chemin.indexOf(d) === 0; })) return;   // app avec serveur : ces chemins (ex. /api/) ne passent jamais par le cache
    var garde = function (quoi, o) { return caches.open(NOM).then(function (c) { return c.match(quoi, o); }); }, large = function () { return garde(q, { ignoreSearch: true }); };
    if (q.mode === 'navigate' || q.destination === 'document') {
      e.respondWith(fetch(q).then(function (r) { if (r.ok && r.type === 'basic') { var c = r.clone(); e.waitUntil(caches.open(NOM).then(function (k) { return k.put(q, c); })); } return r; })
        .catch(function () { return large().then(function (r) { return r || garde('index.html'); }); }));
      return;
    }
    var empreinte = /[?&]v=/.test(q.url);
    e.respondWith(garde(q, { ignoreSearch: !empreinte }).then(function (r) { return r || fetch(q).catch(function (x) { return large().then(function (l) { if (l) return l; throw x; }); }); }));
  });
})();
