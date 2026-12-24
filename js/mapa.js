// Mapa con Leaflet: fondos, reservas marinas, zonas de pesca y comprobación por GPS.
import { esc } from './ui.js';
import { esFavorito } from './favoritos.js';

const L = () => window.L;
let mapa = null;
let fondos = {};
let capaReservas = null;
let capaExclusion = null;
let capaZonas = null;
let capaBati = null;
let capaPuertos = null;
let capaPosidonia = null;
let marcadorYo = null;
const marcadores = new Map();
let activo = null;
let ultimasZonas = null; // para repintar al cambiar el zoom (agrupación)


const ICONOS = {
  escollera: '<svg viewBox="0 0 16 16"><path d="M1 12l3-4 3 2 3-5 5 7z" fill="currentColor"/></svg>',
  roca: '<svg viewBox="0 0 16 16"><path d="M1 13l4-7 3 3 2-4 5 8z" fill="currentColor"/></svg>',
  cabo: '<svg viewBox="0 0 16 16"><path d="M2 14V7l6-5 6 5v7z" fill="currentColor"/></svg>',
  playa: '<svg viewBox="0 0 16 16"><path d="M1 11c2-2 4-2 7 0s5 2 7 0v4H1z" fill="currentColor"/></svg>',
  paseo: '<svg viewBox="0 0 16 16"><path d="M1 9h14v2H1zM3 11h2v4H3zM11 11h2v4h-2z" fill="currentColor"/></svg>',
  cala: '<svg viewBox="0 0 16 16"><path d="M1 3c3 0 3 9 7 9s4-9 7-9v12H1z" fill="currentColor"/></svg>',
};

export function iniciarMapa(el, { reservas, exclusion, puertos = [], alElegirZona, centro = [39.535, 2.63] }) {
  if (!L()) {
    el.innerHTML = '<div class="vacio" style="margin:16px">No se pudo cargar el mapa. Hace falta conexión la primera vez que abres la app.</div>';
    return null;
  }
  mapa = L().map(el, { zoomControl: false, attributionControl: true, tap: true }).setView(centro, 11);
  L().control.zoom({ position: 'bottomright' }).addTo(mapa);
  L().control.scale({ imperial: false, position: 'bottomright' }).addTo(mapa);

  fondos.mapa = L().tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    className: 'fondo-mapa', // el tema oscuro oscurece solo esta capa (no el satélite ni la posidonia)
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  });
  fondos.satelite = L().tileLayer(
    'https://www.ign.es/wmts/pnoa-ma?request=GetTile&service=WMTS&VERSION=1.0.0&Layer=OI.OrthoimageCoverage&Style=default&Format=image/jpeg&TileMatrixSet=GoogleMapsCompatible&TileMatrix={z}&TileRow={y}&TileCol={x}',
    { maxZoom: 20, maxNativeZoom: 19, attribution: 'Ortofoto PNOA &copy; <a href="https://www.ign.es" target="_blank" rel="noopener">IGN</a>' }
  );
  fondos.mapa.addTo(mapa);

  // Profundidad: imagen fija generada a partir de la rejilla EMODnet (~115 m), en franjas.
  // Va dentro de la app: no parpadea al hacer zoom y funciona sin cobertura.
  capaBati = L().imageOverlay('img/profundidad.png', [[39.36, 2.36], [39.62, 2.86]], {
    opacity: 0.85,
    interactive: false,
    attribution: 'Profundidad &copy; <a href="https://emodnet.ec.europa.eu/en/bathymetry" target="_blank" rel="noopener">EMODnet</a>',
  });

  capaPosidonia = L().tileLayer.wms('https://ideib.caib.es/geoserveis/services/public/GOIB_Posidonia_IB/MapServer/WMSServer', {
    layers: '2',
    format: 'image/png',
    transparent: true,
    opacity: 0.55,
    attribution: 'Posidonia &copy; <a href="https://ideib.caib.es" target="_blank" rel="noopener">Govern de les Illes Balears (IDEIB)</a>',
  });

  if (reservas && reservas.features && reservas.features.length) {
    capaReservas = L().geoJSON(reservas, {
      style: (f) => estiloReserva(f.properties || {}),
      onEachFeature: (f, capa) => capa.bindPopup(popupReserva(f.properties || {}), { maxWidth: 300 }),
    }).addTo(mapa);
  }
  if (exclusion?.features?.length) {
    capaExclusion = L().geoJSON(exclusion, {
      style: { color: '#c0392b', weight: 1.5, fillColor: '#c0392b', fillOpacity: 0.28 },
      onEachFeature: (f, capa) => capa.bindPopup(popupReserva(f.properties || {}), { maxWidth: 300 }),
    }).addTo(mapa);
  }
  if (puertos.length) {
    capaPuertos = L().layerGroup(
      puertos.map((p) =>
        L().circle([p.lat, p.lon], { radius: p.radio_m || 300, color: '#5d6d7e', weight: 1.5, dashArray: '3 4', fillColor: '#5d6d7e', fillOpacity: 0.12 })
          .bindPopup(`<div class="stack"><strong>${esc(p.nombre)}</strong><span class="small">${esc(p.regla || '')}</span><span class="small muted">Círculo aproximado: el límite real lo marca el puerto.</span></div>`, { maxWidth: 280 })
      )
    ).addTo(mapa);
  }
  capaZonas = L().layerGroup().addTo(mapa);
  mapa.on('click', () => alElegirZona && alElegirZona(null));
  mapa.on('zoomend', () => { if (ultimasZonas) pintarZonas(ultimasZonas.zonas, ultimasZonas.estado, ultimasZonas.alElegir); });
  return mapa;
}

