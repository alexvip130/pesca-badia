// Pruebas del P0 (seguridad y puntuación). Ejecutar: node tests/p0.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { esRecomendable, restriccionAhora, legalidadAhora } from '../js/ui.js';
import { estado } from '../js/estado.js';
import { mejoresZonas } from '../js/puntuacion.js';
import { renderZona } from '../js/vistas.js';

const zona = (extra = {}) => ({ id: 'x', nombre: 'Zona X', municipio: 'Palma', lat: 39.5, lon: 2.6, tipo: 'roca', mira: 180, tecnicas: ['spinning'], ...extra });

// Solo se recomienda lo contrastado y lejos de puertos.
assert.equal(esRecomendable(zona()), true);
assert.equal(esRecomendable(zona({ aviso: 'playa', playa: true })), true);
assert.equal(esRecomendable(zona({ aviso: 'reserva' })), true);
for (const extra of [{ aviso: 'prohibido' }, { aviso: 'puerto' }, { aviso: 'verificar' }, { sin_datos_pesca: true }]) {
  assert.equal(esRecomendable(zona(extra)), false, JSON.stringify(extra));
}

// Legalidad según día y hora (Europe/Madrid). 14/12/2026 es lunes; 15, martes; 18, viernes.
const lunes = new Date('2026-12-14T11:00:00Z');
const martes = new Date('2026-12-15T11:00:00Z');
const viernes = new Date('2026-12-18T11:00:00Z');
assert.equal(restriccionAhora(zona({ dias_badia: true }), lunes)?.nivel, 'rojo');
assert.equal(restriccionAhora(zona({ dias_badia: true }), martes), null);
assert.equal(restriccionAhora(zona({ dias_llevant: true }), viernes)?.nivel, 'rojo');
assert.equal(restriccionAhora(zona({ dias_llevant: true }), martes), null);

// Playas en temporada de baño: prohibido de 7:00 a 22:00, legal de noche.
const playa = zona({ aviso: 'playa', playa: true, tipo: 'playa' });
assert.equal(legalidadAhora(playa, new Date('2026-07-15T10:00:00Z')).nivel, 'no-ahora');
assert.equal(legalidadAhora(playa, new Date('2026-07-15T21:00:00Z')).nivel, 'legal');
assert.equal(legalidadAhora(zona({ aviso: 'verificar' }), martes).nivel, 'sin-contrastar');
assert.equal(legalidadAhora(zona({ aviso: 'puerto' }), martes).nivel, 'solo-fuera');
assert.equal(legalidadAhora(zona({ aviso: 'prohibido' }), martes).nivel, 'prohibido');

// Las recomendaciones excluyen prohibidas, sin datos, sin contrastar y junto a un puerto,
// aunque tengan las mejores condiciones.
const ahora = Date.now();
const hora = { t: ahora, ola: 0.4, viento: 5, racha: 7, dir: 0, codigo: 0 };
const candidatas = [
  zona({ id: 'buena', nombre: 'Buena' }),
  zona({ id: 'prohibida', nombre: 'Prohibida', aviso: 'prohibido' }),
  zona({ id: 'puerto', nombre: 'Puerto', aviso: 'puerto' }),
  zona({ id: 'verificar', nombre: 'Verificar', aviso: 'verificar' }),
  zona({ id: 'sin-datos', nombre: 'Sin datos', sin_datos_pesca: true }),
];
estado.zonas = candidatas;
estado.tiempo = { puntos: candidatas.map((z) => ({ id: z.id })) };
estado.series = candidatas.map(() => [hora]);
assert.deepEqual(mejoresZonas(ahora, 'spinning').map(({ z }) => z.id), ['buena']);

// La ficha de una zona prohibida no puntúa ni ofrece pescar: solo motivo, norma y alternativa.
estado.meta = { zonas: '2026-11-29' };
const html = renderZona(
  zona({
    id: 'prohibida',
    nombre: 'Dique de prueba',
    aviso: 'prohibido',
    restricciones: 'Zona portuaria: prohibido pescar desde muelles y diques.',
    restricciones_url: 'https://example.com/norma',
    especies: [{ especie: 'lubina' }],
  }),
  {}
);
assert.match(html, /Prohibido pescar aquí/);
assert.match(html, /Ver norma oficial/);
assert.match(html, /Alternativas cercanas/);
assert.doesNotMatch(html, /Apuntar captura|Contar mi experiencia|Pescar aquí|Guardar en Mis sitios|Especies citadas|\/10|100/);

// Los datos reales: Punta de Cala Gat lleva el calendario de Llevant y ninguna zona
// para principiantes es a la vez recomendable y prohibida/sin datos/sin contrastar/puerto
// sin que el filtro la excluya.
const datos = JSON.parse(readFileSync(new URL('../data/zonas.json', import.meta.url), 'utf8'));
const calaGat = datos.zonas.find((z) => z.id === 'punta-de-cala-gat');
assert.equal(calaGat.dias_llevant, true);
const facilesRecomendadas = datos.zonas.filter((z) => (z.principiantes || z.dificultad === 'facil') && esRecomendable(z));
assert.ok(facilesRecomendadas.length > 0);
assert.ok(facilesRecomendadas.every((z) => !['prohibido', 'puerto', 'verificar'].includes(z.aviso) && !z.sin_datos_pesca));

console.log('P0: todas las pruebas pasan');
