/* Ayudante de la bitácora instalada. Siempre intenta traer lo nuevo de internet;
   solo sin señal usa lo guardado. Solo toca cachés que empiezan con su PREFIJO
   (Cache Storage es de todo el dominio y lo comparten las apps de EFA). */
var PREFIJO = 'bitacora-';
var CAJA = PREFIJO + 'v1';
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.map(function(k){ return (k.indexOf(PREFIJO) === 0 && k !== CAJA) ? caches.delete(k) : null; }));
  }).then(function(){ return self.clients.claim(); }).catch(function(){}));
});
self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET') return;
  var u = new URL(req.url);
  if (u.origin !== location.origin || u.pathname.indexOf('/bitacora/') === -1) return;
  e.respondWith(fetch(req).then(function(resp){
    if (resp && resp.status === 200 && resp.type === 'basic') {
      var copia = resp.clone();
      caches.open(CAJA).then(function(c){ return c.put(req, copia); }).catch(function(){});
    }
    return resp;
  }).catch(function(){ return caches.match(req).then(function(r){ return r || caches.match('./'); }); }));
});