export function cambiarFondo(nombre) {
  if (!mapa || !fondos[nombre]) return;
  Object.values(fondos).forEach((f) => mapa.removeLayer(f));
  fondos[nombre].addTo(mapa);
  fondos[nombre].bringToBack();
}

export function verCapa(nombre, visible) {
  if (!mapa) return;
  const capa = { reservas: capaReservas, exclusion: capaExclusion, zonas: capaZonas, bati: capaBati, puertos: capaPuertos, posidonia: capaPosidonia }[nombre];
  if (!capa) return;
  if (visible) capa.addTo(mapa);
  else mapa.removeLayer(capa);
}

function estiloReserva(p) {
  const t = String(p.tipo_zona || '').toLowerCase();
  const integral = t.includes('integral');
  return {
    color: integral ? '#c0392b' : '#d35400',
    weight: 2,
    dashArray: integral ? null : '6 5',
    fillColor: integral ? '#c0392b' : '#e67e22',
    fillOpacity: integral ? 0.22 : 0.12,
  };
}

function popupReserva(p) {
  const url = typeof p.fuente_url === 'string' && /^https:\/\//.test(p.fuente_url) ? p.fuente_url : null;
  return `<div class="stack">
    <strong>${esc(p.nombre || p.reserva || 'Reserva marina')}</strong>
    ${p.tipo_zona ? `<span class="muted small">${esc(p.tipo_zona)}</span>` : ''}
    ${p.reglas_costa ? `<span class="small">${esc(p.reglas_costa)}</span>` : ''}
    ${p.norma ? `<span class="muted small">${esc(p.norma)}</span>` : ''}
    ${url ? `<a class="small" href="${esc(url)}" target="_blank" rel="noopener">Ver norma oficial</a>` : ''}
    ${p.metodo_coordenadas === 'aproximado' ? '<span class="small" style="color:var(--warn-txt)">Límite aproximado</span>' : ''}
  </div>`;
}

