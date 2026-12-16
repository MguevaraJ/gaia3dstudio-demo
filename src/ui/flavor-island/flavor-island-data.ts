import type { SceneId } from '../../tour/manifest';
import type { SphericalCorners, SphericalPoint } from '../../viewer/surface-quad';

export const FLAVOR_ISLAND_SCENE_ID: SceneId = 'gaia-14';
export const FLAVOR_VOICE_BASE = '/audios/gaia/flavor-island-voices';
export const FLAVOR_MOSAIC_URL = '/images/flavor-island/platos.webp';
export const FLAVOR_CANELAZO_URL = '/images/flavor-island/canelazo.webp';
export const FLAVOR_TEXTURES_URL = '/images/flavor-island/texturas.webp';
export const FLAVOR_DRINKS_ATLAS_URL = '/images/flavor-island/bebidas.webp';

export type CountryId = 'colombia' | 'italia' | 'japon' | 'mexico' | 'peru';
export type RecipeKind = 'dish' | 'drink';
export type DishPartKey =
  | 'corn' | 'cheese' | 'red' | 'avo'
  | 'dough' | 'sauce' | 'mozza' | 'basil'
  | 'rice' | 'salmon' | 'onion' | 'seeds'
  | 'torta' | 'beans'
  | 'potato' | 'chicken' | 'olive';

export interface RecipeStep {
  ingredient: string;
  amount: string;
  clue: string;
  action: string;
  tone: string;
  partKey?: DishPartKey;
  /** Tile index (0..15) inside texturas.webp (4x4 macro food texture atlas) */
  textureTile?: number;
  /** Row index (0..4) inside bebidas.webp (5 horizontal liquid strips) */
  drinkStrip?: number;
  /** Optional custom image URL */
  imageUrl?: string;
}

export interface DishRecipe {
  name: string;
  shortLabel: string;
  origin: string;
  minutes: number;
  summary: string;
  allergens: string;
  mosaicIndex: number;
  steps: RecipeStep[];
}

export interface DrinkRecipe {
  name: string;
  shortLabel: string;
  origin: string;
  summary: string;
  finishNote: string;
  mosaicIndex: number | null;
  imageUrl?: string;
  liquidTone: string;
  volumes: number[];
  steps: RecipeStep[];
}

export interface FlavorCountry {
  id: CountryId;
  index: number;
  name: string;
  flagColors: [string, string, string];
  accent: string;
  dishCallout: SphericalPoint;
  drinkCallout: SphericalPoint;
  dish: DishRecipe;
  drink: DrinkRecipe;
}

export const MESON_FOCUS = {
  yaw: '0deg',
  pitch: '-24deg',
  zoom: 46,
};

/** 3D dish/drink resting on the central stone countertop */
export const MESON_STAGE_ANCHOR: SphericalPoint = {
  yawDeg: 0,
  pitchDeg: -18.5,
};

/** Embedded screen covering the green mosaic and the brown bottom trim */
export const MESON_FRONT_CORNERS: SphericalCorners = {
  tl: { yawDeg: -34.0, pitchDeg: -22.4 },
  tr: { yawDeg: 34.0, pitchDeg: -22.4 },
  br: { yawDeg: 34.0, pitchDeg: -38.0 },
  bl: { yawDeg: -34.0, pitchDeg: -38.0 },
};

