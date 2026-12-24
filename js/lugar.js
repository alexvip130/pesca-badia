// Sitio de «Hoy» (10/12/2026): permite cambiar la ubicación del apartado Hoy.
// Ocho puntos en el mar repartidos por la costa de Mallorca. Van siempre en la previsión,
// así que cambiar de sitio es instantáneo y funciona sin conexión.
// El primero es la bahía de Palma: es el de siempre y la ola de reserva de las zonas sale de él.

export const LUGARES = [
  { id: '_lugar-palma', nombre: 'Bahía de Palma', lat: 39.5, lon: 2.66 },
  { id: '_lugar-poniente', nombre: 'Calvià y Andratx', lat: 39.49, lon: 2.42 },
  { id: '_lugar-tramuntana', nombre: 'Sóller y Tramuntana', lat: 39.82, lon: 2.66 },
  { id: '_lugar-pollenca', nombre: 'Bahía de Pollença', lat: 39.88, lon: 3.12 },
  { id: '_lugar-alcudia', nombre: 'Bahía de Alcúdia', lat: 39.79, lon: 3.17 },
  { id: '_lugar-levante', nombre: 'Cala Millor y Cala Rajada', lat: 39.64, lon: 3.43 },
  { id: '_lugar-sureste', nombre: "Portocolom y Cala d'Or", lat: 39.38, lon: 3.3 },
  { id: '_lugar-sur', nombre: 'Colònia de Sant Jordi', lat: 39.3, lon: 2.94 },
];

/**
 * Las recomendaciones de Hoy se limitan a las zonas a esta distancia del sitio. Con 30 km el radio cruzaba la Serra
 * (Sóller recomendaba playas de Palma); con 20 km todas las zonas siguen cerca de algún sitio (la más lejana, a 19,3 km).
 */
export const RADIO_KM = 20;
export const LUGAR_DEFECTO = LUGARES[0].id;

export const lugarInicial = (guardado) => (LUGARES.some((l) => l.id === guardado) ? guardado : LUGAR_DEFECTO);
export const lugarPorId = (id) => LUGARES.find((l) => l.id === id) || LUGARES[0];

/** Distancia en km entre dos puntos (fórmula del semiverseno). */
export function distanciaKm(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const x = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

export const cercaDeLugar = (zona, lugar, radio = RADIO_KM) => distanciaKm(lugar.lat, lugar.lon, zona.lat, zona.lon) <= radio;
