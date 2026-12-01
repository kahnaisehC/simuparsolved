// PARTE 1.3 — Rutas de /entregas. autenticar ya se aplica en app.js para todo el router.
const express = require("express");
const { permitir } = require("../middlewares/auth");
const { validarEntrega } = require("../validacion/entrega");
const { liquidar, redondear } = require("../servicios/liquidacion");
const { Problema } = require("../errores/problema");

function crearRouterEntregas({ almacen }) {
  const router = express.Router();

  // Registra una entrega. Sólo operadores.
  router.post("/", permitir("operador"), (req, res) => {
    const datos = validarEntrega(req.body);
    const { kgSecos, kgFibra, importe } = liquidar(datos);
    const entrega = almacen.agregar({
      ...datos,
      kgSecos,
      kgFibra,
      importe,
      registradaPor: req.usuario.sub,
    });

    res.status(201).location(`/entregas/${entrega.id}`).json(entrega);
  });

  // Lista las entregas. ?productor=<nombre>  ?limite=<1..50, por defecto 10>
  router.get("/", (req, res) => {
    const limite = leerLimite(req.query.limite);

    const todas = almacen.todas();
    const filtradas = req.query.productor === undefined
      ? todas
      : todas.filter((e) => e.productor === req.query.productor);

    // De la más nueva a la más vieja, sin modificar el array del almacén.
    const items = [...filtradas].sort((a, b) => b.id - a.id).slice(0, limite);

    // El total se calcula sobre TODAS las que coinciden, no sólo sobre items.
    const total = {
      entregas: filtradas.length,
      kgFibra: redondear(filtradas.reduce((suma, e) => suma + e.kgFibra, 0)),
      importe: redondear(filtradas.reduce((suma, e) => suma + e.importe, 0)),
    };

    res.json({ items, total });
  });

  // Una entrega por id.
  router.get("/:id", (req, res) => {
    const id = /^\d+$/.test(req.params.id) ? Number(req.params.id) : NaN;
    const entrega = almacen.buscar(id);
    if (!entrega) {
      throw new Problema(404, "no-encontrado", "No existe una entrega con ese id");
    }
    res.json(entrega);
  });

  return router;
}

// limite: si no viene vale 10; si viene tiene que ser un entero entre 1 y 50.
function leerLimite(valor) {
  if (valor === undefined) return 10;

  // Con el parser de query de Express puede llegar un array si el parámetro se repite.
  if (typeof valor !== "string" || !/^\d+$/.test(valor)) {
    throw new Problema(400, "parametro-invalido", "limite debe ser un entero entre 1 y 50", { campo: "limite" });
  }

  const limite = Number(valor);
  if (limite < 1 || limite > 50) {
    throw new Problema(400, "parametro-invalido", "limite debe ser un entero entre 1 y 50", { campo: "limite" });
  }
  return limite;
}

module.exports = { crearRouterEntregas };
