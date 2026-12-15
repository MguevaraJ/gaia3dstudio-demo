import { CanvasTexture, LinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import { formatUsd } from '../tour/cart-store';
import { drawCoverImageRounded } from './vr-assets';
import { drawVrIcon } from './vr-icons';
import { GAIA_VR_SLIDES } from './vr-panel-types';

function toTexture(canvas: HTMLCanvasElement): CanvasTexture {
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

export function makeHotspotDiscBaseTexture(
  isUniversal: boolean,
  variant: 'idle' | 'hover' | 'guided',
): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const discR = 88;

  // Outer soft glow + CSS box-shadow ring matching .tour-hotspot-disc
  if (variant === 'hover') {
    const glow = ctx.createRadialGradient(c, c, discR + 2, c, c, 125);
    glow.addColorStop(0, isUniversal ? 'rgba(90, 212, 255, 0.52)' : 'rgba(150, 242, 232, 0.42)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c, c, 125, 0, Math.PI * 2);
    ctx.fill();

    // 6px --hotspot-ring-hover (coral in Universal, aqua in Gaia)
    ctx.beginPath();
    ctx.arc(c, c, discR + 9, 0, Math.PI * 2);
    ctx.lineWidth = 14;
    ctx.strokeStyle = isUniversal ? 'rgba(255, 98, 84, 0.46)' : 'rgba(150, 242, 232, 0.42)';
    ctx.stroke();
  } else if (variant === 'guided') {
    const glow = ctx.createRadialGradient(c, c, discR, c, c, 124);
    glow.addColorStop(0, isUniversal ? 'rgba(85, 224, 255, 0.52)' : 'rgba(85, 246, 227, 0.48)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c, c, 124, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(c, c, discR + 6, 0, Math.PI * 2);
    ctx.lineWidth = 9;
    ctx.strokeStyle = isUniversal ? 'rgba(90, 212, 255, 0.36)' : 'rgba(85, 246, 227, 0.36)';
    ctx.stroke();
  } else {
    // 4px --hotspot-ring
    ctx.beginPath();
    ctx.arc(c, c, discR + 6, 0, Math.PI * 2);
    ctx.lineWidth = 10;
    ctx.strokeStyle = isUniversal ? 'rgba(86, 208, 255, 0.30)' : 'rgba(255, 226, 182, 0.26)';
    ctx.stroke();
  }

  // Main disc background (--hotspot-bg / --hotspot-bg-hover)
  ctx.beginPath();
  ctx.arc(c, c, discR, 0, Math.PI * 2);
  ctx.fillStyle =
    variant === 'hover'
      ? isUniversal
        ? 'rgba(38, 96, 214, 0.94)'
        : 'rgba(53, 104, 92, 0.92)'
      : isUniversal
        ? 'rgba(16, 42, 110, 0.88)'
        : 'rgba(39, 74, 64, 0.86)';
  ctx.fill();

  // Top-center radial highlight (circle at 50% 38%)
  const hi = ctx.createRadialGradient(c, c - discR * 0.24, 4, c, c - discR * 0.1, discR * 0.88);
  hi.addColorStop(0, isUniversal ? 'rgba(120, 216, 255, 0.36)' : 'rgba(150, 242, 232, 0.24)');
  hi.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = hi;
  ctx.beginPath();
  ctx.arc(c, c, discR, 0, Math.PI * 2);
  ctx.fill();

  // Inner edge glow (inset 0 0 12px --hotspot-inset)
  const inset = ctx.createRadialGradient(c, c, discR * 0.62, c, c, discR);
  inset.addColorStop(0, 'rgba(0, 0, 0, 0)');
  inset.addColorStop(
    1,
    variant === 'hover'
      ? isUniversal
        ? 'rgba(154, 232, 255, 0.56)'
        : 'rgba(150, 242, 232, 0.44)'
      : isUniversal
        ? 'rgba(154, 232, 255, 0.34)'
        : 'rgba(150, 242, 232, 0.26)',
  );
  ctx.fillStyle = inset;
  ctx.beginPath();
  ctx.arc(c, c, discR, 0, Math.PI * 2);
  ctx.fill();

  // Crisp 2px outer border (--hotspot-border / --hotspot-border-hover)
  ctx.beginPath();
  ctx.arc(c, c, discR, 0, Math.PI * 2);
  ctx.lineWidth = 6.2;
  ctx.strokeStyle =
    variant === 'hover'
      ? isUniversal
        ? '#ffffff'
        : '#c2f2ef'
      : variant === 'guided'
        ? isUniversal
          ? '#5ad4ff'
          : '#c2f2ef'
        : isUniversal
          ? '#79dcff'
          : '#ffe2b6';
  ctx.stroke();

  return toTexture(canvas);
}

export function makeHotspotChevronTexture(isUniversal: boolean, hovered: boolean): CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.save();
  if (hovered) {
    ctx.shadowColor = isUniversal ? 'rgba(255, 255, 255, 0.85)' : 'rgba(194, 242, 239, 0.85)';
    ctx.shadowBlur = 14;
  } else {
    ctx.shadowColor = 'rgba(6, 16, 28, 0.58)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 3;
  }

  // Exact SVG path "m5 15 7-7 7 7" mapped symmetrically around center
  ctx.beginPath();
  ctx.moveTo(c - 30, c + 12);
  ctx.lineTo(c, c - 18);
  ctx.lineTo(c + 30, c + 12);
  ctx.lineWidth = 10.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = isUniversal ? '#f2f7ff' : '#fff1d7';
  ctx.stroke();
  ctx.restore();

  return toTexture(canvas);
}

export function makeGuidedDashedRingTexture(isUniversal: boolean): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const r = 108;

  ctx.save();
  ctx.shadowColor = isUniversal ? 'rgba(90, 212, 255, 0.82)' : 'rgba(85, 246, 227, 0.82)';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.setLineDash([22, 18]);
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.strokeStyle = isUniversal ? '#5ad4ff' : '#c2f2ef';
  ctx.stroke();
  ctx.restore();

  return toTexture(canvas);
}

export function makeOrbPinTexture(kind: 'curiosity' | 'trivia'): CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const glow = ctx.createRadialGradient(c, c, 46, c, c, 92);
  if (kind === 'curiosity') {
    glow.addColorStop(0, 'rgba(255, 92, 77, 0.48)');
    glow.addColorStop(1, 'rgba(255, 92, 77, 0)');
  } else {
    glow.addColorStop(0, 'rgba(82, 204, 255, 0.48)');
    glow.addColorStop(1, 'rgba(82, 204, 255, 0)');
  }
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c, c, 92, 0, Math.PI * 2);
  ctx.fill();

  const fill = ctx.createLinearGradient(c - 50, c - 56, c + 50, c + 58);
  if (kind === 'curiosity') {
    fill.addColorStop(0, '#ff8e7f');
    fill.addColorStop(0.5, '#ee3e33');
    fill.addColorStop(1, '#ab1621');
  } else {
    fill.addColorStop(0, '#72d8ff');
    fill.addColorStop(0.48, '#2359e8');
    fill.addColorStop(1, '#10287e');
  }

  ctx.beginPath();
  ctx.arc(c, c, 66, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 6.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = kind === 'curiosity' ? 'rgba(96, 8, 14, 0.55)' : 'rgba(8, 22, 72, 0.65)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  drawVrIcon(ctx, kind === 'curiosity' ? 'curiosityInfo' : 'triviaQuestion', c, c, 74, '#ffffff');
  ctx.restore();

  return toTexture(canvas);
}

