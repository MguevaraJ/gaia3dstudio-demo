import { UNI_QA_CATEGORIES, UNI_QA_ITEMS } from '../chat/uni-qa-data';
import { formatUsd } from '../tour/cart-store';
import { PRESENTATION_PEDESTAL, SELF_CHECKOUT_KIOSK } from '../tour/manifest';
import type { OverlaySettingKey } from '../ui/settings';
import {
  drawCoverImageRounded,
  drawMiniUniGlyph,
  type VrAssetCache,
} from './vr-assets';
import { drawVrIcon } from './vr-icons';
import {
  drawPhotoCard,
  drawSwitchRow,
  drawWrappedText,
  measureWrappedTextLines,
  type ScrolledHitHelper,
  type VrButtonSpec,
} from './vr-panel-primitives';
import {
  GAIA_VR_GALLERY,
  GAIA_VR_SLIDES,
  type VrHitRegion,
  type VrPanelActions,
  type VrPanelState,
} from './vr-panel-types';

export interface VrTabRenderEnv {
  ctx: CanvasRenderingContext2D;
  state: VrPanelState;
  actions: VrPanelActions;
  assets: VrAssetCache;
  hoveredId: string | null;
  contentLeft: number;
  contentW: number;
  startY: number;
  viewBottom: number;
  scrollHelper: ScrolledHitHelper;
  pushButton: (spec: VrButtonSpec) => void;
}

const SETTING_DEFS: ReadonlyArray<{
  key: OverlaySettingKey;
  label: string;
  desc: string;
  gaiaOnly?: boolean;
}> = [
  {
    key: 'points',
    label: 'Puntos de interés y ¿Sabías que?',
    desc: 'Marcadores interactivos, pantallas 3D y trivias.',
  },
  {
    key: 'arrows',
    label: 'Flechas de desplazamiento',
    desc: 'Controles en el suelo para avanzar entre escenas.',
  },
  {
    key: 'routeGuide',
    label: 'Línea guía de navegación',
    desc: 'Trazado curvo animado hacia el destino elegido.',
  },
  {
    key: 'quiz',
    label: 'Cuestionarios educativos',
    desc: 'Trivias en la tarjeta de puntos de interés.',
  },
  {
    key: 'products',
    label: 'Pines de productos 3D',
    desc: 'Etiquetas con miniatura y precio en 360°.',
    gaiaOnly: true,
  },
  {
    key: 'kiosk',
    label: 'Tótem 3D de Autopago',
    desc: 'Estación física interactiva en Paseo central.',
    gaiaOnly: true,
  },
  {
    key: 'smoothMotion',
    label: 'Transiciones y efectos suaves',
    desc: 'Animaciones del panel, flotación y parpadeo suave.',
  },
];

export function renderActivePanelTabContent(env: VrTabRenderEnv): number {
  switch (env.state.activeTab) {
    case 'map':
      return renderMapTab(env);
    case 'products':
      return renderProductsTab(env);
    case 'gallery':
      return renderGalleryTab(env);
    case 'qa':
      return renderQaTab(env);
    case 'settings':
      return renderSettingsTab(env);
    case 'card':
      return renderGaiaDetailTab(env);
  }
}

