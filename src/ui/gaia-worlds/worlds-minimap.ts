import gaiaAerialMapUrl from '../../../docs/concepts/area-completa.jpeg';
import type { SceneId } from '../../tour/manifest';
import {
  GAIA_HOME_SCENE_ID,
  GAIA_WORLDS,
  renderWorldIconSvg,
  resolveMinimapLocationPoint,
  resolveWorldByScene,
  type GaiaMapStyle,
  type GaiaWorldConfig,
  type GaiaWorldId,
} from './gaia-worlds-data';
import './gaia-worlds.css';

export interface WorldsMinimapOptions {
  container: HTMLElement;
  initialStyle?: GaiaMapStyle;
  onSelectWorld: (world: GaiaWorldConfig) => void;
}

export interface WorldsMinimapController {
  syncActiveScene: (sceneId: SceneId) => void;
  setGuidedTarget: (targetId: SceneId | null) => void;
  setStyle: (style: GaiaMapStyle) => void;
  dispose: () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAP_W = 420;
const MAP_H = 280;

interface ZoneShapeDef {
  readonly id: GaiaWorldId;
  readonly minimalPath: string;
  readonly aerialPath: string;
  readonly detailMarkup: string;
}

const ZONE_SHAPES: readonly ZoneShapeDef[] = [
  {
    id: 'comercio',
    minimalPath:
      'M 42 142 C 42 124 62 118 98 120 C 132 122 156 136 156 164 C 156 196 134 218 94 218 C 56 218 42 196 42 172 Z',
    aerialPath:
      'M 18 96 C 30 85 58 84 78 93 C 85 98 86 105 99 101 C 115 98 124 106 128 115 C 142 114 158 119 160 132 C 162 148 154 166 136 178 C 118 190 92 194 56 192 C 30 188 12 176 7 158 C 4 140 6 122 14 114 Z',
    detailMarkup: `
      <circle cx="80" cy="166" r="17" class="gaia-map-structure"/>
      <rect x="106" y="148" width="28" height="40" rx="11" class="gaia-map-structure"/>
      <circle cx="80" cy="166" r="5.5" class="gaia-map-detail-dot"/>
    `,
  },
  {
    id: 'turismo',
    minimalPath:
      'M 264 164 C 264 134 292 118 328 120 C 366 122 386 142 386 172 C 386 202 362 220 322 218 C 284 216 264 196 264 164 Z',
    aerialPath:
      'M 288 102 C 310 92 344 80 380 80 C 406 80 417 94 417 118 C 417 146 413 172 390 184 C 362 195 316 192 278 180 C 252 170 242 154 248 134 C 254 118 272 108 288 102 Z',
    detailMarkup: `
      <path d="M 284 172 C 296 146 348 140 364 168 C 374 186 350 206 318 202 C 292 198 276 188 284 172 Z" class="gaia-map-water"/>
      <circle cx="322" cy="172" r="9.5" class="gaia-map-structure"/>
      <circle cx="350" cy="164" r="5.5" class="gaia-map-structure"/>
      <circle cx="296" cy="180" r="4.5" class="gaia-map-detail-dot"/>
    `,
  },
  {
    id: 'experiencias',
    minimalPath:
      'M 146 64 C 154 40 180 34 210 34 C 240 34 266 40 274 64 C 282 88 264 108 210 108 C 156 108 138 88 146 64 Z',
    aerialPath:
      'M 234 38 C 244 22 276 18 302 14 C 316 6 332 8 346 16 C 368 14 386 28 392 52 C 392 68 358 76 318 76 C 276 76 244 66 235 54 C 231 48 231 42 234 38 Z',
    detailMarkup: `
      <ellipse cx="210" cy="70" rx="34" ry="17" class="gaia-map-structure"/>
      <circle cx="210" cy="70" r="7.5" class="gaia-map-detail-dot"/>
      <circle cx="176" cy="70" r="4" class="gaia-map-detail-dot"/>
      <circle cx="244" cy="70" r="4" class="gaia-map-detail-dot"/>
    `,
  },
  {
    id: 'proximamente-1',
    minimalPath:
      'M 32 72 C 32 54 50 46 76 48 C 102 50 118 62 118 80 C 118 98 100 108 74 106 C 46 104 32 90 32 72 Z',
    aerialPath:
      'M 42 32 C 56 19 92 9 128 10 C 158 11 180 26 182 44 C 182 58 168 64 152 75 C 138 85 104 87 82 79 C 70 73 66 60 56 52 C 44 46 38 40 42 32 Z',
    detailMarkup: `
      <circle cx="74" cy="78" r="12" class="gaia-map-structure gaia-map-structure--dashed"/>
    `,
  },
  {
    id: 'proximamente-2',
    minimalPath:
      'M 302 80 C 302 62 318 50 344 48 C 370 46 388 54 388 72 C 388 90 374 104 346 106 C 320 108 302 98 302 80 Z',
    aerialPath:
      'M 192 24 C 198 18 222 18 228 24 C 231 35 226 48 210 50 C 194 48 189 35 192 24 Z',
    detailMarkup: `
      <circle cx="346" cy="78" r="12" class="gaia-map-structure gaia-map-structure--dashed"/>
    `,
  },
];

interface ZoneDomRefs {
  group: SVGGElement;
  paths: SVGPathElement[];
  pin: SVGCircleElement;
  shape: ZoneShapeDef;
}

export function createWorldsMinimap({
  container,
  initialStyle = 'minimal',
  onSelectWorld,
}: WorldsMinimapOptions): WorldsMinimapController {
  let activeSceneId: SceneId = GAIA_HOME_SCENE_ID;
  let guidedTargetId: SceneId | null = null;
  let hoveredWorldId: GaiaWorldId | null = null;
  let currentStyle: GaiaMapStyle = initialStyle;
  let clearHoverTimer = 0;

  container.replaceChildren();
  container.dataset.worldMinimap = 'true';

  const wrapper = document.createElement('div');
  wrapper.className = 'gaia-minimap';
  wrapper.dataset.mapStyle = currentStyle;

  const stage = document.createElement('div');
  stage.className = 'gaia-minimap-stage';

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.classList.add('gaia-minimap-svg');
  svg.setAttribute('viewBox', `0 0 ${MAP_W} ${MAP_H}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Minimapa interactivo de los mundos de Gaia World');

  svg.innerHTML = `
    <defs>
      <radialGradient id="gaia-map-bg-glow" cx="50%" cy="52%" r="60%">
        <stop offset="0%" stop-color="#19443a" stop-opacity="0.72"/>
        <stop offset="68%" stop-color="#0e241f" stop-opacity="0.92"/>
        <stop offset="100%" stop-color="#081512" stop-opacity="1"/>
      </radialGradient>
      <pattern id="gaia-map-grid" width="28" height="28" patternUnits="userSpaceOnUse">
        <path d="M 28 0 L 0 0 0 28" fill="none" stroke="rgba(165, 226, 214, 0.065)" stroke-width="1"/>
      </pattern>
      <filter id="gaia-map-glow" x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="4" result="blur"/>
        <feMerge>
          <feMergeNode in="blur"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
      <clipPath id="gaia-map-rounded-clip">
        <rect x="0" y="0" width="${MAP_W}" height="${MAP_H}" rx="16"/>
      </clipPath>
    </defs>

    <g class="gaia-map-minimal-bg">
      <rect x="0" y="0" width="${MAP_W}" height="${MAP_H}" rx="16" fill="url(#gaia-map-bg-glow)"/>
      <rect x="0" y="0" width="${MAP_W}" height="${MAP_H}" rx="16" fill="url(#gaia-map-grid)"/>
    </g>

    <g class="gaia-map-aerial-bg" clip-path="url(#gaia-map-rounded-clip)" aria-hidden="true">
      <image href="${gaiaAerialMapUrl}" x="0" y="0" width="${MAP_W}" height="${MAP_H}" preserveAspectRatio="xMidYMid slice"/>
      <rect x="0" y="0" width="${MAP_W}" height="${MAP_H}" class="gaia-map-aerial-scrim"/>
    </g>

    <g class="gaia-map-contours" aria-hidden="true">
      <ellipse cx="210" cy="148" rx="186" ry="114" fill="none" stroke="rgba(255, 233, 194, 0.08)" stroke-width="1"/>
      <ellipse cx="210" cy="148" rx="134" ry="80" fill="none" stroke="rgba(85, 246, 227, 0.08)" stroke-width="1" stroke-dasharray="4 6"/>
    </g>

    <g class="gaia-map-paths" aria-hidden="true">
      <path d="M 210 246 L 210 148" class="gaia-map-road"/>
      <path d="M 210 148 L 210 106" class="gaia-map-road"/>
      <path d="M 210 206 C 176 204 154 190 138 176" class="gaia-map-road"/>
      <path d="M 210 148 C 242 148 262 158 276 166" class="gaia-map-road"/>
      <path d="M 156 154 C 178 150 194 148 210 148" class="gaia-map-road"/>
      <path d="M 114 90 C 132 96 146 100 158 96" class="gaia-map-road gaia-map-road--future"/>
      <path d="M 306 90 C 288 96 274 100 262 96" class="gaia-map-road gaia-map-road--future"/>
    </g>

    <g class="gaia-map-landmarks" aria-hidden="true">
      <circle cx="210" cy="148" r="18" class="gaia-map-fountain-ring"/>
      <circle cx="210" cy="148" r="7.5" class="gaia-map-fountain-core"/>
      <text x="210" y="180" text-anchor="middle" class="gaia-map-landmark-label">Fuente</text>

      <circle cx="210" cy="246" r="8.5" class="gaia-map-origin-ring"/>
      <circle cx="210" cy="246" r="3.5" class="gaia-map-origin-core"/>
      <text x="210" y="266" text-anchor="middle" class="gaia-map-landmark-label">Pórtico</text>
    </g>
  `;

  const zonesLayer = document.createElementNS(SVG_NS, 'g');
  zonesLayer.classList.add('gaia-map-zones');
  svg.append(zonesLayer);

  const zoneRefsById = new Map<GaiaWorldId, ZoneDomRefs>();

  function getWorldGeom(world: GaiaWorldConfig) {
    return currentStyle === 'aerial' ? world.aerial : world.minimal;
  }

  for (const shape of ZONE_SHAPES) {
    const world = GAIA_WORLDS.find((w) => w.id === shape.id)!;
    const geom = getWorldGeom(world);
    const bodyPath = currentStyle === 'aerial' ? shape.aerialPath : shape.minimalPath;
    const g = document.createElementNS(SVG_NS, 'g');
    g.classList.add('gaia-map-zone');
    g.dataset.worldId = world.id;
    if (!world.available) g.dataset.upcoming = 'true';
    g.style.setProperty('--zone-accent', world.accent);
    g.style.setProperty('--zone-accent-soft', world.accentSoft);
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute(
      'aria-label',
      world.available ? `${world.name}: ${world.subtitle}` : `${world.name} (${world.subtitle})`,
    );

    g.innerHTML = `
      <path d="${bodyPath}" class="gaia-map-zone-halo"/>
      <path d="${bodyPath}" class="gaia-map-zone-fill"/>
      <path d="${bodyPath}" class="gaia-map-zone-stroke"/>
      ${shape.detailMarkup}
      <circle cx="${geom.anchor.x}" cy="${geom.anchor.y}" r="4.5" class="gaia-map-zone-pin"/>
    `;

    const paths = Array.from(g.querySelectorAll<SVGPathElement>('.gaia-map-zone-halo, .gaia-map-zone-fill, .gaia-map-zone-stroke'));
    const pin = g.querySelector<SVGCircleElement>('.gaia-map-zone-pin')!;

    g.addEventListener('pointerenter', () => setHoveredWorld(world.id));
    g.addEventListener('pointerleave', () => scheduleClearHover());
    g.addEventListener('focus', () => setHoveredWorld(world.id));
    g.addEventListener('blur', () => scheduleClearHover());
    g.addEventListener('click', (event) => {
      event.stopPropagation();
      if (!world.available) {
        setHoveredWorld(world.id);
        return;
      }
      if (event.pointerType === 'touch' && hoveredWorldId !== world.id) {
        setHoveredWorld(world.id);
        return;
      }
      onSelectWorld(world);
    });
    g.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (world.available) onSelectWorld(world);
      }
    });

    zoneRefsById.set(world.id, { group: g, paths, pin, shape });
    zonesLayer.append(g);
  }

  // Dynamic pointer/callout line layer (non-interactive so hovering the pin never flickers)
  const calloutSvgLayer = document.createElementNS(SVG_NS, 'g');
  calloutSvgLayer.classList.add('gaia-map-callout-layer');
  calloutSvgLayer.setAttribute('aria-hidden', 'true');
  calloutSvgLayer.setAttribute('hidden', '');

  const calloutLine = document.createElementNS(SVG_NS, 'polyline');
  calloutLine.classList.add('gaia-map-callout-line');
  const calloutDot = document.createElementNS(SVG_NS, 'circle');
  calloutDot.classList.add('gaia-map-callout-dot');
  calloutDot.setAttribute('r', '5');
  const calloutPulse = document.createElementNS(SVG_NS, 'circle');
  calloutPulse.classList.add('gaia-map-callout-pulse');
  calloutPulse.setAttribute('r', '9');

  calloutSvgLayer.append(calloutLine, calloutPulse, calloutDot);
  svg.append(calloutSvgLayer);

  // "You are here" marker
  const youAreHere = document.createElementNS(SVG_NS, 'g');
  youAreHere.classList.add('gaia-map-user-pin');
  youAreHere.setAttribute('aria-hidden', 'true');
  youAreHere.innerHTML = `
    <circle cx="0" cy="0" r="11" class="gaia-map-user-pulse"/>
    <circle cx="0" cy="0" r="4.8" class="gaia-map-user-dot"/>
  `;
  svg.append(youAreHere);

  // Floating HTML callout button positioned at the end of the leader line
  const calloutBtn = document.createElement('button');
  calloutBtn.type = 'button';
  calloutBtn.className = 'gaia-map-callout-btn';
  calloutBtn.hidden = true;
  calloutBtn.addEventListener('pointerenter', () => {
    window.clearTimeout(clearHoverTimer);
  });
  calloutBtn.addEventListener('pointerleave', () => scheduleClearHover());
  calloutBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const world = GAIA_WORLDS.find((w) => w.id === hoveredWorldId);
    if (world?.available) {
      onSelectWorld(world);
    }
  });

  const hint = document.createElement('p');
  hint.className = 'gaia-minimap-hint';
  hint.textContent = 'Pasa el cursor por una zona del mapa y tócala para activar la guía.';

  stage.append(svg, calloutBtn);
  wrapper.append(stage, hint);
  container.append(wrapper);

  function scheduleClearHover() {
    window.clearTimeout(clearHoverTimer);
    clearHoverTimer = window.setTimeout(() => {
      setHoveredWorld(null);
    }, 95);
  }

  function applyZoneGeometry() {
    for (const world of GAIA_WORLDS) {
      const refs = zoneRefsById.get(world.id);
      if (!refs) continue;
      const geom = getWorldGeom(world);
      const pathD = currentStyle === 'aerial' ? refs.shape.aerialPath : refs.shape.minimalPath;
      for (const path of refs.paths) {
        path.setAttribute('d', pathD);
      }
      refs.pin.setAttribute('cx', String(geom.anchor.x));
      refs.pin.setAttribute('cy', String(geom.anchor.y));
    }
  }

  function renderCallout(world: GaiaWorldConfig, restartAnim: boolean) {
    const { anchor, callout } = getWorldGeom(world);
    calloutSvgLayer.style.setProperty('--callout-accent', world.accent);
    calloutLine.setAttribute(
      'points',
      `${anchor.x},${anchor.y} ${callout.elbowX},${callout.elbowY} ${callout.x},${callout.y}`,
    );
    calloutDot.setAttribute('cx', String(anchor.x));
    calloutDot.setAttribute('cy', String(anchor.y));
    calloutPulse.setAttribute('cx', String(anchor.x));
    calloutPulse.setAttribute('cy', String(anchor.y));
    calloutSvgLayer.removeAttribute('hidden');

    if (restartAnim) {
      calloutLine.classList.remove('is-drawn');
      void calloutLine.getBoundingClientRect();
      calloutLine.classList.add('is-drawn');
    }

    calloutBtn.style.setProperty('--callout-accent', world.accent);
    calloutBtn.style.left = `${(callout.x / MAP_W) * 100}%`;
    calloutBtn.style.top = `${(callout.y / MAP_H) * 100}%`;
    calloutBtn.dataset.align = callout.align;
    if (world.available) {
      delete calloutBtn.dataset.upcoming;
      calloutBtn.innerHTML = `
        <span class="gaia-map-callout-icon">${renderWorldIconSvg(world.icon)}</span>
        <span class="gaia-map-callout-label">${world.name}</span>
        <span class="gaia-map-callout-arrow" aria-hidden="true">→</span>
      `;
    } else {
      calloutBtn.dataset.upcoming = 'true';
      calloutBtn.innerHTML = `
        <span class="gaia-map-callout-icon">${renderWorldIconSvg(world.icon)}</span>
        <span class="gaia-map-callout-label">${world.name}</span>
      `;
    }
    calloutBtn.hidden = false;
  }

  function setHoveredWorld(worldId: GaiaWorldId | null) {
    window.clearTimeout(clearHoverTimer);
    const changed = hoveredWorldId !== worldId;
    hoveredWorldId = worldId;

    if (worldId) {
      wrapper.dataset.hasHover = 'true';
    } else {
      delete wrapper.dataset.hasHover;
    }

    for (const [id, refs] of zoneRefsById) {
      if (id === worldId) refs.group.dataset.hovered = 'true';
      else delete refs.group.dataset.hovered;
    }

    const world = worldId ? GAIA_WORLDS.find((w) => w.id === worldId) : undefined;
    if (!world) {
      calloutSvgLayer.setAttribute('hidden', '');
      calloutBtn.hidden = true;
      return;
    }

    renderCallout(world, changed);
  }

  function syncStates() {
    const activeWorld = resolveWorldByScene(activeSceneId);
    const pos = resolveMinimapLocationPoint(activeSceneId, currentStyle);
    youAreHere.setAttribute('transform', `translate(${pos.x}, ${pos.y})`);

    for (const world of GAIA_WORLDS) {
      const refs = zoneRefsById.get(world.id);
      if (!refs) continue;
      if (activeWorld?.id === world.id) refs.group.dataset.current = 'true';
      else delete refs.group.dataset.current;
      const isGuided = Boolean(
        guidedTargetId &&
        (world.targetSceneId === guidedTargetId || world.sceneIds.includes(guidedTargetId)),
      );
      if (isGuided) refs.group.dataset.guided = 'true';
      else delete refs.group.dataset.guided;
    }
  }

  syncStates();

  return {
    syncActiveScene(sceneId) {
      activeSceneId = sceneId;
      syncStates();
    },
    setGuidedTarget(targetId) {
      guidedTargetId = targetId;
      syncStates();
    },
    setStyle(style) {
      if (currentStyle === style) return;
      currentStyle = style;
      wrapper.dataset.mapStyle = style;
      applyZoneGeometry();
      syncStates();
      if (hoveredWorldId) {
        const world = GAIA_WORLDS.find((w) => w.id === hoveredWorldId);
        if (world) renderCallout(world, true);
      }
    },
    dispose() {
      window.clearTimeout(clearHoverTimer);
      delete container.dataset.worldMinimap;
      wrapper.remove();
    },
  };
}
