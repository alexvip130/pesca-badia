// Puntuación de 0 a 10 por hora y zona. Criterio propio de la app, transparente: no predice capturas,
// resume si las condiciones medibles acompañan. Cada factor se muestra con su peso y su motivo.
import { evaluar, indiceAhora, tendenciaPresion, rumbo, TEXTO_SEMAFORO } from './tiempo.js';
import { sol, luna } from './astro.js';
import { restriccionAhora, num } from './ui.js';
import { estado } from './estado.js';

export const HORAS_VISIBLES = Array.from({ length: 24 }, (_, h) => h); // las 24 horas, madrugada incluida
const TORMENTA = new Set([95, 96, 99]);
// Valor de la noche por técnica (según pescadores): el calamar entra de noche; el spinning rinde poco.
const NOCHE = { eging: 90, fondo: 60, lrf: 55, surfcasting: 55, corcho: 45, rockfishing: 35, spinning: 10 };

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

function factorLuz(ms, tecnica) {
  const s = solDelDia(ms);
  if (!s) return { puntos: 60, texto: 'Sin datos de sol' };
  const h = (x) => Math.abs(ms - x.getTime()) / 3.6e6;
  const cerca = Math.min(h(s.salida), h(s.puesta));
  if (cerca <= 1.5) return { puntos: 100, texto: 'Amanecer o atardecer: las horas más citadas por los pescadores' };
  const deDia = ms > s.salida.getTime() && ms < s.puesta.getTime();
  if (deDia) {
    const hora = horaDe(ms);
    return hora >= 12 && hora <= 16 ? { puntos: 15, texto: 'Pleno día, con el sol alto' } : { puntos: 30, texto: 'De día' };
  }
  const p = NOCHE[tecnica] ?? 50;
  return { puntos: p, texto: tecnica === 'eging' ? 'De noche: buena hora para el calamar' : 'De noche' };
}

function factorTemporada(ms, tecnica) {
  const mes = Number(FMT_MES.format(ms));
  const enTemporada = estado.especies.filter((e) => (e.tecnicas || []).includes(tecnica) && (e.meses || []).includes(mes));
  if (enTemporada.length) return { puntos: 100, texto: `En temporada: ${enTemporada.slice(0, 4).map((e) => e.nombre.split(' /')[0]).join(', ')}` };
  return { puntos: 0, texto: 'Sin especies de esta técnica con temporada conocida este mes (dato incompleto)' };
}

function factorCreencias(serie, k, ms) {
  const lu = luna(new Date(ms));
  let pl = 50;
  if (lu) {
    const d = Math.min(lu.fase, Math.abs(lu.fase - 0.5), 1 - lu.fase);
    if (d < 0.1) pl = 100;
  }
  const tp = tendenciaPresion(serie, k);
  let pp = 60;
  if (tp) pp = tp.d < -3 ? 30 : tp.d < -1 ? 100 : tp.d > 1 ? 50 : 60;
  return {
    puntos: Math.round((pl + pp) / 2),
    texto: `${lu ? lu.nombre : 'Luna'}; presión ${tp ? tp.texto : 'sin dato'}. Creencia popular: los estudios no la respaldan`,
  };
}

/**
 * Puntúa una zona a una hora. Devuelve { total (0-10), factores, bloqueo }.
 * `serie` es la serie horaria de la zona y `k` el índice de la hora.
 */
