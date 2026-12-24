// Utilidades comunes de interfaz y formato.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
export const safeUrl = (u) => (typeof u === 'string' && /^https:\/\//i.test(u.trim()) ? u.trim() : null);

export function leer(clave, porDefecto) {
  try {
    const v = localStorage.getItem(clave);
    return v == null ? porDefecto : JSON.parse(v);
  } catch {
    return porDefecto;
  }
}
export function guardar(clave, valor) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
    return true;
  } catch {
    return false;
  }
}

const formatos = new Map();
export function num(n, d = 0) {
  if (n == null || Number.isNaN(Number(n))) return '–';
  if (!formatos.has(d)) formatos.set(d, new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }));
  return formatos.get(d).format(n);
}
export const hora = (date) =>
  date instanceof Date && !Number.isNaN(date.getTime())
    ? date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' })
    : '–';
export const horaCorta = (date) => date.toLocaleTimeString('es-ES', { hour: '2-digit', timeZone: 'Europe/Madrid' });
export const fechaLarga = (date) =>
  date.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' });
export const fechaCorta = (date) =>
  date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' });
export const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Mes y día en Mallorca (no en la zona horaria del móvil). */
export function mesDiaMadrid(d = new Date()) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', month: 'numeric', day: 'numeric' }).formatToParts(d);
  return { mes: Number(p.find((x) => x.type === 'month').value), dia: Number(p.find((x) => x.type === 'day').value) };
}

/** ¿Cae la fecha (en Mallorca) entre dos días "MM-DD"? Admite rangos que cruzan el año. */
export function enTemporada(desde, hasta, d = new Date()) {
  if (!desde || !hasta) return false;
  const { mes, dia } = mesDiaMadrid(d);
  const md = mes * 100 + dia;
  const a = Number(desde.replace('-', ''));
  const b = Number(hasta.replace('-', ''));
  return a <= b ? md >= a && md <= b : md >= a || md <= b;
}

/** Mes actual (1-12) en Mallorca. */
export function mesActual(d = new Date()) {
  return Number(d.toLocaleDateString('en-GB', { month: 'numeric', timeZone: 'Europe/Madrid' }));
}

export function dominio(u) {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return u;
  }
}
export function enlace(url, texto) {
  const u = safeUrl(url);
  if (!u) return esc(texto || '');
  return `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(texto || dominio(u))}</a>`;
}

/** Normaliza texto para buscar sin tildes ni mayúsculas. */
export const plano = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

let toastTimer;
export function toast(msg, ms = 3200) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

// Etiquetas de verificación que se muestran junto a cada dato.
const ETIQUETAS = {
  oficial: ['b-oficial', 'Verificado oficial'],
  secundaria: ['b-secundaria', 'Fuente secundaria'],
  divulgativo: ['b-secundaria', 'Guía oficial (no es norma)'],
  pescadores: ['b-pescadores', 'Según pescadores'],
  inferencia: ['b-inferencia', 'Estimación de la app'],
  sin: ['b-sin', 'Sin confirmar'],
  alta: ['b-alta', 'Confianza alta'],
  media: ['b-media', 'Confianza media'],
  baja: ['b-baja', 'Confianza baja'],
};
export function badge(tipo) {
  const e = ETIQUETAS[tipo];
  return e ? `<span class="badge ${e[0]}">${e[1]}</span>` : '';
}

export const TECNICAS = {
  spinning: 'Spinning',
  lrf: 'LRF',
  corcho: 'Corcho',
  eging: 'Eging',
  surfcasting: 'Surfcasting',
  rockfishing: 'Rockfishing',
  fondo: 'Fondo',
  jigging: 'Jigging ligero',
  volanti: 'Volantín',
  potera: 'Potera',
};

