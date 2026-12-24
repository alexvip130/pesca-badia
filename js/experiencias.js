// Experiencias de pescadores locales: las curadas (en la app) y las enviadas por usuarios y aprobadas.
import { IA_URL, ESPEJO_URL, MENSAJE_BLOQUEO } from './config.js';
import { estado } from './estado.js';
import { leer, guardar, esc, tarjetaExperiencia, TECNICAS, toast, etiquetaEstadoZona } from './ui.js';

const API = IA_URL ? IA_URL.replace(/\/+$/, '') : '';
const CLAVE_CACHE = 'pescabadia.experiencias.v1';
export const envioDisponible = () => Boolean(API);

/** Todas las experiencias visibles: las de la app más las aprobadas en el servidor (sin repetir). */
export function todasExperiencias() {
  const remotas = estado.experienciasRemotas || leer(CLAVE_CACHE, []) || [];
  const ids = new Set();
  return [...(estado.experiencias || []), ...remotas]
    .filter((x) => x && x.id && !ids.has(x.id) && ids.add(x.id))
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
}

export async function cargarRemotas() {
  if (!API) return [];
  const limite = () => (AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined);
  const pedir = async (url) => {
    const r = await fetch(url, { cache: 'no-store', signal: limite() });
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    if (!Array.isArray(j.experiencias)) throw new Error('formato');
    return j.experiencias;
  };
  try {
    // Primero el servidor; si no responde (por ejemplo, por los bloqueos de LaLiga), la copia de GitHub.
    let experiencias;
    try {
      experiencias = await pedir(`${API}/experiencias`);
    } catch {
      experiencias = await pedir(`${ESPEJO_URL}experiencias.json`);
    }
    estado.experienciasRemotas = experiencias;
    guardar(CLAVE_CACHE, experiencias);
  } catch {
    estado.experienciasRemotas = leer(CLAVE_CACHE, []);
  }
  return estado.experienciasRemotas;
}

