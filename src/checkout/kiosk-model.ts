import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace,
  type BufferGeometry, type Material,
} from 'three';

export type KioskLedState = 'idle' | 'active' | 'processing' | 'success';

export interface KioskModelHandle {
  group: Group;
  hitMeshes: Mesh[];
  screenCenterY: number;
  screenFrontZ: number;
  screenWorldWidth: number;
  screenWorldHeight: number;
  setLedState(state: KioskLedState): void;
  setCardReaderActive(active: boolean): void;
  setReceiptVisible(visible: boolean): void;
  dispose(): void;
}

const LED_PALETTE: Record<KioskLedState, { color: number; emissive: number }> = {
  idle: { color: 0xffe0a6, emissive: 0xc89548 },
  active: { color: 0x8ef5e6, emissive: 0x3ab8a6 },
  processing: { color: 0xffcf75, emissive: 0xe69c24 },
  success: { color: 0x6ef2b4, emissive: 0x27b873 },
};

function createFloorShadowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(24, 30, 22, 0.45)');
  gradient.addColorStop(0.55, 'rgba(28, 36, 26, 0.18)');
  gradient.addColorStop(1, 'rgba(28, 36, 26, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createStoneTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ddd3c0';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 320; i++) {
    const x = (i * 73) % 128;
    const y = (i * 41) % 128;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 250, 240, 0.16)' : 'rgba(120, 104, 82, 0.12)';
    ctx.fillRect(x, y, 3, 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createHeaderSignTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#243830';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#d8b06a';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 496, 80);
  ctx.fillStyle = '#fff5e1';
  ctx.font = '700 32px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GAIA · AUTOPAGO', 256, 50);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createPoweredOffScreenTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, 384);
  bg.addColorStop(0, '#070f0d');
  bg.addColorStop(0.55, '#050b0a');
  bg.addColorStop(1, '#030706');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 384);

  const sheen = ctx.createLinearGradient(0, 0, 256, 384);
  sheen.addColorStop(0, 'rgba(210, 245, 238, 0.085)');
  sheen.addColorStop(0.28, 'rgba(150, 235, 224, 0.025)');
  sheen.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
  sheen.addColorStop(0.82, 'rgba(110, 210, 198, 0.03)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 256, 384);

  ctx.strokeStyle = '#182b26';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 378);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createKioskModel(): KioskModelHandle {
  const group = new Group();
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const hitMeshes: Mesh[] = [];

  const trackGeo = <T extends BufferGeometry>(geo: T): T => { geometries.push(geo); return geo; };
  const trackMat = <T extends Material>(mat: T): T => { materials.push(mat); return mat; };

  const stoneTex = createStoneTexture();
  const stoneMat = trackMat(new MeshStandardMaterial({ map: stoneTex, color: 0xe2d8c5, roughness: 0.78, metalness: 0.08 }));
  const bodyMat = trackMat(new MeshStandardMaterial({ color: 0x2c4239, roughness: 0.48, metalness: 0.36 }));
  const trimMat = trackMat(new MeshStandardMaterial({ color: 0x3b5449, roughness: 0.38, metalness: 0.45 }));
  const bronzeMat = trackMat(new MeshStandardMaterial({ color: 0xc89b57, roughness: 0.32, metalness: 0.78 }));
  const recessMat = trackMat(new MeshBasicMaterial({ color: 0x101e1a }));
  const ledMat = trackMat(new MeshStandardMaterial({
    color: LED_PALETTE.idle.color,
    emissive: new Color(LED_PALETTE.idle.emissive),
    emissiveIntensity: 0.75,
    roughness: 0.25,
  }));
  const readerGlowMat = trackMat(new MeshStandardMaterial({
    color: 0x5c7a70,
    emissive: new Color(0x1f3d35),
    emissiveIntensity: 0.45,
    roughness: 0.28,
  }));

  const shadowTex = createFloorShadowTexture();
  const shadowMat = trackMat(new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  const shadow = new Mesh(trackGeo(new PlaneGeometry(1.45, 1.15)), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, -1.545, 0.04);
  group.add(shadow);

  const base = new Mesh(trackGeo(new BoxGeometry(0.76, 0.08, 0.60)), stoneMat);
  base.position.set(0, -1.51, 0.02);
  const baseTrim = new Mesh(trackGeo(new BoxGeometry(0.78, 0.022, 0.62)), bronzeMat);
  baseTrim.position.set(0, -1.465, 0.02);

  const column = new Mesh(trackGeo(new BoxGeometry(0.48, 0.74, 0.30)), stoneMat);
  column.position.set(0, -1.09, -0.02);
  const columnBand = new Mesh(trackGeo(new BoxGeometry(0.50, 0.03, 0.32)), bronzeMat);
  columnBand.position.set(0, -0.74, -0.02);

  const shelf = new Mesh(trackGeo(new BoxGeometry(0.80, 0.08, 0.36)), trimMat);
  shelf.position.set(0, -0.68, 0.06);
  const shelfTrim = new Mesh(trackGeo(new BoxGeometry(0.82, 0.02, 0.38)), bronzeMat);
  shelfTrim.position.set(0, -0.64, 0.06);

  const scannerGlass = new Mesh(
    trackGeo(new BoxGeometry(0.20, 0.016, 0.14)),
    trackMat(new MeshStandardMaterial({ color: 0x162c28, emissive: 0x1b6359, emissiveIntensity: 0.65 })),
  );
  scannerGlass.position.set(-0.20, -0.64, 0.12);

  const printerSlot = new Mesh(trackGeo(new BoxGeometry(0.16, 0.018, 0.04)), recessMat);
  printerSlot.position.set(0, -0.642, 0.19);

  const receiptMat = trackMat(new MeshStandardMaterial({ color: 0xfaf7ef, roughness: 0.75 }));
  const receiptPaper = new Mesh(trackGeo(new BoxGeometry(0.12, 0.13, 0.006)), receiptMat);
  receiptPaper.position.set(0, -0.70, 0.22);
  receiptPaper.rotation.x = 0.28;
  receiptPaper.visible = false;

  const pinpadArm = new Mesh(trackGeo(new CylinderGeometry(0.022, 0.026, 0.14, 12)), trimMat);
  pinpadArm.position.set(0.25, -0.61, 0.14);
  const pinpadBody = new Mesh(trackGeo(new BoxGeometry(0.15, 0.045, 0.21)), bodyMat);
  pinpadBody.position.set(0.25, -0.54, 0.17);
  pinpadBody.rotation.x = 0.48;
  const pinpadSlot = new Mesh(trackGeo(new BoxGeometry(0.11, 0.014, 0.03)), readerGlowMat);
  pinpadSlot.position.set(0.25, -0.565, 0.255);
  pinpadSlot.rotation.x = 0.48;

  const screenWorldWidth = 0.66;
  const screenWorldHeight = 1.02;
  const screenCenterY = -0.06;
  const cabinetDepth = 0.15;
  const screenFrontZ = cabinetDepth / 2 + 0.004;

  const cabinetFrame = new Mesh(trackGeo(new BoxGeometry(0.84, 1.28, cabinetDepth - 0.02)), bronzeMat);
  cabinetFrame.position.set(0, -0.03, -0.005);

  const cabinet = new Mesh(trackGeo(new BoxGeometry(0.80, 1.24, cabinetDepth)), bodyMat);
  cabinet.position.set(0, -0.03, 0);

  const canopy = new Mesh(trackGeo(new BoxGeometry(0.88, 0.045, 0.24)), stoneMat);
  canopy.position.set(0, 0.615, 0.03);

  const bezelBacking = new Mesh(
    trackGeo(new PlaneGeometry(screenWorldWidth + 0.024, screenWorldHeight + 0.024)),
    recessMat,
  );
  bezelBacking.position.set(0, screenCenterY, cabinetDepth / 2 + 0.001);

  const screenOffTex = createPoweredOffScreenTexture();
  const screenOffPlane = new Mesh(
    trackGeo(new PlaneGeometry(screenWorldWidth, screenWorldHeight)),
    trackMat(new MeshBasicMaterial({ map: screenOffTex })),
  );
  screenOffPlane.position.set(0, screenCenterY, cabinetDepth / 2 + 0.0025);

  const leftLed = new Mesh(trackGeo(new BoxGeometry(0.016, 1.10, 0.02)), ledMat);
  leftLed.position.set(-0.388, -0.03, cabinetDepth / 2 + 0.004);
  const rightLed = new Mesh(trackGeo(new BoxGeometry(0.016, 1.10, 0.02)), ledMat);
  rightLed.position.set(0.388, -0.03, cabinetDepth / 2 + 0.004);
  const topBeacon = new Mesh(trackGeo(new BoxGeometry(0.68, 0.022, 0.05)), ledMat);
  topBeacon.position.set(0, 0.585, 0.02);

  const signTex = createHeaderSignTexture();
  const signPlane = new Mesh(
    trackGeo(new PlaneGeometry(0.66, 0.11)),
    trackMat(new MeshBasicMaterial({ map: signTex })),
  );
  signPlane.position.set(0, 0.515, cabinetDepth / 2 + 0.003);

  group.add(
    base, baseTrim, column, columnBand, shelf, shelfTrim, scannerGlass, printerSlot, receiptPaper,
    pinpadArm, pinpadBody, pinpadSlot, cabinetFrame, cabinet, canopy, bezelBacking, screenOffPlane,
    leftLed, rightLed, topBeacon, signPlane,
  );
  hitMeshes.push(cabinet, cabinetFrame, column, shelf, pinpadBody);

  return {
    group,
    hitMeshes,
    screenCenterY,
    screenFrontZ,
    screenWorldWidth,
    screenWorldHeight,
    setLedState(state) {
      const next = LED_PALETTE[state];
      ledMat.color.setHex(next.color);
      ledMat.emissive.setHex(next.emissive);
    },
    setCardReaderActive(active) {
      readerGlowMat.color.setHex(active ? 0xffdf9a : 0x456b64);
      readerGlowMat.emissive.setHex(active ? 0xf5a623 : 0x173832);
      readerGlowMat.emissiveIntensity = active ? 1.15 : 0.5;
    },
    setReceiptVisible(visible) {
      receiptPaper.visible = visible;
    },
    dispose() {
      shadowTex.dispose();
      stoneTex.dispose();
      signTex.dispose();
      screenOffTex.dispose();
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}
