# Concepts to learn for this exam

Use this file as a checklist. A concept is not “learned” because you can
repeat its definition; it is learned when you can predict behavior, implement
the small example, and explain why the implementation is correct.

## 1. JavaScript values and operators

- [ ] Primitive types: `string`, `number`, `boolean`, `undefined`, `null`,
      `object`.
- [ ] `typeof` and its limitations.
- [ ] Strict equality (`===`) versus coercing comparisons.
- [ ] Truthy and falsy values, especially:
      `0`, `""`, `false`, `null`, `undefined`, and non-empty strings such as
      `"0"`.
- [ ] Nullish coalescing (`??`) versus logical OR (`||`).
- [ ] Explicit conversion with `Number(...)`.
- [ ] `Number.isInteger`, `Number.isFinite`, `NaN`, and `Infinity`.
- [ ] Floating-point arithmetic and why rounding should happen at the required
      boundary, not after every intermediate operation.
- [ ] Destructuring, object spread, computed values, and returning a new object.
- [ ] `Object.keys`, `Array.includes`, `Array.filter`, `Array.sort`,
      `Array.slice`, and `Array.reduce`.
- [ ] Regular expressions for strict textual formats.

### Practice

Predict the result before running:

```js
console.log("0" || 1);
console.log(0 || 1);
console.log("2" + 1);
console.log("2" - 1);
console.log(Number.isInteger(Infinity));
console.log(JSON.stringify({ a: Infinity, b: NaN, c: undefined }));
```

## 2. JSON and HTTP request bodies

- [ ] Difference between a JavaScript object and JSON text.
- [ ] What `JSON.parse` accepts and what it returns.
- [ ] What `JSON.stringify` omits or converts:
      `undefined`, `Infinity`, and `NaN`.
- [ ] Why `"11000"` is not the same as numeric `11000`.
- [ ] Why malformed JSON is different from valid JSON with invalid domain data.
- [ ] How `Content-Type: application/json` affects Express body parsing.
- [ ] How parser errors are represented (`entity.parse.failed`, status 400).

### Practice

For each body, decide whether the expected error is `400`, `422`, or success:

```text
{"kgBrutos": 11000}
{"kgBrutos": "11000"}
{"kgBrutos":
null
[]
```

## 3. Express routing and middleware

- [ ] `express()`, `express.Router()`, route methods, and route parameters.
- [ ] Middleware order: middleware registered earlier runs earlier.
- [ ] The meaning of `next()` and `next(error)`.
- [ ] Why `return` matters after sending a response or forwarding an error.
- [ ] The error-middleware signature `(err, req, res, next)`.
- [ ] Why error middleware must be registered after routes.
- [ ] `req.body`, `req.query`, `req.params`, `req.get`, and `req.originalUrl`.
- [ ] `res.status`, `res.type`, `res.location`, `res.json`, and `res.send`.
- [ ] Response lifecycle and `res.headersSent`.
- [ ] Why a request must not receive two responses.
- [ ] Throwing from a synchronous Express handler and forwarding failures.
- [ ] What Express 5 does with promises returned by async handlers.

### Practice

Explain the output and identify where the response is sent:

```js
app.use((req, res, next) => {
  console.log("before");
  next();
  console.log("after");
});

app.get("/", async (req, res) => {
  console.log("handler");
  await null;
  res.json({ ok: true });
});
```

## 4. HTTP semantics and API design

- [ ] Meaning of `2xx`, `4xx`, and `5xx` status classes.
- [ ] `201 Created` and the `Location` header.
- [ ] `400 Bad Request` for malformed syntax or invalid request parameters.
- [ ] `404 Not Found` for a missing resource or route.
- [ ] `422 Unprocessable Content` for a well-formed but semantically invalid
      representation.
- [ ] `401 Unauthorized` for missing/invalid authentication.
- [ ] `403 Forbidden` for an authenticated identity without permission.
- [ ] `500 Internal Server Error` and safe error responses.
- [ ] Exact query filtering versus normalization.
- [ ] Pagination limits versus aggregates over the full filtered set.
- [ ] RFC 9457-style `application/problem+json`.
- [ ] Stable public error fields versus private server diagnostics.

### Practice

For a `POST` request, classify each failure:

1. no `Authorization`;
2. a valid token with the wrong role;
3. broken JSON;
4. valid JSON with `"grade": "Z"`;
5. an unexpected field called `id`;
6. a database exception.

## 5. Validation and invariants

- [ ] Shape validation before field validation.
- [ ] Allowlisting fields instead of silently accepting arbitrary properties.
- [ ] Validation order and “first error wins”.
- [ ] Boundary checks: inclusive versus exclusive ranges.
- [ ] Type checks before comparisons that may coerce values.
- [ ] Rejecting `NaN`, `Infinity`, fractions, and numeric strings when the
      contract requires finite numbers or integers.
- [ ] Normalization (`trim`) and whether the normalized value is persisted.
- [ ] Enumerations and exact case sensitivity.
- [ ] Creating a clean output object instead of mutating input.
- [ ] Keeping validation separate from business calculations.

### Practice

Write a validator for:

```js
{
  name: string with 3..30 trimmed characters,
  quantity: integer from 1..100,
  kind: exactly "A" or "B"
}
```

It must report the first failing field and reject unknown fields.

## 6. Pure functions and separation of responsibilities