function renderMapTab(env: VrTabRenderEnv): number {
  const { ctx, state, actions, assets, hoveredId, contentLeft, contentW, scrollHelper, pushButton } = env;
  const isUni = state.experience.id === 'universal';
  let y = env.startY;

  // .scene-heading matching PC #tour-map with clean word-wrap
  const progressStr = `${String(state.sceneIndex + 1).padStart(2, '0')} / ${String(state.totalScenes).padStart(2, '0')}`;
  const overlinePrefix = state.visitorName ? `HOLA, ${state.visitorName.toUpperCase()} · ` : '';
  const headTextW = Math.max(120, contentW - 104);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isUni ? '#8ad8ff' : '#9ef5ea';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(`${overlinePrefix}RECORRIDO 360° / ${progressStr}`, contentLeft, y + 11, headTextW);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px system-ui, sans-serif';
  const sceneHeadingLines = measureWrappedTextLines(ctx, state.currentScene.name, headTextW, 2);
  let headingLineY = y + 35;
  for (const hl of sceneHeadingLines) {
    ctx.fillText(hl, contentLeft, headingLineY);
    headingLineY += 25;
  }

  pushButton({
    id: 'map-prev-scene',
    x: contentLeft + contentW - 92,
    y: y + 4,
    w: 42,
    h: 42,
    label: '',
    hitLabel: 'Escena anterior',
    icon: 'arrowLeft',
    isUniversal: isUni,
    onSelect: actions.onPrevScene,
  });
  pushButton({
    id: 'map-next-scene',
    x: contentLeft + contentW - 42,
    y: y + 4,
    w: 42,
    h: 42,
    label: '',
    hitLabel: 'Escena siguiente',
    icon: 'arrowRight',
    isUniversal: isUni,
    onSelect: actions.onNextScene,
  });
  y += Math.max(58, 22 + sceneHeadingLines.length * 25 + 10);

  if (state.guidedTargetId && state.guidedTargetName) {
    pushButton({
      id: 'map-cancel-guide',
      x: contentLeft,
      y,
      w: contentW,
      h: 44,
      label: `Ruta hacia ${state.guidedTargetName} · Cancelar`,
      icon: 'routeDot',
      isUniversal: isUni,
      accent: isUni ? 'coral' : 'gold',
      fontSize: 16,
      onSelect: actions.onCancelGuide,
    });
    y += 54;
  }

  const categories = state.experience.categories;
  const selectedCat = categories?.find((c) => c.id === state.selectedCategoryId) ?? null;

  if (categories?.length && !selectedCat) {
    // 2-column photo cards fitted dynamically so all categories show in a single glance without scrolling
    const cols = 2;
    const gap = 10;
    const rows = Math.max(1, Math.ceil(categories.length / cols));
    const availH = Math.max(240, env.viewBottom - y - 4);
    const cardW = (contentW - gap) / cols;
    const cardH = Math.max(64, Math.floor((availH - (rows - 1) * gap) / rows));

    categories.forEach((cat, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = contentLeft + col * (cardW + gap);
      const cy = y + row * (cardH + gap);
      const isCurrentCat = cat.sceneIds.includes(state.currentScene.id);
      const repId = cat.sceneIds[0];
      const thumb = repId
        ? (scrollHelper.isVisible(cy, cardH)
            ? assets.getScenePreview(state.panoramaPath, repId)
            : null) ?? assets.getSceneThumb(state.panoramaPath, repId)
        : null;
      const total = cat.sceneIds.length;

      drawPhotoCard(ctx, scrollHelper, hoveredId, {
        id: `cat-${cat.id}`,
        x: cx,
        y: cy,
        w: cardW,
        h: cardH,
        img: thumb,
        title: cat.name,
        subtitle: `${total} ${total === 1 ? 'lugar' : 'lugares'}`,
        centered: true,
        titleFontSize: 20,
        active: isCurrentCat,
        isUniversal: isUni,
        onSelect: () => actions.onSelectCategory(cat),
      });
    });

    y += rows * cardH + (rows - 1) * gap;
  } else {
    if (selectedCat) {
      pushButton({
        id: 'cat-back',
        x: contentLeft,
        y,
        w: 148,
        h: 36,
        label: 'Categorías',
        icon: 'arrowLeft',
        isUniversal: isUni,
        fontSize: 15.5,
        onSelect: () => actions.onSelectCategory(null),
      });
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '700 18.5px system-ui, sans-serif';
      const catTitleMaxW = Math.max(100, contentW - 162);
      const catTitleLines = measureWrappedTextLines(ctx, selectedCat.name, catTitleMaxW, 2);
      const catBaseY = catTitleLines.length > 1 ? y + 9 : y + 18;
      for (let i = 0; i < catTitleLines.length; i++) {
        ctx.fillText(catTitleLines[i], contentLeft + 160, catBaseY + i * 20);
      }
      y += Math.max(44, catTitleLines.length * 20 + 12);
    }

    const listScenes = selectedCat
      ? state.experience.scenes.filter((s) => selectedCat.sceneIds.includes(s.id))
      : state.experience.scenes;

    const cols = 2;
    const gap = 8;
    const rows = Math.max(1, Math.ceil(listScenes.length / cols));
    const availH = Math.max(220, env.viewBottom - y - 4);
    const cardW = (contentW - gap) / cols;
    const cardH = Math.max(54, Math.floor((availH - (rows - 1) * gap) / rows));

    listScenes.forEach((sc, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = contentLeft + col * (cardW + gap);
      const cy = y + row * (cardH + gap);
      const isHere = sc.id === state.currentScene.id;
      const isGuided = state.guidedTargetId === sc.id;
      const thumb =
        (scrollHelper.isVisible(cy, cardH)
          ? assets.getScenePreview(state.panoramaPath, sc.id)
          : null) ?? assets.getSceneThumb(state.panoramaPath, sc.id);

      // Matching PC: clicking a scene card guides you along the 3D route; corner pill jumps immediately
      drawPhotoCard(ctx, scrollHelper, hoveredId, {
        id: `scene-card-${sc.id}`,
        x: cx,
        y: cy,
        w: cardW,
        h: cardH,
        img: thumb,
        title: sc.name,
        subtitle: isHere ? 'Estás aquí' : isGuided ? 'Ruta activa' : '',
        centered: true,
        titleFontSize: 18.5,
        active: isHere || isGuided,
        isUniversal: isUni,
        onSelect: () => {
          if (!isHere) actions.onGuideToScene(sc.id);
        },
        secondaryAction: isHere
          ? undefined
          : {
              id: `scene-jump-${sc.id}`,
              icon: 'arrowRight',
              hitLabel: `Ir directamente a ${sc.name}`,
              onSelect: () => actions.onNavigateScene(sc.id),
            },
      });
    });

    y += rows * cardH + (rows - 1) * gap;
  }

  return y;
}

