---
name: git-smart-commit
description: >-
  Genera mensajes de commit atómicos en una sola línea siguiendo Conventional Commits a partir de cambios en stage.
---

# Git Smart Commit

## Instrucciones
1. Ejecuta `git diff --staged --stat` y `git diff --staged` (limitado a los cambios relevantes, excluyendo lockfiles o assets binarios).
2. Redacta un mensaje de commit conciso en **una sola línea** con formato Conventional Commits (`feat:`, `fix:`, `refactor:`, `chore:`, `style:`), sin explicaciones adicionales.