- [ ] What makes a function pure.
- [ ] Why `liquidar` should not know about `req`, `res`, or the store.
- [ ] Separating orchestration (routes) from domain logic (services).
- [ ] Dependency injection through `crearRouterEntregas({ almacen })`.
- [ ] Designing small functions around clear input/output contracts.
- [ ] Maintaining invariants between layers:
      “validated data” enters the service; “stored delivery” leaves the store.

## 7. Authentication, authorization, and JWT

- [ ] Authentication versus authorization.
- [ ] Bearer authentication header syntax.
- [ ] JWT structure: header, payload, and signature.
- [ ] Base64url encoding is not encryption.
- [ ] HMAC signatures and the need for a server-side secret.
- [ ] Why decoding a payload is not verification.
- [ ] Algorithm confusion and the danger of trusting `alg`.
- [ ] Why `alg: none` must not be accepted.
- [ ] Expiration (`exp`) and the difference between expiry and revocation.
- [ ] Logging useful diagnostics without returning them to clients.
- [ ] Why invalid credentials must stop the middleware chain.
- [ ] Role checks and the `401` versus `403` distinction.
- [ ] Timing-safe signature comparison as a defensive practice.

### Practice

Take a valid token and change only its payload role. Explain:

1. why the decoded payload looks plausible;
2. why the signature no longer matches;
3. why a verifier must reject it.

## 8. Error handling and security

- [ ] Expected/domain errors versus unexpected/programmer/infrastructure errors.
- [ ] Custom error classes carrying status, type, title, and extra fields.
- [ ] Centralized error formatting.
- [ ] Mapping parser errors to a client-facing 400.
- [ ] Logging stack traces on the server.
- [ ] Avoiding credentials, database URLs, stack traces, and internal paths in
      responses.
- [ ] `headersSent` and the danger of writing twice.
- [ ] Why public error messages should be stable and intentionally limited.

## 9. Event loop, promises, and execution order

- [ ] Synchronous JavaScript execution.
- [ ] `async` functions and promises.
- [ ] `await` and promise microtasks.
- [ ] Why `await null` still yields control.
- [ ] Why `next()` does not wait for the next async middleware.
- [ ] Difference between “the server called `res.json`” and “the client
      received the response”.
- [ ] Why blocking CPU work harms every request in a Node process.

## 10. Idempotency and retries

- [ ] Network failure ambiguity: a client may not know whether the server
      committed the operation.
- [ ] Difference between transport retry and business-operation identity.
- [ ] `POST` as normally non-idempotent.
- [ ] `PUT` as idempotent when it replaces a known resource.
- [ ] `Idempotency-Key`.
- [ ] Request-body fingerprints/hashes.
- [ ] Stored response replay.
- [ ] Key states such as `processing` and `completed`.
- [ ] Atomic reservation and race conditions.
- [ ] Handling a repeated key with a different body.
- [ ] Handling a duplicate while the first request is still processing.
- [ ] TTL/expiration and cleanup of old keys.

### Practice

Design the record stored for:

```text
key = "abc-123"
endpoint = "POST /entregas"
body hash = ...
state = processing | completed
response = ...
expiresAt = ...
```

Then explain what happens for:

1. the first request;
2. the same key and same body after completion;
3. the same key and different body;
4. the same key while the first request is still running.

## 11. Node.js streams and backpressure

- [ ] Readable, writable, and transform streams.
- [ ] Why concatenating a huge request into one string is unsafe.
- [ ] Event-loop blocking versus streaming I/O.
- [ ] `pipeline` from `node:stream/promises`.
- [ ] Backpressure and `highWaterMark`.
- [ ] Why a slow consumer must be able to slow the producer.
- [ ] Propagation of errors and client disconnects.
- [ ] Temporary files, cleanup, and atomic rename.
- [ ] Database transactions and rollback for partial imports.
- [ ] Why success can be returned only after durable completion.

## 12. Testing and debugging

- [ ] `node:test` and `node:assert/strict`.
- [ ] Unit tests for pure calculations.
- [ ] Integration tests for HTTP routes.
- [ ] Testing status, headers, body, and content type.
- [ ] Boundary-value tests.
- [ ] Malformed input tests.
- [ ] Authentication and authorization tests.
- [ ] Testing state changes, not only response status.
- [ ] Reproducing bugs with `curl`.
- [ ] Reading server logs without leaking secrets.
- [ ] Understanding why visible tests are not the whole specification.

## Recommended study order

1. JavaScript types, coercion, JSON, and arrays.
2. Express request/response flow and middleware.
3. HTTP status codes and problem responses.
4. Validation and pure functions.
5. JWT authentication and role authorization.
6. Error handling and security.
7. Promises, microtasks, and the event loop.
8. Idempotency and retry design.
9. Streams and backpressure.
10. Testing and debugging.

## What to memorize versus what to look up

### Understand and remember

- `401` versus `403`;
- `400` versus `422`;
- why `return next(error)` stops the middleware path;
- why `??` is different from `||`;
- why decoded JWT payloads are not trusted;
- why a valid signature does not mean a token has not expired;
- why `POST` retries can duplicate resources;
- why backpressure limits memory;
- why errors must be logged privately and formatted publicly.

### Look up when needed

- exact Node.js stream API method names;
- the precise body-parser error properties;
- RFC wording and status-code registry details;
- cryptographic library APIs;
- database-specific unique-index and transaction syntax.

Knowing what must be reasoned from memory and what can be checked in
documentation is itself an important engineering skill.
