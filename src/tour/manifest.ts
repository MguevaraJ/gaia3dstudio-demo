export type SceneId = string;

export type ExperienceId = 'gaia' | 'universal';

export interface TileLevel {
  width: number;
  cols: number;
  rows: number;
}

export type SceneLink = {
  nodeId: SceneId;
  position: { yaw: string; pitch: string };
  arrivalYaw: number;
  categoryLabel?: string;
};

export type PointQuizQuestion = {
  question: string;
  options: [string, string, string];
  correctIndex: 0 | 1 | 2;
};

export type ScenePoint = {
  label: string;
  description: string;
  position: { yaw: string; pitch: string };
  curiosity?: boolean;
  trivia?: boolean;
  posterLabel?: boolean;
  screenId?: string;
  audioSrc?: string;
  videoSrc?: string;
  quiz?: [PointQuizQuestion, PointQuizQuestion];
};

export type SceneProduct = ScenePoint & {
  material: string;
  model: 'lamp' | 'planter' | 'pendant' | 'parasol' | 'sculpture' | 'sign';
  zoom: number;
  price: number;
};

export const SELF_CHECKOUT_KIOSK = {
  sceneId: 'punto-2' as SceneId,
  label: 'Autopago Gaia',
  position: { yaw: '-36deg', pitch: '-10deg' },
  focusPosition: { yaw: '-36deg', pitch: '2.5deg' },
  focusZoom: 54,
  mobileFocusZoom: 46,
  taxRate: 0.16,
} as const;

export const PRESENTATION_PEDESTAL = {
  sceneId: 'punto-3' as SceneId,
  label: 'Presentación Gaia',
  position: { yaw: '38deg', pitch: '-10deg' },
  focusPosition: { yaw: '38deg', pitch: '1.5deg' },
  focusZoom: 56,
  mobileFocusZoom: 46,
} as const;

export type Scene = {
  id: SceneId;
  name: string;
  description: string;
  points: ScenePoint[];
  products: SceneProduct[];
  links: SceneLink[];
};

export interface SceneCategory {
  id: string;
  name: string;
  sceneIds: SceneId[];
  audioSrc?: string;
}

export interface PresenterVideoConfig {
  sceneId: SceneId;
  src: string;
  position: { yaw: string; pitch: string };
  distance: number;
  height: number;
  floorY: number;
  aspectRatio: number;
}

export interface ExperienceConfig {
  id: ExperienceId;
  name: string;
  brandText: string;
  brandSubtext: string;
  agentName: string;
  avatar: 'heart' | 'universal-u';
  tabletTitle: string;
  tabletSubtitle: string;
  scenes: [Scene, ...Scene[]];
  categories?: SceneCategory[];
  tileLevels: TileLevel[];
  homeView: { yaw: number; pitch: number; zoom: number };
  enableGaiaExtras: boolean;
  presenterVideo?: PresenterVideoConfig;
}

