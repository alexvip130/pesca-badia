// Guía «Elegir sitio»: qué buscar en un sitio y qué sitios van para qué especies.
// Mezcla consejos con fuente (blog local y guías) con un recuento hecho con las zonas y especies de la app.
import { estado, especiePorNombre } from './estado.js';
import { esc, enlace, TECNICAS, TIPOS_ZONA, esRecomendable } from './ui.js';

const BLOG = 'https://lugaresdepescamallorca.weebly.com';

// Qué buscar al llegar. Cada consejo con su fuente.
const PISTAS = [
  ['Corrientes', 'Si hay una corriente marcada, suele haber pescado cerca: los peces la usan para moverse.', `${BLOG}/consejos-de-pesca.html`],
  ['Arena con conchas', 'Una playa con muchas conchas indica almejas y mejillones, comida favorita de dorada, sargo y herrera.', `${BLOG}/consejos-de-pesca.html`],
  ['Olas que rompen siempre en el mismo punto', 'Si lejos de la orilla la ola rompe una y otra vez en el mismo sitio, debajo hay una roca a la que acuden los peces a comer: lanza hacia allí.', `${BLOG}/consejos-de-pesca.html`],
  ['La espuma cercana y sus canales', 'Con mar movida, los depredadores como la lubina cazan en la espuma cerca de la orilla y en los canales que abre la corriente; un error habitual es lanzar demasiado lejos.', 'https://www.fishingworldguide.com/es/watertypes/surf-zone'],
  ['Desembocaduras y fondos mixtos', 'La lubina entra en las desembocaduras porque soporta bien el agua menos salada; las zonas de roca entre arena (y los bordes de la posidonia) dan comida y refugio a muchas especies.', 'https://mercasa.es/media/productos/Lubina.pdf'],
];

// Notas por especie del blog local de pesca de Mallorca (resumidas).
const NOTAS_LOCALES = [
  ['Lubina', 'Tanto en grandes arenales, con lances muy largos, como en costa de roca a spinning con lances cortos. Según el blog, caza sobre todo de noche (de 1:00 a 5:00); las grandes, en invierno.', `${BLOG}/lubina.html`],
  ['Dorada', 'Sobre todo en playas grandes de arena, con lances largos (100-150 m). Mejor muy temprano y en otoño.', `${BLOG}/dorada.html`],
  ['Herrera', 'En arenales cerca de algún espigón, con el agua tranquila (evita el oleaje fuerte). Llega en primavera; no hace falta lanzar lejos.', `${BLOG}/herrera.html`],
  ['Lisa', 'Todo el año en los alrededores de los puertos. Recuerda: dentro de la instalación portuaria no se puede pescar.', `${BLOG}/lisa.html`],
  ['Anjova', 'En invierno y primavera, cuando se acerca a la costa. A spinning con señuelos grandes y recogida rápida, o a surfcasting con cebo vivo.', `${BLOG}/anjova.html`],
  ['Barracuda', 'Spinning ligero con señuelo de superficie al amanecer y al anochecer.', `${BLOG}/barrakuda.html`],
  ['Bacoreta', 'Vive entre 20 y 80 m y se pesca sobre todo desde barco; en verano se acerca a la costa en bancos.', `${BLOG}/bacoreta.html`],
];

const ORDEN_TIPOS = ['playa', 'escollera', 'roca', 'cala', 'cabo', 'paseo'];

