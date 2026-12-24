// Estado compartido de la app y carga de datos.
import { plano, enTemporada } from './ui.js';
import { LUGAR_DEFECTO, lugarPorId } from './lugar.js';

export const estado = {
  zonas: [],
  especies: [],
  modalidades: [],
  experiencias: [],
  normativa: null,
  reservas: null,
  exclusion: null,
  meta: {},
  tiempo: null,
  series: null,
  cargandoTiempo: false,
  errorTiempo: null,
  tecnica: 'spinning',
  momento: 'ahora',
  zonaActiva: null,
  guiaTab: 'especies',
  zonaPuntos: '',
  celdaSel: null,
  masDetalle: false,
  horaSel: null,
  lugar: LUGAR_DEFECTO,
};

/** Sitio elegido en Hoy (objeto con id, nombre, lat y lon). */
export const lugarActual = () => lugarPorId(estado.lugar);

/** Serie horaria del sitio elegido, o null (nunca la de otro punto: mejor sin datos que datos de otro sitio). */
export function serieLugar() {
  if (!estado.series || !estado.tiempo) return null;
  const i = estado.tiempo.puntos.findIndex((p) => p.id === estado.lugar);
  return i >= 0 ? estado.series[i] || null : null;
}

async function cargarJSON(ruta, porDefecto) {
  try {
    const r = await fetch(ruta, { cache: 'no-cache' });
    if (!r.ok) return porDefecto;
    return await r.json();
  } catch {
    return porDefecto;
  }
}

/** Pone en cada polígono de exclusión el nombre y la regla de su espacio (en el archivo van una sola vez). */
export function conReglas(geo) {
  if (!geo?.features?.length) return null;
  return { ...geo, features: geo.features.map((f) => ({ ...f, properties: { ...f.properties, ...(geo.espacios?.[f.properties?.espacio] || {}) } })) };
}

export async function cargarDatos() {
  const [zonas, especies, normativa, reservas, modalidades, experiencias, exclusion] = await Promise.all([
    cargarJSON('data/zonas.json', { zonas: [] }),
    cargarJSON('data/especies.json', { especies: [] }),
    cargarJSON('data/normativa.json', null),
    cargarJSON('data/reservas.geojson', null),
    cargarJSON('data/modalidades.json', { modalidades: [] }),
    cargarJSON('data/experiencias.json', { experiencias: [] }),
    cargarJSON('data/exclusion.geojson', null),
  ]);
  estado.zonas = (zonas.zonas || []).filter((z) => Number.isFinite(z.lat) && Number.isFinite(z.lon));
  estado.especies = especies.especies || [];
  estado.normativa = normativa;
  estado.reservas = reservas;
  estado.exclusion = conReglas(exclusion);
  estado.modalidades = modalidades.modalidades || [];
  estado.experiencias = experiencias.experiencias || [];
  estado.meta = { zonas: zonas.actualizado, especies: especies.actualizado, modalidades: modalidades.actualizado };
}

/** Busca la talla mínima legal de una especie por nombre científico o común. */
export function tallaDe(especie) {
  const tallas = estado.normativa?.tallas || [];
  if (!especie) return null;
  if (especie.talla_legal) return especie.talla_legal;
  const sci = plano(especie.cientifico || '');
  const nom = plano(especie.nombre || especie);
  return (
    tallas.find((t) => sci && plano(t.cientifico) === sci) ||
    tallas.find((t) => plano(t.especie) === nom) ||
    null
  );
}

/** Vedas de normativa.json activas en una fecha (por defecto, hoy en Mallorca). */
export function vedasActivas(d = new Date()) {
  return (estado.normativa?.vedas || []).filter((v) => enTemporada(v.desde, v.hasta, d));
}

/** Veda activa de una especie de la guía, si la hay. */
export function vedaActivaDe(e, d = new Date()) {
  return vedasActivas(d).find((v) => especiePorNombre(v.especie)?.id === e.id || plano(v.especie) === plano(e.nombre)) || null;
}

export function especiePorNombre(nombre) {
  const n = plano(nombre);
  if (!n) return null;
  // Primera palabra del nombre escrito ("lubina (escasa)" -> "lubina"), comparada con la primera
  // palabra de cada nombre de la especie. Así "espeton (aguja)" no acaba en la ficha de la aguja.
  const primera = (s) => plano(s).split(/[\s(/,]+/).filter(Boolean)[0] || '';
  const p = primera(n);
  const genericas = new Set(['pez', 'peix', 'pescado']);
  const sinParentesis = n.replace(/\(.*?\)/g, '').trim();
  return (
    estado.especies.find((e) => [e.nombre, e.nombre_ca, e.cientifico, e.id, ...(e.alias || [])].some((x) => x && (plano(x) === n || plano(x) === sinParentesis))) ||
    (genericas.has(p) ? null : estado.especies.find((e) => [e.id, e.nombre_ca, ...(e.alias || [])].some((x) => x && primera(x) === p))) ||
    null
  );
}

/** Talla de la tabla de normas cuando la especie no tiene ficha (serviola, pulpo, cabracho…). */
export function tallaPorNombre(nombre) {
  const n = plano(nombre).replace(/\(.*?\)/g, '').trim();
  if (!n) return null;
  const tallas = estado.normativa?.tallas || [];
  const p = n.split(/[\s/,]+/)[0];
  if (!p || p === 'pez') return null;
  const nombres = (t) => [t.especie, ...String(t.nombre_ca || '').split(/,| i | y /)].map((x) => plano(x).trim()).filter(Boolean);
  return (
    tallas.find((t) => nombres(t).includes(n)) ||
    tallas.find((t) => nombres(t).some((x) => x.split(/[\s/,]+/)[0] === p)) ||
    null
  );
}

/** Talla aplicable: dentro de una reserva, la de reserva si es mayor. */
export function tallaAplicable(t, enReserva) {
  if (!t) return null;
  if (enReserva && t.reserva_cm && (!t.talla_cm || t.reserva_cm > t.talla_cm)) return { cm: t.reserva_cm, reserva: true };
  if (t.talla_cm) return { cm: t.talla_cm, reserva: false };
  return null;
}

export const zonaPorId = (id) => estado.zonas.find((z) => z.id === id) || null;
