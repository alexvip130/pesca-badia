// Buscador y filtros del mapa: lógica pura, sin DOM, para poder probarla.
import { legalidadAhora, TECNICAS, TIPOS_ZONA } from './ui.js';

/** Minúsculas y sin acentos: «calvia» encuentra «Calvià» y «ponca» encuentra «Ponça». */
export const normalizar = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ç/g, 'c');

export const FILTROS_VACIOS = {
  texto: '',
  tecnica: '',
  municipio: '',
  tipo: '',
  especie: '',
  nivel: '',
  legalAhora: false,
  accesoDocumentado: false,
  distanciaMaxKm: 0,
  posicion: null, // { lat, lon } si el usuario compartió su ubicación
};

export function hayFiltros(f) {
  return Boolean(
    f.texto.trim() || f.tecnica || f.municipio || f.tipo || f.especie || f.nivel ||
    f.legalAhora || f.accesoDocumentado || (f.distanciaMaxKm && f.posicion)
  );
}

export function distanciaKm(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

const especieBase = (e) => normalizar(String(e?.especie || e || '').split(/[(/]/)[0].trim());

function textoZona(z) {
  return normalizar(
    [
      z.nombre,
      z.nombre_ca,
      z.municipio,
      TIPOS_ZONA[z.tipo] || z.tipo,
      ...(z.tecnicas || []).map((t) => TECNICAS[t] || t),
      ...(z.especies || []).map((e) => e.especie),
    ].join(' ')
  );
}

function coincideNivel(z, nivel) {
  if (!nivel) return true;
  if (nivel === 'principiantes') return Boolean(z.principiantes);
  return z.dificultad === nivel;
}

/**
 * Zonas que pasan los filtros. «Legal ahora» usa el mismo criterio que la ficha:
 * solo zonas legales en este momento según los datos de la app (fuera prohibidas,
 * sin contrastar, junto a un puerto y las bloqueadas por día u horario).
 * Con posición, ordena por cercanía; sin ella, por nombre.
 */
export function filtrarZonas(zonas, f, ahora = new Date()) {
  const tokens = normalizar(f.texto).split(/\s+/).filter(Boolean);
  const especie = normalizar(f.especie);
  const out = zonas.filter((z) => {
    if (tokens.length && !tokens.every((t) => textoZona(z).includes(t))) return false;
    if (f.tecnica && !(z.tecnicas || []).includes(f.tecnica)) return false;
    if (f.municipio && z.municipio !== f.municipio) return false;
    if (f.tipo && z.tipo !== f.tipo) return false;
    if (especie && !(z.especies || []).some((e) => especieBase(e).includes(especie) || especie.includes(especieBase(e)))) return false;
    if (!coincideNivel(z, f.nivel)) return false;
    if (f.legalAhora && legalidadAhora(z, ahora).nivel !== 'legal') return false;
    if (f.accesoDocumentado && !String(z.acceso || '').trim()) return false;
    if (f.distanciaMaxKm && f.posicion && distanciaKm(f.posicion.lat, f.posicion.lon, z.lat, z.lon) > f.distanciaMaxKm) return false;
    return true;
  });
  if (f.posicion) out.sort((a, b) => distanciaKm(f.posicion.lat, f.posicion.lon, a.lat, a.lon) - distanciaKm(f.posicion.lat, f.posicion.lon, b.lat, b.lon));
  else out.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return out;
}

/** Opciones para los selectores, derivadas de los datos (sin listas escritas a mano que se queden viejas). */
export function opcionesFiltros(zonas) {
  const municipios = [...new Set(zonas.map((z) => z.municipio).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const tipos = [...new Set(zonas.map((z) => z.tipo).filter(Boolean))].sort((a, b) =>
    (TIPOS_ZONA[a] || a).localeCompare(TIPOS_ZONA[b] || b, 'es')
  );
  const tecnicas = [...new Set(zonas.flatMap((z) => z.tecnicas || []))].sort((a, b) =>
    (TECNICAS[a] || a).localeCompare(TECNICAS[b] || b, 'es')
  );
  const conteo = new Map();
  for (const z of zonas)
    for (const e of z.especies || []) {
      const base = especieBase(e);
      if (base) conteo.set(base, (conteo.get(base) || 0) + 1);
    }
  const especies = [...conteo.entries()]
    .filter(([, n]) => n >= 3)
    .map(([base]) => base)
    .sort((a, b) => a.localeCompare(b, 'es'));
  return { municipios, tipos, tecnicas, especies };
}
