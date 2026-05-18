# AUDITORIA_LOBBY_LOGIC

# Auditoría técnica · Lobby Logic

> Revisión completa post-refactor del 15 — 18/05/2026.
Cubre **UI** (Next.js / `src/`), **BACK** (Convex / `convex/`) y **KERNEL** (Python / scrapers + pipeline + search engine).
Cada hallazgo indica **dónde**, **qué hay ahora** y **qué hay que cambiar**.
> 

---

## Resumen ejecutivo

Tras el refactor el stack tiene mejor arquitectura interna (HTTP action para ingesta, `dashboardStats` agregada, scheduler para borrado paginado, `cleanupGameData` recursivo, rate limit en `/api/search`, sistema de i18n, ownership en `getGame`). Sin embargo aparecen **rupturas nuevas que dejan el producto inoperativo** en buena parte del flujo principal:

- El **pipeline Python no puede escribir en Convex**: llama a `messages:insertBatch` y `alerts:checkAlerts` que ya no existen como mutations públicas → cero mensajes persistidos.
- **Crear un juego falla siempre**: `POST /api/games` no envía `owner_id` y `createGame` lo declara obligatorio.
- **Búsqueda semántica y alertas semánticas rotas**: el front llama a `/embeddings` con `{ text }`, el kernel sólo expone `/embed` con `{ query, game_id }`.
- **El overview crashea al hidratar**: el front pide `stats.total` y `stats.by_source.*`, pero `messageStats` sólo devuelve `{ low_confidence }`.
- **Cualquier cambio de filtro en el feed crashea**: `router.replace(...)` referencia una variable `router` que no existe.
- **Settings rompe la app**: `useMutation(api.games.setGameActive)` apunta a una mutation que no existe en Convex.
- **Página de alertas no funciona**: usa `api.alerts.setAlertActive` y `api.alerts.markAsRead`, ninguna existe.
- **Revisión humana no funciona**: usa `api.messages.discardMessage` que no existe, y consume el resultado de `listLowConfidence` como `messages.items` cuando devuelve un array plano.
- **Endpoints Discord (servers, channels) están conectados con paths y shapes que el bot no expone**.

Categorizo a continuación por severidad.

---

## 🔴 CRÍTICO — rompe funcionalidad core

### [C1] Pipeline Python no puede escribir en Convex

**DÓNDE** — KERNEL `pipeline.py` líneas 664, 819, 825.

**ANTES**

```python
# pipeline.py:664
result = self._convex_mutation("messages:insertBatch", {"items": items})

# pipeline.py:819
self._convex_mutation("alerts:checkAlerts", {"items": alert_items})

# pipeline.py:825 — usa /api/mutation con header Authorization: Convex DEPLOY_KEY
```

En Convex, las mutations a las que apunta **ya no existen como públicas**:
- `convex/messages.ts:145` — sólo `insertBatchInternal` como `internalMutation`.
- `convex/alerts.ts:118` — sólo `checkAlertsInternal` como `internalMutation`.

Las `internalMutation` no son llamables desde la HTTP API de Convex. El nuevo endpoint correcto es el `httpAction` `POST /ingest` en `convex/http.ts` con `api_key` en el body.

**CAMBIAR** — sustituir las dos llamadas por una única POST al `httpAction`:

```python
def _send_to_convex(self, items: list, api_key: str) -> dict:
    url = f"{CONVEX_SITE_URL.rstrip('/')}/ingest"
    # OJO: es CONVEX_SITE_URL (.convex.site), NO CONVEX_URL (.convex.cloud)
    resp = httpx.post(url, json={"messages": items, "api_key": api_key}, timeout=30.0)
    resp.raise_for_status()
    return resp.json()
```

Y eliminar la llamada separada a `alerts:checkAlerts` — el `httpAction` ya dispara `checkAlertsInternal` internamente.

**Nota crítica adicional**: `httpAction` se sirve en el dominio `.convex.site`, no en `.convex.cloud`. Añadir `CONVEX_SITE_URL` al `.env` del pipeline.

---

### [C2] POST /api/games no envía `owner_id` — crear juego falla siempre

**DÓNDE** — UI `src/app/api/games/route.ts:45-58` ↔︎ BACK `convex/games.ts:103-114`.

**ANTES**

```tsx
// route.ts:45 — no pasa owner_id
const result = await fetchMutation(api.games.createGame, {
  name, slug, steam_enabled, steam_app_ids, reddit_enabled, ...
  // owner_id ausente
}, { token })

// games.ts:103 — owner_id es obligatorio
export const createGame = mutation({
  args: {
    name: v.string(),
    slug: v.string(),
    owner_id: v.string(),   // ← required
    ...
  },
```

Convex valida los `args` antes de ejecutar el handler. Como falta `owner_id`, la mutation rechaza con `ArgumentValidationError` antes incluso de llegar al cuerpo. **Crear cualquier juego desde el wizard falla siempre**.

**CAMBIAR** — derivar `owner_id` dentro de la propia mutation, no aceptarlo como argumento del cliente (es un dato sensible que nunca debería venir del cliente):

```tsx
// convex/games.ts — quitar owner_id de args
export const createGame = mutation({
  args: {
    name: v.string(), slug: v.string(),
    steam_enabled: v.boolean(), ...
    // owner_id se obtiene de ctx.auth, NO del cliente
  },
  handler: async (ctx, args) => {
    const owner_id = await requireAuth(ctx)
    // ...
    return await ctx.db.insert('games', { ...args, owner_id, numeric_id, ... })
  },
})
```

---

### [C3] `createGame` retorna un string, el route lee `result.gameId`

**DÓNDE** — UI `src/app/api/games/route.ts:59` ↔︎ BACK `convex/games.ts:126`.

**ANTES**

```tsx
// games.ts:126 — retorna Id<'games'> (string)
return await ctx.db.insert('games', { ...args, numeric_id, active: true, ... })

// route.ts:59 — espera objeto
gameId = result.gameId        // undefined
numeric_id = result.numeric_id  // undefined
```

Aunque el bug C2 se arregle, `createGame` devuelve un string y la route lo trata como objeto. El wizard lee `data.gameId` en `NewGameWizard.tsx:203` y siempre obtiene `undefined`, lanzando `"El servidor no devolvió un ID de juego"`.

**CAMBIAR** — `createGame` debe devolver `{ gameId, numeric_id }`:

```tsx
const gameId = await ctx.db.insert('games', { ...args, owner_id, numeric_id, ... })
return { gameId, numeric_id }
```

---

### [C4] Búsqueda semántica y alertas semánticas rotas — path y body incorrectos

**DÓNDE** — UI `src/app/api/search/route.ts:32` y `src/app/api/games/[gameId]/alerts/route.ts:33` ↔︎ KERNEL `search_engine.py:116`.

**ANTES**

```tsx
// front llama /embeddings con { text }
await fetch(`${process.env.SEARCH_API_URL}/embeddings`, {
  body: JSON.stringify({ text: query }),
})
```

```python
# search_engine.py:116 — endpoint real
@app.post("/embed", response_model=SearchResponse)
def embed(body: SearchRequest):  # SearchRequest: { query: str, game_id: int }
```

El front llama a `/embeddings` (plural, no existe) y manda `{ text }` cuando el contrato Pydantic es `{ query, game_id }`. **Resultado: 404 al instante en buscador y al crear cualquier alerta semántica**.

**CAMBIAR** — en ambas rutas, corregir path y payload:

```tsx
const vectorRes = await fetch(`${process.env.SEARCH_API_URL}/embed`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-API-Key': process.env.API_SECRET! },
  body: JSON.stringify({ query: phrase, game_id: game.numeric_id }),
})
```

---

### [C5] Overview crashea — `messageStats` no devuelve los campos que el front pide

**DÓNDE** — BACK `convex/messages.ts:80-92` ↔︎ UI `src/components/layout/GameOverviewClient.tsx:258-286`.

