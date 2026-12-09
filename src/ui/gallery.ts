import { bindLazyImage, preloadImage } from '../viewer/network-loader';
import { panoramaPath } from '../viewer/panorama';

export type GalleryItem = {
  id: string;
  title: string;
  caption: string;
  kind: 'video' | 'image';
  thumb: string;
  src?: string;
  accent?: string;
};

const DEMO_ITEMS: GalleryItem[] = [
  {
    id: 'video-portico',
    title: 'Recorrido cinemático: Pórtico',
    caption: 'Secuencia aérea de prueba por el arco de entrada y la línea luminosa turquesa.',
    kind: 'video',
    thumb: `${panoramaPath('portico')}/thumb.jpg`,
    src: `${panoramaPath('portico')}/preview.jpg`,
    accent: '#8cf0e4',
  },
  {
    id: 'img-portico',
    title: 'Vista general · Pórtico de entrada',
    caption: 'Fotografía panorámica de prueba del acceso principal a Gaia World.',
    kind: 'image',
    thumb: `${panoramaPath('portico')}/thumb.jpg`,
    src: `${panoramaPath('portico')}/preview.jpg`,
  },
  {
    id: 'video-paseo',
    title: 'Atmósfera en Paseo central',
    caption: 'Clip de prueba con el movimiento del agua junto a la cúpula de cristal.',
    kind: 'video',
    thumb: `${panoramaPath('punto-2')}/thumb.jpg`,
    src: `${panoramaPath('punto-2')}/preview.jpg`,
    accent: '#f7c873',
  },
  {
    id: 'img-paseo',
    title: 'Cúpula y jardines · Paseo central',
    caption: 'Captura de prueba de los senderos ajardinados y la cascada lateral.',
    kind: 'image',
    thumb: `${panoramaPath('punto-2')}/thumb.jpg`,
    src: `${panoramaPath('punto-2')}/preview.jpg`,
  },
  {
    id: 'video-plaza',
    title: 'Show de luces en Plaza Gaia',
    caption: 'Video demostrativo de la escultura de anillos dorados sobre la fuente circular.',
    kind: 'video',
    thumb: `${panoramaPath('punto-3')}/thumb.jpg`,
    src: `${panoramaPath('punto-3')}/preview.jpg`,
    accent: '#e8a87c',
  },
  {
    id: 'img-plaza',
    title: 'Escultura central · Plaza Gaia',
    caption: 'Imagen de prueba de la fuente circular y los pabellones curvos.',
    kind: 'image',
    thumb: `${panoramaPath('punto-3')}/thumb.jpg`,
    src: `${panoramaPath('punto-3')}/preview.jpg`,
  },
];

type GalleryControllerOptions = {
  gridView: HTMLElement;
  list: HTMLElement;
  viewerView: HTMLElement;
  stage: HTMLElement;
  title: HTMLElement;
  caption: HTMLElement;
  badge: HTMLElement;
  toggleButton: HTMLButtonElement;
  closeButtons: HTMLButtonElement[];
};

