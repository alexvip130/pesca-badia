// Foto de la captura: medir la talla con un objeto de referencia, estimar el peso y comparar con especies.
import { esc, num } from './ui.js';
import { IA_URL, MENSAJE_BLOQUEO } from './config.js';

export const REFERENCIAS = {
  tarjeta: { nombre: 'Tarjeta bancaria (lado largo)', cm: 8.56 },
  billete10: { nombre: 'Billete de 10 € (lado largo)', cm: 12.7 },
  otra: { nombre: 'Otra medida conocida', cm: null },
};

/** Peso estimado en gramos con la relación talla-peso de FishBase: W = a · L^b (L en cm, talla total). */
export function pesoEstimado(especie, tallaCm) {
  if (!especie?.lwr || !tallaCm) return null;
  const { a, b } = especie.lwr;
  const g = a * Math.pow(tallaCm, b);
  return Number.isFinite(g) ? g : null;
}

/** Lee la foto, la reduce para el lienzo y devuelve también una miniatura para guardar. */
export async function cargarFoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, mal) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => mal(new Error('No se pudo leer la foto.'));
      i.src = url;
    });
    const escala = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * escala);
    c.height = Math.round(img.naturalHeight * escala);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const t = document.createElement('canvas');
    const et = Math.min(1, 320 / Math.max(c.width, c.height));
    t.width = Math.round(c.width * et);
    t.height = Math.round(c.height * et);
    t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
    const ia = document.createElement('canvas');
    const ei = Math.min(1, 640 / Math.max(c.width, c.height));
    ia.width = Math.round(c.width * ei);
    ia.height = Math.round(c.height * ei);
    ia.getContext('2d').drawImage(c, 0, 0, ia.width, ia.height);
    return { lienzo: c, miniatura: t.toDataURL('image/jpeg', 0.7), paraIA: ia.toDataURL('image/jpeg', 0.8) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Herramienta de medición sobre un <canvas>: primero dos toques en la referencia y luego dos en el pez.
 * Llama a alMedir(cm) cuando hay medida.
 */
export function montarMedidor(contenedor, foto, { alMedir }) {
  contenedor.innerHTML = `
    <div class="field"><label for="m-ref">Objeto de referencia junto al pez</label>
      <select id="m-ref">${Object.entries(REFERENCIAS).map(([k, r]) => `<option value="${k}">${esc(r.nombre)}${r.cm ? ` · ${num(r.cm, 2)} cm` : ''}</option>`).join('')}</select>
    </div>
    <div class="field" id="m-otra-wrap" hidden><label for="m-otra">Longitud de tu referencia (cm)</label><input id="m-otra" type="number" inputmode="decimal" min="1" step="0.1" placeholder="Por ejemplo, 20 en una regla"></div>
    <p class="small" id="m-paso"><strong>Paso 1:</strong> toca los dos extremos de la referencia.</p>
    <div class="medidor"><canvas id="m-canvas" aria-label="Foto de la captura para medir"></canvas></div>
    <div class="row"><button type="button" class="btn" id="m-reiniciar">Volver a marcar</button><span class="talla" id="m-resultado"></span></div>
    <p class="muted small">Para que salga bien: foto desde arriba, con la referencia pegada al pez (a la misma distancia de la cámara) y el pez estirado. Es una estimación: si puedes, mide con cinta.</p>`;
  const canvas = contenedor.querySelector('#m-canvas');
  const ctx = canvas.getContext('2d');
  const sel = contenedor.querySelector('#m-ref');
  const otraWrap = contenedor.querySelector('#m-otra-wrap');
  const otra = contenedor.querySelector('#m-otra');
  const paso = contenedor.querySelector('#m-paso');
  const res = contenedor.querySelector('#m-resultado');
  canvas.width = foto.width;
  canvas.height = foto.height;
  let puntos = [];

  const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const refCm = () => (sel.value === 'otra' ? parseFloat(otra.value) || null : REFERENCIAS[sel.value].cm);
  const grosor = Math.max(2, canvas.width / 300);

  function dibujar() {
    ctx.drawImage(foto, 0, 0);
    puntos.forEach((p, i) => {
      const color = i < 2 ? '#1e88e5' : '#e4572e';
      ctx.fillStyle = color;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = grosor;
      ctx.beginPath();
      ctx.arc(p.x, p.y, grosor * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    [[0, 1, '#1e88e5'], [2, 3, '#e4572e']].forEach(([a, b, color]) => {
      if (puntos[a] && puntos[b]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = grosor * 1.4;
        ctx.beginPath();
        ctx.moveTo(puntos[a].x, puntos[a].y);
        ctx.lineTo(puntos[b].x, puntos[b].y);
        ctx.stroke();
      }
    });
  }
  function actualizar() {
    dibujar();
    if (puntos.length < 2) {
      paso.innerHTML = '<strong>Paso 1:</strong> toca los dos extremos de la referencia.';
      res.textContent = '';
    } else if (puntos.length < 4) {
      paso.innerHTML = '<strong>Paso 2:</strong> toca la punta de la boca y el final de la cola.';
      res.textContent = '';
    } else {
      const cm = refCm();
      if (!cm) {
        paso.innerHTML = 'Escribe la longitud de tu referencia para calcular.';
        return;
      }
      const talla = (cm * dist(puntos[2], puntos[3])) / dist(puntos[0], puntos[1]);
      paso.innerHTML = '<strong>Listo.</strong> Si no cuadra, vuelve a marcar.';
      res.textContent = `≈ ${num(talla, 1)} cm`;
      alMedir(Math.round(talla * 10) / 10);
    }
  }
  canvas.addEventListener('pointerdown', (ev) => {
    if (puntos.length >= 4) return;
    const r = canvas.getBoundingClientRect();
    puntos.push({ x: ((ev.clientX - r.left) / r.width) * canvas.width, y: ((ev.clientY - r.top) / r.height) * canvas.height });
    actualizar();
  });
  contenedor.querySelector('#m-reiniciar').addEventListener('click', () => {
    puntos = [];
    actualizar();
  });
  sel.addEventListener('change', () => {
    otraWrap.hidden = sel.value !== 'otra';
    actualizar();
  });
  otra.addEventListener('input', actualizar);
  actualizar();
}

/** Pide al servidor de identificación la especie de la foto. */
export async function identificar(paraIA) {
  if (!IA_URL) throw new Error('Identificación automática no configurada.');
  let r;
  try {
    r = await fetch(IA_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ imagen: paraIA }), signal: AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined });
  } catch {
    throw new Error(MENSAJE_BLOQUEO);
  }
  let datos = null;
  try {
    datos = await r.json();
  } catch {
    // respuesta vacía
  }
  if (!r.ok) throw new Error((datos && datos.error) || `El servidor respondió ${r.status}.`);
  return datos;
}

export const iaDisponible = () => Boolean(IA_URL);
