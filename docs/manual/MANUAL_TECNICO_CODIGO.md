# Lobby Logic: Documentación Técnica de Grado
## Manual de Referencia de Ingeniería y Diccionario de Datos

**Proyecto:** Lobby Logic Analytics  
**Autor:** Equipo de Desarrollo  
**Fecha:** 15 de mayo de 2026  
**Versión:** 2.1.0  
**Área:** Backend, Cloud Infrastructure & NLP Integration

---

### 1. Arquitectura del Sistema (Diagramas Conceptuales)

#### 1.1. Flujo de Datos (Data Pipeline)
```mermaid
graph LR
    A[Steam/Reddit/Discord] -->|Scrapers| B[Pipeline Python]
    B -->|NLP: Late Chunking + mmBERT| C[Next.js API /ingest]
    C -->|Secure JWT| D[Convex Backend]
    D -->|Real-time| E[Frontend React]
    D -->|Vector Search| F[Motor de Alertas]
```

#### 1.2. Arquitectura de Seguridad (Identity Propagation)
```mermaid
sequenceDiagram
    participant User
    participant Clerk
    participant NextJS
    participant Convex
    User->>Clerk: Login
    Clerk-->>User: JWT (Session Token)
    User->>NextJS: Request with JWT
    NextJS->>Clerk: Exchange for Convex Token
    NextJS->>Convex: Call Action/Mutation with Token
    Convex->>Convex: validateIdentity(subject)
    Convex-->>NextJS: Filtered Data (by owner_id)
```

---

### 2. Diccionario de Datos (Schema)

El sistema utiliza una base de datos reactiva con soporte para búsqueda vectorial nativa. A continuación se detallan las colecciones clave:

#### 2.1. Tabla: `games`
Fuente de verdad para la configuración de proyectos monitorizados.

| Campo | Tipo | Descripción |
| :--- | :--- | :--- |
| `_id` | `Id<games>` | Identificador único de Convex (PK). |
| `name` | `string` | Nombre comercial del juego. |
| `slug` | `string` | Identificador URL-friendly (Unique Index). |
| `numeric_id` | `number` | ID entero secuencial para consumo de microservicios externos. |
| `owner_id` | `string` | FK (Clerk subject) para aislamiento multi-tenant. |
| `active` | `boolean` | Flag de estado de monitorización. |
| `steam_app_ids` | `array<number>` | Lista de AppIDs de Steam asociados. |
| `scraper_start_hour` | `number` | Hora base UTC (0-23) para la programación de tareas. |

#### 2.2. Tabla: `messages`
Almacén central de feedback procesado.

| Campo | Tipo | Descripción |
| :--- | :--- | :--- |
| `source_type` | `union` | "discord" \| "steam" \| "reddit". |
| `source_id` | `string` | ID original en la plataforma de origen (Deduplicación Index). |
| `text` | `string` | Cuerpo íntegro del mensaje. |
| `low_confidence`| `boolean` | True si requiere revisión humana (Confidence < 0.7). |
| `labels` | `array<string>`| Etiquetas denormalizadas para filtrado rápido en feed. |
| `timestamp` | `number` | Unix timestamp original del mensaje. |

#### 2.3. Tabla: `chunks` (Vector Space)
Segmentos oracionales para búsqueda semántica.

| Campo | Tipo | Descripción |
| :--- | :--- | :--- |
| `message_id` | `Id<messages>`| Relación 1:N con la tabla de mensajes. |
| `chunk_text` | `string` | Texto del fragmento específico. |
| `embedding` | `vector(768)` | Representación numérica (Gemma-300m) para búsqueda semántica. |
| `confidence_scores`| `object` | Probabilidades por clase (Bug, Balance, etc.). |

---

### 3. Catálogo de Métodos y Lógica de Negocio

#### 3.1. Backend (Convex Functions)

##### `convex/messages.ts`
*   **`listMessages` (Query):** Implementa paginación reactiva mediante `paginate()`. Utiliza índices compuestos para filtrar por `game_id` y `source_type` antes de realizar filtrado en memoria por fecha, optimizando el uso de recursos.
*   **`insertBatchInternal` (Internal Mutation):** Lógica atómica de ingesta. Realiza la deduplicación por `source_id` y la denormalización de etiquetas del nivel chunk al nivel mensaje para permitir búsquedas eficientes.
*   **`labelMessage` (Mutation):** Permite la intervención humana. Actualiza `human_labels` y extrae el mensaje de la cola de `low_confidence`.

