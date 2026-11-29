// Estimaciones propias de la app (no son medidas): cuánta ola llega a un puesto y si el agua estará tomada.
// Se muestran siempre como estimación. El semáforo de seguridad sigue usando la ola de mar abierto, que es lo prudente.

const angDif = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

/**
 * Ola estimada en el puesto. La ola de mar abierto se reduce según de dónde viene respecto a hacia dónde mira la costa:
 * de frente llega entera; de lado, unos dos tercios; por detrás, alrededor de un 30 % (la ola rodea los cabos).
 * Es una aproximación prudente: preferimos sobrestimar la ola a quedarnos cortos.
 * Devuelve { altura, factor, dif } o null si falta algún dato.
 */
export function olaEnPuesto(z, h) {
  if (!z || !h || h.ola == null || h.olaDir == null || z.mira == null) return null;
  const dif = angDif(h.olaDir, z.mira);
  const factor = 0.3 + 0.7 * ((1 + Math.cos((dif * Math.PI) / 180)) / 2);
  return { altura: h.ola * factor, factor, dif };
}

/**
 * Agua tomada o clara (estimación) con la lluvia y la ola en el puesto de las últimas 24 horas.
 * Devuelve { estado: 'tomada' | 'algo tomada' | 'clara', lluvia, olaMax } o null si no hay datos.
 */
export function estadoAgua(z, serie, k) {
  if (!serie || k == null) return null;
  let lluvia = 0;
  let conLluvia = 0;
  let olaMax = null;
  for (let i = Math.max(0, k - 24); i <= k; i++) {
    const h = serie[i];
    if (!h) continue;
    if (h.lluvia != null) {
      lluvia += h.lluvia;
      conLluvia++;
    }
    const o = olaEnPuesto(z, h)?.altura ?? h.ola;
    if (o != null) olaMax = Math.max(olaMax ?? 0, o);
  }
  if (!conLluvia && olaMax == null) return null;
  const estado = lluvia >= 10 || (olaMax ?? 0) >= 1.2 ? 'tomada' : lluvia >= 3 || (olaMax ?? 0) >= 0.7 ? 'algo tomada' : 'clara';
  return { estado, lluvia, olaMax };
}
