// "Pescar aquí": la jornada de pesca en curso (solo en este móvil).
// Sirve para tener a mano la zona, apuntar capturas con la zona ya elegida y ver un resumen al terminar.
import { leer, guardar, esc, hora } from './ui.js';
import { estado, zonaPorId } from './estado.js';
import * as diario from './diario.js';

const CLAVE = 'pescabadia.jornada.v1';
const CADUCA_MS = 16 * 3.6e6; // una jornada olvidada se cierra sola a las 16 horas

export function jornadaActiva(ahora = Date.now()) {
  const j = leer(CLAVE, null);
  if (!j || typeof j.zona !== 'string' || !Number.isFinite(j.inicio)) return null;
  const zonasCargadas = (estado.zonas || []).length > 0;
  if (ahora - j.inicio > CADUCA_MS || (zonasCargadas && !zonaPorId(j.zona))) {
    guardar(CLAVE, null);
    return null;
  }
  return j;
}

export function empezarJornada(zonaId) {
  const anterior = jornadaActiva();
  const j = { zona: zonaId, inicio: Date.now() };
  guardar(CLAVE, j);
  return { jornada: j, anterior: anterior && anterior.zona !== zonaId ? resumenDe(anterior) : null };
}

function capturasDe(j, fin = Date.now()) {
  return diario.listar().filter((c) => c.zona === j.zona && (c.fecha || 0) >= j.inicio && (c.fecha || 0) <= fin);
}

function resumenDe(j, fin = Date.now()) {
  return { ...j, fin, capturas: capturasDe(j, fin).length, zonaNombre: zonaPorId(j.zona)?.nombre || j.zona };
}

export function terminarJornada() {
  const j = jornadaActiva();
  guardar(CLAVE, null);
  return j ? resumenDe(j) : null;
}

export function duracion(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

/** Aviso de jornada en curso (Hoy y ficha de zona). */
export function htmlJornada({ enZona = null } = {}) {
  const j = jornadaActiva();
  if (!j) return '';
  if (enZona && enZona !== j.zona) return '';
  const z = zonaPorId(j.zona);
  const n = capturasDe(j).length;
  return `<div class="callout c-ok jornada" role="status">
    <strong>Pescando en ${esc(z?.nombre || j.zona)}</strong>
    <span>Desde las ${esc(hora(new Date(j.inicio)))} (${esc(duracion(Date.now() - j.inicio))}) · ${n} ${n === 1 ? 'captura' : 'capturas'} apuntadas</span>
    <div class="row">
      <button type="button" class="btn primary" data-jornada-apuntar="${esc(j.zona)}">Apuntar captura</button>
      ${enZona ? '' : `<button type="button" class="btn" data-zona="${esc(j.zona)}">Ver la zona</button>`}
      <button type="button" class="btn" data-jornada-fin>Terminar la jornada</button>
    </div>
  </div>`;
}