**ANTES**

```tsx
// messages.ts:88 — sólo devuelve un campo
return { low_confidence: lowConf.length }

// GameOverviewClient.tsx — lee campos que no existen
value={stats!.total.toLocaleString('es')}           // crash
value={stats!.by_source.discord.toLocaleString(...)}  // crash
value={stats!.by_source.steam.toLocaleString(...)}    // crash
value={stats!.by_source.reddit.toLocaleString(...)}   // crash
```

`stats.total` es `undefined`, `stats.by_source` es `undefined`, y `undefined.toLocaleString()` lanza `TypeError` que rompe el render del overview entero.

**CAMBIAR** — ampliar `messageStats` para devolver lo que el overview consume:

```tsx
export const messageStats = query({
  args: { game_id: v.number(), since_ms: v.optional(v.number()) },
  handler: async (ctx, { game_id, since_ms }) => {
    const all = await ctx.db.query('messages')
      .withIndex('by_game_timestamp', q => q.eq('game_id', game_id))
      .collect()
    const filtered = since_ms
      ? all.filter(m => m.timestamp * 1000 >= since_ms)
      : all
    return {
      total: filtered.length,
      low_confidence: filtered.filter(m => m.low_confidence).length,
      by_source: {
        discord: filtered.filter(m => m.source_type === 'discord').length,
        steam:   filtered.filter(m => m.source_type === 'steam').length,
        reddit:  filtered.filter(m => m.source_type === 'reddit').length,
      },
    }
  },
})
```

También sacar `since_ms` al schema de args.

---

### [C6] `labelStats` devuelve `Record`, el front hace `.map`

**DÓNDE** — BACK `convex/messages.ts:94-113` ↔︎ UI `src/components/layout/GameOverviewClient.tsx:228`.

**ANTES**

```tsx
// messages.ts:111
return stats  // Record<string, number>  ej: { Bug: 12, Performance: 4 }

// GameOverviewClient.tsx:228
return rawLabelData.map(d => { ... })  // crash: Record no tiene .map
```

**CAMBIAR** — devolver un array, no un objeto:

```tsx
return Object.entries(stats)
  .map(([label, count]) => ({
    label,
    count,
    pct: filtered.length ? Math.round((count / filtered.length) * 100) : 0,
  }))
  .sort((a, b) => b.count - a.count)
```

---

### [C7] `router` no definido en feed/page.tsx — cualquier filtro crashea

**DÓNDE** — UI `src/app/(dashboard)/games/[gameId]/feed/page.tsx:472, 515`.

**ANTES**

```tsx
const { push, replace } = useRouter()
// ...
function syncUrl(...) {
  // ...
  router.replace(`${pathname}?${p.toString()}`, { scroll: false })  // ReferenceError
}
```

Sólo se desestructuran `push` y `replace`, pero la función llama a `router.replace`. Al cambiar fuente, etiqueta, período o lowConf → `ReferenceError: router is not defined` y la página deja de funcionar.

**CAMBIAR** — usar la variable correcta:

```tsx
replace(`${pathname}?${p.toString()}`, { scroll: false })
```

---

### [C8] `setGameActive` no existe en Convex — Settings revienta al hidratar

**DÓNDE** — UI `src/app/(dashboard)/games/[gameId]/settings/page.tsx:322` ↔︎ BACK `convex/games.ts` (no contiene esa mutation).

**ANTES**

```tsx
// settings/page.tsx:322
const setActive = useMutation(api.games.setGameActive)
```

En `convex/games.ts` solo existe `updateGame` (con `active` como campo opcional). `api.games.setGameActive` es `undefined`. Convex valida el cliente al inicializar y lanza `Could not find mutation "games:setGameActive"`. Settings deja de renderizar.

`setActive` ni siquiera se llama después en el código — es un import muerto. El handler real (`handlePause`) ya usa `POST /api/games/[gameId]/active`.

**CAMBIAR** — eliminar la línea 322 entera (y el import de `useMutation` si no queda otro uso).

---

### [C9] Página Alerts: `setAlertActive` y `markAsRead` no existen

**DÓNDE** — UI `src/app/(dashboard)/games/[gameId]/alerts/page.tsx:623, 638` y `src/components/layout/NotificationsPanel.tsx:36, 50` ↔︎ BACK `convex/alerts.ts`.

**ANTES**

```tsx
// alerts/page.tsx:623
const setAlertActive = useMutation(api.alerts.setAlertActive)
const deleteAlert    = useMutation(api.alerts.deleteAlert)
// ...
await setAlertActive({ alertId: id as any, active })   // mutation no existe + arg name distinto
await deleteAlert({ alertId: id as any })              // mutation existe, arg se llama 'id', no 'alertId'

// NotificationsPanel.tsx:36
const markAsRead = useMutation(api.alerts.markAsRead)  // no existe; solo hay markAllAsRead
await markAsRead({ notificationIds: [n._id as any] })
```

En `convex/alerts.ts:81` la mutation es `toggleAlert`, no `setAlertActive`. Y su arg es `id`, no `alertId`. `markAsRead` por notificación individual no se ha implementado.

**CAMBIAR**
1. En `convex/alerts.ts` añadir:

```tsx
export const markAsRead = mutation({
  args: { notificationIds: v.array(v.id('notifications')) },
  handler: async (ctx, { notificationIds }) => {
    const userId = await requireAuth(ctx)
    for (const id of notificationIds) {
      const n = await ctx.db.get(id)
      if (n && n.owner_id === userId) {
        await ctx.db.patch(id, { read: true })
      }
    }
  },
})
```

1. En `alerts/page.tsx:623` renombrar a `toggleAlert` y pasar `{ id, active }`. Cambiar `deleteAlert({ alertId })` por `deleteAlert({ id })`.

---

### [C10] Página Review: `discardMessage` no existe + shape de `listLowConfidence`

**DÓNDE** — UI `src/app/(dashboard)/games/[gameId]/review/page.tsx:211-264` ↔︎ BACK `convex/messages.ts:66-78, 127-139`.

**ANTES**

```tsx
// review/page.tsx:216
const discardMessage = useMutation(api.messages.discardMessage)  // no existe

// review/page.tsx:225
const queue = messages?.items ?? []   // listLowConfidence devuelve array plano, no { items }
```

```tsx
// messages.ts:72 — devuelve array, no objeto
return await ctx.db.query('messages')...collect()
```

Resultado: la página de revisión humana no carga la cola (queue está vacío siempre) y al pulsar “Descartar” crashea por mutation inexistente. El schema sí tiene el campo `discarded: v.optional(v.boolean())` (schema.ts:108), pero la mutation que lo escribe se eliminó.

**CAMBIAR**
1. Añadir en `convex/messages.ts`:

```tsx
export const discardMessage = mutation({
  args: { messageId: v.id('messages') },
  handler: async (ctx, { messageId }) => {
    await requireAuth(ctx)
    await ctx.db.patch(messageId, { low_confidence: false, discarded: true })
  },
})
```

1. En `review/page.tsx:225` consumir el array directamente:

```tsx
const queue = messages ?? []
```

---

### [C11] Botón “Demo Data” no funciona — `seedMockData` es `internalMutation`

**DÓNDE** — UI `src/components/layout/DashboardPageClient.tsx:357, 366` ↔︎ BACK `convex/seed.ts:8`.

**ANTES**

```tsx
// DashboardPageClient.tsx:357
const setupDemo = useMutation(api.seed.seedMockData)
// ...
await setupDemo({})   // (a) seedMockData es internalMutation, no llamable desde cliente
                       // (b) requiere arg game_id: v.number(), se pasa {} vacío
```

```tsx
// seed.ts:8
export const seedMockData = internalMutation({
  args: { game_id: v.number() },
```