export function renderMapPointControl(opts: {
  ctx: CanvasRenderingContext2D;
  hits: VrHitRegion[];
  state: VrPanelState;
  actions: VrPanelActions;
  hoveredId: string | null;
  x: number;
  y: number;
  w: number;
  h: number;
  viewTop: number;
  viewBottom: number;
  panelW: number;
}) {
  const { ctx, hits, state, actions, hoveredId, x, y, w, h, viewTop, viewBottom, panelW } = opts;
  const points = state.currentScene.points;
  if (!points.length) return;

  const isUni = state.experience.id === 'universal';
  const open = state.pointPickerOpen;
  const btnId = 'map-point-picker-toggle';
  const btnHov = hoveredId === btnId;

  // Fixed bottom bar matching #gaia-point-control in non-VR #tour-map
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 13);
  ctx.fillStyle =
    btnHov || open
      ? isUni
        ? 'rgba(29, 68, 158, 0.86)'
        : 'rgba(38, 74, 64, 0.88)'
      : isUni
        ? 'rgba(15, 36, 88, 0.76)'
        : 'rgba(22, 44, 38, 0.76)';
  ctx.fill();
  ctx.lineWidth = btnHov || open ? 2.2 : 1.4;
  ctx.strokeStyle =
    btnHov || open
      ? isUni
        ? '#67d8ff'
        : '#9ef5ea'
      : isUni
        ? 'rgba(146, 216, 255, 0.36)'
        : 'rgba(194, 232, 218, 0.34)';
  ctx.stroke();

  // Left framed crosshair badge (#gaia-point-control svg)
  const badgeSize = 28;
  const badgeX = x + 10;
  const badgeY = y + (h - badgeSize) * 0.5;
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeSize, badgeSize, 8);
  ctx.fillStyle = isUni ? 'rgba(11, 26, 68, 0.92)' : 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = isUni ? 'rgba(126, 214, 255, 0.48)' : 'rgba(194, 232, 218, 0.36)';
  ctx.stroke();
  drawVrIcon(
    ctx,
    'crosshair',
    badgeX + badgeSize * 0.5,
    badgeY + badgeSize * 0.5,
    17,
    isUni ? '#79dcff' : '#9ef5ea',
  );

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '650 17px system-ui, sans-serif';
  ctx.fillText('Señalar', badgeX + badgeSize + 11, y + h * 0.5);

  drawVrIcon(
    ctx,
    open ? 'chevronUp' : 'chevronDown',
    x + w - 20,
    y + h * 0.5,
    16,
    open && isUni ? '#ff857a' : isUni ? '#79dcff' : '#9ef5ea',
  );

  hits.push({
    id: btnId,
    x,
    y,
    w,
    h,
    label: 'Señalar',
    onSelect: actions.onTogglePointPicker,
  });

  if (!open) return;

  // Backdrop so clicking outside the open dropdown dismisses it like native <select>
  hits.push({
    id: 'map-point-picker-backdrop',
    x: 10,
    y: viewTop,
    w: panelW - 20,
    h: Math.max(10, y - viewTop - 2),
    label: 'Cerrar menú Señalar',
    onSelect: actions.onTogglePointPicker,
  });

  const pad = 7;
  const optGap = 4;
  const optInnerW = w - pad * 2 - 24;
  ctx.font = '550 16px system-ui, sans-serif';
  const measuredOpts = points.map((pt) => {
    const label = pt.trivia
      ? `Trivia · ${pt.label}`
      : pt.curiosity
        ? `¿Sabías que…? · ${pt.label}`
        : pt.label;
    const lines = measureWrappedTextLines(ctx, label, optInnerW, 2);
    const optH = Math.max(42, lines.length * 21 + 16);
    return { pt, label, lines, optH };
  });

  const totalOptsH =
    measuredOpts.reduce((acc, item) => acc + item.optH, 0) +
    Math.max(0, measuredOpts.length - 1) * optGap;
  const pickerH = totalOptsH + pad * 2;
  const pickerY = Math.max(viewTop + 4, y - 8 - pickerH);
  const clampedPickerH = Math.min(pickerH, Math.max(56, viewBottom - pickerY));

  // Floating ::picker(select) popover surface
  ctx.save();
  ctx.shadowColor = 'rgba(3, 8, 24, 0.76)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.roundRect(x, pickerY, w, clampedPickerH, 14);
  ctx.fillStyle = isUni ? 'rgba(9, 22, 58, 0.98)' : 'rgba(18, 35, 30, 0.98)';
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(x, pickerY, w, clampedPickerH, 14);
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = isUni ? 'rgba(126, 214, 255, 0.65)' : 'rgba(158, 245, 234, 0.56)';
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 2, pickerY + 2, w - 4, clampedPickerH - 4, 12);
  ctx.clip();

  let oy = pickerY + pad;
  measuredOpts.forEach(({ pt, label, lines, optH }, idx) => {
    if (oy + optH > pickerY + clampedPickerH + 2) return;
    const optId = `map-point-opt-${idx}`;
    const hov = hoveredId === optId;
    const optX = x + pad;
    const optW = w - pad * 2;

    if (hov) {
      ctx.beginPath();
      ctx.roundRect(optX, oy, optW, optH, 9);
      ctx.fillStyle = isUni ? 'rgba(38, 86, 184, 0.86)' : 'rgba(42, 82, 70, 0.88)';
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = isUni ? 'rgba(146, 220, 255, 0.6)' : 'rgba(158, 245, 234, 0.55)';
      ctx.stroke();
    }

    ctx.fillStyle = hov ? '#ffffff' : isUni ? '#eef6ff' : '#f3fbf8';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '550 16px system-ui, sans-serif';
    const firstLineY = oy + (optH - (lines.length - 1) * 21) * 0.5;
    for (let li = 0; li < lines.length; li++) {
      ctx.fillText(lines[li], optX + 12, firstLineY + li * 21);
    }

    hits.push({
      id: optId,
      x: optX,
      y: oy,
      w: optW,
      h: optH,
      label,
      onSelect: () => actions.onSelectPoint(pt),
    });

    oy += optH + optGap;
  });

  ctx.restore();
}