export function puntuar(zona, serie, k, tecnica, { creencias = false } = {}) {
  const h = serie[k];
  const ms = h.t;
  const r = restriccionAhora(zona, new Date(ms));
  const bloqueo = r && r.nivel === 'rojo' ? r.texto : null;
  const ev = evaluar(zona, h, tecnica);
  const viento = rumbo(h.dir);
  const factores = [
    {
      id: 'mar',
      nombre: 'Mar y viento',
      tipo: 'base',
      puntos: ev.puntos,
      texto: `${TEXTO_SEMAFORO[ev.semaforo]}: ${viento ? `${viento.nombre} ${num(h.viento)} kn` : 'viento sin dato'}${h.ola != null ? `, ola ${num(h.ola, 1)} m` : ''}${ev.tieneTecnica ? '' : ' · técnica poco habitual aquí'}`,
    },
    { id: 'luz', nombre: 'Luz', tipo: 'mult', min: 0.45, ...factorLuz(ms, tecnica) },
    {
      id: 'lluvia',
      nombre: 'Lluvia',
      tipo: 'mult',
      min: 0.6,
      puntos: Math.max(0, 100 - (h.lluviaProb ?? 0)),
      texto: TORMENTA.has(h.codigo) ? 'Tormenta prevista' : `Probabilidad de lluvia ${num(h.lluviaProb ?? 0)} %`,
    },
    { id: 'temporada', nombre: 'Temporada', tipo: 'mult', min: 0.9, ...factorTemporada(ms, tecnica) },
  ];
  if (creencias) factores.push({ id: 'creencias', nombre: 'Luna y presión', tipo: 'mult', min: 0.9, ...factorCreencias(serie, k, ms) });
  // Nota = mar y viento (base, 0-10) × cada multiplicador (de su mínimo a 1).
  for (const f of factores) if (f.tipo === 'mult') f.mult = f.min + (1 - f.min) * (f.puntos / 100);
  let total = (ev.puntos / 10) * factores.filter((f) => f.tipo === 'mult').reduce((a, f) => a * f.mult, 1);
  let aviso = null;
  if (TORMENTA.has(h.codigo)) {
    total = Math.min(total, 1);
    aviso = 'Tormenta: con una caña de carbono en la mano, mejor no salir.';
  }
  if (ev.semaforo === 'rojo') total = Math.min(total, 2);
  return { total: Math.round(total * 10) / 10, factores, bloqueo, aviso, semaforo: ev.semaforo };
}

/**
 * Para cada día y hora visible, la mejor zona (o la zona elegida) y su puntuación.
 * Devuelve [{ fecha, etiqueta, celdas: [{ hora, ms, total, zona, pasada, detalle }] }].
 */
let memo = { clave: null, valor: null };
export function tablaPuntuaciones({ tecnica, zonaId = null, creencias = false }) {
  if (!estado.series || !estado.tiempo) return [];
  const clave = `${estado.tiempo.ts}|${tecnica}|${zonaId}|${creencias}|${Math.floor(Date.now() / 3.6e6)}`;
  if (memo.clave === clave) return memo.valor;
  memo = { clave, valor: calcularTabla({ tecnica, zonaId, creencias }) };
  return memo.valor;
}

function calcularTabla({ tecnica, zonaId, creencias }) {
  const puntos = estado.tiempo.puntos;
  const indices = estado.zonas
    // Sin zona elegida, la "mejor zona" nunca es un punto junto a un puerto (dentro se prohíbe pescar).
    .filter((z) => z.aviso !== 'prohibido' && (zonaId ? z.id === zonaId : z.aviso !== 'puerto' && !z.sin_datos_pesca))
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
        const p = puntuar(z, serie, kz, tecnica, { creencias });
        if (p.bloqueo && !zonaId) continue;
        if (!mejor || (p.bloqueo ? -1 : p.total) > (mejor.p.bloqueo ? -1 : mejor.p.total)) mejor = { z, p };
      }
    }
    dias.get(fecha).celdas.push({ hora, ms: h.t, pasada, total: mejor && !mejor.p.bloqueo ? mejor.p.total : null, zona: mejor?.z || null, detalle: mejor?.p || null });
  });
  const hoy = diaDe(Date.now());
  return [...dias.values()]
    .filter((d) => d.fecha >= hoy)
    .slice(0, 5)
    .map((d) => ({
      ...d,
      mejor: d.celdas.filter((c) => c.total != null).sort((a, b) => b.total - a.total)[0] || null,
    }));
}

/** Las mejores zonas a una hora concreta (para el detalle). */
export function mejoresZonas(ms, tecnica, { creencias = false, limite = 4 } = {}) {
  if (!estado.series || !estado.tiempo) return [];
  const puntos = estado.tiempo.puntos;
  return estado.zonas
    .filter((z) => z.aviso !== 'prohibido' && z.aviso !== 'puerto' && !z.sin_datos_pesca)
    .map((z) => {
      const i = puntos.findIndex((p) => p.id === z.id);
      if (i < 0) return null;
      const serie = estado.series[i];
      const k = indiceAhora(serie, ms);
      return { z, p: puntuar(z, serie, k, tecnica, { creencias }) };
    })
    .filter((x) => x && !x.p.bloqueo)
    .sort((a, b) => b.p.total - a.p.total)
    .slice(0, limite);
}
