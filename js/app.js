// Arranque, navegación entre secciones, mapa y ficha deslizable.
import { $, $$, esc, leer, guardar, toast } from './ui.js';
import { estado, cargarDatos, zonaPorId } from './estado.js';
import { cargarTiempo, construirSeries, indiceAhora } from './tiempo.js';
import { estadoNotaZona } from './puntuacion.js';
import * as mapa from './mapa.js';
import { renderHoy, renderZona, renderAqui, renderNormas, renderDiario } from './vistas.js';
import { renderGuia } from './guia.js';
import { cargarRemotas } from './experiencias.js';
import { cargarAvisos, htmlAvisosHoy, htmlAvisosZona } from './avisos.js';
import { activarSalida } from './compartir.js';
import { alternarFavorito } from './favoritos.js';
import { empezarJornada, terminarJornada, duracion } from './jornada.js';

const VISTAS = ['hoy', 'mapa', 'guia', 'normas', 'diario'];
let mapaListo = false;
let especiePendiente = null;
let zonaDiario = null;

// ---------- Tema ----------
const TEMAS = ['auto', 'light', 'dark', 'noche'];
const NOMBRE_TEMA = { auto: 'automático', light: 'claro', dark: 'oscuro', noche: 'noche (rojo)' };
function aplicarTema(t) {
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
  const b = $('#btn-tema');
  if (b) {
    b.title = `Tema: ${NOMBRE_TEMA[t]}`;
    b.setAttribute('aria-label', `Cambiar tema (ahora ${NOMBRE_TEMA[t]})`);
  }
}
let tema = leer('pescabadia.tema', 'auto');
if (!TEMAS.includes(tema)) tema = 'auto';
aplicarTema(tema);
$('#btn-tema')?.addEventListener('click', () => {
  tema = TEMAS[(TEMAS.indexOf(tema) + 1) % TEMAS.length];
  aplicarTema(tema);
  guardar('pescabadia.tema', tema);
  toast(`Tema ${NOMBRE_TEMA[tema]}`);
});

