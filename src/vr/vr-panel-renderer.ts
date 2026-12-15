import { drawAgentAvatar, type VrAssetCache } from './vr-assets';
import { drawVrIcon, type VrIconName } from './vr-icons';
import {
  drawButton,
  drawWrappedText,
  measureWrappedTextLines,
  type ScrolledHitHelper,
  type VrButtonSpec,
} from './vr-panel-primitives';
import type {
  VrHitRegion,
  VrPanelActions,
  VrPanelState,
  VrPanelTab,
  VrVolumeSliderBounds,
} from './vr-panel-types';
import { renderActivePanelTabContent, renderMapPointControl } from './vr-panel-views';

// 1. Left HUD Surfaces (#tour-brand top-left, #tour-location + #vr-mode-button bottom-left)
export const BRAND_CANVAS_W = 360;
export const BRAND_CANVAS_H = 110;
export const LOC_CANVAS_W = 680;
export const LOC_CANVAS_H = 112;

// 2. Floating Uni / Gaia Widget (#gaia-float: orbital avatar + .gaia-caption-row + .gaia-volume-popover)
export const AGENT_BASE_H = 260;
export const AGENT_CANVAS_W = 420;
export const AGENT_CANVAS_H = 312;

// 3. Dropdown Tour Card below Uni (#gaia-tour-card for ¿Sabías que…? & Trivias)
export const CARD_CANVAS_W = 500;
export const CARD_CANVAS_H = 600;

// 4. Portrait Popover Window (#gaia-panel widened for comfortable horizontal map layout)
export const PANEL_CANVAS_W = 620;
export const PANEL_CANVAS_H = 748;

