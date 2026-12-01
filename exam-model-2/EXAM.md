# Alternative Exam Model — Fruit Packing API “El Norte”

Programming IV — Node.js 22 and Express 5

## Scenario

At the end of each harvest day, producers bring apples to the packing plant
“El Norte”. A scale measures the gross weight, the percentage of damaged fruit,
and the estimated packing yield. The API validates the measurement, calculates
the amount owed to the producer, and stores the reception.

The API exists only partially. Complete it and diagnose the defects.

## Rules

- Suggested duration: 90 minutes.
- Individual work.
- Runtime: Node.js 22 and Express 5.
- Do not install packages other than Express.
- Do not modify the files marked “provided”.
- A correct result without an explanation of the mechanism receives only partial
  credit.
- Visible tests are not the complete specification.

## Suggested project structure

```text
common/token.js                 provided: signing and verification
data/trucks.js                  provided: exact HTTP request bodies
src/app.js                      provided: application and middleware order
src/store.js                    provided: in-memory storage
src/errors/problem.js           provided: Problem class
src/services/settlement.js      PART 1.1
src/validation/load.js          PART 1.2
src/routes/loads.js             PART 1.3
src/middleware/auth.js          PART 2: three defects
src/middleware/errors.js        PART 2: two defects
test/visible.test.js            a few visible tests
```

The provided token module emits HMAC-signed tokens with roles `operator` and
`auditor`. The API never emits tokens.

## API contract

All `/loads` routes require:

```text
Authorization: Bearer <token>
```

Roles:

- `operator`: may create and read loads;
- `auditor`: may only read loads.

| Method and path | Role | Successful response |
| --- | --- | --- |
| `POST /loads` | operator | `201`, stored load, `Location: /loads/<id>` |
| `GET /loads?producer=&limit=` | either | `200`, `{ items, total }` |
| `GET /loads/:id` | either | `200`, load, or `404 not-found` |

Common errors:

| Situation | Status | Problem type |
| --- | --- | --- |
| missing, invalid, or expired token | 401 | `unauthenticated` |
| valid token with insufficient role | 403 | `forbidden` |
| malformed JSON | 400 | `invalid-json` |
| unexpected server error | 500 | `internal`, with no technical details |

All errors use `application/problem+json` and include an `instance` field.

## Part 1 — Complete the API (50 points)

### 1.1 Settlement service (10 points)

Implement `settle({ grossKg, damage, packingYield, category })`.

The function must be pure and must not know about HTTP or storage.

Constants:

| Constant | Value |
| --- | --- |
| base damage | 5% |
| premium price | USD 1.80 per packed kg |
| standard price | USD 1.40 per packed kg |
| economy price | USD 1.00 per packed kg |

Formula:

```text
if damage > 5:
  usableKg = grossKg * (100 - damage) / (100 - 5)
else:
  usableKg = grossKg

packedKg = usableKg * packingYield / 100
amount = packedKg * price(category)
```

Return `usableKg`, `packedKg`, and `amount`, each rounded to two decimals.
Round only when returning; intermediate calculations must keep their full
precision.

Example:

```text
grossKg = 10000
damage = 8
packingYield = 70
category = "premium"

usableKg = 10000 * 92 / 95 = 9684.2105...
packedKg = 9684.2105... * 0.70 = 6778.9473...
amount = 6778.9473... * 1.80 = 12202.1052...

result:
{ usableKg: 9684.21, packedKg: 6778.95, amount: 12202.11 }
```

### 1.2 Input validation (20 points)

Implement `validateLoad(body)`.

If a rule fails, throw a `422` `invalid-load` Problem with
`{ field: <first failing field> }`.

Apply the rules in this order:

1. The body is a non-null object and is not an array. Otherwise `field` is
   `"body"`.
2. Only these five fields are allowed:
   `producer`, `grossKg`, `damage`, `packingYield`, `category`.
   Any other field is rejected.
3. `producer` is a string whose trimmed length is between 3 and 50 characters.
   Store it trimmed.
4. `grossKg` is a number, an integer, and between 1 and 25000 inclusive.
5. `damage` is a number between 0 and 25 inclusive.
6. `packingYield` is a number between 50 and 90 inclusive.
7. `category` is exactly `"premium"`, `"standard"`, or `"economy"`.

The string `"10000"` is not a number. Do not coerce it.

On success, return a new object with only the five clean fields.

### 1.3 Routes (20 points)

Implement all three routes in `src/routes/loads.js`.

#### `POST /loads`

1. Require the `operator` role.
2. Validate the body.
3. Calculate the settlement.
4. Add `recordedBy`, taken from the token `sub`.
5. Store the five input fields, the three calculated fields, and
   `recordedBy`.
6. Return `201`, the stored object, and
   `Location: /loads/<id>`.

#### `GET /loads`

- `producer`, when present, filters by exact equality.
- `limit` is an integer from 1 to 25.
- If `limit` is absent, use 5.
- Invalid `limit` produces `400 invalid-parameter` with `field: "limit"`.
- `items` are ordered from newest to oldest by descending id and are limited
  after filtering.
