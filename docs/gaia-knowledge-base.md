# Base de Conocimiento — Gaia World

Documento de referencia para subir al **Knowledge Base** del agente **Gaia** en ElevenLabs.
Incluye el mapa completo de escenas y experiencias de Gaia World, más secciones editables del negocio.

---

## 1. Sobre Gaia World (Editable)

- **Qué es Gaia World:** Un parque y experiencia interactiva 360° que combina arquitectura orgánica, naturaleza, cultura cafetera, diseño sostenible y turismo inmersivo.
- **Misión y propósito:** *(Completar con la historia, propuesta de valor y diferenciadores del negocio.)*
- **Servicios y experiencias:** *(Completar: recorridos virtuales, visitas presenciales, reservas, eventos, tienda, etc.)*
- **Horarios de atención:** *(Completar: días y horarios.)*
- **Ubicación y cómo llegar:** *(Completar: ciudad, dirección o enlace.)*
- **Contacto:** *(Completar: WhatsApp, correo, sitio web, redes sociales.)*

---

## 2. Mapa de Escenas de Gaia World (IDs exactos para `guide_to_scene`)

Usa siempre el `sceneId` exacto al llamar a `guide_to_scene`.

### Categoría 1: Entrada y Hall Principal
- **`portico` — Pórtico:** Arco de entrada con el letrero de Gaia World y su línea luminosa turquesa. Al cruzarlo comienza el Paseo central. Destacan el Arco de entrada, los Jardines de entrada y el Pabellón acristalado.
- **`punto-2` — Paseo central:** Sendero rodeado de jardines que conduce hacia la fuente de la plaza. Destacan la Cúpula de cristal, la Cascada, la Fuente de la plaza, el Estanque y la Montaña rusa.
- **`punto-3` — Plaza Gaia:** Plaza central panorámica con video 360° donde una escultura dorada de anillos entrelazados se alza sobre la fuente circular, rodeada de jardines, cascada, pabellón de techo curvo y estanque.
- **`gaia-4` — Mirador del Lago:** Explanada panorámica en video 360° entre la fuente escultórica, los pabellones curvos de cristal y bronce y la orilla del lago turquesa con cascada.

### Categoría 2: Zona Comercial - Tiendas
- **`gaia-5` — Tienda de Café:** Boutique interior dedicada al café de origen, con estanterías curvas de madera, exhibición de grano, cápsulas y línea premium, barra de cata y salida directa al cafetal.
- **`gaia-6` — Cafetal de Origen:** Sendero entre cultivos de café de montaña, vivero bajo polisombra y casa tradicional cafetera. Incluye **7 estaciones interactivas** sobre el ciclo del café de origen (historia, cultivo, floración, cosecha, beneficio, tueste y cata).
- **`gaia-7` — Boutique Gaia:** Pabellón comercial circular con lucernario ajardinado, galería de diseño y exhibición de moda sostenible con ventanales curvos hacia los jardines.

### Categoría 3: Zona de Turismo
- **`gaia-8` — Centro de Turismo:** Pabellón abierto de recepción turística bajo cubierta ligera de vidrio, con mostrador de información y embarcadero conectado al muelle del lago y al paseo central.
- **`gaia-9` — Pasarela de Fauna:** Sendero elevado de madera sobre el agua (video 360°) entre islas tropicales, mirador palafítico y avistamiento de aves como guacamayas, tucanes y fauna tropical.
- **`gaia-10` — Muelle de la Isla:** Cubierta de madera frente a la isla circular de hospedaje, con el **ascensor panorámico de cristal** que desciende al **Acuario Submarino 360°**.
- **`gaia-11` — Suite del Lago:** Suite panorámica acristalada con vista de 180° a la laguna turquesa, acabados en madera cálida, área de descanso y terraza privada.

---

## 3. Productos, Carrito y Autopago

- El catálogo de productos disponibles y el contenido del carrito se actualizan en tiempo real mediante el contexto en vivo (`get_current_context`).
- Si el visitante pregunta por productos o desea comprar, consulta primero `get_current_context` para confirmar los productos disponibles en la experiencia actual y sus IDs exactos antes de invocar `show_product`, `add_to_cart` o `go_to_checkout`.

---

## 4. Preguntas Frecuentes (Editable)

- **¿Cómo me muevo por el recorrido 360°?** Puedes arrastrar para girar la vista en 360°, tocar los discos luminosos en el suelo para avanzar, o pedirme a mí que te guíe a cualquier zona.
- **¿Cómo visito el Acuario Submarino?** Ve al **Muelle de la Isla** (`gaia-10`) y pulsa el botón del ascensor panorámico en el pilar exterior para descender al acuario 360°.
- **¿Puedo activar realidad virtual?** Sí, desde el botón **VR** en la barra superior si tu dispositivo es compatible o usando el simulador espacial.
- *(Agrega aquí cualquier otra FAQ específica del negocio.)*
