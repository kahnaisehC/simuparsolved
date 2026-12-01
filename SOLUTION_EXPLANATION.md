# Solution explained

This document explains the implementation that was completed in this
repository. It is intentionally more detailed than `respuestas.md`: that file
contains the exam submission answers, while this file is a study guide for the
code and the decisions behind it.

## 1. What the application does

The application receives cotton-truck measurements through an Express API. A
request follows this pipeline:

```text
HTTP request
  -> express.json()
  -> authentication
  -> role authorization
  -> request validation
  -> liquidation calculation
  -> in-memory storage
  -> HTTP response
```

Errors travel through the same pipeline to the centralized error middleware.
That separation is important:

- validation knows about data rules, not HTTP routing;
- liquidation knows about formulas, not Express;
- routes coordinate the use cases;
- middleware handles cross-cutting concerns such as authentication and errors.

The files explicitly protected by the statement were not changed:

```text
comun/token.js
datos/camiones.js
src/app.js
src/almacen.js
src/errores/problema.js
```

## 2. Changes by file

### 2.1 `src/servicios/liquidacion.js`

The `liquidar` function is pure: for the same input it returns the same output
and does not read from or write to HTTP, the store, the clock, or global state.

It performs the calculation in three stages:

1. If humidity is above the 12% base, it removes the excess-water effect:

   ```js
   kgSecos = kgBrutos * (100 - humedad) / (100 - HUMEDAD_BASE)
   ```

   At or below the base, `kgSecos` remains equal to `kgBrutos`; a drier truck
   is not rewarded.

2. It calculates fiber from the unrounded dry weight:

   ```js
   kgFibra = kgSecos * rendimiento / 100
   ```

3. It looks up the price for the grade and calculates the amount:

   ```js
   importe = kgFibra * PRECIO_FIBRA[grado]
   ```

Only the returned values are rounded. Rounding each intermediate value would
introduce an error that could accumulate in the final amount. For example,
`11727.2727...` must be used in the fiber calculation, not `11727.27`.

The function assumes its input has already passed validation. That is a
deliberate boundary: the validator owns input correctness; the domain service
owns the formula.

### 2.2 `src/validacion/entrega.js`

`validarEntrega` applies the seven rules in the required order. The order is
observable because the response must identify the first failing field.

#### Gate 1: body shape

The body must be a non-null object and must not be an array. A JSON string,
number, boolean, `null`, or array is rejected with `campo: "body"`.

#### Gate 2: allowlisted fields

The validator loops over `Object.keys(body)` and accepts only:

```text
productor, kgBrutos, humedad, rendimiento, grado
```

This prevents a caller from injecting `id`, `importe`, or another value that
the server should calculate itself.

#### Gate 3: producer normalization

The code requires a string, trims only the leading and trailing whitespace,
and checks the resulting length. The trimmed value is saved, so:

```text
"  Sotelo  " -> "Sotelo"
```

The original request object is not modified.

#### Gates 4–6: strict numeric validation

`kgBrutos` uses `Number.isInteger`, which rejects strings, fractions, `NaN`, and
`Infinity`, before checking the range 1..30000.

`humedad` and `rendimiento` explicitly require `typeof value === "number"` and
then check inclusive ranges. This matters because JavaScript comparisons can
coerce strings:

```js
"12" > 11 // true
```

That comparison alone would not prove that the request contains a number.
The explicit type check prevents accidental coercion.

The range comparisons also reject `NaN`: every comparison with `NaN` is false.

#### Gate 7: grade

`GRADOS.includes(body.grado)` enforces exact membership in `"A"`, `"B"`, and
`"C"`. Lowercase `"a"` is intentionally invalid.

#### Return value

The function returns a new object containing exactly the five validated fields.
That gives the rest of the application a clean invariant:

```text
validated data has no unknown fields and has a normalized producer
```

### 2.3 `src/rutas/entregas.js`

The router coordinates the use cases without duplicating validation or
calculation logic.

#### `POST /entregas`

The steps are:

1. `permitir("operador")` verifies that the authenticated role may write.
2. `validarEntrega(req.body)` produces clean input or throws a 422 `Problema`.
3. `liquidar(datos)` calculates `kgSecos`, `kgFibra`, and `importe`.
4. The route adds `registradaPor: req.usuario.sub`.
5. `almacen.agregar(...)` assigns the id.
6. The response is `201`, includes `Location: /entregas/<id>`, and returns the
   complete stored delivery.

The store assigns the id, so the route does not trust a client-provided id.

#### `GET /entregas`

The helper `leerLimite` applies the query contract:

- missing `limite` becomes 10;
- present values must be strings containing only decimal digits;
- the numeric result must be between 1 and 50;
- repeated query parameters are rejected because Express may represent them as
  arrays rather than a single string.

