import type { Scene, SceneCategory } from './manifest';
import { coffeeOriginPoints } from './coffee-origin-points';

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
    sceneIds: ['gaia-8', 'gaia-9', 'gaia-10', 'gaia-11'],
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
      { nodeId: 'gaia-9', position: { yaw: '100deg', pitch: '-34deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-8', position: { yaw: '158deg', pitch: '-22deg' }, arrivalYaw: 0 },
    ],
  },
  {
    id: 'gaia-5',
    name: 'Tienda de Café',
    description:
      'Boutique interior dedicada al café de origen, con estanterías curvas de madera, barra de degustación y salida directa al cafetal.',
    products: [],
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
    products: [],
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
      { nodeId: 'gaia-9', position: { yaw: '76deg', pitch: '-22deg' }, arrivalYaw: 0 },
      { nodeId: 'gaia-10', position: { yaw: '108deg', pitch: '-32deg' }, arrivalYaw: 0 },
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
];
