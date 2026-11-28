export interface SlideSpec {
  tag: string;
  title: string;
  subtitle: string;
  highlights: string[];
  metricLabel: string;
  metricValue: string;
  ledHex: number;
  iconSvg: string;
}

const SLIDES: SlideSpec[] = [
  {
    tag: '01 · VISIÓN ARQUITECTÓNICA',
    title: 'Plaza Gaia & Anillos Dorados',
    subtitle: 'El corazón escultórico del recorrido integra geometría sagrada, luz solar y agua en movimiento continuo.',
    highlights: [
      'Anillos entrelazados en bronce bruñido de alta reflectancia',
      'Orientación cenital para proyectar reflejos sobre el estanque',
    ],
    metricLabel: 'Altura total del monumento',
    metricValue: '8.4 m',
    ledHex: 0x7ef5e7,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="12" r="6"/><circle cx="14" cy="12" r="6"/><path d="M12 3v3M12 18v3"/></svg>',
  },
  {
    tag: '02 · INGENIERÍA HÍDRICA',
    title: 'Circuito Cerrado & Cascada',
    subtitle: 'La fuente circular y la cascada escalonada recirculan el agua mediante filtrado biológico sin desperdicio.',
    highlights: [
      'Bombeo silencioso de caudal variable según viento y radiación',
      'Oxigenación natural que refresca el microclima de la plaza',
    ],
    metricLabel: 'Ahorro hídrico anual',
    metricValue: '98.5 %',
    ledHex: 0x58c7ff,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>',
  },
  {
    tag: '03 · BIOCLIMÁTICA & BOTÁNICA',
    title: 'Pabellones y Jardines Vivos',
    subtitle: 'Las cubiertas curvas con franjas lumínicas guían la brisa hacia los senderos y protegen la flora local.',
    highlights: [
      'Especies endémicas de bajo consumo hídrico y floración continua',
      'Piedra caliza porosa que reduce el efecto isla de calor',
    ],
    metricLabel: 'Reducción térmica en plaza',
    metricValue: '-4.2 °C',
    ledHex: 0x6ef2b4,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg>',
  },
  {
    tag: '04 · EXPERIENCIA 360° & 5D',
    title: 'Ecosistema Digital Gaia Studio',
    subtitle: 'Inspección de modelos 3D en tiempo real, tótems interactivos espaciales y recorrido asistido por voz.',
    highlights: [
      'Renderizado híbrido WebGL + CSS3D integrado en el panorama',
      'Catálogo físico-digital conectado con el Autopago del Paseo',
    ],
    metricLabel: 'Resolución panorámica',
    metricValue: '12K HDR',
    ledHex: 0xf3c878,
    iconSvg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
  },
];

export interface PresentationUiOptions {
  isFocused: () => boolean;
  onRequestFocus: () => void;
  onRequestExit: () => void;
  onAccentChange: (hex: number) => void;
}

