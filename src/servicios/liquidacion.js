// PARTE 1.1 — Liquidación de una entrega. Función pura: no sabe nada de HTTP.
// Las fórmulas están en el Anexo del enunciado.

const HUMEDAD_BASE = 12;                                  // %
const PRECIO_FIBRA = { A: 2.10, B: 1.85, C: 1.50 };       // USD por kg de fibra

const redondear = (x) => Math.round(x * 100) / 100;

// Recibe una entrega YA VALIDADA: { kgBrutos, humedad, rendimiento, grado }
// Devuelve { kgSecos, kgFibra, importe }, los tres redondeados a 2 decimales.
// Importante: se redondea sólo al final. Las cuentas intermedias usan los valores sin redondear.
function liquidar({ kgBrutos, humedad, rendimiento, grado }) {
  // 1. Descuento por humedad: sólo si supera la base. Si está más seco, no se bonifica.
  const kgSecos = humedad > HUMEDAD_BASE
    ? (kgBrutos * (100 - humedad)) / (100 - HUMEDAD_BASE)
    : kgBrutos;

  // 2. Fibra y 3. importe: se calculan con los valores sin redondear.
  const kgFibra = (kgSecos * rendimiento) / 100;
  const importe = kgFibra * PRECIO_FIBRA[grado];

  // 4. Se redondea sólo al final, al devolver.
  return {
    kgSecos: redondear(kgSecos),
    kgFibra: redondear(kgFibra),
    importe: redondear(importe),
  };
}

module.exports = { liquidar, HUMEDAD_BASE, PRECIO_FIBRA, redondear };
