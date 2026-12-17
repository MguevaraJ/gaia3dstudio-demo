import type { Scene, SceneCategory } from './manifest';
import { coffeeOriginPoints } from './coffee-origin-points';
import { BOUTIQUE_STORE_PRODUCTS, CAFE_STORE_PRODUCTS } from './store-products';

export const gaiaCategories: SceneCategory[] = [
  {
    id: 'entrada-hall',
    name: 'Entrada y Hall Principal',
    sceneIds: ['portico', 'punto-2', 'punto-3', 'gaia-4'],
  },
  {
    id: 'zona-comercial',
    name: 'Zona Comercial - Tiendas',
    sceneIds: ['gaia-5', 'gaia-6', 'gaia-7'],
  },
  {
    id: 'zona-turismo',
    name: 'Zona de Turismo',
    sceneIds: ['gaia-8', 'gaia-9', 'gaia-10', 'gaia-11', 'gaia-12', 'gaia-13', 'gaia-14'],
  },
  {
    id: 'laboratorio-experiencias',
    name: 'Laboratorio de Experiencias',
    sceneIds: ['gaia-15', 'gaia-16', 'gaia-17', 'gaia-18', 'gaia-20'],
  },
];

export const gaiaExtraScenes: Scene[] = [
  {
    id: 'gaia-4',
    name: 'Mirador del Lago',
    description:
      'Explanada panorámica entre la fuente escultórica de la plaza, los pabellones curvos y la orilla del lago con cascada.',
    videoPanorama: true,
    products: [],
    points: [
      {
        label: 'Lago y cascada',
        description: 'El agua turquesa recibe la cascada que desciende entre palmeras y terrazas ajardinadas.',
        position: { yaw: '95deg', pitch: '-4deg' },
      },
      {
        label: 'Pabellón panorámico',
        description: 'Cubierta curva de cristal y bronce que alberga el centro de experiencias.',
        position: { yaw: '-25deg', pitch: '12deg' },
      },
    ],
    links: [
      { nodeId: 'punto-3', position: { yaw: '-130deg', pitch: '-26deg' }, arrivalYaw: -1.4 },
      { nodeId: 'gaia-15', position: { yaw: '-36deg', pitch: '-14deg' }, arrivalYaw: -2.27 },
      { nodeId: 'gaia-9', position: { yaw: '100deg', pitch: '-34deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-8', position: { yaw: '158deg', pitch: '-22deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-13', position: { yaw: '76deg', pitch: '-16deg' }, arrivalYaw: 0 },
    ],
  },
  {
    id: 'gaia-5',
    name: 'Tienda de Café',
    description:
      'Boutique interior dedicada al café de origen, con estanterías curvas de madera, barra de degustación y salida directa al cafetal.',
    products: CAFE_STORE_PRODUCTS,
    points: [
      {
        label: 'Exhibición de cafés de origen',
        description: 'Estantería semicircular iluminada con colecciones de grano, cápsulas y línea premium.',
        position: { yaw: '0deg', pitch: '2deg' },
      },
      {
        label: 'Barra de cata',
        description: 'Zona de preparación y degustación junto al ventanal con vista al jardín.',
        position: { yaw: '132deg', pitch: '-2deg' },
      },
    ],
    links: [
      { nodeId: 'punto-2', position: { yaw: '-118deg', pitch: '-24deg' }, arrivalYaw: 0.9 },
      { nodeId: 'gaia-6', position: { yaw: '108deg', pitch: '-20deg' }, arrivalYaw: 0 },
    ],
  },
  {
    id: 'gaia-6',
    name: 'Cafetal de Origen',
    description:
      'Sendero entre cultivos de café de montaña, vivero bajo polisombra y una casa tradicional cafetera rodeada de cafetos.',
    products: [],
    points: coffeeOriginPoints,
    links: [
      { nodeId: 'gaia-5', position: { yaw: '0deg', pitch: '-34deg' }, arrivalYaw: -1.2 },
    ],
  },
  {
    id: 'gaia-7',
    name: 'Boutique Gaia',
    description:
      'Pabellón comercial circular con lucernario vegetal, exhibición de moda sostenible y ventanales curvos hacia los jardines.',
    products: BOUTIQUE_STORE_PRODUCTS,
    points: [
      {
        label: 'Lucernario ajardinado',
        description: 'Óculo circular en el techo que integra vegetación colgante y luz natural.',
        position: { yaw: '0deg', pitch: '40deg' },
      },
      {
        label: 'Galería de diseño',
        description: 'Vitrina central y nichos curvos con iluminación cálida para piezas exclusivas.',
        position: { yaw: '15deg', pitch: '-2deg' },
      },
    ],
    links: [
      { nodeId: 'punto-2', position: { yaw: '-176deg', pitch: '-24deg' }, arrivalYaw: 1.1 },
    ],
  },
  {
    id: 'gaia-8',
    name: 'Centro de Turismo',
    description:
      'Pabellón abierto de recepción turística bajo cubierta ligera de vidrio, conectado al muelle del lago y al paseo central.',
    products: [],
    points: [
      {
        label: 'Mostrador de información',
        description: 'Punto central de atención al visitante bajo la pérgola acristalada.',
        position: { yaw: '0deg', pitch: '-3deg' },
      },
      {
        label: 'Embarcadero del lago',
        description: 'Acceso directo al muelle de madera que bordea la laguna turquesa.',
        position: { yaw: '82deg', pitch: '-6deg' },
      },
    ],
    links: [
      { nodeId: 'punto-2', position: { yaw: '-150deg', pitch: '-24deg' }, arrivalYaw: -2.2 },
      { nodeId: 'gaia-4', position: { yaw: '-82deg', pitch: '-24deg' }, arrivalYaw: 0 },
    ],
  },
  {
    id: 'gaia-9',
    name: 'Pasarela de Fauna',
    description:
      'Sendero elevado de madera sobre el agua entre islas tropicales, refugio de observación y hábitat de aves y primates.',
    videoPanorama: true,
    products: [],
    points: [
      {
        label: 'Mirador palafítico',
        description: 'Cabaña abierta con cubierta natural para observar el ecosistema del lago.',
        position: { yaw: '-12deg', pitch: '5deg' },
      },
      {
        label: 'Avistamiento en copa',
        description: 'Guacamayas, tucanes y fauna tropical habitan entre las ramas sobre la pasarela.',
        position: { yaw: '-42deg', pitch: '22deg' },
      },
    ],
    links: [
      { nodeId: 'gaia-8', position: { yaw: '-165deg', pitch: '-28deg' }, arrivalYaw: -1.5 },
      { nodeId: 'gaia-4', position: { yaw: '32deg', pitch: '-38deg' }, arrivalYaw: -0.5 },
      { nodeId: 'gaia-10', position: { yaw: '4deg', pitch: '-26deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-13', position: { yaw: '48deg', pitch: '-16deg' }, arrivalYaw: 0 },
    ],
  },
  {
    id: 'gaia-10',
    name: 'Muelle de la Isla',
    description:
      'Cubierta de madera frente a la isla circular de hospedaje, flanqueada por palmeras y el ascensor panorámico de cristal que desciende al acuario submarino.',
    videoPanorama: true,
    products: [],
    points: [
      {
        label: 'Pabellón circular de la isla',
        description: 'Estancia abierta rodeada de vegetación tropical en el corazón de la laguna.',
        position: { yaw: '0deg', pitch: '3deg' },
      },
    ],
    links: [
      { nodeId: 'gaia-11', position: { yaw: '0deg', pitch: '-24deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-12', position: { yaw: '91deg', pitch: '-18deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-14', position: { yaw: '52deg', pitch: '-16deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-9', position: { yaw: '-78deg', pitch: '-42deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-8', position: { yaw: '-118deg', pitch: '-42deg' }, arrivalYaw: -1.5 },
    ],
  },
  {
    id: 'gaia-11',
    name: 'Suite del Lago',
    description:
      'Suite panorámica acristalada con vista de 180° a la laguna turquesa, acabados en madera cálida y terraza privada.',
    products: [],
    points: [
      {
        label: 'Ventanal panorámico',
        description: 'Fachada curva de vidrio que integra el dormitorio con el paisaje del lago y las palmeras.',
        position: { yaw: '22deg', pitch: '2deg' },
      },
      {
        label: 'Área de descanso',
        description: 'Sala interior de líneas orgánicas orientada hacia el muelle circular.',
        position: { yaw: '132deg', pitch: '-8deg' },
      },
    ],
    links: [
      { nodeId: 'gaia-10', position: { yaw: '-145deg', pitch: '-24deg' }, arrivalYaw: Math.PI },
    ],
  },
  {
    id: 'gaia-12',
    name: 'Ascensor al Acuario',
    description:
      'Cabina panorámica de cristal que conecta el muelle de la isla con el acuario submarino bajo la laguna.',
    videoPanorama: true,
    products: [],
    points: [
      {
        label: 'Puerta al muelle',
        description: 'Acceso directo desde la pasarela de madera hacia el descenso submarino.',
        position: { yaw: '0deg', pitch: '-4deg' },
      },
      {
        label: 'Vista a la Suite del Lago',
        description: 'Perspectiva panorámica de la isla circular y el pabellón de hospedaje.',
        position: { yaw: '44deg', pitch: '2deg' },
      },
    ],
    links: [
      { nodeId: 'gaia-10', position: { yaw: '0deg', pitch: '-22deg' }, arrivalYaw: -1.5 },
    ],
  },
  {
    id: 'gaia-13',
    name: 'Puente de la Cascada',
    description:
      'Mirador de madera y puente colgante sobre las cascadas que descienden entre rocas volcánicas y palmeras hacia la laguna.',
    videoPanorama: true,
    products: [],
    points: [
      {
        label: 'Puente colgante',
        description: 'Pasarela peatonal elevada que cruza el islote central entre caídas de agua.',
        position: { yaw: '0deg', pitch: '-4deg' },
      },
      {
        label: 'Cascada principal',
        description: 'Salto de agua cristalina que alimenta la laguna turquesa del parque.',
        position: { yaw: '-18deg', pitch: '-2deg' },
      },
      {
        label: 'Islote rocoso y saltos de agua',
        description: 'Formación natural cubierta de palmeras, helechos y terrazas de agua.',
        position: { yaw: '68deg', pitch: '6deg' },
      },
    ],
    links: [
      { nodeId: 'gaia-4', position: { yaw: '-6deg', pitch: '-18deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-9', position: { yaw: '-62deg', pitch: '-16deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-10', position: { yaw: '-115deg', pitch: '-14deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-14', position: { yaw: '-166deg', pitch: '-16deg' }, arrivalYaw: 0 },
    ],
  },
  {
    id: 'gaia-14',
    name: 'Cafetería del Lago',
    description:
      'Pabellón gastronómico bajo cubierta orgánica de cristal junto al agua, con estación culinaria central, barra de degustación y terrazas panorámicas.',
    products: [],
    points: [
      {
        label: 'Estación culinaria',
        description: 'Isla central de mosaico y cocina en vivo rodeada de especias y cerámica artesanal.',
        position: { yaw: '0deg', pitch: '-6deg' },
      },
      {
        label: 'Barra de degustación',
        description: 'Exhibición gastronómica de sabores locales frente a la cascada.',
        position: { yaw: '-98deg', pitch: '-8deg' },
      },
      {
        label: 'Terraza sobre el lago',
        description: 'Mesas sombreadas con vista directa al embarcadero, la cascada y la isla.',
        position: { yaw: '-150deg', pitch: '-8deg' },
      },
    ],
    links: [
      { nodeId: 'gaia-13', position: { yaw: '-85deg', pitch: '-12deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-10', position: { yaw: '-168deg', pitch: '-16deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-12', position: { yaw: '174deg', pitch: '-16deg' }, arrivalYaw: 0 },
    ],
  },
  {
    id: 'gaia-15',
    name: 'Laboratorio de Experiencias',
    description:
      'Salón central de arquitectura orgánica que articula las estaciones de movilidad, robótica, cuerpo humano, meditación, avatares y arquitectura.',
    products: [],
    points: [
      {
        label: 'Gaia 5D Studio',
        description: 'Pabellón acristalado de producción inmersiva y visualización 5D en el corazón del laboratorio.',
        position: { yaw: '-20deg', pitch: '8deg' },
      },
      {
        label: 'Estación de Robótica y Cuerpo Humano',
        description: 'Brazos robóticos sincronizados, perro robot y proyección holográfica anatómica.',
        position: { yaw: '-68deg', pitch: '2deg' },
      },
      {
        label: 'Óculo de Meditación',
        description: 'Mirador semicircular abierto al paisaje montañoso para sesiones inmersivas de calma.',
        position: { yaw: '-135deg', pitch: '2deg' },
      },
    ],
    links: [
      { nodeId: 'gaia-16', position: { yaw: '0deg', pitch: '-16deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-17', position: { yaw: '-66deg', pitch: '-14deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-18', position: { yaw: '-135deg', pitch: '-14deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-20', position: { yaw: '122deg', pitch: '-15deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-4', position: { yaw: '50deg', pitch: '-14deg' }, arrivalYaw: 0.2 },
    ],
  },
  {
    id: 'gaia-16',
    name: 'Estación Automóvil',
    description:
      'Plataforma interactiva dedicada a la movilidad del futuro frente al pabellón acristalado de Gaia 5D Studio.',
    products: [],
    points: [
      {
        label: 'Plataforma de exhibición',
        description: 'Escenario circular iluminado con consola táctil para configurar y explorar el vehículo.',
        position: { yaw: '0deg', pitch: '-12deg' },
      },
      {
        label: 'Gaia 5D Studio',
        description: 'Estudio panorámico con pantalla envolvente y galería técnica de diseño.',
        position: { yaw: '-24deg', pitch: '12deg' },
      },
    ],
    links: [
      { nodeId: 'gaia-15', position: { yaw: '-172deg', pitch: '-24deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-17', position: { yaw: '-92deg', pitch: '-16deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-18', position: { yaw: '-148deg', pitch: '-14deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-20', position: { yaw: '140deg', pitch: '-14deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-4', position: { yaw: '82deg', pitch: '-14deg' }, arrivalYaw: 0.2 },
    ],
  },
  {
    id: 'gaia-17',
    name: 'Robótica y Cuerpo Humano',
    description:
      'Zona de innovación biomédica y mecatrónica con brazos robóticos, perro robot cuadrúpedo y holograma anatómico interactivo.',
    products: [],
    points: [
      {
        label: 'Estación de Robótica',
        description: 'Dos brazos robóticos articulados acompañan al perro robot sobre la plataforma de demostración.',
        position: { yaw: '-4deg', pitch: '2deg' },
      },
      {
        label: 'Holograma del Cuerpo Humano',
        description: 'Proyección anatómica a escala real con panel táctil para explorar sistemas del organismo.',
        position: { yaw: '38deg', pitch: '4deg' },
      },
    ],
    links: [
      { nodeId: 'gaia-15', position: { yaw: '175deg', pitch: '-22deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-16', position: { yaw: '112deg', pitch: '-15deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-18', position: { yaw: '-95deg', pitch: '-16deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-20', position: { yaw: '-158deg', pitch: '-14deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-4', position: { yaw: '145deg', pitch: '-14deg' }, arrivalYaw: 0.2 },
    ],
  },
  {
    id: 'gaia-18',
    name: 'Santuario de Meditación',
    description:
      'Espacio sereno enmarcado por un gran óculo hacia las montañas al amanecer, diseñado para experiencias inmersivas de respiración y calma.',
    videoPanorama: true,
    products: [],
    points: [
      {
        label: 'Horizonte de montaña',
        description: 'Ventanal panorámico ovalado con vista abierta a los valles y cordilleras al alba.',
        position: { yaw: '0deg', pitch: '6deg' },
      },
    ],
    links: [
      { nodeId: 'gaia-15', position: { yaw: '176deg', pitch: '-18deg' }, arrivalYaw: 0.8 },
      { nodeId: 'gaia-17', position: { yaw: '138deg', pitch: '-15deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-20', position: { yaw: '-140deg', pitch: '-15deg' }, arrivalYaw: 0 },
    ],
  },
  {
    id: 'gaia-20',
    name: 'Avatares y Arquitectura',
    description:
      'Galería luminosa junto al jardín tropical dedicada a la maqueta arquitectónica de Gaia World y a la interacción con avatares holográficos.',
    products: [],
    points: [
      {
        label: 'Avatares holográficos',
        description: 'Tres guías digitales a escala real sobre pedestales luminosos listos para interactuar.',
        position: { yaw: '50deg', pitch: '0deg' },
      },
      {
        label: 'Estación Edificio',
        description: 'Consola curva y pantalla interactiva dedicadas al diseño arquitectónico del complejo.',
        position: { yaw: '-14deg', pitch: '-4deg' },
      },
    ],
    links: [
      { nodeId: 'gaia-15', position: { yaw: '-132deg', pitch: '-24deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-16', position: { yaw: '-152deg', pitch: '-14deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-17', position: { yaw: '176deg', pitch: '-14deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-18', position: { yaw: '140deg', pitch: '-14deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-4', position: { yaw: '-95deg', pitch: '-14deg' }, arrivalYaw: 0.2 },
    ],
  },
];
