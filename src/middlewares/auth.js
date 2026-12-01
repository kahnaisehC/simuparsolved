// PARTE 2 — Este archivo tiene defectos. Encontralos, arreglalos y explicalos en DEFECTOS.md.
//
// Contrato esperado:
//   autenticar        → sin token, o con token inválido o vencido: 401 "no-autenticado".
//                       Con token válido: deja el usuario en req.usuario ({ sub, rol }) y sigue.
//   permitir(...roles) → si el rol del usuario no está en la lista: 403 "sin-permiso".
const { verificarToken } = require("../../comun/token");
const { Problema } = require("../errores/problema");

function autenticar(req, res, next) {
  const encabezado = req.get("Authorization");
  if (!encabezado) {
    // El return es imprescindible: sin él, la ejecución sigue, se llama a next()
    // y la ruta corre sin usuario (además de intentar responder dos veces).
    return next(new Problema(401, "no-autenticado", "Falta el token"));
  }

  const partes = encabezado.trim().split(/\s+/);
  const esquema = partes[0]?.toLowerCase();
  const token = partes[1];
  if (partes.length !== 2 || esquema !== "bearer" || !token) {
    return next(new Problema(401, "no-autenticado", "El encabezado Authorization debe ser Bearer <token>"));
  }

  try {
    req.usuario = verificarToken(token);
  } catch (err) {
    // Un token inválido o vencido corta acá: NO se sigue con la request sin autenticar.
    // El detalle queda en el log del servidor, no en la respuesta.
    console.warn("token inválido:", err.message);
    return next(new Problema(401, "no-autenticado", "Token inválido o vencido"));
  }
  next();
}

function permitir(...roles) {
  return (req, res, next) => {
    if (!req.usuario) {
      return next(new Problema(401, "no-autenticado", "No autenticado"));
    }
    if (!roles.includes(req.usuario.rol)) {
      // Está autenticado, pero su rol no alcanza: es 403, no 401.
      return next(new Problema(403, "sin-permiso", "No autorizado"));
    }
    next();
  };
}

module.exports = { autenticar, permitir };
