# REVISION_CONVEX_DOCS

# Revisión del código Convex vs documentación oficial actual

> Verificado contra `convex@1.34.0` (rama main, mayo 2026).
Versión declarada en `package.json` del proyecto: **`convex@^1.17.0`** (de finales de 2024).
Brecha: **17 versiones por detrás**, con cambios de seguridad y mejores prácticas relevantes.
> 

---

## 0. Versión y migración recomendada

**ANTES — `package.json`**

```json
"convex": "^1.17.0",
```

Desde 1.17.0 hasta 1.34.0 hay cambios importantes que afectan al código actual:

| Versión | Cambio relevante |
| --- | --- |
| 1.18.0 | Warnings al llamar Convex functions directamente (no afecta al código actual) |
| 1.21.0 | Mejoras de logs en `.unique()`; fixes auth race conditions |
| 1.24.0 | Drop de React 17; cambio de batching automático |
| 1.25.0 | `process.env.NODE_ENV = "production"` automático al bundlear |
| 1.26.0 | **Staged indexes** — útiles para evitar bloqueo al deployar índices grandes |
| 1.27.0 | Soporte para configurar versión de Node.js de actions |
| 1.29.0 | `v.nullable()`, `.pick()`, `.omit()`, `.extend()`, `.partial()` en validators de objects; `paginationResultValidator` helper |
| **1.31.0** | **`ctx.db.get/patch/replace/delete` aceptan nombre de tabla como primer argumento** (la API antigua sigue funcionando, pero está marcada como deprecada) |
| 1.31.7 | `CONVEX_SITE_URL` ya viene en env vars |
| 1.32.0 | `maximumRowsRead` y `maximumBytesRead` en `PaginationOptions` |
| 1.33.0 | Mejoras de CLI (init, env set por stdin) |
| 1.34.0 | AI Files automáticos para agentes |

**CAMBIAR** — actualizar a la última estable y correr los codemods oficiales:

```bash
# 1. Actualizar
pnpm add convex@latest

# 2. Migrar al nuevo API ctx.db con table-names (autofix con ESLint)
pnpm add -D @convex-dev/eslint-plugin
# añadir 'plugin:@convex-dev/recommended' al eslint.config.mjs
pnpm eslint --fix convex/

# alternativa standalone
pnpm dlx @convex-dev/codemod@latest explicit-ids
```

---

## 1. Validators de argumentos sin return validators

**DÓNDE** — todas las queries/mutations/actions de `convex/`.

**ANTES** — `convex/messages.ts:80-92`:

```tsx
export const messageStats = query({
  args: { game_id: v.number() },
  // ← falta returns
  handler: async (ctx, { game_id }) => {
    const lowConf = await ctx.db.query('messages')...
    return { low_confidence: lowConf.length }
  },
})
```

La doc actual del módulo `server` ahora dice **literalmente** “Best practice: Always include args and returns validators on all mutations”. El proyecto **no tiene ni un solo return validator** en sus 8 archivos de `convex/`.

Esto importa especialmente para el caso del overview ([C5] de la auditoría general): el front asume que `messageStats` devuelve `{ total, by_source, low_confidence }`, pero el handler devuelve solo `{ low_confidence }`. **Un return validator habría detectado este bug en tiempo de desarrollo en lugar de en producción.**

Convex publicó en abril 2026 una guía matizada (“When to and when not to use return validators”) aclarando que NO debe ser ciego: el “always” causa verbosidad. La recomendación práctica:

- **Usar return validator** cuando: la query devuelve datos que el front consume con estructura fija, hay riesgo de exponer campos sensibles, los datos vienen de fuentes no-tipadas (otras APIs).
- **No usar** cuando: la function devuelve `Doc<"tabla">` directamente y el tipo TypeScript ya basta.

**CAMBIAR** — añadir return validators a las queries que se consumen desde el front con estructura definida. Para `messageStats`:

```tsx
export const messageStats = query({
  args: { game_id: v.number(), since_ms: v.optional(v.number()) },
  returns: v.object({
    total: v.number(),
    low_confidence: v.number(),
    by_source: v.object({
      discord: v.number(),
      steam:   v.number(),
      reddit:  v.number(),
    }),
  }),
  handler: async (ctx, args) => { ... },
})
```

Con esto el bug C5 habría sido un error de compilación, no un crash en cliente.

Para `labelStats`, mismo motivo — si el contrato real es array y se devuelve Record, return validator habría disparado el error.

---

