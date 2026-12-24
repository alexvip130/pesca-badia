// Vistas: Hoy, ficha de zona, comprobación GPS, Normas y Diario.
import { estado, tallaDe, especiePorNombre, zonaPorId, tallaPorNombre, tallaAplicable, vedasActivas, lugarActual, serieLugar } from './estado.js';
import { tarjetaExperiencia } from './ui.js';
import { todasExperiencias, envioDisponible } from './experiencias.js';
import { htmlAvisosHoy, htmlAvisosZona } from './avisos.js';
import { formularioSalida, activarSalida } from './compartir.js';
import { htmlResumen, htmlPlan, notaHtml, notaTexto, listaFactores, AYUDA_NOTA, mejorRato } from './resumen.js';
import { htmlJornada, jornadaActiva } from './jornada.js';
import { htmlPortada, avisoTormenta, textoSinZonas } from './portada.js';
import { htmlAsistente } from './asistente.js';
import { indiceHoraElegida, tituloHora, htmlTiraHoras, htmlMetricas } from './horas.js';
import { olaEnPuesto, estadoAgua } from './estimaciones.js';
import { esFavorito } from './favoritos.js';
import { esc, num, hora, horaCorta, fechaLarga, fechaCorta, enlace, badge, TECNICAS, TIPOS_ZONA, MESES_LARGOS, mesActual, mesDiaMadrid, plano, safeUrl, AVISOS, restriccionAhora, enTemporada, guardar, esRecomendable, legalidadAhora, etiquetaEstadoZona, estadoVerificacion } from './ui.js';
import { rumbo, indiceAhora, evaluar, TEXTO_SEMAFORO, TEXTO_EXPOSICION } from './tiempo.js';
import { distanciaKm, LUGARES, RADIO_KM, cercaDeLugar } from './lugar.js';
import { sol, luna, iconoLuna } from './astro.js';
import * as diario from './diario.js';
import { tablaPuntuaciones, mejoresZonas, zonasCandidatas, HORAS_VISIBLES, puntuar, claseNota, esHoraDorada } from './puntuacion.js';
import { cargarFoto, montarMedidor, pesoEstimado, identificar, iaDisponible } from './captura.js';

const TECNICAS_HOY = ['spinning', 'lrf', 'corcho', 'eging', 'surfcasting', 'fondo'];
/** Una línea por técnica, para quien no conoce los nombres. */
const AYUDA_TECNICA = {
  spinning: 'Lanzar y recoger señuelos que imitan peces.',
  lrf: 'Señuelos muy pequeños con caña ligera, entre rocas.',
  corcho: 'Cebo natural colgado de un flotador, cerca de la roca.',
  eging: 'Calamar y sepia con potera (jibionera).',
  surfcasting: 'Lances largos desde la playa, con el cebo en el fondo.',
  fondo: 'Cebo en el fondo con plomo, desde roca o escollera.',
};

// ---------- Utilidades de previsión ----------
function serieZona(id) {
  if (!estado.series || !estado.tiempo) return null;
  const i = estado.tiempo.puntos.findIndex((p) => p.id === id);
  return i >= 0 ? estado.series[i] : null;
}
function instanteMomento() {
  const ahora = new Date();
  const { lat, lon } = lugarActual();
  if (estado.momento === 'atardecer') {
    const s = sol(ahora, lat, lon);
    if (s && s.puesta > ahora) return s.puesta.getTime() - 30 * 60000;
    const man = sol(new Date(ahora.getTime() + 864e5), lat, lon);
    return man ? man.puesta.getTime() - 30 * 60000 : ahora.getTime();
  }
  if (estado.momento === 'amanecer') {
    const s = sol(new Date(ahora.getTime() + 864e5), lat, lon);
    return s ? s.salida.getTime() : ahora.getTime() + 864e5;
  }
  return ahora.getTime();
}
export function evaluacionesActuales() {
  const t = instanteMomento();
  const out = {};
  for (const z of estado.zonas) {
    const s = serieZona(z.id);
    if (!s) continue;
    const h = s[indiceAhora(s, t)];
    out[z.id] = { h, ...evaluar(z, h, estado.tecnica) };
  }
  return out;
}
function textoCondicion(h, exp) {
  const r = rumbo(h.dir);
  const partes = [];
  if (r && h.viento != null) partes.push(`${r.nombre} ${num(h.viento)} kn${exp ? ' ' + (exp === 'mar' ? 'de cara' : exp === 'tierra' ? 'de tierra' : 'lateral') : ''}`);
  if (h.ola != null) partes.push(`ola ${num(h.ola, 1)} m${h.olaAprox ? ' (bahía)' : ''}`);
  if (h.racha != null && h.racha >= 18) partes.push(`rachas ${num(h.racha)} kn`);
  return partes.join(' · ');
}