**Dos bugs**: una `internalMutation` no se puede invocar con `useMutation`, y aunque pudiera, se le pasa `{}` cuando requiere `game_id`.

**CAMBIAR** — convertir a `mutation` pública con `requireAuth` y aceptar opcionalmente `game_id`:

```tsx
export const seedMockData = mutation({
  args: { game_id: v.optional(v.number()) },
  handler: async (ctx, { game_id }) => {
    const userId = await requireAuth(ctx)
    // Si no se pasa game_id, usar el primer juego del usuario
    let target = game_id
    if (target === undefined) {
      const first = await ctx.db.query('games')
        .withIndex('by_owner', q => q.eq('owner_id', userId))
        .first()
      if (!first) throw new Error('No tienes juegos donde sembrar')
      target = first.numeric_id
    }
    // ... el resto del seed ...
  },
})
```

Y en el front pasar el `numeric_id` del primer juego, o dejar que la mutation lo deduzca.

**Nota**: el `seedMockData` actual inserta documentos con `source_type: string` pero el schema lo declara como `v.union(literal('discord'), literal('steam'), literal('reddit'))`. Convex lo rechazará con error de validación. Forzar el tipo:

```tsx
source_type: msgData.source as 'discord' | 'steam' | 'reddit',
```

Además `Object.fromEntries` para `confidence_scores` genera campos arbitrarios que no encajan en el `v.object({Bug, Balance, ...})` del schema — habrá que mapearlos al schema fijo.

---

### [C12] Discord — `/servers` y `/channels` se llaman con paths y shapes que el bot no expone

**DÓNDE** — UI `src/app/api/games/[gameId]/discord/{servers,channels}/route.ts` ↔︎ KERNEL `discord_monitor.py:641-763`.

**ANTES (lado front)**

```tsx
// discord/servers/route.ts:22
const botRes = await fetch(`${process.env.DISCORD_API_URL}/servers`, {...})
const { servers: allServers } = await botRes.json()       // (a) shape incorrecto

const channelsRes = await fetch(`${process.env.DISCORD_API_URL}/channels/${game.numeric_id}`, {...})  // (b) ruta inexistente
const { channels } = await channelsRes.json()             // (c) shape incorrecto

const servers = allServers.filter((s: any) => monitoredGuildIds.has(s.id))  // (d) campo .id no existe

// discord/channels/route.ts:21 — misma ruta inexistente
await fetch(`${process.env.DISCORD_API_URL}/channels/${game.numeric_id}`, ...)

// discord/channels/route.ts:46 — ruta inexistente
await fetch(`${process.env.DISCORD_API_URL}/channels/${game.numeric_id}/${channel_id}`, { method: 'PATCH', ... })
```

**KERNEL real**

```python
@app.get("/servers")  → list[{guild_id, name, icon, member_count}]  (array PLANO, no { servers })
@app.get("/channels") → list[ChannelResponse]                       (array PLANO, no { channels })
@app.delete("/channels/{channel_id}")
@app.patch("/channels/{channel_id}")  ← UN solo parámetro: channel_id de Discord (no numeric_id del juego)
@app.patch("/games/{game_id}/active") ← existe pero el front no lo llama
```

**Discordancias acumuladas**
- (a) y (c): el front desestructura `{ servers }` y `{ channels }` pero el bot devuelve arrays planos → `allServers` y `channels` quedan `undefined` y los siguientes filtros revientan.
- (b): no existe `GET /channels/{numeric_id}` en el bot. Lo más cercano es `GET /channels` (sin filtro). Falla con 404 (lo silencia el `try/catch`, pero deja `channels: []` siempre).
- (d): el bot devuelve `guild_id`, no `id`.
- PATCH: la ruta correcta es `PATCH /channels/{channel_id}`, sin `numeric_id` intermedio. 404 silenciado.
- `GET /servers` admite `?game_id=X` para filtrar por juego, pero el front no lo pasa → con un único bot vinculado a múltiples juegos cualquier usuario ve **todos los guilds del bot** (problema de privacidad).

**CAMBIAR**

```tsx
// discord/servers/route.ts
const botRes = await fetch(
  `${process.env.DISCORD_API_URL}/servers?game_id=${game.numeric_id}`,
  { headers: { 'X-API-Key': process.env.API_SECRET! } }
)
const servers = await botRes.json()   // array plano
return Response.json({ servers })

// discord/channels/route.ts — GET
const res = await fetch(
  `${process.env.DISCORD_API_URL}/channels`,
  { headers: { 'X-API-Key': process.env.API_SECRET! } }
)
const allChannels = await res.json()  // array plano
const channels = allChannels.filter((c: any) => c.game_id === game.numeric_id)
return Response.json({ channels })

// discord/channels/route.ts — PATCH
const res = await fetch(
  `${process.env.DISCORD_API_URL}/channels/${channel_id}`,
  { method: 'PATCH', headers: {...}, body: JSON.stringify({ use_name_as_context }) }
)
```

---

### [C13] Rutas API del front faltantes — el wizard de Discord falla a partir del paso 3

**DÓNDE** — UI `src/components/NewGameWizard.tsx:248-282, 511` ↔︎ rutas inexistentes en `src/app/api/games/[gameId]/discord/`.

**ANTES**

```tsx
// Wizard llama a estas rutas del front que NO existen:
fetch(`/api/games/${createdGameId}/discord/servers/${guildId}/channels`)  // line 248-250
fetch(`/api/games/${createdGameId}/discord/channels`, { method: 'POST', ... })  // line 274
href={`/api/games/${createdGameId}/discord/invite`}  // line 511
```

```
src/app/api/games/[gameId]/discord/
├── channels/route.ts  (sólo GET y PATCH, NO POST)
└── servers/route.ts   (sólo GET)
```

- `servers/[guildId]/channels`: no existe ningún `[guildId]/channels/route.ts` → 404.
- POST a `/discord/channels`: el route.ts solo expone GET y PATCH → 405 (Method Not Allowed).
- `/discord/invite`: tampoco existe → 404.

**Resultado**: el wizard, después de crear el juego (si C2/C3 estuvieran arreglados), no puede listar los canales de un servidor, no puede activar canales, y el botón “Añadir bot a Discord” da 404.

**CAMBIAR** — crear las tres rutas faltantes que proxean al bot:

`src/app/api/games/[gameId]/discord/servers/[guildId]/channels/route.ts`:

```tsx
export async function GET(_req, { params }) {
  const { gameId, guildId } = await params
  // auth + getGame para validar ownership ...
  const res = await fetch(
    `${process.env.DISCORD_API_URL}/servers/${guildId}/channels`,
    { headers: { 'X-API-Key': process.env.API_SECRET! } }
  )
  const channels = await res.json()  // array plano, ver discord_monitor.py:692
  return Response.json({ channels })
}
```

`src/app/api/games/[gameId]/discord/channels/route.ts` — añadir POST:

```tsx
export async function POST(req, { params }) {
  const { gameId } = await params
  // auth ...
  const game = await fetchQuery(api.games.getGame, ...)
  const { channel_id, use_name_as_context } = await req.json()
  const res = await fetch(`${process.env.DISCORD_API_URL}/channels`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': ... },
    body: JSON.stringify({
      channel_id, game_id: game.numeric_id, use_name_as_context,
    }),
  })
  if (!res.ok) return new Response(null, { status: res.status })
  return Response.json(await res.json())
}
```

`src/app/api/games/[gameId]/discord/invite/route.ts`:

```tsx
export async function GET() {
  // El bot expone GET /invite que devuelve {invite_url}
  const res = await fetch(`${process.env.DISCORD_API_URL}/invite`, {
    headers: { 'X-API-Key': process.env.API_SECRET! },
  })
  const { invite_url } = await res.json()
  return Response.redirect(invite_url, 302)
}
```

---

### [C14] `/api/scrapers/[src]/health` no existe — Settings nunca muestra “Operativo”

