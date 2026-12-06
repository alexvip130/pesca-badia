// Próximas horas de la bahía (06/12/2026): al tocar una hora, los datos de viento, olas,
// mar de fondo, agua, presión y aire pasan a ser los de esa hora. Pedido por el usuario.
import { estado } from './estado.js';
import { esc, num, hora, horaCorta, flecha, TECNICAS } from './ui.js';
import { rumbo, beaufort, NOMBRE_BEAUFORT, tendenciaPresion, calidadDato } from './tiempo.js';
import { esDeNoche } from './astro.js';

export const HORAS_TIRA = 36;

const NOMBRE_CALIDAD = { bien: 'Bien', regular: 'Regular', mal: 'Mal' };
export const marca = (c) => (c ? `<span class="marca ${c}" role="img" aria-label="${NOMBRE_CALIDAD[c]} para ${esc(TECNICAS[estado.tecnica])}" title="${NOMBRE_CALIDAD[c]} para ${esc(TECNICAS[estado.tecnica])}"></span>` : '');

const DIA_MADRID = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' });
const DIA_SEMANA = new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'Europe/Madrid' });
const DIA_CORTO = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: 'Europe/Madrid' });

/** Índice de la hora elegida (`t` en ms) dentro de la tira; si no está, ya pasó o es null, el de ahora (`k`). */
export function indiceHoraElegida(serie, k, t) {
  if (t == null) return k;
  const i = serie.findIndex((x) => x.t === t);
  return i >= k && i < k + HORAS_TIRA ? i : k;
}

/** «Ahora», «Hoy a las 15:00», «Mañana a las 07:00» o «El martes a las 03:00». */
export function tituloHora(serie, i, k, ahora = Date.now()) {
  if (i === k) return 'Ahora';
  const d = new Date(serie[i].t);
  const dia = DIA_MADRID.format(d);
  const a = hora(d);
  if (dia === DIA_MADRID.format(new Date(ahora))) return `Hoy a las ${a}`;
  if (dia === DIA_MADRID.format(new Date(ahora + 864e5))) return `Mañana a las ${a}`;
  return `El ${DIA_SEMANA.format(d)} a las ${a}`;
}

/** Tira de las próximas horas desde `k`: cada hora es un botón; la elegida (`i`) va marcada. */
export function htmlTiraHoras(serie, k, i) {
  return serie
    .slice(k, k + HORAS_TIRA)
    .map((x, n) => {
      const j = k + n;
      const d = new Date(x.t);
      // Primera hora de un día nuevo: lleva el día («lun 7») para no confundir las 06h de hoy con las de mañana.
      const nuevoDia = n > 0 && DIA_MADRID.format(d) !== DIA_MADRID.format(new Date(serie[j - 1].t));
      const etiqueta = n === 0 ? 'Ahora' : nuevoDia ? esc(DIA_CORTO.format(d).replace(/\./g, '')) : `${esc(horaCorta(d))}h`;
      return `<button type="button" class="hour ${esDeNoche(x.t) ? 'noche' : ''} ${n === 0 ? 'ahora' : ''} ${nuevoDia ? 'nuevo-dia' : ''}" data-hora="${x.t}" aria-pressed="${j === i}" aria-label="${n === 0 ? 'Ahora' : (nuevoDia ? esc(DIA_SEMANA.format(d)) + ' ' : '') + 'a las ' + esc(hora(d))}: viento ${num(x.viento)} nudos, olas ${num(x.ola, 1)} metros">
        <span class="h">${etiqueta}</span>
        ${flecha(x.dir)}
        <span class="k">${num(x.viento)}</span>
        <span class="muted">kn</span>
        <span>${num(x.ola, 1)} m</span>
      </button>`;
    })
    .join('');
}

/** Viento, ola, mar de fondo, agua, presión y aire de la hora `i` de la serie. */
export function htmlMetricas(serie, i) {
  const h = serie[i];
  const r = rumbo(h.dir);
  const bf = beaufort(h.viento);
  const tp = tendenciaPresion(serie, i);
  return `<div class="metrics">
      <div class="metric hero">
        ${flecha(h.dir, 'wind-arrow')}
        ${marca(calidadDato(h.viento, 'viento', estado.tecnica, { racha: h.racha }))}
        <div class="stack" style="gap:0">
          <span class="metric-k">Viento</span>
          <span class="metric-v">${r ? esc(r.nombre) : '–'} <small>${r ? esc(r.cardinal) : ''}</small></span>
          <span class="metric-s">${num(h.viento)} kn · fuerza ${bf ?? '–'} (${esc(NOMBRE_BEAUFORT[bf] || '')}) · rachas ${num(h.racha)} kn</span>
        </div>
      </div>
      <div class="metric">${marca(calidadDato(h.ola, 'ola', estado.tecnica))}<span class="metric-k">Ola</span><span class="metric-v">${num(h.ola, 1)}<small>m</small></span><span class="metric-s">${h.periodo != null ? `periodo ${num(h.periodo)} s` : ''}${h.olaDir != null ? ` · del ${esc(rumbo(h.olaDir)?.nombre || '')}` : ''}</span></div>
      <div class="metric">${marca(calidadDato(h.mar, 'ola', estado.tecnica, { sinMinimo: true }))}<span class="metric-k">Mar de fondo</span><span class="metric-v">${num(h.mar, 1)}<small>m</small></span><span class="metric-s">${h.marPeriodo != null ? `periodo ${num(h.marPeriodo)} s` : ''}${h.marDir != null ? ` · del ${esc(rumbo(h.marDir)?.nombre || '')}` : ''}</span></div>
      <div class="metric"><span class="metric-k">Agua</span><span class="metric-v">${num(h.agua, 1)}<small>°C</small></span><span class="metric-s">temperatura en superficie</span></div>
      <div class="metric"><span class="metric-k">Presión</span><span class="metric-v">${num(h.presion)}<small>hPa</small></span><span class="metric-s">${tp ? `${tp.texto} (${tp.d > 0 ? '+' : ''}${num(tp.d, 1)} en 3 h)` : ''}</span></div>
      <div class="metric">${marca(calidadDato(h.lluviaProb, 'lluvia', estado.tecnica))}<span class="metric-k">Aire</span><span class="metric-v">${num(h.temp)}<small>°C</small></span><span class="metric-s">nubes ${num(h.nubes)} % · lluvia ${num(h.lluviaProb)} %</span></div>
    </div>`;
}