// ---------- HOY ----------
export function renderHoy(el, { alRecargar, alAbrirZona, alAbrirEspecie, alRefrescar, alTecnica }) {
  const ahora = new Date();
  const fecha = fechaLarga(ahora);
  const lugar = lugarActual();
  const s0 = serieLugar();
  let html = `<div class="wrap">
    <div class="stack" style="gap:8px">
      <div class="hoy-cab">
        <select id="sel-lugar" class="sel-lugar" aria-label="Parte de Mallorca">${LUGARES.map((l) => `<option value="${esc(l.id)}" ${l.id === lugar.id ? 'selected' : ''}>${esc(l.nombre)}</option>`).join('')}</select>
        <button class="icon-btn btn-recargar" type="button" data-accion="recargar" aria-label="${estado.cargandoTiempo ? 'Cargando la previsión' : 'Actualizar la previsión'}" title="Actualizar la previsión" aria-busy="${Boolean(estado.cargandoTiempo)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      </div>
      <h2>${esc(fecha.charAt(0).toUpperCase() + fecha.slice(1))}</h2>
    </div>
    <div class="stack" style="gap:6px">
    <div class="seg seg-scroll" role="group" aria-label="Técnica">
      ${TECNICAS_HOY.map((t) => `<button type="button" data-tecnica="${t}" aria-pressed="${estado.tecnica === t}">${TECNICAS[t]}</button>`).join('')}
    </div>
    ${AYUDA_TECNICA[estado.tecnica] ? `<p class="muted small" id="ayuda-tecnica">${AYUDA_TECNICA[estado.tecnica]}</p>` : ''}
    </div>
    ${htmlJornada()}
    ${htmlAvisosHoy()}
    ${(() => { const vs = vedasActivas(); return vs.length ? `<div class="callout c-info"><strong>Vedas activas hoy</strong><span>${vs.map((x) => esc(x.especie)).join(' · ')}</span><a class="small" href="#normas">Ver normas y fechas</a></div>` : ''; })()}
    ${avisoTormenta(s0)}`;

  if (!s0) {
    if (estado.cargandoTiempo) html += `<div class="vacio">Cargando la previsión de viento y mar…</div>`;
    else
      html += `<div class="callout c-warn"><strong>Sin previsión</strong><span>${esc(estado.errorTiempo || 'No se pudo cargar la previsión. Comprueba la conexión y vuelve a intentarlo.')}</span><button class="btn" type="button" data-accion="recargar">Actualizar</button></div>`;
  } else html += htmlPortada() + htmlAsistente();

  // Lo demás, plegado: no se borra nada, pero no satura la portada.
  html += `<details class="mas-detalle" ${estado.masDetalle ? 'open' : ''}><summary>Previsión por horas, sol y luna, y más zonas</summary><div class="stack mas-detalle-cuerpo">`;
  if (s0) {
    const k = indiceAhora(s0);
    const i = indiceHoraElegida(s0, k, estado.horaSel);
    const actualizado = new Date(estado.tiempo.ts);
    html += `<p class="muted small">Previsión de Open-Meteo para un punto en el mar de ${esc(lugar.nombre)} · actualizada a las ${hora(actualizado)}${estado.tiempo.desdeCache && estado.tiempo.error ? ' · sin conexión, datos guardados' : ''}. La ola sale de una celda de mar de unos 9 km: dentro de una bahía cerrada suele ser menor.</p>
    <section class="stack" id="proximas-horas">
      <div class="section-head"><h3>Próximas horas</h3><span class="muted small">Toca una hora para ver su tiempo</span></div>
      <div class="hourly" role="group" aria-label="Elige una hora">${htmlTiraHoras(s0, k, i)}</div>
      <span class="eyebrow" id="titulo-hora" aria-live="polite">${esc(tituloHora(s0, i, k))}</span>
      <div id="metricas-hora">${htmlMetricas(s0, i)}</div>
      <p class="muted small leyenda-marcas"><span class="marca bien"></span> bien <span class="marca regular"></span> regular <span class="marca mal"></span> mal para ${esc(TECNICAS[estado.tecnica])} (viento, ola y lluvia). El agua y la presión no llevan color: no hay una regla fiable.</p>
    </section>`;
  }

  html += seccionCerca();
  html += formularioSalida();

  // Sol y luna
  const so = sol(ahora, lugar.lat, lugar.lon);
  const lu = luna(ahora, lugar.lat, lugar.lon);
  if (so || lu) {
    html += `<section class="card">
      <h3>Sol y luna</h3>
      <div class="row" style="gap:18px;align-items:flex-start">
        ${so ? `<dl class="facts" style="flex:1 1 220px">
          <dt>Primera luz</dt><dd class="tabular">${hora(so.alba)}</dd>
          <dt>Salida del sol</dt><dd class="tabular">${hora(so.salida)}</dd>
          <dt>Puesta del sol</dt><dd class="tabular">${hora(so.puesta)}</dd>
          <dt>Última luz</dt><dd class="tabular">${hora(so.anochecer)}</dd>
        </dl>` : ''}
        ${lu ? `<div class="row" style="flex:1 1 220px;align-items:center;gap:12px">
          ${iconoLuna(lu.fase, 56)}
          <div class="stack" style="gap:2px">
            <strong>${esc(lu.nombre)}</strong>
            <span class="muted small">${num(lu.fraccion * 100)} % iluminada</span>
            <span class="muted small">Sale ${hora(lu.salida)} · se pone ${hora(lu.puesta)}</span>
          </div>
        </div>` : ''}
      </div>
      <p class="muted small">Amanecer y atardecer son las horas más citadas por los pescadores para spinning. Las tablas solunares (pescar según la luna) son creencia popular: los estudios no las respaldan.</p>
    </section>`;
  }

  // Puntuación por horas
  html += `<section class="stack" id="puntuacion">
    <div class="section-head"><h3>¿Cuándo voy?</h3><span class="muted small">Nota de 0 a 10 por hora · ${esc(TECNICAS[estado.tecnica])}</span></div>
    ${seccionPuntuacion()}
  </section>`;

  // ¿Dónde pesco hoy?
  html += `<section class="stack" id="donde">
    <div class="section-head"><h3>¿Dónde pesco?</h3><span class="muted small">Con la técnica elegida arriba</span></div>
    <div class="seg" role="group" aria-label="Momento">
      ${[['ahora', 'Ahora'], ['atardecer', 'Al atardecer'], ['amanecer', 'Mañana al amanecer']].map(([v, t]) => `<button type="button" data-momento="${v}" aria-pressed="${estado.momento === v}">${t}</button>`).join('')}
    </div>`;
  if (!estado.zonas.length) {
    html += `<div class="vacio">Todavía no hay zonas cargadas.</div>`;
  } else if (!estado.series) {
    html += `<div class="vacio">Hace falta la previsión para ordenar las zonas.</div>`;
  } else {
    const ev = evaluacionesActuales();
    const cuando = new Date(instanteMomento());
    const cerca = estado.zonas.filter((z) => cercaDeLugar(z, lugar));
    const orden = cerca
      .filter((z) => ev[z.id] && esRecomendable(z))
      .map((z) => {
        const serie = serieZona(z.id);
        return { z, e: ev[z.id], r: restriccionAhora(z, cuando), p: serie ? puntuar(z, serie, indiceAhora(serie, cuando.getTime()), estado.tecnica, cuando.getTime()) : null };
      })
      .filter(({ r, p }) => !(r && r.nivel === 'rojo') && !(p && p.bloqueo))
      .sort((a, b) => (b.e.tieneTecnica - a.e.tieneTecnica) || (b.p?.total || 0) - (a.p?.total || 0) || (b.p?.desempate || 0) - (a.p?.desempate || 0) || a.z.nombre.localeCompare(b.z.nombre, 'es'));
    const excluidas = cerca.filter((z) => !esRecomendable(z)).length;
    const visibles = orden.slice(0, 10);
    html += `<ol class="ranking">
      ${visibles
        .map(({ z, e, r, p: nota }, i) => `<li><button type="button" class="rank-item" data-zona="${esc(z.id)}">
          <span class="rank-n">${i + 1}</span>
          <span class="rank-name">${esc(z.nombre)} <span class="muted small">· ${esc(z.municipio || '')}</span></span>
          <span class="pill s-${e.semaforo}">${esc(TEXTO_SEMAFORO[e.semaforo])}</span>
          ${notaHtml(nota)}
          <span class="rank-why">${esc(textoCondicion(e.h, e.exp))}${e.tieneTecnica ? '' : ' · técnica poco habitual aquí'}${r ? `<br><strong style="color:var(--${r.nivel === 'rojo' ? 'bad' : 'warn'}-txt)">${esc(r.texto)}</strong>` : ''}</span>
        </button></li>`)
        .join('')}
    </ol>
    <p class="muted small">Zonas a ${RADIO_KM} km o menos de ${esc(lugar.nombre)}. ${AYUDA_NOTA} A igual nota desempata el encaje fino de olas y viento. Mira siempre el mar antes de ponerte en la roca.${excluidas ? ` No se incluyen ${excluidas} zonas prohibidas, sin datos, sin contrastar o junto a un puerto, ni las que a esa hora no son legales.` : ''}</p>`;
  }
  html += `</section>`;

  // Qué entra este mes
  const mes = mesActual();
  const delMes = estado.especies.filter((e) => Array.isArray(e.meses) && e.meses.includes(mes));
  html += `<section class="stack">
    <h3>Qué entra en ${esc(MESES_LARGOS[mes - 1])}</h3>
    ${delMes.length
      ? `<div class="row">${delMes.map((e) => `<button type="button" class="chip" data-especie="${esc(e.id)}">${esc(e.nombre)}</button>`).join('')}</div>
         <p class="muted small">Según pescadores y guías de especies. Toca una para ver su ficha.</p>`
      : `<div class="vacio">Todavía no hay especies cargadas.</div>`}
  </section>`;

  html += `</div></details>`;
  html += `<p class="muted small">Datos orientativos: mira siempre el mar antes de ponerte en la roca.</p>
  <details class="disclaimer"><summary>Sobre los datos de la app</summary><p>Pesca Badia: app personal sin ánimo comercial. Datos de zonas revisados el ${esc(estado.meta?.zonas || '—')}; la información de pesca procede de pescadores y webs citadas en cada ficha y no está comprobada sobre el terreno. Datos meteorológicos de <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0)${estado.tiempo ? `, previsión actualizada a las ${hora(new Date(estado.tiempo.ts))}` : ''}. Son modelos, no medidas de una boya: pueden fallar, sobre todo con tormentas de verano. La marea aquí es pequeña (10 a 30 cm) y la app no la usa. ${AYUDA_NOTA} Los semáforos y el orden de zonas son criterios propios de la app, no oficiales.</p></details></div>`;
  const scrolls = ['.hourly', '.seg-scroll'].map((sel) => [sel, el.querySelector(sel)?.scrollLeft || 0]);
  el.innerHTML = html;
  for (const [sel, x] of scrolls) if (x) { const n = el.querySelector(sel); if (n) n.scrollLeft = x; }
  activarSalida(el);

  el.querySelectorAll('[data-accion="recargar"]').forEach((b) => b.addEventListener('click', alRecargar));
  el.querySelector('#asistente')?.addEventListener('toggle', (ev) => {
    asis().abierto = ev.target.open;
  });
  el.querySelector('.mas-detalle')?.addEventListener('toggle', (ev) => {
    estado.masDetalle = ev.target.open;
  });
  const repintar = (ancla) => {
    renderHoy(el, { alRecargar, alAbrirZona, alAbrirEspecie, alRefrescar, alTecnica });
    if (ancla) document.getElementById(ancla)?.scrollIntoView({ block: 'start' });
  };
  el.querySelectorAll('[data-tecnica]').forEach((b) =>
    b.addEventListener('click', () => {
      estado.tecnica = b.dataset.tecnica;
      estado.celdaSel = null;
      repintar();
      alTecnica?.();
    })
  );
  el.querySelector('#sel-lugar')?.addEventListener('change', (ev) => {
    estado.lugar = ev.target.value;
    guardar('pescabadia.lugar', estado.lugar);
    estado.celdaSel = null;
    repintar();
    el.querySelector('#sel-lugar')?.focus();
  });
  el.querySelector('#sel-zona-puntos')?.addEventListener('change', (ev) => {
    estado.zonaPuntos = ev.target.value;
    estado.celdaSel = null;
    repintar('puntuacion');
  });
  el.querySelectorAll('[data-celda]').forEach((b) =>
    b.addEventListener('click', () => {
      estado.celdaSel = Number(b.dataset.celda);
      repintar('detalle-hora');
    })
  );
  el.querySelectorAll('[data-hora]').forEach((b) =>
    b.addEventListener('click', () => {
      const s = serieLugar();
      if (!s) return;
      const k = indiceAhora(s);
      const t = Number(b.dataset.hora);
      estado.horaSel = t === s[k].t ? null : t;
      const i = indiceHoraElegida(s, k, estado.horaSel);
      el.querySelector('#metricas-hora').innerHTML = htmlMetricas(s, i);
      el.querySelector('#titulo-hora').textContent = tituloHora(s, i, k);
      el.querySelectorAll('[data-hora]').forEach((x) => x.setAttribute('aria-pressed', String(Number(x.dataset.hora) === s[i].t)));
    })
  );
  const asis = () => estado.asistente || (estado.asistente = { origenTipo: 'isla', municipio: '', tiempo: 'medio', hecho: false, posicion: null, error: null });
  el.querySelectorAll('[data-asis-origen]').forEach((b) =>
    b.addEventListener('click', () => {
      const a = asis();
      a.origenTipo = b.dataset.asisOrigen;
      a.error = null;
      if (a.origenTipo !== 'posicion' || a.posicion) return repintar('asistente');
      if (!('geolocation' in navigator)) {
        a.error = 'Este navegador no da la ubicación: elige un municipio.';
        a.origenTipo = 'municipio';
        return repintar('asistente');
      }
      b.disabled = true;
      b.textContent = 'Buscando…';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          a.posicion = { lat: pos.coords.latitude, lon: pos.coords.longitude };
          estado.cerca = { ...a.posicion, precision: pos.coords.accuracy, ts: Date.now() };
          repintar('asistente');
        },
        () => {
          a.error = 'Sin permiso de ubicación: elige un municipio.';
          a.origenTipo = 'municipio';
          repintar('asistente');
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
      );
    })
  );
  el.querySelector('#asis-municipio')?.addEventListener('change', (ev) => {
    asis().municipio = ev.target.value;
  });
  el.querySelectorAll('[data-asis-tiempo]').forEach((b) =>
    b.addEventListener('click', () => {
      asis().tiempo = b.dataset.asisTiempo;
      repintar('asistente');
    })
  );
  el.querySelector('[data-asis-ver]')?.addEventListener('click', () => {
    const a = asis();
    if (a.origenTipo === 'municipio' && !a.municipio) {
      a.error = 'Elige primero el municipio desde el que sales.';
    } else {
      a.error = null;
      a.hecho = true;
    }
    repintar('asistente');
  });
  el.querySelectorAll('[data-momento]').forEach((b) =>
    b.addEventListener('click', () => {
      estado.momento = b.dataset.momento;
      repintar('donde');
    })
  );
  el.querySelectorAll('[data-zona]').forEach((b) => b.addEventListener('click', () => alAbrirZona(b.dataset.zona)));
  el.querySelectorAll('[data-cerca]').forEach((b) =>
    b.addEventListener('click', () => {
      if (!('geolocation' in navigator)) {
        estado.cerca = { error: 'Este navegador no da la ubicación.' };
        repintar('cerca');
        return;
      }
      b.disabled = true;
      b.textContent = 'Buscando tu posición…';
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          estado.cerca = { lat: pos.coords.latitude, lon: pos.coords.longitude, precision: pos.coords.accuracy, ts: Date.now() };
          if (alRefrescar && (!estado.tiempo || Date.now() - estado.tiempo.ts > 15 * 60e3)) await alRefrescar();
          repintar('cerca');
        },
        (err) => {
          estado.cerca = { error: err.code === 1 ? 'Sin permiso de ubicación. Actívalo en los ajustes del navegador.' : 'No se pudo obtener tu posición. Prueba al aire libre.' };
          repintar('cerca');
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
      );
    })
  );
  el.querySelectorAll('[data-especie]').forEach((b) => b.addEventListener('click', () => alAbrirEspecie(b.dataset.especie)));
}