function renderQaTab(env: VrTabRenderEnv): number {
  const { ctx, state, actions, hoveredId, contentLeft, contentW, scrollHelper, pushButton } = env;
  const isUni = state.experience.id === 'universal';
  let y = env.startY;

  if (isUni) {
    // Exact .uni-qa-hero from uni-qa.ts / uni-qa.css
    const heroH = 82;
    if (scrollHelper.isVisible(y, heroH)) {
      ctx.beginPath();
      ctx.roundRect(contentLeft, y, contentW, heroH, 15);
      const heroBg = ctx.createLinearGradient(contentLeft, y, contentLeft + contentW, y + heroH);
      heroBg.addColorStop(0, 'rgba(20, 48, 118, 0.82)');
      heroBg.addColorStop(1, 'rgba(10, 24, 62, 0.92)');
      ctx.fillStyle = heroBg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(132, 216, 255, 0.38)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // .uni-qa-avatar square badge
      const avX = contentLeft + 12;
      const avY = y + 18;
      ctx.beginPath();
      ctx.roundRect(avX, avY, 46, 46, 12);
      ctx.fillStyle = 'rgba(11, 26, 68, 0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(126, 214, 255, 0.55)';
      ctx.stroke();
      drawMiniUniGlyph(ctx, avX + 23, avY + 23, 30, true);

      const tx = contentLeft + 70;
      const tw = contentW - 82;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#8ad8ff';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText('PREGUNTAS FRECUENTES · UNI', tx, y + 20, tw);

      ctx.fillStyle = '#eef6ff';
      ctx.font = '600 15px system-ui, sans-serif';
      const greet = state.visitorName
        ? `¡Hola, ${state.visitorName}! Toca cualquier consulta.`
        : '¡Hola! Toca una consulta para ver la respuesta.';
      ctx.fillText(greet, tx, y + 43, tw);

      ctx.fillStyle = '#9ce6ff';
      ctx.font = '500 14px system-ui, sans-serif';
      ctx.fillText(`Ubicación actual: ${state.currentScene.name}`, tx, y + 64, tw);
    }
    y += heroH + 10;

    // .uni-qa-filters pill row
    const gap = 6;
    const pillW = (contentW - gap * (UNI_QA_CATEGORIES.length - 1)) / UNI_QA_CATEGORIES.length;
    UNI_QA_CATEGORIES.forEach((cat, idx) => {
      pushButton({
        id: `qa-cat-${cat.id}`,
        x: contentLeft + idx * (pillW + gap),
        y,
        w: pillW,
        h: 36,
        label: cat.label,
        active: state.qaCategory === cat.id,
        isUniversal: true,
        fontSize: 14,
        onSelect: () => actions.onSelectQaCategory(cat.id),
      });
    });
    y += 48;

    const items =
      state.qaCategory === 'all'
        ? UNI_QA_ITEMS
        : UNI_QA_ITEMS.filter((i) => i.categoryId === state.qaCategory);

    const qaCtx = {
      scene: state.currentScene,
      scenes: state.experience.scenes,
      categories: state.experience.categories ?? [],
      visitorName: state.visitorName,
    };

    for (const item of items) {
      const expanded = state.expandedQaId === item.id;
      const qLines = measureWrappedTextLines(ctx, item.question, contentW - 126, 2);
      const headH = Math.max(54, qLines.length * 21 + 22);

      let answerLines: string[] = [];
      let answerH = 0;
      if (expanded) {
        const answerText = typeof item.answer === 'function' ? item.answer(qaCtx) : item.answer;
        ctx.font = '500 15.5px system-ui, sans-serif';
        answerLines = measureWrappedTextLines(ctx, answerText, contentW - 36, 9);
        answerH = answerLines.length * 22 + 46;
      }

      const cardH = headH + answerH;
      if (scrollHelper.isVisible(y, cardH)) {
        const isHov = hoveredId === `qa-item-${item.id}`;
        ctx.beginPath();
        ctx.roundRect(contentLeft, y, contentW, cardH, 14);
        ctx.fillStyle = expanded
          ? 'rgba(16, 38, 96, 0.95)'
          : isHov
            ? 'rgba(20, 46, 110, 0.88)'
            : 'rgba(11, 26, 66, 0.84)';
        ctx.fill();
        ctx.lineWidth = expanded ? 2 : 1.2;
        ctx.strokeStyle = expanded
          ? '#5ad4ff'
          : isHov
            ? 'rgba(126, 214, 255, 0.65)'
            : 'rgba(146, 216, 255, 0.28)';
        ctx.stroke();

        // Tag pill (.uni-qa-q-tag)
        ctx.font = '700 12px system-ui, sans-serif';
        const tagW = Math.min(88, ctx.measureText(item.tag).width + 18);
        const tagY = y + (headH - 24) * 0.5;
        ctx.beginPath();
        ctx.roundRect(contentLeft + 12, tagY, tagW, 24, 12);
        ctx.fillStyle = 'rgba(79, 210, 255, 0.18)';
        ctx.fill();
        ctx.fillStyle = '#8ee4ff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.tag, contentLeft + 12 + tagW * 0.5, tagY + 12, tagW - 8);

        // Question text
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '650 16px system-ui, sans-serif';
        let qy = y + (headH - (qLines.length - 1) * 20) * 0.5;
        for (const ql of qLines) {
          ctx.fillText(ql, contentLeft + 22 + tagW, qy, contentW - tagW - 56);
          qy += 20;
        }

        // Vector Chevron
        drawVrIcon(
          ctx,
          expanded ? 'chevronUp' : 'chevronDown',
          contentLeft + contentW - 22,
          y + headH * 0.5,
          17,
          '#7ee0ff',
        );

        scrollHelper.pushHit({
          id: `qa-item-${item.id}`,
          x: contentLeft,
          y,
          w: contentW,
          h: headH,
          label: item.question,
          onSelect: () => actions.onToggleQaItem(item.id),
        });

        if (expanded) {
          // Divider + "[U] Uni responde" author header
          ctx.fillStyle = 'rgba(132, 216, 255, 0.22)';
          ctx.fillRect(contentLeft + 14, y + headH, contentW - 28, 1);

          drawMiniUniGlyph(ctx, contentLeft + 24, y + headH + 18, 17, true);
          ctx.textAlign = 'left';
          ctx.fillStyle = '#8ee4ff';
          ctx.font = '700 13.5px system-ui, sans-serif';
          const authorTxt = state.visitorName ? `Uni responde a ${state.visitorName}` : 'Uni responde';
          ctx.fillText(authorTxt, contentLeft + 38, y + headH + 18);

          ctx.fillStyle = '#eaf5ff';
          ctx.font = '500 15.5px system-ui, sans-serif';
          let ay = y + headH + 42;
          for (const al of answerLines) {
            ctx.fillText(al, contentLeft + 16, ay);
            ay += 22;
          }
        }
      }
      y += cardH + 8;
    }

    return y;
  }

  // Gaia Chat View (#gaia-chat)
  const presets = [
    '¿Dónde estoy?',
    '¿Qué productos hay?',
    ...(SELF_CHECKOUT_KIOSK.enabled ? ['¿Cómo funciona el Autopago?'] : []),
    '¿Adónde puedo ir?',
  ];
  presets.forEach((q, i) => {
    pushButton({
      id: `gaia-q-${i}`,
      x: contentLeft,
      y,
      w: contentW,
      h: 42,
      label: q,
      align: 'left',
      isUniversal: false,
      fontSize: 16,
      onSelect: () => actions.onAskGaiaPreset(q),
    });
    y += 48;
  });
  y += 6;

  for (const msg of state.gaiaChatHistory) {
    ctx.font = '500 16px system-ui, sans-serif';
    const bubbleW = contentW - 44;
    const lines = measureWrappedTextLines(ctx, msg.text, bubbleW - 28, 6);
    const bh = lines.length * 22 + 26;
    const bx = msg.isBot ? contentLeft : contentLeft + 44;
    if (scrollHelper.isVisible(y, bh)) {
      ctx.beginPath();
      ctx.roundRect(bx, y, bubbleW, bh, 14);
      ctx.fillStyle = msg.isBot ? 'rgba(20, 46, 39, 0.88)' : 'rgba(54, 118, 98, 0.90)';
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f2fff9';
      let ty = y + 20;
      for (const l of lines) {
        ctx.fillText(l, bx + 14, ty);
        ty += 22;
      }
    }
    y += bh + 8;
  }

  return y;
}