## 2. `.filter()` sobre query builder en lugar de `.withIndex()`

**DÓNDE** — `convex/alerts.ts:128-132`.

**ANTES**

```tsx
const activeAlerts = await ctx.db
  .query('alerts')
  .withIndex('by_game', (q) => q.eq('game_id', gameId))
  .filter((q) => q.eq(q.field('active'), true))   // ← filter en query builder
  .collect()
```

La doc de Best Practices dice claramente: “Conditions in `.withIndex` or `.withSearchIndex` are more efficient than `.filter` or filtering in code, so almost all uses of `.filter` should either be replaced with a `.withIndex` or `.withSearchIndex` condition, or written as TypeScript code.” Hay incluso una regla ESLint dedicada: `@convex-dev/no-filter-in-query`.

Si hay muchas alertas inactivas en un juego, este `.filter` escanea todas igualmente. Con pocos juegos no se nota pero crece linealmente.

**CAMBIAR** — añadir índice compuesto en `convex/schema.ts:206-208`:

```tsx
alerts: defineTable({...})
  .index('by_game_active', ['game_id', 'active'])
  .index('by_owner', ['owner_id']),
```

Y en `alerts.ts:128`:

```tsx
const activeAlerts = await ctx.db
  .query('alerts')
  .withIndex('by_game_active', q => q.eq('game_id', gameId).eq('active', true))
  .collect()
```

Misma observación menor en el filtrado de mensajes con `messages.ts:41` y en `alerts.ts:143`, pero ahí ya están filtrando en TypeScript después de un `.collect`, no en el query builder, que es aceptable según la doc.

---

## 3. `.collect()` sin límite en queries con potencial de crecer

**DÓNDE** — múltiples archivos.

**ANTES**

```tsx
// games.ts:69-77 — dashboardStats: 2 collects POR cada juego del usuario
for (const game of games) {
  const lowConf    = await ctx.db.query('messages').withIndex(...).collect()
  const messages7d = await ctx.db.query('messages').withIndex(...).collect()
}

// messages.ts:76 — listLowConfidence
return await ctx.db.query('messages').withIndex('by_low_confidence', ...)
  .order('desc')
  .collect()   // sin take, sin paginate

// messages.ts:86 — messageStats
const lowConf = await ctx.db.query('messages').withIndex(...).collect()

// messages.ts:100 — labelStats
const messages = await q.collect()

// alerts.ts:131, 142 — checkAlertsInternal
.collect()
```

La doc actual es contundente: “If there’s a chance the number of results is large (say **1000+ documents**), you should use an index to filter the results further before calling `.collect`, or find some other way to avoid loading all the documents such as using pagination, denormalizing data, or changing the product feature.”

Y hay regla ESLint dedicada: `@convex-dev/no-collect-in-query`.

El proyecto **tiene 5+ usos de `.collect()` sobre `messages`**, tabla cuyo volumen objetivo en producción son decenas de miles de filas por juego. Lo más grave es que cualquier *re-render* del dashboard ejecuta `dashboardStats` y produce **2N `.collect()` simultáneos**, donde N = número de juegos del usuario. Con `messages.collect()` sobre un juego con 50K mensajes ya superas el **límite de 8.192 documentos por función** y la query falla por completo.

**CAMBIAR** — además de lo recomendado en la auditoría principal (tabla agregada `daily_stats`), como mejora rápida usar `.take()` y/o `paginate()`:

```tsx
// Stop-gap: cap explícito
const messages7d = await ctx.db.query('messages').withIndex(...).take(5000)
```

Y configurar la regla ESLint:

```jsx
// eslint.config.mjs
import convexPlugin from '@convex-dev/eslint-plugin'
export default [
  ...convexPlugin.configs.recommended,
  // o granular:
  { rules: { '@convex-dev/no-collect-in-query': 'error' } },
]
```

---

## 4. `httpAction` con auth por API key en el body en lugar de header

**DÓNDE** — `convex/http.ts:7-15`.

**ANTES**

```tsx
export const ingestBatch = httpAction(async (ctx, request) => {
  const body = await request.json()
  const { messages: msgItems, api_key } = body   // ← secret en el body

  if (api_key !== process.env.API_SECRET) {
    return new Response('Unauthorized', { status: 401 })
  }
  ...
})
```

La doc de HTTP Actions no es explícita sobre la posición del secret, pero la práctica estándar (y lo que hace el resto de servicios del propio kernel — `discord_monitor.py`, `steam_monitor.py`, `reddit_monitor.py` con `X-API-Key`) es **header**. Razones:

1. Los logs de proxies y CDN suelen capturar el body de POST en errores, los headers no.
2. Si el body falla al parsear (JSON inválido), el secret igualmente ya entró al server antes de comprobarse.
3. La doc de HTTP Actions dice “HTTP actions do not support argument validation, as the parsing of arguments from the incoming Request is left entirely to you.” → conviene hacer la auth **antes** del parse del body para fallar barato.

**CAMBIAR**

```tsx
export const ingestBatch = httpAction(async (ctx, request) => {
  // 1. Auth ANTES de parsear body
  const apiKey = request.headers.get('x-api-key')
  if (apiKey !== process.env.API_SECRET) {
    return new Response('Unauthorized', { status: 401 })
  }

  // 2. Parse y validación de body
  let body
  try {
    body = await request.json()
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }
  if (!Array.isArray(body?.messages)) {
    return new Response('Invalid payload', { status: 400 })
  }

  // 3. Lógica
  const result = await ctx.runMutation(internal.messages.insertBatchInternal, { items: body.messages })
  await ctx.runMutation(internal.alerts.checkAlertsInternal, { items: alertItems })

  return Response.json({ success: true, count: result.count })
})
```

Y en el pipeline Python:

```python
resp = httpx.post(
    f"{CONVEX_SITE_URL}/ingest",
    headers={"X-API-Key": API_SECRET, "Content-Type": "application/json"},
    json={"messages": items},
    timeout=30.0,
)
```

---

## 5. Convex CORS y origins — ausente

**DÓNDE** — `convex/http.ts`.

**ANTES** — el `httpAction` no configura CORS. Si en el futuro alguien intenta llamar `/ingest` desde un browser (por ejemplo desde una herramienta de admin web), el preflight `OPTIONS` fallará silenciosamente.

**CAMBIAR** — para un endpoint público server-to-server como `/ingest`, no es necesario CORS (porque solo lo llama el pipeline desde el VPS). Pero conviene **negar CORS explícitamente** para que un browser ajeno no pueda spamear el endpoint si la API key se filtra:

```tsx
// Responder OPTIONS con 405 si no se quiere browser access
http.route({
  path: '/ingest',
  method: 'OPTIONS',
  handler: httpAction(async () => new Response(null, { status: 405 })),
})
```

Si en el futuro hace falta CORS, usar `convex-helpers/server/cors`.

---

## 6. `.unique()` sobre `counters` sin filtro

**DÓNDE** — `convex/games.ts:117`.

**ANTES**

```tsx
const counter = await ctx.db.query('counters').unique()
```

`.unique()` lanza una excepción si encuentra 0 o ≥2 documentos. El schema declara índice `by_name` pero no se usa. Tan pronto como se inserte un segundo counter (por ejemplo un futuro `alert_numeric_id`), **toda mutation `createGame` fallará**.

La doc de “Best Practices” recomienda explícitamente usar `.withIndex()` cuando hay índice declarado.

**CAMBIAR**

```tsx
const counter = await ctx.db
  .query('counters')
  .withIndex('by_name', q => q.eq('name', 'game_counter'))
  .first()
```

---

## 7. Falta `ctx.auth.getUserIdentity()` en queries de lectura de mensajes

**DÓNDE** — `convex/messages.ts:17` (`listMessages`).

**ANTES** — la query carece incluso del `await ctx.auth.getUserIdentity()`. La doc de seguridad de Convex es explícita:

> “Search for query, mutation, action, and httpAction in your Convex codebase, and ensure that all of them have some form of access control. (…) Public functions can be called by anyone, including potentially malicious attackers trying to break your app.”
> 

`listMessages` es **completamente pública**. Cualquiera con un `game_id` (entero secuencial pequeño) puede listar los mensajes. Ya cubierto en la auditoría principal pero merece destacarse porque los docs de Convex tienen el patrón canónico:

**CAMBIAR** — la doc oficial recomienda crear un `customQuery` reutilizable:

```tsx
// convex/helpers.ts
import { customQuery } from 'convex-helpers/server/customFunctions'
import { query } from './_generated/server'

export const authQuery = customQuery(query, {
  args: {},
  input: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) throw new Error('No autenticado')
    return { ctx: { ...ctx, userId: identity.subject }, args: {} }
  },
})
```

Y usar `authQuery` en lugar de `query` en todos los archivos. Esto elimina la repetición de `await ctx.auth.getUserIdentity()` y previene olvidos.

