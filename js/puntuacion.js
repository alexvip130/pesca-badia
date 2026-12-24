// Nota de 0 a 10 por hora y zona. Criterio propio de la app, transparente: no predice capturas.
// Desde el 06/12/2026 sale SOLO de olas y viento (según la técnica y hacia dónde mira la costa),
// entera y con palabra, para que se explique con los dos datos que se ven debajo.
// Luz, lluvia y temporada siguen como datos sueltos (esHoraDorada, especiesEnTemporada), fuera del número.
import { evaluar, encajaTecnica, indiceAhora, limitesOla, rumbo, TEXTO_EXPOSICION } from './tiempo.js';
import { sol } from './astro.js';
import { restriccionAhora, num, esRecomendable, tecnicaPermitida, textoTecnicaNo } from './ui.js';
import { estado, lugarActual } from './estado.js';
import { cercaDeLugar } from './lugar.js';

export const HORAS_VISIBLES = Array.from({ length: 24 }, (_, h) => h); // las 24 horas, madrugada incluida
const TORMENTA = new Set([95, 96, 99]);
const TOPE = { rojo: 2, ambar: 6, tormenta: 1 };

const FMT_HORA = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Madrid' });
const FMT_MES = new Intl.DateTimeFormat('en-GB', { month: 'numeric', timeZone: 'Europe/Madrid' });
const FMT_DIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' });
const horaDe = (ms) => Number(FMT_HORA.format(ms));
const diaDe = (ms) => FMT_DIA.format(ms);
const cacheSol = new Map();
function solDelDia(ms) {
  const clave = diaDe(ms);
  if (!cacheSol.has(clave)) cacheSol.set(clave, sol(new Date(ms)));
  return cacheSol.get(clave);
}

/** buena (7-10), regular (4-6) o mala (0-3). */
export function palabraNota(total) {
  if (total == null || !Number.isFinite(total)) return null;
  return total >= 7 ? 'buena' : total >= 4 ? 'regular' : 'mala';
}

/** Clase CSS de la nota: n-buena, n-regular, n-mala o nx (sin nota). */
export function claseNota(total, bloqueado = false) {
  const p = bloqueado ? null : palabraNota(total);
  return p ? `n-${p}` : 'nx';
}

/** A 1,5 h o menos de la salida o la puesta del sol (las horas más citadas por los pescadores). */
export function esHoraDorada(ms) {
  const s = solDelDia(ms);
  if (!s) return false;
  const h = (x) => Math.abs(ms - x.getTime()) / 3.6e6;
  return Math.min(h(s.salida), h(s.puesta)) <= 1.5;
}

/** Especies de la técnica con temporada conocida ese mes (nombres cortos, como mucho 4). */
export function especiesEnTemporada(ms, tecnica) {
  const mes = Number(FMT_MES.format(ms));
  return (estado.especies || [])
    .filter((e) => (e.tecnicas || []).includes(tecnica) && (e.meses || []).includes(mes))
    .slice(0, 4)
    .map((e) => e.nombre.split(' /')[0]);
}

/** Por qué la nota tiene tope: peligro (rojo), precaución (ámbar) o falta de datos. null si no hay nada que avisar. */
function textoAviso(zona, h, semaforo) {
  if (h.ola == null && h.viento == null) return 'Sin datos del mar: míralo antes de salir';
  if (semaforo === 'rojo' || semaforo === 'ambar') {
    const rojo = semaforo === 'rojo';
    const sufijo = rojo ? 'peligroso' : 'con precaución';
    const limRacha = rojo ? 30 : 22;
    const lim = limitesOla(zona);
    if (h.racha != null && h.racha >= limRacha) return `Rachas ${num(h.racha)} kn · ${sufijo}`;
    if (h.ola != null && h.ola >= (rojo ? lim.rojo : lim.ambar)) return `Olas ${num(h.ola, 1)} m · ${sufijo}`;
    if (h.racha == null && h.viento != null && h.viento >= limRacha) return `Viento ${num(h.viento)} kn · ${sufijo}`;
    return `Viento de cara ${num(h.viento)} kn · ${sufijo}`;
  }
  if (h.ola == null) return 'Sin dato de olas: mira el mar antes de salir';
  if (h.viento == null) return 'Sin dato de viento: mira el mar antes de salir';
  return null;
}