// ---------- CERCA DE TI ----------
/** Tarjeta con las condiciones de ahora de una zona (Cerca de ti y Mis sitios). `sub` ya va escapado. */
function tarjetaAhora(z, sub) {
  const serie = serieZona(z.id);
  if (!serie) return '';
  const k = indiceAhora(serie);
  const h = serie[k];
  const p = puntuar(z, serie, k, estado.tecnica, Date.now());
  const restriccion = restriccionAhora(z);
  let mejor = null;
  for (let kk = k + 1; kk <= Math.min(serie.length - 1, k + 12); kk++) {
    const q = puntuar(z, serie, kk, estado.tecnica);
    if (!q.bloqueo && mejorRato(q, serie[kk].t, mejor && { total: mejor.q.total, t: mejor.t })) mejor = { q, t: serie[kk].t };
  }
  const r = rumbo(h.dir);
  const prohibido = z.aviso === 'prohibido';
  return `<li class="card cerca-item">
    <div class="entry"><div class="stack" style="gap:2px"><strong>${esc(z.nombre)}</strong>
      <span class="muted small">${sub}</span></div>
      ${notaHtml(p, prohibido || Boolean(p.bloqueo))}</div>
    <div class="row"><span class="pill s-${p.semaforo}">${esc(TEXTO_SEMAFORO[p.semaforo])}</span>${prohibido ? '<span class="pill s-rojo">Prohibido pescar</span>' : ''}</div>
    ${restriccion && !prohibido ? `<span class="small" style="color:var(--${restriccion.nivel === 'rojo' ? 'bad' : 'warn'}-txt);font-weight:700">${esc(restriccion.texto)}</span>` : ''}
    ${z.aviso === 'puerto' ? '<span class="small" style="color:var(--warn-txt);font-weight:700">Junto a un puerto: dentro de la instalación no se puede pescar.</span>' : ''}
    ${z.aviso === 'reserva' ? '<span class="small" style="color:var(--warn-txt);font-weight:700">Reserva marina: mira sus normas en la ficha.</span>' : ''}
    ${z.sin_datos_pesca ? '<span class="small muted">Sin datos de pesca: solo el estado del mar.</span>' : ''}
    ${p.precaucion && !prohibido ? `<span class="small" style="color:var(--warn-txt);font-weight:700">${esc(p.precaucion)}</span>` : ''}
    ${p.etiquetas.length && !prohibido ? `<span class="small muted">${esc(p.etiquetas.join(' · '))}</span>` : ''}
    <span class="small">${r ? `${esc(r.nombre)} ${num(h.viento)} kn (rachas ${num(h.racha)})` : 'Viento sin dato'}${h.ola != null ? ` · ola ${num(h.ola, 1)} m${h.periodo != null ? `, ${num(h.periodo)} s` : ''}` : ''}${h.agua != null ? ` · agua ${num(h.agua, 1)} °C` : ''}</span>
    ${mejor && !prohibido ? `<span class="small muted">Mejor hora en las próximas 12 h: ${esc(horaCorta(new Date(mejor.t)))}:00 (${esc(notaTexto(mejor.q))})</span>` : ''}
    <div class="row"><button type="button" class="btn" data-zona="${esc(z.id)}">Ver la zona</button></div>
  </li>`;
}