// ---------- Navegación ----------
function vistaDesdeHash() {
  const h = location.hash.replace('#', '');
  return VISTAS.includes(h) ? h : 'hoy';
}
function mostrar(vista) {
  for (const v of VISTAS) {
    const el = document.getElementById(`v-${v}`);
    if (el) el.hidden = v !== vista;
  }
  $$('.tabbar a').forEach((a) => (a.dataset.tab === vista ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  pintar(vista);
}
function pintar(vista) {
  if (vista === 'mapa') {
    if (!mapaListo) iniciarMapa();
    mapa.refrescarTamano();
  } else if (vista === 'hoy') {
    renderHoy($('#v-hoy'), { alRecargar: () => actualizarTiempo(true), alAbrirZona: abrirZona, alAbrirEspecie: abrirEspecie, alRefrescar: () => actualizarTiempo(true, { silencioso: true }), alTecnica: repintarMarcadores });
  } else if (vista === 'guia') {
    renderGuia($('#v-guia'), { especieAbierta: especiePendiente, alAbrirZona: abrirZona });
    especiePendiente = null;
  } else if (vista === 'normas') {
    renderNormas($('#v-normas'));
  } else if (vista === 'diario') {
    renderDiario($('#v-diario'), {
      zonaPreseleccionada: zonaDiario,
      alCambiar: (msg) => {
        toast(msg);
        zonaDiario = null;
        pintar('diario');
      },
    });
  }
}
window.addEventListener('hashchange', () => mostrar(vistaDesdeHash()));

function ir(vista) {
  if (location.hash === `#${vista}`) mostrar(vista);
  else location.hash = vista;
}

// ---------- Mapa ----------
// Color de cada marcador: la nota de ahora con la técnica elegida (los mismos colores que la portada).
function estadoMarcadores() {
  const out = {};
  if (!estado.series || !estado.tiempo) return out;
  estado.tiempo.puntos.forEach((pt, i) => {
    const z = zonaPorId(pt.id);
    const s = estado.series[i];
    if (z && s && s.length) out[z.id] = estadoNotaZona(z, s, indiceAhora(s), estado.tecnica);
  });
  return out;
}
const repintarMarcadores = () => {
  if (mapaListo) mapa.pintarZonas(estado.zonas, estadoMarcadores(), abrirZona);
};
function iniciarMapa() {
  const m = mapa.iniciarMapa($('#mapa'), { reservas: estado.reservas, puertos: estado.normativa?.puertos || [], alElegirZona: (id) => (id ? abrirZona(id) : cerrarFicha()) });
  if (!m) return;
  mapaListo = true;
  mapa.pintarZonas(estado.zonas, estadoMarcadores(), abrirZona);
  $$('[data-base]').forEach((b) =>
    b.addEventListener('click', () => {
      $$('[data-base]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      mapa.cambiarFondo(b.dataset.base);
    })
  );
  $('#capa-reservas').addEventListener('change', (e) => mapa.verCapa('reservas', e.target.checked));
  $('#capa-zonas').addEventListener('change', (e) => mapa.verCapa('zonas', e.target.checked));
  const notas = {
    bati: 'Profundidad de la bahía de Palma (EMODnet, rejilla de unos 115 m): franjas de 0-5, 5-10, 10-20, 20-30, 30-50, 50-100 y más de 100 m, de claro a oscuro. Orientativa: junto a la orilla puede fallar. En el resto de la isla, cada ficha de zona trae su profundidad medida.',
    posidonia: 'En verde, las praderas de posidonia cartografiadas por el Govern. Suelen ser fondos de sargo, salpa, vaca y calamar. Está protegida: no se puede fondear encima.',
  };
  const mostrarNota = () => {
    const activas = ['posidonia', 'bati'].filter((k) => $(`#capa-${k}`).checked);
    const n = $('#nota-capa');
    n.hidden = !activas.length;
    n.textContent = activas.map((k) => notas[k]).join(' ');
  };
  $('#capa-bati').addEventListener('change', (e) => { mapa.verCapa('bati', e.target.checked); mostrarNota(); });
  $('#capa-posidonia').addEventListener('change', (e) => { mapa.verCapa('posidonia', e.target.checked); mostrarNota(); });
  $('#capa-puertos').addEventListener('change', (e) => mapa.verCapa('puertos', e.target.checked));
  if (!estado.reservas?.features?.length) $('#capa-reservas').closest('label').hidden = true;
}

function abrirFicha(html) {
  const s = $('#sheet');
  $('#sheet-body').innerHTML = html;
  s.hidden = false;
  $('#sheet-body').scrollTop = 0;
  activarSalida($('#sheet-body'));
  $$('#sheet-body [data-ftab]').forEach((b) =>
    b.addEventListener('click', () => {
      estado.fichaTab = b.dataset.ftab;
      $$('#sheet-body [data-ftab]').forEach((x) => {
        const sel = x === b;
        x.setAttribute('aria-selected', String(sel));
        x.setAttribute('aria-pressed', String(sel));
        const p = document.getElementById(x.getAttribute('aria-controls'));
        if (p) p.hidden = !sel;
      });
    })
  );
  $$('#sheet-body [data-fav]').forEach((b) =>
    b.addEventListener('click', () => {
      const fav = alternarFavorito(b.dataset.fav);
      b.setAttribute('aria-pressed', String(fav));
      b.textContent = fav ? '★ En Mis sitios' : '☆ Guardar en Mis sitios';
      toast(fav ? 'Guardado en Mis sitios' : 'Quitado de Mis sitios');
      if (mapaListo) mapa.marcarActivo(estado.zonaActiva, estado.zonas, estadoMarcadores(), abrirZona);
    })
  );
  $$('#sheet-body [data-zona]').forEach((b) => b.addEventListener('click', () => abrirZona(b.dataset.zona)));
  $$('#sheet-body [data-tec-ficha]').forEach((b) =>
    b.addEventListener('click', () => {
      estado.tecnica = b.dataset.tecFicha;
      estado.fichaTab = 'dias';
      const z = zonaPorId(estado.zonaActiva);
      if (mapaListo) mapa.marcarActivo(estado.zonaActiva, estado.zonas, estadoMarcadores(), abrirZona);
      if (z) {
        abrirFicha(renderZona(z, {}));
        document.getElementById('prox-3d')?.scrollIntoView({ block: 'start' });
      }
    })
  );
  $$('#sheet-body [data-apuntar]').forEach((b) =>
    b.addEventListener('click', () => {
      zonaDiario = b.dataset.apuntar;
      ir('diario');
    })
  );
  $$('#sheet-body [data-compartir]').forEach((b) =>
    b.addEventListener('click', () => {
      estado.expZonaPendiente = b.dataset.compartir;
      estado.guiaTab = 'experiencias';
      cerrarFicha();
      ir('guia');
    })
  );
}
function cerrarFicha() {
  $('#sheet').hidden = true;
  estado.zonaActiva = null;
  if (mapaListo) mapa.marcarActivo(null, estado.zonas, estadoMarcadores(), abrirZona);
}
$('#sheet-close').addEventListener('click', cerrarFicha);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#sheet').hidden) cerrarFicha();
});

function abrirZona(id) {
  const z = zonaPorId(id);
  if (!z) return;
  if (vistaDesdeHash() !== 'mapa') ir('mapa');
  if (estado.zonaActiva !== id) estado.fichaTab = 'ahora';
  estado.zonaActiva = id;
  setTimeout(() => {
    if (!mapaListo) iniciarMapa();
    abrirFicha(renderZona(z, {}));
    mapa.marcarActivo(id, estado.zonas, estadoMarcadores(), abrirZona);
    mapa.centrarEn(z.lat, z.lon, 14);
  }, 30);
}
// Desde «Elegir sitio» de la Guía se puede abrir la ficha de una especie.
window.addEventListener('pescabadia:abrir-especie', (ev) => abrirEspecie(ev.detail));
function abrirEspecie(id) {
  especiePendiente = id;
  estado.guiaTab = 'especies';
  ir('guia');
}

// ---------- Jornada ("Pescar aquí") y enlaces a la guía, en Hoy y en la ficha ----------
function repintarTodo() {
  pintar(vistaDesdeHash());
  const z = estado.zonaActiva && !$('#sheet').hidden ? zonaPorId(estado.zonaActiva) : null;
  if (z) abrirFicha(renderZona(z, {}));
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-jornada-empezar], [data-jornada-apuntar], [data-jornada-fin], [data-ir-montajes]');
  if (!b) return;
  if (b.hasAttribute('data-jornada-empezar')) {
    const { anterior } = empezarJornada(b.dataset.jornadaEmpezar);
    toast(anterior ? `Jornada en ${anterior.zonaNombre} terminada. Empieza la nueva: ¡buena pesca!` : 'Jornada empezada. ¡Buena pesca! Si vas solo, comparte tu salida.');
    repintarTodo();
    const salida = document.querySelector('#sheet-body details.salida');
    if (salida) {
      salida.open = true;
      salida.scrollIntoView({ block: 'center' });
    }
  } else if (b.hasAttribute('data-jornada-apuntar')) {
    zonaDiario = b.dataset.jornadaApuntar;
    if (!$('#sheet').hidden) cerrarFicha();
    ir('diario');
  } else if (b.hasAttribute('data-jornada-fin')) {
    const r = terminarJornada();
    if (r) toast(`Jornada terminada: ${duracion(r.fin - r.inicio)} en ${r.zonaNombre}, ${r.capturas} ${r.capturas === 1 ? 'captura' : 'capturas'} apuntadas.`, 5000);
    repintarTodo();
  } else if (b.hasAttribute('data-ir-montajes')) {
    estado.guiaTab = 'montajes';
    if (!$('#sheet').hidden) cerrarFicha();
    ir('guia');
  }
});