/** Orden de «¿Dónde pesco?»: las que no se pueden pescar al final; antes, las zonas donde encaja la técnica. */
export const compararRanking = (tecnica) => (a, b) =>
  (a.r?.nivel === 'rojo') - (b.r?.nivel === 'rojo') || encajaTecnica(b.z, tecnica) - encajaTecnica(a.z, tecnica) || b.e.puntos - a.e.puntos;

/**
 * Puntúa una zona a una hora: { total (entero 0-10), palabra, factores [olas, viento], etiquetas,
 * precaucion, bloqueo, aviso, semaforo }. `serie` es la serie horaria de la zona y `k` el índice de la hora.
 */
/**
 * `ahora` (ms): cuando la nota es la de este momento, las normas se miran con la hora real y no con la hora en punto
 * más cercana (a las 21:35 la previsión es la de las 22:00, pero en la playa aún está prohibido).
 */
export function puntuar(zona, serie, k, tecnica, ahora = null) {
  const h = serie[k];
  const r = restriccionAhora(zona, new Date(ahora ?? h.t));
  const bloqueo = r && r.nivel === 'rojo' ? r.texto : tecnicaPermitida(zona, tecnica) ? null : textoTecnicaNo(tecnica);
  const ev = evaluar(zona, h, tecnica);
  const viento = rumbo(h.dir);
  const factores = [
    { id: 'olas', nombre: 'Olas', puntos: ev.ptsOla, texto: h.ola != null ? `Olas ${num(h.ola, 1)} m` : 'Olas sin dato' },
    {
      id: 'viento',
      nombre: 'Viento',
      puntos: ev.ptsViento,
      texto:
        h.viento != null
          ? `${viento ? `${viento.nombre} ` : ''}${num(h.viento)} kn${h.racha != null ? ` (rachas ${num(h.racha)})` : ''}${ev.exp ? `, ${TEXTO_EXPOSICION[ev.exp]}` : ''}`
          : 'Viento sin dato',
    },
  ];
  const etiquetas = [];
  if (!ev.tieneTecnica) etiquetas.push('Técnica poco habitual aquí');
  else if (!zona.tecnicas?.length) etiquetas.push('Sin datos de qué técnica se usa aquí');
  if (tecnica === 'surfcasting' && zona.tipo !== 'playa') etiquetas.push('Surfcasting: aquí no hay playa');

  let total = Math.round(ev.puntos / 10);
  if (ev.semaforo === 'rojo') total = Math.min(total, TOPE.rojo);
  if (ev.semaforo === 'ambar') total = Math.min(total, TOPE.ambar);
  // Sin olas o sin viento, la nota no puede decir «buena»: falta la mitad de lo que la explica.
  if (h.ola == null || h.viento == null) total = Math.min(total, TOPE.ambar);
  let aviso = null;
  if (TORMENTA.has(h.codigo)) {
    total = Math.min(total, TOPE.tormenta);
    aviso = 'Tormenta: con una caña de carbono en la mano, mejor no salir.';
  }
  const precaucion = textoAviso(zona, h, ev.semaforo);
  return { total, palabra: palabraNota(total), factores, etiquetas, precaucion, bloqueo, aviso, semaforo: ev.semaforo, desempate: ev.puntos };
}

/** Color del marcador de una zona en el mapa: el de su nota, o 'bloqueada' si ahora no se puede pescar. */
export function estadoNotaZona(zona, serie, k, tecnica, ahora = null) {
  if (zona.aviso === 'prohibido') return 'bloqueada';
  const p = puntuar(zona, serie, k, tecnica, ahora);
  return p.bloqueo ? 'bloqueada' : p.palabra || 'bloqueada';
}

/**
 * Para cada día y hora visible, la mejor zona (o la zona elegida) y su puntuación.
 * Devuelve [{ fecha, etiqueta, celdas: [{ hora, ms, total, zona, pasada, detalle }] }].
 */
let memo = { clave: null, valor: null };
export function tablaPuntuaciones({ tecnica, zonaId = null }) {
  if (!estado.series || !estado.tiempo) return [];
  const clave = `${estado.tiempo.ts}|${tecnica}|${zonaId}|${estado.lugar}|${Math.floor(Date.now() / 3.6e6)}`;
  if (memo.clave === clave) return memo.valor;
  memo = { clave, valor: calcularTabla({ tecnica, zonaId }) };
  return memo.valor;
}

