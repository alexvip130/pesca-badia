// Resumen de una zona para la técnica elegida: nota, una frase y los motivos a favor y en contra.
// Todo sale de la puntuación que ya calcula la app (puntuacion.js), así que no añade criterios nuevos.
import { estado, especiePorNombre } from './estado.js';
import { esc, num, hora, horaCorta, TECNICAS, restriccionAhora, mesActual } from './ui.js';
import { evaluar, indiceAhora } from './tiempo.js';
import { puntuar, claseNota, esHoraDorada, especiesEnTemporada } from './puntuacion.js';
import { avisosParaZona } from './avisos.js';
import { olaEnPuesto } from './estimaciones.js';

const TORMENTA = new Set([95, 96, 99]);
/** Texto de ayuda de la nota (el mismo en toda la app). */
export const AYUDA_NOTA = 'Nota de 0 a 10: olas y viento según la técnica y hacia dónde mira la costa. Con precaución no pasa de 6; con peligro, de 2. Criterio de la app; no predice capturas.';

/** La nota tal como se pinta en toda la app: número entero y palabra, o «–» si no se puede pescar. */
export function notaHtml(p, bloqueado = false) {
  if (bloqueado || !p || p.total == null || p.bloqueo) return '<span class="nota nx">–</span>';
  return `<span class="nota ${claseNota(p.total)}"><b>${p.total}</b><i>${esc(p.palabra || '')}</i></span>`;
}

/** Nota corta para textos y chips: «7, buena». */
export const notaTexto = (p) => (p && p.total != null ? `${p.total}, ${p.palabra}` : '–');

/** Lista del desglose de una nota (la misma que en "¿Cuándo voy?"): olas y viento. */
export function listaFactores(p) {
  return `<ul class="list">${p.factores
    .map((f) => `<li class="factor"><div class="entry small"><strong>${esc(f.nombre)}</strong><span class="tabular">${num(f.puntos / 10)}</span></div>
      <span class="fitbar"><span style="width:${Math.max(2, f.puntos)}%"></span></span><span class="small muted">${esc(f.texto)}</span></li>`)
    .join('')}</ul>
    ${p.precaucion ? `<p class="small" style="color:var(--warn-txt);font-weight:700">${esc(p.precaucion)}</p>` : ''}`;
}

/** ¿Es `q` mejor rato que `mejor`? A igual nota, gana el amanecer o el atardecer (sin mover la nota). */
export const mejorRato = (q, t, mejor) => !mejor || q.total > mejor.total || (q.total === mejor.total && esHoraDorada(t) && !esHoraDorada(mejor.t));

