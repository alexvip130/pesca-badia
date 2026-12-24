// Pruebas del asistente «¿Dónde pesco hoy?». Ejecutar: node tests/asistente.test.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { estado } from '../js/estado.js';
import { recomendar, htmlAsistente } from '../js/asistente.js';

const datos = JSON.parse(readFileSync(new URL('../data/zonas.json', import.meta.url)));
estado.zonas = datos.zonas;
estado.tecnica = 'spinning';
// Viernes 11/12/2026 12:00 Madrid: día permitido en la bahía. Serie tranquila de 48 h.
const inicio = new Date('2026-12-11T11:00:00Z').getTime();
const serie = Array.from({ length: 48 }, (_, k) => ({
  t: inicio + k * 3600e3, viento: 6, racha: 9, dir: 45, ola: 0.4, olaDir: 180, periodo: 6, lluvia: 0, temp: 16, agua: 17,
}));
estado.tiempo = { ts: inicio, puntos: estado.zonas.map((z) => ({ id: z.id })) };
estado.series = estado.zonas.map(() => serie);
const viernes = new Date(inicio);

const isla = recomendar({ origenTipo: 'isla', tiempo: 'largo' }, viernes);
assert.equal(isla.length, 3);
assert.ok(isla.every((r) => !['prohibido', 'puerto', 'verificar'].includes(r.z.aviso) && !r.z.sin_datos_pesca));
assert.ok(isla.every((r) => r.p.total >= 0 && r.p.total <= 10));

// Desde Palma con poco tiempo: solo zonas a 15 km o menos.
const cerca = recomendar({ origenTipo: 'posicion', posicion: { lat: 39.5696, lon: 2.6502 }, tiempo: 'corto' }, viernes);
assert.ok(cerca.length > 0 && cerca.every((r) => r.dist <= 15));

// Desde un municipio: resultados ordenados y con distancia.
const calvia = recomendar({ origenTipo: 'municipio', municipio: 'Calvià', tiempo: 'medio' }, viernes);
assert.ok(calvia.length > 0 && calvia.every((r) => r.dist != null && r.dist <= 35));

// Jueves: ninguna zona de la bahía de Palma (día no permitido) entre las recomendadas.
const jueves = new Date('2026-12-10T11:00:00Z');
estado.series = estado.zonas.map(() => serie.map((h) => ({ ...h, t: h.t - 864e5 })));
const recJueves = recomendar({ origenTipo: 'isla', tiempo: 'largo' }, jueves);
assert.ok(recJueves.every((r) => !r.z.dias_badia));

// HTML: tres preguntas y resultados con el porqué.
const ahoraReal = Date.now() - 3600e3;
estado.series = estado.zonas.map(() => serie.map((h, k) => ({ ...h, t: ahoraReal + k * 3600e3 })));
estado.asistente = { origenTipo: 'isla', municipio: '', tiempo: 'medio', hecho: true, posicion: null, error: null };
const html = htmlAsistente();
assert.ok(html.includes('¿Dónde pesco hoy?') && html.includes('¿Desde dónde sales?') && html.includes('¿Cuánto tiempo tienes?'));
assert.ok(html.includes('Mejor nota') && html.includes('Legal hoy'));

console.log('Asistente: todas las pruebas pasan');
