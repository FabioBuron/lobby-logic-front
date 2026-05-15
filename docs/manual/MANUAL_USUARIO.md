# Lobby Logic: Sistema de Análisis de Feedback Multicanal
## Manual de Usuario — Documentación de Proyecto Final

**Fecha:** 15 de mayo de 2026  
**Versión:** 2.1.0  
**Estado:** Documentación Final  

---

### 1. Introducción y Propósito

Lobby Logic nace como una respuesta a la fragmentación del feedback en la industria del videojuego. En un ecosistema donde las opiniones de los jugadores se dispersan entre Steam, Reddit y servidores de Discord, los desarrolladores a menudo pierden información crítica por el simple volumen de datos.

Este sistema no solo centraliza los mensajes, sino que utiliza inteligencia artificial para descomponer textos largos en unidades de significado llamadas "chunks", clasificándolas automáticamente bajo etiquetas operativas: desde errores de rendimiento hasta críticas de balance. El presente manual detalla cómo navegar y extraer valor de esta herramienta.

---

### 2. Acceso y Seguridad

El primer contacto con el sistema se realiza a través de una interfaz de acceso minimalista y segura. Lobby Logic utiliza protocolos de cifrado de extremo a extremo (TLS 1.3) para garantizar que la monitorización de tus proyectos sea privada.

![Acceso al Sistema](./screenshots/login_card.png)

Para facilitar la integración en flujos de trabajo existentes, el sistema permite:
*   **Single Sign-On (SSO):** Acceso rápido mediante cuentas de Google o Apple.
*   **Credenciales clásicas:** Gestión tradicional por email y contraseña.
*   **Recuperación autónoma:** Flujo de olvido de contraseña integrado.

---

### 3. Navegación Estructural (Sidebar)

La barra lateral izquierda es el eje de movimiento del sistema. Se ha diseñado siguiendo un patrón editorial para reducir la fatiga visual.

![Navegación Principal](./screenshots/sidebar.png)

Desde aquí puedes acceder a:
*   **Panel Principal (Dashboard):** Vista global de todos tus proyectos.
*   **Lista de Juegos:** Acceso directo a cada juego monitorizado.
*   **Gestión de Proyectos:** Botón para añadir nuevas fuentes de datos.
*   **Configuración y Sesión:** Acceso a ajustes globales y cierre de sesión seguro.

---

### 4. Panel de Control (Dashboard)

Al entrar, el sistema te recibe con un resumen del estado de tu infraestructura de monitorización. Cada juego se presenta en una tarjeta que resume su actividad reciente.

**Métricas clave incluidas:**
1.  **Mensajes (7d):** Volumen de feedback recibido en la última semana.
2.  **Revisión pendiente:** Alertas sobre mensajes donde la IA tiene dudas y requiere criterio humano.
3.  **Fuentes Activas:** Iconografía clara que indica si Steam, Reddit o Discord están sincronizados correctamente.
4.  **Estado en Tiempo Real:** Un indicador pulsante confirma la conexión activa mediante WebSockets.

---

### 5. Exploración de Datos (El Feed)

El corazón de Lobby Logic es el Feed. Aquí es donde los datos brutos se convierten en información legible. A diferencia de un feed de redes sociales, este está optimizado para la auditoría técnica.

#### 5.1. Filtrado Inteligente
La barra de filtros permite realizar cruces de datos complejos con un solo clic. Puedes filtrar por fuente original, por período de tiempo (de hoy a "todo el tiempo") o por la etiqueta específica que tu equipo necesite revisar (ej: buscar solo "Bugs" en "Steam" de los últimos "7 días").

#### 5.2. Análisis por Chunks
Cuando un jugador escribe un párrafo largo, la IA lo divide. Si un mensaje dice "El juego es genial pero se cierra al abrir el inventario", el sistema identificará dos chunks:
*   **Aprecio:** "El juego es genial".
*   **Bug / Rendimiento:** "se cierra al abrir el inventario".

Al hacer clic en cualquier mensaje, se despliega un panel lateral que muestra los niveles de confianza de la IA para cada una de estas clasificaciones.

#### 5.3. Modo Foco
Para sesiones de lectura profunda, el sistema incluye un "Modo Foco" (activable mediante un botón flotante) que elimina distracciones de la interfaz y centra el contenido, ideal para revisar grandes volúmenes de feedback tras un lanzamiento.

---

### 6. Garantía de Calidad: Revisión Humana

Ninguna IA es perfecta. Lobby Logic abraza esta realidad mediante una cola de **Revisión Humana**. Cuando el sistema detecta que la confianza de clasificación es baja (por ejemplo, un comentario sarcástico que la IA no sabe interpretar), el mensaje se envía a esta sección.

Aquí, el usuario puede:
1.  **Ver el análisis interno:** Consultar qué interpretó la IA originalmente.
2.  **Corregir etiquetas:** Seleccionar manualmente las categorías correctas.
3.  **Confirmar y Entrenar:** Al guardar la corrección, no solo limpias el feed, sino que envías una señal al modelo para mejorar futuras predicciones.

---

### 7. Configuración y Personalización

Lobby Logic se adapta a las preferencias de tu equipo. En la sección de ajustes, puedes gestionar dos áreas fundamentales:

![Ajustes de Idioma](./screenshots/language_settings.png)

*   **Idioma de Interfaz:** Cambia entre Español e Inglés instantáneamente. Todo el sistema, incluyendo etiquetas y mensajes de sistema, se adaptará a tu preferencia.
*   **Perfil de Usuario:** Gestión de datos personales y cuentas vinculadas.

![Perfil de Usuario](./screenshots/user_profile.png)

---

### 8. Conclusión

Este sistema ha sido construido para escalar con tus proyectos. Desde la gestión de un pequeño juego indie hasta la monitorización de grandes producciones, Lobby Logic ofrece la granularidad necesaria para que el feedback de los jugadores se convierta en la hoja de ruta de tu próximo parche.

**Soporte Técnico:** Para incidencias relacionadas con la infraestructura o peticiones de nuevas fuentes de datos, contacta con el administrador del sistema.
