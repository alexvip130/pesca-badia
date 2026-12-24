// Pruebas del P1: buscador y filtros del mapa. Ejecutar: node tests/p1.test.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { FILTROS_VACIOS, filtrarZonas, hayFiltros, normalizar, opcionesFiltros } from '../js/buscador.js';

const datos = JSON.parse(readFileSync(new URL('../data/zonas.json', import.meta.url)));
const zonas = datos.zonas;
const f = (extra = {}) => ({ ...FILTROS_VACIOS, ...extra });
// Jueves 10/12/2026, 12:00 en Madrid (invierno: UTC+1). Día no permitido en la bahía de Palma.
const jueves = new Date('2026-12-10T11:00:00Z');
// Viernes 11/12/2026, 12:00 en Madrid: día permitido.
const viernes = new Date('2026-12-11T11:00:00Z');

assert.equal(normalizar('Calvià Ponça'), 'calvia ponca');
assert.equal(filtrarZonas(zonas, f()).length, zonas.length);
assert.equal(hayFiltros(f()), false);
assert.equal(hayFiltros(f({ texto: 'cala' })), true);

// Buscador sin acentos, por nombre, municipio y especie.
assert.ok(filtrarZonas(zonas, f({ texto: 'santa ponca' })).some((z) => z.id === 'santa-ponsa'));
assert.ok(filtrarZonas(zonas, f({ texto: 'calvia' })).length >= 10);
assert.ok(filtrarZonas(zonas, f({ texto: 'dorada' })).length >= 10);
assert.equal(filtrarZonas(zonas, f({ texto: 'zzz-no-existe' })).length, 0);

// Filtros combinados.
const spinningCalvia = filtrarZonas(zonas, f({ tecnica: 'spinning', municipio: 'Calvià' }));
assert.ok(spinningCalvia.length > 0 && spinningCalvia.every((z) => z.municipio === 'Calvià' && z.tecnicas.includes('spinning')));
assert.ok(filtrarZonas(zonas, f({ tipo: 'playa' })).every((z) => z.tipo === 'playa'));
assert.ok(filtrarZonas(zonas, f({ nivel: 'principiantes' })).every((z) => z.principiantes));
assert.ok(filtrarZonas(zonas, f({ especie: 'dorada' })).length >= 10);
assert.ok(filtrarZonas(zonas, f({ accesoDocumentado: true })).every((z) => String(z.acceso || '').trim()));

// «Legal ahora»: nunca prohibidas, sin contrastar ni junto a un puerto; el jueves la bahía queda fuera.
const legalesJueves = filtrarZonas(zonas, f({ legalAhora: true }), jueves);
assert.ok(legalesJueves.length > 0);
assert.ok(legalesJueves.every((z) => !['prohibido', 'puerto', 'verificar'].includes(z.aviso)));
assert.ok(!legalesJueves.some((z) => z.dias_badia));
const legalesViernes = filtrarZonas(zonas, f({ legalAhora: true }), viernes);
assert.ok(legalesViernes.some((z) => z.dias_badia) && !legalesJueves.some((z) => z.dias_badia));
assert.ok(!legalesViernes.some((z) => z.id === 'cala-torta')); // Llevant: el viernes no es día hábil

// Distancia y orden por cercanía desde Palma.
const cerca = filtrarZonas(zonas, f({ posicion: { lat: 39.5696, lon: 2.6502 }, distanciaMaxKm: 5 }));
assert.ok(cerca.length > 0 && cerca.length < zonas.length);
const ordenadas = filtrarZonas(zonas, f({ posicion: { lat: 39.5696, lon: 2.6502 } }));
assert.equal(ordenadas[0].municipio, 'Palma');

// Opciones derivadas de los datos, con topónimos corregidos.
const op = opcionesFiltros(zonas);
assert.ok(op.municipios.includes('Calvià') && !op.municipios.includes('Calvia'));
assert.ok(op.tecnicas.includes('spinning') && op.especies.includes('dorada'));
assert.ok(zonas.some((z) => z.nombre.includes('Santa Ponça')));

console.log('P1: todas las pruebas pasan');