- `total` is calculated over every matching load, not only the returned items:

  ```json
  {
    "loads": 0,
    "packedKg": 0,
    "amount": 0
  }
  ```

  `packedKg` and `amount` are rounded to two decimals.

#### `GET /loads/:id`

Return the matching load or `404 not-found`.

## Part 2 — Diagnose and fix defects (35 points)

The starter's `src/middleware/auth.js` contains three defects and
`src/middleware/errors.js` contains two defects.

For every defect:

1. show a concrete `curl`, `fetch`, or test that reproduces it;
2. fix it;
3. document the location, observable behavior, mechanism, and fix.

The expected contracts are:

### Authentication middleware

- no, invalid, or expired token -> `401 unauthenticated`;
- valid token -> set `req.user = { sub, role }` and continue;
- a valid user with an insufficient role -> `403 forbidden`;
- authentication failure must not continue into a protected route.

### Error middleware

- a `Problem` uses its public status and type;
- malformed JSON is `400 invalid-json`;
- unexpected errors are logged server-side but do not expose a message or stack
  to the client;
- do not attempt a second response after headers have been sent.

Complete `DEFECTS.md` with your five findings.

## Part 3 — Prediction (15 points)

Predict the exact output before executing each fragment. Then execute it and
explain any mistake in your model.

### 3.1

```js
const query = Object.fromEntries(new URLSearchParams("limit=3&offset=0"));
const limit = query.limit ?? 10;
const offset = query.offset || 1;
console.log(limit + 1, offset, typeof limit);
console.log(["a", "b", "c", "d"].slice(0, limit + 1).length);
```

Explain why `offset` does or does not become `1`.

### 3.2

```js
const express = require("express");
const app = express();

app.use((req, res, next) => {
  console.log("M1");
  next();
  console.log("M2");
});

app.use(async (req, res) => {
  console.log("N1");
  await Promise.resolve();
  console.log("N2");
  res.json({ ok: true });
});

const server = app.listen(0, async () => {
  await fetch(`http://localhost:${server.address().port}/`);
  console.log("DONE");
  server.close();
});
```

Give the exact order and state whether `M2` runs before the client receives the
response.

### 3.3

```js
const body = JSON.parse(
  '{"grossKg": 1e309, "damage": "8", "category": null}'
);

console.log(
  body.grossKg > 0,
  body.damage > 5,
  Number.isFinite(body.grossKg)
);

console.log(JSON.stringify({
  kg: body.grossKg,
  missing: undefined,
  invalid: NaN,
  category: body.category
}));
```

Explain what an Express `res.json` call would send for the second value.

## Part 4 — Theory

Write developed answers, not memorized definitions. Maximum 12 lines per
question.

### T1 — Status codes

For each request, give the status and problem type, then justify why it is not
the closest alternative:

1. `GET /loads` without `Authorization`;
2. `POST /loads` with a valid `auditor` token;
3. `POST /loads` with truncated JSON;
4. `POST /loads` with `"grossKg": "10000"`;
5. `GET /loads?limit=100`.

Close with one sentence contrasting 400/422 and one sentence contrasting
401/403.

### T2 — Signed tokens

A classmate proposes:

```js
const payload = JSON.parse(
  Buffer.from(token.split(".")[1], "base64url").toString()
);
```

Explain the attack this enables. Explain why a verifier must select an allowed
algorithm on the server instead of trusting `alg` from the token, and explain
why checking `exp` is necessary even after signature verification succeeds.

### T3 — Retry safety

The scale sends a `POST /loads`. The TCP connection is lost before the client
receives the response, so the scale retries.

1. What happens in this API without idempotency?
2. Design `Idempotency-Key`: what is stored, what is replayed, why is a body
   fingerprint needed, and what happens while the first request is processing?
3. Why is repeating a `PUT` normally idempotent while repeating a `POST` is not?

### T4 — Large CSV import

At the end of the season, the scale uploads a 2 GB CSV to
`POST /loads/batch`. A colleague writes:

```js
let text = "";
req.on("data", chunk => { text += chunk; });
req.on("end", () => {
  processCsv(text);
  res.status(201).end();
});
```

Explain the memory and event-loop problems. Explain how `pipeline` and
backpressure solve the streaming problem, what happens when the client
disconnects halfway through, and exactly when `201` may be returned.

## Suggested scoring

| Section | Points |
| --- | ---: |
| Settlement | 10 |
| Validation | 20 |
| Routes | 20 |
| Defect diagnosis | 35 |
| Predictions | 15 |
| Theory | separate evaluation |

For an oral defense, be prepared to explain:

- why the validation order is observable;
- why totals cannot be calculated from `items`;
- why a valid token is not the same as a permitted role;
- why `return next(error)` matters;
- why a signature does not replace expiration;
- why a stream must not be accumulated in memory.
