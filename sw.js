// Service worker: la app funciona sin cobertura con lo último que se haya visto.
const VERSION = 'pescabadia-v45';
const NUCLEO = [
  './',
  './index.html',
  './css/app.css',
  './js/app.js',
  './js/ui.js',
  './js/estado.js',
  './js/tiempo.js',
  './js/astro.js',
  './js/mapa.js',
  './js/buscador.js',
  './js/asistente.js',
  './js/vistas.js',
  './js/guia.js',
  './js/diario.js',
  './js/captura.js',
  './js/puntuacion.js',
  './js/config.js',
  './js/experiencias.js',
  './js/avisos.js',
  './js/compartir.js',
  './js/favoritos.js',
  './js/resumen.js',
  './js/estimaciones.js',
  './js/jornada.js',
  './js/sitios.js',
  './js/portada.js',
  './js/horas.js',
  './js/lugar.js',
  './js/tema.js',
  './data/zonas.json',
  './data/especies.json',
  './data/normativa.json',
  './data/reservas.geojson',
  './data/exclusion.geojson',
  './data/modalidades.json',
  './data/experiencias.json',
  './manifest.webmanifest',
  './icons/icon.svg',
  './img/profundidad.png',
];
// Mapa y sol: hacen falta desde la primera vez que se abre sin cobertura (mismas direcciones que en index.html).
const EXTERNAS = [
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdn.jsdelivr.net/npm/suncalc@1.9.0/suncalc.js',
];
const LIBRERIAS = /^https:\/\/(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;
const TESELAS = /^https:\/\/(tile\.openstreetmap\.org|www\.ign\.es|ows\.emodnet-bathymetry\.eu|ideib\.caib\.es|upload\.wikimedia\.org|thumb\.wikimedia\.org)\//;
const PREVISION = /^https:\/\/(api|marine-api)\.open-meteo\.com\//;
const MAX_TESELAS = 600;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(VERSION)
      .then(async (c) => {
        // cache: 'reload' evita guardar copias viejas que el navegador tenga en su caché HTTP.
        await Promise.allSettled([...NUCLEO.map((u) => c.add(new Request(u, { cache: 'reload' }))), ...EXTERNAS.map((u) => c.add(u))]);
        // Fotos de especies copiadas en la app: se guardan todas para usar la guía sin cobertura.
        try {
          const r = await fetch('./data/especies.json', { cache: 'no-cache' });
          const datos = await r.json();
          const fotos = (datos.especies || []).map((e) => e.imagen && e.imagen.local).filter(Boolean);
          await Promise.allSettled(fotos.map((u) => c.add('./' + u)));
        } catch (err) {
          // Sin conexión al instalar: las fotos se guardarán a medida que se vean.
        }
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((k) => k.startsWith('pescabadia-') && k !== VERSION && k !== 'pescabadia-teselas').map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function recortar(cache, max) {
  const claves = await cache.keys();
  for (let i = 0; i < claves.length - max; i++) await cache.delete(claves[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = req.url;

  // Previsión: siempre de la red; la app guarda su propia copia.
  if (PREVISION.test(url)) return;

  // Teselas del mapa: de la caché si ya se vieron (no se descargan zonas enteras por adelantado).
  if (TESELAS.test(url)) {
    e.respondWith(
      caches.open('pescabadia-teselas').then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        try {
          const r = await fetch(req);
          if (r.ok || r.type === 'opaque') {
            c.put(req, r.clone());
            recortar(c, MAX_TESELAS);
          }
          return r;
        } catch {
          return hit || Response.error();
        }
      })
    );
    return;
  }

  // Librerías y fuentes: caché primero.
  if (LIBRERIAS.test(url)) {
    e.respondWith(
      caches.open(VERSION).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const r = await fetch(req);
        if (r.ok || r.type === 'opaque') c.put(req, r.clone());
        return r;
      })
    );
    return;
  }

  // Archivos propios: red primero (para recibir datos nuevos) y caché si no hay conexión.
  // Con 'no-cache' se pregunta siempre al servidor: GitHub Pages deja 10 minutos de caché y, recién publicada
  // una versión, el navegador podía mezclar archivos viejos y nuevos y dejar la app en blanco.
  if (new URL(url).origin === self.location.origin) {
    e.respondWith(
      fetch(req, req.mode === 'navigate' ? undefined : { cache: 'no-cache' })
        .then((r) => {
          if (r.ok) {
            const copia = r.clone(); // antes de devolverla: después ya está leída y no se puede copiar
            e.waitUntil(caches.open(VERSION).then((c) => c.put(req, copia)));
          }
          return r;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html')))
    );
  }
});