export function makeSpatialPillTexture(opts: {
  isUniversal: boolean;
  title: string;
  subtitle?: string;
  accent?: 'default' | 'guided' | 'poster' | 'product' | 'coral';
  thumb?: HTMLImageElement | null;
}): { texture: CanvasTexture; aspect: number } {
  const { isUniversal, title, subtitle, accent = 'default', thumb } = opts;
  const hasThumb = Boolean(thumb);
  const w = hasThumb ? 560 : 500;
  const h = hasThumb ? 124 : subtitle ? 116 : 84;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const pad = 6;
  const radius = Math.min(34, (h - pad * 2) / 2);
  ctx.beginPath();
  ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, radius);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  if (accent === 'guided') {
    bg.addColorStop(0, isUniversal ? 'rgba(22, 82, 202, 0.96)' : 'rgba(28, 102, 86, 0.96)');
    bg.addColorStop(1, isUniversal ? 'rgba(11, 42, 118, 0.98)' : 'rgba(15, 56, 47, 0.98)');
  } else if (isUniversal) {
    bg.addColorStop(0, 'rgba(13, 32, 80, 0.94)');
    bg.addColorStop(1, 'rgba(8, 19, 50, 0.97)');
  } else {
    bg.addColorStop(0, 'rgba(22, 43, 37, 0.94)');
    bg.addColorStop(1, 'rgba(13, 27, 23, 0.97)');
  }
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.lineWidth = accent === 'guided' ? 4.5 : 3;
  ctx.strokeStyle =
    accent === 'guided'
      ? isUniversal
        ? '#67e2ff'
        : '#9ef5ea'
      : accent === 'coral'
        ? 'rgba(255, 134, 122, 0.86)'
        : isUniversal
          ? 'rgba(126, 214, 255, 0.72)'
          : 'rgba(216, 184, 118, 0.72)';
  ctx.stroke();

  let textX = 84;
  if (thumb) {
    drawCoverImageRounded(ctx, thumb, thumb.naturalWidth, thumb.naturalHeight, 18, 18, 88, h - 36, 18);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(18, 18, 88, h - 36, 18);
    ctx.stroke();
    textX = 122;
  } else {
    const iconBg =
      accent === 'coral'
        ? '#ff5b4d'
        : accent === 'poster'
          ? 'rgba(103, 216, 255, 0.22)'
          : accent === 'guided'
            ? isUniversal
              ? '#52dcff'
              : '#7ef2da'
            : isUniversal
              ? '#2563eb'
              : '#35665b';
    ctx.beginPath();
    ctx.arc(46, h / 2, 21, 0, Math.PI * 2);
    ctx.fillStyle = iconBg;
    ctx.fill();
    if (accent === 'poster') {
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(154, 232, 255, 0.6)';
      ctx.stroke();
    }

    const iconName =
      accent === 'poster'
        ? 'play'
        : accent === 'product'
          ? 'cube3d'
          : accent === 'coral'
            ? 'curiosityInfo'
            : 'triviaQuestion';
    const iconFg =
      accent === 'poster'
        ? '#8ee6ff'
        : accent === 'guided'
          ? '#071638'
          : '#ffffff';
    drawVrIcon(ctx, iconName, accent === 'poster' ? 47.5 : 46, h / 2, 23, iconFg);
  }

  const maxW = w - textX - 22;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px system-ui, sans-serif';
  const cleanTitle = title.length > 26 ? `${title.slice(0, 25)}…` : title;
  ctx.fillText(cleanTitle, textX, subtitle ? h * 0.39 : h * 0.51, maxW);

  if (subtitle) {
    ctx.fillStyle = isUniversal ? '#9ce6ff' : '#b7efe5';
    ctx.font = '600 20px system-ui, sans-serif';
    const cleanSub = subtitle.length > 34 ? `${subtitle.slice(0, 33)}…` : subtitle;
    ctx.fillText(cleanSub, textX, h * 0.69, maxW);
  }

  return { texture: toTexture(canvas), aspect: w / h };
}