**DÓNDE** — UI `src/app/(dashboard)/games/[gameId]/settings/page.tsx:361`.

**ANTES**

```tsx
const res = await fetch(`/api/scrapers/${src}/health`, { method: 'GET' })
```

No existe la carpeta `src/app/api/scrapers/` en el repo actual. Todas las tarjetas de salud se quedan en “down”.

**CAMBIAR** — crear `src/app/api/scrapers/[src]/health/route.ts`:

```tsx
const URL_MAP: Record<string, string | undefined> = {
  steam: process.env.STEAM_API_URL,
  reddit: process.env.REDDIT_API_URL,
  discord: process.env.DISCORD_API_URL,
}

export async function GET(_req, { params }) {
  const { src } = await params
  const base = URL_MAP[src]
  if (!base) return new Response(null, { status: 404 })
  try {
    const r = await fetch(`${base}/health`, {
      headers: { 'X-API-Key': process.env.API_SECRET! },
      signal: AbortSignal.timeout(3000),
    })
    return r.ok ? Response.json({ status: 'ok' }) : new Response(null, { status: 503 })
  } catch {
    return new Response(null, { status: 503 })
  }
}
```

---

### [C15] Middleware redirige rutas API a /login en lugar de devolver 401 JSON

**DÓNDE** — UI `src/middleware.ts:14`.

**ANTES**

```tsx
if (!userId) {
  const url = new URL('/login', req.url)
  return NextResponse.redirect(url)
}
```

El matcher incluye `'/(api|trpc)(.*)'`, así que las llamadas a `/api/...` sin sesión se redirigen al login HTML en lugar de 401. Cualquier consumidor de la API (incluido fetch del front cuando expira la sesión) recibe HTML y `res.json()` revienta.

**CAMBIAR**

```tsx
export default clerkMiddleware(async (auth, req) => {
  if (isPublicRoute(req)) return
  const { userId } = await auth()
  if (!userId) {
    if (req.nextUrl.pathname.startsWith('/api/')) {
      return Response.json({ error: 'No autenticado' }, { status: 401 })
    }
    return NextResponse.redirect(new URL('/login', req.url))
  }
  await auth.protect()
})
```

---

### [C16] `/api/search` recibe `convex_game_id` pero busca `game_id`

**DÓNDE** — UI `src/app/(dashboard)/games/[gameId]/search/page.tsx:573` ↔︎ UI `src/app/api/search/route.ts:17`.

**ANTES**

```tsx
// search/page.tsx:573
body: JSON.stringify({
  query: searchQuery,
  convex_game_id: gameId,   // ← campo enviado
  min_score: minScore,
  limit,
})

// api/search/route.ts:17
const { query, game_id, limit = 10, min_score = 0.5 } = await req.json()
// game_id queda undefined porque el cliente envía convex_game_id

// línea 26
const game = games.find(g => g._id === game_id || g.numeric_id === game_id)
// con game_id undefined → game queda undefined → 404 siempre
```

**CAMBIAR** — unificar el nombre. En la página:

```tsx
body: JSON.stringify({ query: searchQuery, game_id: gameId, min_score, limit })
```

---

### [C17] `triggerNotification` inserta `timestamp` que no existe en el schema

**DÓNDE** — BACK `convex/alerts.ts:15-24` ↔︎ `convex/schema.ts:220-249`.

**ANTES**

```tsx
// alerts.ts:21
await ctx.db.insert('notifications', {
  owner_id, game_id, alert_id, alert_name, alert_type,
  timestamp: now,     // ← campo no declarado en schema
  read: false,
  ...details,         // ← details puede tener match_text que tampoco existe
})
```

El schema de `notifications` (schema.ts:220-249) **no declara** `timestamp` ni `match_text`. Convex rechaza el insert con `ValidationError`. **Cada vez que una alerta se dispara, falla**.

Además, `triggerNotification` recibe `details` con `match_text` (alerts.ts:161), pero el schema declara `matched_chunk: v.optional(v.string())`. El nombre del campo no coincide.

**CAMBIAR**
1. Quitar `timestamp` del insert (Convex ya tiene `_creationTime` automático).
2. Renombrar el detalle: en alerts.ts:158-162 usar `matched_chunk` en lugar de `match_text`:

```tsx
await triggerNotification(ctx, alert, {
  message_id: item.message_id,
  match_score: sim,
  matched_chunk: item.text,
})
```

---

### [C18] `createAlert` y `markAsRead`style mutations pública con `owner_id` arbitrario

**DÓNDE** — BACK `convex/alerts.ts:60-79`.

**ANTES**

```tsx
export const createAlert = mutation({
  args: { ..., owner_id: v.string(), game_id: v.number(), ... },
  handler: async (ctx, args) => {
    return await ctx.db.insert('alerts', { ...args, active: true, last_fired_at: 0 })
  },
})
```

Cualquier usuario autenticado puede crear alertas con `owner_id` ajeno (por ejemplo, para inundar la cola de notificaciones de otro). No hay `requireAuth` ni validación de propiedad del juego.

**CAMBIAR** — derivar `owner_id` de `ctx.auth` y validar que el juego pertenece al usuario:

```tsx
export const createAlert = mutation({
  args: {
    name: v.string(),
    type: v.union(v.literal('semantic'), v.literal('volume')),
    game_id: v.number(),
    phrase: v.optional(v.string()),
    embedding: v.optional(v.array(v.float64())),
    similarity_threshold: v.optional(v.number()),
    label: v.optional(v.string()),
    volume_threshold: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const owner_id = await requireAuth(ctx)
    const game = await ctx.db.query('games')
      .withIndex('by_numeric_id', q => q.eq('numeric_id', args.game_id))
      .first()
    if (!game || game.owner_id !== owner_id) throw new Error('Sin permisos')
    return await ctx.db.insert('alerts', { ...args, owner_id, active: true, last_fired_at: 0 })
  },
})
```

Y en `src/app/api/games/[gameId]/alerts/route.ts:57` quitar `owner_id: userId` del payload.

---

## 🟠 ALTA — datos inconsistentes o pérdidas operacionales

### [A1] Pausar/reanudar un juego pierde el cursor de los scrapers

**DÓNDE** — UI `src/app/api/games/[gameId]/active/route.ts:62-87` ↔︎ KERNEL `steam_monitor.py:646`, `reddit_monitor.py:806`, `discord_monitor.py:768`.

**ANTES** — la API route hace `DELETE /games/{game_id}/{app_id}` para pausar y `POST /games` para reanudar. Esto elimina la fila completa del scraper (con su `last_processed_id`, etc.) y al reanudar crea una nueva. **Al reanudar reprocesará todos los mensajes desde el principio**.

Cada scraper expone ya el endpoint correcto **`PATCH /games/{game_id}/active`** con body `{ active: bool }` que preserva los datos y sólo cambia el flag.

**CAMBIAR** — en `/api/games/[gameId]/active/route.ts`, sustituir DELETE+POST por PATCH:

```tsx
// pausar O reanudar
for (const src of ['steam','reddit','discord']) {
  const base = process.env[`${src.toUpperCase()}_API_URL`]
  await fetch(`${base}/games/${game.numeric_id}/active`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-API-Key': apiSecret },
    body: JSON.stringify({ active }),
  })
}
```

(Discord además se incluye así — actualmente está completamente ausente del flujo de pause.)

---

### [A2] `listMessages` filtra `source_types` en memoria tras paginar

**DÓNDE** — BACK `convex/messages.ts:33-60`.

**ANTES**

```tsx
let q = ctx.db.query('messages')
  .withIndex('by_game_timestamp', q => q.eq('game_id', game_id))
  .order('desc')
const p = await q.paginate(paginationOpts)
// filtra DESPUÉS de paginar
p.page = p.page.filter(msg => {
  if (source_types && !source_types.includes(msg.source_type)) return false
  ...
})
```

