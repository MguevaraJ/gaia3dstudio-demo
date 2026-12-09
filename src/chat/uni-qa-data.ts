import type { Scene, SceneCategory } from '../tour/manifest';

export type UniQaCategoryId = 'all' | 'idiomas' | 'campus' | 'recorrido';

export interface UniQaCategory {
  id: UniQaCategoryId;
  label: string;
}

export interface UniQaContext {
  scene: Scene;
  scenes: readonly Scene[];
  categories: readonly SceneCategory[];
  visitorName: string;
}

export interface UniQaItem {
  id: string;
  categoryId: Exclude<UniQaCategoryId, 'all'>;
  tag: string;
  question: string;
  answer: string | ((ctx: UniQaContext) => string);
}

export const UNI_QA_CATEGORIES: readonly UniQaCategory[] = [
  { id: 'all', label: 'Todas' },
  { id: 'idiomas', label: 'Idiomas' },
  { id: 'campus', label: 'Clases' },
  { id: 'recorrido', label: 'Recorrido 360°' },
];

export const UNI_QA_ITEMS: readonly UniQaItem[] = [
  {
    id: 'zonas-idiomas',
    categoryId: 'idiomas',
    tag: 'Zonas',
    question: '¿Qué idiomas y pabellones culturales puedo conocer en Universal?',
    answer: ({ categories, visitorName }) => {
      const names = categories.length
        ? categories.map((c) => c.name).join(', ')
        : 'Ingreso, Mundo Francés, Mundo Portugués, Mundo Alemán, Mundo Inglés, Mundo Niños y Mundo Español';
      const intro = visitorName
        ? `¡Con gusto, ${visitorName}! El campus temático reúne`
        : 'El campus temático reúne';
      return `${intro} ${categories.length || 7} zonas inmersivas: ${names}. Cada área recrea monumentos e iconografía cultural —como la Torre Eiffel, el Big Ben, el Cristo Rei o arquitectura alpina— para vivir el idioma en contexto.`;
    },
  },
  {
    id: 'ubicacion-actual',
    categoryId: 'recorrido',
    tag: 'Ubicación',
    question: '¿Dónde estoy ahora mismo y hacia dónde puedo avanzar?',
    answer: ({ scene, scenes, categories, visitorName }) => {
      const zone = categories.find((c) => c.sceneIds.includes(scene.id))?.name;
      const connected = scene.links
        .map(({ nodeId }) => scenes.find((s) => s.id === nodeId)?.name)
        .filter((name): name is string => Boolean(name));
      const zoneText = zone ? ` dentro de la zona ${zone}` : '';
      const lead = visitorName ? `${visitorName}, ahora mismo te encuentras` : 'Te encuentras';
      const routeText = connected.length
        ? `Desde aquí tienes paso directo hacia: ${connected.join(', ')}. Toca los discos luminosos del suelo para desplazarte.`
        : 'Esta es una vista independiente; abre la pestaña Mapa para saltar a cualquier otra escena del campus.';
      return `${lead} en ${scene.name}${zoneText}. ${routeText}`;
    },
  },
  {
    id: 'metodologia',
    categoryId: 'campus',
    tag: 'Método',
    question: '¿Cómo funciona la metodología de inmersión de Universal?',
    answer: ({ visitorName }) =>
      `${visitorName ? `${visitorName}, nuestro` : 'Nuestro'} enfoque es 100 % comunicativo y vivencial: practicas conversación real desde la primera sesión dentro de espacios ambientados por país, apoyado por dinámicas interactivas, recursos audiovisuales y seguimiento personalizado por nivel.`,
  },
  {
    id: 'zona-ninos',
    categoryId: 'idiomas',
    tag: 'Kids',
    question: '¿Cuentan con programas especiales para niños y adolescentes?',
    answer: ({ visitorName }) =>
      `Sí${visitorName ? `, ${visitorName}` : ''}. Contamos con una zona exclusiva para Niños y grupos juveniles organizados por edades, donde aprenden mediante juego guiado, inmersión auditiva temprana, proyectos creativos y ambientes seguros diseñados a su medida.`,
  },
  {
    id: 'modalidades-horarios',
    categoryId: 'campus',
    tag: 'Horarios',
    question: '¿Qué modalidades, niveles y horarios de estudio ofrecen?',
    answer: ({ visitorName }) =>
      `Ofrecemos cursos regulares entre semana, programas intensivos y horarios sabatinos pensados para estudiantes y profesionales${visitorName ? ` como tú, ${visitorName}` : ''}. Todos los idiomas están estructurados progresivamente según el Marco Común Europeo (niveles A1 hasta C1).`,
  },
  {
    id: 'nivelacion',
    categoryId: 'campus',
    tag: 'Admisión',
    question: '¿Cómo sé en qué nivel inscribirme si ya tengo conocimientos previos?',
    answer: ({ visitorName }) =>
      `Si ya tienes bases en el idioma${visitorName ? `, ${visitorName}` : ''}, realizamos una evaluación diagnóstica breve (oral y práctica) en Ingreso para ubicarte exactamente en el módulo que corresponde a tu fluidez actual, sin empezar desde cero.`,
  },
  {
    id: 'linea-guia',
    categoryId: 'recorrido',
    tag: 'Navegación',
    question: '¿Cómo uso el Mapa para ir guiado hasta otro país o salón?',
    answer: ({ visitorName }) =>
      `Abre la pestaña Mapa${visitorName ? `, ${visitorName}` : ''}, elige una de las 7 categorías de idiomas y selecciona la ubicación que deseas visitar. Trazaré una línea luminosa en el visor 360° indicándote paso a paso qué portal seguir hasta llegar.`,
  },
  {
    id: 'trivias-interactivas',
    categoryId: 'recorrido',
    tag: 'Trivias',
    question: '¿Cómo funcionan las trivias educativas dentro del recorrido 360°?',
    answer: ({ visitorName }) =>
      `En ubicaciones clave de los pabellones de idiomas encontrarás marcadores azules con el signo «?»${visitorName ? `, ${visitorName}` : ''}. Al tocarlos (o elegirlos en «Señalar» dentro de Mapa), enfocaré el entorno y desplegaré una trivia contextual de dos preguntas con evaluación inmediata.`,
  },
  {
    id: 'modos-exploracion',
    categoryId: 'recorrido',
    tag: 'Controles',
    question: '¿Cómo controlo el audio, las pantallas 3D o las capas del visor?',
    answer: ({ visitorName }) =>
      `Junto a mi botón puedes ajustar o silenciar el volumen ambiental y de locuciones${visitorName ? `, ${visitorName}` : ''}; en Recepción puedes tocar cualquiera de las pantallas 3D para acercarte, y en el icono de engranaje (Configuración) puedes mostrar u ocultar marcadores del recorrido.`,
  },
];
