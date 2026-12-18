const CACHE = 'jufo-offline-v1'
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.add('/offline.html')).then(() => self.skipWaiting())))
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE && key.startsWith('jufo-offline-')).map(key => caches.delete(key)))).then(() => self.clients.claim())))
self.addEventListener('fetch', event => {
  const url=new URL(event.request.url)
  if(url.origin===self.location.origin && event.request.mode==='navigate' && !url.pathname.startsWith('/api/')){
    event.respondWith(fetch(event.request).catch(()=>caches.match('/offline.html')))
  }
})
