// Diario de capturas guardado en este dispositivo, con copia de seguridad en archivo.
import { leer, guardar, plano } from './ui.js';

const CLAVE = 'pescabadia.diario.v1';

export function listar() {
  const l = leer(CLAVE, []);
  return Array.isArray(l) ? l : [];
}

function nuevoId() {
  return (crypto.randomUUID && crypto.randomUUID()) || `c${Date.now()}${Math.random().toString(16).slice(2, 8)}`;
}

export function anadir(captura) {
  const lista = listar();
  const c = { ...captura, id: nuevoId(), creado: Date.now() };
  lista.unshift(c);
  lista.sort((a, b) => (b.fecha || 0) - (a.fecha || 0));
  if (!guardar(CLAVE, lista)) throw new Error('No se pudo guardar en este dispositivo (almacenamiento lleno o bloqueado).');
  return c;
}

export function borrar(id) {
  guardar(CLAVE, listar().filter((c) => c.id !== id));
}

/** Borra todo el diario de este dispositivo. No toca ninguna copia descargada. */
export function borrarTodo() {
  guardar(CLAVE, []);
}

/** Combina un archivo importado con lo que ya hay, sin duplicar por id. */
export function importar(texto) {
  const datos = JSON.parse(texto);
  const entrantes = Array.isArray(datos) ? datos : datos.capturas;
  if (!Array.isArray(entrantes)) throw new Error('El archivo no tiene capturas.');
  const lista = listar();
  const ids = new Set(lista.map((c) => c.id));
  let nuevas = 0;
  for (const c of entrantes) {
    if (!c || typeof c !== 'object' || !c.especie) continue;
    const limpio = {
      id: typeof c.id === 'string' ? c.id : nuevoId(),
      especie: String(c.especie).slice(0, 80),
      talla: Number(c.talla) || null,
      peso: Number(c.peso) || null,
      zona: c.zona ? String(c.zona).slice(0, 80) : '',
      tecnica: c.tecnica ? String(c.tecnica).slice(0, 30) : '',
      senuelo: c.senuelo ? String(c.senuelo).slice(0, 120) : '',
      notas: c.notas ? String(c.notas).slice(0, 1000) : '',
      suelta: Boolean(c.suelta),
      peso_estimado: Boolean(c.peso_estimado),
      foto: typeof c.foto === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(c.foto) && c.foto.length < 120000 ? c.foto : null,
      fecha: Number(c.fecha) || Date.now(),
      condiciones: c.condiciones && typeof c.condiciones === 'object' ? c.condiciones : null,
      creado: Number(c.creado) || Date.now(),
    };
    if (ids.has(limpio.id)) continue;
    ids.add(limpio.id);
    lista.push(limpio);
    nuevas++;
  }
  lista.sort((a, b) => (b.fecha || 0) - (a.fecha || 0));
  guardar(CLAVE, lista);
  return nuevas;
}

export function exportar() {
  const datos = { app: 'Pesca Badia', version: 1, exportado: new Date().toISOString(), capturas: listar() };
  const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `diario-pesca-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function contar(lista, clave) {
  const m = new Map();
  for (const c of lista) {
    const v = typeof clave === 'function' ? clave(c) : c[clave];
    if (!v) continue;
    const k = String(v).trim();
    if (!k) continue;
    const kk = plano(k);
    const prev = m.get(kk) || { nombre: k, n: 0 };
    prev.n++;
    m.set(kk, prev);
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
}

export function estadisticas(lista = listar()) {
  return {
    total: lista.length,
    sueltas: lista.filter((c) => c.suelta).length,
    especies: contar(lista, 'especie'),
    senuelos: contar(lista, 'senuelo'),
    zonas: contar(lista, 'zona'),
    vientos: contar(lista, (c) => c.condiciones?.viento_nombre),
    lunas: contar(lista, (c) => c.condiciones?.luna),
    mayor: lista.filter((c) => c.talla).sort((a, b) => b.talla - a.talla)[0] || null,
  };
}