async function llamar(ruta, { metodo = 'GET', cuerpo, clave } = {}) {
  if (clave && /[^ -~]/.test(clave)) {
    throw new Error('La clave lleva ñ, tildes o símbolos especiales, que no se pueden enviar. Ponle en Cloudflare una clave solo con letras sin tilde y números.');
  }
  let r;
  try {
    r = await fetch(`${API}${ruta}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(clave ? { 'X-Admin-Clave': clave } : {}) },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
  } catch {
    throw new Error(MENSAJE_BLOQUEO);
  }
  let datos = null;
  try {
    datos = await r.json();
  } catch {
    // sin cuerpo
  }
  if (!r.ok) throw new Error((datos && datos.error) || `Error ${r.status}`);
  return datos;
}

/** Formulario para enviar una experiencia. */
export function formularioHTML() {
  if (!API) return '';
  const zonas = [...estado.zonas].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const tecnicas = ['lrf', 'spinning', 'corcho', 'fondo', 'eging', 'surfcasting', 'rockfishing'];
  return `<details class="card" id="exp-enviar">
    <summary><strong>Comparte tu experiencia</strong> <span class="muted small">· se publica cuando se revisa</span></summary>
    <form id="form-exp" class="stack" style="gap:12px;margin-top:10px" autocomplete="off">
      <div class="field"><label for="exp-zona">Zona</label><select id="exp-zona" required><option value="">Elige la zona</option>${zonas.map((z) => `<option value="${esc(z.id)}">${esc(z.nombre)}${etiquetaEstadoZona(z) ? ` (${esc(etiquetaEstadoZona(z))})` : ''}</option>`).join('')}</select></div>
      <div class="field"><label for="exp-autor">Tu nombre o apodo (opcional)</label><input id="exp-autor" maxlength="40" placeholder="Pescador local"></div>
      <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="small" style="font-weight:700;color:var(--ink-2)">Técnicas</legend>
        <div class="row">${tecnicas.map((t) => `<label class="chip"><input type="checkbox" name="exp-tec" value="${t}" style="margin-right:4px">${TECNICAS[t]}</label>`).join('')}</div></fieldset>
      <div class="field"><label for="exp-especies">Qué sale (separado por comas)</label><input id="exp-especies" maxlength="300" placeholder="Sargo, oblada, serrano…"></div>
      <div class="field"><label for="exp-donde">Desde dónde pescas</label><input id="exp-donde" maxlength="200" placeholder="Rocas de la derecha, punta del espigón…"></div>
      <div class="field"><label for="exp-texto">Tu experiencia</label><textarea id="exp-texto" maxlength="1500" required placeholder="Qué funciona, a qué hora, en qué época, con qué cebo o señuelo…"></textarea></div>
      <div class="field"><label for="exp-consejo">Un consejo (opcional)</label><input id="exp-consejo" maxlength="300" placeholder="Ojo con…"></div>
      <div class="trampa" aria-hidden="true"><label for="exp-web">No rellenes esto</label><input id="exp-web" tabindex="-1" autocomplete="off"></div>
      <label class="check small"><input type="checkbox" id="exp-acepta" required> Acepto que se publique cuando se revise. No incluyo datos personales ni recomiendo nada ilegal (tallas, zonas prohibidas).</label>
      <div id="exp-estado" role="status"></div>
      <div class="row"><button type="submit" class="btn primary">Enviar</button></div>
    </form>
  </details>`;
}

export function activarFormulario(raiz) {
  const form = raiz.querySelector('#form-exp');
  if (!form) return;
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const est = form.querySelector('#exp-estado');
    const zonaSel = form.querySelector('#exp-zona');
    const cuerpo = {
      zona: zonaSel.value,
      zona_nombre: zonaSel.selectedOptions[0]?.textContent || '',
      autor: form.querySelector('#exp-autor').value,
      tecnicas: [...form.querySelectorAll('[name="exp-tec"]:checked')].map((c) => TECNICAS[c.value] || c.value),
      especies: form.querySelector('#exp-especies').value.split(',').map((s) => s.trim()).filter(Boolean),
      donde: form.querySelector('#exp-donde').value,
      texto: form.querySelector('#exp-texto').value,
      consejo: form.querySelector('#exp-consejo').value,
      web: form.querySelector('#exp-web').value,
      acepta: form.querySelector('#exp-acepta').checked,
    };
    const boton = form.querySelector('button[type="submit"]');
    boton.disabled = true;
    try {
      await llamar('/experiencias', { metodo: 'POST', cuerpo });
      form.reset();
      est.innerHTML = '<div class="callout c-ok"><strong>¡Gracias!</strong><span>Tu experiencia se publicará cuando se revise.</span></div>';
    } catch (e) {
      est.innerHTML = `<div class="callout c-warn"><strong>No se envió</strong><span>${esc(e.message)}</span></div>`;
    } finally {
      boton.disabled = false;
    }
  });
}

/** Moderación (solo quien tiene la clave de administrador). La clave se guarda solo mientras dura la sesión. */
export function moderacionHTML() {
  if (!API) return '';
  return `<details class="card" id="exp-moderar">
    <summary class="small muted">Moderar (solo quien mantiene la app)</summary>
    <div class="stack" style="gap:10px;margin-top:10px">
      <form id="form-mod" class="row" autocomplete="off">
        <input type="password" id="mod-clave" placeholder="Clave de administrador" aria-label="Clave de administrador" style="flex:1 1 200px;min-height:44px;padding:9px 12px;border-radius:10px;border:1px solid var(--line);background:var(--surface)">
        <button type="submit" class="btn">Entrar</button>
      </form>
      <div id="mod-lista"></div>
    </div>
  </details>`;
}

export function activarModeracion(raiz, alCambiar) {
  const form = raiz.querySelector('#form-mod');
  if (!form) return;
  const lista = raiz.querySelector('#mod-lista');
  let clave = '';
  try {
    clave = sessionStorage.getItem('pescabadia.mod') || '';
  } catch {
    // sin almacenamiento
  }
  const nombre = (x) => x.zona_nombre || estado.zonas.find((z) => z.id === x.zona)?.nombre || x.zona;
  async function pintar() {
    lista.innerHTML = '<p class="small muted">Cargando…</p>';
    try {
      const { pendientes = [], publicadas = [] } = await llamar('/admin/pendientes', { clave });
      try {
        sessionStorage.setItem('pescabadia.mod', clave);
      } catch {
        // sin almacenamiento
      }
      lista.innerHTML = `<h4>Pendientes (${pendientes.length})</h4>
        ${pendientes.length ? pendientes.map((x) => `${tarjetaExperiencia(x, nombre(x))}<div class="row" style="margin-top:-8px"><button type="button" class="btn primary" data-mod="aprobar" data-id="${esc(x.id)}">Aprobar</button><button type="button" class="btn danger" data-mod="borrar" data-id="${esc(x.id)}">Borrar</button></div>`).join('') : '<p class="small muted">No hay nada pendiente.</p>'}
        <h4>Publicadas (${publicadas.length})</h4>
        ${publicadas.map((x) => `<div class="entry small"><span>${esc(nombre(x))} · ${esc(x.autor)} · ${esc(x.fecha)}</span><button type="button" class="btn danger" data-mod="retirar" data-id="${esc(x.id)}">Retirar</button></div>`).join('') || '<p class="small muted">Ninguna todavía.</p>'}`;
      lista.querySelectorAll('[data-mod]').forEach((b) =>
        b.addEventListener('click', async () => {
          b.disabled = true;
          try {
            await llamar('/admin/moderar', { metodo: 'POST', cuerpo: { id: b.dataset.id, accion: b.dataset.mod }, clave });
            toast(b.dataset.mod === 'aprobar' ? 'Publicada' : b.dataset.mod === 'retirar' ? 'Retirada' : 'Borrada');
            await cargarRemotas();
            alCambiar && alCambiar();
            await pintar();
          } catch (e) {
            toast(e.message);
            b.disabled = false;
          }
        })
      );
    } catch (e) {
      lista.innerHTML = `<div class="callout c-warn"><span>${esc(e.message)}</span></div>`;
      try {
        sessionStorage.removeItem('pescabadia.mod');
      } catch {
        // sin almacenamiento
      }
    }
  }
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    clave = form.querySelector('#mod-clave').value.trim();
    form.querySelector('#mod-clave').value = '';
    pintar();
  });
  if (clave) pintar();
}