##### `convex/alerts.ts`
*   **`checkAlertsInternal` (Internal Mutation):** Motor de inferencia proactivo.
    *   **Lógica Semántica:** Itera sobre chunks entrantes calculando la **similitud coseno** contra el vector de la alerta.
    *   **Lógica de Volumen:** Consulta la ventana temporal de la última hora para detectar picos anómalos.
    *   **Control de Inundación (Cooldown):** Mantiene un estado de `last_fired_at` para evitar notificaciones redundantes en un periodo de 1 hora.

##### `convex/games.ts`
*   **`cleanupGameData` (Recursive Scheduled Mutation):** Gestión de borrado masivo. Debido a las limitaciones transaccionales de Convex (8k ops), esta función elimina datos en lotes de 150 registros y se reagenda a sí misma mediante el `scheduler` hasta agotar la cola.

#### 3.2. Middleware y API Routes (Next.js)

##### `src/lib/rateLimit.ts`
*   **`rateLimit(key, limit, window)`:** Implementación de un limitador de frecuencia en memoria con limpieza automática de caché mediante `setInterval`. Previene ataques de denegación de servicio (DoS) en el motor de embeddings.

##### `src/app/api/search/route.ts`
*   **Orquestación de Búsqueda:** Actúa como puente entre el cliente, el servicio de IA y la base de datos vectorial. Valida la sesión de Clerk y transforma texto plano en vectores antes de delegar la búsqueda final a Convex.

---

### 4. Anexos Técnicos para Interpretación de Código

#### 4.1. Algoritmo de Similitud Coseno
Utilizado en el motor de alertas semánticas para determinar la cercanía conceptual entre una alerta configurada ($A$) y un chunk entrante ($C$):

$$\text{similarity} = \frac{A \cdot C}{\|A\| \|C\|} = \frac{\sum_{i=1}^{n} A_i C_i}{\sqrt{\sum_{i=1}^{n} A_i^2} \sqrt{\sum_{i=1}^{n} C_i^2}}$$

#### 4.2. Convenciones de Tipado
El proyecto utiliza TypeScript de forma estricta (`strict: true`). Se emplean validadores de esquema `Zod` en los puntos de entrada de API para garantizar que los datos externos (scrapers) cumplen con el contrato de datos antes de tocar el backend.

---

### 5. Código Fuente Comentado (Selección de Componentes Críticos)

*(A continuación se presenta una muestra de la lógica de orquestación de borrado recursivo por su complejidad técnica)*

```typescript
/**
 * Limpieza recursiva de datos de un juego.
 * Convex limita las operaciones por transacción, por lo que el borrado
 * de miles de mensajes debe ser fragmentado y asíncrono.
 */
export const cleanupGameData = internalMutation({
  args: { game_numeric_id: v.number() },
  handler: async (ctx, { game_numeric_id }) => {
    let deletedCount = 0

    // 1. Borrar notificaciones vinculadas (Lote de 100)
    const notifs = await ctx.db.query('notifications').withIndex('by_game', (q) => q.eq('game_id', game_numeric_id)).take(100)
    for (const n of notifs) { await ctx.db.delete(n._id); deletedCount++ }

    // 2. Si no quedan notificaciones, proceder con mensajes y sus chunks (Lote de 50)
    if (notifs.length === 0) {
      const messages = await ctx.db.query('messages').withIndex('by_game', (q) => q.eq('game_id', game_numeric_id)).take(50)
      for (const msg of messages) {
        const chunks = await ctx.db.query('chunks').withIndex('by_message', (q) => q.eq('message_id', msg._id)).collect()
        for (const c of chunks) { await ctx.db.delete(c._id); deletedCount++ }
        await ctx.db.delete(msg._id); deletedCount++
      }
    }

    // 3. Reagendación recursiva si aún existen datos por borrar
    if (deletedCount > 0) {
      await ctx.scheduler.runAfter(0, internal.games.cleanupGameData, { game_numeric_id })
    }
  },
})
```

---
*Fin de la documentación técnica — Lobby Logic 2026*