const PLAY_ICON = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`;
const PAUSE_ICON = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>`;
const IMAGE_BADGE_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>`;

export function createGalleryController({
  gridView,
  list,
  viewerView,
  stage,
  title,
  caption,
  badge,
  toggleButton,
  closeButtons,
}: GalleryControllerOptions) {
  let activeItem: GalleryItem | undefined;
  let playing = false;
  let rafId = 0;
  let elapsedSeconds = 0;
  let lastTimestamp = 0;
  let activeVideoEl: HTMLVideoElement | undefined;

  function stopPlaybackLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTimestamp = 0;
  }

  function syncToggleButton() {
    toggleButton.dataset.playing = String(playing);
    toggleButton.setAttribute('aria-pressed', String(!playing));
    toggleButton.innerHTML = playing
      ? `${PAUSE_ICON}<span>Pausar</span>`
      : `${PLAY_ICON}<span>Reproducir</span>`;
  }

  function setPlaying(nextState: boolean) {
    playing = nextState;
    syncToggleButton();
    stage.dataset.playing = String(playing);
    if (activeVideoEl) {
      if (playing) void activeVideoEl.play().catch(() => {});
      else activeVideoEl.pause();
    }
  }

  function renderDemoVideoStage(item: GalleryItem) {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    canvas.className = 'gaia-gallery-stage-media';
    const ctx = canvas.getContext('2d');

    const progressTrack = document.createElement('div');
    progressTrack.className = 'gaia-gallery-progress';
    const progressBar = document.createElement('div');
    progressBar.className = 'gaia-gallery-progress-bar';
    progressTrack.append(progressBar);

    const timeBadge = document.createElement('span');
    timeBadge.className = 'gaia-gallery-time';
    timeBadge.textContent = '00:00 / 00:12';

    const thumbImage = new Image();
    thumbImage.decoding = 'async';
    thumbImage.src = item.thumb;

    const hiResImage = new Image();
    hiResImage.decoding = 'async';
    if (item.src && item.src !== item.thumb) {
      hiResImage.src = item.src;
    }
    const duration = 12;

    function drawFrame(now: number) {
      if (playing) {
        if (lastTimestamp) elapsedSeconds = (elapsedSeconds + (now - lastTimestamp) / 1000) % duration;
        lastTimestamp = now;
      } else {
        lastTimestamp = 0;
      }

      if (ctx) {
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        const activeSource = (hiResImage.complete && hiResImage.naturalWidth > 0)
          ? hiResImage
          : (thumbImage.complete && thumbImage.naturalWidth > 0 ? thumbImage : undefined);

        if (activeSource) {
          const progress = elapsedSeconds / duration;
          const pan = Math.sin(progress * Math.PI * 2) * 0.08;
          const zoom = 1.12 + Math.cos(progress * Math.PI * 2) * 0.05;
          const drawW = w * zoom;
          const drawH = h * zoom;
          const offsetX = (w - drawW) / 2 + pan * w;
          const offsetY = (h - drawH) / 2;
          ctx.drawImage(activeSource, offsetX, offsetY, drawW, drawH);
        } else {
          ctx.fillStyle = '#152521';
          ctx.fillRect(0, 0, w, h);
        }

        const grad = ctx.createLinearGradient(0, h * 0.45, 0, h);
        grad.addColorStop(0, 'rgba(12, 24, 21, 0.05)');
        grad.addColorStop(1, 'rgba(12, 24, 21, 0.78)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        const accent = item.accent ?? '#8cf0e4';
        for (let i = 0; i < 5; i++) {
          const phase = (elapsedSeconds * 0.55 + i * 1.3) % (Math.PI * 2);
          const x = w * (0.18 + i * 0.16) + Math.sin(phase) * 28;
          const y = h * 0.52 + Math.cos(phase * 1.2) * 34;
          const radius = 22 + Math.sin(phase) * 8;
          const glow = ctx.createRadialGradient(x, y, 2, x, y, radius);
          glow.addColorStop(0, `${accent}66`);
          glow.addColorStop(1, `${accent}00`);
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const pct = Math.min(100, (elapsedSeconds / duration) * 100);
      progressBar.style.width = `${pct.toFixed(1)}%`;
      const sec = Math.floor(elapsedSeconds).toString().padStart(2, '0');
      timeBadge.textContent = `00:${sec} / 00:${duration}`;

      rafId = requestAnimationFrame(drawFrame);
    }

    const onSourceLoad = () => {
      if (!rafId && activeItem?.id === item.id) rafId = requestAnimationFrame(drawFrame);
    };
    thumbImage.onload = onSourceLoad;
    hiResImage.onload = onSourceLoad;
    stage.replaceChildren(canvas, timeBadge, progressTrack);
    rafId = requestAnimationFrame(drawFrame);
  }

  function renderImageStage(item: GalleryItem) {
    const img = document.createElement('img');
    img.className = 'gaia-gallery-stage-media gaia-gallery-stage-image';
    img.decoding = 'async';
    img.src = item.thumb;
    img.alt = item.title;
    stage.replaceChildren(img);

    if (item.src && item.src !== item.thumb) {
      stage.dataset.loadingHires = 'true';
      void preloadImage(item.src, 'high').then(() => {
        if (activeItem?.id === item.id) {
          img.src = item.src!;
          delete stage.dataset.loadingHires;
        }
      });
    } else {
      delete stage.dataset.loadingHires;
    }
  }

  function openItem(item: GalleryItem) {
    stopPlaybackLoop();
    activeVideoEl?.pause();
    activeVideoEl = undefined;
    activeItem = item;
    elapsedSeconds = 0;

    title.textContent = item.title;
    caption.textContent = item.caption;
    badge.textContent = item.kind === 'video' ? 'Video de prueba' : 'Imagen de prueba';
    stage.dataset.kind = item.kind;

    if (item.kind === 'video') {
      renderDemoVideoStage(item);
    } else {
      renderImageStage(item);
    }

    setPlaying(true);
    gridView.hidden = true;
    viewerView.hidden = false;
    toggleButton.focus({ preventScroll: true });
  }

  function closeViewer(restoreFocus = true) {
    if (viewerView.hidden) return;
    const previousId = activeItem?.id;
    stopPlaybackLoop();
    activeVideoEl?.pause();
    activeVideoEl = undefined;
    activeItem = undefined;
    playing = false;
    stage.replaceChildren();
    viewerView.hidden = true;
    gridView.hidden = false;

    if (restoreFocus && previousId) {
      const trigger = list.querySelector<HTMLButtonElement>(`[data-gallery-id="${previousId}"]`);
      trigger?.focus({ preventScroll: true });
    }
  }

  let currentItems: GalleryItem[] = DEMO_ITEMS;
  let gridRendered = false;

  function renderGrid() {
    if (gridRendered) return;
    gridRendered = true;
    list.replaceChildren(
      ...currentItems.map((item) => {
        const li = document.createElement('li');
        li.className = 'gaia-gallery-card';

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'gaia-gallery-card-btn';
        button.dataset.galleryId = item.id;
        button.setAttribute('aria-label', `${item.kind === 'video' ? 'Video' : 'Imagen'}: ${item.title}`);

        const media = document.createElement('div');
        media.className = 'gaia-gallery-card-media';

        const img = document.createElement('img');
        img.className = 'gaia-gallery-card-img';
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.width = 384;
        img.height = 216;
        bindLazyImage(img, item.thumb);

        const typePill = document.createElement('span');
        typePill.className = 'gaia-gallery-card-pill';
        typePill.dataset.kind = item.kind;
        typePill.innerHTML = item.kind === 'video'
          ? `${PLAY_ICON}<span>Video</span>`
          : `${IMAGE_BADGE_ICON}<span>Imagen</span>`;

        media.append(img, typePill);

        const info = document.createElement('div');
        info.className = 'gaia-gallery-card-info';

        const heading = document.createElement('strong');
        heading.className = 'gaia-gallery-card-title';
        heading.textContent = item.title;

        const desc = document.createElement('span');
        desc.className = 'gaia-gallery-card-desc';
        desc.textContent = item.caption;

        info.append(heading, desc);
        button.append(media, info);
        const warmFull = () => {
          if (item.src) void preloadImage(item.src, 'low');
        };
        button.addEventListener('pointerenter', warmFull, { passive: true });
        button.addEventListener('focus', warmFull, { passive: true });
        button.addEventListener('click', () => openItem(item));

        li.append(button);
        return li;
      }),
    );
  }

  toggleButton.addEventListener('click', () => {
    if (!activeItem) return;
    setPlaying(!playing);
  });

  stage.addEventListener('click', () => {
    if (!activeItem) return;
    setPlaying(!playing);
  });

  for (const btn of closeButtons) {
    btn.addEventListener('click', () => closeViewer(true));
  }

  return {
    setItems(nextItems?: GalleryItem[]) {
      closeViewer(false);
      currentItems = nextItems ?? DEMO_ITEMS;
      gridRendered = false;
      list.replaceChildren();
    },
    ensureRendered() {
      renderGrid();
    },
    reset() {
      closeViewer(false);
    },
  };
}
