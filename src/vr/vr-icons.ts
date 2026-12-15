export type VrIconName =
  | 'locationPin'
  | 'vrHeadset'
  | 'stereoSplit'
  | 'qaBubble'
  | 'mic'
  | 'speakerHigh'
  | 'speakerLow'
  | 'speakerMuted'
  | 'stopSquare'
  | 'settings'
  | 'cart'
  | 'cube3d'
  | 'crosshair'
  | 'play'
  | 'pause'
  | 'image'
  | 'curiosityInfo'
  | 'triviaQuestion'
  | 'close'
  | 'check'
  | 'arrowLeft'
  | 'arrowRight'
  | 'chevronUp'
  | 'chevronDown'
  | 'chevronLeft'
  | 'chevronRight'
  | 'routeDot'
  | 'radioOn'
  | 'radioOff';

const LOCATION_PIN_PATH =
  'M12 2a7 7 0 0 0-7 7c0 5.1 7 13 7 13s7-7.9 7-13a7 7 0 0 0-7-7Zm0 9.6a2.6 2.6 0 1 1 0-5.2 2.6 2.6 0 0 1 0 5.2Z';
const QA_BUBBLE_OUTER =
  'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z';
const QA_BUBBLE_Q = 'M9.8 9.3a2.3 2.3 0 0 1 4.4.8c0 1.5-2.2 2-2.2 3.2';
const MIC_STAND_PATH = 'M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6';
const SPEAKER_POLY_PATH = 'M11 5 6 9H2v6h4l5 4V5Z';
const SPEAKER_WAVE_LOW = 'M15.54 8.46a5 5 0 0 1 0 7.07';
const SPEAKER_WAVE_HIGH = 'M19.07 4.93a10 10 0 0 1 0 14.14';
const SETTINGS_GEAR_PATH =
  'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z';
const CART_BODY_PATH = 'M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6';
const CUBE_OUTER_PATH = 'M12 2 3.5 6.8v10.4L12 22l8.5-4.8V6.8L12 2Z';
const CUBE_INNER_PATH = 'M3.5 6.8 12 11.6l8.5-4.8M12 11.6V22';
const PLAY_TRIANGLE_PATH = 'M8 5.5v13l11-6.5-11-6.5Z';
const CURIOSITY_STEM_PATH = 'M10.3 11.2h2.2v6.2h1.2';
const TRIVIA_HOOK_PATH = 'M9.3 9.1a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.4-2.7 4';