/** Cálculo del resumen (sin HTML), para poder probarlo. */
export function resumenZona(z, serie, k = indiceAhora(serie), tecnica = estado.tecnica, ahora = Date.now()) {
  const h = serie[k];
  const p = puntuar(z, serie, k, tecnica, k === indiceAhora(serie, ahora) ? ahora : null);
  const ev = evaluar(z, h, tecnica);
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

  if (!sinOla) {
    if (ev.puntos >= 75) favor.push('Olas y viento a favor de la técnica');
    else if (ev.puntos <= 45 && p.semaforo !== 'rojo') contra.push('Olas o viento poco adecuados para la técnica');
  }
  if (p.precaucion) contra.push(p.precaucion);
  const op = olaEnPuesto(z, h);
  if (op && h.ola >= 0.6 && op.factor <= 0.45) favor.push('La ola llega por detrás: costa protegida (estimación)');
  else if (op && h.ola >= 1 && op.factor >= 0.9) contra.push('La ola entra de frente');
  if (ev.exp === 'tierra') favor.push('Viento de tierra: costa abrigada');
  else if (ev.exp === 'mar' && h.viento >= 10) contra.push('El viento entra de cara');
  if (esHoraDorada(h.t)) favor.push('Amanecer o atardecer');
  if (!TORMENTA.has(h.codigo) && (h.lluviaProb ?? 0) >= 50) contra.push(`Lluvia probable (${num(h.lluviaProb)} %)`);
  const temporada = especiesEnTemporada(h.t, tecnica);
  if (temporada.length) favor.push(`En temporada: ${temporada.join(', ')}`);
  contra.push(...p.etiquetas);
  if (z.sin_datos_pesca) contra.push('Sin datos de pesca del sitio');

  let frase;
  if (bloqueado) frase = 'Ahora no se puede pescar aquí';
  else if (tormenta) frase = 'Peligroso: tormenta prevista';
  else if (p.semaforo === 'rojo') frase = 'Peligroso: mejor no ir';
  else if (sinOla && h.viento == null) frase = 'Sin datos del mar';
  else if (p.palabra === 'buena' && !sinOla) frase = 'Buen momento';
  else if (p.palabra === 'buena' || p.palabra === 'regular') frase = 'Regular';
  else frase = 'Mal momento';
  if (z.sin_datos_pesca && !bloqueado && !peligro) frase = `${frase} para el mar, sin datos de pesca`;

  let mejor = null;
  for (let kk = k + 1; kk <= Math.min(serie.length - 1, k + 12); kk++) {
    const q = puntuar(z, serie, kk, tecnica);
    if (!q.bloqueo && !q.aviso && q.semaforo !== 'rojo' && mejorRato(q, serie[kk].t, mejor)) mejor = { total: q.total, palabra: q.palabra, t: serie[kk].t };
  }
  // Si ahora no se puede pescar o hay peligro, no se enseñan motivos a favor: solo los que están en contra.
  return { p, frase, favor: bloqueado || peligro ? [] : favor.slice(0, 3), contra: contra.slice(0, 3), mejor: prohibido ? null : mejor, sinPesca: bloqueado };
}

/** Tarjeta del resumen para la ficha de zona. */
export function htmlResumen(z, serie) {
  if (!serie) return '';
  const r = resumenZona(z, serie);
  const nota = notaHtml(r.p, r.sinPesca);
  const chips = [
    ...r.favor.map((t) => `<span class="motivo a-favor">+ ${esc(t)}</span>`),
    ...r.contra.map((t) => `<span class="motivo en-contra">− ${esc(t)}</span>`),
  ].join('');
  return `<section class="card resumen" id="resumen-zona">
    <div class="entry"><div class="stack" style="gap:2px"><span class="eyebrow">Ahora, con ${esc(TECNICAS[estado.tecnica] || estado.tecnica)}</span><h3>${esc(r.frase)}</h3></div>${nota}</div>
    ${chips ? `<div class="row motivos">${chips}</div>` : ''}
    ${r.mejor && (r.sinPesca || r.mejor.total > r.p.total)
      ? `<span class="small muted">Mejor hora en las próximas 12 h: ${esc(horaCorta(new Date(r.mejor.t)))}:00 (${esc(notaTexto(r.mejor))})</span>`
      : r.mejor && !r.sinPesca ? '<span class="small muted">Ahora es el mejor rato de las próximas 12 horas.</span>' : ''}
    <details><summary class="small">¿Por qué?</summary>${listaFactores(r.p)}<p class="small muted">${AYUDA_NOTA}</p></details>
  </section>`;
}

// ---------- Plan para hoy ----------
const TECNICAS_PLAN = ['spinning', 'lrf', 'corcho', 'eging', 'surfcasting', 'fondo', 'rockfishing'];
// Montaje de la guía (Montajes y nudos) que mejor encaja con cada técnica.
const MONTAJE = {
  lrf: 'Cabeza plomada y vinilo',
  spinning: 'Cabeza plomada y vinilo (o un señuelo de superficie o un minnow)',
  corcho: 'Corcho deslizante',
  eging: 'Eging (calamar)',
  surfcasting: 'Bajo de surfcasting (dos anzuelos)',
  fondo: 'Carolina ligera',
  rockfishing: 'Drop shot',
};