function seccionCerca() {
  const c = estado.cerca;
  const cabecera = `<div class="section-head"><h3>Cerca de ti</h3>${estado.tiempo ? `<span class="muted small">Previsión de las ${hora(new Date(estado.tiempo.ts))}</span>` : ''}</div>`;
  if (!c || c.error) {
    return `<section class="card" id="cerca">${cabecera}
      <p class="small">Mira cómo están ahora mismo las 3 zonas recomendables más cercanas a ti (sin prohibidas, sin datos, sin contrastar ni junto a un puerto): viento, ola, agua, semáforo y nota para tu técnica.</p>
      ${c?.error ? `<div class="callout c-warn"><span>${esc(c.error)}</span></div>` : ''}
      <div class="row"><button type="button" class="btn primary" data-cerca>Ver las 3 zonas más cercanas</button></div>
      <p class="muted small">Tu ubicación se usa solo en el móvil y no se guarda.</p>
    </section>`;
  }
  if (!estado.series) return `<section class="card" id="cerca">${cabecera}<div class="vacio">Hace falta la previsión para ver las condiciones.</div></section>`;
  const cercanas = estado.zonas
    .filter((z) => esRecomendable(z) && restriccionAhora(z)?.nivel !== 'rojo')
    .map((z) => ({ z, d: distanciaKm(c.lat, c.lon, z.lat, z.lon) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
  const tarjetas = cercanas
    .map(({ z, d }) => tarjetaAhora(z, `${num(d, d < 10 ? 1 : 0)} km · ${esc(TIPOS_ZONA[z.tipo] || z.tipo)} · ${esc(z.municipio || '')}`))
    .join('');
  return `<section class="stack" id="cerca">${cabecera}
    <p class="muted small">A ${num(c.precision, 0)} m de precisión, con ${esc(TECNICAS[estado.tecnica])}. Nota de 0 a 10 para esta hora.</p>
    <ul class="list">${tarjetas}</ul>
    <div class="row"><button type="button" class="btn" data-cerca>Actualizar mi posición</button></div>
    <p class="muted small">Es la previsión del modelo para la hora actual (Open-Meteo, se renueva cada hora). La app la refresca sola cada 15 minutos mientras está abierta. No es una medición en directo: mira siempre el mar antes de ponerte en la roca.</p>
  </section>`;
}

// ---------- PUNTUACIÓN ----------
const DIA_CORTO = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: 'Europe/Madrid' });
const DIA_LARGO = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Madrid' });
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function seccionPuntuacion() {
  if (!estado.series) return `<div class="vacio">Hace falta la previsión para puntuar las horas.</div>`;
  const tabla = tablaPuntuaciones({ tecnica: estado.tecnica, zonaId: estado.zonaPuntos || null });
  if (!tabla.length) return `<div class="vacio">No hay horas que puntuar.</div>`;
  const zonasSel = estado.zonas.filter((z) => z.aviso !== 'prohibido');
  let html = `<div class="row">
      <div class="field" style="flex:1 1 220px"><label for="sel-zona-puntos">Dónde</label>
        <select id="sel-zona-puntos"><option value="">La mejor zona cerca de ${esc(lugarActual().nombre)} en cada hora (sin puertos)</option>${zonasSel.map((z) => `<option value="${esc(z.id)}" ${estado.zonaPuntos === z.id ? 'selected' : ''}>${esc(z.nombre)}${etiquetaEstadoZona(z) ? ` (${esc(etiquetaEstadoZona(z))})` : ''}</option>`).join('')}</select>
      </div>
    </div>`;
  // Sin zonas de la técnica cerca del sitio, la tabla diría «no se puede pescar» en todas las horas: se avisa aparte.
  if (!estado.zonaPuntos && !zonasCandidatas(estado.tecnica, lugarActual()).length)
    return `${html}<div class="callout c-info"><span>${esc(textoSinZonas(estado.tecnica, lugarActual()))} O elige una zona concreta en «Dónde».</span></div>`;
  html += `
    <ul class="list">${tabla
      .map((d) => {
        const m = d.mejor;
        return `<li class="entry small"><span><strong>${esc(capital(DIA_CORTO.format(d.ms)))}</strong></span><span>${m ? `<button type="button" class="chip hc-chip ${claseNota(m.total)}" data-celda="${m.ms}">${esc(notaTexto(m.detalle))}</button> a las ${m.hora}:00${!estado.zonaPuntos && m.zona ? ` · ${esc(m.zona.nombre.split(' (')[0])}` : ''}` : '<span class="muted">sin horas posibles</span>'}</span></li>`;
      })
      .join('')}</ul>
    <p class="muted small">De 0:00 a 23:00. Desliza la tabla a los lados para ver todas las horas; un punto gris es una hora que ya ha pasado.</p>
    <div class="heat-wrap" role="region" aria-label="Puntuación por día y hora" tabindex="0">
      <table class="heat">
        <thead><tr><th scope="col"><span class="sr">Día</span></th>${HORAS_VISIBLES.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
        <tbody>${tabla
          .map(
            (d) => `<tr><th scope="row">${esc(capital(DIA_CORTO.format(d.ms)))}</th>${HORAS_VISIBLES.map((hora) => {
              const c = d.celdas.find((x) => x.hora === hora);
              if (!c) return '<td><span class="hc pasada" title="Sin previsión para esta hora" aria-hidden="true">·</span></td>';
              if (c.pasada) return '<td><span class="hc pasada" title="Ya ha pasado" aria-hidden="true">·</span></td>';
              if (c.total == null) return `<td><button type="button" class="hc nx" data-celda="${c.ms}" title="No se puede pescar a esta hora en la zona elegida" aria-label="${hora}:00, no se puede pescar">–</button></td>`;
              const dorada = esHoraDorada(c.ms);
              return `<td><button type="button" class="hc ${claseNota(c.total)} ${dorada ? 'dorada' : ''} ${estado.celdaSel === c.ms ? 'sel' : ''}" data-celda="${c.ms}" aria-label="${hora}:00, nota ${esc(notaTexto(c.detalle))}${dorada ? ', amanecer o atardecer' : ''}">${c.total}${dorada ? '<span class="sol-dorado" aria-hidden="true">🌅</span>' : ''}</button></td>`;
            }).join('')}</tr>`
          )
          .join('')}</tbody>
      </table>
    </div>
    <div class="heat-leyenda small muted" aria-hidden="true"><i class="n-mala"></i><span>Mala</span><i class="n-regular"></i><span>Regular</span><i class="n-buena"></i><span>Buena</span><span>· 🌅 amanecer o atardecer</span></div>
    <div id="detalle-hora">${detalleHora(tabla)}</div>
    <p class="muted small">Toca una hora para ver de dónde sale la nota. ${AYUDA_NOTA} Con tormenta baja a 1, y las horas en que la norma no deja pescar quedan fuera. 🌅 marca el amanecer y el atardecer, las horas más citadas por los pescadores; no cambia la nota.</p>`;
  return html;
}

function detalleHora(tabla) {
  const ms = estado.celdaSel;
  if (!ms) return '';
  let celda = null;
  for (const d of tabla) celda = celda || d.celdas.find((c) => c.ms === ms);
  if (!celda || !celda.detalle) return `<div class="callout c-warn"><strong>${celda ? `${celda.hora}:00` : ''}</strong><span>${celda?.detalle?.bloqueo ? esc(celda.detalle.bloqueo) : 'No se puede pescar a esta hora en la zona elegida.'}</span></div>`;
  const p = celda.detalle;
  const otras = !estado.zonaPuntos ? mejoresZonas(ms, estado.tecnica, { limite: 5, lugar: lugarActual() }).filter((o) => o.z.id !== celda.zona?.id) : [];
  return `<div class="card">
    <div class="entry"><div class="stack" style="gap:2px"><span class="eyebrow">${esc(capital(DIA_LARGO.format(ms)))} · ${celda.hora}:00</span><h3>${esc(celda.zona?.nombre || '')}</h3></div>
      ${notaHtml(p)}</div>
    ${p.bloqueo ? `<div class="callout c-bad"><span>${esc(p.bloqueo)}</span></div>` : ''}
    ${p.aviso ? `<div class="callout c-bad"><strong>Ojo</strong><span>${esc(p.aviso)}</span></div>` : ''}
    ${listaFactores(p)}
    ${p.etiquetas.length ? `<p class="small muted">${esc(p.etiquetas.join(' · '))}</p>` : ''}
    ${esHoraDorada(ms) ? '<p class="small">🌅 Amanecer o atardecer: las horas más citadas por los pescadores (no cambia la nota).</p>' : ''}
    ${otras.length ? `<div class="stack" style="gap:6px"><h4>Otras zonas a esa hora</h4><div class="row">${otras.map((o) => `<button type="button" class="chip" data-zona="${esc(o.z.id)}">${esc(o.z.nombre.split(' (')[0])} · ${esc(notaTexto(o.p))}</button>`).join('')}</div></div>` : ''}
    ${celda.zona ? `<button type="button" class="btn" data-zona="${esc(celda.zona.id)}">Ver la zona en el mapa</button>` : ''}
  </div>`;
}

// ---------- FICHA DE ZONA ----------
/** Ficha de una zona prohibida: solo motivo, norma y alternativa legal cercana. Nada que parezca una recomendación. */
function renderZonaProhibida(z) {
  const alternativas = estado.zonas
    .filter((x) => x.id !== z.id && esRecomendable(x) && restriccionAhora(x)?.nivel !== 'rojo')
    .map((x) => ({ x, d: distanciaKm(z.lat, z.lon, x.lat, x.lon) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 2);
  return `
    <div class="stack" style="gap:6px;padding-right:40px">
      <span class="eyebrow">${esc(TIPOS_ZONA[z.tipo] || z.tipo || 'Zona')} · ${esc(z.municipio || '')}</span>
      <h2>${esc(z.nombre)}</h2>
      ${z.nombre_ca && z.nombre_ca !== z.nombre ? `<span class="muted">${esc(z.nombre_ca)}</span>` : ''}
      <div class="row"><span class="pill s-rojo">Prohibido pescar aquí</span>${badge(z.confianza)}</div>
    </div>
    <div class="callout c-bad"><strong>Prohibido pescar aquí</strong>
      <span>${esc(z.restricciones || 'En este sitio no está permitida la pesca recreativa desde costa.')}</span>
      ${z.restricciones_url ? enlace(z.restricciones_url, 'Ver norma oficial') : ''}
      ${estado.meta?.zonas ? `<span class="small muted">Datos revisados el ${esc(estado.meta.zonas)}. Si hay diferencias, manda la norma oficial y la señalización del lugar.</span>` : ''}
    </div>
    ${htmlAvisosZona(z)}
    ${alternativas.length ? `<section class="card stack" style="gap:8px"><h3>Alternativas cercanas donde sí se puede</h3>
      <div class="row">${alternativas.map(({ x, d }) => `<button type="button" class="chip" data-zona="${esc(x.id)}">${esc(x.nombre.split(' (')[0])} · ${num(d, d < 10 ? 1 : 0)} km</button>`).join('')}</div>
      <p class="small muted">Zonas recomendables y legales ahora según los datos de la app. Revisa su ficha antes de ir.</p></section>` : ''}
    <div class="row"><button type="button" class="btn" data-copiar-enlace="${esc(z.id)}">Copiar enlace de esta zona</button></div>
    <p class="disclaimer">Esta zona se muestra en el mapa solo para que sepas que aquí no se puede pescar. La app no la recomienda ni la puntúa.</p>`;
}

/** ¿Se puede pescar ahora? La respuesta a la vista y, plegadas, las normas completas del sitio. */
function htmlLegalidad(z) {
  const l = legalidadAhora(z);
  const clase = l.nivel === 'legal' ? 'c-ok' : l.nivel === 'no-ahora' ? 'c-bad' : 'c-warn';
  const titulo = (AVISOS[z.aviso] || [, 'Normas de este sitio'])[1];
  return `<div class="callout ${clase}"><strong>¿Se puede pescar ahora?</strong><span>${esc(l.texto)}</span>
    ${z.restricciones ? `<details class="normas-sitio"><summary>${esc(titulo)}: ver sus normas</summary><span>${esc(z.restricciones)}</span> ${z.restricciones_url ? enlace(z.restricciones_url, 'Ver norma') : ''}</details>` : ''}</div>`;
}

export function renderZona(z, { alApuntar }) {
  if (z.aviso === 'prohibido') return renderZonaProhibida(z);
  const s = serieZona(z.id);
  let ahoraHtml = '';
  if (s) {
    const h = s[indiceAhora(s)];
    const filas = TECNICAS_HOY.filter((t) => !z.tecnicas?.length || z.tecnicas.includes(t))
      .map((t) => ({ t, e: evaluar(z, h, t), p: puntuar(z, s, indiceAhora(s), t, Date.now()) }));
    const exp = filas[0]?.e.exp;
    const op = olaEnPuesto(z, h);
    const ag = estadoAgua(z, s, indiceAhora(s));
    const ro = h.olaDir != null ? rumbo(h.olaDir) : null;
    ahoraHtml = `<div class="card">
      <h4>Ahora aquí</h4>
      <p>${esc(textoCondicion(h, exp)) || 'Sin datos'}${h.agua != null ? ` · agua ${num(h.agua, 1)} °C` : ''}</p>
      ${exp ? `<p class="muted small">El viento le entra ${esc(TEXTO_EXPOSICION[exp])}.</p>` : ''}
      ${op ? `<p class="small"><strong>Ola en el puesto ≈ ${num(op.altura, 1)} m</strong> <span class="muted">(estimación; en mar abierto ${num(h.ola, 1)} m${ro ? ` del ${esc(ro.nombre)}` : ''}, ${op.dif <= 45 ? 'le entra de frente' : op.dif >= 120 ? 'le llega por detrás: costa protegida' : 'le entra de lado'})</span></p>` : ''}
      ${ag ? `<p class="small"><strong>Agua ${ag.estado === 'clara' ? 'probablemente clara' : ag.estado === 'tomada' ? 'probablemente tomada' : 'algo tomada'}</strong> <span class="muted">(estimación: ${num(ag.lluvia, 0)} mm de lluvia${ag.olaMax != null ? ` y ola de hasta ${num(ag.olaMax, 1)} m en el puesto` : ''} en las últimas 24 h)</span></p>` : ''}
      <div class="row">${filas.map(({ t, e, p: nota }) => `<span class="pill s-${e.semaforo}" title="${esc(TEXTO_SEMAFORO[e.semaforo])}">${TECNICAS[t]} ${nota.bloqueo ? '–' : `${nota.total}/10`}</span>`).join('')}</div>
      <p class="small muted">${AYUDA_NOTA}</p>
    </div>`;
  }
  const r = z.mira != null ? rumbo(z.mira) : null;
  const especies = (z.especies || [])
    .map((e) => {
      const ficha = especiePorNombre(e.especie);
      const t = (ficha && tallaDe(ficha)) || tallaPorNombre(e.especie);
      const ta = tallaAplicable(t, Boolean(z.en_reserva));
      const etiqueta = ta ? `mín. ${num(ta.cm)} cm${ta.reserva ? ' (reserva)' : ''}` : t && t.texto ? t.texto : '';
      const meses = ficha?.meses?.length ? `mejores meses: ${ficha.meses.map((m) => MESES_LARGOS[m - 1]).join(', ')}` : '';
      return `<li class="entry"><span><strong>${esc(e.especie)}</strong>${e.epoca ? ` <span class="muted small">· ${esc(e.epoca)}</span>` : ''}${meses ? ` <span class="muted small">· ${esc(meses)}</span>` : ''}</span><span class="talla" style="font-size:.95rem">${esc(etiqueta)}</span></li>`;
    })
    .join('');
  const fuentes = (z.fuentes || [])
    .map((f) => (typeof f === 'string' ? `<span>${enlace(f)}</span>` : `<span>${enlace(f.url)}${f.resumen ? ` — ${esc(f.resumen)}` : ''}</span>`))
    .join('');
  const como = `https://www.google.com/maps/dir/?api=1&destination=${z.lat},${z.lon}`;
  const activa = ['ahora', 'dias', 'zona'].includes(estado.fichaTab) ? estado.fichaTab : 'ahora';
  const PESTANAS_FICHA = [['ahora', 'Ahora'], ['dias', 'Próximos días'], ['zona', 'La zona']];
  const panel = (id, html) => `<div class="ficha-panel stack" id="fp-${id}" role="tabpanel" aria-labelledby="ft-${id}" ${activa === id ? '' : 'hidden'}>${html}</div>`;
  const j = jornadaActiva();
  const pescandoAqui = Boolean(j && j.zona === z.id);
  const experiencias = todasExperiencias().filter((x) => x.zona === z.id);
  return `
    <div class="stack" style="gap:6px;padding-right:40px">
      <span class="eyebrow">${esc(TIPOS_ZONA[z.tipo] || z.tipo || 'Zona')} · ${esc(z.municipio || '')}</span>
      <h2>${esc(z.nombre)}</h2>
      ${z.nombre_ca && z.nombre_ca !== z.nombre ? `<span class="muted">${esc(z.nombre_ca)}</span>` : ''}
      <div class="row">${badge(z.confianza)}${(z.tecnicas || []).map((t) => z.aviso !== 'prohibido' && TECNICAS_HOY.includes(t)
        ? `<button type="button" class="chip tec" data-tec-aqui="${t}" aria-pressed="${estado.tecnica === t}" title="Ver la nota con ${esc(TECNICAS[t])}">${esc(TECNICAS[t])}</button>`
        : `<span class="chip tec">${esc(TECNICAS[t] || t)}</span>`).join('')}</div>
      <div class="row"><button type="button" class="btn fav" data-fav="${esc(z.id)}" aria-pressed="${esFavorito(z.id)}">${esFavorito(z.id) ? '★ En Mis sitios' : '☆ Guardar en Mis sitios'}</button></div>
    </div>
    ${z.sin_datos_pesca && z.aviso !== 'prohibido' ? `<div class="callout c-info"><strong>Todavía sin datos de pesca</strong><span>No hemos encontrado información fiable de pesca en este sitio. Te mostramos el mar, el viento y una nota general por técnica, pero la app no lo recomienda.${envioDisponible() ? ' Si pescas aquí, cuéntalo y ayudarás a completarlo.' : ''}</span></div>` : ''}
    ${htmlLegalidad(z)}
    ${htmlAvisosZona(z)}
    ${z.peligros ? `<div class="callout c-warn"><strong>Peligros</strong><span>${esc(z.peligros)}</span></div>` : ''}
    ${htmlJornada({ enZona: z.id })}
    <div class="seg seg-scroll ficha-tabs" role="tablist" aria-label="Apartados de la zona">${PESTANAS_FICHA.map(([id, t]) => `<button type="button" role="tab" id="ft-${id}" data-ftab="${id}" aria-controls="fp-${id}" aria-selected="${activa === id}" aria-pressed="${activa === id}">${t}</button>`).join('')}</div>
    ${panel('ahora', `${htmlResumen(z, s)}${htmlPlan(z, s)}${ahoraHtml}${especies ? `<section class="stack"><h4>Especies citadas y tallas mínimas</h4><ul class="list">${especies}</ul>${z.en_reserva ? `<p class="small muted">Zona de reserva marina: se muestran sus tallas, que son mayores, y varias especies tienen cupo de 1 al día.</p>` : ''}</section>` : ''}`)}
    ${panel('dias', proximosDias(z) || '<div class="vacio">Hace falta la previsión para ver los próximos días.</div>')}
    ${panel('zona', `<dl class="facts">
      <dt>Municipio</dt><dd>${esc(z.municipio || '—')}</dd>
      <dt>Coordenadas</dt><dd><a href="https://www.google.com/maps/search/?api=1&query=${z.lat},${z.lon}" target="_blank" rel="noopener">${num(z.lat, 5)}, ${num(z.lon, 5)}</a>${z.coord_fuente ? ` <span class="muted small">(${esc(z.coord_fuente)})</span>` : ''}</dd>
      <dt>Tipo de costa</dt><dd>${esc(TIPOS_ZONA[z.tipo] || z.tipo || '—')}</dd>
      <dt>Dificultad</dt><dd>${esc({ facil: 'Fácil', media: 'Media', dificil: 'Difícil' }[z.dificultad] || z.dificultad || '—')}${z.principiantes ? ' · apta para principiantes' : ''}</dd>
      <dt>Verificación</dt><dd>${esc(estadoVerificacion(z))} ${badge(z.confianza)}${estado.meta?.zonas ? ` <span class="muted small">Datos de zonas revisados el ${esc(estado.meta.zonas)}.</span>` : ''}</dd>
      ${(z.tecnicas || []).length ? `<dt>Técnicas</dt><dd>${esc(z.tecnicas.map((t) => TECNICAS[t] || t).join(', '))}</dd>` : ''}
      ${z.fondo ? `<dt>Fondo</dt><dd>${esc(z.fondo)}</dd>` : ''}
      ${z.profundidad ? `<dt>Profundidad</dt><dd>${esc(z.profundidad)}</dd>` : ''}
      ${r ? `<dt>Orientación</dt><dd>Mira al ${esc(r.nombre)} (${esc(r.abrev)}). Le entra mar con vientos de ese lado; con viento de tierra queda más abrigada. <span class="muted small">${z.mira_fuente === 'medida' ? 'Calculada con el relieve del fondo (EMODnet).' : 'Orientación estimada.'}</span> ${badge('inferencia')}</dd>` : ''}
      ${medidasZona(z)}
      ${z.condiciones ? `<dt>Mejor con</dt><dd>${esc(z.condiciones)}</dd>` : ''}
      ${z.acceso ? `<dt>Acceso</dt><dd>${esc(z.acceso)}</dd>` : '<dt>Acceso</dt><dd>Sin documentar todavía.</dd>'}
      ${z.restricciones ? `<dt>Restricciones</dt><dd>${esc(z.restricciones)}${z.restricciones_url ? ` ${enlace(z.restricciones_url, 'Ver norma oficial')}` : ''}</dd>` : ''}
    </dl>
    ${experiencias.length ? `<section class="stack"><h4>Experiencias de pescadores locales</h4>${experiencias.map((x) => tarjetaExperiencia(x)).join('')}</section>` : ''}
    ${z.notas ? `<p class="muted small">${esc(z.notas)}</p>` : ''}
    ${fuentes || z.fuente_usuario ? `<section class="sources"><h4>Fuentes</h4>${z.fuente_usuario ? `<span>${esc(z.fuente_usuario)}</span>` : ''}${fuentes}</section>` : ''}
    <p class="disclaimer">La información de pesca de cada zona sale de pescadores y webs citadas; no está comprobada sobre el terreno. Si hay diferencias, manda la norma oficial y la señalización del lugar.</p>`)}
    <div class="row">
      <a class="btn primary" href="${esc(como)}" target="_blank" rel="noopener">Cómo llegar</a>
      ${z.aviso === 'prohibido' || pescandoAqui || restriccionAhora(z)?.nivel === 'rojo' ? '' : `<button class="btn" type="button" data-jornada-empezar="${esc(z.id)}">Pescar aquí</button>`}
      <button class="btn" type="button" data-apuntar="${esc(z.id)}">Apuntar captura aquí</button>
      ${envioDisponible() ? `<button class="btn" type="button" data-compartir="${esc(z.id)}">Contar mi experiencia</button>` : ''}
      <button type="button" class="btn" data-copiar-enlace="${esc(z.id)}">Copiar enlace</button>
    </div>
    ${formularioSalida(z.id)}`;
}

function medidasZona(z) {
  const m = z.medidas || {};
  const prof = [250, 500, 1000].filter((d) => m[`prof_${d}`] != null).map((d) => `${num(m[`prof_${d}`], 0)} m a ${d >= 1000 ? '1 km' : d + ' m'}`);
  const partes = [];
  if (prof.length) partes.push(`<dt>Profundidad medida</dt><dd>Mar adentro, aprox.: ${esc(prof.join(' · '))}. <span class="muted small">Rejilla EMODnet de unos 115 m: junto a la orilla puede fallar.</span></dd>`);
  if (m.posidonia_150 != null)
    partes.push(`<dt>Posidonia</dt><dd>${m.posidonia_150 ? 'Hay pradera a menos de 150 m' : m.posidonia_400 ? 'Hay pradera entre 150 y 400 m' : 'No hay pradera cartografiada a menos de 400 m'}. <span class="muted small">Cartografía del Govern (IDEIB).</span></dd>`);
  return partes.join('');
}

// ---------- PRÓXIMOS 3 DÍAS EN UNA ZONA ----------
const FMT_HORA_Z = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Madrid' });
const FMT_DIA_Z = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' });
const FMT_DIA_CORTO_Z = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: 'Europe/Madrid' });
const HORAS_3D = [0, 3, 6, 9, 12, 15, 18, 21];
function proximosDias(z) {
  const serie = serieZona(z.id);
  if (!serie) return '';
  const ahora = Date.now();
  const hoy = FMT_DIA_Z.format(ahora);
  const dias = new Map();
  serie.forEach((h, k) => {
    const dia = FMT_DIA_Z.format(h.t);
    if (dia < hoy) return;
    const hora = Number(FMT_HORA_Z.format(h.t));
    if (!HORAS_3D.includes(hora)) return;
    if (!dias.has(dia) && dias.size >= 3) return;
    if (!dias.has(dia)) dias.set(dia, { t: h.t, celdas: {} });
    const pasada = h.t < ahora - 3 * 3.6e6;
    dias.get(dia).celdas[hora] = pasada ? null : { k, h, p: puntuar(z, serie, k, estado.tecnica) };
  });
  if (!dias.size) return '';
  const tecnicas = ['spinning', 'lrf', 'corcho', 'eging', 'surfcasting', 'fondo'];
  const filas = [...dias.values()]
    .map((d) => {
      const celdas = HORAS_3D.map((hora) => {
        const c = d.celdas[hora];
        if (!c) return '<td><span class="hz pasada" title="Ya ha pasado">·</span></td>';
        const bloq = z.aviso === 'prohibido' || c.p.bloqueo;
        const r = rumbo(c.h.dir);
        return `<td><div class="hz ${claseNota(c.p.total, Boolean(bloq))}" title="${esc(`${hora}:00 · ${bloq ? 'no se puede pescar' : 'nota ' + notaTexto(c.p)} · ${r ? r.nombre + ' ' : ''}${num(c.h.viento)} kn · olas ${num(c.h.ola, 1)} m`)}">
          <b>${bloq ? '–' : c.p.total}</b><small>${r ? esc(r.abrev) + ' ' : ''}${num(c.h.viento)}<br>${num(c.h.ola, 1)} m</small></div></td>`;
      }).join('');
      return `<tr><th scope="row">${esc(FMT_DIA_CORTO_Z.format(d.t))}</th>${celdas}</tr>`;
    })
    .join('');
  return `<section class="stack" id="prox-3d">
    <div class="section-head"><h4>Próximos 3 días</h4></div>
    <div class="row">${tecnicas.map((t) => `<button type="button" class="chip" data-tec-ficha="${t}" aria-pressed="${estado.tecnica === t}">${TECNICAS[t]}</button>`).join('')}</div>
    <div class="heat-wrap" role="region" aria-label="Condiciones de los próximos 3 días" tabindex="0">
      <table class="heat"><thead><tr><th scope="col"><span class="sr">Día</span></th>${HORAS_3D.map((h) => `<th scope="col">${h}h</th>`).join('')}</tr></thead><tbody>${filas}</tbody></table>
    </div>
    <p class="muted small">Cada casilla: nota de 0 a 10 para la técnica elegida, viento (rumbo y nudos) y ola. Previsión de Open-Meteo, que se renueva cada hora; la app la actualiza sola cada 15 minutos.</p>
  </section>`;
}

// ---------- ¿PUEDO PESCAR AQUÍ? ----------
export function renderAqui(res, { lat, lon, precision }) {
  const partes = [];
  partes.push(`<div class="stack" style="gap:4px;padding-right:40px"><span class="eyebrow">Tu posición</span><h2>¿Puedo pescar aquí?</h2>
    <span class="muted small tabular">${num(lat, 5)}, ${num(lon, 5)} · precisión ±${num(precision)} m</span></div>`);
  if (res.dentro.length) {
    for (const p of res.dentro)
      partes.push(`<div class="callout ${/^PERMITIDA/i.test(p.reglas_costa || '') ? 'c-info' : /^PROHIBID/i.test(p.reglas_costa || '') ? 'c-bad' : 'c-warn'}"><strong>${p.terrestre && p.distancia > 0 ? 'Estás al lado de' : 'Estás en'} ${esc(p.nombre || p.reserva || 'una reserva marina')}</strong>
        ${p.tipo_zona ? `<span>${esc(p.tipo_zona)}</span>` : ''}
        ${p.reglas_costa ? `<span>${esc(p.reglas_costa)}</span>` : ''}
        ${safeUrl(p.fuente_url) ? enlace(p.fuente_url, 'Ver norma oficial') : ''}</div>`);
  }
  for (const p of res.cerca)
    partes.push(`<div class="callout c-warn"><strong>A ${num(p.distancia)} m de ${esc(p.reserva || p.nombre || 'una reserva marina')}</strong>
      <span>${p.terrestre ? 'No entres a pescar en ella: mira su límite en el mapa, en rojo.' : 'Si lanzas hacia dentro de su límite, se aplican sus normas.'}</span>
      ${p.reglas_costa ? `<span>${esc(p.reglas_costa)}</span>` : ''}</div>`);
  for (const p of res.puertosCerca)
    partes.push(`<div class="callout c-warn"><strong>Cerca de ${esc(p.nombre)}</strong><span>${esc(p.regla || 'Zona portuaria: revisa las normas del puerto.')}</span>${p.url ? enlace(p.url, 'Ver norma') : ''}</div>`);
  if (!res.dentro.length && !res.cerca.length && !res.puertosCerca.length)
    partes.push(`<div class="callout c-ok"><strong>No estás dentro de ninguna zona protegida de la app</strong><span>Ni cerca de los puertos que tiene registrados. Eso no garantiza que esté permitido: revisa las normas generales (tallas, playas en temporada de baño, señales del lugar).</span></div>`);
  const playas = estado.normativa?.playas;
  if (playas?.texto) partes.push(`<div class="callout c-info"><strong>Playas</strong><span>${esc(playas.texto)}</span>${playas.url ? enlace(playas.url, 'Ver norma') : ''}</div>`);
  if (res.zonaCercana) {
    const z = res.zonaCercana.z;
    partes.push(`<button type="button" class="btn" data-zona="${esc(z.id)}">Zona más cercana: ${esc(z.nombre)} (${num(res.zonaCercana.d)} m)</button>`);
  }
  partes.push(`<p class="disclaimer">Comprobación orientativa con los límites cargados en la app (${esc(estado.normativa?.actualizado || 'sin fecha')}). Manda la norma oficial y la señalización del lugar. El GPS del móvil puede desviarse decenas de metros.</p>`);
  return partes.join('');
}

// ---------- NORMAS ----------
export function renderNormas(el) {
  const N = estado.normativa;
  let html = `<div class="wrap"><div class="stack" style="gap:4px"><span class="eyebrow">Pesca recreativa desde costa · Illes Balears</span><h2>Normas</h2></div>`;
  if (!N) {
    html += `<div class="vacio">La normativa todavía no está cargada en la app.</div></div>`;
    el.innerHTML = html;
    return;
  }
  html += `<div class="callout c-info"><strong>Resumen, no sustituye a la norma</strong><span>${esc(N.aviso || 'Cada punto enlaza a la norma oficial. Si hay diferencias, manda la norma.')}</span><span class="small muted">Revisado el ${esc(N.actualizado || '–')}</span></div>`;

  const vedas = (N.vedas || []).filter((v) => enTemporada(v.desde, v.hasta));
  html += `<section class="stack"><h3>Vedas activas hoy</h3>${
    vedas.length
      ? `<ul class="list">${vedas.map((v) => `<li class="callout c-warn"><strong>${esc(v.especie)}</strong><span>${esc(v.texto || '')}</span><span class="small">${badge(v.etiqueta)} ${enlace(v.url, v.norma || 'Norma')}</span></li>`).join('')}</ul>`
      : `<p class="muted">Ninguna de las vedas registradas en la app está activa hoy.</p>`
  }</section>`;

  if ((N.tallas || []).length) {
    html += `<section class="stack"><h3>Tallas mínimas</h3>
      <input type="search" id="buscar-talla" placeholder="Buscar especie (dorada, llobarro, raor…)" aria-label="Buscar especie en tallas mínimas">
      <div class="table-wrap"><table><thead><tr><th>Especie</th><th>Talla</th></tr></thead><tbody id="tabla-tallas">
      ${N.tallas
        .map((t) => `<tr data-buscar="${esc(plano(`${t.especie} ${t.nombre_ca || ''} ${t.cientifico || ''}`))}"><td><strong>${esc(t.especie)}</strong>${t.nombre_ca ? ` <span class="muted small">(${esc(t.nombre_ca)})</span>` : ''}<br><em class="muted small">${esc(t.cientifico || '')}</em>${t.nota ? `<br><span class="small">${esc(t.nota)}</span>` : ''}<br><span class="small">${enlace(t.url, t.norma || 'Norma')}</span> ${badge(t.etiqueta)}</td><td class="num">${t.talla_cm != null ? `${num(t.talla_cm)} cm` : esc(t.texto || '–')}</td></tr>`)
        .join('')}
      </tbody></table></div><p class="muted small" id="tallas-vacio" hidden>Esa especie no está en la tabla. Mira su ficha en la Guía.</p></section>`;
  }

  for (const sec of N.secciones || []) {
    html += `<details class="card plegable"><summary><h3>${esc(sec.titulo)}</h3></summary><ul class="list">
      ${(sec.puntos || []).map((p) => `<li class="stack" style="gap:2px"><span>${esc(p.texto)}</span><span class="small muted">${badge(p.etiqueta)} ${p.url || p.norma ? enlace(p.url, p.norma || 'Fuente') : ''}</span></li>`).join('')}
    </ul></details>`;
  }

  const res = estado.reservas?.features || [];
  if (res.length) {
    const porReserva = new Map();
    for (const f of res) {
      const p = f.properties || {};
      const k = p.reserva || p.nombre;
      if (!porReserva.has(k)) porReserva.set(k, []);
      porReserva.get(k).push(p);
    }
    html += `<details class="card plegable"><summary><h3>Reservas marinas, una a una</h3></summary><ul class="list">
      ${[...porReserva.entries()].map(([nombre, zonas]) => `<li class="stack" style="gap:4px"><strong>${esc(nombre)}</strong>
        ${zonas.map((p) => `<span class="small">${p.tipo_zona ? `<strong>${esc(p.tipo_zona)}:</strong> ` : ''}${esc(p.reglas_costa || '')}</span>`).join('')}
        <span class="small muted">${esc(zonas[0].norma || '')} ${safeUrl(zonas[0].fuente_url) ? enlace(zonas[0].fuente_url, 'Ver norma') : ''}</span></li>`).join('')}
    </ul><p class="muted small">Los límites se ven en el mapa (Capas → Zonas protegidas).</p></details>`;
  }
  html += `<p class="disclaimer">Las normas cambian. Esta app recoge lo publicado hasta la fecha de revisión y enlaza siempre a la fuente. Ante la duda, consulta a la Direcció General de Pesca del Govern balear.</p></div>`;
  el.innerHTML = html;
  const buscar = el.querySelector('#buscar-talla');
  buscar?.addEventListener('input', () => {
    const q = plano(buscar.value);
    el.querySelectorAll('#tabla-tallas tr').forEach((tr) => (tr.hidden = Boolean(q) && !tr.dataset.buscar.includes(q)));
    el.querySelector('#tallas-vacio').hidden = Boolean(el.querySelector('#tabla-tallas tr:not([hidden])'));
  });
}

// ---------- DIARIO ----------
function condicionesAhora(zonaId) {
  const s = (zonaId && serieZona(zonaId)) || serieLugar();
  const lu = luna(new Date());
  const c = {};
  if (s) {
    const h = s[indiceAhora(s)];
    const r = rumbo(h.dir);
    Object.assign(c, { viento: h.viento, viento_dir: h.dir, viento_nombre: r?.nombre, ola: h.ola, agua: h.agua, presion: h.presion, temp: h.temp });
  }
  if (lu) c.luna = lu.nombre;
  return Object.keys(c).length ? c : null;
}

// Especies que hay que declarar en PescaREC desde costa (normativa.json, sección «pescarec»).
const PESCAREC = new Set(['llobarro', 'llampuga', 'llenguado']);
export function renderDiario(el, { zonaPreseleccionada = null, alCambiar } = {}) {
  zonaPreseleccionada = zonaPreseleccionada || jornadaActiva()?.zona || null; // si está pescando, su zona ya sale puesta
  const lista = diario.listar();
  const st = diario.estadisticas(lista);
  const ahoraLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const opcionesZona = estado.zonas.map((z) => `<option value="${esc(z.id)}" ${zonaPreseleccionada === z.id ? 'selected' : ''}>${esc(z.nombre)}${etiquetaEstadoZona(z) ? ` (${esc(etiquetaEstadoZona(z))})` : ''}</option>`).join('');
  const listaEspecies = estado.especies.map((e) => `<option value="${esc(e.nombre)}"></option>`).join('');
  el.innerHTML = `<div class="wrap">
    <div class="stack" style="gap:4px"><span class="eyebrow">Solo en este móvil</span><h2>Diario de capturas</h2></div>
    <form class="card" id="form-captura" autocomplete="off">
      <h3>Nueva captura</h3>
      <div class="stack" style="gap:8px">
        <div class="row">
          <label class="btn" for="c-foto">Hacer o elegir foto</label>
          <input type="file" id="c-foto" accept="image/*" capture="environment" hidden>
        </div>
        <p class="muted small">Con la foto puedes medir el pez usando una tarjeta o un billete como referencia${iaDisponible() ? ', y la app intenta reconocer la especie' : ''}.</p>
        <div id="panel-ia" class="card" hidden aria-live="polite"></div>
        <div id="panel-medir" class="card" hidden></div>
      </div>
      <div class="form-grid">
        <div class="field"><label for="c-especie">Especie</label><input id="c-especie" name="especie" list="dl-especies" required placeholder="Dorada, llobarro…"></div>
        <div class="field"><label for="c-talla">Talla (cm)</label><input id="c-talla" name="talla" type="number" inputmode="decimal" min="0" step="0.5"></div>
        <div class="field"><label for="c-zona">Zona</label><select id="c-zona" name="zona"><option value="">Otra / sin zona</option>${opcionesZona}</select></div>
      </div>
      <label class="check"><input type="checkbox" id="c-suelta" name="suelta"> La devolví al agua</label>
      <div id="aviso-talla" role="status"></div>
      <details class="plegable" id="mas-datos"><summary>Más datos (opcional): técnica, señuelo, peso, fecha y notas</summary>
      <div class="form-grid">
        <div class="field"><label for="c-tecnica">Técnica</label><select id="c-tecnica" name="tecnica"><option value="">–</option>${Object.entries(TECNICAS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
        <div class="field"><label for="c-senuelo">Señuelo o cebo</label><input id="c-senuelo" name="senuelo" placeholder="Vinilo 2&quot; en jig 2 g, gamba…"></div>
        <div class="field"><label for="c-peso">Peso (g)</label><input id="c-peso" name="peso" type="number" inputmode="numeric" min="0" step="10"></div>
        <div class="field"><label for="c-fecha">Fecha y hora</label><input id="c-fecha" name="fecha" type="datetime-local" value="${ahoraLocal}"></div>
      </div>
      <div class="field"><label for="c-notas">Notas</label><textarea id="c-notas" name="notas" placeholder="Qué funcionó, a qué hora picó, dónde exactamente…"></textarea></div>
      </details>
      <p class="muted small">Al guardar se apuntan solas las condiciones de ese momento: viento, ola, agua, presión y luna.</p>
      <datalist id="dl-especies">${listaEspecies}</datalist>
      <div class="row"><button class="btn primary" type="submit">Guardar captura</button></div>
    </form>

    <section class="stack">
      <div class="section-head"><h3>Tus números</h3><span class="muted small">${st.total} capturas · ${st.sueltas} devueltas</span></div>
      ${st.total
        ? `<div class="metrics">
            <div class="metric"><span class="metric-k">Especie más pescada</span><span class="metric-v" style="font-size:1.4rem">${esc(st.especies[0]?.nombre || '–')}</span><span class="metric-s">${st.especies[0]?.n || 0} veces</span></div>
            <div class="metric"><span class="metric-k">Señuelo que más pesca</span><span class="metric-v" style="font-size:1.4rem">${esc(st.senuelos[0]?.nombre || '–')}</span><span class="metric-s">${st.senuelos[0]?.n || 0} capturas</span></div>
            <div class="metric"><span class="metric-k">Viento con más capturas</span><span class="metric-v" style="font-size:1.4rem">${esc(st.vientos[0]?.nombre || '–')}</span><span class="metric-s">${st.vientos[0]?.n || 0} capturas</span></div>
            <div class="metric"><span class="metric-k">La mayor</span><span class="metric-v" style="font-size:1.4rem">${st.mayor ? `${num(st.mayor.talla, 1)} cm` : '–'}</span><span class="metric-s">${esc(st.mayor?.especie || '')}</span></div>
          </div>`
        : `<div class="vacio"><strong>Aún no hay capturas</strong><span>Apunta la primera arriba. Con unas cuantas, aquí verás qué condiciones y señuelos te funcionan.</span></div>`}
    </section>

    ${lista.length
      ? `<section class="stack"><h3>Historial</h3><ul class="list" id="lista-capturas">
        ${lista
          .map((c) => {
            const z = zonaPorId(c.zona);
            const cond = c.condiciones;
            return `<li class="card" style="gap:6px">
              ${c.foto && /^data:image\/jpeg;base64,/.test(c.foto) ? `<img class="cap-foto" src="${c.foto}" alt="Foto de la captura">` : ''}
              <div class="entry"><strong>${esc(c.especie)}${c.talla ? ` · ${num(c.talla, 1)} cm` : ''}${c.peso ? ` · ${c.peso_estimado ? '≈ ' : ''}${num(c.peso)} g` : ''}</strong>
              <span class="muted small tabular">${Number.isFinite(Number(c.fecha)) && c.fecha ? `${esc(fechaCorta(new Date(c.fecha)))} ${hora(new Date(c.fecha))}` : 'sin fecha'}</span></div>
              <span class="small">${esc([z?.nombre || c.zona, TECNICAS[c.tecnica] || c.tecnica, c.senuelo].filter(Boolean).join(' · '))}${c.suelta ? ' · devuelta' : ''}</span>
              ${cond ? `<span class="small muted">${esc([cond.viento_nombre && `${cond.viento_nombre} ${num(cond.viento)} kn`, cond.ola != null && `ola ${num(cond.ola, 1)} m`, cond.agua != null && `agua ${num(cond.agua, 1)} °C`, cond.luna].filter(Boolean).join(' · '))}</span>` : ''}
              ${c.notas ? `<span class="small">${esc(c.notas)}</span>` : ''}
              <div class="row"><button type="button" class="btn danger" data-borrar="${esc(c.id)}">Borrar</button></div>
            </li>`;
          })
          .join('')}
      </ul></section>`
      : ''}

    <section class="card">
      <h3>Tus datos</h3>
      <p class="small muted">El diario se guarda solo en este móvil, en el almacenamiento del navegador: no se envía a ningún servidor. Si borras los datos del navegador, se pierde: descarga una copia de vez en cuando. La copia es un archivo JSON con tus capturas, incluidas las fotos en miniatura.</p>
      <div class="row">
        <button type="button" class="btn" id="btn-exportar" ${lista.length ? '' : 'disabled'}>Descargar copia</button>
        <label class="btn" for="file-importar">Cargar copia</label>
        <input type="file" id="file-importar" accept="application/json,.json" hidden>
        <button type="button" class="btn danger" id="btn-borrar-diario" ${lista.length ? '' : 'disabled'}>Borrar todo el diario</button>
      </div>
    </section>
  </div>`;

  const form = el.querySelector('#form-captura');
  const inEsp = form.querySelector('#c-especie');
  const inTalla = form.querySelector('#c-talla');
  const aviso = form.querySelector('#aviso-talla');
  const inZona = form.querySelector('#c-zona');
  let pesoEsEstimado = false;
  let miniatura = null;
  form.querySelector('#c-peso').addEventListener('input', () => (pesoEsEstimado = false));
  const panelMedir = form.querySelector('#panel-medir');
  const panelIA = form.querySelector('#panel-ia');
  const elegir = (nombre) => {
    inEsp.value = nombre;
    comprobar();
    inEsp.scrollIntoView({ block: 'center' });
  };
  async function reconocer(paraIA) {
    if (!iaDisponible()) return;
    panelIA.hidden = false;
    panelIA.innerHTML = '<p class="small">Reconociendo la especie…</p>';
    try {
      const res = await identificar(paraIA);
      const porId = (id) => estado.especies.find((e) => e.id === id);
      const e = porId(res.especie_id);
      const alternativas = (res.alternativas || []).map(porId).filter(Boolean);
      const foto = (x) => (x?.imagen ? `<img src="${esc(x.imagen.local || x.imagen.thumb)}" alt="" loading="lazy">` : '');
      panelIA.innerHTML = `
        <h4>Especie reconocida</h4>
        ${res.especie_id === 'ninguna' ? '<p>No se ve un pez ni un cefalópodo en la foto. Prueba con otra más cerca.</p>' : `
        <div class="ia-res">${foto(e)}<div class="stack" style="gap:2px">
          <strong>${esc(e ? e.nombre : res.nombre || 'Especie no incluida en la app')}</strong>
          <span class="muted small">Confianza ${num((res.confianza || 0) * 100)} %${e ? '' : ' · no está en la guía'}</span>
        </div></div>
        ${res.motivo ? `<p class="small">${esc(res.motivo)}</p>` : ''}
        ${res.aviso ? `<div class="callout c-warn"><span>${esc(res.aviso)}</span></div>` : ''}
        <div class="row"><button type="button" class="btn primary" id="ia-usar">Es esta</button></div>
        ${alternativas.length ? `<p class="small muted">¿O es alguna de estas?</p><div class="comp-grid">${alternativas.map((a) => `<button type="button" class="comp-item" data-nombre="${esc(a.nombre)}">${foto(a)}<strong>${esc(a.nombre)}</strong></button>`).join('')}</div>` : ''}`}
        <p class="muted small">Reconocimiento automático con IA. Puede equivocarse con especies parecidas, y el porcentaje de confianza lo calcula la propia IA, así que no es una garantía. Compara con la foto de la guía y confirma tú con «Es esta», porque la talla legal depende de la especie.</p>`;
      panelIA.querySelector('#ia-usar')?.addEventListener('click', () => elegir(e ? e.nombre : res.nombre || ''));
      panelIA.querySelectorAll('[data-nombre]').forEach((b) => b.addEventListener('click', () => elegir(b.dataset.nombre)));
    } catch (err) {
      panelIA.innerHTML = `<div class="callout c-warn"><strong>No se pudo reconocer</strong><span>${esc(err.message)}</span></div>`;
    }
  }
  form.querySelector('#c-foto').addEventListener('change', async (ev) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    try {
      const { lienzo, miniatura: mini, paraIA } = await cargarFoto(f);
      miniatura = mini;
      panelMedir.hidden = false;
      montarMedidor(panelMedir, lienzo, {
        alMedir: (cm) => {
          inTalla.value = cm;
          comprobar();
        },
      });
      reconocer(paraIA);
    } catch (e) {
      aviso.innerHTML = `<div class="callout c-bad"><strong>No se pudo abrir la foto</strong><span>${esc(e.message)}</span></div>`;
    }
  });
  const comprobar = () => {
    const ficha = especiePorNombre(inEsp.value);
    const t = (ficha && tallaDe(ficha)) || tallaPorNombre(inEsp.value);
    const nombre = ficha ? ficha.nombre : t ? t.especie : '';
    const zona = zonaPorId(inZona.value);
    const ta = tallaAplicable(t, Boolean(zona?.en_reserva));
    const v = parseFloat(inTalla.value);
    const donde = ta?.reserva ? ' dentro de la reserva' : '';
    if (ta && v && v < ta.cm) {
      aviso.innerHTML = `<div class="callout c-bad"><strong>Por debajo de la talla mínima</strong><span>La talla mínima de ${esc(nombre)}${donde} es ${num(ta.cm)} cm. Hay que devolverla al agua.</span></div>`;
    } else if (ta) {
      aviso.innerHTML = `<p class="small muted">Talla mínima de ${esc(nombre)}${donde}: ${num(ta.cm)} cm.</p>`;
    } else if (t && t.texto) {
      aviso.innerHTML = `<p class="small muted">${esc(nombre)}: ${esc(t.texto)}.${t.nota ? ' ' + esc(t.nota) : ''}</p>`;
    } else aviso.innerHTML = '';
    const pe = pesoEstimado(ficha, v);
    if (pe) {
      aviso.innerHTML += `<div class="row small"><span>Peso estimado para ${num(v, 1)} cm: <strong>≈ ${num(pe >= 1000 ? Math.round(pe / 10) * 10 : Math.round(pe))} g</strong> (fórmula talla-peso de <a href="${esc(ficha.lwr.fuente)}" target="_blank" rel="noopener">FishBase</a>)</span><button type="button" class="btn" id="usar-peso">Usar este peso</button></div>`;
      aviso.querySelector('#usar-peso').addEventListener('click', () => {
        form.querySelector('#mas-datos').open = true;
        form.querySelector('#c-peso').value = Math.round(pe);
        pesoEsEstimado = true;
      });
    }
    if (ficha && PESCAREC.has(ficha.id))
      aviso.innerHTML += `<div class="callout c-info"><strong>Declárala en PescaREC</strong><span>${esc(ficha.nombre.split(' /')[0])}: si la pescas desde costa, se declara en la app PescaREC del Ministerio en las 24 horas siguientes al fin de la jornada, también si la sueltas.</span><a class="small" href="https://www.mapa.gob.es/ca/pesca/temas/pesca-maritima-de-recreo/pesca-rec" target="_blank" rel="noopener">Página oficial de PescaREC</a></div>`;
  };
  inEsp.addEventListener('input', comprobar);
  inTalla.addEventListener('input', comprobar);
  inZona.addEventListener('change', comprobar);
  comprobar();
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const fd = new FormData(form);
    const zona = fd.get('zona') || '';
    const fechaTxt = fd.get('fecha');
    const fecha = fechaTxt ? new Date(fechaTxt).getTime() : Date.now();
    const cerca = Math.abs(fecha - Date.now()) < 3 * 3600e3;
    try {
      diario.anadir({
        especie: String(fd.get('especie') || '').trim(),
        talla: parseFloat(fd.get('talla')) || null,
        peso: parseFloat(fd.get('peso')) || null,
        zona,
        tecnica: fd.get('tecnica') || '',
        senuelo: String(fd.get('senuelo') || '').trim(),
        notas: String(fd.get('notas') || '').trim(),
        suelta: fd.get('suelta') === 'on',
        peso_estimado: pesoEsEstimado && Boolean(parseFloat(fd.get('peso'))),
        foto: miniatura,
        fecha,
        condiciones: cerca ? condicionesAhora(zona) : null,
      });
      alCambiar && alCambiar('Captura guardada');
    } catch (e) {
      aviso.innerHTML = `<div class="callout c-bad"><strong>No se guardó</strong><span>${esc(e.message)}</span></div>`;
    }
  });
  el.querySelectorAll('[data-borrar]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.confirmar) {
        diario.borrar(b.dataset.borrar);
        alCambiar && alCambiar('Captura borrada');
      } else {
        b.dataset.confirmar = '1';
        b.textContent = '¿Seguro? Pulsa otra vez para borrar';
        setTimeout(() => {
          if (b.isConnected) {
            delete b.dataset.confirmar;
            b.textContent = 'Borrar';
          }
        }, 4000);
      }
    })
  );
  el.querySelector('#btn-exportar')?.addEventListener('click', () => diario.exportar());
  el.querySelector('#btn-borrar-diario')?.addEventListener('click', (ev) => {
    const b = ev.currentTarget;
    if (b.dataset.confirmar) {
      diario.borrarTodo();
      alCambiar && alCambiar('Diario borrado de este móvil');
    } else {
      b.dataset.confirmar = '1';
      b.textContent = '¿Seguro? Pulsa otra vez para borrarlo todo';
      setTimeout(() => {
        if (b.isConnected) {
          delete b.dataset.confirmar;
          b.textContent = 'Borrar todo el diario';
        }
      }, 4000);
    }
  });
  el.querySelector('#file-importar')?.addEventListener('change', async (ev) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    try {
      const n = diario.importar(await f.text());
      alCambiar && alCambiar(`${n} capturas importadas`);
    } catch (e) {
      alCambiar && alCambiar(`No se pudo cargar: ${e.message}`);
    }
  });
}
