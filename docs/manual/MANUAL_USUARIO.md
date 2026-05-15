# Lobby Logic: Manual Técnico y de Usuario Avanzado
## Sistema Inteligente de Auditoría de Feedback para la Industria del Videojuego

**Autor:** Equipo de Desarrollo Lobby Logic  
**Fecha:** 15 de mayo de 2026  
**Versión:** 2.1.0  
**Documentación de Proyecto de Fin de Grado**

---

### ÍNDICE
1. **Introducción y Visión General**
2. **Arquitectura del Sistema y Seguridad**
3. **Flujo de Trabajo: El Ciclo de Vida del Feedback**
4. **Guía de Inicio Rápido (Onboarding)**
5. **Dashboard: Inteligencia de Negocio en Tiempo Real**
6. **Exploración Profunda de Datos (El Feed)**
7. **Control de Calidad: Revisión Humana y Entrenamiento**
8. **Configuración Avanzada y Gestión de Proyectos**
9. **Casos de Uso y Escenarios de Operación**
10. **Glosario y Apéndices**

---

### 1. Introducción y Visión General

Lobby Logic surge como una solución disruptiva ante el problema de la "infotoxicación" en los departamentos de comunidad y desarrollo de videojuegos. En un mercado saturado, la diferencia entre un lanzamiento exitoso y un fracaso a menudo reside en la capacidad de reaccionar a tiempo a los problemas técnicos o de balance reportados por los usuarios.

El sistema actúa como una capa de inteligencia que centraliza, procesa y categoriza el feedback proveniente de fuentes heterogéneas (Steam, Reddit, Discord), transformando párrafos desestructurados en datos accionables.

---

### 2. Arquitectura del Sistema y Seguridad

Antes de operar el sistema, es fundamental comprender los pilares que garantizan su estabilidad y la privacidad de los datos:

*   **Motor de Tiempo Real (Convex):** La plataforma utiliza una base de datos reactiva que permite que los cambios en los scrapers o las nuevas alertas se reflejen instantáneamente en el dashboard sin necesidad de refrescar el navegador.
*   **Pipeline de IA (NLP):** Cada mensaje es procesado por un modelo de procesamiento de lenguaje natural que realiza una segmentación por "chunks". Esto permite que un mismo mensaje sea clasificado en múltiples categorías si trata temas distintos.
*   **Seguridad de Acceso:** Implementamos **TLS 1.3** y autenticación mediante **Clerk**, lo que asegura una gestión de identidades robusta con soporte para MFA (Autenticación de Múltiples Factores).

---

### 3. Flujo de Trabajo: El Ciclo de Vida del Feedback

Para sacar el máximo provecho a Lobby Logic, el usuario debe entender cómo viaja la información:
1.  **Ingesta:** Los scrapers automáticos recogen mensajes según la programación definida (por defecto cada 8 horas).
2.  **Procesamiento:** El motor de IA descompone el mensaje y asigna etiquetas (Bug, Balance, Crítica, etc.).
3.  **Auditoría:** Los mensajes con baja confianza de clasificación pasan a la cola de revisión humana.
4.  **Acción:** El equipo de desarrollo consulta el feed filtrado para priorizar el siguiente parche o actualización.

---

### 4. Guía de Inicio Rápido (Onboarding)

#### 4.1. Registro y Acceso
El acceso se centraliza en una tarjeta de autenticación que soporta proveedores de identidad modernos.

![Pantalla de Acceso](./screenshots/login_card.png)

#### 4.2. Creación de un Nuevo Proyecto
Para añadir un juego, haz clic en **"+ Add game"** en la barra lateral. Se iniciará un asistente de tres pasos:
1.  **Información Básica:** Nombre comercial del proyecto.
2.  **Plataformas:** Configuración de IDs de Steam y nombres de Subreddits.
3.  **Integración Discord:** Instrucciones para vincular el bot de Lobby Logic a tus canales oficiales.

![Asistente de Nuevo Juego](./screenshots/new_game_wizard.png)

---

### 5. Dashboard: Inteligencia de Negocio en Tiempo Real

El Dashboard es la "Torre de Control". Presenta una vista panorámica de todos los juegos bajo monitorización. Cada tarjeta de juego muestra:
*   **Indicador de Salud:** Una luz pulsante verde que confirma que los scrapers están operativos.
*   **Volumen Crítico:** Número de mensajes marcados como "Bug" en las últimas 48 horas.
*   **Acceso Rápido:** Enlaces directos a las secciones de Feed y Revisión.