/** Recuento con las zonas de la app: por tipo de sitio, qué especies y técnicas citan sus fuentes. */
export function recuentoPorTipo(zonas = estado.zonas || []) {
  const tipos = new Map();
  for (const z of zonas) {
    if (z.sin_datos_pesca || z.aviso === 'prohibido') continue;
    const t = z.tipo || 'roca';
    if (!tipos.has(t)) tipos.set(t, { zonas: 0, especies: new Map(), tecnicas: new Map() });
    const d = tipos.get(t);
    d.zonas++;
    const vistas = new Set();
    for (const e of z.especies || []) {
      const ficha = especiePorNombre(e.especie);
      const clave = ficha ? ficha.id : String(e.especie || '').toLowerCase().split(/[ (/]/)[0];
      if (!clave || vistas.has(clave)) continue;
      vistas.add(clave);
      const nombre = ficha ? ficha.nombre.split(' /')[0] : e.especie;
      d.especies.set(clave, { nombre, n: (d.especies.get(clave)?.n || 0) + 1, id: ficha?.id || null });
    }
    for (const tec of new Set(z.tecnicas || [])) d.tecnicas.set(tec, (d.tecnicas.get(tec) || 0) + 1);
  }
  return [...tipos.entries()]
    .sort((a, b) => (ORDEN_TIPOS.indexOf(a[0]) + 99) % 99 - (ORDEN_TIPOS.indexOf(b[0]) + 99) % 99)
    .map(([tipo, d]) => ({
      tipo,
      zonas: d.zonas,
      especies: [...d.especies.values()].sort((x, y) => y.n - x.n),
      tecnicas: [...d.tecnicas.entries()].sort((x, y) => y[1] - x[1]).map(([t]) => t),
    }));
}

/** Para una especie: zonas de la app donde la citan sus fuentes. */
function zonasDeEspecie(id, zonas = estado.zonas || []) {
  return zonas.filter((z) => esRecomendable(z) && (z.especies || []).some((e) => especiePorNombre(e.especie)?.id === id));
}

const primeraFrase = (t) => String(t || '').split(/(?<=\.)\s/)[0];

export function pintarSitios(cuerpo, alAbrirZona) {
  const recuento = recuentoPorTipo();
  const conZonas = (estado.especies || [])
    .map((e) => ({ e, zs: zonasDeEspecie(e.id) }))
    .filter((x) => x.zs.length)
    .sort((a, b) => b.zs.length - a.zs.length)
    .slice(0, 14);
  const notaDe = (e) => NOTAS_LOCALES.find(([n]) => especiePorNombre(n)?.id === e.id);

  cuerpo.innerHTML = `
    <p class="small">Cómo elegir un buen sitio y qué especies puedes esperar en cada tipo de costa. Son consejos de pescadores y datos de las fuentes de cada zona: ayudan a elegir, pero no garantizan capturas.</p>

    <section class="card stack" style="gap:10px">
      <h3>Qué buscar al llegar a un sitio</h3>
      <ul class="list">${PISTAS.map(([t, txt, url]) => `<li class="stack" style="gap:2px"><strong>${esc(t)}</strong><span class="small">${esc(txt)}</span><span class="small muted">${enlace(url, 'Fuente')}</span></li>`).join('')}</ul>
    </section>

    <section class="card stack" style="gap:10px">
      <h3>Qué sitio para qué especie</h3>
      <p class="small muted">Recuento hecho con las zonas de la app: cuántas zonas de cada tipo citan cada especie en sus fuentes (sin contar las prohibidas ni las que no tienen datos de pesca). Con pocas zonas, tómalo como orientación.</p>
      ${recuento.map((r) => `<div class="stack" style="gap:4px">
        <h4>${esc(TIPOS_ZONA[r.tipo] || r.tipo)} <span class="muted small">· ${r.zonas} ${r.zonas === 1 ? 'zona' : 'zonas'}</span></h4>
        ${r.especies.length ? `<div class="row">${r.especies.slice(0, 7).map((s) => (s.id ? `<button type="button" class="chip" data-especie-sitio="${esc(s.id)}">${esc(s.nombre)} · ${s.n}</button>` : `<span class="chip">${esc(s.nombre)} · ${s.n}</span>`)).join('')}</div>` : '<p class="small muted">Sus fuentes no citan especies.</p>'}
        ${r.tecnicas.length ? `<span class="small muted">Técnicas más citadas: ${esc(r.tecnicas.slice(0, 4).map((t) => TECNICAS[t] || t).join(', '))}</span>` : ''}
      </div>`).join('')}
    </section>

    <section class="card stack" style="gap:10px">
      <h3>Dónde buscar cada especie</h3>
      <p class="small muted">Las especies más citadas en las zonas de la app. «Dónde vive» sale de su ficha de la Guía (FishBase y otras fuentes); la nota local, del blog de pesca de Mallorca.</p>
      <ul class="list">${conZonas.map(({ e, zs }) => {
        const nota = notaDe(e);
        return `<li class="stack" style="gap:4px">
          <strong>${esc(e.nombre)}</strong>
          ${e.habitat ? `<span class="small"><strong>Dónde vive:</strong> ${esc(primeraFrase(e.habitat))}</span>` : ''}
          ${nota ? `<span class="small"><strong>En Mallorca:</strong> ${esc(nota[1])} <span class="muted">(${enlace(nota[2], 'blog local')})</span></span>` : ''}
          <div class="row">${zs.slice(0, 4).map((z) => `<button type="button" class="chip" data-zona="${esc(z.id)}">${esc(z.nombre.split(' (')[0])}</button>`).join('')}${zs.length > 4 ? `<span class="small muted">y ${zs.length - 4} más</span>` : ''}</div>
        </li>`;
      }).join('')}</ul>
    </section>

    <section class="card stack" style="gap:8px">
      <h3>Cómo usar la app para encontrarlos</h3>
      <ul class="list small">
        <li><strong>Mapa → Profundidad y Posidonia:</strong> busca dónde cambia el fondo cerca de la orilla y los bordes de la pradera.</li>
        <li><strong>Ficha de zona → Resumen:</strong> te dice si el viento entra de cara o de tierra y si la ola llega de frente; con viento de tierra la costa suele estar más abrigada.</li>
        <li><strong>Plan para hoy:</strong> la mejor técnica y hora de las próximas 12 horas en ese sitio, con las especies de temporada.</li>
        <li><strong>Mis sitios y el diario:</strong> guarda los que te funcionan y apunta cada captura: con el tiempo verás tus mejores condiciones.</li>
      </ul>
    </section>

    <section class="card stack" style="gap:8px">
      <h3>Antes de elegir: normas y seguridad</h3>
      <ul class="list small">
        <li>Dentro de los puertos y sus canales no se puede pescar; en los de la Autoridad Portuaria (Palma, Alcúdia), tampoco desde muelles y diques.</li>
        <li>En las playas, del 1 de mayo al 30 de septiembre está prohibido de 7:00 a 22:00 (en Santa Margalida, hasta el 31 de octubre y en Semana Santa), y siempre a menos de 100 m de bañistas.</li>
        <li>Reservas marinas y parques tienen sus reglas: en el Parque de Mondragó y en el Torrent de Pareis (sa Calobra) no se puede pescar desde la costa.</li>
        <li>En la roca, mira el mar antes de bajar, evita las bajadas largas con mal tiempo y, si vas solo, usa «Compartir mi salida».</li>
      </ul>
      <a class="small" href="#normas">Ver todas las normas</a>
    </section>

    <section class="card stack" style="gap:8px">
      <h3>Qué apuntar para aprender tus sitios</h3>
      <p class="small">En cada captura (y también en los días sin nada): zona, hora, viento y ola, color del agua, cebo o señuelo, y dónde exactamente picó (borde de roca, espuma, canal, junto a la posidonia). El diario guarda solo las condiciones del momento; tú añade lo que viste.</p>
    </section>

    <p class="disclaimer">Fuentes: ${enlace(`${BLOG}/consejos-de-pesca.html`, 'Lugares de pesca en Mallorca')} (consejos y fichas por especie), ${enlace('https://www.fishingworldguide.com/es/watertypes/surf-zone', 'Fishing World Guide')}, ${enlace('https://mercasa.es/media/productos/Lubina.pdf', 'Mercasa (lubina)')} y las fuentes de cada zona y especie de la app.</p>`;

  cuerpo.querySelectorAll('[data-zona]').forEach((b) => b.addEventListener('click', () => alAbrirZona && alAbrirZona(b.dataset.zona)));
  cuerpo.querySelectorAll('[data-especie-sitio]').forEach((b) =>
    b.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('pescabadia:abrir-especie', { detail: b.dataset.especieSitio }));
    })
  );
}