Con `initialNumItems: 50` (feed/page.tsx:570), si el feed son 95% Discord y el filtro es “Steam + Reddit”, la página visible tiene ~3 mensajes aunque haya cientos disponibles. El usuario ve “no hay nada” cuando sí lo hay.

Existe el índice `by_game_source` (schema.ts:121) pero `listMessages` no lo usa.

**CAMBIAR** — cuando hay exactamente una fuente, usar `by_game_source`. Cuando hay 0 o ≥2, ejecutar paralelas:

```tsx
if (source_types?.length === 1) {
  q = ctx.db.query('messages')
    .withIndex('by_game_source', q => q.eq('game_id', game_id).eq('source_type', source_types[0]))
    .order('desc')
}
// ...
```

Para múltiples fuentes idealmente N queries paralelas + merge, pero como mejora mínima al menos paginar tras filtrar.

---

### [A3] `listMessages`, `listLowConfidence`, `labelStats`, `messageStats`, `getChunksForMessage` sin ownership check

**DÓNDE** — BACK `convex/messages.ts` queries enteras.

**ANTES** — ninguna de estas queries llama a `requireAuth` ni valida que el `game_id` / `messageId` pertenezcan al usuario. `listMessages` (línea 17) ni siquiera tiene `await ctx.auth.getUserIdentity()`. Cualquier usuario autenticado que enumere `numeric_id` (1, 2, 3…) puede leer:
- El feed completo de juegos ajenos
- Las estadísticas y distribución de etiquetas
- Los chunks (con sus embeddings) — ver A4

**CAMBIAR** — helper genérico y aplicarlo en todas:

```tsx
async function requireGameAccess(ctx: any, game_id: number) {
  const userId = await requireAuth(ctx)
  const game = await ctx.db.query('games')
    .withIndex('by_numeric_id', q => q.eq('numeric_id', game_id))
    .first()
  if (!game || game.owner_id !== userId) throw new Error('Sin permisos')
  return game
}
```

Y para `getChunksForMessage`/`labelMessage`/`discardMessage`, derivar el `game_id` desde el mensaje y reusar el helper.

---

### [A4] `getChunksForMessage` devuelve el embedding completo al cliente

**DÓNDE** — BACK `convex/messages.ts:115-123`.

**ANTES**

```tsx
return await ctx.db.query('chunks')
  .withIndex('by_message', q => q.eq('message_id', messageId))
  .collect()  // incluye embedding: float64[768] ≈ 6 KB por chunk
```

El front sólo usa `chunk_text`, `labels`, `confidence_scores`, `cache_hit`, `chunk_index`. Enviar 6 KB por chunk por WebSocket en cada expansión es despilfarro, especialmente en mobile.

Además, no se ordena por `chunk_index`: Convex ordena por `_creationTime` que coincide con la inserción pero no está garantizado tras una reingesta. El UI numera `#01, #02…` por el índice del array, no por `chunk.chunk_index`.

**CAMBIAR**

```tsx
handler: async (ctx, { messageId }) => {
  await requireAuth(ctx)
  const message = await ctx.db.get(messageId)
  if (!message) throw new Error('Mensaje no encontrado')
  await requireGameAccess(ctx, message.game_id)

  const chunks = await ctx.db.query('chunks')
    .withIndex('by_message', q => q.eq('message_id', messageId))
    .collect()
  return chunks
    .sort((a, b) => a.chunk_index - b.chunk_index)
    .map(({ embedding, ...rest }) => rest)
}
```

---

### [A5] `createGame` no comprueba unicidad de `slug`

**DÓNDE** — BACK `convex/games.ts:103-134`.

**ANTES** — la mutation inserta sin verificar si el slug ya existe. Dos usuarios que creen “Counter Strike” quedan con `slug = 'counter-strike'`. El índice `by_slug` está declarado en el schema, pero no se usa para validar.

**CAMBIAR**

```tsx
handler: async (ctx, args) => {
  const owner_id = await requireAuth(ctx)
  const existing = await ctx.db.query('games')
    .withIndex('by_slug', q => q.eq('slug', args.slug))
    .first()
  if (existing) throw new Error('Ya existe un juego con ese slug')
  // ... resto ...
}
```

---

### [A6] `counters` se busca con `.unique()` sin filtro — rompe con varios counters

**DÓNDE** — BACK `convex/games.ts:117-123`.

**ANTES**

```tsx
const counter = await ctx.db.query('counters').unique()
```

`.unique()` lanza si hay 0 o ≥2 documentos. El schema declara `by_name` pero el counter se inserta como `'game_counter'` (línea 122), distinto del nombre `'game_numeric_id'` que algunas migraciones anteriores podían usar. Si en el futuro se añade otro counter (p.ej. para alertas) este código rompe.

**CAMBIAR** — usar el índice:

```tsx
const counter = await ctx.db.query('counters')
  .withIndex('by_name', q => q.eq('name', 'game_counter'))
  .first()
```

---

### [A7] `dashboardStats` hace 2N `.collect()` sin límite

**DÓNDE** — BACK `convex/games.ts:58-86`.

**ANTES**

```tsx
for (const game of games) {
  const lowConf = await ctx.db.query('messages').withIndex(...).collect()
  const messages7d = await ctx.db.query('messages').withIndex(...).collect()
}
```

Con 5 juegos y 50K mensajes cada uno → 500K documentos por refresco del dashboard, sobre el límite de Convex (8.192 documentos por función). El dashboard cae a los pocos minutos de uso real.

**CAMBIAR** — usar `.take(...)` con caps razonables o, mejor, una tabla agregada `daily_stats` que el `httpAction ingestBatch` incremente:

```tsx
// alternativa rápida con cap
const lowConf = await ctx.db.query('messages').withIndex(...).take(10000)
// alternativa correcta — tabla agregada por (game_id, day)
```

---

### [A8] `labelStats` sin límite — mismo problema que A7

**DÓNDE** — BACK `convex/messages.ts:94-113`.

**ANTES** — `.collect()` sobre todos los mensajes del juego, en cada cambio de período en el overview.

**CAMBIAR** — añadir `.take(5000)` mientras no haya tabla agregada y marcar resultado como parcial cuando se llegue al cap, o construir agregado por (game_id, label, day).

---

### [A9] `notifications.message_id` = source_id, no el `_id` real — deep-link roto

**DÓNDE** — BACK `convex/alerts.ts:158` (`triggerNotification`) y BACK `convex/http.ts:21-27` (alertItems con `message_id: c.message_id`).

**ANTES** — en `convex/http.ts:26`, `message_id: c.message_id` es **correcto** (el `_id` real del mensaje insertado). Pero el pipeline construyó `alert_items` antes de la inserción (sigue llamando a `messages:insertBatch` que ya no existe, ver C1). Una vez se arregle C1, esto queda bien.

Sin embargo, `NotificationsPanel.tsx:63` navega a `/games/${id}/feed?messageId=${n.message_id}` y `feed/page.tsx:495` lee `searchParams.get('messageId')` y se lo pasa a `listMessages` como `messageId: v.optional(v.string())`. Pero en `messages.ts:17-64` el campo recibido no se usa para nada — solo aparece en el filtro de destructuring. **No hay enfoque real al mensaje**.

**CAMBIAR** — en `listMessages`, si llega `messageId`, garantizar que el mensaje aparezca en la primera página:

```tsx
if (messageId) {
  const focusedMsg = await ctx.db.get(messageId as Id<'messages'>)
  if (focusedMsg && focusedMsg.game_id === game_id) {
    // garantizar que esté en la primera página
    // ...
  }
}
```

---

### [A10] Wizard: con `created_with_errors` se queda colgado sin avanzar

**DÓNDE** — UI `src/components/NewGameWizard.tsx:212-216`.

**ANTES**

