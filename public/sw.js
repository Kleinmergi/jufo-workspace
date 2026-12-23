const CACHE = 'jufo-offline-v1'
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.add('/offline.html')).then(() => self.skipWaiting())))
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE && key.startsWith('jufo-offline-')).map(key => caches.delete(key)))).then(() => self.clients.claim())))
self.addEventListener('fetch', event => {
  const url=new URL(event.request.url)
  if(url.origin===self.location.origin && event.request.mode==='navigate' && !url.pathname.startsWith('/api/')){
    event.respondWith(fetch(event.request).catch(()=>caches.match('/offline.html')))
  }
})

self.addEventListener('push', event => {
  const payload = event.data?.json() || {}
  event.waitUntil(self.registration.showNotification('JuFo Workspace', {
    body: payload.body || 'Du hast eine neue Benachrichtigung.',
    icon: '/icon-192.png',
    data: { url: payload.url || '/' }
  }))
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin)
  if (url.origin !== self.location.origin) return
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async clients => {
    const client = clients.find(item => new URL(item.url).pathname === '/')
    if (client) {
      await client.navigate(url.href)
      return client.focus()
    }
    return self.clients.openWindow(url.href)
  }))
})