export function renderKioskScreenTexture(
  tex: CanvasTexture | null,
  itemCount: number,
  totalUsd: number,
  paidOrderCode: string | null,
): CanvasTexture {
  const canvas = (tex?.image as HTMLCanvasElement | undefined) ?? document.createElement('canvas');
  if (!tex) {
    canvas.width = 420;
    canvas.height = 636;
  }
  const ctx = canvas.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, '#12241f');
  bg.addColorStop(1, '#0a1512');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(158, 245, 234, 0.38)';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

  ctx.fillStyle = '#9ef5ea';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TERMINAL TÁCTIL · GAIA WORLD', canvas.width / 2, 72);

  ctx.fillStyle = '#fff8eb';
  ctx.font = '700 34px Georgia, serif';
  ctx.fillText('Autopago 3D', canvas.width / 2, 124);

  if (paidOrderCode) {
    ctx.fillStyle = 'rgba(46, 164, 114, 0.24)';
    ctx.beginPath();
    ctx.roundRect(36, 180, canvas.width - 72, 240, 22);
    ctx.fill();
    drawVrIcon(ctx, 'check', canvas.width / 2, 236, 52, '#6ef2b4');
    ctx.fillStyle = '#6ef2b4';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText('¡Compra Confirmada!', canvas.width / 2, 304);
    ctx.fillStyle = '#e5fbf4';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(`Orden ${paidOrderCode}`, canvas.width / 2, 350);
    ctx.fillText('Toma tu recibo abajo', canvas.width / 2, 386);
  } else {
    ctx.fillStyle = 'rgba(28, 56, 48, 0.72)';
    ctx.beginPath();
    ctx.roundRect(36, 178, canvas.width - 72, 220, 22);
    ctx.fill();
    ctx.fillStyle = '#d9f5ee';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(
      itemCount > 0 ? `${itemCount} artículo${itemCount === 1 ? '' : 's'} en tu carrito` : 'Tu carrito está listo',
      canvas.width / 2,
      244,
    );
    ctx.fillStyle = '#f7c873';
    ctx.font = '800 42px system-ui, sans-serif';
    ctx.fillText(formatUsd(totalUsd), canvas.width / 2, 308);
    ctx.fillStyle = '#9ef5ea';
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillText('IVA (16%) incluido', canvas.width / 2, 352);
  }

  ctx.fillStyle = '#d8b06a';
  ctx.beginPath();
  ctx.roundRect(44, 476, canvas.width - 88, 86, 43);
  ctx.fill();
  ctx.fillStyle = '#14241f';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('Apunta y toca para operar', canvas.width / 2, 526);

  if (tex) {
    tex.needsUpdate = true;
    return tex;
  }
  return toTexture(canvas);
}

