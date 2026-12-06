// Tema de la app (06/12/2026): abre en oscuro «Noche de escollera». El botón pasa por oscuro,
// claro y noche (rojo). El modo automático ya no existe: quien lo tuviera guardado pasa a oscuro.
export const TEMAS = ['dark', 'light', 'noche'];
export const NOMBRE_TEMA = { dark: 'oscuro', light: 'claro', noche: 'noche (rojo)' };
/** Color de la barra del sistema en el móvil para cada tema. */
export const COLOR_BARRA = { dark: '#08151d', light: '#0b4f6c', noche: '#000000' };

/** Tema con el que se abre la app según lo guardado (null, «auto» o desconocido: oscuro). */
export const temaInicial = (guardado) => (TEMAS.includes(guardado) ? guardado : 'dark');

/** Siguiente tema al pulsar el botón. */
export const siguienteTema = (t) => TEMAS[(TEMAS.indexOf(t) + 1) % TEMAS.length];
