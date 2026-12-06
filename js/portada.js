// Portada de Hoy (06/12/2026): tus sitios arriba y 2 o 3 zonas recomendadas debajo,
// cada una con su nota, el viento y las olas. Pedido por el usuario: «nada saturado».
import { estado, zonaPorId } from './estado.js';
import { esc, num, horaCorta, TECNICAS, restriccionAhora } from './ui.js';
import { indiceAhora, rumbo } from './tiempo.js';
import { puntuar, mejoresZonas } from './puntuacion.js';
import { notaHtml } from './resumen.js';
import { favoritos } from './favoritos.js';

const TORMENTA = new Set([95, 96, 99]);
const NOTA_MINIMA = 4;

function serieZona(id) {
  if (!estado.series || !estado.tiempo) return null;
  const i = estado.tiempo.puntos.findIndex((p) => p.id === id);
  return i >= 0 ? estado.series[i] : null;
}

/** Primera hora con tormenta (códigos 95, 96 y 99) en las próximas 12 horas de una serie, o null. */
export function tormentaProxima(serie, ahora = Date.now()) {
  if (!serie) return null;
  return serie.find((x) => x.t >= ahora - 3.6e6 && x.t <= ahora + 12 * 3.6e6 && TORMENTA.has(x.codigo)) || null;
}

// Avisos fijos de la zona que la tarjeta no puede callar (reserva, puerto, normas por revisar).
const AVISO_ZONA = {
  reserva: ['ojo', 'Reserva marina: mira sus normas en la ficha'],
  puerto: ['ojo', 'Junto a un puerto: dentro no se puede pescar'],
  verificar: ['ojo', 'Revisa las normas del lugar'],
};

/** Las mejores zonas para recomendar a esa hora: sin las de `excluir`, sin tormenta en 12 h y con nota de 4 o más. */
export function recomendadas(ms, tecnica, { excluir = [], limite = 3 } = {}) {
  return mejoresZonas(ms, tecnica, { limite: 99 })
    .filter(({ z, p }) => !excluir.includes(z.id) && !p.aviso && p.total >= NOTA_MINIMA && !tormentaProxima(serieZona(z.id), ms))
    .slice(0, limite);
}

/** Tarjeta de una zona en la portada: nota, nombre, viento y olas de ahora. Al tocarla se abre la ficha. */
export function tarjetaPortada(z) {
  const serie = serieZona(z.id);
  if (!serie) return '';
  const k = indiceAhora(serie);
  const h = serie[k];
  const p = puntuar(z, serie, k, estado.tecnica);
  const prohibido = z.aviso === 'prohibido';
  const r = restriccionAhora(z);
  const viento = rumbo(h.dir);
  const lineas = [];
  if (r) lineas.push(`<span class="tp-aviso ${r.nivel === 'rojo' ? 'mal' : 'ojo'}">${esc(r.texto)}</span>`);
  const fijo = AVISO_ZONA[z.aviso];
  if (fijo) lineas.push(`<span class="tp-aviso ${fijo[0]}">${esc(fijo[1])}</span>`);
  if (!prohibido && !p.bloqueo) {
    const tormenta = tormentaProxima(serie);
    if (tormenta) lineas.push(`<span class="tp-aviso mal">⛈ Tormenta prevista hacia las ${esc(horaCorta(new Date(tormenta.t)))}:00</span>`);
    if (p.precaucion) lineas.push(`<span class="tp-aviso ojo">${esc(p.precaucion)}</span>`);
    if (p.etiquetas.length) lineas.push(`<span class="tp-etiqueta">${esc(p.etiquetas.join(' · '))}</span>`);
  }
  return `<li><button type="button" class="tarjeta-portada" data-zona="${esc(z.id)}">
    ${notaHtml(p, prohibido)}
    <span class="tp-info">
      <span class="tp-nombre">${esc(z.nombre)}</span>
      ${z.municipio ? `<span class="tp-sub">${esc(z.municipio)}</span>` : ''}
      <span class="tp-datos"><span>💨 ${h.viento != null ? `${viento ? esc(viento.nombre) + ' ' : ''}${num(h.viento)} kn` : 'sin dato'}</span><span>🌊 Olas ${h.ola != null ? `${num(h.ola, 1)} m` : 'sin dato'}</span></span>
      ${lineas.join('')}
    </span>
  </button></li>`;
}

/** Mis sitios + Te recomendamos hoy + enlace al mapa. Sin previsión, nada (Hoy ya enseña su aviso). */
export function htmlPortada() {
  if (!estado.series || !estado.tiempo) return '';
  const tecnica = TECNICAS[estado.tecnica] || estado.tecnica;
  const favs = favoritos().map(zonaPorId).filter(Boolean);
  const recs = recomendadas(Date.now(), estado.tecnica, { excluir: favs.map((z) => z.id), limite: favs.length ? 2 : 3 });
  const misSitios = favs.length
    ? `<section class="stack portada-bloque" id="mis-sitios"><span class="eyebrow">Mis sitios</span><ul class="lista-portada">${favs.map(tarjetaPortada).join('')}</ul></section>`
    : '';
  const recomendadasHtml = `<section class="stack portada-bloque" id="recomendadas"><span class="eyebrow">Te recomendamos hoy · ${esc(tecnica)}</span>
    ${recs.length
      ? `<ul class="lista-portada">${recs.map(({ z }) => tarjetaPortada(z)).join('')}</ul>`
      : `<p class="small">Hoy no hay zonas recomendables para ${esc(tecnica)}. Prueba otra técnica o mira mañana.</p>`}
    ${favs.length ? '' : '<p class="muted small">★ Guarda tus sitios con «Guardar en Mis sitios» en la ficha de cada zona y saldrán aquí arriba.</p>'}
  </section>`;
  return `${misSitios}${recomendadasHtml}<a href="#mapa" class="ver-mas">Ver otras zonas →</a>`;
}

/** Línea de aviso si hay tormenta prevista en las próximas 12 horas (serie de la bahía). */
export function avisoTormenta(serie, ahora = Date.now()) {
  const h = tormentaProxima(serie, ahora);
  return h ? `<div class="callout c-bad" id="aviso-tormenta"><strong>⛈ Tormenta prevista hacia las ${esc(horaCorta(new Date(h.t)))}:00</strong><span>Con una caña de carbono en la mano, mejor no salir.</span></div>` : '';
}