export function renderPedestalSlideTexture(tex: CanvasTexture | null, slideIndex: number): CanvasTexture {
  const slide = GAIA_VR_SLIDES[slideIndex] ?? GAIA_VR_SLIDES[0];
  const canvas = (tex?.image as HTMLCanvasElement | undefined) ?? document.createElement('canvas');
  if (!tex) {
    canvas.width = 768;
    canvas.height = 512;
  }
  const ctx = canvas.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  bg.addColorStop(0, '#132822');
  bg.addColorStop(1, '#091411');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(216, 176, 106, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#9ef5ea';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(slide.kicker, 48, 72);

  ctx.fillStyle = '#fff8ea';
  ctx.font = '700 36px Georgia, serif';
  ctx.fillText(slide.title, 48, 128, canvas.width - 96);

  ctx.fillStyle = '#d8f3ec';
  ctx.font = '500 23px system-ui, sans-serif';
  const words = slide.summary.split(' ');
  let line = '';
  let y = 188;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > canvas.width - 96) {
      ctx.fillText(line, 48, y);
      line = word;
      y += 34;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, 48, y);

  slide.metrics.forEach((m, i) => {
    const mx = 48 + i * 228;
    ctx.fillStyle = 'rgba(34, 72, 62, 0.76)';
    ctx.beginPath();
    ctx.roundRect(mx, 326, 212, 92, 16);
    ctx.fill();
    ctx.fillStyle = '#9ef5ea';
    ctx.beginPath();
    ctx.arc(mx + 22, 372, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f7c873';
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillText(m, mx + 34, 378, 164);
  });

  ctx.fillStyle = '#9ef5ea';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('Toca el pedestal para cambiar diapositivas en VR', 48, 466);

  if (tex) {
    tex.needsUpdate = true;
    return tex;
  }
  return toTexture(canvas);
}

export function renderFocusedScreenHudTexture(
  tex: CanvasTexture | null,
  title: string,
  hasVideo: boolean,
  isPlaying: boolean,
  hoveredPart: 'back' | 'play' | null,
): CanvasTexture {
  const canvas = (tex?.image as HTMLCanvasElement | undefined) ?? document.createElement('canvas');
  if (!tex) {
    canvas.width = 680;
    canvas.height = 104;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Capsule shell matching .universal-screen-hud
  ctx.beginPath();
  ctx.roundRect(6, 6, canvas.width - 12, canvas.height - 12, 46);
  const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  bg.addColorStop(0, 'rgba(13, 31, 80, 0.95)');
  bg.addColorStop(1, 'rgba(7, 17, 46, 0.98)');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = 'rgba(126, 214, 255, 0.75)';
  ctx.stroke();

  // Left circular Back button (<)
  const backHover = hoveredPart === 'back';
  ctx.beginPath();
  ctx.arc(54, 52, 32, 0, Math.PI * 2);
  ctx.fillStyle = backHover ? 'rgba(46, 112, 236, 0.95)' : 'rgba(24, 56, 132, 0.85)';
  ctx.fill();
  ctx.lineWidth = backHover ? 2.6 : 1.6;
  ctx.strokeStyle = backHover ? '#ffffff' : 'rgba(146, 218, 255, 0.55)';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(59, 39);
  ctx.lineTo(46, 52);
  ctx.lineTo(59, 65);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Info column
  const maxTextW = hasVideo ? 360 : 540;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#6be2ff';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('PANTALLA 3D', 104, 36, maxTextW);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText(title, 104, 65, maxTextW);

  if (hasVideo) {
    const playHover = hoveredPart === 'play';
    const bx = 482;
    const by = 20;
    const bw = 178;
    const bh = 64;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 32);
    ctx.fillStyle = playHover ? 'rgba(46, 118, 246, 0.96)' : 'rgba(29, 82, 212, 0.90)';
    ctx.fill();
    ctx.lineWidth = playHover ? 2.6 : 1.8;
    ctx.strokeStyle = playHover ? '#ffffff' : '#7ae2ff';
    ctx.stroke();

    const labelTxt = isPlaying ? 'Pausar' : 'Reproducir';
    ctx.font = '700 20px system-ui, sans-serif';
    const textW = ctx.measureText(labelTxt).width;
    const iconSize = 19;
    const gap = 8;
    const startX = bx + (bw - (iconSize + gap + textW)) * 0.5;
    drawVrIcon(
      ctx,
      isPlaying ? 'pause' : 'play',
      startX + iconSize * 0.5,
      by + bh * 0.5,
      iconSize,
      '#ffffff',
    );
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelTxt, startX + iconSize + gap, by + bh * 0.5);
  }

  if (tex) {
    tex.needsUpdate = true;
    return tex;
  }
  return toTexture(canvas);
}


