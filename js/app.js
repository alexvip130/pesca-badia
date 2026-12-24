// Arranque, navegación entre secciones, mapa y ficha deslizable.
import { $, $$, esc, leer, guardar, toast, TECNICAS, TIPOS_ZONA, etiquetaEstadoZona, num } from './ui.js';
import { FILTROS_VACIOS, filtrarZonas, hayFiltros, opcionesFiltros, distanciaKm } from './buscador.js';
import { NOMBRE_TEMA, COLOR_BARRA, temaInicial, siguienteTema } from './tema.js';
import { lugarInicial, lugarPorId } from './lugar.js';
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
let filtros = { ...FILTROS_VACIOS };
let panelListo = false;
let lugarMapa = null; // sitio de Hoy en el que se centró el mapa por última vez

// ---------- Tema ----------
function aplicarTema(t) {
  document.documentElement.setAttribute('data-theme', t);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOR_BARRA[t]);
  const b = $('#btn-tema');
  if (b) {
    b.title = `Tema: ${NOMBRE_TEMA[t]}`;
    b.setAttribute('aria-label', `Cambiar tema (ahora ${NOMBRE_TEMA[t]})`);
  }
}
let tema = temaInicial(leer('pescabadia.tema', null));
// Sitio de Hoy guardado en el móvil (por defecto, la bahía de Palma).
estado.lugar = lugarInicial(leer('pescabadia.lugar', null));
aplicarTema(tema);
$('#btn-tema')?.addEventListener('click', () => {
  tema = siguienteTema(tema);
  aplicarTema(tema);
  guardar('pescabadia.tema', tema);
  toast(`Tema ${NOMBRE_TEMA[tema]}`);
});

// ---------- Navegación ----------
function vistaDesdeHash() {
  const h = location.hash.replace('#', '').split('/')[0];
  return VISTAS.includes(h) ? h : 'hoy';
}
/** Enlace compartible de una zona: #mapa/<id>. */
function zonaDesdeHash() {
  const partes = location.hash.replace('#', '').split('/');
  if (partes[0] !== 'mapa' || !partes[1]) return null;
  try {
    return decodeURIComponent(partes[1]);
  } catch {
    return partes[1]; // enlace mal copiado: no existirá esa zona, pero la app arranca
  }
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
    // Si en Hoy se ha elegido otra parte de la isla, el mapa se abre allí.
    if (mapaListo && lugarMapa !== estado.lugar && !zonaDesdeHash()) {
      const l = lugarPorId(estado.lugar);
      mapa.centrarEn(l.lat, l.lon, 11);
    }
    lugarMapa = estado.lugar;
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
window.addEventListener('hashchange', () => {
  mostrar(vistaDesdeHash());
  const id = zonaDesdeHash();
  if (id && estado.zonas.length && estado.zonaActiva !== id) abrirZona(id);
});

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
    if (z && s && s.length) out[z.id] = estadoNotaZona(z, s, indiceAhora(s), estado.tecnica, Date.now());
  });
  return out;
}
const zonasFiltradas = () => filtrarZonas(estado.zonas, filtros);
/** Marcadores a pintar: los resultados de los filtros, más la zona abierta aunque quede fuera. */
function zonasParaMapa() {
  const lista = zonasFiltradas();
  const activa = estado.zonaActiva && zonaPorId(estado.zonaActiva);
  return activa && !lista.some((z) => z.id === activa.id) ? [...lista, activa] : lista;
}
const repintarMarcadores = () => {
  if (mapaListo) mapa.pintarZonas(zonasParaMapa(), estadoMarcadores(), abrirZona);
  pintarListaZonas();
};

