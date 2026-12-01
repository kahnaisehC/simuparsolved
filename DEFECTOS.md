# Parte 2 — Defectos

Hay **5 defectos**: 3 en `src/middlewares/auth.js` y 2 en `src/middlewares/errores.js`.
Para cada uno completá las cuatro líneas. Un arreglo sin explicación no suma.

## D1

- **Dónde** (archivo y línea): `src/middlewares/auth.js`, `autenticar`, bloque `if (!encabezado)` (líneas 12-18 del archivo original).
- **Qué pasa hoy** (un pedido concreto y qué recibe el cliente o qué queda en el servidor):
  ```bash
  curl -i http://localhost:3000/entregas
  ```
  El cliente recibe el `401`, pero la ejecución **no termina**: se llama igual a `next()`, la ruta `GET /entregas` corre sin `req.usuario` y vuelve a intentar responder. En la consola del servidor queda `ERR_HTTP_HEADERS_SENT` (`Cannot set headers after they are sent to the client`) y, en una ruta con `permitir`, también se intenta mandar un segundo error. Es una respuesta doble sobre la misma conexión.
- **Por qué** (el mecanismo): en Express, `res.status(...).send(...)` escribe la respuesta pero **no corta** la función. Sin un `return`, el flujo sigue hasta el `next()` que está fuera del `if`; el request se procesa como si estuviera autenticado y cualquier intento posterior de responder vuelve a tocar unos headers ya enviados.
- **Cómo lo arreglé**: reemplacé la respuesta manual por `return next(new Problema(401, "no-autenticado", "Falta el token"))`. El `return` corta `autenticar` y el error lo responde `manejarErrores`, que además no intenta escribir si `res.headersSent` ya es verdadero.

## D2

- **Dónde**: `src/middlewares/auth.js`, `catch` de `autenticar` (líneas 21-26 del archivo original; ahora 24-29).
- **Qué pasa hoy**:
  ```bash
  curl -i http://localhost:3000/entregas -H "Authorization: Bearer abc.def.ghi"
  # token vencido:
  TOKEN=$(node -e 'console.log(require("./comun/token").firmar({sub:"x",rol:"operador"},{expiraEn:-10}))')
  curl -i http://localhost:3000/entregas -H "Authorization: Bearer $TOKEN"
  ```
  Con el código original ambos pedidos responden `200` y listan las entregas. La consola sólo muestra `token inválido: ...`, pero la request sigue su curso. Un atacante con un token inventado o vencido lee todas las entregas.
- **Por qué**: el `catch` **se traga** la excepción de `verificarToken`: sólo hace `console.warn` y no corta. El `next()` está fuera del `try/catch`, así que se ejecuta siempre. La autenticación fallida se convierte en una request anónima que llega a las rutas de consulta. (Además, `encabezado?.replace("Bearer ", "")` aceptaba cualquier esquema: un `Basic ...` se pasaba como si fuera el token.)
- **Cómo lo arreglé**: el `catch` ahora hace `return next(new Problema(401, "no-autenticado", "Token inválido o vencido"))`; el detalle real queda en el log del servidor. También valido el formato `Bearer <token>` antes de llamar a `verificarToken`, para no tratar cualquier encabezado como token.

## D3

- **Dónde**: `src/middlewares/auth.js`, `permitir`, línea 32 del archivo original; ahora 38-40.
- **Qué pasa hoy**:
  ```bash
  TOKEN=$(npm run -s token -- consulta juan)
  curl -i -X POST localhost:3000/entregas \
    -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d '{"productor":"Benítez","kgBrutos":12000,"humedad":14,"rendimiento":33,"grado":"A"}'
  ```
  Responde `401 "no-autenticado"` aunque el token es perfectamente válido: sólo tiene rol `consulta`, que no puede registrar entregas.
- **Por qué**: `permitir` usa el código de **autenticación** (`401`) para un problema de **autorización**. El `401` significa "no sé quién sos o tus credenciales no sirven"; acá el servidor sí sabe quién es (`juan`, rol `consulta`), sólo que ese rol no alcanza. Eso es `403 "sin-permiso"`. Un cliente que recibe `401` puede intentar reautenticarse en un bucle aunque su token sea correcto, y el test visible de `POST` con rol `consulta` falla.
- **Cómo lo arreglé**: si hay usuario pero su rol no está en la lista, respondo `next(new Problema(403, "sin-permiso", "No autorizado"))`. Dejé el `401` únicamente para el caso defensivo en que `req.usuario` no exista (es decir, que `autenticar` no haya corrido bien).

## D4

- **Dónde**: `src/middlewares/errores.js`, `manejarErrores`: faltaba una rama para los errores de parseo entre el caso `Problema` y el `500` genérico (bloque original completo; la rama nueva está en las líneas 29-38 actuales).
- **Qué pasa hoy**:
  ```bash
  TOKEN=$(npm run -s token -- operador ana)
  curl -i -X POST localhost:3000/entregas \
    -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
    -d '{"productor":"Sotelo","kgBrutos":11000,"humedad":'
  ```
  Con el código original responde `500 "interno"` (y, por D5, con el mensaje y el stack). El cliente tiene un JSON cortado: es un error suyo, no del servidor. Es el caso del camión C13 en `npm run cargar`.
- **Por qué**: `express.json()` usa `body-parser`, que ante un JSON mal formado lanza un `SyntaxError` con `status = 400` y `type = "entity.parse.failed"`. `manejarErrores` sólo reconocía instancias de `Problema`; cualquier otra cosa caía en la rama final de `500`. Se estaba ignorando el `status`/`type` que ya traía el error.
- **Cómo lo arreglé**: antes del `500`, detecto `err.type === "entity.parse.failed"` (o un `SyntaxError` con `status === 400` y `body`) y respondo `400` con `type` terminado en `json-invalido`, en `application/problem+json` y sin detalles técnicos. Así C13 entra como `400 json-invalido`.

## D5

- **Dónde**: `src/middlewares/errores.js`, rama final de `manejarErrores`, líneas 23-29 del archivo original (ahora 41-47).
- **Qué pasa hoy**:
  ```bash
  curl -i http://localhost:3000/diagnostico/db
  ```
  El `500` incluye en el cuerpo:
  `"detail": "no se pudo conectar a postgres://desmotadora:Algodon2026@10.0.0.5/entregas"` y un `"stack"` con rutas internas del servidor. Se filtran usuario, contraseña, host y estructura del código a cualquier cliente.
- **Por qué**: el manejador arma la respuesta con `err.message` y `err.stack`. El stack y el mensaje son información interna pensada para el log; exponerlos permite reconocer tecnologías, rutas y credenciales, y facilita ataques. El contrato del archivo dice explícitamente que el detalle va al log y **nunca** a la respuesta.
- **Cómo lo arreglé**: `console.error("Error interno:", err)` escribe el detalle en la consola del servidor, y la respuesta `500` queda sólo con `type`, `title`, `status` e `instance`. No incluye `detail` ni `stack` (ni el texto del error de postgres).
