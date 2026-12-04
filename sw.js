// Service worker minimal : rend l'application installable, sans mise en cache
// (les données viennent toujours du serveur pour éviter d'afficher une ancienne version).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