The route then:

1. gets a copy of all deliveries;
2. optionally filters by exact producer equality;
3. copies and sorts by descending id;
4. slices the requested page of `items`;
5. calculates `total` over every filtered delivery, not only the visible items.

The extra array copy before sorting protects the store's internal ordering.
The separate total calculation is required by the statement: `limite` affects
`items`, but not the aggregate.

#### `GET /entregas/:id`

The route converts only digit-only ids to numbers. That matches the store's
strict `===` comparison. Invalid, nonexistent, zero, and negative-looking ids
therefore become a 404 `no-encontrado` instead of accidentally matching a
string or another value.

### 2.4 `src/middlewares/auth.js`

Three authentication defects were fixed.

#### D1: missing `return`

An Express response method sends a response but does not automatically stop
JavaScript execution. The original code sent a 401 and then continued to
`next()`. That could run a route and attempt a second response, producing
`ERR_HTTP_HEADERS_SENT`.

The fix is:

```js
return next(new Problema(401, "no-autenticado", "Falta el token"));
```

The `return` is the control-flow guard. The error middleware becomes the one
place that formats the response.

#### D2: invalid tokens were swallowed

The original `catch` logged an invalid token but then called `next()` anyway.
That converted “authentication failed” into “anonymous request continues”.
A forged or expired token could therefore reach a read route.

The fixed `catch` logs the technical reason and passes a safe 401 `Problema`.
The client does not receive the verifier's internal message.

The header format is also checked explicitly as exactly two parts:

```text
Bearer <token>
```

The authentication scheme is compared case-insensitively, which is appropriate
for an HTTP authentication scheme, while an extra token part is rejected.

#### D3: wrong status for an insufficient role

Authentication answers “who are you?” Authorization answers “may you do this?”

- no valid identity -> 401;
- valid identity with an insufficient role -> 403.

The original `permitir` returned 401 for both situations. The fixed code
returns `403 sin-permiso` when `req.usuario` exists but its role is not
allowed.

### 2.5 `src/middlewares/errores.js`

The error middleware produces RFC 9457-style `application/problem+json`.

For a `Problema`, it combines:

- the stable problem URL;
- the public title and status;
- the request URL as `instance`;
- optional fields such as `campo`.

Two defects were fixed.

#### D4: malformed JSON

`express.json()` raises a body-parser error with `type:
"entity.parse.failed"` and status 400 when the body is not valid JSON. The
original middleware did not recognize it and converted it into an internal
500.

The new branch maps it to:

```text
400 json-invalido
```

No parser message is exposed.

#### D5: leaking internal details

The original generic branch returned `err.message` and `err.stack`. The
diagnostic route demonstrates why that is dangerous: the error message contains
a database URL, credentials, host, and internal implementation paths.

The fixed middleware logs the complete error on the server and returns only the
stable public fields:

```text
type, title, status, instance
```

`res.headersSent` is checked before attempting another response. If a previous
stage already wrote headers, the error is delegated instead of producing a
second response.

### 2.6 Documentation and support files

- `DEFECTOS.md` documents all five defects with reproduction requests,
  mechanisms, and fixes.
- `respuestas.md` contains the predictions and the theoretical answers
  required by the original assignment.
- `.opencode/agents/educator.md` defines the teaching-oriented OpenCode agent
  that explains changes before and after editing.
- `package-lock.json` was generated by `npm install` so the dependency tree can
  be reproduced. `node_modules/` was removed before delivery as required.

## 3. Explanation of the prediction answers

### 3.1 Query strings, `??`, `||`, and coercion

`URLSearchParams` produces strings. Therefore `limite` is `"2"`, not `2`.
Nullish coalescing (`??`) replaces only `null` and `undefined`, so it does not
replace `"2"`.

`limite + 1` is string concatenation:

```text
"2" + 1 -> "21"
```

The value `"0"` is a non-empty string, so it is truthy. Therefore:

```js
"0" || 1 // "0"
```

The exact output is:

```text
21 0 string
5
```

`slice` converts its index argument to a number, so `"21"` acts as 21; the
array still contains only five elements.

### 3.2 Middleware order and microtasks

The first middleware prints `A1`, calls `next()`, and enters the second
middleware. The second prints `B1`, then `await null` suspends its continuation.
Control returns to the first middleware, which prints `A2`.

After the current synchronous stack finishes, the promise continuation runs,
printing `B2` and sending the response. The fetch resolves afterward, so the
server callback prints `C` last.

The exact order is:

```text
A1
B1
A2
B2
C
```

The key rule is that calling `next()` does not wait for an asynchronous
middleware to finish.

### 3.3 JSON numbers and serialization

`1e309` is accepted by `JSON.parse` but becomes JavaScript `Infinity`.