/** Pinta los marcadores de las zonas; `estado` da por id el color de la nota (buena, regular, mala o bloqueada). */
export function pintarZonas(zonas, estado = {}, alElegir) {
  if (!mapa || !capaZonas) return;
  ultimasZonas = { zonas, estado, alElegir };
  capaZonas.clearLayers();
  marcadores.clear();
  // Con Mallorca entera a la vista, los marcadores cercanos se agrupan en un contador;
  // al acercar (zoom 11+) cada zona vuelve a tener su marcador. La activa nunca se agrupa.
  let visibles = zonas;
  if (mapa.getZoom() <= 10 && zonas.length > 1) {
    const celdas = new Map();
    for (const z of zonas) {
      if (z.id === activo) continue;
      const pt = mapa.latLngToContainerPoint([z.lat, z.lon]);
      const clave = `${Math.floor(pt.x / 72)}:${Math.floor(pt.y / 72)}`;
      if (!celdas.has(clave)) celdas.set(clave, []);
      celdas.get(clave).push(z);
    }
    visibles = zonas.filter((z) => z.id === activo);
    for (const grupo of celdas.values()) {
      if (grupo.length === 1) { visibles.push(grupo[0]); continue; }
      const lat = grupo.reduce((a, z) => a + z.lat, 0) / grupo.length;
      const lon = grupo.reduce((a, z) => a + z.lon, 0) / grupo.length;
      const icono = L().divIcon({
        className: '',
        html: `<div class="mk grupo" title="${grupo.length} zonas: toca para acercar">${grupo.length}</div>`,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      });
      const m = L().marker([lat, lon], { icon: icono, keyboard: true, title: `${grupo.length} zonas`, riseOnHover: true });
      m.on('click', (ev) => {
        L().DomEvent.stopPropagation(ev);
        mapa.flyTo([lat, lon], Math.min(mapa.getZoom() + 2, 14), { duration: 0.6 });
      });
      m.addTo(capaZonas);
    }
  }
  for (const z of visibles) {
    const s = estado[z.id] || '';
    const icono = L().divIcon({
      className: '',
      html: `<div class="mk ${s ? 's-' + s : ''} ${z.aviso === 'prohibido' ? 'prohibido' : ''} ${z.sin_datos_pesca ? 'sin-datos' : ''} ${activo === z.id ? 'activo' : ''}" title="${esc(z.nombre)}${z.aviso === 'prohibido' ? ' (prohibido pescar)' : z.sin_datos_pesca ? ' (sin datos de pesca)' : ''}">${z.aviso === 'prohibido' ? '<svg viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>' : ICONOS[z.tipo] || ICONOS.roca}${esFavorito(z.id) ? '<span class="mk-fav" aria-label="En Mis sitios">★</span>' : ''}</div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });
    const m = L().marker([z.lat, z.lon], { icon: icono, keyboard: true, title: z.nombre, riseOnHover: true });
    m.on('click', (ev) => {
      L().DomEvent.stopPropagation(ev);
      alElegir && alElegir(z.id);
    });
    m.addTo(capaZonas);
    marcadores.set(z.id, m);
  }
}

export function marcarActivo(id, zonas, estado, alElegir) {
  activo = id;
  pintarZonas(zonas, estado, alElegir);
}

/** Encuadra el mapa en un conjunto de zonas (los resultados de los filtros). */
export function encuadrar(zonas) {
  if (!mapa || !zonas.length) return;
  if (zonas.length === 1) return centrarEn(zonas[0].lat, zonas[0].lon, 14);
  mapa.flyToBounds(L().latLngBounds(zonas.map((z) => [z.lat, z.lon])), { padding: [40, 40], maxZoom: 14, duration: 0.6 });
}

export function centrarEn(lat, lon, zoom = 15, { conFicha = false } = {}) {
  if (!mapa) return;
  const z = Math.max(mapa.getZoom(), zoom);
  // En el móvil la ficha tapa la mitad de abajo: el punto se deja en la franja de arriba, a la vista.
  const baja = conFicha && window.innerWidth < 900 ? mapa.getSize().y * 0.29 : 0;
  mapa.flyTo(mapa.unproject(mapa.project([lat, lon], z).add([0, baja]), z), z, { duration: 0.6 });
}

export function refrescarTamano() {
  if (mapa) setTimeout(() => mapa.invalidateSize(), 50);
}

export function ponerYo(lat, lon, precision) {
  if (!mapa) return;
  if (marcadorYo) mapa.removeLayer(marcadorYo);
  marcadorYo = L().layerGroup([
    L().circle([lat, lon], { radius: Math.min(precision || 30, 500), color: '#1e88e5', weight: 1, fillOpacity: 0.12 }),
    L().marker([lat, lon], { icon: L().divIcon({ className: '', html: '<div class="yo-dot"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }), interactive: false }),
  ]).addTo(mapa);
}

// ---------- Geometría para "¿Puedo pescar aquí?" ----------
function dentroAnillo([x, y], anillo) {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i];
    const [xj, yj] = anillo[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}
function lineas(geom) {
  if (!geom) return [];
  if (geom.type === 'LineString') return [geom.coordinates];
  if (geom.type === 'MultiLineString') return geom.coordinates;
  return [];
}
function poligonos(geom) {
  if (!geom) return [];
  if (geom.type === 'Polygon') return [geom.coordinates];
  if (geom.type === 'MultiPolygon') return geom.coordinates;
  return [];
}
function dentroGeom(pt, geom) {
  return poligonos(geom).some((p) => dentroAnillo(pt, p[0]) && !p.slice(1).some((h) => dentroAnillo(pt, h)));
}
/** Distancia aproximada en metros de un punto al borde de un polígono (proyección local). */
function distanciaBorde([lon, lat], geom) {
  const kx = 111320 * Math.cos((lat * Math.PI) / 180);
  const ky = 110540;
  let min = Infinity;
  const trazos = [...poligonos(geom).flat(), ...lineas(geom)];
  {
    for (const anillo of trazos) {
      for (let i = 0; i < anillo.length - 1; i++) {
        const ax = (anillo[i][0] - lon) * kx, ay = (anillo[i][1] - lat) * ky;
        const bx = (anillo[i + 1][0] - lon) * kx, by = (anillo[i + 1][1] - lat) * ky;
        const dx = bx - ax, dy = by - ay;
        const l2 = dx * dx + dy * dy;
        let t = l2 ? -(ax * dx + ay * dy) / l2 : 0;
        t = Math.max(0, Math.min(1, t));
        const px = ax + t * dx, py = ay + t * dy;
        min = Math.min(min, Math.hypot(px, py));
      }
    }
  }
  return min;
}
export function distanciaM(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/**
 * Comprueba un punto contra las reservas cargadas y los puertos de la lista.
 * Devuelve hechos, no permisos: la app nunca afirma "puedes pescar".
 */
export function comprobarPunto(lat, lon, { reservas, exclusion, puertos = [], zonas = [] }) {
  const pt = [lon, lat];
  const dentro = [];
  const cerca = [];
  for (const f of reservas?.features || []) {
    const esLinea = /LineString/.test(f.geometry?.type || '');
    if (!esLinea && dentroGeom(pt, f.geometry)) {
      dentro.push(f.properties || {});
      continue;
    }
    const d = distanciaBorde(pt, f.geometry);
    // Un tramo de costa prohibido es una línea: si estás a menos de 60 m, estás en él.
    if (esLinea && d <= 60) dentro.push(f.properties || {});
    else if (d <= 300) cerca.push({ ...(f.properties || {}), distancia: d });
  }
  // Zonas de exclusión en tierra: solo la más cercana (hay cientos). A 30 m o menos, el GPS no distingue si estás dentro.
  let exc = null;
  for (const f of exclusion?.features || []) {
    const d = dentroGeom(pt, f.geometry) ? 0 : distanciaBorde(pt, f.geometry);
    if (d <= 300 && (!exc || d < exc.distancia)) exc = { ...(f.properties || {}), distancia: d };
  }
  if (exc) (exc.distancia <= 30 ? dentro : cerca).push({ ...exc, terrestre: true });
  const puertosCerca = puertos
    .map((p) => ({ ...p, distancia: distanciaM(lat, lon, p.lat, p.lon) }))
    .filter((p) => p.distancia <= (p.radio_m || 400) + 150)
    .sort((a, b) => a.distancia - b.distancia);
  const zonaCercana = zonas
    .map((z) => ({ z, d: distanciaM(lat, lon, z.lat, z.lon) }))
    .sort((a, b) => a.d - b.d)[0];
  return { dentro, cerca, puertosCerca, zonaCercana: zonaCercana && zonaCercana.d < 1500 ? zonaCercana : null };
}
