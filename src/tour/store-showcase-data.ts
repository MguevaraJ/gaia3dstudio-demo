export interface ShowcaseFinishOption {
  id: string;
  label: string;
  swatch: string;
  /** Hex tint blended with original texture; omit for 100% original appearance */
  tintHex?: number;
  tintStrength?: number;
  metalnessDelta?: number;
  roughnessDelta?: number;
  priceDelta?: number;
}

export interface ShowcaseChoiceOption {
  id: string;
  label: string;
  sublabel?: string;
  priceDelta?: number;
  /** Optional subtle 3D scale multiplier (e.g. 250g vs 1kg coffee bag) */
  scaleMult?: number;
}

export interface ShowcaseOptionGroup {
  id: string;
  label: string;
  options: ShowcaseChoiceOption[];
  defaultIndex?: number;
}

export interface ShowcaseTastingProfile {
  aroma: number;
  acidity: number;
  body: number;
  sweetness: number;
  notes: string[];
}

export interface ShowcaseHotspot3D {
  id: string;
  label: string;
  detail: string;
  /** Normalized coordinates relative to model bounding box (-0.5..0.5) */
  localPos: [number, number, number];
  /** Preferred camera direction vector when inspecting this detail */
  cameraDir: [number, number, number];
}

export interface StoreShowcaseMeta {
  badge: string;
  subtitle: string;
  finishLabel: string;
  finishes: ShowcaseFinishOption[];
  optionGroups: ShowcaseOptionGroup[];
  tasting?: ShowcaseTastingProfile;
  hotspots: ShowcaseHotspot3D[];
  pairWithId: string;
  pairPitch: string;
  narration: string;
}

