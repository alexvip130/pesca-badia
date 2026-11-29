// Resumen de una zona para la técnica elegida: nota, una frase y los motivos a favor y en contra.
// Todo sale de la puntuación que ya calcula la app (puntuacion.js), así que no añade criterios nuevos.
import { estado } from './estado.js';
import { esc, num, hora, horaCorta, TECNICAS, restriccionAhora } from './ui.js';
import { evaluar, indiceAhora } from './tiempo.js';
import { puntuar } from './puntuacion.js';
import { avisosParaZona } from './avisos.js';
import { esDeNoche } from './astro.js';
import { olaEnPuesto } from './estimaciones.js';

const TORMENTA = new Set([95, 96, 99]);
export const nivel = (t) => (t == null ? 'x' : t >= 8.5 ? 5 : t >= 7 ? 4 : t >= 5.5 ? 3 : t >= 4 ? 2 : t >= 2 ? 1 : 0);

/** Lista del desglose de una nota (la misma que en "¿Cuándo voy?"). */
export function listaFactores(p) {
  return `<ul class="list">${p.factores
    .map((f) => `<li class="factor"><div class="entry small"><strong>${esc(f.nombre)} <span class="muted">${f.tipo === 'base' ? '(base)' : '(multiplica)'}</span></strong><span class="tabular">${f.tipo === 'base' ? num(f.puntos / 10, 1) : '× ' + num(f.mult, 2)}</span></div>
      <span class="fitbar"><span style="width:${Math.max(2, f.puntos)}%"></span></span><span class="small muted">${esc(f.texto)}</span></li>`)
    .join('')}</ul>`;
}