export function renderVrBrandCanvas(
  ctx: CanvasRenderingContext2D,
  state: VrPanelState,
  _assets: VrAssetCache,
) {
  ctx.clearRect(0, 0, BRAND_CANVAS_W, BRAND_CANVAS_H);
  if (state.experience.id === 'universal') {
    return;
  }

  ctx.save();
  ctx.strokeStyle = '#ffe9c2';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(38, 55, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#fff5e4';
  ctx.font = 'italic 600 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('G', 38, 56);

  ctx.textAlign = 'left';
  ctx.font = '600 30px Georgia, serif';
  ctx.fillText('GAIA', 74, 56);
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = '#9ef5ea';
  ctx.fillText('WORLD', 176, 60);
  ctx.restore();
}

export function renderVrLocationHudCanvas(
  ctx: CanvasRenderingContext2D,
  state: VrPanelState,
  actions: VrPanelActions,
  hoveredId: string | null,
): VrHitRegion[] {
  const hits: VrHitRegion[] = [];
  const isUni = state.experience.id === 'universal';
  ctx.clearRect(0, 0, LOC_CANVAS_W, LOC_CANVAS_H);

  // Left: #tour-location (matching .tour-location on PC!)
  ctx.beginPath();
  ctx.roundRect(14, 19, 5.5, 74, 3);
  ctx.fillStyle = isUni ? '#ff256f' : '#5ef2d6';
  ctx.fill();

  const maxZoneW = 340;
  ctx.save();
  ctx.shadowColor = 'rgba(4, 10, 28, 0.85)';
  ctx.shadowBlur = 10;
  drawVrIcon(ctx, 'locationPin', 40, 36, 17, isUni ? '#ff7fb6' : '#ffe2b6');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isUni ? 'rgba(244, 248, 255, 0.95)' : '#9ef5ea';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('Estás en', 54, 36);
  const eyebrowW = 54 + ctx.measureText('Estás en').width;

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 32px system-ui, sans-serif';
  ctx.fillText(state.zoneName, 32, 71, maxZoneW);
  const zoneTextW = Math.min(maxZoneW, ctx.measureText(state.zoneName).width);
  ctx.restore();

  const locRightEdge = Math.max(eyebrowW, 32 + zoneTextW);

  // Right of #tour-location: Unified capsule ("Salir VR" + right circular Stereo L/R icon toggle, matching "Preguntar a Uni")
  const showStereoBtn = state.isSimulator;
  const rowH = 48;
  const rowY = Math.round((LOC_CANVAS_H - rowH) * 0.5);
  const rowX = Math.min(LOC_CANVAS_W - 240, Math.round(locRightEdge + 26));

  ctx.font = '680 17px system-ui, sans-serif';
  const exitLabel = 'Salir VR';
  const exitTextW = Math.ceil(ctx.measureText(exitLabel).width);
  const badgeR = 17;
  const padOuter = 5;
  const exitInnerW = badgeR * 2 + 10 + exitTextW + 12;
  const subBtnSize = 38;
  const gap = showStereoBtn ? 4 : 0;
  const rowW = padOuter + exitInnerW + gap + (showStereoBtn ? subBtnSize : 0) + padOuter;

  const exitHov = hoveredId === 'loc-exit-vr';
  const stereoHov = hoveredId === 'loc-toggle-stereo';

  // Outer frosted capsule
  ctx.beginPath();
  ctx.roundRect(rowX, rowY, rowW, rowH, rowH * 0.5);
  const bg = ctx.createLinearGradient(rowX, rowY, rowX, rowY + rowH);
  bg.addColorStop(0, isUni ? 'rgba(10, 24, 62, 0.88)' : 'rgba(22, 42, 36, 0.88)');
  bg.addColorStop(1, isUni ? 'rgba(8, 19, 50, 0.94)' : 'rgba(14, 28, 24, 0.94)');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = exitHov || stereoHov ? 2.2 : 1.5;
  ctx.strokeStyle =
    exitHov || stereoHov
      ? 'rgba(255, 255, 255, 0.9)'
      : isUni
        ? 'rgba(136, 226, 255, 0.52)'
        : 'rgba(194, 242, 239, 0.46)';
  ctx.stroke();

  const midY = rowY + rowH * 0.5;
  const exitHitW = padOuter + exitInnerW;

  if (exitHov) {
    ctx.beginPath();
    ctx.roundRect(rowX + 3, rowY + 3, exitInnerW + 2, rowH - 6, (rowH - 6) * 0.5);
    ctx.fillStyle = isUni ? 'rgba(34, 82, 194, 0.52)' : 'rgba(42, 96, 82, 0.52)';
    ctx.fill();
  }

  // Left circular .vr-mode-icon badge with headset SVG
  const iconCx = rowX + padOuter + badgeR;
  ctx.beginPath();
  ctx.arc(iconCx, midY, badgeR, 0, Math.PI * 2);
  ctx.fillStyle = exitHov
    ? isUni
      ? '#67d8ff'
      : '#c2f2ef'
    : isUni
      ? 'rgba(90, 212, 255, 0.16)'
      : 'rgba(150, 242, 232, 0.14)';
  ctx.fill();
  if (!exitHov) {
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = isUni ? 'rgba(154, 232, 255, 0.38)' : 'rgba(194, 242, 239, 0.36)';
    ctx.stroke();
  }
  drawVrIcon(
    ctx,
    'vrHeadset',
    iconCx,
    midY,
    18,
    exitHov ? (isUni ? '#081744' : '#0e241f') : isUni ? '#7ee3ff' : '#c2f2ef',
  );

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '680 17px system-ui, sans-serif';
  ctx.fillText(exitLabel, iconCx + badgeR + 10, midY + 0.5);

  hits.push({
    id: 'loc-exit-vr',
    x: rowX,
    y: rowY,
    w: showStereoBtn ? exitHitW : rowW,
    h: rowH,
    label: 'Salir VR',
    onSelect: actions.onExitVr,
  });

  // Right circular sub-button: Stereo L/R Glasses Toggle (icon only, no text!)
  if (showStereoBtn) {
    const stCx = rowX + rowW - padOuter - subBtnSize * 0.5;
    const active = state.stereoSplit;
    ctx.beginPath();
    ctx.arc(stCx, midY, subBtnSize * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = active
      ? isUni
        ? '#5ad4ff'
        : '#7ef2da'
      : stereoHov
        ? isUni
          ? 'rgba(48, 114, 238, 0.78)'
          : 'rgba(48, 108, 92, 0.78)'
        : isUni
          ? 'rgba(34, 84, 190, 0.48)'
          : 'rgba(34, 82, 70, 0.52)';
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = active
      ? '#ffffff'
      : stereoHov
        ? 'rgba(255, 255, 255, 0.85)'
        : isUni
          ? 'rgba(146, 224, 255, 0.46)'
          : 'rgba(194, 242, 239, 0.42)';
    ctx.stroke();

    drawVrIcon(
      ctx,
      'stereoSplit',
      stCx,
      midY,
      19,
      active ? (isUni ? '#081744' : '#0e241f') : stereoHov ? '#ffffff' : isUni ? '#7ee0ff' : '#c2f2ef',
    );

    hits.push({
      id: 'loc-toggle-stereo',
      x: rowX + exitHitW,
      y: rowY,
      w: rowW - exitHitW,
      h: rowH,
      label: 'Alternar modo Gafas Estéreo L/R',
      onSelect: actions.onToggleStereo,
    });
  }

  return hits;
}

export function renderVrAgentFloatCanvas(
  ctx: CanvasRenderingContext2D,
  state: VrPanelState,
  actions: VrPanelActions,
  hoveredId: string | null,
): { hits: VrHitRegion[]; sliderBounds: VrVolumeSliderBounds | null } {
  const hits: VrHitRegion[] = [];
  let sliderBounds: VrVolumeSliderBounds | null = null;
  const isUni = state.experience.id === 'universal';
  ctx.clearRect(0, 0, AGENT_CANVAS_W, AGENT_CANVAS_H);

  const cx = AGENT_CANVAS_W * 0.5;
  const orbitCy = 102;
  const orbitHov = hoveredId === 'agent-orbit';

  // 1. Live animated 3D Orbital Avatar (#gaia-heart-button.gaia-orbit) at 1:1 normal-mode proportion
  drawAgentAvatar(ctx, cx, orbitCy, 98, isUni, state.animTimeSec, orbitHov);
  hits.push({
    id: 'agent-orbit',
    x: cx - 114,
    y: orbitCy - 84,
    w: 228,
    h: 166,
    label: `Menú de ${state.experience.agentName}`,
    onSelect: actions.onClickAgentOrbit,
  });

  // 2. Compact Unified Caption Row (.gaia-caption-row: "Preguntar a Uni" + Audio Mute/Stop)
  // Proportional to normal CSS (orbit 120px vs caption row ~136x28px) and hidden when panel/card is open
  const hideCaptionRow = state.panelOpen || Boolean(state.activePoint);
  if (!hideCaptionRow) {
    const labelText = `Preguntar a ${state.experience.agentName}`;
    ctx.font = '650 15.5px system-ui, sans-serif';
    const textW = Math.ceil(ctx.measureText(labelText).width);

    const rowH = 42;
    const audioBtnSize = 34;
    const padOuterL = 4;
    const padOuterR = 4;
    const iconSize = 16;
    const askInnerW = 11 + iconSize + 6 + textW + 10;
    const gap = 3;
    const rowW = padOuterL + askInnerW + gap + audioBtnSize + padOuterR;
    const rowX = cx - rowW * 0.5;
    const rowY = 188;
    const askHov = hoveredId === 'agent-ask';
    const audHov = hoveredId === 'agent-audio';

    // Outer frosted capsule
    ctx.beginPath();
    ctx.roundRect(rowX, rowY, rowW, rowH, rowH * 0.5);
    const bg = ctx.createLinearGradient(rowX, rowY, rowX, rowY + rowH);
    bg.addColorStop(0, isUni ? 'rgba(14, 33, 82, 0.90)' : 'rgba(22, 42, 36, 0.90)');
    bg.addColorStop(1, isUni ? 'rgba(8, 19, 50, 0.95)' : 'rgba(13, 27, 23, 0.95)');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = askHov || audHov ? 2.2 : 1.5;
    ctx.strokeStyle =
      askHov || audHov
        ? 'rgba(164, 232, 255, 0.92)'
        : isUni
          ? 'rgba(126, 214, 255, 0.64)'
          : 'rgba(194, 242, 239, 0.58)';
    ctx.stroke();

    // Top specular cyan LED streak matching .gaia-caption-row::before
    if (isUni) {
      const ledGrad = ctx.createLinearGradient(cx - 22, rowY, cx + 22, rowY);
      ledGrad.addColorStop(0, 'rgba(156, 232, 255, 0)');
      ledGrad.addColorStop(0.5, '#9ce8ff');
      ledGrad.addColorStop(1, 'rgba(156, 232, 255, 0)');
      ctx.fillStyle = ledGrad;
      ctx.fillRect(cx - 22, rowY - 1, 44, 2.2);
    }

    // Left segment: "Preguntar a Uni" (#gaia-button)
    const askHitW = padOuterL + askInnerW;
    if (askHov) {
      ctx.beginPath();
      ctx.roundRect(rowX + 3, rowY + 3, askInnerW, rowH - 6, (rowH - 6) * 0.5);
      ctx.fillStyle = isUni ? 'rgba(44, 102, 224, 0.48)' : 'rgba(42, 98, 84, 0.48)';
      ctx.fill();
    }

    const iconCx = rowX + padOuterL + 11 + iconSize * 0.5;
    const midY = rowY + rowH * 0.5;
    drawVrIcon(
      ctx,
      isUni ? 'qaBubble' : 'mic',
      iconCx,
      midY,
      iconSize,
      isUni ? '#67d8ff' : '#9ef5ea',
    );

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '650 15.5px system-ui, sans-serif';
    ctx.fillText(labelText, rowX + padOuterL + 11 + iconSize + 6, midY + 0.5);

    hits.push({
      id: 'agent-ask',
      x: rowX,
      y: rowY,
      w: askHitW,
      h: rowH,
      label: labelText,
      onSelect: actions.onClickAskAgent,
    });

    // Right circular button: #ambient-audio-toggle
    const isSpeaking = state.voiceStatus !== 'idle';
    const isMuted = state.muted || state.volume <= 0;
    const pct = isMuted ? 0 : Math.round(state.volume * 100);
    const isLowLevel = !isMuted && pct <= 50;
    const abCx = rowX + rowW - padOuterR - audioBtnSize * 0.5;
    const abCy = midY;
    ctx.beginPath();
    ctx.arc(abCx, abCy, audioBtnSize * 0.5, 0, Math.PI * 2);
    if (isSpeaking) {
      const stopGrad = ctx.createLinearGradient(
        abCx - audioBtnSize * 0.5,
        abCy - audioBtnSize * 0.5,
        abCx + audioBtnSize * 0.5,
        abCy + audioBtnSize * 0.5,
      );
      stopGrad.addColorStop(0, audHov ? '#ff4b47' : '#e53935');
      stopGrad.addColorStop(1, audHov ? '#d32f2f' : '#c62828');
      ctx.fillStyle = stopGrad;
    } else {
      ctx.fillStyle = isMuted
        ? audHov
          ? 'rgba(198, 44, 56, 0.64)'
          : 'rgba(164, 34, 46, 0.50)'
        : audHov
          ? isUni
            ? 'rgba(48, 114, 238, 0.78)'
            : 'rgba(48, 108, 92, 0.78)'
          : isUni
            ? 'rgba(34, 84, 190, 0.50)'
            : 'rgba(34, 82, 70, 0.55)';
    }
    ctx.fill();
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = isSpeaking
      ? audHov
        ? '#ffd0cc'
        : 'rgba(255, 118, 106, 0.85)'
      : isMuted
        ? audHov
          ? '#ffc2ba'
          : 'rgba(255, 138, 128, 0.62)'
        : audHov
          ? isUni
            ? '#9be7ff'
            : '#c2f2ef'
          : 'rgba(146, 224, 255, 0.44)';
    ctx.stroke();

    const iconColor =
      isMuted && !isSpeaking
        ? audHov
          ? '#fff2f0'
          : '#ffb4ab'
        : audHov || isSpeaking
          ? '#ffffff'
          : isUni
            ? '#7ee0ff'
            : '#c2f2ef';

    if (isSpeaking) {
      drawVrIcon(ctx, 'stopSquare', abCx, abCy, 14, iconColor);
    } else if (isMuted) {
      drawVrIcon(ctx, 'speakerMuted', abCx, abCy, 16, iconColor);
    } else if (isLowLevel) {
      // Exact parity with [data-level="low"] .gaia-audio-wave-high { opacity: 0.28 }
      ctx.save();
      ctx.globalAlpha = 0.28;
      drawVrIcon(ctx, 'speakerHigh', abCx, abCy, 16, iconColor);
      ctx.restore();
      drawVrIcon(ctx, 'speakerLow', abCx, abCy, 16, iconColor);
    } else {
      drawVrIcon(ctx, 'speakerHigh', abCx, abCy, 16, iconColor);
    }

    hits.push({
      id: 'agent-audio',
      x: rowX + askHitW,
      y: rowY,
      w: rowW - askHitW,
      h: rowH,
      label: isSpeaking
        ? 'Detener audio'
        : isMuted
          ? 'Activar sonido'
          : `Silenciar sonido (${pct}%)`,
      onSelect: () => {
        if (isSpeaking) actions.onToggleVoice();
        else actions.onToggleMute();
      },
    });

    // 3. Hover Volume Bar Popover (#volume-popover: range slider + tabular percentage, 1:1 with non-VR CSS)
    const morph = !isSpeaking ? Math.max(0, Math.min(1, state.volumePopoverMorph)) : 0;
    if (morph > 0.005) {
      const popW = 214;
      const popH = 44;
      const popRight = rowX + rowW;
      const popX = popRight - popW;
      const popY = rowY + rowH + 10;
      const popMidY = popY + popH * 0.5;
      const padX = 14;
      const sliderW = 132;
      const thumbR = 8.5;
      const sliderX = popX + padX;
      const minThumbX = sliderX + thumbR;
      const maxThumbX = sliderX + sliderW - thumbR;
      const pctRatio = isMuted ? 0 : Math.max(0, Math.min(1, state.volume));
      const thumbCx = minThumbX + pctRatio * (maxThumbX - minThumbX);
      const sliderHov = hoveredId === 'agent-volume-slider' || state.volumeSliderDragging;
      const popHov = sliderHov || hoveredId === 'agent-volume-popover';

      ctx.save();
      ctx.globalAlpha = morph;
      const scale = 0.96 + 0.04 * morph;
      const slideY = -6 * (1 - morph);
      ctx.translate(popRight, popY + slideY);
      ctx.scale(scale, scale);
      ctx.translate(-popRight, -popY);

      // Pill surface + drop shadow matching .gaia-volume-popover
      ctx.save();
      ctx.shadowColor = isUni ? 'rgba(4, 12, 36, 0.64)' : 'rgba(4, 14, 12, 0.62)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 6;
      ctx.beginPath();
      ctx.roundRect(popX, popY, popW, popH, popH * 0.5);
      const popBg = ctx.createLinearGradient(popX, popY, popX + popW * 0.35, popY + popH);
      popBg.addColorStop(0, isUni ? 'rgba(14, 34, 96, 0.95)' : 'rgba(22, 42, 36, 0.95)');
      popBg.addColorStop(1, isUni ? 'rgba(8, 20, 62, 0.97)' : 'rgba(13, 27, 23, 0.97)');
      ctx.fillStyle = popBg;
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.roundRect(popX, popY, popW, popH, popH * 0.5);
      ctx.lineWidth = popHov ? 1.8 : 1.5;
      ctx.strokeStyle = isUni
        ? popHov
          ? 'rgba(164, 232, 255, 0.84)'
          : 'rgba(138, 220, 255, 0.46)'
        : popHov
          ? 'rgba(194, 242, 239, 0.86)'
          : 'rgba(194, 242, 239, 0.48)';
      ctx.stroke();

      // Slider runnable track (6px tall pill)
      const trackH = 6;
      const trackY = popMidY - trackH * 0.5;
      ctx.beginPath();
      ctx.roundRect(sliderX, trackY, sliderW, trackH, trackH * 0.5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fill();

      if (pctRatio > 0) {
        const fillW = Math.max(trackH, thumbCx - sliderX);
        ctx.beginPath();
        ctx.roundRect(sliderX, trackY, fillW, trackH, trackH * 0.5);
        ctx.fillStyle = isUni ? '#6ce0ff' : '#9ef5ea';
        ctx.fill();
      }

      // Slider thumb (#8ae8ff / #9ef5ea with 1.5px white rim and hover 1.14x scale)
      const activeThumbR = sliderHov ? thumbR * 1.14 : thumbR;
      ctx.save();
      ctx.shadowColor = isUni ? 'rgba(108, 224, 255, 0.62)' : 'rgba(158, 245, 234, 0.55)';
      ctx.shadowBlur = sliderHov ? 12 : 9;
      ctx.beginPath();
      ctx.arc(thumbCx, popMidY, activeThumbR, 0, Math.PI * 2);
      ctx.fillStyle = isUni ? '#8ae8ff' : '#9ef5ea';
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(thumbCx, popMidY, activeThumbR, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Right percentage readout (#volume-value)
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.font = '600 15.5px system-ui, sans-serif';
      ctx.fillText(`${pct}%`, popX + popW - padX, popMidY + 0.5);

      ctx.restore();

      if (morph > 0.08) {
        sliderBounds = { minX: minThumbX, maxX: maxThumbX };
        // Invisible 10px hover bridge (matching .gaia-volume-popover::before) + popover shell
        hits.push({
          id: 'agent-volume-popover',
          x: popX - 4,
          y: rowY + rowH,
          w: popW + 8,
          h: popY - (rowY + rowH) + popH + 4,
          label: `Control de volumen (${pct}%)`,
          onSelect: () => {},
        });
        hits.push({
          id: 'agent-volume-slider',
          x: sliderX - 8,
          y: popY,
          w: sliderW + 16,
          h: popH,
          label: `Nivel de volumen (${pct}%)`,
          onSelect: () => {},
        });
      }
    }
  }

  return { hits, sliderBounds };
}

export function renderVrTourCardCanvas(
  ctx: CanvasRenderingContext2D,
  state: VrPanelState,
  actions: VrPanelActions,
  hoveredId: string | null,
): { hits: VrHitRegion[]; maxCardScrollY: number; usedHeight: number } {
  const hits: VrHitRegion[] = [];
  ctx.clearRect(0, 0, CARD_CANVAS_W, CARD_CANVAS_H);
  const pt = state.activePoint;
  if (!pt || state.panelOpen) {
    return { hits, maxCardScrollY: 0, usedHeight: 0 };
  }

  const isUni = state.experience.id === 'universal';
  const padX = 24;
  const contentW = CARD_CANVAS_W - padX * 2 - (state.maxCardScrollY > 4 ? 46 : 0);

  // Pre-measure natural card height so short "¿Sabías que…?" cards fit tightly like PC!
  ctx.font = '700 20px system-ui, sans-serif';
  const headingTxt = pt.curiosity
    ? `${state.visitorName ? `¿Sabías que, ${state.visitorName}…?` : '¿Sabías que…?'} · ${pt.label}`
    : pt.trivia
      ? `${state.visitorName ? `Trivia para ${state.visitorName}` : 'Trivia'} · ${pt.label}`
      : pt.label;
  const titleLines = measureWrappedTextLines(ctx, headingTxt, contentW - 42, 3);
  ctx.font = '500 17.5px system-ui, sans-serif';
  const descLines = measureWrappedTextLines(ctx, pt.description, contentW, 8);

  let estH = 36 + titleLines.length * 25 + (pt.audioSrc ? 46 : 0) + descLines.length * 25 + 24;
  if (pt.quiz && state.overlaySettings.quiz) {
    estH += 390;
  }
  const cardH = Math.min(CARD_CANVAS_H - 12, Math.max(170, estH));

  // Frosted sapphire / emerald card shell matching .gaia-tour-card
  ctx.beginPath();
  ctx.roundRect(6, 6, CARD_CANVAS_W - 12, cardH, 22);
  const bg = ctx.createLinearGradient(0, 0, CARD_CANVAS_W, cardH);
  bg.addColorStop(0, isUni ? 'rgba(14, 34, 84, 0.95)' : 'rgba(28, 52, 44, 0.95)');
  bg.addColorStop(1, isUni ? 'rgba(9, 21, 54, 0.98)' : 'rgba(16, 32, 27, 0.98)');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = isUni ? 'rgba(126, 214, 255, 0.68)' : 'rgba(194, 242, 239, 0.62)';
  ctx.stroke();

  // Top-right close button (matching close SVG in index.html)
  drawButton(ctx, hits, hoveredId, {
    id: 'tour-card-close',
    x: CARD_CANVAS_W - 56,
    y: 16,
    w: 38,
    h: 38,
    label: '',
    hitLabel: 'Cerrar tarjeta',
    icon: 'close',
    isUniversal: isUni,
    onSelect: actions.onDismissTourCard,
  });

  const viewTop = 18;
  const viewBottom = cardH - 10;
  const viewH = viewBottom - viewTop;

  ctx.save();
  ctx.beginPath();
  ctx.rect(12, viewTop, CARD_CANVAS_W - 24, viewH);
  ctx.clip();

  let y = viewTop + 10 - state.cardScrollY;
  const startY = y;

  // Heading (#gaia-tour-title)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isUni ? '#7ee0ff' : '#9ef5ea';
  ctx.font = '700 19.5px system-ui, sans-serif';
  for (const tl of titleLines) {
    ctx.fillText(tl, padX, y + 10, contentW - 42);
    y += 25;
  }
  y += 6;

  // Audio status pill (#gaia-tour-audio-status)
  if (pt.audioSrc) {
    const playing = state.voiceStatus !== 'idle';
    const pillW = 248;
    const pillH = 36;
    if (y + pillH >= viewTop && y <= viewBottom) {
      const hov = hoveredId === 'tour-card-voice';
      ctx.beginPath();
      ctx.roundRect(padX, y, pillW, pillH, 18);
      ctx.fillStyle = hov ? 'rgba(28, 68, 148, 0.88)' : 'rgba(14, 34, 74, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(126, 224, 255, 0.42)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      if (playing) {
        ctx.beginPath();
        ctx.arc(padX + 19, y + pillH * 0.5, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = '#5ff2c8';
        ctx.fill();
      } else {
        drawVrIcon(ctx, 'speakerHigh', padX + 20, y + pillH * 0.5, 17, '#7ee0ff');
      }

      ctx.fillStyle = '#dff4ff';
      ctx.font = '600 14.5px system-ui, sans-serif';
      ctx.fillText(
        playing ? 'Narrando… (Toca para parar)' : 'Escuchar narración',
        padX + 35,
        y + pillH * 0.5,
      );

      hits.push({
        id: 'tour-card-voice',
        x: padX,
        y: Math.max(viewTop, y),
        w: pillW,
        h: Math.min(viewBottom, y + pillH) - Math.max(viewTop, y),
        label: 'Locución',
        onSelect: () => actions.onToggleVoice(pt),
      });
    }
    y += 46;
  }

  // Description (#gaia-tour-description)
  ctx.fillStyle = '#eef5ff';
  ctx.font = '500 17px system-ui, sans-serif';
  for (const dl of descLines) {
    ctx.fillText(dl, padX, y + 10);
    y += 24;
  }

  // Trivia Form (#gaia-point-quiz)
  if (pt.quiz && state.overlaySettings.quiz) {
    y += 10;
    ctx.fillStyle = isUni ? 'rgba(132, 216, 255, 0.32)' : 'rgba(255, 233, 194, 0.25)';
    ctx.fillRect(padX, y, contentW, 1.2);
    y += 14;

    ctx.fillStyle = isUni ? '#ffb4ab' : '#f7c873';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('CUESTIONARIO INTERACTIVO', padX, y + 8);
    y += 24;

    const progress = state.quizStateByPoint.get(pt) ?? { selected: [-1, -1], submitted: false };

    pt.quiz.forEach((q, qIdx) => {
      const qi = qIdx as 0 | 1;
      ctx.fillStyle = '#ffffff';
      ctx.font = '650 16px system-ui, sans-serif';
      y = drawWrappedText(ctx, `${qIdx + 1}. ${q.question}`, padX, y + 10, contentW, 22, 3) + 6;

      q.options.forEach((opt, optIdx) => {
        const chosen = progress.selected[qi] === optIdx;
        const isCorrect = q.correctIndex === optIdx;
        let accent: 'neutral' | 'primary' | 'gold' | 'danger' = chosen ? 'primary' : 'neutral';
        let optIcon: VrIconName = chosen ? 'radioOn' : 'radioOff';
        if (progress.submitted) {
          if (isCorrect) {
            optIcon = 'check';
            accent = 'gold';
          } else if (chosen) {
            optIcon = 'close';
            accent = 'danger';
          }
        }
        const optH = 42;
        if (y + optH >= viewTop && y <= viewBottom) {
          const temp: VrHitRegion[] = [];
          drawButton(ctx, temp, hoveredId, {
            id: `card-quiz-${qIdx}-${optIdx}`,
            x: padX,
            y,
            w: contentW,
            h: optH,
            label: opt,
            icon: optIcon,
            align: 'left',
            active: chosen && !progress.submitted,
            isUniversal: isUni,
            accent,
            fontSize: 15,
            onSelect: () => {
              if (!progress.submitted) actions.onQuizChoose(pt, qi, optIdx);
            },
          });
          const visTop = Math.max(viewTop, y);
          const visBot = Math.min(viewBottom, y + optH);
          if (visBot > visTop + 8 && temp[0]) {
            hits.push({ ...temp[0], y: visTop, h: visBot - visTop });
          }
        }
        y += optH + 6;
      });
      y += 6;
    });

    if (!progress.submitted) {
      if (progress.selected[0] >= 0 && progress.selected[1] >= 0) {
        const subH = 44;
        if (y + subH >= viewTop && y <= viewBottom) {
          const temp: VrHitRegion[] = [];
          drawButton(ctx, temp, hoveredId, {
            id: 'card-quiz-submit',
            x: padX,
            y,
            w: contentW,
            h: subH,
            label: 'Comprobar respuestas',
            isUniversal: isUni,
            accent: 'primary',
            fontSize: 16,
            onSelect: () => actions.onQuizSubmit(pt),
          });
          const visTop = Math.max(viewTop, y);
          const visBot = Math.min(viewBottom, y + subH);
          if (visBot > visTop + 8 && temp[0]) {
            hits.push({ ...temp[0], y: visTop, h: visBot - visTop });
          }
        }
        y += 52;
      }
    } else {
      const score =
        (progress.selected[0] === pt.quiz[0].correctIndex ? 1 : 0) +
        (progress.selected[1] === pt.quiz[1].correctIndex ? 1 : 0);
      ctx.fillStyle = score === 2 ? '#6ee7b7' : '#ffd280';
      ctx.font = '700 16.5px system-ui, sans-serif';
      ctx.fillText(
        `Resultado: ${score}/2 correctas · ${score === 2 ? '¡Excelente!' : '¡Sigue explorando!'}`,
        padX,
        y + 16,
      );
      y += 34;
    }
  }

  ctx.restore();

  const totalH = y - startY;
  const maxCardScrollY = Math.max(0, totalH - viewH + 14);
  if (maxCardScrollY > 6) {
    const sbX = CARD_CANVAS_W - 48;
    drawButton(ctx, hits, hoveredId, {
      id: 'card-scroll-up',
      x: sbX,
      y: 62,
      w: 36,
      h: 46,
      label: '',
      hitLabel: 'Subir',
      icon: 'chevronUp',
      isUniversal: isUni,
      onSelect: () => actions.onScrollCard(-160),
    });
    drawButton(ctx, hits, hoveredId, {
      id: 'card-scroll-down',
      x: sbX,
      y: cardH - 56,
      w: 36,
      h: 46,
      label: '',
      hitLabel: 'Bajar',
      icon: 'chevronDown',
      isUniversal: isUni,
      onSelect: () => actions.onScrollCard(160),
    });
  }

  return { hits, maxCardScrollY, usedHeight: cardH };
}

export function renderVrMainPanelCanvas(
  ctx: CanvasRenderingContext2D,
  state: VrPanelState,
  actions: VrPanelActions,
  assets: VrAssetCache,
  hoveredId: string | null,
): { hits: VrHitRegion[]; maxScrollY: number } {
  const hits: VrHitRegion[] = [];
  ctx.clearRect(0, 0, PANEL_CANVAS_W, PANEL_CANVAS_H);
  if (!state.panelOpen) {
    return { hits, maxScrollY: 0 };
  }

  const isUni = state.experience.id === 'universal';

  // Portrait .gaia-panel shell (totem sapphire acrylic in Universal, botanical glass in Gaia)
  ctx.beginPath();
  ctx.roundRect(6, 6, PANEL_CANVAS_W - 12, PANEL_CANVAS_H - 12, 24);
  const bg = ctx.createLinearGradient(0, 0, PANEL_CANVAS_W * 0.4, PANEL_CANVAS_H);
  bg.addColorStop(0, isUni ? 'rgba(14, 33, 82, 0.96)' : 'rgba(34, 26, 20, 0.95)');
  bg.addColorStop(1, isUni ? 'rgba(8, 19, 50, 0.98)' : 'rgba(17, 38, 33, 0.98)');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = isUni ? 'rgba(126, 214, 255, 0.68)' : 'rgba(194, 242, 239, 0.62)';
  ctx.stroke();

  // Exact PC Underline Tab Bar (#gaia-tabs)!
  const hasGaiaDetail = Boolean(state.activeProduct || state.activePresentation);
  const tabDefs: Array<{ id: VrPanelTab; label: string; icon?: VrIconName; isIcon?: boolean }> = [
    { id: 'map', label: 'Mapa' },
  ];
  if (state.experience.enableGaiaExtras) {
    tabDefs.push(
      { id: 'products', label: state.cartCount > 0 ? `Productos (${state.cartCount})` : 'Productos' },
      { id: 'gallery', label: 'Galería' },
    );
  }
  tabDefs.push({
    id: 'qa',
    label: isUni ? `Chat con ${state.experience.agentName}` : 'Chat',
  });
  if (hasGaiaDetail) {
    tabDefs.push({ id: 'card', label: 'Detalle 3D', icon: 'cube3d', isIcon: true });
  }
  tabDefs.push({ id: 'settings', label: 'Configuración', icon: 'settings', isIcon: true });

  const headerLeft = 22;
  const headerRight = PANEL_CANVAS_W - 22;
  const headerY = 14;
  const headerH = 52;
  const iconCount = tabDefs.filter((t) => t.isIcon).length;
  const iconW = 46;
  const textTabsCount = Math.max(1, tabDefs.length - iconCount);
  const textTabW = (headerRight - headerLeft - iconCount * iconW) / textTabsCount;

  // Header bottom border
  ctx.fillStyle = isUni ? 'rgba(146, 216, 255, 0.28)' : 'rgba(255, 233, 194, 0.24)';
  ctx.fillRect(headerLeft, headerY + headerH, headerRight - headerLeft, 1.5);

  let tx = headerLeft;
  for (const tab of tabDefs) {
    const w = tab.isIcon ? iconW : textTabW;
    const selected = state.activeTab === tab.id;
    const hov = hoveredId === `tab-${tab.id}`;
    const fg = selected || hov ? (isUni ? '#5ad4ff' : '#9ef5ea') : '#e2efff';

    if (tab.icon) {
      drawVrIcon(ctx, tab.icon, tx + w * 0.5, headerY + headerH * 0.5, 21, fg);
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = fg;
      ctx.font = `${selected ? '700' : '650'} 16.5px system-ui, sans-serif`;
      ctx.fillText(tab.label, tx + w * 0.5, headerY + headerH * 0.5, w - 8);
    }

    if (selected) {
      ctx.fillStyle = isUni ? '#5ad4ff' : '#9ef5ea';
      ctx.fillRect(tx + 4, headerY + headerH - 2, w - 8, 3);
    }

    hits.push({
      id: `tab-${tab.id}`,
      x: tx,
      y: headerY,
      w,
      h: headerH,
      label: tab.label,
      onSelect: () => actions.onSelectTab(tab.id),
    });
    tx += w;
  }

  // Content Viewport (reserving fixed bottom footer for "Señalar" in Map tab, matching #tour-map on PC)
  const hasMapPointFooter = state.activeTab === 'map' && state.currentScene.points.length > 0;
  const footerReserveH = hasMapPointFooter ? 56 : 0;
  const viewTop = headerY + headerH + 14;
  const viewBottom = PANEL_CANVAS_H - 18 - footerReserveH;
  const viewH = viewBottom - viewTop;
  const reserveScrollbar = state.maxScrollY > 8;
  const contentLeft = 22;
  const contentW = PANEL_CANVAS_W - 44 - (reserveScrollbar ? 46 : 0);

  ctx.save();
  ctx.beginPath();
  ctx.rect(14, viewTop, PANEL_CANVAS_W - 28 - (reserveScrollbar ? 46 : 0), viewH);
  ctx.clip();

  const startY = viewTop - state.scrollY;

  const scrollHelper: ScrolledHitHelper = {
    isVisible(y: number, h: number): boolean {
      return y + h >= viewTop - 32 && y <= viewBottom + 32;
    },
    pushHit(region: VrHitRegion) {
      const visibleTop = Math.max(viewTop, region.y);
      const visibleBottom = Math.min(viewBottom, region.y + region.h);
      if (visibleBottom > visibleTop + 8) {
        hits.push({
          ...region,
          y: visibleTop,
          h: visibleBottom - visibleTop,
        });
      }
    },
  };

  const pushButton = (spec: VrButtonSpec) => {
    if (!scrollHelper.isVisible(spec.y, spec.h)) return;
    const tempHits: VrHitRegion[] = [];
    drawButton(ctx, tempHits, hoveredId, spec);
    if (tempHits[0]) {
      scrollHelper.pushHit(tempHits[0]);
    }
  };

  const endY = renderActivePanelTabContent({
    ctx,
    state,
    actions,
    assets,
    hoveredId,
    contentLeft,
    contentW,
    startY,
    viewBottom,
    scrollHelper,
    pushButton,
  });

  ctx.restore();

  const totalContentH = endY - startY;
  const maxScrollY = Math.max(0, totalContentH - viewH + 14);

  if (maxScrollY > 8) {
    const sbX = PANEL_CANVAS_W - 56;
    drawButton(ctx, hits, hoveredId, {
      id: 'scroll-up',
      x: sbX,
      y: viewTop,
      w: 38,
      h: 52,
      label: '',
      hitLabel: 'Subir',
      icon: 'chevronUp',
      isUniversal: isUni,
      onSelect: () => actions.onScroll(-200),
    });
    drawButton(ctx, hits, hoveredId, {
      id: 'scroll-down',
      x: sbX,
      y: viewBottom - 52,
      w: 38,
      h: 52,
      label: '',
      hitLabel: 'Bajar',
      icon: 'chevronDown',
      isUniversal: isUni,
      onSelect: () => actions.onScroll(200),
    });

    const trackTop = viewTop + 60;
    const trackH = viewBottom - 60 - trackTop;
    ctx.fillStyle = 'rgba(130, 210, 255, 0.15)';
    ctx.beginPath();
    ctx.roundRect(sbX + 15, trackTop, 8, trackH, 4);
    ctx.fill();

    const thumbH = Math.max(28, trackH * (viewH / Math.max(viewH, totalContentH)));
    const ratio = Math.min(1, Math.max(0, state.scrollY / maxScrollY));
    const thumbY = trackTop + (trackH - thumbH) * ratio;
    ctx.fillStyle = isUni ? '#67d8ff' : '#9ef5ea';
    ctx.beginPath();
    ctx.roundRect(sbX + 15, thumbY, 8, thumbH, 4);
    ctx.fill();
  }

  if (hasMapPointFooter) {
    renderMapPointControl({
      ctx,
      hits,
      state,
      actions,
      hoveredId,
      x: contentLeft,
      y: PANEL_CANVAS_H - 18 - 46,
      w: PANEL_CANVAS_W - 44,
      h: 46,
      viewTop,
      viewBottom,
      panelW: PANEL_CANVAS_W,
    });
  }

  return { hits, maxScrollY };
}