export function drawVrIcon(
  ctx: CanvasRenderingContext2D,
  name: VrIconName,
  cx: number,
  cy: number,
  size: number,
  color: string,
) {
  if (typeof Path2D === 'undefined' || size <= 0) return;

  ctx.save();
  ctx.translate(cx - size * 0.5, cy - size * 0.5);
  const scale = size / 24;
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (name) {
    case 'locationPin':
      ctx.fill(new Path2D(LOCATION_PIN_PATH), 'evenodd');
      break;

    case 'vrHeadset':
      ctx.beginPath();
      ctx.roundRect(2, 7, 20, 10, 3.5);
      ctx.stroke();
      ctx.stroke(new Path2D('M9.5 17c.7-1.6 1.5-2.4 2.5-2.4s1.8.8 2.5 2.4'));
      ctx.beginPath();
      ctx.arc(7.5, 12, 1.7, 0, Math.PI * 2);
      ctx.arc(16.5, 12, 1.7, 0, Math.PI * 2);
      ctx.stroke();
      break;

    case 'stereoSplit':
      ctx.beginPath();
      ctx.roundRect(2, 6, 8.2, 12, 2.4);
      ctx.roundRect(13.8, 6, 8.2, 12, 2.4);
      ctx.stroke();
      ctx.stroke(new Path2D('M12 3.5v17'));
      ctx.beginPath();
      ctx.arc(6.1, 12, 1.7, 0, Math.PI * 2);
      ctx.arc(17.9, 12, 1.7, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'qaBubble':
      ctx.stroke(new Path2D(QA_BUBBLE_OUTER));
      ctx.stroke(new Path2D(QA_BUBBLE_Q));
      ctx.beginPath();
      ctx.arc(12.05, 16, 1.05, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'mic':
      ctx.beginPath();
      ctx.roundRect(9, 2, 6, 13, 3);
      ctx.stroke();
      ctx.stroke(new Path2D(MIC_STAND_PATH));
      break;

    case 'speakerHigh':
      ctx.stroke(new Path2D(SPEAKER_POLY_PATH));
      ctx.stroke(new Path2D(SPEAKER_WAVE_LOW));
      ctx.stroke(new Path2D(SPEAKER_WAVE_HIGH));
      break;

    case 'speakerLow':
      ctx.stroke(new Path2D(SPEAKER_POLY_PATH));
      ctx.stroke(new Path2D(SPEAKER_WAVE_LOW));
      break;

    case 'speakerMuted':
      ctx.stroke(new Path2D(SPEAKER_POLY_PATH));
      ctx.stroke(new Path2D('M22 9l-6 6M16 9l6 6'));
      break;

    case 'stopSquare':
      ctx.beginPath();
      ctx.roundRect(6, 6, 12, 12, 2.2);
      ctx.fill();
      break;

    case 'settings':
      ctx.beginPath();
      ctx.arc(12, 12, 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.stroke(new Path2D(SETTINGS_GEAR_PATH));
      break;

    case 'cart':
      ctx.stroke(new Path2D(CART_BODY_PATH));
      ctx.beginPath();
      ctx.arc(9, 20.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(20, 20.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'cube3d':
      ctx.stroke(new Path2D(CUBE_OUTER_PATH));
      ctx.stroke(new Path2D(CUBE_INNER_PATH));
      break;

    case 'crosshair':
      ctx.beginPath();
      ctx.arc(12, 12, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.stroke(new Path2D('M12 2v3m0 14v3M2 12h3m14 0h3'));
      ctx.beginPath();
      ctx.arc(12, 12, 1.3, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'play':
      ctx.fill(new Path2D(PLAY_TRIANGLE_PATH));
      break;

    case 'pause':
      ctx.beginPath();
      ctx.roundRect(6, 5, 4, 14, 1);
      ctx.roundRect(14, 5, 4, 14, 1);
      ctx.fill();
      break;

    case 'image':
      ctx.beginPath();
      ctx.roundRect(3, 3, 18, 18, 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8.5, 8.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke(new Path2D('m21 15-5-5L5 21'));
      break;

    case 'curiosityInfo':
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(12, 7.2, 1.75, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke(new Path2D(CURIOSITY_STEM_PATH));
      break;

    case 'triviaQuestion':
      ctx.lineWidth = 2.5;
      ctx.stroke(new Path2D(TRIVIA_HOOK_PATH));
      ctx.beginPath();
      ctx.arc(12, 17.8, 1.5, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'close':
      ctx.lineWidth = 2.2;
      ctx.stroke(new Path2D('M18 6 6 18M6 6l12 12'));
      break;

    case 'check':
      ctx.lineWidth = 2.4;
      ctx.stroke(new Path2D('M20 6 9 17l-5-5'));
      break;

    case 'arrowLeft':
      ctx.lineWidth = 2.2;
      ctx.stroke(new Path2D('M19 12H5m6-6-6 6 6 6'));
      break;

    case 'arrowRight':
      ctx.lineWidth = 2.2;
      ctx.stroke(new Path2D('M5 12h14m-6-6 6 6-6 6'));
      break;

    case 'chevronUp':
      ctx.lineWidth = 2.4;
      ctx.stroke(new Path2D('m6 15 6-6 6 6'));
      break;

    case 'chevronDown':
      ctx.lineWidth = 2.4;
      ctx.stroke(new Path2D('m6 9 6 6 6-6'));
      break;

    case 'chevronLeft':
      ctx.lineWidth = 2.4;
      ctx.stroke(new Path2D('m15 18-6-6 6-6'));
      break;

    case 'chevronRight':
      ctx.lineWidth = 2.4;
      ctx.stroke(new Path2D('m9 18 6-6-6-6'));
      break;

    case 'routeDot':
      ctx.globalAlpha = 0.32;
      ctx.beginPath();
      ctx.arc(12, 12, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(12, 12, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'radioOn':
      ctx.beginPath();
      ctx.arc(12, 12, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12, 12, 4.2, 0, Math.PI * 2);
      ctx.fill();
      break;

    case 'radioOff':
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.arc(12, 12, 8, 0, Math.PI * 2);
      ctx.stroke();
      break;
  }

  ctx.restore();
}
