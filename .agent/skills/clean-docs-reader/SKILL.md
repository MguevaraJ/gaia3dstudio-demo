---
name: clean-docs-reader
description: >-
  Extrae únicamente bloques de código y definiciones de API en Markdown limpio al consultar documentación externa.
---

# Clean Docs Reader

## Instrucciones
1. Al consultar documentación web o librerías externas (Photo Sphere Viewer, Three.js, Vite, WebXR), prioriza versiones `.md` o extracción vía subagente aislado (`flash_lite`).
2. Devuelve únicamente firmas de tipos, definiciones de API y bloques de código relevantes en Markdown limpio.
3. Omite menús de navegación, footers, anuncios y texto promocional.
