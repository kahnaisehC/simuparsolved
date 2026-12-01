# Respuestas — Parte 3 y Parte teórica

## Parte 3 — Predicción

### 3.1

**Salida exacta:**

```text
21 0 string
5
```

**Por qué.** `URLSearchParams` siempre devuelve strings: `query` es `{ limite: "2", pagina: "0" }`. El operador `??` sólo reemplaza `null`/`undefined`, así que `limite` queda como el string `"2"`; por eso `limite + 1` es concatenación (`"2" + 1 = "21"`) y `typeof limite` es `"string"`. `pagina` no vale `1` porque `"0"` es un string no vacío y, por lo tanto, **truthy**; `"0" || 1` devuelve `"0"`. Para obtener números habría que convertir explícitamente (`Number(...)`) y validar `NaN`, no confiar en `||` (que además trataría el número `0` como falso). En la segunda línea, `slice(0, "21")` convierte el string a número (`21`), pero el array sólo tiene 5 elementos, así que devuelve los 5 y `.length` es `5`. Al ejecutarlo, la salida coincide con la predicción.

### 3.2

**Orden exacto:**

```text
A1
B1
A2
B2
C
```

**Por qué.** El primer middleware corre sincrónicamente: imprime `A1` y llama a `next()`. Ese `next()` entra al segundo middleware, que también empieza sincrónicamente: imprime `B1` y llega a `await null`. El `await` suspende esa función y devuelve una promesa pendiente; el control vuelve al primer middleware, que sigue después de `next()` e imprime `A2`. Recién cuando se vacía la pila actual se ejecuta la microtarea que reanuda el segundo middleware: imprime `B2` y llama a `res.json`. Por eso **`A2` sale antes de que el cliente reciba la respuesta**: la respuesta se escribe después de `B2`, y el `fetch` del cliente sólo se resuelve cuando el servidor ya la envió; por eso `C` queda último. El orden no es "A1, A2, B1, B2" porque `next()` no espera a que termine el handler async.

### 3.3

**Salida exacta:**

```text
true true false
{"kg":null,"total":null,"grado":null}
```

**Por qué.** `JSON.parse` acepta `1e309` como número válido de JSON; al no entrar en un `double` de JS se convierte en `Infinity`. `Infinity > 0` es `true`. `body.humedad > 11` compara `"12" > 11`: el operador `>` convierte el string a número, da `12 > 11`, `true`. `Number.isInteger(Infinity)` es `false` (Infinity no es un entero finito). En la segunda línea, `JSON.stringify` no puede representar `Infinity` ni `NaN`: los serializa como `null`; y una propiedad con valor `undefined` se omite del objeto. Por eso `fecha` desaparece y quedan `"kg":null,"total":null,"grado":null`. Si una API hace `res.json` con esos valores, al cliente le llega exactamente ese JSON: `res.json` usa `JSON.stringify`, no falla, y convierte los números inválidos en `null` silenciosamente. Es peligroso porque el cliente recibe un `null` que parece un dato válido cuando en realidad se perdió el número. En esta API ese body ni siquiera llega a guardarse: `Number.isInteger(Infinity)` es falso y `"12"` no es number, así que responde `422` (campos `kgBrutos`/`humedad`). Al ejecutar el fragmento, la salida coincide.

## Parte teórica

### T1 — Códigos de estado

- **(a) `GET /entregas` sin `Authorization`: `401 no-autenticado`.** No hay credenciales, así que el servidor no sabe quién es el cliente. No corresponde `403` porque ése supone una identidad ya autenticada; tampoco `400`, porque el pedido está bien formado.
- **(b) `POST /entregas` con token válido de rol `consulta`: `403 sin-permiso`.** El token es válido: el cliente está autenticado como `juan`, pero su rol no puede registrar. No es `401` (las credenciales sirven) ni `422` (el problema no es el body).
- **(c) `POST` con JSON cortado: `400 json-invalido`.** El parser no puede siquiera construir el objeto: es un error de sintaxis del request. No es `422` porque `422` presupone un body bien formado que se pudo interpretar; tampoco `500`, porque la culpa es del cliente.
- **(d) `POST` con `"kgBrutos": "11000"`: `422 entrega-invalida`, `campo: "kgBrutos"`.** El JSON es válido y se entiende, pero el tipo del campo es incorrecto (`string` en vez de `number`). No es `400` (la sintaxis está bien) ni `500` (es un dato inválido del cliente).
- **(e) `GET /entregas?limite=500`: `400 parametro-invalido`, `campo: "limite"`.** El parámetro existe pero está fuera del rango 1..50; el contrato de esta API pide `400` para query inválida. No es `422` porque `422` está reservado para la validación semántica del body de la entrega.

**400 vs 422:** `400` es un request que no se puede procesar por su forma (JSON roto, parámetro mal formado); `422` es un request bien formado y entendido, pero con contenido semánticamente inválido. **401 vs 403:** `401` significa "no estás autenticado / tus credenciales no son válidas"; `403` significa "sé quién sos, pero no tenés permiso".

### T2 — JWT

