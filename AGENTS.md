# Directivas Globales de Agente y Eficiencia (`AGENTS.md`)

## 1. Ahorro de Contexto
- Prohibido leer archivos completos si solo se requiere revisar una función o error: usar rangos de líneas específicos (`StartLine`/`EndLine`) apoyándose en el mapa de `GEMINI.md`.
- Prohibido el modo exploración sin permiso explícito del usuario.
- Agrupar lecturas y ediciones independientes en un solo turno paralelo (One-Turn Batching).

## 2. Validación por Scripts
- Antes de cerrar cualquier tarea, ejecutar `npx tsc --noEmit` (o `npm run build --silent`).
- Leer exclusivamente las líneas de error del output, ignorando logs de éxito.

## 3. Arquitectura Modular y SOLID
- Priorizar archivos pequeños (< 200 líneas), responsabilidad única (SRP), inversión de dependencias (DIP) y tipado estricto en TypeScript.
- Cero código repetitivo, cero comentarios obvios y cero bloques de código duplicados en la respuesta de chat.

## 4. Delegación a Subagentes
- Para búsquedas de documentación externa, análisis amplios o suites de pruebas largas, delegar en subagentes aislados (`invoke_subagent`) para no contaminar el historial principal.

## 5. Enrutamiento de Modelos
- Usar/sugerir modelos rápidos (`flash_lite` / `flash`) para tareas mecánicas, formateo, extracción o tests.
- Reservar el modelo principal (Pro / Argon) exclusivamente para decisiones de arquitectura, diseño SOLID e integración crítica.