```tsx
if ((status === 'created_with_errors' || status === 'updated_with_errors') && errors?.length) {
  setPartialErrors(errors)
  return  // se queda en el paso 2 mostrando errores parciales
}
```

Bien intencionado, pero el juego **ya está creado** en Convex. Si el usuario hace clic de nuevo en “Continuar”, se entra de nuevo en `handleStep2` y con `createdGameId !== null` se reintenta como PATCH (línea 178), no como POST. **Pero la UI no le indica al usuario que el juego ya está y puede ir directamente al paso 3 o salir**.

**CAMBIAR** — mostrar la opción “Continuar de todas formas” cuando hay errores parciales pero el juego se creó:

```tsx
{partialErrors.length > 0 && createdGameId && (
  <button onClick={() => discordEnabled ? loadDiscordServers(createdGameId).then(() => setStep(3)) : push(`/games/${createdGameId}`)}>
    Continuar de todas formas (el juego se creó con errores)
  </button>
)}
```

---

## 🟡 MEDIA — bugs latentes y deuda

### [M1] `labelMessage` sobreescribe `labels` con `human_labels`, perdiendo trazabilidad ML

**DÓNDE** — BACK `convex/messages.ts:127-139`.

**ANTES**

```tsx
await ctx.db.patch(messageId, {
  human_labels,
  low_confidence: false,
  labels: human_labels,   // pisa los labels del ML
})
```

El schema tiene `labels` (del ML) y `human_labels` (corrección humana) por separado intencionalmente. Sobreescribir `labels` con `human_labels` borra para siempre lo que predijo el modelo, impidiendo medir su tasa de error o usar el dataset para retraining.

Además **no se guarda `reviewed_by` ni `reviewed_at`**, aunque ahora existen en el schema (schema.ts:113-114).

**CAMBIAR**

```tsx
handler: async (ctx, { messageId, human_labels }) => {
  const userId = await requireAuth(ctx)
  await ctx.db.patch(messageId, {
    human_labels,
    reviewed_by: userId,
    reviewed_at: Date.now(),
    low_confidence: false,
    // NO tocar `labels` — preservar predicción ML
  })
}
```

Y en el front, donde se filtre por etiqueta, usar `human_labels ?? labels`.

---

### [M2] PATCH /games actualiza Convex EN PARALELO con `getGame` — patrón frágil

**DÓNDE** — UI `src/app/api/games/[gameId]/route.ts:41-57`.

**ANTES**

```tsx
const [game] = await Promise.all([
  fetchQuery(api.games.getGame, ...),
  fetchMutation(api.games.updateGame, ...)
])
if (!game) return 404
```

La mutation ya está ejecutada antes de saber si el juego existía. Convex hace su propia validación de propiedad dentro de `updateGame`, pero el patrón es confuso: si `getGame` devuelve null porque el juego no existe, la mutation también habrá fallado por la misma razón, pero entonces `Promise.all` rechaza y el `if (!game)` nunca se evalúa. Es código muerto en ese camino.

Más grave: el código no comprueba `res.ok` de cada llamada a los scrapers antes de devolver `status: 'updated'`. Si Steam responde 422 a un AppID inválido pero todos los demás fueron OK, el cliente recibe `status: 'updated_with_errors'` con `errors: [...]` — eso está bien. Pero Convex ya está actualizado con un `app_id` que el scraper no acepta.

**CAMBIAR** — secuencial y rollback en caso de error duro:

```tsx
const game = await fetchQuery(api.games.getGame, ...)
if (!game) return Response.json({ error: 'Juego no encontrado' }, { status: 404 })

// ... preparar syncTasks, ejecutar ...
const results = await Promise.allSettled(syncTasks)
const errors = results.filter(r => r.status === 'rejected').map(...)

// sólo después de saber el resultado de los scrapers, actualizar Convex
await fetchMutation(api.games.updateGame, { gameId: convexId, ... }, { token })
```

O al revés: actualizar Convex, escuchar los errores y revertir manualmente si son graves.

---

### [M3] `NotificationsPanel` no recibe la prop `games` que su `handleNotificationClick` necesita

**DÓNDE** — UI `src/components/layout/DashboardClient.tsx:165` ↔︎ UI `src/components/layout/NotificationsPanel.tsx:29-34`.

**ANTES**

```tsx
// DashboardClient.tsx:165
<NotificationsPanel onClose={...} />   // games no se pasa

// NotificationsPanel.tsx:29-34
interface NotificationsPanelProps { onClose: () => void; games: ... | undefined }

// línea 54
const convexGameId = games?.find(g => g.numeric_id === n.game_id)?._id
if (!convexGameId) return
```

`games` siempre será `undefined` → `convexGameId` siempre `undefined` → al hacer clic en una notificación no pasa nada. El deep-link no funciona en absoluto.

**CAMBIAR**

```tsx
// DashboardClient.tsx
const games = useQuery(api.games.listGames)
// ...
<NotificationsPanel onClose={...} games={games} />
```

---

### [M4] `unreadCount` se calcula en cliente sobre 30 notificaciones — capeado silenciosamente

**DÓNDE** — UI `src/components/layout/DashboardClient.tsx:23-24` ↔︎ BACK `convex/alerts.ts:44-56`.

**ANTES**

```tsx
// alerts.ts:54
.take(limit ?? 20)

// DashboardClient.tsx:23-24
const notifications = useQuery(api.alerts.listNotifications)  // sin limit → toma 20
const unreadCount = notifications?.filter(n => !n.read).length ?? 0
```

Si el usuario tiene 50 notificaciones sin leer, el badge muestra “20” — y al marcar como leídas, sólo se marcan 20. La interfaz da la impresión de que el usuario está al día cuando no lo está.

**CAMBIAR** — crear una query `unreadCount` dedicada con índice `by_owner_read`:

```tsx
export const unreadCount = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) return 0
    const unread = await ctx.db.query('notifications')
      .withIndex('by_owner_read', q => q.eq('owner_id', identity.subject).eq('read', false))
      .take(100)  // basta para badge "99+"
    return unread.length
  },
})
```

Y en el badge mostrar `unreadCount > 99 ? '99+' : unreadCount`.

---

### [M5] `cleanupGameData` deja datos huérfanos si hay alertas

**DÓNDE** — BACK `convex/games.ts:190-233`.

**ANTES** — la función borra `notifications` y luego `messages` + `chunks`, pero **nunca borra `alerts`**. Tras eliminar un juego, las alertas configuradas para ese `numeric_id` quedan en la tabla con un `game_id` que ya no existe. Si por casualidad se reusa el `numeric_id` (ahora el counter solo incrementa, pero si se reinicializa), las alertas resucitarían sobre el nuevo juego.

**CAMBIAR** — añadir paso de borrado de alertas antes de mensajes:

```tsx
if (notifs.length === 0) {
  const alerts = await ctx.db.query('alerts').withIndex('by_game', q => q.eq('game_id', game_numeric_id)).take(100)
  if (alerts.length > 0) {
    for (const a of alerts) await ctx.db.delete(a._id)
    deletedCount += alerts.length
  } else {
    // ... borrar messages + chunks como ahora ...
  }
}
```

---

### [M6] `auth.config.ts` con dominio Clerk hardcodeado

**DÓNDE** — BACK `convex/auth.config.ts:4`.

**ANTES**

```tsx
domain: "https://apparent-phoenix-98.clerk.accounts.dev"
```

Este dominio es el de la instancia de desarrollo de Clerk. Al pasar a producción habrá que tocar el código y redeployar Convex en lugar de cambiar una env var.

**CAMBIAR**

```tsx
export default {
  providers: [{
    domain: process.env.CLERK_JWT_ISSUER_DOMAIN!,
    applicationID: 'convex',
  }],
}
```

Y configurar `CLERK_JWT_ISSUER_DOMAIN` en cada entorno de Convex (`npx convex env set CLERK_JWT_ISSUER_DOMAIN ...`).