function calcularTabla({ tecnica, zonaId }) {
  const puntos = estado.tiempo.puntos;
  const lugar = lugarActual();
  const indices = estado.zonas
    // Sin zona elegida, la "mejor zona" solo sale de zonas recomendables (nunca prohibidas, sin datos,
    // sin contrastar ni junto a un puerto) donde encaja la técnica y cercanas al sitio elegido en Hoy.
    .filter((z) => z.aviso !== 'prohibido' && (zonaId ? z.id === zonaId : esRecomendable(z) && encajaTecnica(z, tecnica) && cercaDeLugar(z, lugar)))
    .map((z) => ({ z, i: puntos.findIndex((p) => p.id === z.id) }))
    .filter((x) => x.i >= 0);
  const base = estado.series[0];
  const ahora = Date.now();
  const dias = new Map();
  base.forEach((h, k) => {
    const hora = horaDe(h.t);
    if (!HORAS_VISIBLES.includes(hora)) return;
    const fecha = diaDe(h.t);
    if (h.t < ahora - 864e5) return;
    if (!dias.has(fecha)) dias.set(fecha, { fecha, ms: h.t, celdas: [] });
    const pasada = h.t < ahora - 3.6e6;
    let mejor = null;
    if (!pasada) {
      for (const { z, i } of indices) {
        const serie = estado.series[i];
        const kz = serie[k] && serie[k].t === h.t ? k : indiceAhora(serie, h.t);
        const p = puntuar(z, serie, kz, tecnica);
        if (p.bloqueo && !zonaId) continue;
        const clave = (q) => (q.bloqueo ? -1 : q.total * 1000 + (q.desempate || 0));
        if (!mejor || clave(p) > clave(mejor.p)) mejor = { z, p };
      }
    }
    dias.get(fecha).celdas.push({ hora, ms: h.t, pasada, total: mejor && !mejor.p.bloqueo ? mejor.p.total : null, zona: mejor?.z || null, detalle: mejor?.p || null });
  });
  const hoy = diaDe(Date.now());
  return [...dias.values()]
    .filter((d) => d.fecha >= hoy)
    .slice(0, 5)
    .map((d) => ({ ...d, mejor: mejorCelda(d.celdas) }));
}

/** La mejor hora de un día: la de más nota; a igual nota, el amanecer o el atardecer antes que el resto. */
export function mejorCelda(celdas) {
  const dorada = (c) => (esHoraDorada(c.ms) ? 1 : 0);
  return celdas.filter((c) => c.total != null).sort((a, b) => b.total - a.total || dorada(b) - dorada(a))[0] || null;
}

/** Zonas que pueden salir como «mejor zona» con esa técnica cerca del sitio: sin prohibidas, puertos ni sitios sin datos de pesca. */
export const zonasCandidatas = (tecnica, lugar) =>
  estado.zonas.filter((z) => esRecomendable(z) && encajaTecnica(z, tecnica) && cercaDeLugar(z, lugar));

/** Nota para ordenar: pierde 3 puntos la zona sin técnica documentada y 3 la de acceso difícil (la nota que se ve no cambia). */
export const notaOrden = (z, p) => p.total - (z.tecnicas?.length ? 0 : 3) - (z.dificultad === 'dificil' ? 3 : 0);

/** Las mejores zonas a una hora concreta (para el detalle y las recomendaciones). */
export function mejoresZonas(ms, tecnica, { limite = 4, lugar = null } = {}) {
  if (!estado.series || !estado.tiempo) return [];
  const puntos = estado.tiempo.puntos;
  return estado.zonas
    .filter((z) => esRecomendable(z) && encajaTecnica(z, tecnica) && (!lugar || cercaDeLugar(z, lugar)))
    .map((z) => {
      const i = puntos.findIndex((p) => p.id === z.id);
      if (i < 0) return null;
      const serie = estado.series[i];
      const k = indiceAhora(serie, ms);
      return { z, p: puntuar(z, serie, k, tecnica, ms) };
    })
    .filter((x) => x && !x.p.bloqueo)
    // A igual nota entera, desempata el encaje fino de olas y viento (sin cambiar la nota que se ve).
    .sort((a, b) => notaOrden(b.z, b.p) - notaOrden(a.z, a.p) || (b.p.desempate || 0) - (a.p.desempate || 0) || a.z.nombre.localeCompare(b.z.nombre, 'es'))
    .slice(0, limite);
}
