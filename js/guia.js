// Guía: especies, modalidades, montajes y nudos, y primeros pasos.
import { estado, tallaDe, vedaActivaDe } from './estado.js';
import { esc, num, enlace, badge, TECNICAS, MESES, mesActual, plano, tarjetaExperiencia, esRecomendable } from './ui.js';
import { pintarSitios } from './sitios.js';
import { todasExperiencias, cargarRemotas, formularioHTML, activarFormulario, moderacionHTML, activarModeracion, envioDisponible } from './experiencias.js';

const PESTANAS = [
  ['especies', 'Especies'],
  ['sitios', 'Elegir sitio'],
  ['modalidades', 'Modalidades'],
  ['montajes', 'Montajes y nudos'],
  ['experiencias', 'Experiencias'],
  ['empezar', 'Empezar'],
];

export function renderGuia(el, { especieAbierta = null, alAbrirZona } = {}) {
  el.innerHTML = `<div class="wrap">
    <div class="stack" style="gap:4px"><span class="eyebrow">Peces, técnicas y aparejos</span><h2>Guía</h2></div>
    <div class="seg seg-scroll" role="tablist" aria-label="Apartados de la guía">
      ${PESTANAS.map(([id, t]) => `<button type="button" role="tab" data-gtab="${id}" aria-selected="${estado.guiaTab === id}" aria-pressed="${estado.guiaTab === id}">${t}</button>`).join('')}
    </div>
    <div id="guia-cuerpo" class="stack" style="gap:16px"></div>
  </div>`;
  const cuerpo = el.querySelector('#guia-cuerpo');
  const pintar = () => {
    if (estado.guiaTab === 'especies') pintarEspecies(cuerpo, especieAbierta);
    else if (estado.guiaTab === 'modalidades') pintarModalidades(cuerpo);
    else if (estado.guiaTab === 'montajes') cuerpo.innerHTML = MONTAJES_HTML;
    else if (estado.guiaTab === 'experiencias') pintarExperiencias(cuerpo, alAbrirZona);
    else if (estado.guiaTab === 'sitios') pintarSitios(cuerpo, alAbrirZona);
    else pintarEmpezar(cuerpo, alAbrirZona);
  };
  el.querySelectorAll('[data-gtab]').forEach((b) =>
    b.addEventListener('click', () => {
      estado.guiaTab = b.dataset.gtab;
      especieAbierta = null;
      el.querySelectorAll('[data-gtab]').forEach((x) => {
        x.setAttribute('aria-selected', String(x === b));
        x.setAttribute('aria-pressed', String(x === b));
      });
      pintar();
    })
  );
  pintar();
}