// ---------- ¿Puedo pescar aquí? ----------
$('#btn-aqui').addEventListener('click', () => {
  if (!('geolocation' in navigator)) {
    toast('Este navegador no da la ubicación.');
    return;
  }
  const btn = $('#btn-aqui');
  btn.disabled = true;
  const txt = btn.lastChild.textContent;
  btn.lastChild.textContent = ' Buscando tu posición…';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      btn.disabled = false;
      btn.lastChild.textContent = txt;
      const { latitude: lat, longitude: lon, accuracy } = pos.coords;
      mapa.ponerYo(lat, lon, accuracy);
      mapa.centrarEn(lat, lon, 15);
      const res = mapa.comprobarPunto(lat, lon, { reservas: estado.reservas, puertos: estado.normativa?.puertos || [], zonas: estado.zonas });
      abrirFicha(renderAqui(res, { lat, lon, precision: accuracy }));
    },
    (err) => {
      btn.disabled = false;
      btn.lastChild.textContent = txt;
      toast(err.code === 1 ? 'Sin permiso de ubicación. Actívalo en los ajustes del navegador.' : 'No se pudo obtener tu posición. Prueba al aire libre.');
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
  );
});

// ---------- Previsión ----------
async function actualizarTiempo(forzar = false, { silencioso = false } = {}) {
  estado.cargandoTiempo = true;
  if (vistaDesdeHash() === 'hoy') pintar('hoy');
  try {
    estado.tiempo = await cargarTiempo(estado.zonas, { forzar });
    estado.series = construirSeries(estado.tiempo);
    estado.errorTiempo = null;
    if (forzar && !silencioso) toast(estado.tiempo.error ? 'Sin conexión: se muestran los últimos datos guardados' : 'Previsión actualizada');
  } catch (e) {
    estado.errorTiempo = `No se pudo cargar la previsión (${e.message}).`;
  } finally {
    estado.cargandoTiempo = false;
  }
  if (mapaListo) mapa.pintarZonas(estado.zonas, estadoMarcadores(), abrirZona);
  const v = vistaDesdeHash();
  if (v === 'hoy') pintar('hoy');
  if (estado.zonaActiva && !$('#sheet').hidden) {
    const z = zonaPorId(estado.zonaActiva);
    if (z) abrirFicha(renderZona(z, {}));
  }
}