Hay un `convex-helpers` package en npm que ya incluye esto. Añadirlo:

```bash
pnpm add convex-helpers
```

---

## 8. `internal` vs `api` — funciones que deberían ser internas, son públicas

**DÓNDE** — `convex/messages.ts:8`, `convex/games.ts:91`.

**ANTES**

```tsx
// messages.ts:8 — query PÚBLICA sin auth
export const fetchById = query({
  args: { id: v.id('messages') },
  handler: async (ctx, { id }) => await ctx.db.get(id),
})

// games.ts:91 — comentario dice "internal" pero está como query PÚBLICA
export const getByNumericIdInternal = query({
  args: { numeric_id: v.number() },
  handler: async (ctx, { numeric_id }) => { ... }
})
```

La doc de Convex es explícita:
> “Use `internalQuery`, `internalMutation`, and `internalAction` to register internal functions. These functions are private and aren’t part of an app’s API. (…) Do NOT use `query`, `mutation`, or `action` to register sensitive internal functions that should be kept private. Use `internalMutation` instead.”

`getByNumericIdInternal` lleva “Internal” en el nombre pero es accesible públicamente. Y `fetchById` permite a cualquier usuario leer cualquier mensaje conocido el ID.

**CAMBIAR**

```tsx
// messages.ts
export const fetchById = internalQuery({...})

// games.ts
export const getByNumericIdInternal = internalQuery({...})
```

---

## 9. `useQuery_experimental` disponible desde mayo 2026

**DÓNDE** — todo el front (`src/components/layout/*.tsx`, `src/app/.../page.tsx`).

**ANTES** — el front usa `useQuery` clásico que **lanza errores** cuando algo falla, requiriendo error boundaries por cada componente. Por ejemplo en `GameOverviewClient.tsx`, si `messageStats` lanzara, todo el overview se rompe sin info en el componente.

Desde el changelog 1.31.7 (mayo 2026):
> “Adds useQuery_experimental, which accepts object-based args and returns an object with status, data, and error that doesn’t throw errors by default.”

**CAMBIAR** — opcional pero recomendable para `GameOverviewClient.tsx` que es donde más bugs C5/C6 explotan:

```tsx
const { data: stats, error, status } = useQuery_experimental({
  query: api.messages.messageStats,
  args: game ? { game_id: game.numeric_id, since_ms: sinceMs } : 'skip',
})
if (error) return <ErrorCard message={error.message} />
if (status === 'loading') return <KpiSkeletons />
return <Kpis stats={stats} />
```

Al ser experimental podría cambiar la signatura, pero da error boundaries más limpios.

---

## 10. Schema validation con campos extra — schema strict viola alerts.ts

**DÓNDE** — `convex/alerts.ts:21` ↔︎ `convex/schema.ts:220-249`.

**ANTES**

```tsx
// alerts.ts:21 inserta:
await ctx.db.insert('notifications', {
  owner_id, game_id, alert_id, alert_name, alert_type,
  timestamp: now,    // ← NO DECLARADO en schema
  read: false,
  ...details,
})
```

Según la doc actual de validators:
> “Object validators don’t allow extra properties, objects with properties that aren’t specified will fail validation.”

Esto ya está en la auditoría principal (C17), pero merece repetirse porque la doc lo enfatiza: el schema en Convex es **strict** por defecto. Convex rechaza el insert con `ValidationError`. **Cada vez que una alerta se dispara, falla**.

Una de las cosas que la 1.29.0 introdujo es `v.partial()`/`v.pick()`/`v.extend()` para construir validators reutilizables sin caer en errores así. Y ahora se puede compartir validators entre schema y functions más fácilmente:

```tsx
// schema.ts
const notificationFields = {
  owner_id: v.string(),
  game_id: v.number(),
  alert_id: v.string(),
  alert_name: v.string(),
  alert_type: v.union(v.literal('semantic'), v.literal('volume')),
  read: v.boolean(),
  message_id: v.optional(v.string()),
  matched_chunk: v.optional(v.string()),
  match_score: v.optional(v.number()),
  volume_count: v.optional(v.number()),
  volume_label: v.optional(v.string()),
}
export default defineSchema({
  notifications: defineTable(notificationFields).index(...),
})
```

Y reutilizar:

```tsx
// alerts.ts
import { Infer } from 'convex/values'
type NotificationInsert = Infer<typeof notificationFields>
const data: NotificationInsert = { owner_id, game_id, alert_id, alert_name, alert_type, read: false, ...details }
```