---

### [M7] `triggerNotification` cooldown lee `last_fired_at` sin lock — race condition

**DÓNDE** — BACK `convex/alerts.ts:8-27`.

**ANTES**

```tsx
if (now - (alert.last_fired_at || 0) < 3600000) return
await ctx.db.insert('notifications', {...})
await ctx.db.patch(alert._id, { last_fired_at: now })
```

Convex serializa las mutations por documento dentro de una misma transacción, pero `checkAlertsInternal` carga `activeAlerts` con `.collect()` y luego itera. Si dos batches procesados a la vez disparan la misma alerta, ambos pueden ver `last_fired_at < now - 1h` antes de que el primero haga el `patch`. Resultado: dos notificaciones duplicadas por la misma alerta.

**CAMBIAR** — releer dentro del bucle y usar comparación-y-update atómica, o mejor: hacer el cooldown en el insert mismo con verificación previa:

```tsx
const fresh = await ctx.db.get(alert._id)
if (!fresh || now - (fresh.last_fired_at || 0) < 3600000) return
await ctx.db.patch(alert._id, { last_fired_at: now })
await ctx.db.insert('notifications', {...})
```

(Patch primero — si ya estaba bloqueado, no insertamos.)

---

### [M8] Sólo se emite notificación cuando `match_score ≥ threshold` por **chunk** del batch, no por mensaje

**DÓNDE** — BACK `convex/alerts.ts:150-165`.

**ANTES**

```tsx
for (const item of gameItems) {
  if (!item.embedding) continue
  const sim = cosineSimilarity(alert.embedding, item.embedding)
  if (sim >= threshold) {
    await triggerNotification(ctx, alert, { message_id: item.message_id, ... })
    break // una notificación por batch
  }
}
```

`item` aquí es un **chunk** (lo arma `http.ts:21` como `alertItems.map(c => ...)`). Pero el primer match se asocia con el primer chunk que matchea, no con el chunk más representativo (el de mejor score). Y el `break` cancela todo el batch, así que si el batch contiene mensajes de varias plataformas, solo notifica el primero.

**CAMBIAR** — para alertas semánticas, deduplicar por `message_id` y notificar el mejor:

```tsx
const bestByMsg = new Map<string, { sim: number; item: any }>()
for (const item of gameItems) {
  if (!item.embedding) continue
  const sim = cosineSimilarity(alert.embedding, item.embedding)
  if (sim < threshold) continue
  const prev = bestByMsg.get(item.message_id)
  if (!prev || sim > prev.sim) bestByMsg.set(item.message_id, { sim, item })
}
for (const { sim, item } of bestByMsg.values()) {
  await triggerNotification(ctx, alert, { message_id: item.message_id, match_score: sim, matched_chunk: item.text })
  break // cooldown se encarga del resto
}
```

---

### [M9] `messages.ts:8` exporta `fetchById` como `query` pública, sin auth

**DÓNDE** — BACK `convex/messages.ts:8-13`.

**ANTES**

```tsx
export const fetchById = query({
  args: { id: v.id('messages') },
  handler: async (ctx, { id }) => await ctx.db.get(id),
})
```

Pública, sin `requireAuth`, sin validación de ownership. Cualquier usuario que adivine un `_id` de mensaje (los IDs de Convex son cortos y secuenciales en ráfagas) puede leerlo.

`fetchByIds` (línea 183) es `internalQuery` así que está protegida, pero `fetchById` no.

**CAMBIAR** — convertir a `internalQuery` (no se usa desde el cliente que yo vea) o añadir validación de ownership:

```tsx
export const fetchById = internalQuery({...})
```

---

### [M10] `search.ts:36` puede mezclar índices entre `chunks` y `filtered` tras dedupe

**DÓNDE** — BACK `convex/search.ts:38-49`.

**ANTES**

```tsx
chunks: chunks.map((c, i) => ({
  ...c,
  score: filtered[i]?._score ?? 0,  // asume orden idéntico
  ...
}))
```

`chunks` se rellena con `internal.chunks.fetchByIds`, que itera `ids` y filtra los `null`. Si algún chunk fue eliminado entre la búsqueda vectorial y la hidratación, el array `chunks` será más corto que `filtered`, pero el índice `i` ya no coincide → scores asignados incorrectamente al chunk equivocado.

**CAMBIAR** — indexar por `_id`:

```tsx
const scoreById = new Map(filtered.map(r => [r._id, r._score]))
return {
  chunks: chunks.map(c => ({
    ...c,
    score: scoreById.get(c._id) ?? 0,
    message: msgIndex.get(c.message_id) ?? null,
  })),
  messages,
}
```

---

### [M11] `httpAction ingestBatch` no valida shape ni hace rate limit

**DÓNDE** — BACK `convex/http.ts:7-32`.

**ANTES** — la única protección es `api_key !== process.env.API_SECRET`. Si el secret se filtra (logs del pipeline, error stacks, etc.), cualquiera puede:
- Inundar Convex con mensajes falsos para hacer disparar alertas semánticas (ataque DoS de notificaciones).
- Inyectar mensajes con `game_id` arbitrario.

Además los `items` se pasan a `insertBatchInternal` con `v.array(v.any())` — sin ninguna validación de los campos. Un payload malformado puede tirar todo el ingest del batch.

**CAMBIAR**
1. Definir el schema de items con `v.object({...})` específico en lugar de `v.any()`.
2. Validar `game_id` contra la tabla `games` antes de insertar (descartar items con `game_id` inexistente).
3. Considerar mover el secret a un sistema de rotación o limitar por IP de origen.

---

### [M12] `seed.ts:50` usa `Math.random()` para `source_id` — colisiones en producción

**DÓNDE** — BACK `convex/seed.ts:50`.

**ANTES**

```tsx
source_id: `seed_${Math.random()}`,
```

`Math.random()` no garantiza unicidad y deduplicación en `insertBatchInternal` usa `by_source` para evitar duplicados. Si dos llamadas concurrentes generan el mismo número (improbable pero posible), una falla.

**CAMBIAR** — usar timestamp + index:

```tsx
source_id: `seed_${Date.now()}_${index}`,
```

---

## 🔵 BAJA — limpieza y deuda

### [L1] `LABEL_TO_DB` importado desde `seed.ts` pero nunca se usa

**DÓNDE** — BACK `convex/seed.ts:3`.

**ANTES**

```tsx
import { LABEL_TO_DB } from '../src/lib/labels'
// ... nunca usado
```

Import muerto que crea acoplamiento innecesario entre Convex y `src/lib`.

**CAMBIAR** — eliminar el import.

---

### [L2] `searchParams.get('messageId')` se lee pero no se transmite al server

**DÓNDE** — UI `src/app/(dashboard)/games/[gameId]/feed/page.tsx:495`.

**ANTES** — se lee pero no se usa en `listMessages` (sí se pasa como argumento, pero la query no hace nada con él). `useQuery` aún se invalida cada vez que cambia, pero el efecto es nulo.

**CAMBIAR** — implementar el enfoque en `listMessages` como A9, o quitar el argumento del schema.

---

### [L3] `gitignore` excluye `.md` y deja `README.md` commiteado por accidente

**DÓNDE** — repo raíz `.gitignore`.

**ANTES**

```
*.md
docs/
```

`README.md` está commiteado en el repo a pesar del patrón. Si en el futuro alguien añade un `CHANGELOG.md` o `CONTRIBUTING.md`, no se subirán y nadie se dará cuenta hasta tarde.

**CAMBIAR** — ser explícito:

```
docs/
# README.md commited explicitly
```

O bien:

```
*.md
!README.md
!CHANGELOG.md
!docs/**/*.md   # si docs/ va al repo
```

---

### [L4] El campo `discarded` en `messages` está documentado en el schema pero la mutation que lo escribe (C10) no existe