export function createPresentationUi(options: PresentationUiOptions) {
  const { isFocused, onRequestFocus, onRequestExit, onAccentChange } = options;

  const screen = document.createElement('section');
  screen.className = 'kiosk-screen presentation-screen';
  screen.setAttribute('aria-label', 'Pantalla de Presentación Interactiva Gaia');

  const topbar = document.createElement('header');
  topbar.className = 'kiosk-topbar';

  const exitBtn = document.createElement('button');
  exitBtn.type = 'button';
  exitBtn.className = 'kiosk-exit-btn';
  exitBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>';
  exitBtn.title = 'Alejarse';
  exitBtn.setAttribute('aria-label', 'Alejarse');
  exitBtn.hidden = true;
  exitBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onRequestExit();
  });

  const slideCounter = document.createElement('span');
  slideCounter.className = 'presentation-counter';

  const brandTitle = document.createElement('span');
  brandTitle.className = 'kiosk-topbar-brand';
  brandTitle.innerHTML = '<i aria-hidden="true"></i> GAIA DECK · P03';

  topbar.append(exitBtn, slideCounter, brandTitle);

  const body = document.createElement('div');
  body.className = 'kiosk-body presentation-body';

  const glassSheen = document.createElement('div');
  glassSheen.className = 'kiosk-glass-sheen';
  glassSheen.setAttribute('aria-hidden', 'true');

  screen.append(topbar, body, glassSheen);

  let currentIndex = 0;

  function spawnRipple(clientX: number, clientY: number) {
    const rect = screen.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ripple = document.createElement('span');
    ripple.className = 'kiosk-touch-ripple';
    ripple.style.left = `${((clientX - rect.left) / rect.width) * 100}%`;
    ripple.style.top = `${((clientY - rect.top) / rect.height) * 100}%`;
    screen.append(ripple);
    window.setTimeout(() => ripple.remove(), 460);
  }

  for (const evt of ['mousedown', 'touchstart', 'pointerdown', 'wheel'] as const) {
    screen.addEventListener(evt, (event) => {
      event.stopPropagation();
      if (evt === 'pointerdown' && event instanceof PointerEvent) {
        spawnRipple(event.clientX, event.clientY);
      }
    }, { passive: evt === 'touchstart' || evt === 'wheel' });
  }

  screen.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!isFocused()) {
      onRequestFocus();
    }
  });

  function goToSlide(index: number) {
    currentIndex = (index + SLIDES.length) % SLIDES.length;
    onAccentChange(SLIDES[currentIndex].ledHex);
    render();
  }

  function render() {
    const focused = isFocused();
    screen.dataset.focused = String(focused);
    exitBtn.hidden = !focused;
    const slide = SLIDES[currentIndex];
    slideCounter.textContent = `DIAPOSITIVA ${currentIndex + 1} / ${SLIDES.length}`;

    const stage = document.createElement('div');
    stage.className = 'presentation-slide';

    const header = document.createElement('div');
    header.className = 'presentation-slide-head';

    const iconBox = document.createElement('div');
    iconBox.className = 'presentation-slide-icon';
    iconBox.innerHTML = slide.iconSvg;

    const headText = document.createElement('div');
    headText.className = 'presentation-slide-titles';
    const tag = document.createElement('p');
    tag.className = 'kiosk-overline';
    tag.textContent = slide.tag;
    const title = document.createElement('h3');
    title.className = 'presentation-title';
    title.textContent = slide.title;
    headText.append(tag, title);

    const metricBadge = document.createElement('div');
    metricBadge.className = 'presentation-metric';
    metricBadge.innerHTML = `<strong>${slide.metricValue}</strong><span>${slide.metricLabel}</span>`;

    header.append(iconBox, headText, metricBadge);

    const subtitle = document.createElement('p');
    subtitle.className = 'presentation-subtitle';
    subtitle.textContent = slide.subtitle;

    const list = document.createElement('ul');
    list.className = 'presentation-highlights';
    for (const item of slide.highlights) {
      const li = document.createElement('li');
      li.textContent = item;
      list.append(li);
    }

    const controls = document.createElement('footer');
    controls.className = 'presentation-controls';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'presentation-nav-btn';
    prevBtn.textContent = '← Anterior';
    prevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!isFocused()) onRequestFocus();
      goToSlide(currentIndex - 1);
    });

    const dots = document.createElement('div');
    dots.className = 'presentation-dots';
    SLIDES.forEach((_, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'presentation-dot';
      dot.dataset.active = String(idx === currentIndex);
      dot.setAttribute('aria-label', `Ir a diapositiva ${idx + 1}`);
      dot.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!isFocused()) onRequestFocus();
        goToSlide(idx);
      });
      dots.append(dot);
    });

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'presentation-nav-btn presentation-nav-primary';
    nextBtn.textContent = 'Siguiente →';
    nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!isFocused()) onRequestFocus();
      goToSlide(currentIndex + 1);
    });

    controls.append(prevBtn, dots, nextBtn);
    stage.append(header, subtitle, list, controls);

    if (!focused) {
      const hint = document.createElement('div');
      hint.className = 'presentation-focus-hint';
      hint.textContent = 'Toca la pantalla para acercarte y navegar la presentación';
      stage.append(hint);
    }

    body.replaceChildren(stage);
  }

  render();

  return {
    element: screen,
    handleFocusChange() {
      render();
    },
  };
}