// Avisos de AEMET: se cargan al abrir y cada 15 minutos mientras la app está a la vista.
let ultimaCargaAvisos = 0;
async function actualizarAvisos() {
  ultimaCargaAvisos = Date.now();
  const z = estado.zonaActiva && !$('#sheet').hidden ? zonaPorId(estado.zonaActiva) : null;
  const antes = [htmlAvisosHoy(), z ? htmlAvisosZona(z) : ''];
  await cargarAvisos();
  // Solo se vuelve a pintar si los avisos han cambiado, para no cerrar formularios abiertos.
  if (vistaDesdeHash() === 'hoy' && htmlAvisosHoy() !== antes[0]) pintar('hoy');
  if (z && !$('#sheet').hidden && estado.zonaActiva === z.id && htmlAvisosZona(z) !== antes[1]) abrirFicha(renderZona(z, {}));
}

// Mientras la app está a la vista, renueva la previsión cada 15 minutos.
function refrescoAutomatico() {
  if (document.visibilityState === 'visible' && navigator.onLine && Date.now() - ultimaCargaAvisos > 15 * 60e3) actualizarAvisos();
  if (document.visibilityState === 'visible' && navigator.onLine && estado.tiempo && !estado.cargandoTiempo && Date.now() - estado.tiempo.ts > 15 * 60e3) {
    actualizarTiempo(true, { silencioso: true });
  }
}
setInterval(refrescoAutomatico, 60e3);
document.addEventListener('visibilitychange', refrescoAutomatico);

// ---------- Conexión y modo offline ----------
function estadoRed() {
  $('#estado-red').hidden = navigator.onLine;
}
window.addEventListener('online', () => {
  estadoRed();
  actualizarTiempo();
  actualizarAvisos();
});
window.addEventListener('offline', estadoRed);
estadoRed();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ---------- Inicio ----------
(async function inicio() {
  await cargarDatos();
  mostrar(vistaDesdeHash());
  actualizarTiempo();
  cargarRemotas();
  actualizarAvisos();
  if (!estado.zonas.length) console.info('Pesca Badia: sin zonas cargadas todavía.');
})();

export { esc };