export const STORE_SHOWCASE_META: Record<string, StoreShowcaseMeta> = {
  'cafe-capsulas': {
    badge: 'Colección Cápsulas · Tueste Medio',
    subtitle: 'Compatibles con espresso · Descafeinado natural',
    finishLabel: 'Perfil de tueste',
    finishes: [
      { id: 'descaf', label: 'Descafeinado', swatch: '#8f2529' },
      { id: 'equilibrado', label: 'Equilibrado', swatch: '#2e5942', tintHex: 0x2f6a48, tintStrength: 0.42 },
      { id: 'intenso', label: 'Intenso', swatch: '#2c2725', tintHex: 0x2c2520, tintStrength: 0.48 },
    ],
    optionGroups: [
      {
        id: 'pack',
        label: 'Presentación',
        defaultIndex: 0,
        options: [
          { id: '10u', label: '10 cápsulas', priceDelta: 0, scaleMult: 0.96 },
          { id: '20u', label: '20 cápsulas', priceDelta: 14, scaleMult: 1.04 },
          { id: '40u', label: '40 cápsulas', priceDelta: 30, scaleMult: 1.12 },
        ],
      },
    ],
    tasting: {
      aroma: 84,
      acidity: 62,
      body: 78,
      sweetness: 88,
      notes: ['Caramelo suave', 'Cacao dulce', 'Avellana'],
    },
    hotspots: [
      {
        id: 'seal',
        label: 'Sellado hermético',
        detail: 'Cada cápsula preserva el aroma recién molido durante 12 meses sin oxígeno.',
        localPos: [0, 0.24, 0.48],
        cameraDir: [0.18, 0.22, 1],
      },
      {
        id: 'eco',
        label: 'Estuche reciclable',
        detail: 'Cartón certificado FSC y cápsulas reciclables compatibles con nuestra Cafetera Gaia.',
        localPos: [0.22, -0.26, 0.45],
        cameraDir: [0.45, -0.1, 0.9],
      },
    ],
    pairWithId: 'cafe-cafetera',
    pairPitch: 'Extracción perfecta a 19 bares con la Cafetera Espresso Gaia.',
    narration:
      'Estas cápsulas descafeinadas conservan toda la dulzura del café colombiano mediante un proceso natural con agua de montaña, ideales para cualquier hora del día.',
  },

  'cafe-huila': {
    badge: 'Origen Huila · 1.850 msnm',
    subtitle: 'Cosecha de altura · 100% Arábica lavado',
    finishLabel: 'Edición de tueste',
    finishes: [
      { id: 'medio', label: 'Tueste Medio', swatch: '#d6c7ad' },
      { id: 'dorado', label: 'Tueste Claro', swatch: '#e5be78', tintHex: 0xf2c97d, tintStrength: 0.22 },
      { id: 'oscuro', label: 'Tueste Oscuro', swatch: '#593d2b', tintHex: 0x5c3c28, tintStrength: 0.34 },
    ],
    optionGroups: [
      {
        id: 'weight',
        label: 'Peso',
        defaultIndex: 1,
        options: [
          { id: '250g', label: '250 g', priceDelta: -5, scaleMult: 0.9 },
          { id: '340g', label: '340 g', priceDelta: 0, scaleMult: 1.0 },
          { id: '1kg', label: '1 kg', priceDelta: 28, scaleMult: 1.13 },
        ],
      },
      {
        id: 'grind',
        label: 'Molienda',
        defaultIndex: 0,
        options: [
          { id: 'grano', label: 'Grano entero' },
          { id: 'espresso', label: 'Espresso' },
          { id: 'v60', label: 'Filtro V60' },
          { id: 'prensa', label: 'Prensa francesa' },
        ],
      },
    ],
    tasting: {
      aroma: 92,
      acidity: 82,
      body: 80,
      sweetness: 90,
      notes: ['Panela artesanal', 'Frutos rojos', 'Cítricos brillantes'],
    },
    hotspots: [
      {
        id: 'origin',
        label: 'Terroir del Huila',
        detail: 'Cultivado entre 1.750 y 1.950 msnm en suelos volcánicos ricos en minerales.',
        localPos: [0, 0.08, 0.48],
        cameraDir: [0.1, 0.12, 1],
      },
      {
        id: 'valve',
        label: 'Válvula desgasificadora',
        detail: 'Permite liberar el CO₂ natural del tueste reciente sin dejar entrar aire.',
        localPos: [0, 0.34, 0.45],
        cameraDir: [-0.25, 0.3, 0.95],
      },
    ],
    pairWithId: 'cafe-premium',
    pairPitch: 'Contrasta este perfil frutal con el microlote Línea Premium.',
    narration:
      'Nuestro Café de Origen Huila nace en fincas familiares de alta montaña. Al probarlo sentirás una acidez jugosa a frutos rojos equilibrada con dulzor de panela.',
  },

  'cafe-premium': {
    badge: 'Línea Premium · Microlote Reserva',
    subtitle: 'Selección manual · Puntaje SCA 87+',
    finishLabel: 'Presentación de bolsa',
    finishes: [
      { id: 'esmeralda', label: 'Reserva Esmeralda', swatch: '#1d4029' },
      { id: 'oro', label: 'Edición Dorada', swatch: '#b89444', tintHex: 0xc9a043, tintStrength: 0.28, metalnessDelta: 0.15 },
      { id: 'obsidiana', label: 'Reserva Negra', swatch: '#222629', tintHex: 0x1c2024, tintStrength: 0.42 },
    ],
    optionGroups: [
      {
        id: 'weight',
        label: 'Peso',
        defaultIndex: 1,
        options: [
          { id: '250g', label: '250 g', priceDelta: -6, scaleMult: 0.91 },
          { id: '340g', label: '340 g', priceDelta: 0, scaleMult: 1.0 },
          { id: '1kg', label: '1 kg', priceDelta: 42, scaleMult: 1.12 },
        ],
      },
      {
        id: 'grind',
        label: 'Molienda',
        defaultIndex: 0,
        options: [
          { id: 'grano', label: 'Grano entero' },
          { id: 'chemex', label: 'Chemex / V60' },
          { id: 'espresso', label: 'Espresso' },
        ],
      },
    ],
    tasting: {
      aroma: 96,
      acidity: 86,
      body: 88,
      sweetness: 94,
      notes: ['Flor de jazmín', 'Cacao fino', 'Miel de montaña'],
    },
    hotspots: [
      {
        id: 'emblem',
        label: 'Cosecha seleccionada',
        detail: 'Solo cerezas en punto óptimo de maduración, secadas lentamente en camas elevadas.',
        localPos: [0, 0.1, 0.48],
        cameraDir: [0.15, 0.15, 1],
      },
      {
        id: 'gold-base',
        label: 'Base termo-sellada',
        detail: 'Triple barrera metalizada que protege los aceites esenciales del microlote.',
        localPos: [0, -0.38, 0.46],
        cameraDir: [-0.3, -0.18, 0.95],
      },
    ],
    pairWithId: 'cafe-hoodie',
    pairPitch: 'Completa el recuerdo con el Hoodie oficial Colección Cafetera.',
    narration:
      'La Línea Premium reúne nuestros microlotes más exclusivos. Su cuerpo sedoso y notas florales de jazmín con cacao fino lo convierten en el regalo predilecto de la tienda.',
  },

  'cafe-cafetera': {
    badge: 'Equipamiento Barista · 19 Bares',
    subtitle: 'Extracción rápida en 25 s · Diseño compacto',
    finishLabel: 'Acabado del chasis',
    finishes: [
      { id: 'acero', label: 'Acero Cepillado', swatch: '#b7b3aa' },
      { id: 'bronce', label: 'Bronce Gaia', swatch: '#c59352', tintHex: 0xd49c54, tintStrength: 0.36, metalnessDelta: 0.22, roughnessDelta: -0.12 },
      { id: 'grafito', label: 'Negro Mate', swatch: '#2d3136', tintHex: 0x24282e, tintStrength: 0.46, roughnessDelta: 0.14 },
      { id: 'salvia', label: 'Verde Salvia', swatch: '#597a6e', tintHex: 0x528070, tintStrength: 0.36 },
    ],
    optionGroups: [
      {
        id: 'edition',
        label: 'Edición',
        defaultIndex: 0,
        options: [
          { id: 'solo', label: 'Solo cafetera', priceDelta: 0 },
          { id: 'pack20', label: 'Pack + 20 cápsulas', priceDelta: 26 },
          { id: 'barista', label: 'Pack Barista + 40 cáps.', priceDelta: 48 },
        ],
      },
    ],
    hotspots: [
      {
        id: 'nozzle',
        label: 'Cabezal de 19 bares',
        detail: 'Presión profesional que logra una crema densa y aromática en cada espresso.',
        localPos: [0, 0.22, 0.46],
        cameraDir: [0.22, 0.18, 1],
      },
      {
        id: 'tray',
        label: 'Bandeja magnética',
        detail: 'Soporte removible en acero para tazas espresso o vasos largos de degustación.',
        localPos: [0, -0.35, 0.48],
        cameraDir: [-0.35, -0.12, 0.92],
      },
    ],
    pairWithId: 'cafe-capsulas',
    pairPitch: 'Estrena tu cafetera con las Cápsulas Café de Colombia.',
    narration:
      'La Cafetera Espresso Gaia combina un cuerpo compacto en aluminio cepillado con una bomba de 19 bares lista en 25 segundos para disfrutar espresso de especialidad en casa.',
  },

  'cafe-hoodie': {
    badge: 'Colección Cafetera · Algodón Orgánico',
    subtitle: 'Corte relajado unisex · 380 gsm peinado',
    finishLabel: 'Color de prenda',
    finishes: [
      { id: 'arena', label: 'Beige Arena', swatch: '#d9cbb4' },
      { id: 'cafetal', label: 'Verde Cafetal', swatch: '#355c44', tintHex: 0x2c5c3e, tintStrength: 0.46 },
      { id: 'cerezos', label: 'Vinotinto Café', swatch: '#6d2a33', tintHex: 0x7a2531, tintStrength: 0.44 },
      { id: 'grafito', label: 'Grafito', swatch: '#3c434a', tintHex: 0x323940, tintStrength: 0.48 },
    ],
    optionGroups: [
      {
        id: 'size',
        label: 'Talla',
        defaultIndex: 2,
        options: [
          { id: 'XS', label: 'XS' },
          { id: 'S', label: 'S' },
          { id: 'M', label: 'M' },
          { id: 'L', label: 'L' },
          { id: 'XL', label: 'XL' },
        ],
      },
    ],
    hotspots: [
      {
        id: 'embroidery',
        label: 'Bordado oficial',
        detail: 'Emblema de Café de Colombia bordado en hilo de alta densidad resistente al lavado.',
        localPos: [0.16, 0.14, 0.42],
        cameraDir: [0.3, 0.16, 0.95],
      },
      {
        id: 'fabric',
        label: 'Algodón 380 gsm',
        detail: 'Felpa francesa orgánica suave al tacto, cálida y transpirable para clima de montaña.',
        localPos: [-0.22, -0.16, 0.38],
        cameraDir: [-0.4, -0.05, 0.9],
      },
    ],
    pairWithId: 'cafe-huila',
    pairPitch: 'Lleva el origen completo con el Café de Origen Huila.',
    narration:
      'Nuestro Hoodie de la Colección Cafetera está confeccionado en algodón orgánico de alto gramaje con un tono arena inspirado en el pergamino del café recién secado.',
  },

  'boutique-bolso-cafe': {
    badge: 'Marroquinería Sostenible · Boutique Gaia',
    subtitle: 'Silueta estructurada · Herrajes en bronce',
    finishLabel: 'Tono de piel vegana',
    finishes: [
      { id: 'terracota', label: 'Terracota', swatch: '#9c4f31' },
      { id: 'ebano', label: 'Ébano', swatch: '#2d2522', tintHex: 0x261d1a, tintStrength: 0.52 },
      { id: 'crema', label: 'Marfil', swatch: '#ded2be', tintHex: 0xf2e8d5, tintStrength: 0.45 },
      { id: 'esmeralda', label: 'Esmeralda', swatch: '#28594e', tintHex: 0x226658, tintStrength: 0.44 },
    ],
    optionGroups: [
      {
        id: 'edition',
        label: 'Acabado y entrega',
        defaultIndex: 0,
        options: [
          { id: 'std', label: 'Estándar', priceDelta: 0 },
          { id: 'gift', label: 'Caja de regalo Gaia', priceDelta: 15 },
          { id: 'monogram', label: 'Iniciales en bronce', priceDelta: 25 },
        ],
      },
    ],
    hotspots: [
      {
        id: 'clasp',
        label: 'Broche de bronce',
        detail: 'Cierre metálico pulido a mano con seguro magnético de apertura suave.',
        localPos: [0, -0.06, 0.48],
        cameraDir: [0.1, -0.05, 1],
      },
      {
        id: 'handle',
        label: 'Asa reforzada',
        detail: 'Curvatura ergonómica con costuras selladas y anillos articulados en tono oro.',
        localPos: [0, 0.36, 0.2],
        cameraDir: [0.35, 0.38, 0.85],
      },
    ],
    pairWithId: 'boutique-vestido-vinotinto',
    pairPitch: 'El tono terracota armoniza con el Vestido de Noche Vinotinto.',
    narration:
      'El Bolso Clásico Tierra combina líneas arquitectónicas limpias con piel vegana de textura granulada y un broche en bronce que realza cualquier conjunto.',
  },

  'boutique-vestido-vinotinto': {
    badge: 'Colección Noche · Seda Sostenible',
    subtitle: 'Corte midi fluido · Escote cruzado en V',
    finishLabel: 'Paleta de seda',
    finishes: [
      { id: 'vinotinto', label: 'Vinotinto', swatch: '#6d131f' },
      { id: 'esmeralda', label: 'Verde Bosque', swatch: '#1c4d3e', tintHex: 0x165e49, tintStrength: 0.5 },
      { id: 'zafiro', label: 'Azul Noche', swatch: '#1e3557', tintHex: 0x1d3e6e, tintStrength: 0.5 },
      { id: 'obsidiana', label: 'Negro Gala', swatch: '#232327', tintHex: 0x1e1e24, tintStrength: 0.56 },
    ],
    optionGroups: [
      {
        id: 'size',
        label: 'Talla',
        defaultIndex: 2,
        options: [
          { id: 'XS', label: 'XS' },
          { id: 'S', label: 'S' },
          { id: 'M', label: 'M' },
          { id: 'L', label: 'L' },
          { id: 'XL', label: 'XL' },
        ],
      },
    ],
    hotspots: [
      {
        id: 'bodice',
        label: 'Escote drapeado',
        detail: 'Pliegues suaves en la cintura que estilizan la silueta con caída natural.',
        localPos: [0, 0.22, 0.42],
        cameraDir: [0.22, 0.2, 0.96],
      },
      {
        id: 'skirt',
        label: 'Seda de movimiento fluido',
        detail: 'Tejido satinado de bajo impacto ambiental con brillo sutil bajo luz cálida.',
        localPos: [0.1, -0.22, 0.4],
        cameraDir: [-0.32, -0.1, 0.94],
      },
    ],
    pairWithId: 'boutique-collar',
    pairPitch: 'Ilumina el escote en V con el Collar Perlas Doradas.',
    narration:
      'Este vestido vinotinto está confeccionado en seda sostenible de caída ligera. Prueba el modo de luz Noche para apreciar el reflejo profundo del tejido.',
  },

  'boutique-vestido-gala': {
    badge: 'Alta Costura · Pieza de Autor',
    subtitle: 'Satén champaña drapeado · Edición numerada',
    finishLabel: 'Tono de satén',
    finishes: [
      { id: 'champagne', label: 'Champaña', swatch: '#dfc9a4' },
      { id: 'perla', label: 'Blanco Perla', swatch: '#ede9df', tintHex: 0xf7f5f0, tintStrength: 0.32 },
      { id: 'rosa', label: 'Rosa Antiguo', swatch: '#cfa1a0', tintHex: 0xd99a9c, tintStrength: 0.36 },
      { id: 'dorado', label: 'Oro Líquido', swatch: '#c9a156', tintHex: 0xd4a446, tintStrength: 0.32, metalnessDelta: 0.14 },
    ],
    optionGroups: [
      {
        id: 'size',
        label: 'Talla',
        defaultIndex: 1,
        options: [
          { id: 'XS', label: 'XS' },
          { id: 'S', label: 'S' },
          { id: 'M', label: 'M' },
          { id: 'L', label: 'L' },
          { id: 'custom', label: 'A medida', priceDelta: 85 },
        ],
      },
    ],
    hotspots: [
      {
        id: 'drape',
        label: 'Escote fluido',
        detail: 'Drapeado artesanal esculpido sobre maniquí para una caída asimétrica impecable.',
        localPos: [0.02, 0.2, 0.42],
        cameraDir: [0.3, 0.22, 0.94],
      },
      {
        id: 'hem',
        label: 'Falda de gala',
        detail: 'Volumen envolvente en satén reciclado que captura la luz en cada paso.',
        localPos: [-0.04, -0.24, 0.42],
        cameraDir: [-0.34, -0.15, 0.92],
      },
    ],
    pairWithId: 'boutique-bolso-acolchado',
    pairPitch: 'Acompaña este look con el Bolso Acolchado Ámbar.',
    narration:
      'Nuestra pieza insignia de Boutique Gaia: un vestido de gala en satén champaña drapeado a mano, pensado para eventos de noche y celebraciones memorables.',
  },

  'boutique-bolso-acolchado': {
    badge: 'Edición Matelassé · Boutique Gaia',
    subtitle: 'Piel ecológica acolchada · Cierre giratorio',
    finishLabel: 'Color del bolso',
    finishes: [
      { id: 'ambar', label: 'Ámbar Caramelo', swatch: '#a85f2c' },
      { id: 'crema', label: 'Arena Marfil', swatch: '#ddd0ba', tintHex: 0xefe4cf, tintStrength: 0.48 },
      { id: 'borgoña', label: 'Borgoña', swatch: '#6b222c', tintHex: 0x731d29, tintStrength: 0.46 },
      { id: 'onyx', label: 'Negro Ónix', swatch: '#26282b', tintHex: 0x1f2124, tintStrength: 0.56 },
    ],
    optionGroups: [
      {
        id: 'strap',
        label: 'Correa adicional',
        defaultIndex: 0,
        options: [
          { id: 'hand', label: 'Asa de mano', priceDelta: 0 },
          { id: 'chain', label: '+ Cadena dorada', priceDelta: 22 },
          { id: 'gift', label: '+ Cadena y estuche', priceDelta: 34 },
        ],
      },
    ],
    hotspots: [
      {
        id: 'quilt',
        label: 'Acolchado geométrico',
        detail: 'Pespuntes en rombo de alta precisión que aportan relieve y suavidad estructural.',
        localPos: [-0.24, -0.14, 0.46],
        cameraDir: [-0.36, -0.05, 0.93],
      },
      {
        id: 'turnlock',
        label: 'Cierre giratorio dorado',
        detail: 'Herraje central escultórico en baño de oro cepillado resistente al desgaste.',
        localPos: [0, -0.02, 0.49],
        cameraDir: [0.12, 0.04, 1],
      },
    ],
    pairWithId: 'boutique-collar',
    pairPitch: 'Sus herrajes dorados hacen juego con el Collar Perlas Doradas.',
    narration:
      'El Bolso Acolchado Ámbar destaca por su patrón matelassé de textura cálida y su cierre giratorio dorado. Puedes añadirle cadena para llevarlo al hombro.',
  },

  'boutique-collar': {
    badge: 'Joyería Artesanal · Baño de Oro 18k',
    subtitle: 'Doble hilera orgánica · Pieza de vitrina',
    finishLabel: 'Acabado de metal',
    finishes: [
      { id: 'oro18k', label: 'Oro 18k', swatch: '#c9a638' },
      { id: 'ororosa', label: 'Oro Rosa', swatch: '#d49a89', tintHex: 0xd99382, tintStrength: 0.36, metalnessDelta: 0.12 },
      { id: 'plata', label: 'Plata Luna', swatch: '#c4ccd1', tintHex: 0xcbd5db, tintStrength: 0.48, metalnessDelta: 0.2 },
    ],
    optionGroups: [
      {
        id: 'presentation',
        label: 'Presentación',
        defaultIndex: 0,
        options: [
          { id: 'velvet', label: 'Estuche terciopelo', priceDelta: 0 },
          { id: 'luxury', label: 'Cofre de regalo + nota', priceDelta: 18 },
        ],
      },
    ],
    hotspots: [
      {
        id: 'beads',
        label: 'Doble hilera graduada',
        detail: 'Cuentas pulidas de tamaño progresivo que enmarcan el cuello con brillo cálido.',
        localPos: [0, 0.06, 0.46],
        cameraDir: [0.18, 0.14, 0.98],
      },
      {
        id: 'clasp',
        label: 'Extensor ajustable',
        detail: 'Permite regular la caída de 40 a 46 cm para adaptarse a distintos escotes.',
        localPos: [0.22, 0.24, 0.25],
        cameraDir: [0.55, 0.28, 0.78],
      },
    ],
    pairWithId: 'boutique-vestido-vinotinto',
    pairPitch: 'Diseñado para brillar sobre el Vestido de Noche Vinotinto.',
    narration:
      'El Collar Perlas Doradas es una pieza artesanal de doble hilera con cuentas orgánicas pulidas y baño de oro de 18 quilates, ideal para iluminar looks de día o de gala.',
  },
};