/** Cálculo del resumen (sin HTML), para poder probarlo. */
export function resumenZona(z, serie, k = indiceAhora(serie), tecnica = estado.tecnica, ahora = Date.now()) {
  const h = serie[k];
  const p = puntuar(z, serie, k, tecnica, { creencias: estado.creencias });
  const ev = evaluar(z, h, tecnica, { esNoche: esDeNoche(ahora, z.lat, z.lon) });
  const f = Object.fromEntries(p.factores.map((x) => [x.id, x]));
  const favor = [];
  const contra = [];

  // Las prohibiciones por horario se miran con la hora real, no con la hora en punto de la previsión.
  const prohibido = z.aviso === 'prohibido';
  const r = restriccionAhora(z, new Date(ahora));
  const bloqueado = prohibido || (r && r.nivel === 'rojo');
  if (prohibido) contra.push('Prohibido pescar en este sitio');
  else if (r) contra.push(r.texto);
  // Avisos de AEMET: los que ya están en vigor cuentan como "ahora"; los que empiezan en 12 h, se anuncian.
  const avisos = avisosParaZona(z);
  const activos = avisos.filter((a) => !a.inicio || Date.parse(a.inicio) <= ahora);
  const proximos = avisos.filter((a) => a.inicio && Date.parse(a.inicio) > ahora && Date.parse(a.inicio) - ahora <= 12 * 3.6e6);
  const peor = (l) => (l.some((a) => a.nivel === 'rojo') ? 'rojo' : l.some((a) => a.nivel === 'naranja') ? 'naranja' : 'amarillo');
  if (activos.length) contra.push(`Aviso ${peor(activos)} de AEMET`);
  else if (proximos.length) contra.push(`Aviso ${peor(proximos)} de AEMET desde las ${hora(new Date(Math.min(...proximos.map((a) => Date.parse(a.inicio)))))}`);
  const tormenta = TORMENTA.has(h.codigo);
  if (tormenta) contra.push('Tormenta prevista');
  if (p.semaforo === 'rojo') contra.push('Mar o viento peligrosos');
  const sinOla = h.ola == null;
  if (sinOla) contra.push('Sin dato de ola: mira el mar antes');
  const peligro = tormenta || p.semaforo === 'rojo' || activos.some((a) => a.nivel !== 'amarillo');

  if (f.mar && !sinOla) {
    if (f.mar.puntos >= 75) favor.push('Mar y viento a favor de la técnica');
    else if (f.mar.puntos <= 45 && p.semaforo !== 'rojo') contra.push('Mar o viento poco adecuados para la técnica');
  }
  const op = olaEnPuesto(z, h);
  if (op && h.ola >= 0.6 && op.factor <= 0.45) favor.push('La ola llega por detrás: costa protegida (estimación)');
  else if (op && h.ola >= 1 && op.factor >= 0.9) contra.push('La ola entra de frente');
  if (ev.exp === 'tierra') favor.push('Viento de tierra: costa abrigada');
  else if (ev.exp === 'mar' && h.viento >= 10) contra.push('El viento entra de cara');
  if (f.luz) {
    if (f.luz.mult >= 0.92) favor.push(f.luz.puntos === 100 ? 'Amanecer o atardecer' : f.luz.texto);
    else if (f.luz.mult <= 0.6) contra.push(f.luz.texto);
  }
  if (f.lluvia && !TORMENTA.has(h.codigo) && (h.lluviaProb ?? 0) >= 50) contra.push(`Lluvia probable (${num(h.lluviaProb)} %)`);
  if (f.temporada && f.temporada.puntos === 100) favor.push(f.temporada.texto);
  if (f.creencias) {
    if (f.creencias.mult >= 0.97) favor.push('Luna y presión a favor (creencia popular)');
    else if (f.creencias.mult <= 0.93) contra.push('Luna y presión en contra (creencia popular)');
  }
  if (!ev.tieneTecnica) contra.push('Técnica poco habitual en este sitio');
  if (z.sin_datos_pesca) contra.push('Sin datos de pesca del sitio');

  let frase;
  if (bloqueado) frase = 'Ahora no se puede pescar aquí';
  else if (tormenta) frase = 'Peligroso: tormenta prevista';
  else if (p.semaforo === 'rojo') frase = 'Peligroso: mejor no ir';
  else if (sinOla && h.viento == null) frase = 'Sin datos del mar';
  else if (p.total >= 7.5 && !sinOla) frase = 'Buen momento';
  else if (p.total >= 5.5) frase = 'Aceptable';
  else if (p.total >= 3.5) frase = 'Flojo';
  else frase = 'Mal momento';
  if (z.sin_datos_pesca && !bloqueado && !peligro) frase = `${frase} para el mar, sin datos de pesca`;

  let mejor = null;
  for (let kk = k + 1; kk <= Math.min(serie.length - 1, k + 12); kk++) {
    const q = puntuar(z, serie, kk, tecnica, { creencias: estado.creencias });
    if (!q.bloqueo && !q.aviso && q.semaforo !== 'rojo' && (!mejor || q.total > mejor.total)) mejor = { total: q.total, t: serie[kk].t };
  }
  // Si ahora no se puede pescar o hay peligro, no se enseñan motivos a favor: solo los que están en contra.
  return { p, frase, favor: bloqueado || peligro ? [] : favor.slice(0, 3), contra: contra.slice(0, 3), mejor: prohibido ? null : mejor, sinPesca: bloqueado };
}

/** Tarjeta del resumen para la ficha de zona. */
export function htmlResumen(z, serie) {
  if (!serie) return '';
  const r = resumenZona(z, serie);
  const nota = r.sinPesca ? '<span class="nota nx">–</span>' : `<span class="nota n${nivel(r.p.total)}">${num(r.p.total, 1)}</span>`;
  const chips = [
    ...r.favor.map((t) => `<span class="motivo a-favor">+ ${esc(t)}</span>`),
    ...r.contra.map((t) => `<span class="motivo en-contra">− ${esc(t)}</span>`),
  ].join('');
  return `<section class="card resumen" id="resumen-zona">
    <div class="entry"><div class="stack" style="gap:2px"><span class="eyebrow">Ahora, con ${esc(TECNICAS[estado.tecnica] || estado.tecnica)}</span><h3>${esc(r.frase)}</h3></div>${nota}</div>
    ${chips ? `<div class="row motivos">${chips}</div>` : ''}
    ${r.mejor ? `<span class="small muted">Mejor hora en las próximas 12 h: ${esc(horaCorta(new Date(r.mejor.t)))}:00 (${num(r.mejor.total, 1)})</span>` : ''}
    <details><summary class="small">¿Por qué?</summary>${listaFactores(r.p)}<p class="small muted">Nota de 0 a 10: mar y viento según la técnica, multiplicados por la luz, la lluvia y la temporada. Criterio de la app; no predice capturas.</p></details>
  </section>`;
}
