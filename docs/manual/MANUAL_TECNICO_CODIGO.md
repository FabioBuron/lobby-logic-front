# Lobby Logic: Documentación de Arquitectura y Código
## Manual de Referencia Técnica para Desarrolladores

**Fecha:** 15 de mayo de 2026  
**Stack:** Next.js 16 (App Router), Convex (Backend-as-a-Service), Clerk (Auth), TypeScript.

---

### 1. Arquitectura del Sistema

Lobby Logic opera bajo un modelo de arquitectura distribuida y reactiva. El sistema se divide en tres capas principales que colaboran de forma asíncrona:

1.  **Capa de Presentación (Next.js 16):** Gestiona la interfaz de usuario y actúa como orquestador de APIs. Utiliza **Server Actions** y **Edge Functions** para tareas ligeras y una capa de API local para procesos de orquestación complejos (como la creación de juegos o búsquedas vectoriales).
2.  **Capa de Datos y Lógica (Convex):** Funciona como un backend reactivo. No solo persiste datos, sino que ejecuta lógica de negocio mediante **Mutations**, **Queries** y **Actions**. Implementa el motor de búsqueda vectorial nativo.
3.  **Capa de Ingesta (Scrapers Externos):** Microservicios en Python que monitorizan Steam, Reddit y Discord, enviando batches de datos al endpoint de ingesta de Convex.

---

### 2. Ciclo de Vida del Feedback (Pipeline Técnico)

#### 2.1. Ingesta y Deduplicación (`convex/http.ts`)
Los datos entran a través del endpoint `/ingest`. Para garantizar la integridad y evitar duplicados (especialmente común en scrapers de Reddit y Discord), el sistema realiza una comprobación basada en el índice `by_source` (`source_type` + `source_id`).

#### 2.2. Segmentación y Clasificación
Un mensaje original se descompone en **Chunks**. Cada chunk es una unidad mínima de significado que hereda los metadatos del mensaje padre pero posee su propio vector de embedding (768 dimensiones) y sus propias etiquetas de clasificación generadas por el modelo mmBERT.

---

### 3. Motor de Búsqueda Semántica

La búsqueda no es léxica, sino vectorial. El flujo técnico es:

1.  **Gateway (`api/search/route.ts`):** 
    *   Aplica **Rate Limiting** (30 peticiones por minuto por usuario) para proteger el motor.
    *   Solicita un token de acceso a Clerk con la plantilla `convex`.
    *   Llama al microservicio de embedding para convertir la consulta de texto del usuario en un vector numérico.
2.  **Vector Action (`convex/search.ts`):**
    *   Ejecuta `ctx.vectorSearch` sobre la tabla `chunks`.
    *   Filtra los resultados por `game_id` para asegurar el aislamiento entre proyectos.
    *   Reconstruye el contexto del mensaje uniendo los chunks encontrados con sus mensajes padres mediante `internalQuery`.

---

### 4. Gestión de Proyectos y Onboarding

#### 4.1. Orquestación de Creación (`api/games/route.ts`)
Al añadir un juego, el sistema realiza una "danza" de APIs:
1.  **Validación:** Uso de `Zod` (`gameSchema`) para asegurar que los IDs de Steam y nombres de Subreddits son válidos.
2.  **Persistencia en Convex:** Creación del registro y generación de un `numeric_id` secuencial (mediante una tabla de contadores atómica).
3.  **Sincronización de Scrapers:** Realiza llamadas HTTP a los microservicios de Steam y Reddit para dar de alta la nueva tarea de monitorización.

#### 4.2. Borrado Seguro y Recursivo (`convex/games.ts`)
Debido a los límites de operaciones por transacción en Convex (8192 ops), el borrado de un juego con miles de mensajes no puede ser atómico.
*   El sistema utiliza un **Scheduler** para ejecutar la función `cleanupGameData`.
*   Esta función borra datos en lotes (100 notificaciones, 50 mensajes y sus chunks) y se reagenda a sí misma recursivamente hasta que el proyecto queda totalmente eliminado de la base de datos.

---

### 5. Seguridad y Autenticación

*   **Identidad:** Clerk es la fuente de verdad. El `userId` (subject) se propaga a Convex para validar el *ownership* de cada registro.
*   **Aislamiento:** Todas las queries importantes incluyen un filtro obligatorio por el ID del usuario autenticado.
*   **Comunicación entre Servicios:** Las llamadas entre Next.js y los scrapers o el motor de búsqueda están protegidas mediante un `API_SECRET` compartido y validación de cabeceras `x-api-key`.

---

### 6. Esquema de Base de Datos (Tablas Clave)

*   **`games`**: Configuración, slugs únicos y estado de monitorización.
*   **`messages`**: Metadatos de la fuente (Steam AppID, Subreddit, Discord Guild).
*   **`chunks`**: El corazón del análisis. Contiene el vector `embedding` y los `confidence_scores`.
*   **`alerts`**: Definición de umbrales semánticos y de volumen.
*   **`notifications`**: Log reactivo de eventos disparados.

---
*Lobby Logic Technical Reference — 2026*