**DÓNDE** — BACK `schema.ts:108-109` + ausencia en `messages.ts`.

Ya cubierto en C10. Cuando se añada `discardMessage`, asegurarse de filtrar `discarded === true` en `listMessages` y `listLowConfidence` para que no aparezcan.

---

### [L5] `auth.config.ts` no termina con newline final

**DÓNDE** — `convex/auth.config.ts:8`.

Buen hábito y algunos linters lo marcan. Ningún impacto funcional.

---

## Tabla resumen

| # | Severidad | Dónde | Discordancia / Bug | Estado |
| --- | --- | --- | --- | --- |
| C1 | 🔴 | KERNEL ↔︎ BACK | Pipeline llama a `messages:insertBatch` que ya no existe — cero mensajes persistidos | ✅ Resuelto (Backend pronto, Kernel pendiente) |
| C2 | 🔴 | UI ↔︎ BACK | POST /api/games no envía `owner_id` requerido — crear juego falla siempre | ✅ Corregido |
| C3 | 🔴 | UI ↔︎ BACK | `createGame` retorna string, route espera `{gameId, numeric_id}` | ✅ Corregido |
| C4 | 🔴 | UI ↔︎ KERNEL | front llama `/embeddings` con `{text}`, kernel expone `/embed` con `{query, game_id}` | ✅ Corregido |
| C5 | 🔴 | UI ↔︎ BACK | `messageStats` solo devuelve `low_confidence`, front lee `total`/`by_source.*` → crash overview | ✅ Corregido |
| C6 | 🔴 | UI ↔︎ BACK | `labelStats` devuelve `Record`, front hace `.map` → crash | ✅ Corregido |
| C7 | 🔴 | UI | `router.replace` con `router` no definido → crash al cambiar filtros del feed | ✅ Corregido |
| C8 | 🔴 | UI ↔︎ BACK | `api.games.setGameActive` no existe — Settings revienta al hidratar | ✅ Corregido |
| C9 | 🔴 | UI ↔︎ BACK | `api.alerts.setAlertActive` y `api.alerts.markAsRead` no existen | ✅ Corregido |
| C10 | 🔴 | UI ↔︎ BACK | `discardMessage` no existe; `listLowConfidence` devuelve array, front lee `.items` | ✅ Corregido |
| C11 | 🔴 | UI ↔︎ BACK | `seedMockData` es `internalMutation`, front la llama con `useMutation` | ✅ Corregido |
| C12 | 🔴 | UI ↔︎ KERNEL | Discord `/servers` y `/channels` con paths/shapes incorrectos | ✅ Corregido |
| C13 | 🔴 | UI | Faltan rutas API: discord/servers/[guildId]/channels, discord/channels POST, discord/invite | ✅ Corregido |
| C14 | 🔴 | UI | Falta ruta `/api/scrapers/[src]/health` — settings nunca muestra “ok” | ✅ Corregido |
| C15 | 🔴 | UI | Middleware redirige rutas API a /login en lugar de 401 JSON | ✅ Corregido |
| C16 | 🔴 | UI ↔︎ UI | Search page envía `convex_game_id`, route espera `game_id` | ✅ Corregido |
| C17 | 🔴 | BACK | `triggerNotification` inserta `timestamp` y `match_text` no declarados en schema | ✅ Corregido |
| C18 | 🔴 | BACK | `createAlert` acepta `owner_id` arbitrario sin auth | ✅ Corregido |
| A1 | 🟠 | UI ↔︎ KERNEL | Pausar usa DELETE+POST en lugar de PATCH /games/{id}/active → reprocesa todo al reanudar | ✅ Corregido |
| A2 | 🟠 | BACK | `listMessages` filtra fuentes en memoria tras paginar → páginas casi vacías | ✅ Corregido |
| A3 | 🟠 | BACK | Queries de messages sin ownership check — cualquier user lee juegos ajenos | ✅ Corregido |
| A4 | 🟠 | BACK | `getChunksForMessage` devuelve embedding 768-dim + sin ordenar por `chunk_index` | ✅ Corregido |
| A5 | 🟠 | BACK | `createGame` no comprueba unicidad de slug | ✅ Corregido |
| A6 | 🟠 | BACK | `counters` con `.unique()` sin filtro — rompe con varios counters | ✅ Corregido |
| A7 | 🟠 | BACK | `dashboardStats` hace 2N `.collect()` sin límite — caída con volumen real | ✅ Corregido |
| A8 | 🟠 | BACK | `labelStats` con `.collect()` sin límite | ✅ Corregido |
| A9 | 🟠 | UI ↔︎ BACK | `listMessages` recibe `messageId` pero no lo usa para enfocar | ⚠️ Omitido (Baja prioridad) |
| A10 | 🟠 | UI | Wizard se cuelga cuando hay errores parciales aunque el juego se creó | ✅ Corregido |
| M1 | 🟡 | BACK | `labelMessage` sobrescribe `labels` con `human_labels` — pierde predicción ML | ✅ Corregido |
| M2 | 🟡 | UI | PATCH /games con `Promise.all` getGame + updateGame — patrón frágil | ✅ Corregido |
| M3 | 🟡 | UI | `NotificationsPanel` no recibe prop `games` — deep-link siempre roto | ✅ Corregido |
| M4 | 🟡 | UI ↔︎ BACK | `unreadCount` se cuenta sobre `.take(20)` — capeo silencioso | ✅ Corregido |
| M5 | 🟡 | BACK | `cleanupGameData` no borra alertas — datos huérfanos | ✅ Corregido |
| M6 | 🟡 | BACK | `auth.config.ts` con dominio Clerk hardcodeado | ✅ Corregido |
| M7 | 🟡 | BACK | `triggerNotification` cooldown sin lock — race condition con notificaciones duplicadas | ✅ Corregido |
| M8 | 🟡 | BACK | `checkAlertsInternal` rompe en el primer match del batch, no busca el mejor por mensaje | ✅ Corregido |
| M9 | 🟡 | BACK | `fetchById` público sin auth ni ownership | ✅ Corregido |
| M10 | 🟡 | BACK | `search.ts` asigna scores por índice — puede desincronizarse tras dedupe | ✅ Corregido |
| M11 | 🟡 | BACK | `ingestBatch` sin validación de shape ni rate limit | ✅ Corregido |
| M12 | 🟡 | BACK | `seed.ts` usa `Math.random()` para `source_id` — riesgo de colisión | ✅ Corregido |
| L1 | 🔵 | BACK | Import muerto `LABEL_TO_DB` en seed.ts | ✅ Corregido |
| L2 | 🔵 | UI | `messageId` en searchParams se lee pero no surte efecto | ⚠️ Omitido (Baja prioridad) |
| L3 | 🔵 | repo | `.gitignore` con `*.md` deja `README.md` commiteado por inercia | ✅ Revisado |
| L4 | 🔵 | BACK | Campo `discarded` declarado pero sin mutation que lo escriba (cubierto por C10) | ✅ Corregido |
| L5 | 🔵 | BACK | `auth.config.ts` sin newline final | ✅ Corregido |

---

## Priorización sugerida

Para volver a un MVP funcional, la ruta crítica es:

1. **C1** — sin esto el pipeline no escribe nada en Convex. Es la columna vertebral.
2. **C2 + C3** — sin esto no se pueden crear juegos.
3. **C7 + C8 + C9 + C10 + C11** — bugs de “import a mutation inexistente” que rompen páginas enteras al hidratar.
4. **C5 + C6** — overview no renderiza.
5. **C4 + C16** — búsqueda y alertas semánticas.
6. **C12 + C13 + C14** — Discord y health.
7. **C15 + C17 + C18** — middleware, schema, seguridad.
8. Resto.

Tras estos 18 puntos críticos el producto vuelve a funcionar de extremo a extremo. Los hallazgos A y M se pueden abordar como hardening en sprints siguientes.