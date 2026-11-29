# Reglas de Proyecto y Optimización de Tokens (Gaia World 360°)

## 1. Economía Extrema de Tokens y Ejecución
- **Respuestas**: Español, ultra-concisas, directo al grano. No repetir bloques de código que ya aparecen en el diff.
- **PROHIBIDO el Modo Exploración sin Permiso**: Queda estrictamente prohibido ejecutar comandos de exploración (`find`, `ls`, `grep`, lecturas exploratorias amplias o subagentes de investigación) para "explorar" el proyecto por iniciativa propia. Usar siempre el Mapa de Arquitectura (Sección 4) para ir directo al archivo y línea exacta. Si falta contexto o se requiere explorar fuera del mapa, **pedir permiso explícito al usuario primero**.
- **One-Turn Batching**: Agrupar todas las lecturas necesarias en 1 turno paralelo (leyendo solo los rangos de líneas relevantes si el archivo supera 250 líneas) y todas las ediciones en 1 turno paralelo.
- **Cero Re-lecturas**: Prohibido releer un archivo tras editarlo solo para confirmar. Validar tipos y compilación en un único comando silencioso: `npx tsc --noEmit` (o `npm run build --silent` si se requiere bundle).
- **Zonas Excluidas (`.geminiignore`)**: Nunca listar, buscar ni leer archivos listados en `.geminiignore` (`node_modules/`, `dist/`, `package-lock.json`, `public/panoramas/`, imágenes/binarios en `docs/concepts/`).

## 2. Delegación Inteligente a Subagentes (`invoke_subagent`)
- **Aislamiento de Contexto y Costo**: Para búsquedas amplias, análisis de logs/documentación externa o tareas mecánicas repetitivas, delegar a subagentes especificando modelos ligeros para no inflar el historial principal:
  - `Model: "flash_lite"`: Tareas mecánicas, localización de referencias, extracción de datos o ediciones repetitivas simples.
  - `Model: "flash"`: Implementación de módulos acotados, refactorizaciones locales o investigación técnica intermedia.
  - Agente principal: Decisiones de arquitectura, diseño SOLID, coordinación e integración directa cuando requiere 1-2 turnos (más barato hacerlo directo que abrir subagente si ya se conocen las líneas exactas).

## 3. Arquitectura, Modularidad y Principios SOLID
- **Responsabilidad Única (SRP)**: Evitar archivos monolíticos. Cada módulo/archivo debe tener una única razón para cambiar (separar estado/datos, lógica de dominio, adaptadores de librerías externas y controladores de UI/DOM).
- **Abierto/Cerrado (OCP) e Inversión de Dependencias (DIP)**: Los módulos de UI deben depender de contratos/interfaces limpios (como los de `src/tour/manifest.ts` o fachadas en `src/viewer/`), permitiendo agregar escenas, productos, tabs o visores sin modificar la lógica central.
- **Estructura de Archivos Eficiente**:
  - Archivos pequeños, cohesivos y de propósito claro (idealmente < 200 líneas). -> *Más barato de leer/editar por completo sin arrastrar código no relacionado al contexto*.
  - Al agregar nuevas funcionalidades o refactorizar `src/main.ts` y `src/style.css`, extraer módulos independientes por dominio (ej. `src/ui/`, `src/chat/`, `src/tour/`).
  - Mantener actualizado el mapa de archivos de la sección 4 cuando cambie la estructura.