export const FLAVOR_COUNTRIES: readonly FlavorCountry[] = [
  {
    id: 'colombia',
    index: 0,
    name: 'Colombia',
    flagColors: ['#f3c44d', '#2b5ea8', '#c83e3b'],
    accent: '#f0c36a',
    dishCallout: { yawDeg: -123.5, pitchDeg: -11.8 },
    drinkCallout: { yawDeg: 68.5, pitchDeg: -12.0 },
    dish: {
      name: 'Arepa de la casa',
      shortLabel: 'Arepa',
      origin: 'Quindío',
      minutes: 12,
      summary: 'Maíz dorado crujiente por fuera, servido con queso campesino, hogao y abanico de aguacate.',
      allergens: 'Leche',
      mosaicIndex: 0,
      steps: [
        {
          ingredient: 'Arepa de maíz',
          amount: '1 unidad',
          clue: 'Busca la base redonda hecha con un cereal amarillo.',
          action: 'Dora la arepa por ambos lados hasta que quede crujiente.',
          tone: '#e5b347',
          partKey: 'corn',
          textureTile: 0,
        },
        {
          ingredient: 'Queso campesino',
          amount: '40 g',
          clue: 'Es blanco, suave y se elabora con leche.',
          action: 'Pon el queso sobre la arepa caliente para que se ablande.',
          tone: '#f5efe0',
          partKey: 'cheese',
          textureTile: 1,
        },
        {
          ingredient: 'Hogao',
          amount: '2 cdas.',
          clue: '¿Qué salsa colombiana se prepara con tomate y cebolla?',
          action: 'Extiende el sofrito de tomate y cebolla por el centro.',
          tone: '#c94f35',
          partKey: 'red',
          textureTile: 2,
        },
        {
          ingredient: 'Aguacate',
          amount: '¼ unidad',
          clue: 'Nos falta el fruto verde y cremoso.',
          action: 'Termina con tres láminas frescas en forma de abanico.',
          tone: '#6ea44b',
          partKey: 'avo',
          textureTile: 3,
        },
      ],
    },
    drink: {
      name: 'Canelazo colombiano',
      shortLabel: 'Canelazo',
      origin: 'Bogotá',
      summary: 'Versión sin alcohol con panela, canela en rama y un toque cítrico de limón.',
      finishNote: 'Acerca la taza y siente el aroma de la canela mientras está caliente.',
      mosaicIndex: null,
      imageUrl: FLAVOR_CANELAZO_URL,
      liquidTone: '#b85c24',
      volumes: [0.76, 0.83, 0.87, 0.89],
      steps: [
        {
          ingredient: 'Agua caliente',
          amount: '180 ml',
          clue: 'Primero, ¿qué necesitamos para disolver la panela?',
          action: 'Vierte el agua caliente en la taza.',
          tone: '#a9d3df',
        },
        {
          ingredient: 'Panela rallada',
          amount: '2 cdtas.',
          clue: 'Busca el ingrediente dulce que viene de la caña.',
          action: 'Agrega la panela rallada y revuelve hasta disolver.',
          tone: '#b36226',
          drinkStrip: 0,
        },
        {
          ingredient: 'Canela en rama',
          amount: '2 ramitas',
          clue: 'Añade la especia que le da su nombre y aroma.',
          action: 'Deja que las ramas suelten su aroma cinco minutos.',
          tone: '#8b4722',
          imageUrl: FLAVOR_CANELAZO_URL,
        },
        {
          ingredient: 'Limón',
          amount: '1 cdta. + rodaja',
          clue: 'Para equilibrar el dulzor, nos falta un cítrico.',
          action: 'Agrega el jugo de limón y decora con una rodaja.',
          tone: '#c8d64a',
          drinkStrip: 1,
        },
      ],
    },
  },
  {
    id: 'italia',
    index: 1,
    name: 'Italia',
    flagColors: ['#2d8a56', '#f4f1ea', '#c8423c'],
    accent: '#e38768',
    dishCallout: { yawDeg: -90.5, pitchDeg: -13.2 },
    drinkCallout: { yawDeg: 78.5, pitchDeg: -12.8 },
    dish: {
      name: 'Pizza margarita',
      shortLabel: 'Pizza',
      origin: 'Nápoles',
      minutes: 18,
      summary: 'Sencillez napolitana donde destacan el borde tostado, el tomate triturado y la albahaca fresca.',
      allergens: 'Trigo y leche',
      mosaicIndex: 1,
      steps: [
        {
          ingredient: 'Masa de pizza',
          amount: '1 base',
          clue: 'Empezamos con una base elástica de harina de trigo.',
          action: 'Estira la masa y deja el borde un poco más grueso.',
          tone: '#e2c590',
          partKey: 'dough',
          textureTile: 4,
        },
        {
          ingredient: 'Tomate triturado',
          amount: '3 cdas.',
          clue: 'Busca la salsa roja que va sobre la masa.',
          action: 'Esparce el tomate en espiral sin cubrir el borde.',
          tone: '#c43b2b',
          partKey: 'sauce',
          textureTile: 5,
        },
        {
          ingredient: 'Mozzarella',
          amount: '70 g',
          clue: 'Este queso italiano se funde con el calor del horno.',
          action: 'Reparte el queso y hornea hasta dorar el borde.',
          tone: '#f7f3e6',
          partKey: 'mozza',
          textureTile: 6,
        },
        {
          ingredient: 'Albahaca',
          amount: '5 hojas',
          clue: 'Termina con una hierba verde y aromática.',
          action: 'Agrega las hojas frescas al salir del horno.',
          tone: '#438849',
          partKey: 'basil',
          textureTile: 7,
        },
      ],
    },
    drink: {
      name: 'Limonata de albahaca',
      shortLabel: 'Limonata',
      origin: 'Sicilia',
      summary: 'Limón fresco, burbujas vivas y el perfume mediterráneo de la albahaca.',
      finishNote: 'Al acercar el vaso, lo primero que notarás es el aroma de la albahaca.',
      mosaicIndex: 6,
      liquidTone: '#dfc654',
      volumes: [0.17, 0.26, 0.42, 0.88, 0.88],
      steps: [
        {
          ingredient: 'Jugo de limón',
          amount: '40 ml',
          clue: 'Empieza con el jugo del cítrico amarillo.',
          action: 'Vierte el jugo de limón en el vaso.',
          tone: '#e7d256',
          drinkStrip: 1,
        },
        {
          ingredient: 'Almíbar',
          amount: '20 ml',
          clue: 'Suaviza la acidez con un jarabe ligero de azúcar.',
          action: 'Añade el almíbar y mezcla con el limón.',
          tone: '#e9dec0',
        },
        {
          ingredient: 'Hielo',
          amount: '4 cubos',
          clue: 'Enfría la base con los cubos transparentes.',
          action: 'Agrega cuatro cubos de hielo.',
          tone: '#cbe6ea',
        },
        {
          ingredient: 'Agua con gas',
          amount: '140 ml',
          clue: 'Ahora busca el ingrediente que aporta burbujas.',
          action: 'Vierte el agua con gas poco a poco.',
          tone: '#b8e2e6',
          drinkStrip: 1,
        },
        {
          ingredient: 'Albahaca fresca',
          amount: '3 hojas',
          clue: 'Es la misma hierba aromática de la pizza margarita.',
          action: 'Perfuma la limonada con las hojas de albahaca.',
          tone: '#49934f',
          textureTile: 7,
        },
      ],
    },
  },
  {
    id: 'japon',
    index: 2,
    name: 'Japón',
    flagColors: ['#f4f1ea', '#c9383c', '#f4f1ea'],
    accent: '#ef9a75',
    dishCallout: { yawDeg: -102.5, pitchDeg: -13.6 },
    drinkCallout: { yawDeg: 90.5, pitchDeg: -13.4 },
    dish: {
      name: 'Nigiri de salmón',
      shortLabel: 'Nigiri',
      origin: 'Tokio',
      minutes: 15,
      summary: 'Arroz avinagrado moldeado a mano, coronado con lámina de salmón, cebollín y sésamo negro.',
      allergens: 'Pescado y sésamo',
      mosaicIndex: 2,
      steps: [
        {
          ingredient: 'Arroz de sushi',
          amount: '30 g',
          clue: 'Busca el cereal avinagrado que sostiene el nigiri.',
          action: 'Forma un óvalo de arroz sin apretarlo demasiado.',
          tone: '#f2efe6',
          partKey: 'rice',
          textureTile: 8,
        },
        {
          ingredient: 'Salmón',
          amount: '1 lámina',
          clue: 'Ahora elige la pieza de pescado fresco.',
          action: 'Apoya la lámina de salmón sobre el arroz.',
          tone: '#ee7f54',
          partKey: 'salmon',
          textureTile: 9,
        },
        {
          ingredient: 'Cebollín',
          amount: '3 tiras',
          clue: 'Busca el ingrediente verde de la familia de la cebolla.',
          action: 'Corta tiras finas y agrúpalas en el centro.',
          tone: '#60a64b',
          partKey: 'onion',
          textureTile: 7,
        },
        {
          ingredient: 'Sésamo negro',
          amount: '1 pizca',
          clue: 'Son semillas oscuras de sabor tostado.',
          action: 'Termina con unas semillas para dar contraste.',
          tone: '#383635',
          partKey: 'seeds',
        },
      ],
    },
    drink: {
      name: 'Matcha con leche',
      shortLabel: 'Matcha',
      origin: 'Kioto',
      summary: 'Té verde japonés batido con delicadeza, servido con hielo y leche fría.',
      finishNote: 'El verde intenso se vuelve aterciopelado al unirse con la leche.',
      mosaicIndex: 7,
      liquidTone: '#6fa24f',
      volumes: [0.065, 0.26, 0.44, 0.87],
      steps: [
        {
          ingredient: 'Té matcha',
          amount: '1 cdta.',
          clue: 'Busca el polvo verde de hojas de té molidas.',
          action: 'Tamiza el té matcha en el cuenco.',
          tone: '#5e963d',
          drinkStrip: 2,
        },
        {
          ingredient: 'Agua tibia',
          amount: '40 ml',
          clue: 'Elige el líquido tibio para batir el té sin grumos.',
          action: 'Bate el té con el agua tibia hasta espumar.',
          tone: '#a6c68a',
        },
        {
          ingredient: 'Hielo',
          amount: '4 cubos',
          clue: 'Vamos a enfriar el té batido con unos cubos.',
          action: 'Agrega el hielo al vaso.',
          tone: '#cbe6ea',
        },
        {
          ingredient: 'Leche fría',
          amount: '150 ml',
          clue: 'Termina con el ingrediente blanco que suaviza el sabor.',
          action: 'Vierte la leche fría y mezcla suavemente.',
          tone: '#f4efe2',
          drinkStrip: 3,
        },
      ],
    },
  },
  {
    id: 'mexico',
    index: 3,
    name: 'México',
    flagColors: ['#2a7f4e', '#f4f1ea', '#c43a3a'],
    accent: '#d97b54',
    dishCallout: { yawDeg: -68.5, pitchDeg: -12.0 },
    drinkCallout: { yawDeg: 102.5, pitchDeg: -13.2 },
    dish: {
      name: 'Tostada de frijol',
      shortLabel: 'Tostada',
      origin: 'Oaxaca',
      minutes: 11,
      summary: 'Tres texturas en un bocado: tortilla crujiente de maíz, frijoles negros suaves y pico de gallo.',
      allergens: 'Maíz',
      mosaicIndex: 3,
      steps: [
        {
          ingredient: 'Tostada de maíz',
          amount: '1 unidad',
          clue: 'Necesitas la pieza dorada que cruje.',
          action: 'Usa una tortilla de maíz tostada como base.',
          tone: '#deb155',
          partKey: 'torta',
          textureTile: 10,
        },
        {
          ingredient: 'Frijoles negros',
          amount: '3 cdas.',
          clue: 'Busca la legumbre oscura y cremosa.',
          action: 'Extiende una capa fina de frijoles machacados.',
          tone: '#4e3b38',
          partKey: 'beans',
          textureTile: 11,
        },
        {
          ingredient: 'Pico de gallo',
          amount: '2 cdas.',
          clue: 'Es una salsa fresca de tomate, cebolla y limón.',
          action: 'Distribuye la mezcla fresca por toda la superficie.',
          tone: '#cf4c3a',
          partKey: 'red',
          textureTile: 15,
        },
        {
          ingredient: 'Aguacate',
          amount: '¼ unidad',
          clue: 'Es verde, suave y tiene una semilla grande.',
          action: 'Corona la tostada con láminas de aguacate.',
          tone: '#6ea44b',
          partKey: 'avo',
          textureTile: 3,
        },
      ],
    },
    drink: {
      name: 'Horchata de arroz',
      shortLabel: 'Horchata',
      origin: 'Oaxaca',
      summary: 'Arroz colado, vainilla aromática y canela en una bebida fría y cremosa.',
      finishNote: 'La vainilla y la canela se sienten en cada sorbo frío y sedoso.',
      mosaicIndex: 5,
      liquidTone: '#dfd2bc',
      volumes: [0.62, 0.67, 0.73, 0.87, 0.87],
      steps: [
        {
          ingredient: 'Base de arroz',
          amount: '180 ml',
          clue: 'Busca la mezcla blanca de arroz licuado y colado.',
          action: 'Vierte la base de arroz en el vaso.',
          tone: '#efe6d5',
          drinkStrip: 3,
        },
        {
          ingredient: 'Vainilla',
          amount: '½ cdta.',
          clue: 'Añade el extracto aromático que viene de una vaina.',
          action: 'Perfuma la mezcla con la vainilla.',
          tone: '#b68952',
          drinkStrip: 0,
        },
        {
          ingredient: 'Almíbar',
          amount: '15 ml',
          clue: 'Es el momento de endulzarla con un jarabe ligero.',
          action: 'Agrega el almíbar y revuelve.',
          tone: '#e9dec0',
        },
        {
          ingredient: 'Hielo',
          amount: '4 cubos',
          clue: 'Vamos a enfriar la horchata con unos cubos.',
          action: 'Agrega el hielo al vaso.',
          tone: '#cbe6ea',
        },
        {
          ingredient: 'Canela molida',
          amount: '1 pizca',
          clue: 'Nos queda la especia café para espolvorear al final.',
          action: 'Espolvorea la canela sobre la superficie.',
          tone: '#9d623b',
        },
      ],
    },
  },
  {
    id: 'peru',
    index: 4,
    name: 'Perú',
    flagColors: ['#c83b3b', '#f4f1ea', '#c83b3b'],
    accent: '#e8c45e',
    dishCallout: { yawDeg: -114.5, pitchDeg: -12.6 },
    drinkCallout: { yawDeg: 114.5, pitchDeg: -12.8 },
    dish: {
      name: 'Causa limeña',
      shortLabel: 'Causa',
      origin: 'Lima',
      minutes: 16,
      summary: 'Capas frías de papa amarilla con limón y ají, rellenas de palta y pollo, coronadas con aceituna.',
      allergens: 'Huevo en la mayonesa',
      mosaicIndex: 4,
      steps: [
        {
          ingredient: 'Papa amarilla',
          amount: '90 g',
          clue: 'Empieza con el tubérculo amarillo sazonado con limón.',
          action: 'Coloca en el molde la primera capa de puré.',
          tone: '#ebc448',
          partKey: 'potato',
          textureTile: 12,
        },
        {
          ingredient: 'Palta',
          amount: '¼ unidad',
          clue: 'Cubre con láminas del fruto verde y cremoso.',
          action: 'Distribuye la palta en una capa uniforme.',
          tone: '#6ea44b',
          partKey: 'avo',
          textureTile: 3,
        },
        {
          ingredient: 'Pollo desmechado',
          amount: '50 g',
          clue: 'Busca el relleno suave de carne blanca.',
          action: 'Añade el pollo desmechado sobre la palta.',
          tone: '#e6dcc5',
          partKey: 'chicken',
          textureTile: 13,
        },
        {
          ingredient: 'Puré de cierre',
          amount: '90 g',
          clue: 'Repite la capa amarilla antes de decorar.',
          action: 'Sella con el resto del puré de papa.',
          tone: '#f2ce56',
          partKey: 'potato',
          textureTile: 12,
        },
        {
          ingredient: 'Aceituna negra',
          amount: '1 unidad',
          clue: 'Es el fruto pequeño y oscuro del olivo.',
          action: 'Decora el centro con una aceituna negra.',
          tone: '#3a2d36',
          partKey: 'olive',
        },
      ],
    },
    drink: {
      name: 'Chicha morada',
      shortLabel: 'Chicha',
      origin: 'Lima',
      summary: 'Infusión fría de maíz morado, jugo de piña y limón sobre un fondo de especias.',
      finishNote: 'La piña aporta dulzor y el limón deja un final vibrante y fresco.',
      mosaicIndex: 8,
      liquidTone: '#7d2248',
      volumes: [0.56, 0.7, 0.78, 0.89],
      steps: [
        {
          ingredient: 'Maíz morado',
          amount: '160 ml',
          clue: 'Primero, busca la infusión violeta de maíz con especias.',
          action: 'Sirve la infusión fría de maíz morado.',
          tone: '#6c1b3e',
          drinkStrip: 4,
        },
        {
          ingredient: 'Jugo de piña',
          amount: '40 ml',
          clue: 'Agrega el jugo de la fruta tropical de pulpa amarilla.',
          action: 'Añade el jugo de piña al vaso.',
          tone: '#e6be4c',
          drinkStrip: 1,
        },
        {
          ingredient: 'Limón',
          amount: '1 cda.',
          clue: 'Para equilibrar el dulzor de la piña, busca el cítrico.',
          action: 'Exprime el limón y mezcla suavemente.',
          tone: '#c6d64e',
        },
        {
          ingredient: 'Hielo',
          amount: '4 cubos',
          clue: 'Por último, enfría la bebida con unos cubos.',
          action: 'Agrega el hielo para servir bien fría.',
          tone: '#cbe6ea',
        },
      ],
    },
  },
];