function renderProductsTab(env: VrTabRenderEnv): number {
  const { ctx, state, actions, assets, hoveredId, contentLeft, contentW, scrollHelper, pushButton } = env;
  let y = env.startY;

  ctx.textAlign = 'left';
  ctx.fillStyle = '#9ef5ea';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(
    state.productSubView === 'cart'
      ? SELF_CHECKOUT_KIOSK.enabled
        ? 'AUTOPAGO GAIA'
        : 'CARRITO DE PRODUCTOS'
      : 'OBJETOS EN UBICACIÓN',
    contentLeft,
    y + 12,
  );
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText(
    state.productSubView === 'cart' ? 'Tu carrito' : state.currentScene.name,
    contentLeft,
    y + 36,
    contentW - 150,
  );

  pushButton({
    id: 'prod-toggle-subview',
    x: contentLeft + contentW - 144,
    y: y + 2,
    w: 144,
    h: 44,
    label: state.productSubView === 'cart' ? 'Catálogo' : `(${state.cartCount})`,
    hitLabel: state.productSubView === 'cart' ? 'Volver al catálogo' : 'Abrir carrito de productos',
    icon: state.productSubView === 'cart' ? 'arrowLeft' : 'cart',
    isUniversal: false,
    accent: state.cartCount > 0 && state.productSubView === 'catalog' ? 'gold' : 'neutral',
    fontSize: 16,
    onSelect: () =>
      actions.onSetProductSubView(state.productSubView === 'cart' ? 'catalog' : 'cart'),
  });
  y += 58;

  if (state.checkoutConfirmMessage) {
    if (scrollHelper.isVisible(y, 44)) {
      ctx.fillStyle = 'rgba(36, 128, 96, 0.36)';
      ctx.beginPath();
      ctx.roundRect(contentLeft, y, contentW, 44, 12);
      ctx.fill();
      drawVrIcon(ctx, 'check', contentLeft + 22, y + 22, 17, '#7ef5c8');
      ctx.fillStyle = '#7ef5c8';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText(state.checkoutConfirmMessage, contentLeft + 38, y + 22, contentW - 50);
    }
    y += 52;
  }

  if (state.productSubView === 'cart') {
    if (state.cartItems.length === 0) {
      ctx.fillStyle = '#d4f3ec';
      ctx.font = '500 16px system-ui, sans-serif';
      return drawWrappedText(
        ctx,
        'Tu carrito está vacío. Agrega productos desde las tarjetas del catálogo.',
        contentLeft,
        y + 18,
        contentW,
        24,
        3,
      );
    }

    state.cartItems.forEach((item, idx) => {
      const rowH = 78;
      if (scrollHelper.isVisible(y, rowH)) {
        ctx.beginPath();
        ctx.roundRect(contentLeft, y, contentW, rowH, 14);
        ctx.fillStyle = 'rgba(20, 44, 38, 0.76)';
        ctx.fill();

        const thumb = assets.getProductThumb(item.product.model);
        if (thumb) {
          drawCoverImageRounded(
            ctx,
            thumb,
            thumb.naturalWidth,
            thumb.naturalHeight,
            contentLeft + 10,
            y + 10,
            66,
            58,
            10,
          );
        }

        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 17px system-ui, sans-serif';
        ctx.fillText(item.product.label, contentLeft + 88, y + 28, contentW - 224);
        ctx.fillStyle = '#ffe29e';
        ctx.font = '600 15px system-ui, sans-serif';
        ctx.fillText(
          `${formatUsd(item.product.price * item.quantity)} (${item.quantity}×)`,
          contentLeft + 88,
          y + 54,
        );
      }

      pushButton({
        id: `cart-dec-${idx}`,
        x: contentLeft + contentW - 104,
        y: y + 18,
        w: 42,
        h: 42,
        label: '−',
        isUniversal: false,
        onSelect: () => actions.onAdjustCartQty(item.product, item.sceneName, -1),
      });
      pushButton({
        id: `cart-inc-${idx}`,
        x: contentLeft + contentW - 52,
        y: y + 18,
        w: 42,
        h: 42,
        label: '+',
        isUniversal: false,
        onSelect: () => actions.onAdjustCartQty(item.product, item.sceneName, 1),
      });
      y += rowH + 10;
    });

    if (scrollHelper.isVisible(y, 82)) {
      ctx.beginPath();
      ctx.roundRect(contentLeft, y, contentW, 78, 14);
      ctx.fillStyle = 'rgba(15, 34, 29, 0.88)';
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#c9ede4';
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.fillText(
        `Subtotal ${state.cartSubtotalFormatted} · IVA ${state.cartTaxFormatted}`,
        contentLeft + 14,
        y + 26,
      );
      ctx.fillStyle = '#ffe29e';
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillText(`Total: ${state.cartTotalFormatted} USD`, contentLeft + 14, y + 56);
    }
    y += 90;

    if (SELF_CHECKOUT_KIOSK.enabled) {
      pushButton({
        id: 'cart-pay-now',
        x: contentLeft,
        y,
        w: contentW,
        h: 50,
        label: `Pagar en Autopago 3D (${state.cartTotalFormatted})`,
        icon: 'check',
        isUniversal: false,
        accent: 'gold',
        fontSize: 17,
        onSelect: actions.onQuickCheckout,
      });
      return y + 60;
    }
    return y;
  }

  const list = state.currentScene.products;
  if (!list.length) {
    ctx.fillStyle = '#d4f3ec';
    ctx.font = '500 16px system-ui, sans-serif';
    return drawWrappedText(
      ctx,
      'No hay objetos 3D en esta escena. Visita Pórtico o Paseo central.',
      contentLeft,
      y + 18,
      contentW,
      24,
      3,
    );
  }

  list.forEach((prod, idx) => {
    const cardH = 112;
    if (scrollHelper.isVisible(y, cardH)) {
      const hovered = hoveredId === `prod-card-${idx}`;
      ctx.beginPath();
      ctx.roundRect(contentLeft, y, contentW, cardH, 16);
      ctx.fillStyle = hovered ? 'rgba(34, 68, 58, 0.84)' : 'rgba(20, 42, 36, 0.74)';
      ctx.fill();
      ctx.strokeStyle = hovered ? '#ffffff' : 'rgba(184, 232, 218, 0.34)';
      ctx.stroke();

      const thumb = assets.getProductThumb(prod.model);
      if (thumb) {
        drawCoverImageRounded(
          ctx,
          thumb,
          thumb.naturalWidth,
          thumb.naturalHeight,
          contentLeft + 10,
          y + 10,
          96,
          cardH - 20,
          12,
        );
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.fillText(prod.label, contentLeft + 118, y + 28, contentW - 236);
      ctx.fillStyle = '#ffe29e';
      ctx.font = '700 17px system-ui, sans-serif';
      ctx.fillText(formatUsd(prod.price), contentLeft + 118, y + 54);
      ctx.fillStyle = '#bfe8de';
      ctx.font = '500 14px system-ui, sans-serif';
      ctx.fillText(prod.material, contentLeft + 118, y + 80, contentW - 236);

      scrollHelper.pushHit({
        id: `prod-card-${idx}`,
        x: contentLeft,
        y,
        w: contentW - 118,
        h: cardH,
        label: prod.label,
        onSelect: () => actions.onSelectProduct(prod),
      });
    }

    pushButton({
      id: `prod-add-${idx}`,
      x: contentLeft + contentW - 108,
      y: y + 32,
      w: 98,
      h: 48,
      label: '+ Carrito',
      isUniversal: false,
      accent: 'gold',
      fontSize: 15,
      onSelect: () => actions.onAddToCart(prod),
    });
    y += cardH + 12;
  });

  return y;
}

function renderGalleryTab(env: VrTabRenderEnv): number {
  const { ctx, state, actions, assets, hoveredId, contentLeft, contentW, scrollHelper, pushButton } = env;
  let y = env.startY;

  const activeItem = GAIA_VR_GALLERY.find((g) => g.id === state.activeGalleryItemId) ?? null;
  if (activeItem) {
    pushButton({
      id: 'gal-back',
      x: contentLeft,
      y,
      w: 150,
      h: 42,
      label: 'Galería',
      icon: 'arrowLeft',
      isUniversal: false,
      fontSize: 16,
      onSelect: () => actions.onOpenGalleryItem(null),
    });
    pushButton({
      id: 'gal-go-scene',
      x: contentLeft + contentW - 170,
      y,
      w: 170,
      h: 42,
      label: 'Ir a escena',
      trailingIcon: 'arrowRight',
      isUniversal: false,
      accent: 'gold',
      fontSize: 16,
      onSelect: () => actions.onNavigateScene(activeItem.sceneId),
    });
    y += 54;

    const stageH = 220;
    if (scrollHelper.isVisible(y, stageH)) {
      const img =
        assets.getScenePreview(state.panoramaPath, activeItem.sceneId) ??
        assets.getSceneThumb(state.panoramaPath, activeItem.sceneId);
      if (img) {
        drawCoverImageRounded(
          ctx,
          img,
          img.naturalWidth,
          img.naturalHeight,
          contentLeft,
          y,
          contentW,
          stageH,
          16,
        );
      }
    }
    y += stageH + 16;

    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText(activeItem.title, contentLeft, y + 16, contentW);
    ctx.fillStyle = '#daf3ec';
    ctx.font = '500 16px system-ui, sans-serif';
    return drawWrappedText(ctx, activeItem.caption, contentLeft, y + 46, contentW, 23, 4) + 12;
  }

  const cols = 2;
  const gap = 12;
  const cardW = (contentW - gap) / cols;
  const cardH = Math.round(cardW * 0.85);

  GAIA_VR_GALLERY.forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = contentLeft + col * (cardW + gap);
    const cy = y + row * (cardH + gap);
    const thumb =
      (scrollHelper.isVisible(cy, cardH)
        ? assets.getScenePreview(state.panoramaPath, item.sceneId)
        : null) ?? assets.getSceneThumb(state.panoramaPath, item.sceneId);

    drawPhotoCard(ctx, scrollHelper, hoveredId, {
      id: `gal-item-${item.id}`,
      x: cx,
      y: cy,
      w: cardW,
      h: cardH,
      img: thumb,
      title: item.title,
      subtitle: item.kind === 'video' ? 'Secuencia visual' : 'Captura panorámica',
      topPill: item.kind === 'video' ? 'Video' : 'Foto',
      topPillIcon: item.kind === 'video' ? 'play' : 'image',
      isUniversal: false,
      onSelect: () => actions.onOpenGalleryItem(item.id),
    });
  });

  return y + Math.ceil(GAIA_VR_GALLERY.length / cols) * (cardH + gap);
}

