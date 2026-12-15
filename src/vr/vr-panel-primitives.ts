import { drawCoverImageRounded } from './vr-assets';
import { drawVrIcon, type VrIconName } from './vr-icons';
import type { VrHitRegion } from './vr-panel-types';

export interface ScrolledHitHelper {
  pushHit: (region: VrHitRegion) => void;
  isVisible: (y: number, h: number) => boolean;
}

export function measureWrappedTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 12,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';

  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      if (lines.length >= maxLines) {
        lines[lines.length - 1] = `${lines[lines.length - 1].slice(0, -1)}…`;
        return lines;
      }
      line = words[i];
    } else {
      line = test;
    }
  }
  if (line) {
    lines.push(line);
  }
  return lines;
}

export function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 12,
): number {
  const lines = measureWrappedTextLines(ctx, text, maxWidth, maxLines);
  let curY = y;
  for (const l of lines) {
    ctx.fillText(l, x, curY);
    curY += lineHeight;
  }
  return curY;
}

export interface VrButtonSpec {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  hitLabel?: string;
  sublabel?: string;
  badge?: string;
  icon?: VrIconName;
  iconColor?: string;
  trailingIcon?: VrIconName;
  active?: boolean;
  isUniversal?: boolean;
  accent?: 'primary' | 'danger' | 'gold' | 'neutral' | 'coral';
  align?: 'center' | 'left';
  fontSize?: number;
  onSelect: () => void;
}