export function makeScreenPosterBadgeTexture(
  label: string,
  hovered: boolean,
): {
  texture: CanvasTexture;
  aspect: number;
  pillHeightRatio: number;
  padRatioX: number;
  padRatioY: number;
} {
  // 2.4x scale of .point-hotspot[data-kind="poster"] in universal-theme.css (36px outer height)
  const fontSpec = '740 36px system-ui, -apple-system, "Segoe UI", sans-serif';
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = fontSpec;
  if ('letterSpacing' in measure) {
    (measure as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0.54px';
  }
  const textW = Math.ceil(measure.measureText(label).width);

  const pillH = 86;
  const borderW = 4.8; // 2px solid
  const padLeft = 21.6; // 9px
  const padRight = 33.6; // 14px
  const iconD = 48; // 20px
  const iconR = iconD * 0.5;
  const gap = 16.8; // 7px
  const padGlow = 30;

  const pillW = Math.ceil(borderW + padLeft + iconD + gap + textW + padRight + borderW);
  const w = pillW + padGlow * 2;
  const h = pillH + padGlow * 2;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const rx = padGlow;
  const ry = padGlow;
  const pillR = pillH * 0.5;

  // Exterior-only box-shadow layers (drop shadow + cyan glow + crisp 3px/5px outer spread ring)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.roundRect(rx, ry, pillW, pillH, pillR);
  ctx.clip('evenodd');

  ctx.save();
  ctx.shadowColor = hovered ? 'rgba(4, 11, 30, 0.74)' : 'rgba(4, 11, 30, 0.62)';
  ctx.shadowBlur = hovered ? 22 : 18;
  ctx.shadowOffsetY = hovered ? 8 : 6;
  ctx.fillStyle = '#08143a';
  ctx.beginPath();
  ctx.roundRect(rx, ry, pillW, pillH, pillR);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.shadowColor = hovered ? 'rgba(90, 212, 255, 0.62)' : 'rgba(86, 208, 255, 0.28)';
  ctx.shadowBlur = hovered ? 20 : 15;
  ctx.fillStyle = '#08143a';
  ctx.beginPath();
  ctx.roundRect(rx, ry, pillW, pillH, pillR);
  ctx.fill();
  ctx.restore();

  const ringSpread = hovered ? 12 : 7.2; // 5px coral hover ring / 3px cyan idle ring
  ctx.fillStyle = hovered ? 'rgba(255, 98, 84, 0.44)' : 'rgba(86, 208, 255, 0.28)';
  ctx.beginPath();
  ctx.roundRect(
    rx - ringSpread,
    ry - ringSpread,
    pillW + ringSpread * 2,
    pillH + ringSpread * 2,
    pillR + ringSpread,
  );
  ctx.fill();
  ctx.restore();

  // Pill 155deg gradient fill clipped cleanly inside border-box
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(rx + 1, ry + 1, pillW - 2, pillH - 2, pillR - 1);
  ctx.clip();
  const bg = ctx.createLinearGradient(rx + pillW * 0.29, ry, rx + pillW * 0.71, ry + pillH);
  if (hovered) {
    bg.addColorStop(0, 'rgba(24, 64, 162, 0.96)');
    bg.addColorStop(1, 'rgba(14, 38, 106, 0.98)');
  } else {
    bg.addColorStop(0, 'rgba(12, 32, 86, 0.94)');
    bg.addColorStop(1, 'rgba(8, 20, 58, 0.96)');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(rx, ry, pillW, pillH);
  ctx.restore();

  // Crisp 2px solid border (#88e2ff idle, #ffffff hover) flush inside outer spread ring
  ctx.beginPath();
  ctx.roundRect(
    rx + borderW * 0.5,
    ry + borderW * 0.5,
    pillW - borderW,
    pillH - borderW,
    pillR - borderW * 0.5,
  );
  ctx.lineWidth = borderW;
  ctx.strokeStyle = hovered ? '#ffffff' : '#88e2ff';
  ctx.stroke();

  // Left circular play icon (.point-hotspot-poster-icon)
  const cy = ry + pillH * 0.5;
  const iconCx = rx + borderW + padLeft + iconR;
  ctx.beginPath();
  ctx.arc(iconCx, cy, iconR, 0, Math.PI * 2);
  ctx.fillStyle = hovered ? '#67d8ff' : 'rgba(103, 216, 255, 0.22)';
  ctx.fill();

  const iconBorderW = 2.4; // 1px
  ctx.beginPath();
  ctx.arc(iconCx, cy, iconR - iconBorderW * 0.5, 0, Math.PI * 2);
  ctx.lineWidth = iconBorderW;
  ctx.strokeStyle = hovered ? '#ffffff' : 'rgba(154, 232, 255, 0.55)';
  ctx.stroke();

  // SVG <path d="M8 5.5v13l11-6.5-11-6.5Z"/> at 11px (26.4px) with margin-left: 1px (+1.2px center shift)
  const triScale = 26.4 / 24;
  const triCx = iconCx + 1.2;
  ctx.beginPath();
  ctx.moveTo(triCx - 4 * triScale, cy - 6.5 * triScale);
  ctx.lineTo(triCx - 4 * triScale, cy + 6.5 * triScale);
  ctx.lineTo(triCx + 7 * triScale, cy);
  ctx.closePath();
  ctx.fillStyle = hovered ? '#081744' : '#8ee6ff';
  ctx.fill();

  // Crisp text (.point-hotspot-poster-text)
  ctx.save();
  ctx.font = fontSpec;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0.54px';
  }
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 7.2;
  ctx.shadowOffsetY = 2.4;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rx + borderW + padLeft + iconD + gap, cy + 1);
  ctx.restore();

  return {
    texture: toTexture(canvas),
    aspect: w / h,
    pillHeightRatio: pillH / h,
    padRatioX: padGlow / w,
    padRatioY: padGlow / h,
  };
}

