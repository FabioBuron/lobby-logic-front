# Lobby Logic: Documentación de Arquitectura y Código
## Manual de Referencia Técnica para Desarrolladores

**Fecha:** 15 de mayo de 2026  
**Stack:** Next.js 16 (App Router), Convex (Backend-as-a-Service), Clerk (Auth), TypeScript.

---

### 1. Arquitectura del Sistema

Lobby Logic sigue una arquitectura reactiva y desacoplada, donde el frontend y el backend se comunican en tiempo real mediante WebSockets (vía Convex).

*   **Frontend (Next.js):** Se encarga de la visualización y la lógica de cliente. Utiliza componentes de servidor para el SEO y componentes de cliente para la interactividad rica.
*   **Backend (Convex):** Actúa como base de datos reactiva y servidor de funciones. Gestiona la consistencia, búsquedas vectoriales y el motor de alertas.
*   **Pipeline de Datos (Ingesta):** Los scrapers externos envían datos mediante una acción HTTP segura (`/ingest`).

---

### 2. Estructura de Datos (Schema)

El archivo `convex/schema.ts` es la fuente de verdad del modelo de datos.

#### 2.1. Modelo de Mensajería (N:N y 1:N)
*   **`messages`**: Nodo central que agrupa el feedback. Incluye metadatos específicos por fuente (Steam, Reddit, Discord) y campos para la revisión humana (`human_labels`).
*   **`chunks`**: Divisiones oracionales de cada mensaje. Almacenan el **vector de 768 dimensiones** necesario para la búsqueda semántica.
*   **Indices Clave**:
    *   `by_source`: Evita duplicados al insertar mensajes.
    *   `by_game_timestamp`: Permite ordenación cronológica eficiente.
    *   `by_low_confidence`: Gestiona la cola de revisión humana.

#### 2.2. Modelo de Alertas
*   **`alerts`**: Configuración de disparadores (Semánticos o de Volumen).
*   **`notifications`**: Registro de disparos exitosos, vinculado al usuario (`owner_id`).

---

### 3. Backend: Lógica de Negocio (Convex)

#### 3.1. Ingesta de Datos (`convex/http.ts`)
El endpoint `/ingest` recibe batches de datos. Su flujo es:
1.  **Deduplicación**: Verifica si el mensaje ya existe por `source_id`.
2.  **Inserción**: Guarda el mensaje y sus fragmentos (*chunks*).
3.  **Evaluación**: Dispara `checkAlertsInternal` para procesar alertas en segundo plano.

#### 3.2. Motor de Alertas (`convex/alerts.ts`)
Implementa dos lógicas críticas:
*   **Similitud Semántica**: Calcula la **similitud coseno** entre el vector de la alerta y los vectores de los nuevos mensajes entrantes.
*   **Control de Volumen**: Realiza conteos temporales en ventanas de 1 hora.
*   **Cooldown**: Evita el spam de notificaciones limitando disparos a una vez por hora por alerta.

#### 3.3. Consultas del Feed (`convex/messages.ts`)
Optimizado para rendimiento:
*   Utiliza `paginate()` de Convex para carga bajo demanda.
*   Implementa un filtrado híbrido: los filtros principales (juego, fuente) usan índices, mientras que los secundarios (tiempo, confianza) se aplican sobre el set resultante para mantener la latencia baja.

---

### 4. Búsqueda Vectorial (`convex/search.ts`)

La búsqueda semántica utiliza `ctx.vectorSearch`. Este motor compara la consulta del usuario con los miles de *chunks* almacenados. El sistema devuelve los fragmentos con mayor similitud, permitiendo encontrar feedback relevante aunque las palabras exactas no coincidan.

---

### 5. Frontend y UX

*   **Estado Optimista**: Uso de `useOptimistic` en formularios de configuración para dar feedback instantáneo al usuario mientras el servidor procesa.
*   **I18n Dinámico**: `src/lib/i18n/` gestiona las traducciones. El cambio de idioma es reactivo y no requiere refrescar la página.
*   **Componentes de Análisis**: `HighlightedText.tsx` resalta visualmente los *chunks* dentro del texto original basándose en las etiquetas de la IA.

---

### 6. Seguridad y Despliegue

*   **Autenticación**: Clerk gestiona las sesiones. Todas las funciones de Convex validan el `userId` mediante `ctx.auth.getUserIdentity()`.
*   **Claves de API**: La ingesta de datos requiere una cabecera `x-api-key` validada contra variables de entorno del sistema.

---
*Lobby Logic Technical Reference — 2026*
