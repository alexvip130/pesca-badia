// "Mis sitios": zonas favoritas, guardadas solo en este móvil.
import { leer, guardar } from './ui.js';

const CLAVE = 'pescabadia.favoritos.v1';
let lista = (() => {
  const v = leer(CLAVE, []);
  return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
})();

export const favoritos = () => lista.slice();
export const esFavorito = (id) => lista.includes(id);

/** Añade o quita una zona de "Mis sitios". Devuelve si queda como favorita. */
export function alternarFavorito(id) {
  lista = esFavorito(id) ? lista.filter((x) => x !== id) : [...lista, id];
  guardar(CLAVE, lista);
  return esFavorito(id);
}
