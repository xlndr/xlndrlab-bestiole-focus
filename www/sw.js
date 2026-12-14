/* Bestiole focus : cache hors ligne. Changer VERSION à chaque mise en ligne (la CI vérifie le tag). */
const VERSION='bf-0.1.0';
const FILES=['./','index.html','app.js','logic.js','legal.html','manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png','fonts/fonts.css','fonts/OFL-pixelify-sans.txt','fonts/OFL-press-start-2p.txt',
 'fonts/pixelify-sans-latin-400-normal.woff2','fonts/pixelify-sans-latin-ext-400-normal.woff2',
 'fonts/press-start-2p-latin-400-normal.woff2','fonts/press-start-2p-latin-ext-400-normal.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('bf-')&&n!==VERSION).map(n=>caches.delete(n)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
 e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window'}).then(l=>l.length?l[0].focus():self.clients.openWindow('./')))});
