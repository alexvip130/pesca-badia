// Pruebas del P2: fichas completas y confianza. Ejecutar: node tests/p2.test.mjs
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { estado } from '../js/estado.js';
import { estadoVerificacion } from '../js/ui.js';
import { renderZona } from '../js/vistas.js';

const datos = JSON.parse(readFileSync(new URL('../data/zonas.json', import.meta.url)));
estado.zonas = datos.zonas;
estado.meta = { zonas: datos.actualizado };
estado.especies = JSON.parse(readFileSync(new URL('../data/especies.json', import.meta.url))).especies;

assert.equal(estadoVerificacion({ aviso: 'prohibido' }), 'Prohibida');
assert.equal(estadoVerificacion({ sin_datos_pesca: true }), 'Pendiente de contrastar');
assert.equal(estadoVerificacion({ aviso: 'verificar' }), 'Pendiente de contrastar');
assert.equal(estadoVerificacion({ confianza: 'baja' }), 'Pendiente de contrastar');
assert.equal(estadoVerificacion({ confianza: 'alta' }), 'Verificada');

// Ficha de un punto nuevo: coordenadas, verificación, restricciones y fuentes en cadena.
const torta = estado.zonas.find((z) => z.id === 'cala-torta');
const html = renderZona(torta, {});
for (const texto of ['Municipio', 'Coordenadas', 'Tipo de costa', 'Dificultad', 'Verificación', 'Pendiente de contrastar', 'Restricciones', 'reserva marina del Llevant', 'Fuentes', 'Datos de zonas revisados el'])
  assert.ok(html.includes(texto), `falta «${texto}» en la ficha`);
assert.ok(!html.includes('undefined'));

// Ficha verificada con especies: mejores meses cuando la guía los tiene.
const conEspecies = estado.zonas.find((z) => (z.especies || []).length >= 3 && z.aviso !== 'prohibido');
assert.ok(renderZona(conEspecies, {}).includes('Especies citadas'));

console.log('P2: todas las pruebas pasan');
