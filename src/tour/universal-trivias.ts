import type { SceneId, ScenePoint } from './manifest';

export const UNIVERSAL_TRIVIAS_BY_SCENE: Readonly<Record<SceneId, readonly ScenePoint[]>> = {
  // Francia
  'escena-1_1_1': [
    {
      label: 'Explanada Francesa',
      description: 'El pabellón francófono recrea la arquitectura de hierro y los jardines clásicos de París.',
      position: { yaw: '22deg', pitch: '6deg' },
      trivia: true,
      quiz: [
        {
          question: '¿Con qué expresión francesa se saluda cordialmente al llegar a este pabellón?',
          options: ['Guten Tag', 'Bonjour', 'Good evening'],
          correctIndex: 1,
        },
        {
          question: '¿Qué material estructural permitió levantar grandes monumentos parisinos del siglo XIX como la Torre Eiffel?',
          options: [
            'El hierro ensamblado en estructura metálica',
            'El adobe secado al sol',
            'El bambú trenzado artesanal',
          ],
          correctIndex: 0,
        },
      ],
    },
  ],
  'escena-4_1_1': [
    {
      label: 'Arte y Lengua en el Louvre',
      description: 'La galería combina arquitectura palaciega clásica con estructuras geométricas de cristal.',
      position: { yaw: '-38deg', pitch: '2deg' },
      trivia: true,
      quiz: [
        {
          question: '¿Cómo se dice «museo» en francés al visitar una galería cultural en París?',
          options: ['Le musée', 'Das Museum', 'A biblioteca'],
          correctIndex: 0,
        },
        {
          question: '¿Qué contraste arquitectónico caracteriza a la explanada principal del Louvre?',
          options: [
            'Rascacielos de acero junto a cabañas alpinas',
            'Cúpulas de hielo frente a templos prehispánicos',
            'Una pirámide moderna de vidrio y metal frente a un palacio histórico',
          ],
          correctIndex: 2,
        },
      ],
    },
  ],

  // Portugal
  'escena-3_3_1': [
    {
      label: 'Plaza Azul Lusófona',
      description: 'El monumento elevado y los tonos azules evocan la tradición atlántica y artística del mundo lusófono.',
      position: { yaw: '6deg', pitch: '8deg' },
      trivia: true,
      quiz: [
        {
          question: '¿Qué elemento decorativo azul y blanco es emblemático en plazas y fachadas de Portugal?',
          options: [
            'Los azulejos cerámicos tradicionales',
            'Los paneles de neón industrial',
            'Los tapices de lana alpina',
          ],
          correctIndex: 0,
        },
        {
          question: '¿En cuáles de estos países representados en la zona el portugués es idioma oficial?',
          options: ['Alemania y Austria', 'Portugal y Brasil', 'Francia y Bélgica'],
          correctIndex: 1,
        },
      ],
    },
  ],
  'escena-5_3': [
    {
      label: 'Pabellón de Brasil',
      description: 'Color, ritmo y arquitectura abierta celebran la vertiente sudamericana de la lengua portuguesa.',
      position: { yaw: '34deg', pitch: '3deg' },
      trivia: true,
      quiz: [
        {
          question: '¿Cómo se agradece amablemente en portugués durante una conversación cotidiana?',
          options: ['Merci beaucoup', 'Obrigado / Obrigada', 'Danke schön'],
          correctIndex: 1,
        },
        {
          question: '¿Qué ritmo musical está estrechamente ligado a las celebraciones culturales de Brasil?',
          options: ['El vals vienés', 'La gaita escocesa', 'La samba'],
          correctIndex: 2,
        },
      ],
    },
  ],

  // Alemania
  'escena-2_2': [
    {
      label: 'Plaza Invernal y Carrusel',
      description: 'Luces cálidas, nieve y un carrusel clásico recrean el ambiente festivo de las plazas alemanas.',
      position: { yaw: '4deg', pitch: '5deg' },
      trivia: true,
      quiz: [
        {
          question: '¿Cómo se llaman en alemán las tradicionales ferias y plazas invernales iluminadas?',
          options: ['Weihnachtsmärkte', 'Champs-Élysées', 'Piccadilly Circus'],
          correctIndex: 0,
        },
        {
          question: '¿Qué expresión en alemán se utiliza para dar la bienvenida a los visitantes?',
          options: ['Bem-vindo', 'Willkommen', 'Bienvenue'],
          correctIndex: 1,
        },
      ],
    },
  ],
  'escena-4': [
    {
      label: 'Arquitectura Alpina Bávara',
      description: 'Torres esbeltas y paisajes montañosos enmarcan el paseo inspirado en el sur de Alemania.',
      position: { yaw: '32deg', pitch: '7deg' },
      trivia: true,
      quiz: [
        {
          question: '¿En qué región montañosa del sur de Alemania se inspiran estos castillos y paisajes?',
          options: ['Normandía', 'Baviera (Bayern)', 'Algarve'],
          correctIndex: 1,
        },
        {
          question: '¿Cómo se dice «castillo» en idioma alemán?',
          options: ['Château', 'Castle', 'Schloss'],
          correctIndex: 2,
        },
      ],
    },
  ],

  // Inglaterra / EEUU
  'escena-2_1_2': [
    {
      label: 'Cohete y Exploración Espacial',
      description: 'El cohete central simboliza la ciencia y la innovación aeroespacial en el mundo angloparlante.',
      position: { yaw: '-4deg', pitch: '11deg' },
      trivia: true,
      quiz: [
        {
          question: '¿Por qué el inglés es clave en la ciencia, la aviación y la exploración espacial?',
          options: [
            'Funciona como lengua franca internacional para equipos de distintos países',
            'Solo se utiliza para escribir poesía medieval',
            'Está prohibido en misiones internacionales',
          ],
          correctIndex: 0,
        },
        {
          question: '¿Qué palabra en inglés nombra al cohete espacial que preside esta rotonda?',
          options: ['Submarine', 'Rocket', 'Carriage'],
          correctIndex: 1,
        },
      ],
    },
  ],
  'escena-3_1_2': [
    {
      label: 'Entorno Urbano de Londres',
      description: 'Relojes monumentales, cabinas rojas y arquitectura clásica ambientan el inglés británico.',
      position: { yaw: '-52deg', pitch: '5deg' },
      trivia: true,
      quiz: [
        {
          question: 'En el inglés británico de Londres, ¿cómo se llama habitualmente al metro subterráneo?',
          options: ['The Underground (o Tube)', 'The Autobahn', 'El Tranvía 28'],
          correctIndex: 0,
        },
        {
          question: '¿Qué río histórico atraviesa Londres junto al Parlamento y el London Eye?',
          options: ['El río Sena', 'El río Rin', 'El río Támesis (Thames)'],
          correctIndex: 2,
        },
      ],
    },
  ],

  // Niños
  'escena-1_2': [
    {
      label: 'Aprender Jugando',
      description: 'Colores vivos y espacios lúdicos invitan a descubrir nuevos sonidos y palabras desde pequeños.',
      position: { yaw: '-58deg', pitch: '3deg' },
      trivia: true,
      quiz: [
        {
          question: '¿Cuál es una de las formas más efectivas para aprender idiomas en la infancia?',
          options: [
            'Mediante juegos, canciones e interacción natural en contexto',
            'Memorizando diccionarios enteros en silencio',
            'Evitando escuchar cómo suena el idioma',
          ],
          correctIndex: 0,
        },
        {
          question: 'Si en esta zona infantil saludas diciendo «Hello, friends!», ¿qué idioma usas?',
          options: ['Francés', 'Inglés', 'Portugués'],
          correctIndex: 1,
        },
      ],
    },
  ],
  'escena-4_2': [
    {
      label: 'Autobús Rojo de Idiomas',
      description: 'El autobús de dos pisos en la plaza infantil inspira aventuras viajeras para practicar vocabulario.',
      position: { yaw: '-36deg', pitch: '2deg' },
      trivia: true,
      quiz: [
        {
          question: '¿De qué ciudad famosa son característicos los autobuses rojos de dos pisos (double-decker)?',
          options: ['Londres', 'Lisboa', 'Múnich'],
          correctIndex: 0,
        },
        {
          question: '¿Cómo se dice el color «rojo» del autobús en inglés y en francés?',
          options: ['Blue y Bleu', 'Green y Vert', 'Red y Rouge'],
          correctIndex: 2,
        },
      ],
    },
  ],

  // Español
  'escena-4_1_2': [
    {
      label: 'Emblema Universal y Trópico',
      description: 'El muro escultórico de Universal rodeado de vegetación tropical celebra el español como puente cultural.',
      position: { yaw: '-12deg', pitch: '6deg' },
      trivia: true,
      quiz: [
        {
          question: '¿Qué relevancia tiene el español entre los idiomas más hablados del planeta?',
          options: [
            'Es una de las lenguas con mayor número de hablantes nativos a nivel global',
            'Solo se habla en una pequeña isla',
            'Ya no se estudia como segunda lengua',
          ],
          correctIndex: 0,
        },
        {
          question: '¿Qué rasgo ortográfico distingue a las preguntas escritas en español?',
          options: [
            'No llevan ningún signo de puntuación',
            'Utilizan signo de apertura (¿) además del signo de cierre (?)',
            'Se escriben siempre sin vocales',
          ],
          correctIndex: 1,
        },
      ],
    },
  ],
  'escena-6_1': [
    {
      label: 'Herencia Ancestral Hispanoamericana',
      description: 'Los relieves escultóricos junto al paseo costero evocan raíces precolombinas que enriquecen el español.',
      position: { yaw: '-14deg', pitch: '4deg' },
      trivia: true,
      quiz: [
        {
          question: '¿Cómo enriquecieron las lenguas indígenas de América al vocabulario del español?',
          options: [
            'Aportaron palabras cotidianas como chocolate, canoa, aguacate o hamaca',
            'Eliminaron todas las consonantes del idioma',
            'Sustituyeron el alfabeto por números',
          ],
          correctIndex: 0,
        },
        {
          question: '¿Qué paisaje natural acompaña este paseo de la zona de Español?',
          options: [
            'Glaciares árticos y pinos nevados',
            'Dunas desérticas sin agua',
            'Paseo costero cálido con palmeras y vegetación tropical',
          ],
          correctIndex: 2,
        },
      ],
    },
  ],
};