---

### 6. Exploración Profunda de Datos (El Feed)

El Feed es la herramienta diaria del Community Manager y del QA Lead. Está diseñado para manejar miles de mensajes sin perder el foco.

![Vista General del Feed](./screenshots/feed_full.png)

#### 6.1. Herramientas de Filtrado
En la parte superior encontrarás una barra de herramientas persistente:
*   **Selector de Fuente:** Permite aislar problemas que solo ocurren en una plataforma (ej. quejas de rendimiento solo en Steam).
*   **Filtro por Etiquetas:** Cruza categorías. Por ejemplo, selecciona "Bug" y "Rendimiento" para ver problemas técnicos críticos.
*   **Ventana Temporal:** Ajusta la visualización desde las últimas 24 horas hasta el histórico completo.

#### 6.2. Anatomía de un Mensaje Analizado
Cada tarjeta de mensaje es un resumen técnico:
*   **Metadatos Dinámicos:** Muestra horas jugadas (en Steam), si es un post o comentario (en Reddit) o el canal específico (en Discord).
*   **Clasificación Automática:** Etiquetas de colores en la cabecera que indican la intención detectada por la IA.

#### 6.3. Desglose por Chunks y Confianza
Al expandir un mensaje, el sistema muestra su "esqueleto" analítico.

![Mensaje Expandido y Chunks](./screenshots/message_expanded.png)

Aquí puedes ver exactamente qué fragmento del texto activó cada etiqueta y con qué nivel de certidumbre (porcentaje). Esto es vital para entender el contexto de críticas complejas.

---

### 7. Control de Calidad: Revisión Humana y Entrenamiento

Esta sección es donde el equipo "enseña" al sistema. La IA enviará aquí cualquier mensaje donde la clasificación no sea clara.

**Casos comunes de revisión:**
*   Sarcasmo o ironía que la IA clasifica erróneamente.
*   Mensajes en idiomas no soportados completamente.
*   Nuevos términos de "slang" de la comunidad.

**Acciones en la Cola de Revisión:**
1.  **Confirmar:** Si la IA acertó pero con dudas, confirmas su elección.
2.  **Corregir:** Desmarcas las etiquetas erróneas y marcas las correctas.
3.  **Descartar:** Si el mensaje es "spam" o no contiene feedback útil (Junk).

---

### 8. Configuración Avanzada y Gestión de Proyectos

Dentro de los ajustes de cada juego, puedes realizar tareas de mantenimiento críticas:

![Ajustes del Juego](./screenshots/game_settings.png)

*   **Programación del Scraper:** Ajusta la hora de inicio de las tareas automáticas. El sistema calcula automáticamente las próximas ejecuciones cada 8 horas.
*   **Gestión de Fuentes:** Activa o desactiva plataformas individualmente sin borrar el historial.
*   **Zona de Peligro:** Permite pausar la monitorización durante períodos de mantenimiento o eliminar el proyecto permanentemente.

---

### 9. Casos de Uso y Escenarios de Operación

#### Escenario A: Lanzamiento de un Parche de Balance
El diseñador del juego filtra el feed por "Balance" y "Últimas 24h" para ver si los cambios en el daño de una habilidad están siendo bien recibidos o si han generado una nueva ola de quejas.

#### Escenario B: Crisis de Servidores
El equipo técnico filtra por "Rendimiento" y activa el **"Modo Foco"**. Al ver los mensajes de Discord en tiempo real, identifican un patrón de desconexiones en una región geográfica específica antes de que los reportes oficiales lleguen al soporte.

#### Escenario C: Entrenamiento de IA para un nuevo DLC
Durante la primera semana de un DLC, el equipo de QA dedica 15 minutos diarios a la cola de **Revisión Humana** para asegurar que los nuevos términos y nombres de personajes del DLC sean clasificados correctamente por el sistema.

---

### 10. Glosario y Apéndices

*   **Chunk:** Unidad mínima de texto con significado independiente extraída de un mensaje largo.
*   **Confianza (Score):** Valor de 0 a 1 que indica la probabilidad de acierto de la IA.
*   **Low Confidence (LC):** Mensajes con un score inferior a 0.7 que requieren intervención humana.
*   **Scraper:** Proceso automatizado encargado de extraer datos de las APIs externas.

---

**Lobby Logic v2.1.0**  
*Impulsando el desarrollo de videojuegos a través de la escucha activa.*