- `Infinity > 0` is `true`;
- `"12" > 11` is `true` because relational comparison coerces the string;
- `Number.isInteger(Infinity)` is `false`.

`JSON.stringify` cannot represent `Infinity` or `NaN`, so it serializes them as
`null`. Object properties whose value is `undefined` are omitted.

The exact output is:

```text
true true false
{"kg":null,"total":null,"grado":null}
```

An API using `res.json` would send those `null` values to the client. That is
why input validation must check finite, correctly typed values instead of
relying on JavaScript coercion.

## 4. Explanation of the theoretical answers

### T1 — HTTP status codes

The status is selected by identifying the layer that failed:

1. Missing `Authorization` is `401 no-autenticado`: there is no usable
   identity.
2. A valid `consulta` token on a write route is `403 sin-permiso`: identity is
   known, but authorization fails.
3. Truncated JSON is `400 json-invalido`: the server cannot parse the request
   representation.
4. `"kgBrutos": "11000"` is `422 entrega-invalida`: the JSON is syntactically
   valid and understood, but the value has the wrong semantic type.
5. `limite=500` is `400 parametro-invalido`: this API defines an invalid query
   parameter as a bad request.

The useful distinction is:

- **400**: the request cannot be processed as sent, often because its syntax or
  parameter representation is wrong;
- **422**: the representation was understood, but its content violates the
  domain rules;
- **401**: authentication is missing or invalid;
- **403**: authentication succeeded, but permission is insufficient.

### T2 — JWT

The proposed replacement only decodes the payload. A JWT payload is encoded,
not encrypted; anyone can read and edit it. Without verifying the HMAC
signature, an attacker can change:

```json
{ "rol": "consulta" }
```

to:

```json
{ "rol": "operador" }
```

That enables impersonation and privilege escalation without knowing the server
secret.

The verifier must choose the allowed algorithm from server configuration, not
from an untrusted token header. Accepting `"alg": "none"` would allow a token
with no cryptographic proof. Explicitly requiring HS256 prevents that and also
avoids algorithm-confusion attacks.

A valid signature proves integrity and possession of the signing secret at
issuance time. It does not make the token valid forever. Checking `exp` limits
the period in which a stolen token can be used. Expiration is not full
revocation, but it reduces the damage window.

### T3 — Idempotency

The current `POST` is not idempotent. Each retry calls `almacen.agregar`, which
assigns a new id. If the first response is lost, the retry creates a duplicate
delivery and can cause a double payment.

A robust `Idempotency-Key` design stores, atomically:

- the operation key and endpoint/tenant scope;
- a hash of the request body;
- state such as `processing` or `completed`;
- the final status, headers, and body;
- an expiration time/TTL.

For a completed request with the same key and same body hash, the server
returns the stored response and does not create another delivery. If the same
key arrives with a different body, the server rejects it, typically with
`409 Conflict`, because the key has already been assigned to another operation.

The body hash is essential: without it, a client could accidentally reuse a key
for different data and receive a response belonging to a different request.

If a duplicate arrives while the first request is still processing, the server
must not process both concurrently. It can return `409` or `425` with
`Retry-After`, or wait according to an explicit policy. The important invariant
is that only one operation owns the key.

`PUT` is idempotent because it targets a known resource and repeating the same
replacement produces the same final state. `POST` usually means “create a new
member of this collection”, so repeating it can create multiple resources.

### T4 — Streams

Appending every chunk into a string attempts to hold a 2 GB document in memory.
The process can exhaust the V8 heap or spend most of its time in garbage
collection. If `procesar` is synchronous, it also blocks Node's event loop, so
other requests cannot be served while the CSV is processed.

`pipeline` connects a readable request stream to transforms and a writable
destination. It propagates errors and closes the connected streams when one
fails.

Backpressure is the mechanism that prevents a fast producer from overwhelming a
slow consumer. When the writable buffer is full, the pipeline pauses reading
until the consumer catches up. Memory stays bounded instead of growing with
the file.

If the client disconnects, the pipeline must fail and cleanup must remove the
partial file or roll back the database transaction. Otherwise partial data
could be mistaken for a complete import.

The endpoint may answer `201` only after the stream has ended and all data has
been validated and durably persisted. Before that point, a later row can still
fail, so success would be a lie.

## 5. Verification evidence

The completed repository was checked with:

```text
npm test
```

All 8 visible tests passed.

The loader was also run:

```text
npm run cargar
```

It accepted exactly 6 of the 13 sample trucks: C01, C02, C03, C08, C09, and
C12. C13 produced `400 json-invalido`. Additional edge cases were checked for
authentication, role authorization, malformed JSON, hidden internal details,
query limits, filtering, ordering, totals, invalid ids, and boundary values.