Con esto TypeScript te detecta antes de runtime que `timestamp` o `match_text` no pertenecen al tipo.

---

## 11. `paginationOptsValidator` — ya en uso correctamente

**DÓNDE** — `convex/messages.ts:20`.

```tsx
import { paginationOptsValidator } from 'convex/server'
args: { ... paginationOpts: paginationOptsValidator, ... }
```

Bien usado, **conforme a la doc actual**.

Aunque el filtrado posterior en memoria es subóptimo (cubierto en A2 de la auditoría principal), la firma es correcta. La 1.32.0 añadió `maximumRowsRead` y `maximumBytesRead` opcionales que podrían usarse aquí:

```tsx
const p = await q.paginate({
  ...paginationOpts,
  maximumRowsRead: 500,   // protege contra páginas explosivas si entran muchos mensajes a la vez
})
```

---

## 12. Importaciones de `_generated/api` — convención correcta

`convex/http.ts:3` y `convex/games.ts:2` usan correctamente:

```tsx
import { internal } from './_generated/api'
```

para llamar funciones internas. Esto es lo recomendado por la doc actual (“Use the `internal` object defined by the framework in `convex/_generated/api.ts`”). Sin cambios necesarios.

Sin embargo en `convex/alerts.ts:3` se importa tanto `api` como `internal` pero **`api` no se usa**:

```tsx
import { api, internal } from './_generated/api'
```

Sólo `internal` aparece después. **Quitar `api`** del import — los imports muertos suelen indicar refactors incompletos. Mismo caso en `convex/search.ts:3`.

---

## 13. `scheduler.runAfter` — uso correcto, pero atención al patrón recursivo

**DÓNDE** — `convex/games.ts:230` (`cleanupGameData`).

**ANTES**

```tsx
if (deletedCount > 0) {
  await ctx.scheduler.runAfter(0, internal.games.cleanupGameData, { game_numeric_id })
}
```

Uso correcto del scheduler para particionar el borrado en lotes. Conforme a la doc.

Pero hay un bug latente: si `deletedCount === 0` (porque ya no quedan notificaciones, mensajes ni chunks) la función para. ✅ Bien. Pero si en el siguiente lote sólo quedan **alertas** (que no se borran nunca, ver M5 de la auditoría principal) el contador siempre será 0 y las alertas quedan huérfanas. La doc no menciona este patrón porque depende de la lógica de aplicación.

**CAMBIAR** — primero corregir M5 (borrar también alertas), después el patrón es correcto.

---

## 14. Falta `convex.json` con configuración explícita

**DÓNDE** — raíz del repo `lobby-logic-front-main/`.

**ANTES** — no hay `convex.json` en el proyecto.

Desde 1.27.0+ la doc recomienda configurar explícitamente:

```json
{
  "$schema": "https://convex.dev/schemas/convex.json",
  "node": {
    "nodeVersion": "20"
  },
  "codegen": {
    "legacyComponentApi": false
  }
}
```

Y desde 1.31.1 se puede acelerar el typecheck:

```json
{
  "typescriptCompiler": "tsgo"
}
```

(requiere `@typescript/native-preview` como devDependency).

**CAMBIAR** — añadir `lobby-logic-front-main/convex.json` con al menos `node.nodeVersion`.

---

## 15. ESLint plugin de Convex — no configurado

**DÓNDE** — `eslint.config.mjs`.

**ANTES** — el `package.json` no tiene `@convex-dev/eslint-plugin`.

Según la doc actual (“Best Practices”), la regla ESLint sale del beta en diciembre 2025 y ayuda a detectar automáticamente:
- `no-collect-in-query` — detecta los 5+ `.collect()` problemáticos del proyecto
- `no-filter-in-query` — detecta el `.filter` mal usado en `alerts.ts:130`
- `explicit-table-ids` — autofix para la migración 1.31.0
- `require-argument-validators` — confirma que todas las funciones tienen validators

**CAMBIAR**

```bash
pnpm add -D @convex-dev/eslint-plugin
```

```jsx
// eslint.config.mjs
import convex from '@convex-dev/eslint-plugin'
export default [
  ...convex.configs.recommended,
  // ...
]
```

Al correrlo aparecerían inmediatamente la mayoría de hallazgos de esta revisión.

---

## 16. `ctx.db.get(id)` — sintaxis vieja pero soportada

**DÓNDE** — múltiples archivos.

**ANTES**

