// Previsión de viento y mar (Open-Meteo) y criterios de la app para ordenar zonas.
import { leer, guardar, tecnicaPermitida } from './ui.js';
import { LUGARES } from './lugar.js';

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const MARINE = 'https://marine-api.open-meteo.com/v1/marine';
/** Punto en el agua, en el centro de la bahía de Palma: referencia por defecto (sol, luna y ola de reserva). */
export const CENTRO = LUGARES[0];
const CLAVE = 'pescabadia.tiempo.v3';
const VIGENCIA_MS = 30 * 60 * 1000;

// Rosa de los vientos mallorquina (8 rumbos).
const VIENTOS = [
  ['Tramuntana', 'N', 'del norte'], ['Gregal', 'NE', 'del nordeste'], ['Llevant', 'E', 'del este'], ['Xaloc', 'SE', 'del sudeste'],
  ['Migjorn', 'S', 'del sur'], ['Llebeig', 'SO', 'del suroeste'], ['Ponent', 'O', 'del oeste'], ['Mestral', 'NO', 'del noroeste'],
];
export function rumbo(deg) {
  if (deg == null || Number.isNaN(deg)) return null;
  const i = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return { nombre: VIENTOS[i][0], abrev: VIENTOS[i][1], cardinal: VIENTOS[i][2] };
}
export function beaufort(kn) {
  if (kn == null) return null;
  const limites = [1, 4, 7, 11, 17, 22, 28, 34, 41, 48, 56, 64];
  let b = 0;
  while (b < limites.length && kn >= limites[b]) b++;
  return b;
}
export const NOMBRE_BEAUFORT = ['Calma', 'Ventolina', 'Flojito', 'Flojo', 'Bonancible', 'Fresquito', 'Fresco', 'Frescachón', 'Temporal', 'Temporal fuerte', 'Temporal duro', 'Temporal muy duro', 'Temporal huracanado'];

async function pedirJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
const comoLista = (x) => (Array.isArray(x) ? x : [x]);

/**
 * Pide la previsión para los 8 sitios de Hoy y todas las zonas en una sola llamada por API.
 * Guarda copia local para usarla sin cobertura.
 */
export async function cargarTiempo(zonas, { forzar = false } = {}) {
  const puntos = [...LUGARES, ...zonas];
  const firma = puntos.map((p) => `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`).join('|');
  const cache = leer(CLAVE, null);
  if (!forzar && cache && cache.firma === firma && Date.now() - cache.ts < VIGENCIA_MS) {
    return { ...cache, puntos, desdeCache: true };
  }
  const lats = puntos.map((p) => p.lat.toFixed(4)).join(',');
  const lons = puntos.map((p) => p.lon.toFixed(4)).join(',');
  const comun = `latitude=${lats}&longitude=${lons}&timezone=Europe%2FMadrid&past_days=1&forecast_days=5&timeformat=unixtime`;
  const uF = `${FORECAST}?${comun}&wind_speed_unit=kn&hourly=temperature_2m,precipitation_probability,precipitation,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code`;
  // cell_selection=sea: en los puntos de costa, toma la celda de mar más cercana (si no, la ola sale vacía).
  const uM = `${MARINE}?${comun}&cell_selection=sea&hourly=wave_height,wave_direction,wave_period,wind_wave_height,swell_wave_height,swell_wave_direction,swell_wave_period,sea_surface_temperature`;
  try {
    const [f, m] = await Promise.all([pedirJSON(uF), pedirJSON(uM).catch(() => null)]);
    const datos = { ts: Date.now(), firma, forecast: comoLista(f), marine: m ? comoLista(m) : null };
    guardar(CLAVE, datos);
    return { ...datos, puntos };
  } catch (e) {
    // Solo si la copia es de los mismos puntos: con otros (p. ej., tras añadir zonas) cada zona recibiría el tiempo de otra.
    if (cache && cache.firma === firma) return { ...cache, puntos, desdeCache: true, error: e.message };
    throw e;
  }
}

