// PARTE 1.2 — Validación del body de POST /entregas.
// Las reglas están en el enunciado. Si algo falla, TIRÁ un Problema 422 "entrega-invalida"
// con { campo: <nombre del primer campo que falla> }. Si todo está bien, devolvé la entrega
// limpia (sólo los cinco campos, con el productor sin espacios al principio ni al final).
const { Problema } = require("../errores/problema");

const CAMPOS = ["productor", "kgBrutos", "humedad", "rendimiento", "grado"];
const GRADOS = ["A", "B", "C"];

function invalida(campo, titulo) {
  return new Problema(422, "entrega-invalida", titulo, { campo });
}

function validarEntrega(body) {
  // 1. El body tiene que ser un objeto JSON común: ni null, ni array, ni un primitivo.
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw invalida("body", "El body debe ser un objeto JSON");
  }

  // 2. No se admite ningún campo que no sea uno de los cinco.
  for (const campo of Object.keys(body)) {
    if (!CAMPOS.includes(campo)) {
      throw invalida(campo, `${campo} no es un campo permitido`);
    }
  }

  // 3. productor: string de 3 a 60 caracteres, sin contar espacios de los extremos.
  if (typeof body.productor !== "string") {
    throw invalida("productor", "productor debe ser un string de 3 a 60 caracteres");
  }
  const productor = body.productor.trim();
  if (productor.length < 3 || productor.length > 60) {
    throw invalida("productor", "productor debe tener entre 3 y 60 caracteres");
  }

  // 4. kgBrutos: número entero entre 1 y 30000. "12000" (string) no es un número.
  if (!Number.isInteger(body.kgBrutos) || body.kgBrutos < 1 || body.kgBrutos > 30000) {
    throw invalida("kgBrutos", "kgBrutos debe ser un entero entre 1 y 30000");
  }

  // 5. humedad: número entre 0 y 30. La comparación descarta NaN, Infinity y strings.
  if (typeof body.humedad !== "number" || !(body.humedad >= 0 && body.humedad <= 30)) {
    throw invalida("humedad", "humedad debe ser un número entre 0 y 30");
  }

  // 6. rendimiento: número entre 28 y 40.
  if (typeof body.rendimiento !== "number" || !(body.rendimiento >= 28 && body.rendimiento <= 40)) {
    throw invalida("rendimiento", "rendimiento debe ser un número entre 28 y 40");
  }

  // 7. grado: exactamente "A", "B" o "C" (mayúscula).
  if (!GRADOS.includes(body.grado)) {
    throw invalida("grado", 'grado debe ser exactamente "A", "B" o "C"');
  }

  // Objeto nuevo con sólo los cinco campos; el productor ya viene recortado.
  return {
    productor,
    kgBrutos: body.kgBrutos,
    humedad: body.humedad,
    rendimiento: body.rendimiento,
    grado: body.grado,
  };
}

module.exports = { validarEntrega, CAMPOS, GRADOS };