## 4. Mapa de Arquitectura y Líneas (Referencia Rápida)
- `index.html` (224L): DOM principal (`#entrance`, `#tour`, `#viewer`, `#gaia-float`, `#gaia-panel` popover con 4 tabs: `#tour-map`, `#gaia-products` + `#gaia-cart-footer`, `#gaia-gallery`, `#gaia-chat`).
- `src/tour/manifest.ts` (330L): Contratos (`SceneId`, `PointQuizQuestion`, `ScenePoint`, `SceneProduct` con `price` USD), `SELF_CHECKOUT_KIOSK`, datos de las 3 escenas (`portico`, `punto-2`, `punto-3`), `tileLevels`, `homeView`.
- `src/tour/cart-store.ts` (88L): Store reactivo compartido del carrito (`createCartStore`, `formatUsd`) con cálculo de subtotal, IVA (16%) y total en USD.
- `src/checkout/payment-validator.ts` (95L): Detección de marca de tarjeta (`VISA`/`MASTERCARD`/`AMEX`), formateo y validación pura de formulario de pago y generador de orden `GW-XXXXXX`.
- `src/checkout/kiosk-model.ts` (186L): Modelo 3D Three.js procedural del tótem físico de Autopago (pedestal con sombra en suelo, bisel empotrado, tiras LED de estado, pinpad de tarjeta iluminable y ticket 3D en ranura).
- `src/checkout/kiosk-stage.ts` (194L): Sincronizador espacial 360° (`WebGLRenderer` + `CSS3DRenderer`) anclado a `punto-2` con perspectiva real, raycasting en chasis, pin `.kiosk-hotspot` y foco de cámara.
- `src/checkout/kiosk-views.ts` (166L): Vistas modulares de la pantalla táctil (bienvenida, carrito + catálogo rápido en pantalla y recibo digital).
- `src/checkout/kiosk-ui.ts` (198L): Controlador de flujo táctil de 5 pasos del autopago, pasarela clásica de tarjeta con vista previa en vivo, onda táctil y orquestación de hardware LED/ticket.
- `src/checkout/kiosk.css` (430L): Estilos dedicados del quiosco táctil empotrado, cristal antirreflejo, onda táctil, formulario de tarjeta y comprobante.
- `src/presentation/presentation-model.ts` (220L): Modelo 3D Three.js procedural del pedestal arquitectónico con pantalla panorámica 16:10 y tiras LED reactivas en `punto-3`.
- `src/presentation/presentation-stage.ts` (331L): Sincronizador espacial 360° (`WebGLRenderer` + proyección `matrix3d`) anclado a la derecha de `punto-3` con caminata de acercamiento y raycasting.
- `src/presentation/presentation-ui.ts` (267L): Controlador táctil de presentación interactiva de diapositivas con navegación por clic (`Anterior` / `Siguiente` / indicadores) y onda táctil.
- `src/presentation/presentation.css` (201L): Estilos dedicados de las diapositivas interactivas, tarjetas de métricas y controles del pedestal.
- `src/tablet/tablet-model.ts` (161L): Modelo 3D Three.js procedural de la tablet táctica en mano (chasis metálico cepillado, marco de bronce, grips laterales, cámara frontal y tiras LED reactivas).
- `src/tablet/tablet-stage.ts` (315L): Escenario híbrido en primera persona (`WebGLRenderer` + proyección `matrix3d` CSS3D) que mantiene la tablet asomando abajo en mano, la levanta al tocarla con balanceo inercial de cámara y aloja `#gaia-panel` en su pantalla.
- `src/tablet/tablet.css` (166L): Estilos de la pantalla táctil de la tablet, barra de asomo (`tablet-peek-bar`), botón de guardado y adaptación del panel de Gaia dentro del dispositivo.
- `src/ui/entrance-intro.ts` (279L): Controlador de la animación de bienvenida "Living Sanctuary" (paralaje 3D, emblema SVG animado, partículas bioluminiscentes en Canvas 2D y transición Portal Warp al visor 360°).
- `src/ui/entrance-intro.css` (219L): Estilos de atmósfera volumétrica (rayos de sol, viñeta), Ken Burns, emblema superior y destello de cruce de portal.
- `src/ui/point-quiz.ts` (146L): Controlador modular de cuestionarios educativos en puntos de interés (`createPointQuizController`).
- `src/ui/products.ts` (378L): Controlador modular de Productos y Carrito (`createProductsController`) conectado a `CartStore` con precios USD, hidratación perezosa en idle y acceso directo al Autopago.
- `src/ui/gallery.ts` (370L): Controlador modular de la pestaña Galería (`createGalleryController`) con renderizado diferido y carga progresiva (`thumb.jpg` → `preview.jpg`).
- `src/ui/route-guide.ts` (321L): Controlador de la línea guía de navegación en el panel de Mapa y en el visor 360° (`createRouteGuideController`, `resolveRouteGuideStep`).
- `src/ui/route-guide.css` (255L): Estilos del trazado de ruta en Mapa, línea curva animada en el visor 360° y chip HUD de guía activa.
- `src/ui/settings.ts` (228L): Controlador modular de la pestaña de Configuración (`createSettingsController`) con interruptores de capas superpuestas, modo vista limpia, preferencias de movimiento y perfil de visitante.
- `src/ui/settings.css` (219L): Estilos de la pestaña con icono de engranaje (`#gaia-tab-settings`), interruptores `.gaia-switch` y reglas de visibilidad de capas en `#tour`.
- `src/viewer/network-loader.ts` (175L): Gestor adaptativo de red (`getNetworkTier`, `getAdaptiveTileLevels`), cola secuencial idle de precarga de escenas adyacentes/teselas centrales, pre-calentamiento por intención (`warmSceneOnIntent`) e hidratación perezosa de imágenes (`bindLazyImage`).
- `src/viewer/panorama.ts` (674L): Fachada de Photo Sphere Viewer (`EquirectangularTilesAdapter` + `VirtualTourPlugin`), niveles adaptativos por conexión, hotspots, marcadores, proyección 2D de ruta (`projectPosition`, `panToward`) y puerto de sincronización de cámara (`getCameraState`, `focusAt`, `stepBack`, `warmScene`).
- `src/viewer/product-model.ts` (319L): Visor 3D Three.js + `OrbitControls`, variantes de color y generador de miniaturas en caché con `WebGLRenderer` offscreen compartido (`getProductPreview`).
- `src/main.ts` (1068L): Orquestador UI principal, guía interactiva de ruta desde el Mapa (`guideToScene`), viaje automático `goToSelfCheckout`, inicialización de `kioskStage`/`kioskUi`, tour automático y chat con soporte de precios/autopago.
- `src/style.css` (1402L): Estilos globales del recorrido, paneles HUD, catálogo con precios y resumen del carrito.
- `scripts/generate-panoramas.py` (68L): Script Python (Pillow + FFmpeg `v360`) que genera `preview.jpg`, `thumb.jpg` y teselas en `public/panoramas/`.