function renderSettingsTab(env: VrTabRenderEnv): number {
  const { ctx, state, actions, hoveredId, contentLeft, contentW, scrollHelper, pushButton } = env;
  const isUni = state.experience.id === 'universal';
  let y = env.startY;

  const showKioskSetting =
    state.experience.enableGaiaExtras &&
    (SELF_CHECKOUT_KIOSK.enabled || PRESENTATION_PEDESTAL.enabled);
  const visibleDefs = SETTING_DEFS.filter((d) => {
    if (d.key === 'kiosk') return showKioskSetting;
    return !d.gaiaOnly || state.experience.enableGaiaExtras;
  });
  const overlayOnly = visibleDefs.filter((d) => d.key !== 'smoothMotion');
  const activeCount = overlayOnly.filter((d) => state.overlaySettings[d.key]).length;
  const allOn = activeCount === overlayOnly.length;

  ctx.textAlign = 'left';
  ctx.fillStyle = isUni ? '#7ee0ff' : '#9ef5ea';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(`PREFERENCIAS · ${activeCount}/${overlayOnly.length} CAPAS`, contentLeft, y + 12);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('Configuración', contentLeft, y + 36);

  pushButton({
    id: 'settings-clean-view',
    x: contentLeft + contentW - 166,
    y: y + 4,
    w: 166,
    h: 42,
    label: allOn ? 'Vista limpia' : 'Mostrar todas',
    isUniversal: isUni,
    fontSize: 15,
    onSelect: actions.onToggleCleanView,
  });
  y += 56;

  // Volume control bar inside Settings (using speaker SVGs instead of emojis)
  const volPct = state.muted ? 0 : Math.round(state.volume * 100);
  pushButton({
    id: 'set-vol-down',
    x: contentLeft,
    y,
    w: 62,
    h: 44,
    label: '−',
    hitLabel: 'Bajar volumen',
    icon: 'speakerLow',
    isUniversal: isUni,
    fontSize: 17,
    onSelect: () => actions.onAdjustVolume(-0.15),
  });
  pushButton({
    id: 'set-vol-mute',
    x: contentLeft + 70,
    y,
    w: contentW - 140,
    h: 44,
    label: state.muted || volPct === 0 ? 'Sonido silenciado' : `Volumen: ${volPct}%`,
    icon: state.muted || volPct === 0 ? 'speakerMuted' : 'speakerHigh',
    iconColor: state.muted || volPct === 0 ? '#ffb4ab' : undefined,
    isUniversal: isUni,
    fontSize: 16,
    onSelect: actions.onToggleMute,
  });
  pushButton({
    id: 'set-vol-up',
    x: contentLeft + contentW - 62,
    y,
    w: 62,
    h: 44,
    label: '+',
    hitLabel: 'Subir volumen',
    icon: 'speakerHigh',
    isUniversal: isUni,
    fontSize: 17,
    onSelect: () => actions.onAdjustVolume(0.15),
  });
  y += 56;

  for (const def of visibleDefs) {
    drawSwitchRow(ctx, scrollHelper, hoveredId, {
      id: `setting-${def.key}`,
      x: contentLeft,
      y,
      w: contentW,
      h: 66,
      label: def.label,
      description: def.desc,
      checked: state.overlaySettings[def.key],
      isUniversal: isUni,
      onToggle: () => actions.onToggleSetting(def.key),
    });
    y += 74;
  }

  pushButton({
    id: 'settings-reset',
    x: contentLeft,
    y: y + 4,
    w: contentW,
    h: 44,
    label: 'Restablecer valores por defecto',
    isUniversal: isUni,
    fontSize: 16,
    onSelect: actions.onResetSettings,
  });
  return y + 56;
}

