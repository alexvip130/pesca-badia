// Avisos oficiales de AEMET (Meteoalerta, Illes Balears), leídos a través del servidor de la app.
// AEMET no deja leer sus avisos directamente desde el navegador, así que el servidor los convierte a JSON.
import { IA_URL, ESPEJO_URL } from './config.js';
import { estado } from './estado.js';
import { leer, guardar, esc } from './ui.js';

const API = IA_URL ? IA_URL.replace(/\/+$/, '') : '';
const CLAVE = 'pescabadia.avisos.v1';
const WEB_AEMET = 'https://www.aemet.es/es/eltiempo/prediccion/avisos?k=bal';
const MARGEN_M = 2000; // los polígonos costeros empiezan en el mar: un punto de la orilla puede quedar justo fuera
const ANTIGUO_MS = 3 * 3.6e6;
const NIVEL = { amarillo: ['c-warn', 'Aviso amarillo'], naranja: ['c-naranja', 'Aviso naranja'], rojo: ['c-bad', 'Aviso rojo'] };
const KX = 111320 * Math.cos((39.5 * Math.PI) / 180);
const KY = 110540;
const FMT = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
const FMT_COMPROBADO = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });

let datos = leer(CLAVE, null); // { actualizado, avisos, recibido }
let error = null;

const limite = (ms) => (AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);

