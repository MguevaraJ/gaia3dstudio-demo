# Mapeo del Tour Universal (45 Escenas · `panoramas2` 16K)

Referencia técnica del grafo extraído de `/home/moises-guevara/Descargas/Universal/project.vtp` (`script.js` -> `preloadPlayer.definitions`) y mapeado a las imágenes definitivas en `/home/moises-guevara/Descargas/Universal/panoramas2`.

## 1. Inventario Definitivo (`panoramas2`) y Slugs
- **Total de escenas activas**: `45` (todas en resolución `16384x8192` 16K, organizadas por carpetas de idioma en `panoramas2`: `RECEPCION/`, `FRANCIA/`, `PORTUGAL/`, `ALEMAN/PANORAMAS ACTUALIZADOS/`, `INGLES/`, `NIÑOS/PANORAMAS ACTUALIZADOS/`, `ESPAÑOL/`).
  - Nota: En `panoramas2/PORTUGAL/` coexisten 6 borradores antiguos en 8K junto con las 6 versiones definitivas en 16K (`Escena 1_4.png`..`Escena 5_4.png` y `Escena 6_3.png`); el catálogo apunta exclusivamente a las 6 definitivas en 16K.
- **ID canónico (`slug`)**: Se conserva estable (`escena-*`) en toda la app para mantener intactos enlaces, audios ElevenLabs (`public/audios/universal/voices/`), trivias y pantallas 3D, desacoplado del nombre del archivo fuente mediante el campo `"file"` en `docs/universal-categories.json` y `docs/universal-mapping.json`.
- **Destino en desarrollo**: `public/panoramas/escena-*` (excluido en `.gitignore`), con `preview.jpg` (`3072x1536`), `thumb.jpg` (`384x216`), teselas JPEG de `3072` (`4x2`) y `6144` (`8x4`), y huella `.source-meta.json` para sincronización incremental.

## 2. Cómo Actualizar una Imagen en el Futuro
El script `scripts/import-universal-panoramas.py` gestiona el catálogo y detecta cambios automáticamente mediante huella SHA-256 sin regenerar las demás escenas:

1. **Ver catálogo completo (slug, nombre en el tour y archivo actual)**:
   ```bash
   npm run panoramas:list
   ```
2. **Opción A — Reemplazar 1 escena puntual desde cualquier archivo nuevo (por `slug` o por nombre)**:
   ```bash
   npm run panoramas:update -- escena-4_1_1 "/ruta/a/nueva_imagen.png"
   # o buscando por nombre amigable:
   npm run panoramas:update -- "Galería del Louvre" "/ruta/a/nueva_imagen.png"
   ```
   *(Copia la imagen a su carpeta correspondiente dentro de `panoramas2`, actualiza automáticamente `docs/universal-categories.json` y `docs/universal-mapping.json` si cambió el nombre del archivo, y regenera únicamente las teselas de esa escena en pocos segundos).*
3. **Opción B — Si reemplazaste 1 o varias imágenes directamente dentro de `panoramas2` conservando su nombre**:
   ```bash
   npm run panoramas:sync
   ```
   *(Compara `.source-meta.json` contra `panoramas2` y procesa únicamente las escenas cuyos archivos cambiaron).*

## 3. Configuración para CDN Futuro
- `panoramaPath(id)` en `src/viewer/panorama.ts` lee `import.meta.env.VITE_PANORAMA_BASE_URL` y usa `${import.meta.env.BASE_URL}panoramas` como respaldo local.

## 4. Grafo de Conexiones y Datos Curiosos (`docs/universal-mapping.json`)
- `44` escenas con enlaces salientes (`127` enlaces totales, con ángulos de Recepción y las 12 pantallas 3D de `src/tour/universal-posters.ts` calibrados sobre los renders 16K definitivos de `panoramas2/RECEPCION/`) + `1` nodo aislado (`escena-7_1_1`).
- `38` hotspots «¿Sabías que…?» en `30` escenas presentados en la tarjeta flotante de **Uni** (`#gaia-tour-card`).