/** Convierte la respuesta en series horarias por punto: series[0] es la bahía de Palma (el primer sitio). */
export function construirSeries(datos) {
  const F = datos.forecast || [];
  const M = datos.marine || [];
  const marPorTiempo = M.map((m) => {
    const mapa = new Map();
    if (m && m.hourly && m.hourly.time) m.hourly.time.forEach((t, k) => mapa.set(t, k));
    return mapa;
  });
  return F.map((f, i) => {
    const H = f.hourly;
    const m = M[i];
    const mc = M[0];
    return H.time.map((t, k) => {
      const v = (arr) => (arr ? arr[k] : null);
      const km = marPorTiempo[i] ? marPorTiempo[i].get(t) : undefined;
      const kc = marPorTiempo[0] ? marPorTiempo[0].get(t) : undefined;
      const mv = (campo) => {
        const propio = m && km != null ? m.hourly[campo]?.[km] : null;
        if (propio != null) return { v: propio, aprox: false };
        const centro = mc && kc != null ? mc.hourly[campo]?.[kc] : null;
        return { v: centro ?? null, aprox: centro != null };
      };
      const ola = mv('wave_height');
      return {
        t: t * 1000,
        temp: v(H.temperature_2m),
        lluviaProb: v(H.precipitation_probability),
        lluvia: v(H.precipitation),
        nubes: v(H.cloud_cover),
        presion: v(H.pressure_msl),
        viento: v(H.wind_speed_10m),
        dir: v(H.wind_direction_10m),
        racha: v(H.wind_gusts_10m),
        codigo: v(H.weather_code),
        ola: ola.v,
        olaAprox: ola.aprox,
        olaDir: mv('wave_direction').v,
        periodo: mv('wave_period').v,
        olaViento: mv('wind_wave_height').v,
        mar: mv('swell_wave_height').v,
        marDir: mv('swell_wave_direction').v,
        marPeriodo: mv('swell_wave_period').v,
        agua: mv('sea_surface_temperature').v,
      };
    });
  });
}

export function indiceAhora(serie, ahora = Date.now()) {
  let mejor = 0;
  let dif = Infinity;
  serie.forEach((h, k) => {
    const d = Math.abs(h.t - ahora);
    if (d < dif) { dif = d; mejor = k; }
  });
  return mejor;
}

/** Tendencia de presión en 3 horas (hPa). */
export function tendenciaPresion(serie, k) {
  const ahora = serie[k]?.presion;
  const antes = serie[k - 3]?.presion;
  if (ahora == null || antes == null) return null;
  const d = ahora - antes;
  return { d, texto: d > 1 ? 'subiendo' : d < -1 ? 'bajando' : 'estable' };
}

// ---------- Criterios orientativos de la app ----------
const angDif = (a, b) => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
};
/** De dónde sopla respecto a la costa: 'mar' (de cara), 'tierra' (de espaldas) o 'lateral'. */
export function exposicion(mira, dir) {
  if (mira == null || dir == null) return null;
  const d = angDif(dir, mira);
  if (d <= 67.5) return 'mar';
  if (d >= 112.5) return 'tierra';
  return 'lateral';
}

// [mín. ideal, máx. ideal, límite malo] para ola (m) y viento (nudos).
const PREFERENCIAS = {
  spinning: { ola: [0.2, 1.0, 1.8], viento: [0, 15, 28] },
  lrf: { ola: [0, 0.4, 1.0], viento: [0, 10, 20] },
  corcho: { ola: [0, 0.6, 1.2], viento: [0, 12, 22] },
  eging: { ola: [0, 0.6, 1.2], viento: [0, 12, 22] },
  surfcasting: { ola: [0.3, 1.2, 2.0], viento: [0, 18, 30] },
  rockfishing: { ola: [0, 0.5, 1.0], viento: [0, 12, 22] },
  fondo: { ola: [0, 1.0, 1.8], viento: [0, 15, 26] },
};
function penalizacion(v, [min, max, malo]) {
  if (v == null) return 8;
  if (v >= min && v <= max) return 0;
  if (v < min) return min > 0 ? ((min - v) / min) * 18 : 0;
  return Math.min(60, ((v - max) / Math.max(0.01, malo - max)) * 60);
}