// ---------- Buscador, filtros y lista del mapa ----------
function pintarListaZonas() {
  const lista = $('#lista-zonas');
  if (!lista) return;
  const resultados = zonasFiltradas();
  $('#cuenta-zonas').textContent = `${resultados.length} de ${estado.zonas.length} zonas`;
  $('#btn-limpiar-filtros').hidden = !hayFiltros(filtros);
  if (!resultados.length) {
    lista.innerHTML = '<li class="vacio">Ninguna zona pasa estos filtros. Prueba a quitar alguno o a buscar otro municipio.</li>';
    return;
  }
  lista.innerHTML = resultados
    .map((z) => {
      const estadoZona = etiquetaEstadoZona(z);
      const dist = filtros.posicion ? ` · a ${num(distanciaKm(filtros.posicion.lat, filtros.posicion.lon, z.lat, z.lon), 1)} km` : '';
      return `<li><button type="button" data-zona-lista="${esc(z.id)}"><span class="lz-nombre">${esc(z.nombre)}</span><span class="lz-detalle">${esc(z.municipio || '')} · ${esc(TIPOS_ZONA[z.tipo] || z.tipo || '')}${estadoZona ? ` · ${esc(estadoZona)}` : ''}${dist}</span></button></li>`;
    })
    .join('');
  $$('#lista-zonas [data-zona-lista]').forEach((b) => b.addEventListener('click', () => abrirZona(b.dataset.zonaLista)));
}
function aplicarFiltros() {
  filtros = {
    ...filtros,
    texto: $('#buscar-zona').value,
    tecnica: $('#f-tecnica').value,
    municipio: $('#f-municipio').value,
    tipo: $('#f-tipo').value,
    especie: $('#f-especie').value,
    nivel: $('#f-nivel').value,
    legalAhora: $('#f-legal').checked,
    accesoDocumentado: $('#f-acceso').checked,
    distanciaMaxKm: Number($('#f-distancia').value) || 0,
  };
  repintarMarcadores();
}
function iniciarPanelMapa() {
  if (panelListo || !estado.zonas.length) return;
  panelListo = true;
  const op = opcionesFiltros(estado.zonas);
  const rellenar = (id, valores, etiqueta) => {
    $(id).innerHTML += valores.map((v) => `<option value="${esc(v)}">${esc(etiqueta(v))}</option>`).join('');
  };
  rellenar('#f-tecnica', op.tecnicas, (v) => TECNICAS[v] || v);
  rellenar('#f-municipio', op.municipios, (v) => v);
  rellenar('#f-tipo', op.tipos, (v) => TIPOS_ZONA[v] || v);
  rellenar('#f-especie', op.especies, (v) => v.charAt(0).toUpperCase() + v.slice(1));
  const desplegar = (abrir) => {
    $('#filtros-mapa').hidden = !abrir;
    $('#btn-filtros').setAttribute('aria-expanded', String(abrir));
    if (abrir) verCapas(false);
  };
  // En el móvil solo cabe un panel abierto: capas o filtros.
  const verCapas = (abrir) => {
    $('#capas-mapa').hidden = !abrir;
    $('#btn-capas').setAttribute('aria-expanded', String(abrir));
  };
  $('#btn-capas').addEventListener('click', () => {
    const abrir = $('#capas-mapa').hidden;
    if (abrir) desplegar(false);
    verCapas(abrir);
  });
  $('#btn-filtros').addEventListener('click', () => desplegar($('#filtros-mapa').hidden));
  if (window.innerWidth >= 900) desplegar(true);
  $('#buscar-zona').addEventListener('input', () => {
    if ($('#filtros-mapa').hidden && $('#buscar-zona').value.trim()) desplegar(true);
    aplicarFiltros();
  });
  ['#f-tecnica', '#f-municipio', '#f-tipo', '#f-especie', '#f-nivel', '#f-distancia', '#f-legal', '#f-acceso'].forEach((id) =>
    $(id).addEventListener('change', aplicarFiltros)
  );
  $('#btn-encuadrar').addEventListener('click', () => mapa.encuadrar(zonasFiltradas()));
  $('#btn-limpiar-filtros').addEventListener('click', () => {
    filtros = { ...FILTROS_VACIOS };
    $('#buscar-zona').value = '';
    ['#f-tecnica', '#f-municipio', '#f-tipo', '#f-especie', '#f-nivel', '#f-distancia'].forEach((id) => ($(id).value = id === '#f-distancia' ? '0' : ''));
    $('#f-legal').checked = false;
    $('#f-acceso').checked = false;
    $('#nota-distancia').textContent = 'La distancia necesita tu ubicación; si no la compartes, elige municipio.';
    repintarMarcadores();
  });
  $('#btn-cerca').addEventListener('click', () => {
    if (!('geolocation' in navigator)) {
      toast('Este navegador no da la ubicación. Elige municipio en los filtros.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        filtros.posicion = { lat: pos.coords.latitude, lon: pos.coords.longitude };
        mapa.ponerYo(filtros.posicion.lat, filtros.posicion.lon, pos.coords.accuracy);
        $('#nota-distancia').textContent = 'Lista ordenada por cercanía. Tu ubicación se usa solo en el móvil y no se guarda.';
        aplicarFiltros();
      },
      () => {
        toast('Sin permiso de ubicación. Elige municipio en los filtros.');
        $('#nota-distancia').textContent = 'Sin ubicación no hay distancia: elige municipio en los filtros.';
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  });
  pintarListaZonas();
}
function iniciarMapa() {
  const l = lugarPorId(estado.lugar);
  lugarMapa = estado.lugar;
  const m = mapa.iniciarMapa($('#mapa'), { centro: [l.lat, l.lon], reservas: estado.reservas, exclusion: estado.exclusion, puertos: estado.normativa?.puertos || [], alElegirZona: (id) => (id ? abrirZona(id) : cerrarFicha()) });
  if (!m) return;
  mapaListo = true;
  iniciarPanelMapa();
  mapa.pintarZonas(zonasParaMapa(), estadoMarcadores(), abrirZona);
  $$('[data-base]').forEach((b) =>
    b.addEventListener('click', () => {
      $$('[data-base]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      mapa.cambiarFondo(b.dataset.base);
    })
  );
  $('#capa-reservas').addEventListener('change', (e) => {
    mapa.verCapa('reservas', e.target.checked);
    mapa.verCapa('exclusion', e.target.checked);
  });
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
  if (!estado.reservas?.features?.length && !estado.exclusion) $('#capa-reservas').closest('label').hidden = true;
}

let focoAntes = null; // lo que tenía el foco al abrir la ficha, para devolvérselo al cerrarla
function abrirFicha(html) {
  const s = $('#sheet');
  const estabaCerrada = s.hidden;
  $('#sheet-body').innerHTML = html;
  s.hidden = false;
  $('#sheet-body').scrollTop = 0;
  // Al abrirse, el foco entra en la ficha (teclado y lector de pantalla); al refrescarla no se mueve.
  if (estabaCerrada) {
    focoAntes = document.activeElement;
    s.focus({ preventScroll: true });
  }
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
      if (mapaListo) mapa.marcarActivo(estado.zonaActiva, zonasParaMapa(), estadoMarcadores(), abrirZona);
    })
  );
  $$('#sheet-body [data-zona]').forEach((b) => b.addEventListener('click', () => abrirZona(b.dataset.zona)));
  // Técnicas de la cabecera: cambian la nota sin moverse de la pestaña.
  $$('#sheet-body [data-tec-aqui]').forEach((b) =>
    b.addEventListener('click', () => {
      estado.tecnica = b.dataset.tecAqui;
      const z = zonaPorId(estado.zonaActiva);
      if (mapaListo) mapa.marcarActivo(estado.zonaActiva, zonasParaMapa(), estadoMarcadores(), abrirZona);
      if (!z) return;
      abrirFicha(renderZona(z, {}));
      $(`#sheet-body [data-tec-aqui="${estado.tecnica}"]`)?.focus();
    })
  );
  $$('#sheet-body [data-tec-ficha]').forEach((b) =>
    b.addEventListener('click', () => {
      estado.tecnica = b.dataset.tecFicha;
      estado.fichaTab = 'dias';
      const z = zonaPorId(estado.zonaActiva);
      if (mapaListo) mapa.marcarActivo(estado.zonaActiva, zonasParaMapa(), estadoMarcadores(), abrirZona);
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
  const teniaFoco = $('#sheet').contains(document.activeElement);
  $('#sheet').hidden = true;
  // Si se abrió desde otra pantalla (Hoy), ese botón ya no se ve: el foco va al mapa.
  if (teniaFoco) (focoAntes?.offsetParent ? focoAntes : $('#mapa'))?.focus({ preventScroll: true });
  focoAntes = null;
  estado.zonaActiva = null;
  if (location.hash.startsWith('#mapa/')) history.replaceState(null, '', '#mapa');
  if (mapaListo) mapa.marcarActivo(null, zonasParaMapa(), estadoMarcadores(), abrirZona);
}
$('#sheet-close').addEventListener('click', cerrarFicha);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#sheet').hidden) cerrarFicha();
});

function abrirZona(id) {
  const z = zonaPorId(id);
  if (!z) {
    if (estado.zonas.length) toast('Esa zona ya no está en la app. Búscala por su nombre en el mapa.');
    return;
  }
  if (vistaDesdeHash() !== 'mapa') ir('mapa');
  if (estado.zonaActiva !== id) estado.fichaTab = 'ahora';
  // En el móvil la ficha tapa el mapa: los paneles abiertos por encima estorban.
  if (window.innerWidth < 900) {
    for (const [panel, boton] of [['#capas-mapa', '#btn-capas'], ['#filtros-mapa', '#btn-filtros']]) {
      $(panel).hidden = true;
      $(boton).setAttribute('aria-expanded', 'false');
    }
  }
  estado.zonaActiva = id;
  history.replaceState(null, '', `#mapa/${encodeURIComponent(id)}`);
  setTimeout(() => {
    if (!mapaListo) iniciarMapa();
    abrirFicha(renderZona(z, {}));
    mapa.marcarActivo(id, zonasParaMapa(), estadoMarcadores(), abrirZona);
    mapa.centrarEn(z.lat, z.lon, 14, { conFicha: true });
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
  const b = ev.target.closest('[data-jornada-empezar], [data-jornada-apuntar], [data-jornada-fin], [data-ir-montajes], [data-copiar-enlace]');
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
  } else if (b.hasAttribute('data-copiar-enlace')) {
    const url = `${location.origin}${location.pathname}#mapa/${encodeURIComponent(b.dataset.copiarEnlace)}`;
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(() => toast('Enlace de la zona copiado'), () => toast(url, 6000));
    else toast(url, 6000);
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
      mapa.centrarEn(lat, lon, 15, { conFicha: true });
      const res = mapa.comprobarPunto(lat, lon, { reservas: estado.reservas, exclusion: estado.exclusion, puertos: estado.normativa?.puertos || [], zonas: estado.zonas });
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
    estado.errorTiempo = /429/.test(e.message)
      ? 'El servicio del tiempo ha recibido demasiadas consultas desde esta conexión. Espera un rato y pulsa Actualizar.'
      : 'No se pudo cargar la previsión. Comprueba la conexión y vuelve a intentarlo.';
  } finally {
    estado.cargandoTiempo = false;
  }
  if (mapaListo) mapa.pintarZonas(zonasParaMapa(), estadoMarcadores(), abrirZona);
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
  try { sessionStorage.removeItem('pescabadia.reintento'); } catch { /* sin almacenamiento */ }
  window.pescaBadiaLista = true; // lo mira el aviso de «no ha terminado de cargar» de index.html
  document.getElementById('sin-arranque')?.remove();
  const zonaEnlace = zonaDesdeHash();
  if (zonaEnlace) abrirZona(zonaEnlace);
  actualizarTiempo();
  cargarRemotas();
  actualizarAvisos();
  if (!estado.zonas.length) console.info('Pesca Badia: sin zonas cargadas todavía.');
})();

export { esc };