async function pedir(url) {
  const r = await fetch(url, { cache: 'no-store', signal: limite(9000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !Array.isArray(j.avisos)) throw new Error(j.error || `Error ${r.status}`);
  return j;
}

export async function cargarAvisos() {
  if (!API) return;
  try {
    const j = await pedir(`${API}/avisos`);
    datos = { actualizado: j.actualizado, avisos: j.avisos, recibido: j.antiguo ? Date.parse(j.actualizado) || Date.now() : Date.now() };
    error = null;
    guardar(CLAVE, datos);
  } catch (e) {
    // Plan B: la copia de GitHub (se renueva cada 15 minutos). Su antigüedad real es la de su "actualizado".
    try {
      const j = await pedir(`${ESPEJO_URL}avisos.json`);
      const recibido = Date.parse(j.actualizado) || 0;
      if (!datos || recibido > (datos.recibido || 0)) {
        datos = { actualizado: j.actualizado, avisos: j.avisos, recibido, copia: true };
        guardar(CLAVE, datos);
      }
      error = null;
    } catch {
      error = e.message || 'Sin conexión';
    }
  }
}

const vigentes = () => (datos?.avisos || []).filter((a) => a && (!a.fin || Date.parse(a.fin) > Date.now()));

export function estadoAvisos() {
  return {
    avisos: vigentes(),
    actualizado: datos?.actualizado || null,
    error,
    antiguo: !datos || Date.now() - (datos.recibido || 0) > ANTIGUO_MS,
  };
}

// ---------- Geometría (polígonos en [lat, lon]) ----------
function dentro(pg, lat, lon) {
  let d = false;
  for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) {
    const [yi, xi] = pg[i];
    const [yj, xj] = pg[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}

function distanciaBorde(pg, lat, lon) {
  let min = Infinity;
  for (let i = 0, j = pg.length - 1; i < pg.length; j = i++) {
    const ax = (pg[j][1] - lon) * KX;
    const ay = (pg[j][0] - lat) * KY;
    const bx = (pg[i][1] - lon) * KX;
    const by = (pg[i][0] - lat) * KY;
    const dx = bx - ax;
    const dy = by - ay;
    const t = dx || dy ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy))) : 0;
    min = Math.min(min, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return min;
}

const tocaPunto = (a, lat, lon) => (a.poligonos || []).some((pg) => pg.length > 2 && (dentro(pg, lat, lon) || distanciaBorde(pg, lat, lon) < MARGEN_M));

/** Avisos vigentes que afectan a una zona (dentro de su polígono o a menos de 2 km). */
export function avisosParaZona(z) {
  return vigentes().filter((a) => tocaPunto(a, z.lat, z.lon));
}

/** ¿Hay un aviso naranja o rojo en la zona, en vigor ahora o que empiece antes de `hasta` (ms)? Con eso no se recomienda ir. */
export const avisoGrave = (z, hasta = Date.now()) =>
  avisosParaZona(z).some((a) => ['naranja', 'rojo'].includes(a.nivel) && !(Date.parse(a.inicio) > hasta));

/** Avisos que tocan alguna zona de la app (Mallorca); los que no traen polígono también se muestran. */
function avisosMallorca() {
  return vigentes().filter((a) => !(a.poligonos || []).length || (estado.zonas || []).some((z) => tocaPunto(a, z.lat, z.lon)));
}

// ---------- Presentación ----------
function ventana(a) {
  const ini = Date.parse(a.inicio);
  const fin = Date.parse(a.fin);
  const partes = [];
  if (ini && ini > Date.now()) partes.push(`desde ${FMT.format(ini)}`);
  if (fin) partes.push(`hasta ${FMT.format(fin)}`);
  return partes.join(' ');
}

function agrupar(lista) {
  const grupos = new Map();
  for (const a of lista) {
    const clave = `${a.nivel}|${a.evento}|${a.descripcion}|${a.inicio}|${a.fin}`;
    if (!grupos.has(clave)) grupos.set(clave, { ...a, zonas: [] });
    if (a.zona && !grupos.get(clave).zonas.includes(a.zona)) grupos.get(clave).zonas.push(a.zona);
  }
  const orden = { rojo: 0, naranja: 1, amarillo: 2 };
  return [...grupos.values()].sort((x, y) => orden[x.nivel] - orden[y.nivel] || (x.inicio || '').localeCompare(y.inicio || ''));
}

function tarjeta(a) {
  const [clase, etiqueta] = NIVEL[a.nivel] || NIVEL.amarillo;
  const evento = (a.evento || '').replace(/^Aviso de /i, '').replace(/ de nivel \w+$/i, '');
  return `<div class="callout ${clase}"><strong>${esc(etiqueta)}: ${esc(evento)}</strong>
    <span>${esc((a.zonas || [a.zona]).filter(Boolean).join(' · '))}${ventana(a) ? ` · ${esc(ventana(a))}` : ''}</span>
    ${a.descripcion ? `<span class="small">${esc(a.descripcion)}</span>` : ''}</div>`;
}

const fresco = (st) => !st.error && !st.antiguo;
const fuente = (st) =>
  `<span class="muted small">Fuente: <a href="${WEB_AEMET}" target="_blank" rel="noopener">AEMET</a>${datos?.copia ? ' (copia de seguridad)' : ''}${Number.isFinite(Date.parse(st.actualizado)) ? ` · comprobado el ${esc(FMT_COMPROBADO.format(Date.parse(st.actualizado)))}` : ''}${!fresco(st) && st.actualizado ? ' · no se ha podido actualizar, es el último dato guardado' : ''}</span>`;

/** Franja de avisos para la pantalla Hoy. */
export function htmlAvisosHoy() {
  if (!API) return '';
  const st = estadoAvisos();
  if (!datos) {
    return error
      ? `<div class="callout c-warn" id="avisos-aemet"><strong>No se han podido comprobar los avisos</strong><span>Mira los avisos oficiales en la web de AEMET antes de salir.</span>${fuente(st)}</div>`
      : `<p class="muted small" id="avisos-aemet">Comprobando los avisos de AEMET…</p>`;
  }
  const lista = agrupar(avisosMallorca());
  if (!lista.length) {
    return fresco(st)
      ? `<p class="small" id="avisos-aemet">✓ Sin avisos de AEMET para Mallorca. ${fuente(st)}</p>`
      : `<div class="callout c-warn" id="avisos-aemet"><strong>No se han podido comprobar los avisos ahora</strong><span>El último dato guardado no tenía avisos para Mallorca. Mira la web de AEMET antes de salir.</span>${fuente(st)}</div>`;
  }
  return `<section class="stack" id="avisos-aemet" style="gap:8px">${lista.map(tarjeta).join('')}${fuente(st)}</section>`;
}

/** Avisos en la ficha de una zona (nada si no hay ninguno). */
export function htmlAvisosZona(z) {
  if (!API || !datos) return '';
  const lista = agrupar(avisosParaZona(z));
  if (!lista.length) return '';
  return `<section class="stack" style="gap:8px">${lista.map(tarjeta).join('')}${fuente(estadoAvisos())}</section>`;
}