/** Mejor técnica y hora en las próximas 12 h, con las especies de temporada del sitio. */
export function planZona(z, serie, k = null, ahora = Date.now()) {
  if (!serie || !serie.length || z.aviso === 'prohibido') return null;
  if (k == null) k = indiceAhora(serie);
  // Avisos de AEMET en vigor a una hora: los naranjas y rojos descartan esa hora; los amarillos se avisan.
  const avisosEn = (t) => avisosParaZona(z).filter((a) => (!a.inicio || Date.parse(a.inicio) <= t) && (!a.fin || Date.parse(a.fin) > t));
  const tecnicas = TECNICAS_PLAN.filter((t) => !z.tecnicas?.length || z.tecnicas.includes(t));
  const opciones = [];
  for (const t of tecnicas) {
    if (t === 'surfcasting' && z.tipo !== 'playa') continue;
    let mejor = null;
    for (let kk = k; kk <= Math.min(serie.length - 1, k + 12); kk++) {
      if (serie[kk].t < ahora - 3.6e6) continue;
      const q = puntuar(z, serie, kk, t, kk === indiceAhora(serie, ahora) ? ahora : null);
      if (q.bloqueo || q.aviso || q.semaforo === 'rojo') continue;
      if (avisosEn(serie[kk].t).some((a) => a.nivel !== 'amarillo')) continue;
      if (mejorRato(q, serie[kk].t, mejor)) mejor = { tecnica: t, total: q.total, palabra: q.palabra, t: serie[kk].t };
    }
    if (mejor) opciones.push(mejor);
  }
  if (!opciones.length) return { opciones: [], especies: [] };
  opciones.sort((a, b) => b.total - a.total);
  const mes = mesActual();
  const principal = opciones[0];
  const especies = (z.especies || [])
    .map((e) => especiePorNombre(e.especie))
    .filter((f, i, l) => f && l.findIndex((x) => x && x.id === f.id) === i)
    .filter((f) => (f.meses || []).includes(mes) && (!f.tecnicas?.length || f.tecnicas.includes(principal.tecnica)))
    .map((f) => f.nombre.split(' /')[0]);
  return { opciones: opciones.slice(0, 2), especies: especies.slice(0, 4), montaje: MONTAJE[principal.tecnica] || null, avisoAmarillo: avisosEn(principal.t).length > 0 };
}

/** Tarjeta "Plan para hoy" para la ficha de zona. */
export function htmlPlan(z, serie) {
  if (!serie || !serie.length) return '';
  const plan = planZona(z, serie);
  if (!plan) return '';
  if (!plan.opciones.length) {
    return `<section class="card plan"><h4>Plan para hoy</h4><p class="small">En las próximas 12 horas no hay ningún rato recomendable aquí (horario prohibido, peligro, tormenta o avisos naranjas o rojos de AEMET). Mira otra zona.</p></section>`;
  }
  const [a, b] = plan.opciones;
  const ratoTxt = (o) => `${esc(TECNICAS[o.tecnica] || o.tecnica)} hacia las ${esc(horaCorta(new Date(o.t)))}:00 (${esc(notaTexto(o))})`;
  return `<section class="card plan">
    <h4>Plan para hoy</h4>
    <p><strong>${ratoTxt(a)}</strong>${b ? ` <span class="muted small">· si no, ${ratoTxt(b)}</span>` : ''}</p>
    ${plan.avisoAmarillo ? '<p class="small"><strong>Ojo:</strong> a esa hora hay un aviso amarillo de AEMET en la zona.</p>' : ''}
    ${plan.especies.length ? `<p class="small">En temporada aquí con ${esc(TECNICAS[a.tecnica] || a.tecnica)}: ${esc(plan.especies.join(', '))}.</p>` : '<p class="small muted">Las fuentes de este sitio no citan especies de temporada para esta técnica.</p>'}
    ${plan.montaje ? `<p class="small">Montaje: ${esc(plan.montaje)}. <button type="button" class="enlace-btn" data-ir-montajes>Ver montajes y nudos</button></p>` : ''}
    <p class="small muted">Sale de la nota por horas de la app para las próximas 12 horas. No predice capturas.</p>
  </section>`;
}