export const PAIRING_NOTES: readonly (readonly string[])[] = [
  [
    'La panela del canelazo contrasta con el queso salado de la arepa. La canela resalta las notas tostadas del maíz dorado.',
    'Las burbujas y la acidez del limón aligeran cada bocado de queso y aguacate. La albahaca acompaña al tomate del hogao.',
    'La leche suaviza el amargor del té. Su sabor vegetal combina con el aguacate y deja que se note el dulzor del maíz.',
    'La textura cremosa de la horchata prolonga la del aguacate. La canela y el arroz dulce contrastan con el queso salado.',
    'La arepa y la chicha muestran dos caras del maíz: una tostada y salada, la otra frutal y refrescante tras el queso.',
  ],
  [
    'Prueba el borde dorado de la pizza con un sorbo de canelazo. La canela acompaña la masa tostada y el limón refresca tras el queso.',
    'La albahaca une la pizza y la limonada. Entre bocados, el limón y las burbujas refrescan el paladar después de la mozzarella.',
    'El té verde y la albahaca comparten un aroma vegetal. La leche redondea la acidez del tomate y acompaña la mozzarella.',
    'El arroz dulce contrasta con el tomate y la canela recuerda las notas tostadas de la masa. Una combinación intensa y cremosa.',
    'La piña de la chicha realza el lado dulce del tomate. El limón aporta frescura después de cada bocado de queso fundido.',
  ],
  [
    'El limón del canelazo le va bien al salmón. Como la canela es intensa, disfruta primero el nigiri y deja la bebida para el final.',
    'La acidez del limón realza el salmón y las burbujas equilibran su textura. La albahaca añade una nota fresca al cebollín.',
    'El sabor vegetal del té acompaña el cebollín. La leche suaviza el amargor y deja una textura sedosa que recuerda al salmón.',
    'El arroz es el punto en común: avinagrado en el nigiri y dulce en la horchata. Prueba un sorbo al final para equilibrar la canela.',
    'La piña y el limón contrastan con la untuosidad del salmón, haciendo eco del arroz avinagrado del nigiri.',
  ],
  [
    'El limón une el pico de gallo y el canelazo. La panela aporta un contraste dulce a los frijoles negros de la tostada.',
    'El limón de la bebida retoma el del pico de gallo. Las burbujas aligeran la textura de los frijoles y el aguacate.',
    'La nota vegetal del té acompaña al aguacate. La bebida cremosa contrasta con la tortilla crujiente y suaviza la cebolla.',
    'La horchata fría y cremosa contrasta con la tostada crujiente. La vainilla y la canela equilibran la acidez del pico de gallo.',
    'El limón conecta el pico de gallo con la chicha. El dulzor de la piña contrasta con los frijoles y la tortilla tostada.',
  ],
  [
    'La causa fría y el canelazo caliente crean un contraste de temperaturas. El limón une ambos y la panela suaviza el ají.',
    'El limón de la causa se repite en la limonada. Las burbujas hacen que la papa amarilla y la palta se sientan más ligeras.',
    'La palta y el té verde se encuentran en sus notas vegetales. La leche suaviza el ají y acompaña el relleno de pollo.',
    'La canela de la horchata contrasta con el limón de la causa. Servida bien fría, equilibra el cuerpo de la papa.',
    'El limón enlaza la causa con la chicha morada. La piña equilibra el toque de ají y refresca el paladar.',
  ],
];