export function makeWorldCategoryBadgeTexture(
  label: string,
  isUniversal: boolean,
  hovered: boolean,
): { texture: CanvasTexture; aspect: number } {
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = '750 32px system-ui, -apple-system, sans-serif';
  const textW = Math.ceil(measure.measureText(label).width);

  const h = 92;
  const padGlow = 14;
  const pillH = h - padGlow * 2;
  const pillW = Math.max(132, textW + 56);
  const w = pillW + padGlow * 2;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const rx = padGlow;
  const ry = padGlow;
  const radius = pillH * 0.5;

  ctx.save();
  if (hovered) {
    ctx.shadowColor = isUniversal ? 'rgba(90, 212, 255, 0.62)' : 'rgba(150, 242, 232, 0.52)';
    ctx.shadowBlur = 12;
  }
  ctx.beginPath();
  ctx.roundRect(rx - 3, ry - 3, pillW + 6, pillH + 6, radius + 3);
  ctx.lineWidth = hovered ? 7 : 5;
  ctx.strokeStyle = hovered
    ? isUniversal
      ? 'rgba(255, 98, 84, 0.46)'
      : 'rgba(150, 242, 232, 0.42)'
    : isUniversal
      ? 'rgba(86, 208, 255, 0.30)'
      : 'rgba(255, 226, 182, 0.26)';
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(rx, ry, pillW, pillH, radius);
  ctx.fillStyle = hovered
    ? isUniversal
      ? 'rgba(38, 96, 214, 0.95)'
      : 'rgba(53, 104, 92, 0.94)'
    : isUniversal
      ? 'rgba(11, 29, 78, 0.93)'
      : 'rgba(23, 51, 44, 0.92)';
  ctx.fill();

  const sheen = ctx.createLinearGradient(0, ry, 0, ry + pillH * 0.72);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.15)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fill();

  ctx.lineWidth = 3.8;
  ctx.strokeStyle = hovered
    ? isUniversal
      ? '#ffffff'
      : '#c2f2ef'
    : isUniversal
      ? '#79dcff'
      : '#ffe2b6';
  ctx.stroke();

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = isUniversal ? '#f2f7ff' : '#fff1d7';
  ctx.font = '750 32px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w * 0.5, h * 0.5 + 1);
  ctx.restore();

  return { texture: toTexture(canvas), aspect: w / h };
}