/** Tarjeta de una experiencia de pescador local. */
export function tarjetaExperiencia(x, nombreZona) {
  const fecha = x.fecha ? new Date(x.fecha + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  return `<article class="card experiencia">
    <div class="entry"><div class="stack" style="gap:2px">
      ${nombreZona ? `<strong>${esc(nombreZona)}</strong>` : ''}
      <span class="muted small">${esc(x.autor || 'Pescador local')}${fecha ? ' · ' + esc(fecha) : ''}</span></div>
      <span class="badge b-pescadores">Experiencia local</span></div>
    <p>${esc(x.texto)}</p>
    ${x.donde ? `<p class="small"><strong>Dónde:</strong> ${esc(x.donde)}</p>` : ''}
    ${(x.tecnicas || []).length ? `<div class="row">${x.tecnicas.map((t) => `<span class="chip tec">${esc(t)}</span>`).join('')}</div>` : ''}
    ${(x.especies || []).length ? `<p class="small"><strong>Salen:</strong> ${esc(x.especies.join(', '))}</p>` : ''}
    ${x.consejo ? `<div class="callout c-info"><span>${esc(x.consejo)}</span></div>` : ''}
  </article>`;
}

/** Avisos legales por zona: título y estilo. */
export const AVISOS = {
  prohibido: ['c-bad', 'Prohibido pescar aquí'],
  puerto: ['c-warn', 'Junto a un puerto'],
  reserva: ['c-warn', 'Reserva marina'],
  playa: ['c-info', 'Playa: horario de verano'],
  verificar: ['c-warn', 'Revisa las normas del lugar'],
};

/**
 * ¿Puede la app recomendar esta zona? No si está prohibida, si no tiene datos de pesca,
 * si sus normas están sin contrastar o si el punto está junto a un puerto (donde el
 * sitio exacto permitido es fácil de confundir). Esas zonas siguen en el mapa, con su
 * aviso, pero nunca en recomendaciones, rankings ni listas para principiantes.
 */
// Una mención suelta, sin técnica ni especie, tampoco basta para recomendar.
export const esRecomendable = (z) =>
  Boolean(z) && !z.sin_datos_pesca && Boolean(z.tecnicas?.length || z.especies?.length) && !['prohibido', 'puerto', 'verificar'].includes(z.aviso);

/** Estado de verificación de una zona: verificada, pendiente o prohibida. */
export function estadoVerificacion(z) {
  if (!z) return '';
  if (z.aviso === 'prohibido') return 'Prohibida';
  if (z.sin_datos_pesca || z.aviso === 'verificar' || z.confianza === 'baja') return 'Pendiente de contrastar';
  return 'Verificada';
}

/** Etiqueta corta del estado de una zona, para selectores y listas. */
export function etiquetaEstadoZona(z) {
  if (!z) return '';
  if (z.aviso === 'prohibido') return 'prohibido pescar';
  if (z.sin_datos_pesca) return 'sin datos de pesca';
  if (z.aviso === 'verificar') return 'normas sin contrastar';
  if (z.aviso === 'puerto') return 'junto a un puerto';
  return '';
}

/** Domingo de Pascua de un año (algoritmo gregoriano anónimo), en UTC. */
export function pascua(anio) {
  const a = anio % 19, b = Math.floor(anio / 100), c = anio % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(anio, Math.floor(n / 31) - 1, (n % 31) + 1);
}
export const esPlayaZona = (z) => Boolean(z.playa || z.tipo === 'playa');
/**
 * Fechas en que esa playa tiene prohibido pescar de 7:00 a 22:00, si `d` cae en ellas; si no, null.
 * Norma general: Decreto 34/2014 (1 may-30 sep). Santa Margalida la amplía por ordenanza (BOIB 94, 21-7-2022, art. 32):
 * hasta el 31 de octubre y en Semana Santa (aquí, de Domingo de Ramos a Lunes de Pascua, por prudencia).
 */
export function temporadaPlaya(z, d = new Date()) {
  if (!esPlayaZona(z)) return null;
  const { mes, dia } = mesDiaMadrid(d);
  if (z.ordenanza_playa === 'santa-margalida') {
    const anio = Number(d.toLocaleDateString('en-GB', { year: 'numeric', timeZone: 'Europe/Madrid' }));
    const dif = (Date.UTC(anio, mes - 1, dia) - pascua(anio)) / 864e5;
    return (mes >= 5 && mes <= 10) || (dif >= -7 && dif <= 1) ? 'del 1 de mayo al 31 de octubre y en Semana Santa (ordenanza de Santa Margalida)' : null;
  }
  return mes >= 5 && mes <= 9 ? 'del 1 de mayo al 30 de septiembre' : null;
}

// Reserva de Llevant (Llibret de pesca recreativa del Govern, julio de 2026, p. 45, y BOE-A-2018-8990): desde tierra,
// caña con cebo, de sol a sol. El spinning está prohibido en toda la reserva y la potera, en la parte estatal; como la app
// no distingue bien las dos partes desde la orilla, no recomienda ninguna de las técnicas con señuelo.
const NO_LLEVANT = new Set(['spinning', 'lrf', 'eging', 'potera', 'jigging', 'rockfishing']);
/** ¿Se permite esa técnica en la zona? Hoy solo la limita la reserva de Llevant. */
export const tecnicaPermitida = (z, tecnica) => !(z.dias_llevant && NO_LLEVANT.has(tecnica));
export const textoTecnicaNo = (tecnica) => `${TECNICAS[tecnica] || tecnica}: no en la reserva de Llevant (desde tierra, solo caña con cebo)`;

/** ¿Es de noche (antes de salir el sol o después de ponerse) en la zona? Sin SunCalc, por la hora. */
function fueraDeSol(z, d, hora) {
  const S = globalThis.window?.SunCalc;
  if (!S?.getTimes) return hora < 9 || hora >= 17;
  const [y, m, dd] = d.toLocaleDateString('en-CA', { timeZone: 'Europe/Madrid' }).split('-').map(Number);
  const t = S.getTimes(new Date(Date.UTC(y, m - 1, dd, 11)), z.lat ?? 39.7, z.lon ?? 3.45);
  return d < t.sunrise || d > t.sunset;
}

/** Restricciones que dependen del día y la hora (calculadas en el móvil). */
const FMT_RESTRICCION = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
export function restriccionAhora(z, d = new Date()) {
  const partes = FMT_RESTRICCION.formatToParts(d);
  const v = (t) => partes.find((p) => p.type === t)?.value;
  const dia = v('weekday');
  const hora = Number(v('hour'));
  if (z.aviso === 'prohibido') return { nivel: 'rojo', texto: 'Prohibido pescar' };
  if (z.dias_badia && ['Mon', 'Wed', 'Thu'].includes(dia))
    return { nivel: 'rojo', texto: 'Hoy no se puede desde tierra, salvo que sea festivo (reserva de la bahía de Palma: solo martes, viernes, sábados, domingos y festivos; la potera sí)' };
  if (z.dias_llevant && ['Mon', 'Wed', 'Fri'].includes(dia))
    return { nivel: 'rojo', texto: 'Hoy no se puede desde tierra, salvo que sea festivo (reserva de Llevant: solo martes, jueves, sábados, domingos y festivos, de sol a sol)' };
  if (z.dias_llevant && fueraDeSol(z, d, hora))
    return { nivel: 'rojo', texto: 'Ahora no: en la reserva de Llevant solo se puede pescar desde tierra de sol a sol' };
  const temporada = hora >= 7 && hora < 22 ? temporadaPlaya(z, d) : null;
  if (temporada) return { nivel: 'rojo', texto: `Ahora no: en esta playa está prohibido pescar de 7:00 a 22:00 ${temporada}` };
  return null;
}

/**
 * Legalidad de una zona en un momento dado, para enseñarla de un vistazo:
 * { nivel: 'prohibido'|'no-ahora'|'sin-contrastar'|'solo-fuera'|'legal', texto }.
 * «Legal» siempre es según los datos de la app: manda la norma y la señalización.
 */
export function legalidadAhora(z, d = new Date()) {
  if (z.aviso === 'prohibido') return { nivel: 'prohibido', texto: 'Prohibido pescar aquí' };
  const r = restriccionAhora(z, d);
  if (r && r.nivel === 'rojo') return { nivel: 'no-ahora', texto: `No legal ahora: ${r.texto.replace(/^Ahora no: /, '')}` };
  if (z.aviso === 'verificar') return { nivel: 'sin-contrastar', texto: 'Normas sin contrastar: revísalas antes de pescar' };
  if (z.aviso === 'puerto') return { nivel: 'solo-fuera', texto: 'Legal solo fuera de la instalación portuaria y de su canal de acceso' };
  const temporada = temporadaPlaya(z, d);
  if (temporada) return { nivel: 'legal', texto: `Legal ahora según la app, pero solo de 22:00 a 7:00 y a más de 100 m de bañistas (${temporada})` };
  if (z.dias_llevant) return { nivel: 'legal', texto: 'Legal ahora según la app, solo de sol a sol y con caña y cebo: sin spinning ni otros señuelos (reserva de Llevant)' };
  // Fuera de las playas el horario de verano no rige, pero casi todas las rocas tienen arena o bañistas al lado.
  const arena = temporadaPlaya({ playa: true }, d) ? ' En la arena, prohibido de 7:00 a 22:00; en la roca, a más de 100 m de bañistas.' : '';
  if (z.dias_badia) return { nivel: 'legal', texto: `Legal hoy según la app: en la reserva de la bahía solo martes, viernes, sábados, domingos y festivos, con una caña por persona.${arena}` };
  return { nivel: 'legal', texto: `Legal hoy según los datos de la app (licencia y tallas aparte).${arena}` };
}
export const TIPOS_ZONA = {
  escollera: 'Escollera',
  roca: 'Roca',
  playa: 'Playa',
  paseo: 'Paseo',
  cala: 'Cala',
  cabo: 'Cabo',
};

/** Flecha de viento u ola: apunta hacia donde va (el dato meteorológico dice de dónde viene).
 *  Sin rotar, la flecha apunta hacia abajo (sur), que es hacia donde va un viento del norte (0°). */
export function flecha(deg, cls = '') {
  if (deg == null) return '';
  const rot = ((deg % 360) + 360) % 360;
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${rot}deg)"><path d="M12 3v15M6.5 12.5L12 18l5.5-5.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