export const scenes: [Scene, ...Scene[]] = [
  {
    id: 'portico',
    name: 'Pórtico',
    description: 'El arco de entrada lleva el letrero de Gaia World y una línea turquesa. Al cruzarlo comienza el Paseo central.',
    products: [
      {
        label: 'Farola del Pórtico',
        description: 'Luminaria vertical de luz cálida y poste esbelto junto al arco de entrada.',
        material: 'Metal con acabado bronce y difusor opalino',
        position: { yaw: '64deg', pitch: '-9deg' },
        model: 'lamp',
        zoom: 68,
        price: 185,
      },
      {
        label: 'Jardinera de entrada',
        description: 'Borde curvo de piedra con flores y vegetación ornamental en el acceso.',
        material: 'Piedra clara y vegetación ornamental',
        position: { yaw: '92deg', pitch: '-16deg' },
        model: 'planter',
        zoom: 56,
        price: 140,
      },
    ],
    points: [
      {
        label: 'Arco de entrada',
        description: 'Una línea turquesa recorre el arco bajo el letrero de Gaia World.',
        position: { yaw: '0deg', pitch: '17deg' },
        quiz: [
          {
            question: '¿Qué función arquitectónica cumple principalmente un arco de entrada?',
            options: [
              'Distribuir el peso hacia los pilares laterales',
              'Almacenar agua de lluvia en su interior',
              'Bloquear el paso de la luz solar',
            ],
            correctIndex: 0,
          },
          {
            question: '¿Qué detalle visual distingue al arco principal de Gaia World?',
            options: [
              'Una columna de ladrillo rojo',
              'Una línea luminosa de color turquesa',
              'Un reloj solar de bronce',
            ],
            correctIndex: 1,
          },
        ],
      },
      {
        label: 'Jardines de entrada',
        description: 'Palmeras y flores rosadas bordean el camino de entrada.',
        position: { yaw: '82deg', pitch: '-10deg' },
        quiz: [
          {
            question: '¿Por qué las palmeras se adaptan bien a climas soleados y ventosos?',
            options: [
              'Sus troncos flexibles y hojas divididas dejan pasar el viento',
              'No necesitan agua ni luz solar para crecer',
              'Pierden todas sus hojas durante el verano',
            ],
            correctIndex: 0,
          },
          {
            question: '¿Qué beneficio aporta la vegetación a los senderos peatonales?',
            options: [
              'Aumenta la temperatura del pavimento',
              'Regula el microclima y guía el recorrido visual',
              'Impide la polinización natural',
            ],
            correctIndex: 1,
          },
        ],
      },
      {
        label: 'Pabellón acristalado',
        description: 'Tras las palmeras se ve la fachada curva de vidrio del pabellón.',
        position: { yaw: '-83deg', pitch: '7deg' },
      },
    ],
    links: [{ nodeId: 'punto-2', position: { yaw: '0deg', pitch: '-32deg' }, arrivalYaw: 0 }],
  },
  {
    id: 'punto-2',
    name: 'Paseo central',
    description: 'El sendero pasa entre jardines y conduce a la fuente de la plaza. A un lado se alza una cúpula de cristal.',
    products: [
      {
        label: 'Lámpara globo',
        description: 'Esfera luminosa suspendida dentro del escaparate acristalado del paseo.',
        material: 'Vidrio opalino y latón',
        position: { yaw: '-106deg', pitch: '-4deg' },
        model: 'pendant',
        zoom: 82,
        price: 120,
      },
      {
        label: 'Sombrilla de terraza',
        description: 'Cubierta octogonal de mástil central que da sombra junto al estanque.',
        material: 'Lona color arena y madera',
        position: { yaw: '107deg', pitch: '-11deg' },
        model: 'parasol',
        zoom: 69,
        price: 210,
      },
    ],
    points: [
      {
        label: 'Cúpula de cristal',
        description: 'La estructura de cristal se curva sobre la ladera ajardinada.',
        position: { yaw: '-60deg', pitch: '28deg' },
        quiz: [
          {
            question: '¿Cómo ayuda una cúpula de cristal al cultivo de plantas en su interior?',
            options: [
              'Genera un efecto invernadero que conserva el calor y la luz',
              'Impide por completo la entrada de radiación solar',
              'Enfría el suelo por debajo de cero grados',
            ],
            correctIndex: 0,
          },
          {
            question: '¿Por qué las formas curvas o geodésicas son frecuentes en las cúpulas?',
            options: [
              'Porque requieren columnas en el centro del salón',
              'Porque reparten las cargas de forma uniforme sin apoyos internos',
              'Porque son opacas a la luz natural',
            ],
            correctIndex: 1,
          },
        ],
      },
      {
        label: 'Cascada',
        description: 'El agua cae por las rocas debajo de la cúpula de cristal.',
        position: { yaw: '-69deg', pitch: '12deg' },
        quiz: [
          {
            question: '¿Qué transformación de energía ocurre cuando el agua cae por la cascada?',
            options: [
              'La energía potencial gravitatoria pasa a energía cinética',
              'La energía térmica desaparece por completo',
              'El agua pierde su masa al descender',
            ],
            correctIndex: 0,
          },
          {
            question: '¿Qué efecto ambiental produce el agua en movimiento cerca de los jardines?',
            options: [
              'Seca el aire circundante',
              'Oxigena el agua y refresca el entorno por evaporación',
              'Elimina la humedad del suelo',
            ],
            correctIndex: 1,
          },
        ],
      },
      {
        label: 'Fuente de la plaza',
        description: 'Al final del paseo, la fuente enmarca una escultura dorada.',
        position: { yaw: '0deg', pitch: '-4deg' },
      },
      {
        label: 'Estanque',
        description: 'El agua turquesa queda junto al sendero y los jardines.',
        position: { yaw: '90deg', pitch: '-8deg' },
      },
      {
        label: 'Montaña rusa',
        description: 'Los rieles suben y bajan por encima de los árboles.',
        position: { yaw: '86deg', pitch: '27deg' },
      },
    ],
    links: [
      { nodeId: 'portico', position: { yaw: '180deg', pitch: '-30deg' }, arrivalYaw: Math.PI },
      { nodeId: 'punto-3', position: { yaw: '0deg', pitch: '-30deg' }, arrivalYaw: 0 },
    ],
  },
  {
    id: 'punto-3',
    name: 'Plaza Gaia',
    description: 'Una escultura dorada se alza sobre la fuente circular, rodeada de jardines y pabellones.',
    products: [
      {
        label: 'Escultura de anillos',
        description: 'Anillos metálicos entrelazados que se alzan sobre el pedestal de la fuente.',
        material: 'Metal con acabado dorado y base de piedra',
        position: { yaw: '0deg', pitch: '15deg' },
        model: 'sculpture',
        zoom: 47,
        price: 340,
      },
      {
        label: 'Rótulo Gaia 5D Studio',
        description: 'Placa curva con letras retroiluminadas integrada en el borde de la fuente.',
        material: 'Metal con acabado bronce y letras retroiluminadas',
        position: { yaw: '0deg', pitch: '-17deg' },
        model: 'sign',
        zoom: 53,
        price: 260,
      },
    ],
    points: [
      {
        label: 'Escultura dorada',
        description: 'Varios anillos dorados se entrelazan sobre la fuente.',
        position: { yaw: '0deg', pitch: '15deg' },
        quiz: [
          {
            question: '¿Qué representan geométricamente los anillos entrelazados de la escultura?',
            options: [
              'Ciclos continuos y conexión entre los elementos naturales',
              'Polígonos planos de cuatro lados',
              'Líneas rectas paralelas sin intersección',
            ],
            correctIndex: 0,
          },
          {
            question: '¿Por qué se emplean acabados metálicos dorados en esculturas al aire libre?',
            options: [
              'Para absorber toda la luz sin reflejarla',
              'Para reflejar la luz solar y resistir la intemperie',
              'Para que se disuelvan con el agua de la fuente',
            ],
            correctIndex: 1,
          },
        ],
      },
      {
        label: 'Fuente circular',
        description: 'Los chorros de agua rodean la base de la escultura.',
        position: { yaw: '-22deg', pitch: '-9deg' },
        quiz: [
          {
            question: '¿Cómo funcionan los chorros verticales de una fuente ornamental?',
            options: [
              'Impulsando el agua a presión mediante un sistema de bombeo en circuito cerrado',
              'Evaporando el agua mediante fuego subterráneo',
              'Sin utilizar presión ni movimiento mecánico',
            ],
            correctIndex: 0,
          },
          {
            question: '¿Por qué las fuentes de las plazas suelen reutilizar su propia agua?',
            options: [
              'Para desperdiciar más recursos hídricos',
              'Para conservar el agua recirculándola y filtrándola continuamente',
              'Para evitar que el agua se mueva',
            ],
            correctIndex: 1,
          },
        ],
      },
      {
        label: 'Cascada',
        description: 'El agua desciende en varios niveles entre rocas y vegetación.',
        position: { yaw: '-70deg', pitch: '9deg' },
      },
      {
        label: 'Pabellón de techo curvo',
        description: 'Una franja de luz sigue la curva del techo del pabellón.',
        position: { yaw: '60deg', pitch: '18deg' },
      },
      {
        label: 'Estanque',
        description: 'Una cubierta ondulada se distingue sobre el agua del estanque.',
        position: { yaw: '140deg', pitch: '-7deg' },
      },
    ],
    links: [{ nodeId: 'punto-2', position: { yaw: '180deg', pitch: '-30deg' }, arrivalYaw: Math.PI }],
  },
];

export const tileLevels: TileLevel[] = [
  { width: 3072, cols: 4, rows: 2 },
  { width: 6144, cols: 8, rows: 4 },
  { width: 12288, cols: 16, rows: 8 },
];

export const homeView = { yaw: 0, pitch: 0, zoom: 30 };

export const gaiaExperience: ExperienceConfig = {
  id: 'gaia',
  name: 'Gaia World',
  brandText: 'GAIA',
  brandSubtext: 'WORLD',
  agentName: 'Gaia',
  avatar: 'heart',
  tabletTitle: 'GAIA PAD',
  tabletSubtitle: 'ASISTENTE DE CAMPO',
  scenes,
  tileLevels,
  homeView,
  enableGaiaExtras: true,
};