// ---------- Especies ----------
const NIVELES = {
  'muy apreciado': 3,
  apreciado: 2,
  normal: 1,
  'poco apreciado': 0,
};
function culinario(vc) {
  if (!vc || !vc.nivel) return '';
  const n = NIVELES[plano(vc.nivel)] ?? null;
  if (n == null) return `<span class="small" style="color:var(--warn-txt);font-weight:700">${esc(vc.nivel)}</span>`;
  return `<span class="stars" aria-label="Cocina: ${esc(vc.nivel)}" title="Cocina: ${esc(vc.nivel)}">${'★'.repeat(n)}${'☆'.repeat(3 - n)}</span>`;
}
function textoFuente(x) {
  if (!x) return '';
  if (typeof x === 'string') return esc(x);
  return `${esc(x.texto || '')}${x.fuente || x.url ? ` <span class="small">(${enlace(x.url || x.fuente, 'fuente')})</span>` : ''}`;
}
function tarjetaEspecie(e, abierta, mes) {
  const t = tallaDe(e);
  const meses = Array.isArray(e.meses) ? e.meses : [];
  const vc = e.valor_culinario;
  const curiosidades = Array.isArray(e.curiosidades) ? e.curiosidades : [];
  const veda = vedaActivaDe(e);
  return `<details class="card sp-card" id="esp-${esc(e.id)}" ${abierta ? 'open' : ''}>
    <summary class="stack" style="gap:6px;cursor:pointer;list-style:none">
      ${e.imagen ? `<img class="sp-img" src="${esc(e.imagen.local || e.imagen.thumb)}" alt="${esc(e.nombre)}" loading="lazy" decoding="async">` : ''}
      <div class="entry">
        <span class="stack" style="gap:0"><span class="sp-name">${esc(e.nombre)}</span>
        <span class="muted small">${esc(e.nombre_ca || '')}${e.nombre_ca && e.cientifico ? ' · ' : ''}<em>${esc(e.cientifico || '')}</em></span></span>
        <span class="stack" style="gap:0;align-items:flex-end">${t && t.talla_cm != null ? `<span class="talla">${num(t.talla_cm)} cm</span><span class="muted small">talla mín.</span>` : ''}${t && t.reserva_cm ? `<span class="muted small">${num(t.reserva_cm)} cm en reserva</span>` : ''}${veda ? '<span class="pill s-rojo">En veda</span>' : ''}</span>
      </div>
      <div class="months" aria-label="Meses de más actividad">${MESES.map((m, i) => `<span class="${meses.includes(i + 1) ? 'on' : ''} ${i + 1 === mes ? 'hoy' : ''}">${m[0].toUpperCase()}</span>`).join('')}</div>
      <div class="row">${(e.tecnicas || []).slice(0, 4).map((x) => `<span class="chip tec">${esc(TECNICAS[x] || x)}</span>`).join('')}${culinario(vc)}</div>
    </summary>
    <div class="stack" style="gap:10px;margin-top:6px">
      ${veda ? `<div class="callout c-bad"><strong>En veda hoy</strong><span>${esc(veda.texto || '')}</span><span class="small">${badge(veda.etiqueta)} ${enlace(veda.url, veda.norma || 'Norma')}</span></div>` : ''}
      ${e.reconocer ? `<p><strong>Cómo reconocerla.</strong> ${esc(e.reconocer)}</p>` : ''}
      ${e.habitat ? `<p><strong>Dónde vive.</strong> ${esc(e.habitat)}</p>` : ''}
      ${e.senuelos_cebos ? `<p><strong>Señuelos y cebos.</strong> ${esc(e.senuelos_cebos)}</p>` : ''}
      ${e.condiciones ? `<p><strong>Cuándo.</strong> ${esc(e.condiciones)}</p>` : ''}
      ${vc ? `<div class="stack" style="gap:4px"><h4>En la cocina</h4>
        <p>${culinario(vc)} ${esc(vc.nivel || '')}${vc.como_se_come ? `. ${esc(vc.como_se_come)}` : ''}</p>
        ${vc.precauciones ? `<div class="callout c-warn"><span>${esc(vc.precauciones)}</span></div>` : ''}
        ${vc.fuente ? `<span class="small muted">${enlace(vc.fuente, 'Fuente')}</span>` : ''}</div>` : ''}
      ${curiosidades.length ? `<div class="stack" style="gap:4px"><h4>Curiosidades</h4><ul class="list">${curiosidades.map((c) => `<li class="small">${textoFuente(c)}</li>`).join('')}</ul></div>` : ''}
      ${e.nota_normativa || t ? `<div class="callout c-info"><strong>Normas</strong>${t && t.talla_cm != null ? `<span>Talla mínima: ${num(t.talla_cm)} cm · ${badge(t.etiqueta)} ${enlace(t.url, t.norma || 'norma')}</span>` : ''}${e.nota_normativa ? `<span>${esc(e.nota_normativa)}</span>` : ''}</div>` : ''}
      ${e.lwr ? `<p class="small muted">Peso orientativo con la fórmula de FishBase: 20 cm ≈ ${num(e.lwr.a * Math.pow(20, e.lwr.b))} g · 30 cm ≈ ${num(e.lwr.a * Math.pow(30, e.lwr.b))} g · 40 cm ≈ ${num(e.lwr.a * Math.pow(40, e.lwr.b))} g.</p>` : ''}
      ${e.imagen ? `<p class="small muted">Foto: ${esc(e.imagen.autor || 'autor sin indicar')} · ${e.imagen.licencia_url ? enlace(e.imagen.licencia_url, e.imagen.licencia || 'licencia') : esc(e.imagen.licencia || '')} · ${enlace(e.imagen.pagina, 'Wikimedia Commons')}</p>` : ''}
      ${(e.fuentes || []).length ? `<div class="sources">${badge(e.confianza)}${e.fuentes.map((f) => `<span>${enlace(f.url)}${f.tipo ? ` · ${esc(f.tipo)}` : ''}</span>`).join('')}</div>` : ''}
    </div>
  </details>`;
}
function pintarEspecies(cuerpo, abierta) {
  if (!estado.especies.length) {
    cuerpo.innerHTML = `<div class="vacio">Todavía no hay especies cargadas.</div>`;
    return;
  }
  const mes = mesActual();
  cuerpo.innerHTML = `
    <input type="search" id="buscar-especie" placeholder="Buscar: dorada, anjova, Sparus…" aria-label="Buscar especie">
    <div class="row">
      <button type="button" class="chip" id="solo-mes" aria-pressed="false">Solo las de este mes</button>
      ${['spinning', 'lrf', 'corcho', 'eging', 'surfcasting'].map((t) => `<button type="button" class="chip" data-ftec="${t}" aria-pressed="false">${TECNICAS[t]}</button>`).join('')}
    </div>
    <p class="muted small">Barra de meses: en verde, cuándo se pesca más desde costa en Mallorca, según pescadores y guías. Estrellas: lo apreciado que es en la cocina.</p>
    <div class="species-grid" id="lista-especies"></div>`;
  const lista = cuerpo.querySelector('#lista-especies');
  let soloMes = false;
  let tec = null;
  const filtrar = () => {
    const q = plano(cuerpo.querySelector('#buscar-especie').value);
    const items = estado.especies.filter((e) => {
      if (soloMes && !(e.meses || []).includes(mes)) return false;
      if (tec && !(e.tecnicas || []).includes(tec)) return false;
      if (!q) return true;
      return plano(`${e.nombre} ${e.nombre_ca} ${e.cientifico}`).includes(q);
    });
    lista.innerHTML = items.length ? items.map((e) => tarjetaEspecie(e, e.id === abierta, mes)).join('') : `<div class="vacio">Ninguna especie coincide.</div>`;
  };
  cuerpo.querySelector('#buscar-especie').addEventListener('input', filtrar);
  cuerpo.querySelector('#solo-mes').addEventListener('click', (ev) => {
    soloMes = !soloMes;
    ev.currentTarget.setAttribute('aria-pressed', String(soloMes));
    filtrar();
  });
  cuerpo.querySelectorAll('[data-ftec]').forEach((b) =>
    b.addEventListener('click', () => {
      tec = tec === b.dataset.ftec ? null : b.dataset.ftec;
      cuerpo.querySelectorAll('[data-ftec]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.ftec === tec)));
      filtrar();
    })
  );
  filtrar();
  if (abierta) setTimeout(() => document.getElementById(`esp-${abierta}`)?.scrollIntoView({ block: 'start' }), 60);
}

// ---------- Modalidades ----------
const DIFICULTAD = { facil: 'Fácil', media: 'Media', dificil: 'Difícil' };
function pintarModalidades(cuerpo) {
  if (!estado.modalidades.length) {
    cuerpo.innerHTML = `<div class="vacio">Todavía no hay modalidades cargadas.</div>`;
    return;
  }
  cuerpo.innerHTML = estado.modalidades
    .map(
      (m) => `<article class="card">
      <div class="entry"><span class="stack" style="gap:0"><h3>${esc(m.nombre)}</h3>${m.nombre_ca && m.nombre_ca !== m.nombre ? `<span class="muted small">${esc(m.nombre_ca)}</span>` : ''}</span>
      <span class="row" style="justify-content:flex-end">${m.tradicional ? '<span class="chip">Tradicional</span>' : ''}${m.dificultad ? `<span class="chip">${esc(DIFICULTAD[m.dificultad] || m.dificultad)}</span>` : ''}</span></div>
      ${m.descripcion ? `<p>${esc(m.descripcion)}</p>` : ''}
      <dl class="facts">
        ${m.equipo_basico ? `<dt>Equipo</dt><dd>${esc(m.equipo_basico)}</dd>` : ''}
        ${(m.especies_tipicas || []).length ? `<dt>Especies</dt><dd>${esc(m.especies_tipicas.join(', '))}</dd>` : ''}
        ${m.mejores_condiciones ? `<dt>Mejor con</dt><dd>${esc(m.mejores_condiciones)}</dd>` : ''}
        ${m.coste_aprox_equipo ? `<dt>Coste</dt><dd>${esc(m.coste_aprox_equipo)}</dd>` : ''}
      </dl>
      ${m.nota_legal ? `<div class="callout c-info"><span>${esc(m.nota_legal)}</span></div>` : ''}
      ${(m.fuentes || []).length ? `<div class="sources">${m.fuentes.map((f) => `<span>${enlace(f.url)}${f.tipo ? ` · ${esc(f.tipo)}` : ''}</span>`).join('')}</div>` : ''}
    </article>`
    )
    .join('');
}

// ---------- Montajes y nudos (contenido propio, orientativo) ----------
const T = (x, y, s, a = 'middle') => `<text x="${x}" y="${y}" font-size="11" text-anchor="${a}" fill="currentColor" font-family="Atkinson Hyperlegible, sans-serif">${s}</text>`;
const anzuelo = (x, y, s = 1) => `<path d="M${x} ${y} h${8 * s} q${6 * s} 0 ${6 * s} ${7 * s} q0 ${6 * s} -${6 * s} ${6 * s} q-${5 * s} 0 -${5 * s} -${5 * s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M${x + 3 * s} ${y + 8 * s} l-${2 * s} -${3 * s}" stroke="currentColor" stroke-width="1.6"/>`;
const nudo = (x, y) => `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" rx="2" fill="var(--buoy)"/>`;
const SVG = (alto, cuerpo) => `<div class="diagram"><svg viewBox="0 0 360 ${alto}" role="img">${cuerpo}</svg></div>`;

const MONTAJES = [
  {
    titulo: 'Cabeza plomada y vinilo',
    uso: 'LRF y spinning ligero',
    svg: SVG(90, `
      <line x1="10" y1="45" x2="120" y2="45" stroke="currentColor" stroke-width="3" stroke-dasharray="2 3"/>
      <line x1="120" y1="45" x2="250" y2="45" stroke="currentColor" stroke-width="1.4"/>
      ${nudo(120, 45)}${nudo(250, 45)}
      <circle cx="262" cy="45" r="7" fill="currentColor"/>
      <path d="M268 45c18-6 40-6 62-2 6 1 12 4 18 2-5 5-12 6-18 5-22-2-42-1-62-3z" fill="var(--posidonia)" opacity=".9"/>
      ${anzuelo(268, 44, 1.6)}
      ${T(62, 32, 'Trenzado (PE)')}${T(185, 32, 'Bajo de fluorocarbono')}${T(120, 68, 'Nudo FG')}${T(250, 68, 'Palomar')}${T(305, 72, 'Vinilo')}`),
    texto: 'Lo más versátil desde la escollera. Se lanza, se deja caer hasta el fondo contando segundos y se recoge con toques suaves.',
    material: 'Cabeza de 0,5 a 5 g según viento y fondo; vinilo de 1,5 a 3 pulgadas; bajo de fluoro de 0,16 a 0,22 mm y 60 a 100 cm.',
  },
  {
    titulo: 'Drop shot',
    uso: 'LRF en fondo de roca o junto a muros',
    svg: SVG(130, `
      <line x1="10" y1="30" x2="200" y2="30" stroke="currentColor" stroke-width="1.4"/>
      ${nudo(200, 30)}${anzuelo(200, 30, 1.4)}
      <path d="M214 34c14-4 30-4 46 0-16 5-31 4-46 0z" fill="var(--posidonia)"/>
      <line x1="200" y1="30" x2="200" y2="104" stroke="currentColor" stroke-width="1.2"/>
      <ellipse cx="200" cy="112" rx="7" ry="9" fill="currentColor"/>
      ${T(100, 20, 'Línea')}${T(250, 58, 'Anzuelo con vinilo')}${T(240, 92, '20 a 40 cm', 'start')}${T(150, 116, 'Plomo al final', 'end')}`),
    texto: 'El plomo toca fondo y el vinilo queda flotando por encima, a la altura que quieras. Engancha menos en la roca que un jig.',
    material: 'Anzuelo fino del 8 al 4 atado con palomar dejando una cola larga; plomo de 3 a 10 g.',
  },
  {
    titulo: 'Carolina ligera',
    uso: 'Rastrear arena y mixto, más lejos',
    svg: SVG(90, `
      <line x1="10" y1="45" x2="140" y2="45" stroke="currentColor" stroke-width="1.4"/>
      <path d="M90 38l26 7-26 7z" fill="currentColor"/>
      <circle cx="124" cy="45" r="4" fill="var(--sea)"/>
      <rect x="132" y="41" width="14" height="8" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/>
      <line x1="146" y1="45" x2="280" y2="45" stroke="currentColor" stroke-width="1.2"/>
      ${nudo(280, 45)}${anzuelo(280, 45, 1.4)}
      <path d="M294 49c16-4 34-4 50 0-17 5-34 4-50 0z" fill="var(--posidonia)"/>
      ${T(103, 30, 'Plomo de bala')}${T(124, 68, 'Bola')}${T(150, 30, 'Emerillón', 'start')}${T(213, 68, 'Bajo de 50 a 100 cm')}`),
    texto: 'El plomo corre libre por la línea y el vinilo viaja detrás, suelto y natural. Se recoge muy despacio arrastrando por el fondo.',
    material: 'Plomo de bala de 5 a 15 g, bola de cristal o plástico, emerillón pequeño, anzuelo offset o de LRF.',
  },
  {
    titulo: 'Corcho deslizante',
    uso: 'Pesca con cebo a media agua: oblada, sargo, mabra, salpa',
    svg: SVG(170, `
      <path d="M10 60c20-6 30 6 50 0s30 6 50 0 30 6 50 0 30 6 50 0 30 6 50 0 30 6 50 0" fill="none" stroke="var(--sea)" stroke-width="1.6"/>
      <line x1="180" y1="6" x2="180" y2="150" stroke="currentColor" stroke-width="1.2"/>
      <rect x="175" y="14" width="10" height="5" rx="2" fill="var(--buoy)"/>
      <circle cx="180" cy="25" r="3" fill="var(--sea)"/>
      <path d="M180 34c7 0 9 10 9 22s-2 24-9 24-9-12-9-24 2-22 9-22z" fill="var(--buoy)"/>
      <line x1="180" y1="34" x2="180" y2="46" stroke="#fff" stroke-width="2"/>
      <circle cx="180" cy="98" r="3.2" fill="currentColor"/><circle cx="180" cy="106" r="3.2" fill="currentColor"/>
      <rect x="176" y="114" width="8" height="10" rx="3" fill="none" stroke="currentColor" stroke-width="1.4"/>
      ${anzuelo(180, 150, 1.2)}
      <circle cx="191" cy="158" r="5" fill="var(--posidonia)"/>
      ${T(192, 19, 'Nudo tope', 'start')}${T(194, 52, 'Corcho', 'start')}${T(192, 106, 'Perdigones', 'start')}${T(192, 123, 'Emerillón', 'start')}${T(203, 162, 'Cebo', 'start')}
      ${T(165, 120, 'La profundidad la marca', 'end')}${T(165, 134, 'el nudo tope', 'end')}`),
    texto: 'El corcho corre por la línea hasta el nudo tope: así pescas a 2 o 6 metros con la misma caña. Si el corcho se hunde o se tumba, es picada.',
    material: 'Corcho de 2 a 6 g, nudo tope de hilo, bola, perdigones para equilibrar, bajo fino y anzuelo pequeño. Cebo: gamba, pan, masilla o tita.',
  },
  {
    titulo: 'Eging (calamar)',
    uso: 'Calamar y sepia, sobre todo al anochecer',
    svg: SVG(90, `
      <line x1="10" y1="45" x2="110" y2="45" stroke="currentColor" stroke-width="3" stroke-dasharray="2 3"/>
      <line x1="110" y1="45" x2="240" y2="45" stroke="currentColor" stroke-width="1.4"/>
      ${nudo(110, 45)}
      <path d="M240 45l8-4v8z" fill="none" stroke="currentColor" stroke-width="1.6"/>
      <path d="M252 45c10-10 50-12 72-6 6 2 6 10 0 12-22 6-62 4-72-6z" fill="var(--buoy)"/>
      <path d="M326 40l12-6M326 45h14M326 50l12 6M332 38l6-8M332 52l6 8" stroke="currentColor" stroke-width="1.4"/>
      ${T(60, 32, 'Trenzado (PE)')}${T(175, 32, 'Fluoro de 1,5 a 3 m')}${T(244, 68, 'Grapa')}${T(290, 72, 'Egi (señuelo)')}`),
    texto: 'Lanza, deja hundir el egi contando, da dos o tres tirones secos hacia arriba y deja que caiga en pausa: el calamar suele atacar en la caída.',
    material: 'Egi de talla 2,5 a 3,5; grapa sin emerillón; fluoro de 0,20 a 0,30 mm.',
  },
  {
    titulo: 'Bajo de surfcasting (dos anzuelos)',
    uso: 'Playa con algo de ola: herreras, lenguados, doradas',
    svg: SVG(160, `
      <line x1="170" y1="6" x2="170" y2="130" stroke="currentColor" stroke-width="1.4"/>
      <line x1="170" y1="45" x2="230" y2="60" stroke="currentColor" stroke-width="1.1"/>${anzuelo(230, 60, 1.2)}
      <line x1="170" y1="90" x2="230" y2="105" stroke="currentColor" stroke-width="1.1"/>${anzuelo(230, 105, 1.2)}
      ${nudo(170, 45)}${nudo(170, 90)}
      <path d="M170 132l-9 6 9 18 9-18z" fill="currentColor"/>
      ${T(155, 20, 'Línea madre', 'end')}${T(255, 64, 'Brazoladas', 'start')}${T(155, 150, 'Plomo de 80 a 150 g', 'end')}`),
    texto: 'El plomo fija el aparejo en la arena y los anzuelos con cebo quedan en el fondo. Se deja la caña en un soporte y se vigila la puntera.',
    material: 'Caña larga de 3,9 a 4,5 m, plomo según corriente y ola, brazoladas de 30 a 60 cm. Cebos: gusano (tita, coreano), sardina, gamba.',
  },
];

const NUDOS = [
  {
    titulo: 'Palomar',
    uso: 'Atar anzuelos, grapas y cabezas plomadas. Muy fuerte y fácil.',
    pasos: [
      'Dobla 15 a 20 cm de línea y pasa el doble por el ojo del anzuelo.',
      'Haz un nudo simple con el doble, sin apretar.',
      'Pasa el anzuelo por dentro del lazo que sobra.',
      'Moja, aprieta tirando de los dos cabos a la vez y corta el sobrante.',
    ],
  },
  {
    titulo: 'Clinch mejorado',
    uso: 'Monofilamento o fluoro a anzuelo o emerillón.',
    pasos: [
      'Pasa la línea por el ojo y deja unos 15 cm de cabo.',
      'Da de 5 a 7 vueltas con el cabo alrededor de la línea (menos vueltas cuanto más gruesa).',
      'Pasa el cabo por el primer lazo, junto al ojo, y luego por el lazo grande que se ha formado.',
      'Moja, aprieta despacio y corta.',
    ],
  },
  {
    titulo: 'Nudo FG',
    uso: 'Unir el trenzado con el bajo de fluoro. Es el más fino y pasa bien por las anillas.',
    pasos: [
      'Mantén el trenzado tenso (sujeto con los dientes o atado a algo fijo).',
      'Cruza el fluoro por delante y por detrás del trenzado de forma alterna, de 15 a 20 veces: el trenzado queda enrollado sobre el fluoro.',
      'Sujeta con dos o tres medios nudos del trenzado sobre el fluoro, moja y aprieta con fuerza.',
      'Remata con varios medios nudos más, corta el fluoro sobrante y cierra con unos medios nudos sobre el propio trenzado.',
    ],
  },
];

const MONTAJES_HTML = `
  <div class="callout c-info"><span>Medidas orientativas de uso habitual en costa. Ajusta los pesos al viento y a la profundidad del día.</span></div>
  ${MONTAJES.map((m) => `<article class="card"><div class="stack" style="gap:2px"><h3>${m.titulo}</h3><span class="muted small">${m.uso}</span></div>${m.svg}<p>${m.texto}</p><p class="small"><strong>Material.</strong> ${m.material}</p></article>`).join('')}
  <h3>Nudos básicos</h3>
  ${NUDOS.map((n) => `<article class="card"><div class="stack" style="gap:2px"><h3>${n.titulo}</h3><span class="muted small">${n.uso}</span></div><ol class="steps">${n.pasos.map((p) => `<li>${p}</li>`).join('')}</ol></article>`).join('')}
  <p class="muted small">Practica los nudos en casa antes de salir. Moja siempre el nudo antes de apretarlo: el calor del roce debilita la línea.</p>`;

// ---------- Experiencias de pescadores locales ----------
function pintarExperiencias(cuerpo, alAbrirZona, recargar = true) {
  const lista = todasExperiencias();
  const nombre = (x) => estado.zonas.find((z) => z.id === x.zona)?.nombre || x.zona_nombre || x.zona;
  const filtro = cuerpo.dataset.filtroZona || '';
  const visibles = filtro ? lista.filter((x) => x.zona === filtro) : lista;
  const zonasCon = [...new Set(lista.map((x) => x.zona))];
  cuerpo.innerHTML = `
    <p class="small">Lo que cuentan pescadores de la zona: dónde se ponen, con qué técnica pescan y qué sale. Es experiencia personal, revisada antes de publicarse, no una norma ni una garantía de capturas.</p>
    ${formularioHTML()}
    ${zonasCon.length > 1 ? `<div class="field"><label for="exp-filtro">Ver experiencias de</label><select id="exp-filtro"><option value="">Todas las zonas</option>${zonasCon.map((id) => `<option value="${esc(id)}" ${filtro === id ? 'selected' : ''}>${esc(nombre({ zona: id }))}</option>`).join('')}</select></div>` : ''}
    ${visibles.length
      ? visibles.map((x) => `${tarjetaExperiencia(x, nombre(x))}<div class="row" style="margin-top:-8px"><button type="button" class="btn" data-zona="${esc(x.zona)}">Ver la zona en el mapa</button></div>`).join('')
      : '<div class="vacio">Todavía no hay experiencias.</div>'}
    ${envioDisponible() ? '' : '<div class="callout c-info"><strong>¿Pescas por aquí?</strong><span>Cuéntale tu experiencia a quien mantiene la app para que la añada.</span></div>'}
    ${moderacionHTML()}`;
  cuerpo.querySelectorAll('[data-zona]').forEach((b) => b.addEventListener('click', () => alAbrirZona && alAbrirZona(b.dataset.zona)));
  cuerpo.querySelector('#exp-filtro')?.addEventListener('change', (ev) => {
    cuerpo.dataset.filtroZona = ev.target.value;
    pintarExperiencias(cuerpo, alAbrirZona, false);
  });
  activarFormulario(cuerpo);
  activarModeracion(cuerpo, () => pintarExperiencias(cuerpo, alAbrirZona, false));
  // Venimos de "Contar mi experiencia" en la ficha de una zona: formulario abierto y zona elegida.
  if (estado.expZonaPendiente) {
    const det = cuerpo.querySelector('#exp-enviar');
    const sel = cuerpo.querySelector('#exp-zona');
    if (det && sel) {
      det.open = true;
      sel.value = estado.expZonaPendiente;
      det.scrollIntoView({ block: 'start' });
      cuerpo.querySelector('#exp-texto')?.focus({ preventScroll: true });
    }
    estado.expZonaPendiente = null;
  }
  if (recargar) cargarRemotas().then(() => {
    if (cuerpo.isConnected && estado.guiaTab === 'experiencias' && !cuerpo.querySelector('#exp-enviar[open]') && !cuerpo.querySelector('#exp-moderar[open]')) pintarExperiencias(cuerpo, alAbrirZona, false);
  });
}

// ---------- Empezar ----------
function pintarEmpezar(cuerpo, alAbrirZona) {
  // Para empezar, solo zonas recomendables: nunca prohibidas, sin datos, sin contrastar ni junto a un puerto.
  const faciles = estado.zonas.filter((z) => (z.principiantes || z.dificultad === 'facil') && esRecomendable(z)).slice(0, 6);
  cuerpo.innerHTML = `
    <article class="card">
      <h3>Tu primera salida, paso a paso</h3>
      <ol class="steps">
        <li>Saca la licencia de pesca recreativa (mira el apartado Normas).</li>
        <li>Abre <a href="#hoy">Hoy</a>: busca semáforo verde y, si puedes, viento de tierra (agua más tranquila).</li>
        <li>Elige una zona fácil y segura, como un paseo o una escollera ancha.</li>
        <li>Ve al amanecer o al atardecer: son las horas con más actividad según casi todos los pescadores.</li>
        <li>Empieza con una cabeza plomada de 1 a 3 g y un vinilo pequeño (mira Montajes).</li>
        <li>Mide lo que saques y devuelve lo que no llegue a la talla mínima.</li>
        <li>Llévate tu basura y los restos de sedal.</li>
      </ol>
    </article>
    ${faciles.length ? `<article class="card"><h3>Zonas para empezar</h3><p class="small muted">Solo zonas con datos y normas contrastadas, lejos de puertos. En playas, recuerda el horario de temporada de baño.</p><div class="row">${faciles.map((z) => `<button type="button" class="chip" data-zona="${z.id}">${esc(z.nombre)}</button>`).join('')}</div></article>` : ''}
    <article class="card">
      <h3>Equipo básico</h3>
      <dl class="facts">
        <dt>LRF</dt><dd>Caña de 1,8 a 2,3 m para señuelos de 0,5 a 8 g, carrete del tamaño 1000 a 2500, trenzado PE 0,3 a 0,6 y bajo de fluoro de 0,16 a 0,20 mm.</dd>
        <dt>Spinning</dt><dd>Caña de 2,4 a 2,7 m para 7 a 30 g, carrete del 3000 al 4000, trenzado PE 0,8 a 1,2 y bajo de fluoro de 0,25 a 0,35 mm.</dd>
        <dt>Señuelos</dt><dd>Cabezas plomadas y vinilos pequeños, un par de minnows de 9 a 12 cm, un popper o stickbait y un par de egis para la temporada de calamar.</dd>
        <dt>Otros</dt><dd>Alicates, salabre o gancho, cinta métrica, frontal con luz roja, calzado que no resbale.</dd>
      </dl>
      <p class="muted small">Medidas orientativas, de uso común en la costa mediterránea. En una tienda de pesca de la zona te pueden ajustar el equipo a tu presupuesto.</p>
    </article>
    <article class="card">
      <h3>Seguridad en la roca</h3>
      <ul class="list">
        <li>No te pongas en roca baja ni en el extremo de una escollera con mar de fondo, aunque no haga viento: las series de olas llegan de golpe.</li>
        <li>Nunca des la espalda al mar y ten siempre una salida por detrás.</li>
        <li>Calzado con suela que agarre en roca mojada y con algas.</li>
        <li>De noche, frontal y mejor acompañado. Avisa a alguien de dónde vas.</li>
        <li>Emergencias: <strong>112</strong>.</li>
      </ul>
    </article>
    <article class="card">
      <h3>Buenas prácticas</h3>
      <ul class="list">
        <li>Si vas a devolver el pez, mójate las manos, no le toques las branquias y suéltalo rápido. Un desanzuelador ayuda.</li>
        <li>El sedal abandonado mata aves y tortugas: guárdalo y tíralo en casa.</li>
        <li>Deja espacio a otros pescadores y a los bañistas.</li>
      </ul>
    </article>`;
  cuerpo.querySelectorAll('[data-zona]').forEach((b) => b.addEventListener('click', () => alAbrirZona && alAbrirZona(b.dataset.zona)));
}