function renderGaiaDetailTab(env: VrTabRenderEnv): number {
  const { ctx, state, actions, assets, contentLeft, contentW, scrollHelper, pushButton } = env;
  let y = env.startY;
  ctx.textAlign = 'left';

  if (state.activePresentation) {
    const slide = GAIA_VR_SLIDES[state.activePresentation.slideIndex] ?? GAIA_VR_SLIDES[0];
    ctx.fillStyle = '#9ef5ea';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(slide.kicker, contentLeft, y + 14);
    y += 34;

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 23px system-ui, sans-serif';
    y = drawWrappedText(ctx, slide.title, contentLeft, y + 12, contentW, 28, 2) + 10;

    ctx.fillStyle = '#e5fbf6';
    ctx.font = '500 17px system-ui, sans-serif';
    y = drawWrappedText(ctx, slide.summary, contentLeft, y + 8, contentW, 25, 5) + 14;

    for (const m of slide.metrics) {
      ctx.fillStyle = '#9ef5ea';
      ctx.beginPath();
      ctx.arc(contentLeft + 11, y + 11, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe29e';
      ctx.font = '700 16px system-ui, sans-serif';
      ctx.fillText(m, contentLeft + 24, y + 12);
      y += 28;
    }
    y += 14;

    const btnW = (contentW - 12) * 0.5;
    pushButton({
      id: 'slide-prev',
      x: contentLeft,
      y,
      w: btnW,
      h: 48,
      label: 'Anterior',
      icon: 'arrowLeft',
      isUniversal: false,
      fontSize: 16,
      onSelect: () => actions.onSlideStep(-1),
    });
    pushButton({
      id: 'slide-next',
      x: contentLeft + btnW + 12,
      y,
      w: btnW,
      h: 48,
      label: 'Siguiente',
      trailingIcon: 'arrowRight',
      isUniversal: false,
      accent: 'gold',
      fontSize: 16,
      onSelect: () => actions.onSlideStep(1),
    });
    return y + 60;
  }

  if (state.activeProduct) {
    const prod = state.activeProduct;
    const imgH = 190;
    const thumb = assets.getProductThumb(prod.model);
    if (thumb && scrollHelper.isVisible(y, imgH)) {
      drawCoverImageRounded(
        ctx,
        thumb,
        thumb.naturalWidth,
        thumb.naturalHeight,
        contentLeft,
        y,
        contentW,
        imgH,
        16,
      );
    }
    y += imgH + 14;

    ctx.fillStyle = '#ffe29e';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText(`${formatUsd(prod.price)} USD · ${prod.material}`, contentLeft, y + 14);
    y += 34;

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(prod.label, contentLeft, y + 12, contentW);
    y += 32;

    ctx.fillStyle = '#e8fbf7';
    ctx.font = '500 17px system-ui, sans-serif';
    y = drawWrappedText(ctx, prod.description, contentLeft, y + 8, contentW, 24, 5) + 14;

    pushButton({
      id: 'card-add-prod',
      x: contentLeft,
      y,
      w: contentW,
      h: 50,
      label: `+ Agregar al carrito (${formatUsd(prod.price)})`,
      isUniversal: false,
      accent: 'gold',
      fontSize: 17,
      onSelect: () => actions.onAddToCart(prod),
    });
    return y + 62;
  }

  return y;
}
