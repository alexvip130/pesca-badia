// "Compartir mi salida": manda a un contacto adónde vas y a qué hora piensas volver.
// No se guarda nada: el texto se abre en el menú de compartir del móvil (o en WhatsApp) y lo envía el usuario.
import { estado, zonaPorId } from './estado.js';
import { esc, toast, etiquetaEstadoZona } from './ui.js';

// Hora del propio móvil: es la misma con la que el usuario rellena el campo.
const FMT_HORA = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
const dosCifras = (n) => String(n).padStart(2, '0');

/** Ahora + 4 horas, redondeado al cuarto de hora siguiente. */
export function horaPorDefecto(ahora = new Date()) {
  const t = new Date(ahora.getTime() + 4 * 3600e3);
  t.setMinutes(Math.ceil(t.getMinutes() / 15) * 15, 0, 0);
  return t;
}

/** Convierte "HH:MM" en una fecha: hoy, o mañana si esa hora ya ha pasado. */
export function horaDesdeCampo(valor, ahora = new Date()) {
  const [h, m] = String(valor || '').split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return horaPorDefecto(ahora);
  const t = new Date(ahora);
  t.setHours(h, m, 0, 0);
  if (t <= ahora) t.setDate(t.getDate() + 1);
  return t;
}

export function textoSalida(z, horaVuelta, ahora = new Date()) {
  const mapa = `https://maps.google.com/?q=${z.lat},${z.lon}`;
  const manana = horaVuelta.toDateString() !== ahora.toDateString();
  return [
    `Me voy a pescar a ${z.nombre}${z.municipio ? ` (${z.municipio})` : ''}.`,
    `Ubicación: ${mapa}`,
    `Pienso volver ${manana ? 'mañana ' : ''}hacia las ${FMT_HORA.format(horaVuelta)}.`,
    'Si a esa hora no doy señales, llámame y, si no contesto, avisa al 112.',
  ].join('\n');
}

export async function compartirSalida(z, horaVuelta) {
  const texto = textoSalida(z, horaVuelta);
  if (navigator.share) {
    try {
      await navigator.share({ text: texto });
      return 'compartido';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelado';
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  return 'whatsapp';
}

/** Formulario. Con `zonaId` fija la zona (ficha); sin ella deja elegirla (Hoy). */
export function formularioSalida(zonaId = null) {
  const t = horaPorDefecto();
  const valor = `${dosCifras(t.getHours())}:${dosCifras(t.getMinutes())}`;
  // Compartir una salida es planificar ir a pescar: las zonas prohibidas no se ofrecen.
  const zonas = [...(estado.zonas || [])].filter((z) => z.aviso !== 'prohibido').sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const elegida = zonaId || estado.zonaSalida || '';
  return `<details class="card salida">
    <summary><strong>Compartir mi salida</strong> <span class="muted small">· por seguridad, si vas solo</span></summary>
    <form class="stack form-salida" style="gap:10px;margin-top:10px" autocomplete="off">
      ${zonaId ? `<input type="hidden" name="zona" value="${esc(zonaId)}">` : `<div class="field"><label>Adónde vas<select name="zona" required><option value="">Elige la zona</option>${zonas.map((z) => `<option value="${esc(z.id)}" ${z.id === elegida ? 'selected' : ''}>${esc(z.nombre)}${etiquetaEstadoZona(z) ? ` (${esc(etiquetaEstadoZona(z))})` : ''}</option>`).join('')}</select></label></div>`}
      <div class="field"><label>Vuelvo hacia las <input type="time" name="hora" value="${valor}" required></label></div>
      <p class="muted small" style="margin:0">Se abre el menú de compartir del móvil (o WhatsApp) con el sitio, el mapa y la hora. La app no guarda nada.</p>
      <div class="row"><button type="submit" class="btn primary">Compartir</button></div>
    </form>
  </details>`;
}

export function activarSalida(raiz) {
  raiz.querySelectorAll('.form-salida').forEach((form) =>
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const z = zonaPorId(form.elements.zona.value);
      if (!z) {
        toast('Elige la zona adónde vas.');
        return;
      }
      estado.zonaSalida = z.id;
      const r = await compartirSalida(z, horaDesdeCampo(form.elements.hora.value));
      if (r === 'compartido') toast('Salida compartida. ¡Buena pesca!');
    })
  );
}
