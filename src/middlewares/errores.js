// PARTE 2 — Este archivo tiene defectos. Encontralos, arreglalos y explicalos en DEFECTOS.md.
//
// Contrato esperado:
//   - Un Problema se responde con su status, en application/problem+json.
//   - Un JSON mal formado en el body es culpa del cliente: 400 "json-invalido".
//   - Cualquier otro error es un 500 "interno". El detalle se escribe en el log del servidor,
//     NUNCA en la respuesta.
const { Problema } = require("../errores/problema");

const BASE = "https://desmotadora.ejemplo.edu/problemas";

function manejarErrores(err, req, res, next) {
  // Si la respuesta ya salió (p. ej. otro middleware respondió y siguió), no se puede
  // volver a escribir: se delega al manejador por defecto para cerrar la conexión.
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof Problema) {
    return res.status(err.status).type("application/problem+json").send(JSON.stringify({
      type: `${BASE}/${err.tipo}`,
      title: err.titulo,
      status: err.status,
      instance: req.originalUrl,
      ...err.extra,
    }));
  }

  // express.json() lanza un SyntaxError (type "entity.parse.failed") si el body no es JSON válido.
  // Es culpa del cliente: 400 "json-invalido", no un 500.
  if (err?.type === "entity.parse.failed" || (err instanceof SyntaxError && err.status === 400 && "body" in err)) {
    return res.status(400).type("application/problem+json").send(JSON.stringify({
      type: `${BASE}/json-invalido`,
      title: "El body no es JSON válido",
      status: 400,
      instance: req.originalUrl,
    }));
  }

  // Cualquier otro error es interno. El detalle va SÓLO al log del servidor.
  console.error("Error interno:", err);
  res.status(500).type("application/problem+json").send(JSON.stringify({
    type: `${BASE}/interno`,
    title: "Error interno",
    status: 500,
    instance: req.originalUrl,
  }));
}

module.exports = { manejarErrores };