export function getCountryById(id: CountryId): FlavorCountry {
  return FLAVOR_COUNTRIES.find((c) => c.id === id) ?? FLAVOR_COUNTRIES[0];
}

export function getMosaicBackgroundStyle(mosaicIndex: number | null, imageUrl?: string): string {
  if (imageUrl) {
    return `background-image:url('${imageUrl}');background-size:cover;background-position:center;`;
  }
  const idx = mosaicIndex ?? 0;
  const col = idx % 3;
  const row = Math.floor(idx / 3);
  const x = (1.45 + col * 48.55).toFixed(2);
  const y = (1 + row * 49).toFixed(2);
  return `background-image:url('${FLAVOR_MOSAIC_URL}');background-size:304% 304%;background-position:${x}% ${y}%;`;
}

export function getIngredientVisualStyle(step: RecipeStep): string {
  if (step.imageUrl) {
    return `background-image:url('${step.imageUrl}');background-size:cover;background-position:center;`;
  }
  if (step.textureTile !== undefined) {
    const col = step.textureTile % 4;
    const row = Math.floor(step.textureTile / 4);
    const x = (col * 33.333).toFixed(2);
    const y = (row * 33.333).toFixed(2);
    return `background-image:url('${FLAVOR_TEXTURES_URL}');background-size:400% 400%;background-position:${x}% ${y}%;`;
  }
  if (step.drinkStrip !== undefined) {
    const y = (step.drinkStrip * 25).toFixed(2);
    return `background-image:url('${FLAVOR_DRINKS_ATLAS_URL}');background-size:160% 500%;background-position:50% ${y}%;`;
  }
  return `background:radial-gradient(circle at 32% 28%, rgba(255,255,255,0.45), ${step.tone} 58%, rgba(12,24,20,0.65) 100%);`;
}

export function getFlavorWelcomeAudio(): string {
  return `${FLAVOR_VOICE_BASE}/welcome.mp3`;
}

export function getFlavorRecipeDescAudio(kind: RecipeKind, countryId: CountryId): string {
  return `${FLAVOR_VOICE_BASE}/${kind}-${countryId}-desc.mp3`;
}

export function getFlavorStepClueAudio(kind: RecipeKind, countryId: CountryId, stepIndex: number): string {
  return `${FLAVOR_VOICE_BASE}/${kind}-${countryId}-clue-${stepIndex}.mp3`;
}