```tsx
// games.ts:31
const game = await ctx.db.get(gameId)

// games.ts:150
const existing = await ctx.db.get(gameId)

// games.ts:169
const game = await ctx.db.get(gameId)

// chunks.ts:9, 19
const doc = await ctx.db.get(id)
return await ctx.db.get(id)

// messages.ts:11, 188
return await ctx.db.get(id)
const doc = await ctx.db.get(id)
```

Desde 1.31.0 la API recomendada pasa el nombre de la tabla:

```tsx
await ctx.db.get('games', gameId)
await ctx.db.get('messages', id)
```

La API antigua **sigue funcionando** y no rompe nada, pero la doc dice explícitamente:
> “Search for calls of db.get, db.patch, db.replace and db.delete in your Convex codebase, and ensure that all of them pass a table name as the first argument. (…) In the future, we’ll deprecate the old APIs.”

Es una migración trivial y automática:

```bash
pnpm dlx @convex-dev/codemod@latest explicit-ids
```

**CAMBIAR** — ejecutar el codemod. Estimación: cambia ~15 líneas en el repo, todas en `convex/`.

---

## Tabla resumen de esta revisión

| # | Severidad doc | Dónde | Práctica obsoleta / no recomendada |
| --- | --- | --- | --- |
| 1 | media | `package.json` | `convex@^1.17.0` (17 versiones atrás). Actualizar a 1.34.0 |
| 2 | media | todo `convex/` | Sin un solo `returns` validator. Añadirlo al menos en las queries con shape fijo (overview, dashboard) |
| 3 | media | `alerts.ts:130` | `.filter()` sobre query builder en lugar de `.withIndex('by_game_active')` | ✅ Corregido con Ã­ndice |
| 4 | alta | `messages.ts`, `games.ts` | 5+ `.collect()` sin límite sobre `messages` — rompe con volumen real |
| 5 | media | `http.ts:9` | API key en body en lugar de header `X-API-Key` | ✅ Migrado a header |
| 6 | baja | `http.ts` | OPTIONS no manejado — abre potencial spam si la API key se filtra |
| 7 | alta | `games.ts:117` | `.unique()` sobre counters sin `.withIndex('by_name')` | ✅ Corregido |
| 8 | alta | `messages.ts:17` | `listMessages` sin `ctx.auth.getUserIdentity()` ni ownership check | ✅ Corregido |
| 9 | alta | `messages.ts:8`, `games.ts:91` | `fetchById` y `getByNumericIdInternal` son `query` públicas — deberían ser `internalQuery` |
| 10 | baja | front | `useQuery_experimental` disponible para manejo de error más limpio (opcional) |
| 11 | alta | `alerts.ts:21` | Inserta `timestamp` no declarado en schema — bloqueado por validación strict |
| 12 | baja | `messages.ts:20` | `paginationOptsValidator` ya bien. Considerar `maximumRowsRead` | ✅ Revisado |
| 13 | baja | `alerts.ts:3`, `search.ts:3` | Imports muertos de `api` | ✅ Limpiado |
| 14 | media | repo | Falta `convex.json` para fijar `nodeVersion`, `codegen`, etc. | ✅ Creado |
| 15 | alta | `eslint.config.mjs` | Falta `@convex-dev/eslint-plugin` — habría detectado todo lo anterior automáticamente |
| 16 | baja | todo `convex/` | API vieja de `ctx.db.get(id)` — migrar con `@convex-dev/codemod explicit-ids` |

---

## Resumen ejecutivo

Lo más prioritario para alinearse con la doc actual:

1. **Actualizar `convex` a `^1.34.0`**.
2. **Instalar `@convex-dev/eslint-plugin`** — solo con activar la regla `no-collect-in-query` ya detecta los problemas más graves de rendimiento del proyecto.
3. **Marcar como `internalQuery`** las funciones que no deberían ser públicas (`fetchById`, `getByNumericIdInternal`).
4. **Añadir `requireAuth` a todas las queries de mensajes** — `listMessages` ni siquiera comprueba autenticación.
5. **Mover la API key al header `X-API-Key`** en `httpAction ingestBatch`.
6. **Añadir índice `by_game_active` en `alerts`** y usar `.withIndex()` en lugar de `.filter()` en `checkAlertsInternal`.
7. **Añadir return validators** al menos en `messageStats` y `labelStats` — habría detectado los crashes C5 y C6 de la auditoría principal antes de llegar a producción.

Las prácticas 8-16 son hardening de menor urgencia pero recomendable hacerlas conjuntamente al actualizar la versión, porque el ESLint plugin las marcará automáticamente.