export function drawButton(
  ctx: CanvasRenderingContext2D,
  hits: VrHitRegion[],
  hoveredId: string | null,
  spec: VrButtonSpec,
) {
  const {
    id,
    x,
    y,
    w,
    h,
    label,
    hitLabel,
    sublabel,
    badge,
    icon,
    iconColor,
    trailingIcon,
    active,
    isUniversal = true,
    accent = 'neutral',
    align = 'center',
    fontSize,
    onSelect,
  } = spec;
  const hovered = hoveredId === id;
  hits.push({ id, x, y, w, h, label: hitLabel ?? (label || id), onSelect });

  const r = Math.min(18, h / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);

  if (accent === 'danger') {
    ctx.fillStyle = hovered ? 'rgba(235, 64, 56, 0.95)' : 'rgba(172, 34, 42, 0.88)';
  } else if (accent === 'coral') {
    ctx.fillStyle = hovered ? 'rgba(246, 78, 66, 0.96)' : 'rgba(218, 56, 48, 0.90)';
  } else if (accent === 'primary' || (active && isUniversal)) {
    ctx.fillStyle = hovered ? 'rgba(46, 114, 242, 0.96)' : 'rgba(29, 78, 216, 0.88)';
  } else if (accent === 'gold' || (active && !isUniversal)) {
    ctx.fillStyle = hovered ? 'rgba(42, 132, 110, 0.96)' : 'rgba(26, 98, 82, 0.90)';
  } else if (isUniversal) {
    ctx.fillStyle = hovered ? 'rgba(38, 86, 184, 0.82)' : 'rgba(22, 49, 114, 0.62)';
  } else {
    ctx.fillStyle = hovered ? 'rgba(42, 78, 68, 0.86)' : 'rgba(22, 44, 38, 0.68)';
  }
  ctx.fill();

  ctx.lineWidth = hovered || active ? 2.6 : 1.5;
  ctx.strokeStyle = hovered
    ? '#ffffff'
    : active
      ? isUniversal
        ? '#67d8ff'
        : '#9ef5ea'
      : accent === 'danger' || accent === 'coral'
        ? 'rgba(255, 174, 166, 0.82)'
        : accent === 'gold'
          ? 'rgba(158, 245, 234, 0.72)'
          : isUniversal
            ? 'rgba(146, 216, 255, 0.38)'
            : 'rgba(194, 232, 218, 0.34)';
  ctx.stroke();

  const resolvedIconColor =
    iconColor ??
    (accent === 'coral' || accent === 'danger' || accent === 'primary' || accent === 'gold'
      ? '#ffffff'
      : isUniversal
        ? '#7ee0ff'
        : '#9ef5ea');
  const midY = sublabel ? y + h * 0.38 : y + h * 0.5;
  const mainFont = fontSize ?? (align === 'left' ? 21 : 20);

  if (icon && !label) {
    drawVrIcon(ctx, icon, x + w * 0.5, y + h * 0.5, Math.min(21, h * 0.5), iconColor ?? '#ffffff');
  } else if (align === 'left') {
    const leftPad = icon ? 46 : 16;
    const rightReserve = badge ? 110 : trailingIcon ? 42 : 16;
    const maxW = Math.max(40, w - leftPad - rightReserve);
    if (icon) {
      drawVrIcon(ctx, icon, x + 25, y + h * 0.5, 19, resolvedIconColor);
    }
    if (trailingIcon) {
      drawVrIcon(
        ctx,
        trailingIcon,
        x + w - 22,
        y + h * 0.5,
        17,
        isUniversal ? '#7ee0ff' : '#9ef5ea',
      );
    }
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `700 ${mainFont}px system-ui, sans-serif`;
    ctx.fillText(label, x + leftPad, sublabel ? y + h * 0.37 : y + h * 0.5, maxW);
    if (sublabel) {
      ctx.fillStyle = isUniversal ? '#a4e6ff' : '#bcefe5';
      ctx.font = '500 16px system-ui, sans-serif';
      ctx.fillText(sublabel, x + leftPad, y + h * 0.72, maxW);
    }
  } else {
    ctx.font = `700 ${mainFont}px system-ui, sans-serif`;
    const iconSize = 18;
    const iconGap = 7;
    const leadW = icon ? iconSize + iconGap : 0;
    const trailW = trailingIcon ? iconSize + iconGap : 0;
    const availTextW = Math.max(24, w - 20 - leadW - trailW);
    const measuredW = Math.min(availTextW, ctx.measureText(label).width);
    const groupW = leadW + measuredW + trailW;
    const startX = x + (w - groupW) * 0.5;

    if (icon) {
      drawVrIcon(ctx, icon, startX + iconSize * 0.5, midY, iconSize, resolvedIconColor);
    }
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(label, startX + leadW, midY, availTextW);
    if (trailingIcon) {
      drawVrIcon(
        ctx,
        trailingIcon,
        startX + leadW + measuredW + iconGap + iconSize * 0.5,
        midY,
        iconSize,
        '#ffffff',
      );
    }
    if (sublabel) {
      ctx.fillStyle = isUniversal ? '#a8ecff' : '#c2f2e8';
      ctx.textAlign = 'center';
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.fillText(sublabel, x + w * 0.5, y + h * 0.72, w - 18);
    }
  }

  if (badge) {
    const bw = Math.min(96, Math.max(54, badge.length * 10 + 20));
    const bx = x + w - bw - 12;
    const by = y + (h - 28) * 0.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 28, 14);
    ctx.fillStyle = isUniversal ? 'rgba(90, 212, 255, 0.24)' : 'rgba(216, 176, 106, 0.28)';
    ctx.fill();
    ctx.fillStyle = isUniversal ? '#9ce6ff' : '#ffe4a8';
    ctx.textAlign = 'center';
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText(badge, bx + bw * 0.5, by + 14, bw - 10);
  }
}