const ROCOSO = new Set(['roca', 'escollera', 'cabo']);
/**
 * Evalúa una zona para una técnica a una hora concreta.
 * Semáforo: rojo / ámbar / verde según ola, rachas y exposición. Criterio propio de la app, no oficial.
 */
// Desde el 06/12/2026 los puntos salen solo de olas y viento (con la orientación de la costa):
// la técnica poco habitual, el surfcasting fuera de playa y la noche ya no restan ni suman.
export const limitesOla = (zona) => (ROCOSO.has(zona.tipo) ? { rojo: 1.5, ambar: 0.8 } : { rojo: 2.0, ambar: 1.2 });
export function evaluar(zona, h, tecnica) {
  const exp = exposicion(zona.mira, h.dir);
  const lim = limitesOla(zona);
  const ola = h.ola;
  const racha = h.racha ?? h.viento;
  let semaforo = 'verde';
  if ((ola != null && ola >= lim.rojo) || (racha != null && racha >= 30)) semaforo = 'rojo';
  else if ((ola != null && ola >= lim.ambar) || (racha != null && racha >= 22) || (exp === 'mar' && h.viento >= 15)) semaforo = 'ambar';
  if (ola == null && h.viento == null) semaforo = 'gris';

  const pref = PREFERENCIAS[tecnica] || PREFERENCIAS.spinning;
  let ptsOla = 100 - penalizacion(ola, pref.ola);
  let ptsViento = 100 - penalizacion(h.viento, pref.viento);
  if (['lrf', 'corcho', 'eging', 'rockfishing'].includes(tecnica)) {
    if (exp === 'tierra') ptsViento += 5;
    if (exp === 'mar' && h.viento > 10) ptsViento -= 10;
  }
  if (tecnica === 'spinning' && exp === 'mar' && ola >= 0.3 && ola <= 1.0) ptsOla += 5;
  let puntos = ptsOla + ptsViento - 100;
  if (semaforo === 'rojo') puntos -= 40;
  else if (semaforo === 'ambar') puntos -= 15;
  const acotar = (v) => Math.max(0, Math.min(100, Math.round(v)));
  puntos = acotar(puntos);
  const tieneTecnica = !zona.tecnicas?.length || zona.tecnicas.includes(tecnica);
  return { semaforo, puntos, exp, tieneTecnica, ptsOla: acotar(ptsOla), ptsViento: acotar(ptsViento) };
}

/** La zona encaja con la técnica (si no, la app no la propone como «mejor zona» para esa técnica). */
export const encajaTecnica = (zona, tecnica) =>
  (!zona.tecnicas?.length || zona.tecnicas.includes(tecnica)) && !(tecnica === 'surfcasting' && zona.tipo !== 'playa') && tecnicaPermitida(zona, tecnica);

/** Calidad de un dato para la técnica: 'bien', 'regular', 'mal' o null si no hay regla. */
// `racha`: las rachas empeoran el viento como en el semáforo (22 kn ámbar, 30 kn rojo).
// `sinMinimo`: para el mar de fondo, que es solo una parte de la ola: no se le pide un mínimo.
export function calidadDato(v, tipo, tecnica, { racha = null, sinMinimo = false } = {}) {
  if (v == null) return null;
  if (tipo === 'lluvia') return v < 30 ? 'bien' : v <= 60 ? 'regular' : 'mal';
  const rango = (PREFERENCIAS[tecnica] || PREFERENCIAS.spinning)[tipo];
  if (!rango) return null;
  const [min, max, malo] = rango;
  let c = v >= malo ? 'mal' : v > max || (!sinMinimo && v < min) ? 'regular' : 'bien';
  if (tipo === 'viento' && racha != null) {
    if (racha >= 30) c = 'mal';
    else if (racha >= 22 && c === 'bien') c = 'regular';
  }
  return c;
}

export const TEXTO_SEMAFORO = { verde: 'Buenas condiciones', ambar: 'Con precaución', rojo: 'Peligroso', gris: 'Sin datos' };
export const TEXTO_EXPOSICION = { mar: 'de cara (entra del mar)', tierra: 'de espaldas (sopla de tierra)', lateral: 'lateral' };