export function makeRouteRibbonBaseTexture(isUniversal: boolean): CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const lon = ctx.createLinearGradient(0, 0, w, 0);
  if (isUniversal) {
    lon.addColorStop(0, 'rgba(79, 210, 255, 0.16)');
    lon.addColorStop(0.45, 'rgba(79, 210, 255, 0.94)');
    lon.addColorStop(1, 'rgba(255, 98, 84, 1)');
  } else {
    lon.addColorStop(0, 'rgba(85, 246, 227, 0.16)');
    lon.addColorStop(0.45, 'rgba(85, 246, 227, 0.94)');
    lon.addColorStop(1, 'rgba(255, 212, 138, 1)');
  }
  ctx.fillStyle = lon;
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = 'destination-in';
  const lat = ctx.createLinearGradient(0, 0, 0, h);
  lat.addColorStop(0, 'rgba(0, 0, 0, 0)');
  lat.addColorStop(0.18, 'rgba(0, 0, 0, 0.16)');
  lat.addColorStop(0.36, 'rgba(0, 0, 0, 0.42)');
  lat.addColorStop(0.43, 'rgba(0, 0, 0, 1)');
  lat.addColorStop(0.57, 'rgba(0, 0, 0, 1)');
  lat.addColorStop(0.64, 'rgba(0, 0, 0, 0.42)');
  lat.addColorStop(0.82, 'rgba(0, 0, 0, 0.16)');
  lat.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = lat;
  ctx.fillRect(0, 0, w, h);

  const cap = ctx.createLinearGradient(0, 0, w, 0);
  cap.addColorStop(0, 'rgba(0, 0, 0, 0)');
  cap.addColorStop(0.035, 'rgba(0, 0, 0, 1)');
  cap.addColorStop(0.975, 'rgba(0, 0, 0, 1)');
  cap.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = cap;
  ctx.fillRect(0, 0, w, h);

  ctx.globalCompositeOperation = 'source-over';
  return toTexture(canvas);
}

export function makeRouteRibbonPulseTexture(isUniversal: boolean): CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.save();
  ctx.shadowColor = isUniversal ? 'rgba(79, 210, 255, 0.95)' : 'rgba(85, 246, 227, 0.95)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#fffdf9';
  ctx.beginPath();
  ctx.roundRect(78, 53, 100, 22, 11);
  ctx.fill();
  ctx.restore();

  const tex = toTexture(canvas);
  tex.wrapS = RepeatWrapping;
  return tex;
}

export function makeRouteOriginTexture(isUniversal: boolean): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;

  const glow = ctx.createRadialGradient(c, c, 12, c, c, 58);
  glow.addColorStop(0, isUniversal ? 'rgba(79, 210, 255, 0.62)' : 'rgba(85, 246, 227, 0.62)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c, c, 58, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(c, c, 24, 0, Math.PI * 2);
  ctx.fillStyle = isUniversal ? '#4fd2ff' : '#55f6e3';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = isUniversal ? '#09183e' : '#0f241f';
  ctx.stroke();

  return toTexture(canvas);
}