export function drawPhotoCard(
  ctx: CanvasRenderingContext2D,
  scrollHelper: ScrolledHitHelper,
  hoveredId: string | null,
  spec: {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    img: HTMLImageElement | null;
    title: string;
    subtitle: string;
    centered?: boolean;
    titleFontSize?: number;
    topPill?: string;
    topPillIcon?: VrIconName;
    active?: boolean;
    isUniversal: boolean;
    onSelect: () => void;
    secondaryAction?: {
      id: string;
      icon: VrIconName;
      hitLabel: string;
      active?: boolean;
      onSelect: () => void;
    };
  },
) {
  const {
    id,
    x,
    y,
    w,
    h,
    img,
    title,
    subtitle,
    centered = false,
    titleFontSize = 18,
    topPill,
    topPillIcon,
    active,
    isUniversal,
    onSelect,
    secondaryAction,
  } = spec;

  if (!scrollHelper.isVisible(y, h)) return;

  const hovered = hoveredId === id;
  const radius = 16;

  // Base fallback card background while thumbnail streams in
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  const placeholder = ctx.createLinearGradient(x, y, x + w, y + h);
  if (isUniversal) {
    placeholder.addColorStop(0, '#122c6f');
    placeholder.addColorStop(1, '#09173e');
  } else {
    placeholder.addColorStop(0, '#1c3830');
    placeholder.addColorStop(1, '#0e1f1a');
  }
  ctx.fillStyle = placeholder;
  ctx.fill();

  if (img && img.naturalWidth > 0) {
    drawCoverImageRounded(ctx, img, img.naturalWidth, img.naturalHeight, x, y, w, h, radius);
  }

  const topRightReserve = secondaryAction ? 46 : 0;
  const textMaxW = Math.max(80, w - (centered ? 22 : 28));
  ctx.font = `760 ${titleFontSize}px system-ui, sans-serif`;
  const titleLines = measureWrappedTextLines(ctx, title, textMaxW, centered ? 2 : 3);
  ctx.font = '600 14px system-ui, sans-serif';
  const subLines = subtitle ? measureWrappedTextLines(ctx, subtitle, textMaxW, 2) : [];

  const titleLineH = Math.round(titleFontSize * 1.16);
  const subLineH = 17;
  const textBlockH =
    titleLines.length * titleLineH + (subLines.length > 0 ? subLines.length * subLineH + 4 : 0) + 20;

  // Vignette matching .scene-category-card::before (centered radial scrim when centered, bottom vignette otherwise)
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  if (centered) {
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const outerR = Math.hypot(w, h) * 0.58;
    const vig = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.12, cx, cy, outerR);
    if (isUniversal) {
      vig.addColorStop(0, 'rgba(7, 18, 50, 0.64)');
      vig.addColorStop(0.6, 'rgba(7, 19, 52, 0.48)');
      vig.addColorStop(1, 'rgba(6, 16, 44, 0.80)');
    } else {
      vig.addColorStop(0, 'rgba(12, 24, 20, 0.64)');
      vig.addColorStop(0.6, 'rgba(12, 24, 20, 0.48)');
      vig.addColorStop(1, 'rgba(10, 20, 17, 0.80)');
    }
    ctx.fillStyle = vig;
  } else {
    const vigTop = Math.max(y, Math.min(y + h * 0.15, y + h - textBlockH - 28));
    const vig = ctx.createLinearGradient(x, vigTop, x, y + h);
    vig.addColorStop(0, 'rgba(6, 14, 34, 0.08)');
    vig.addColorStop(0.45, 'rgba(6, 14, 34, 0.64)');
    vig.addColorStop(1, isUniversal ? 'rgba(6, 15, 42, 0.96)' : 'rgba(10, 22, 19, 0.96)');
    ctx.fillStyle = vig;
  }
  ctx.fillRect(x, y, w, h);
  ctx.restore();

  // Card border (coral/gold 2.5px when active, cyan/white on hover)
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.lineWidth = active || hovered ? 3 : 1.5;
  ctx.strokeStyle = hovered
    ? '#ffffff'
    : active
      ? isUniversal
        ? '#ff6b5e'
        : '#e6b86a'
      : isUniversal
        ? 'rgba(138, 214, 255, 0.42)'
        : 'rgba(184, 232, 218, 0.36)';
  ctx.stroke();

  if (topPill) {
    ctx.font = '700 14px system-ui, sans-serif';
    const iconExtra = topPillIcon ? 20 : 0;
    const pw = Math.min(w - 24 - topRightReserve, ctx.measureText(topPill).width + 24 + iconExtra);
    ctx.beginPath();
    ctx.roundRect(x + 12, y + 12, pw, 28, 14);
    ctx.fillStyle = active
      ? isUniversal
        ? 'rgba(255, 92, 77, 0.94)'
        : 'rgba(216, 176, 106, 0.95)'
      : 'rgba(9, 22, 58, 0.84)';
    ctx.fill();
    const pillFg = active && !isUniversal ? '#12221d' : '#ffffff';
    if (topPillIcon) {
      drawVrIcon(ctx, topPillIcon, x + 26, y + 26, 13, isUniversal ? '#7ee0ff' : '#9ef5ea');
    }
    ctx.fillStyle = pillFg;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(topPill, x + 24 + (topPillIcon ? 14 : 0), y + 26, pw - 20 - iconExtra);
  }

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(4, 10, 28, 0.92)';
  ctx.shadowBlur = 6;

  if (centered) {
    ctx.textAlign = 'center';
    const centerX = x + w * 0.5;
    const totalInnerH =
      titleLines.length * titleLineH + (subLines.length > 0 ? 4 + subLines.length * subLineH : 0);
    const startBlockY = y + (h - totalInnerH) * 0.5 + titleLineH * 0.5;

    ctx.fillStyle = '#ffffff';
    ctx.font = `760 ${titleFontSize}px system-ui, sans-serif`;
    for (let i = 0; i < titleLines.length; i++) {
      const line = titleLines[i];
      const lw = ctx.measureText(line).width;
      const ly = startBlockY + i * titleLineH;
      if (lw > textMaxW) {
        ctx.fillText(line, centerX, ly, textMaxW);
      } else {
        ctx.fillText(line, centerX, ly);
      }
    }

    if (subLines.length > 0) {
      ctx.fillStyle = isUniversal ? '#6be2ff' : '#9ef5ea';
      ctx.font = '650 14px system-ui, sans-serif';
      const subStartY =
        startBlockY + (titleLines.length - 1) * titleLineH + titleLineH * 0.5 + 4 + subLineH * 0.5;
      for (let i = 0; i < subLines.length; i++) {
        const line = subLines[i];
        const lw = ctx.measureText(line).width;
        const ly = subStartY + i * subLineH;
        if (lw > textMaxW) {
          ctx.fillText(line, centerX, ly, textMaxW);
        } else {
          ctx.fillText(line, centerX, ly);
        }
      }
    }
  } else {
    ctx.textAlign = 'left';
    ctx.fillStyle = isUniversal ? '#6be2ff' : '#9ef5ea';
    ctx.font = '600 14.5px system-ui, sans-serif';
    const subFirstY = y + h - 14 - Math.max(0, subLines.length - 1) * subLineH;
    for (let i = 0; i < subLines.length; i++) {
      const line = subLines[i];
      const lw = ctx.measureText(line).width;
      if (lw > textMaxW) {
        ctx.fillText(line, x + 14, subFirstY + i * subLineH, textMaxW);
      } else {
        ctx.fillText(line, x + 14, subFirstY + i * subLineH);
      }
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${titleFontSize}px system-ui, sans-serif`;
    const titleLastY = subLines.length > 0 ? subFirstY - 21 : y + h - 16;
    const titleFirstY = titleLastY - (titleLines.length - 1) * titleLineH;
    for (let i = 0; i < titleLines.length; i++) {
      const line = titleLines[i];
      const lw = ctx.measureText(line).width;
      if (lw > textMaxW) {
        ctx.fillText(line, x + 14, titleFirstY + i * titleLineH, textMaxW);
      } else {
        ctx.fillText(line, x + 14, titleFirstY + i * titleLineH);
      }
    }
  }
  ctx.restore();

  scrollHelper.pushHit({ id, x, y, w, h, label: title, onSelect });

  if (secondaryAction) {
    const btnSize = 36;
    const sx = x + w - btnSize - 10;
    const sy = y + 10;
    const sHover = hoveredId === secondaryAction.id;
    ctx.save();
    ctx.shadowColor = 'rgba(4, 10, 28, 0.55)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.roundRect(sx, sy, btnSize, btnSize, 11);
    ctx.fillStyle = secondaryAction.active
      ? isUniversal
        ? 'rgba(255, 98, 84, 0.95)'
        : 'rgba(42, 138, 114, 0.95)'
      : sHover
        ? isUniversal
          ? 'rgba(46, 112, 236, 0.96)'
          : 'rgba(42, 132, 110, 0.96)'
        : isUniversal
          ? 'rgba(10, 25, 68, 0.88)'
          : 'rgba(16, 36, 30, 0.88)';
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = sHover ? 2.2 : 1.6;
    ctx.strokeStyle = sHover
      ? '#ffffff'
      : isUniversal
        ? 'rgba(136, 218, 255, 0.72)'
        : 'rgba(158, 245, 234, 0.68)';
    ctx.stroke();

    drawVrIcon(
      ctx,
      secondaryAction.icon,
      sx + btnSize * 0.5,
      sy + btnSize * 0.5,
      18,
      '#ffffff',
    );

    // Pushed AFTER card hit so findHitAtUv (reverse order) gives priority to top-right icon button!
    scrollHelper.pushHit({
      id: secondaryAction.id,
      x: sx,
      y: sy,
      w: btnSize,
      h: btnSize,
      label: secondaryAction.hitLabel,
      onSelect: secondaryAction.onSelect,
    });
  }
}

export function drawSwitchRow(
  ctx: CanvasRenderingContext2D,
  scrollHelper: ScrolledHitHelper,
  hoveredId: string | null,
  spec: {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    label: string;
    description: string;
    checked: boolean;
    isUniversal: boolean;
    onToggle: () => void;
  },
) {
  const { id, x, y, w, h, label, description, checked, isUniversal, onToggle } = spec;
  if (!scrollHelper.isVisible(y, h)) return;
  const hovered = hoveredId === id;

  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fillStyle = hovered
    ? isUniversal
      ? 'rgba(32, 72, 162, 0.62)'
      : 'rgba(34, 68, 58, 0.66)'
    : isUniversal
      ? 'rgba(16, 38, 92, 0.52)'
      : 'rgba(18, 38, 32, 0.56)';
  ctx.fill();
  ctx.lineWidth = hovered ? 2.2 : 1.3;
  ctx.strokeStyle = hovered
    ? '#ffffff'
    : isUniversal
      ? 'rgba(136, 212, 255, 0.3)'
      : 'rgba(184, 232, 218, 0.28)';
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText(label, x + 18, y + h * 0.36, w - 120);

  ctx.fillStyle = isUniversal ? '#a4dcff' : '#bfe8de';
  ctx.font = '500 16px system-ui, sans-serif';
  ctx.fillText(description, x + 18, y + h * 0.7, w - 120);

  // Switch pill matching .gaia-switch
  const swW = 64;
  const swH = 34;
  const swX = x + w - swW - 20;
  const swY = y + (h - swH) * 0.5;
  ctx.beginPath();
  ctx.roundRect(swX, swY, swW, swH, 17);
  ctx.fillStyle = checked
    ? isUniversal
      ? '#2563eb'
      : '#2d9d83'
    : 'rgba(12, 24, 52, 0.85)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = checked
    ? isUniversal
      ? '#6be2ff'
      : '#9ef5ea'
    : 'rgba(148, 184, 224, 0.42)';
  ctx.stroke();

  const knobX = checked ? swX + swW - 17 : swX + 17;
  ctx.beginPath();
  ctx.arc(knobX, swY + swH * 0.5, 12, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  scrollHelper.pushHit({ id, x, y, w, h, label, onSelect: onToggle });
}