El código propuesto **no verifica la firma**: sólo decodifica la parte del payload y confía en ella. Cualquiera puede tomar un token propio, cambiar `rol` de `consulta` a `operador`, cambiar `sub` o `exp`, volver a codificar el JSON en base64url y mandarlo; la API lo aceptaría. El ataque es de **suplantación y escalada de privilegios**: no hace falta conocer el secreto, alcanza con editar el texto. También podría poner cualquier header o firma, porque nadie los mira.

`verificarToken` rechaza `"alg": "none"` porque **fija el algoritmo** en HS256 y calcula la firma esperada con el secreto del servidor; no usa el `alg` que declara el token para elegir cómo verificar. Si confiara en el header, un atacante pondría `alg: none` y una firma vacía, y muchos verificadores ingenuos aceptarían el token sin comprobar nada. Fijar el algoritmo también evita la confusión de algoritmos (por ejemplo, que se use una clave pública como secreto HMAC).

Controlar `exp` sirve porque la firma prueba que el token lo emitió el servidor y que no fue alterado, pero **no prueba que siga vigente**: un token robado o filtrado seguiría siendo válido para siempre. `exp` acota la ventana de uso, obliga a reautenticarse y reduce el daño si el token se filtra. Se compara contra el reloj del servidor, no contra lo que diga el cliente; el chequeo `payload.exp > ahora()` rechaza también tokens sin `exp` válido. No es un mecanismo de revocación, pero limita la exposición.

### T3 — Idempotencia

1. **Qué pasa hoy:** cada `POST` ejecuta `almacen.agregar`, que asigna un id nuevo y liquida otra vez. Si la balanza reintenta porque se cortó la conexión antes de la respuesta, quedan **dos entregas iguales**: se cuenta dos veces la fibra, se suman dos importes y la desmotadora termina pagándole dos veces al productor. El que pierde plata es la desmotadora (y los totales/reportes quedan inflados); la ambigüedad es justamente que el cliente no sabe si el primer pedido se procesó.

2. **Solución con `Idempotency-Key`:** el cliente genera una clave única (UUID) por operación lógica y manda la misma en cada reintento. El servidor guarda, por clave y por endpoint/tenant, una huella del body (hash SHA-256), el estado (`processing`/`completed`), y la respuesta completa (status, headers como `Location`, body e id) con un TTL. Antes de procesar, **reserva la clave atómicamente** (unique index o `INSERT ... ON CONFLICT`); si no existía, procesa y guarda la respuesta antes de contestar. Si la clave ya está `completed` y el hash coincide, devuelve la respuesta guardada (mismo `201`, mismo `Location`, mismo body) sin crear otra entrega. Si el hash **no** coincide, responde `409`/`422`: la misma clave con otro body es un error del cliente o una colisión, y sin la huella se podría devolver la respuesta de otra operación o aplicar dos veces datos distintos. Si la repetición llega mientras la primera está `processing`, responde `409 Conflict` (o `425 Too Early`) con `Retry-After`, sin procesar en paralelo; nunca se contesta `201` antes de terminar. Si el primer intento falla, la clave se libera/marca fallida para permitir el reintento.

3. **PUT vs POST:** `PUT` apunta a una URL conocida y reemplaza el recurso con una representación completa; repetir el mismo `PUT` deja el mismo estado final, por eso es idempotente por definición. `POST` a una colección significa "creá otro recurso": el servidor decide el id, así que dos pedidos iguales crean dos recursos distintos. La clave de idempotencia le da al `POST` una identidad que el protocolo no tiene.

### T4 — Streams

El código del compañero acumula **todo el CSV de 2 GB en un string** (`texto += c`), además de los buffers de cada chunk. La memoria crece sin límite hasta agotar el heap de V8: el proceso muere por OOM o entra en un GC permanente. Además, `procesar(texto)` es síncrono y bloquea el event loop: mientras corre, **ningún otro pedido avanza** (ni siquiera `/salud`), todos hacen timeout, y un solo cliente puede tumbar la API (DoS). Tampoco hay manejo de error/abort: si el cliente corta, queda el buffer parcial y no se limpia nada.

Con `pipeline` (`node:stream/promises`) se conectan `req` → parser de CSV (transform) → writable que persiste por filas/lotes. `pipeline` propaga errores y destruye todos los streams si uno falla. La **contrapresión** aparece cuando el writable llena su buffer interno (`highWaterMark`): `write()` devuelve `false` y `pipeline` pausa la lectura del socket hasta el evento `drain`; así la base lenta frena la subida (TCP reduce la ventana) y la memoria queda acotada, en vez de crecer con el archivo. Si el cliente corta a mitad, `pipeline` termina con error y destruye el flujo: hay que borrar el archivo temporal y/o hacer rollback de la transacción, para no dejar filas a medio escribir. Se puede responder `201` **sólo cuando** el stream terminó de consumirse y todas las filas quedaron validadas y persistidas; si se responde antes, una fila posterior puede fallar y ya no se puede cambiar el status. Si se usa archivo temporal, se renombra recién al final; si se usa transacción, se confirma recién al final.
