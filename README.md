# Gaia World · Recorrido 360°

Demo web de tres escenas con Vite, TypeScript y Photo Sphere Viewer.

## Desarrollo

Con Node.js 22.12 o posterior, ejecuta `npm install` y `npm run dev`. Para comprobar los tipos y generar la web estática en `dist/`, usa `npm run build`. Puedes revisar esa compilación con `npm run preview`.

## Recorrido

Arrastra la vista para girar y usa las flechas dentro del panorama para cambiar de lugar. Toca el corazón para abrir el menú en **Mapa**, donde puedes elegir una de las tres escenas con las miniaturas y conocer el lugar. Toca **Señalar** y elige un punto de interés para orientar la vista hacia él. **Preguntar a Gaia** abre el mismo menú en **Chat con Gaia**, una demostración de texto que responde sobre la escena actual. En **Productos**, elige un objeto del lugar actual para abrir su ficha y enfocar la cámara 360°. Arrastra el modelo 3D o enfócalo y usa las flechas para rotarlo. Los modelos representan objetos de las panorámicas. **Videos** y **Vista VR** están pendientes de contenido. Con el foco en el panorama, las flechas del teclado giran la cámara y las teclas + y − ajustan el zoom.

Los nombres y enlaces entre lugares se definen en `src/tour/manifest.ts`. El archivo `src/viewer/panorama.ts` conecta esos datos con el visor. La interfaz en `src/main.ts` solicita un destino por su ID y se actualiza al llegar.

En **Mapa**, toca **Iniciar tour automático** para ver cada lugar y sus puntos de interés, empezando por donde estás. El botón **Detener tour automático** queda disponible sobre el panorama mientras dure el recorrido.

## Imágenes

Los derivados para las tres escenas están en `public/panoramas/`. Para regenerarlos desde los originales de `docs/concepts/`, ejecuta `python3 scripts/generate-panoramas.py` con Pillow y FFmpeg con soporte para v360. El generador produce una vista previa, una miniatura frontal y tres niveles de teselas por escena.
