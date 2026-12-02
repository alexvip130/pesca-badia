// Sol y luna con SunCalc (cálculo local, funciona sin conexión una vez cargada la librería).
import { CENTRO } from './tiempo.js';

const S = () => window.SunCalc;
const FMT_DIA_MADRID = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' });

export function sol(fecha = new Date(), lat = CENTRO.lat, lon = CENTRO.lon) {
  if (!S()) return null;
  // SunCalc da los tiempos del día solar más cercano: a las 00:00 devolvía los del día anterior.
  // Con el mediodía de ese día siempre salen los del día correcto.
  // El día se toma en hora de Mallorca, sea cual sea la zona horaria del aparato (11:00 UTC cae en su mediodía).
  const [y, m, d] = FMT_DIA_MADRID.format(fecha).split('-').map(Number);
  const mediodia = new Date(Date.UTC(y, m - 1, d, 11));
  const t = S().getTimes(mediodia, lat, lon);
  return { alba: t.dawn, salida: t.sunrise, puesta: t.sunset, anochecer: t.dusk, mediodia: t.solarNoon };
}

export function esDeNoche(ms, lat = CENTRO.lat, lon = CENTRO.lon) {
  if (!S()) return false;
  const d = new Date(ms);
  const t = S().getTimes(d, lat, lon);
  return d < t.dawn || d > t.dusk;
}

export function luna(fecha = new Date(), lat = CENTRO.lat, lon = CENTRO.lon) {
  if (!S()) return null;
  const il = S().getMoonIllumination(fecha);
  const tiempos = S().getMoonTimes(fecha, lat, lon);
  return { fraccion: il.fraction, fase: il.phase, nombre: nombreFase(il.phase), salida: tiempos.rise, puesta: tiempos.set };
}

export function nombreFase(p) {
  if (p < 0.03 || p > 0.97) return 'Luna nueva';
  if (p < 0.22) return 'Creciente';
  if (p < 0.28) return 'Cuarto creciente';
  if (p < 0.47) return 'Gibosa creciente';
  if (p < 0.53) return 'Luna llena';
  if (p < 0.72) return 'Gibosa menguante';
  if (p < 0.78) return 'Cuarto menguante';
  return 'Menguante';
}

/** Dibujo de la luna con la parte iluminada según la fase. */
export function iconoLuna(fase, size = 44) {
  const r = 20;
  const c = 22;
  // k va de 1 (nueva) a -1 (llena) para el terminador.
  const k = Math.cos(fase * 2 * Math.PI);
  const crece = fase <= 0.5;
  const rx = Math.abs(k) * r;
  // Arco exterior (medio disco iluminado: derecha si crece) + elipse del terminador.
  const ladoLuz = crece ? 1 : 0;
  const barridoTerm = (k > 0) === crece ? 0 : 1;
  const d = `M${c} ${c - r} A${r} ${r} 0 0 ${ladoLuz} ${c} ${c + r} A${rx} ${r} 0 0 ${barridoTerm} ${c} ${c - r} Z`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 44 44" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${r}" fill="var(--surface-2)" stroke="var(--line)"/><path d="${d}" fill="var(--ink)" opacity=".85"/></svg>`;
}
