---
name: arch-validator
description: >-
  Valida tipos, compilación, estructura modular y ausencia de errores en el proyecto devolviendo solo fallos exactos.
---

# Architecture & Type Validator

## Instrucciones
1. Ejecuta `npx tsc --noEmit` en la raíz del proyecto.
2. Devuelve exclusivamente un resumen compacto con:
   - Código de salida (`exit code`).
   - Archivo, línea exacta y mensaje de cada error detectado (si existen).
3. Ignora cualquier salida exitosa o advertencia irrelevante.
