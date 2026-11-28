import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace,
  type BufferGeometry, type Material,
} from 'three';

export interface PresentationModelHandle {
  group: Group;
  hitMeshes: Mesh[];
  screenCenterY: number;
  screenFrontZ: number;
  screenWorldWidth: number;
  screenWorldHeight: number;
  setAccentColor(hex: number): void;
  dispose(): void;
}

function createFloorShadowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  gradient.addColorStop(0, 'rgba(20, 26, 20, 0.45)');
  gradient.addColorStop(0.55, 'rgba(24, 32, 24, 0.18)');
  gradient.addColorStop(1, 'rgba(24, 32, 24, 0)');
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
  ctx.fillStyle = '#dfd5c3';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 300; i++) {
    const x = (i * 71) % 128;
    const y = (i * 43) % 128;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 250, 240, 0.17)' : 'rgba(118, 102, 80, 0.12)';
    ctx.fillRect(x, y, 3, 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createHeaderPlaqueTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1f332c';
  ctx.fillRect(0, 0, 768, 96);
  ctx.strokeStyle = '#d8b06a';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 752, 80);
  ctx.fillStyle = '#fff5e1';
  ctx.font = '700 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GAIA · PRESENTACIÓN INTERACTIVA', 384, 50, 710);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createPoweredOffScreenTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#070f0d');
  bg.addColorStop(0.55, '#050b0a');
  bg.addColorStop(1, '#030706');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 384, 256);

  const sheen = ctx.createLinearGradient(0, 0, 384, 256);
  sheen.addColorStop(0, 'rgba(210, 245, 238, 0.085)');
  sheen.addColorStop(0.3, 'rgba(150, 235, 224, 0.025)');
  sheen.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 384, 256);

  ctx.strokeStyle = '#182b26';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 378, 250);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createPresentationModel(): PresentationModelHandle {
  const group = new Group();
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const hitMeshes: Mesh[] = [];

  const trackGeo = <T extends BufferGeometry>(geo: T): T => { geometries.push(geo); return geo; };
  const trackMat = <T extends Material>(mat: T): T => { materials.push(mat); return mat; };

  const stoneTex = createStoneTexture();
  const stoneMat = trackMat(new MeshStandardMaterial({ map: stoneTex, color: 0xe4dac8, roughness: 0.76, metalness: 0.08 }));
  const bodyMat = trackMat(new MeshStandardMaterial({ color: 0x263b33, roughness: 0.44, metalness: 0.38 }));
  const bronzeMat = trackMat(new MeshStandardMaterial({ color: 0xc99c58, roughness: 0.3, metalness: 0.8 }));
  const recessMat = trackMat(new MeshBasicMaterial({ color: 0x0e1b17 }));
  const ledMat = trackMat(new MeshStandardMaterial({
    color: 0x7ef5e7,
    emissive: new Color(0x36b5a5),
    emissiveIntensity: 0.8,
    roughness: 0.25,
  }));

  const shadowTex = createFloorShadowTexture();
  const shadowMat = trackMat(new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  const shadow = new Mesh(trackGeo(new PlaneGeometry(1.5, 1.15)), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, -1.545, 0.02);
  group.add(shadow);

  // Pedestal base and classical stone pillar
  const basePlinth = new Mesh(trackGeo(new BoxGeometry(0.84, 0.09, 0.62)), stoneMat);
  basePlinth.position.set(0, -1.505, 0);
  const baseStep = new Mesh(trackGeo(new BoxGeometry(0.72, 0.06, 0.52)), stoneMat);
  baseStep.position.set(0, -1.43, 0);
  const baseTrim = new Mesh(trackGeo(new BoxGeometry(0.75, 0.024, 0.55)), bronzeMat);
  baseTrim.position.set(0, -1.39, 0);

  const pillar = new Mesh(trackGeo(new BoxGeometry(0.42, 0.92, 0.30)), stoneMat);
  pillar.position.set(0, -0.92, -0.01);

  const pillarFluteL = new Mesh(trackGeo(new CylinderGeometry(0.025, 0.025, 0.88, 12)), bronzeMat);
  pillarFluteL.position.set(-0.21, -0.92, 0.14);
  const pillarFluteR = new Mesh(trackGeo(new CylinderGeometry(0.025, 0.025, 0.88, 12)), bronzeMat);
  pillarFluteR.position.set(0.21, -0.92, 0.14);

  const capital = new Mesh(trackGeo(new BoxGeometry(0.58, 0.08, 0.38)), stoneMat);
  capital.position.set(0, -0.43, 0.01);
  const capitalTrim = new Mesh(trackGeo(new BoxGeometry(0.62, 0.025, 0.42)), bronzeMat);
  capitalTrim.position.set(0, -0.38, 0.01);

  // Presentation display cabinet (widescreen 16:10 format)
  const screenWorldWidth = 0.96;
  const screenWorldHeight = 0.64;
  const screenCenterY = -0.01;
  const cabinetDepth = 0.12;
  const screenFrontZ = cabinetDepth / 2 + 0.004;

  const neckMount = new Mesh(trackGeo(new CylinderGeometry(0.07, 0.09, 0.14, 16)), bodyMat);
  neckMount.position.set(0, -0.32, 0);

  const outerFrame = new Mesh(trackGeo(new BoxGeometry(1.10, 0.82, cabinetDepth - 0.016)), bronzeMat);
  outerFrame.position.set(0, 0.01, -0.004);

  const cabinet = new Mesh(trackGeo(new BoxGeometry(1.06, 0.78, cabinetDepth)), bodyMat);
  cabinet.position.set(0, 0.01, 0);

  const topCrown = new Mesh(trackGeo(new BoxGeometry(1.14, 0.04, 0.18)), stoneMat);
  topCrown.position.set(0, 0.42, 0.02);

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

  const leftLed = new Mesh(trackGeo(new BoxGeometry(0.014, 0.68, 0.018)), ledMat);
  leftLed.position.set(-0.51, -0.01, cabinetDepth / 2 + 0.004);
  const rightLed = new Mesh(trackGeo(new BoxGeometry(0.014, 0.68, 0.018)), ledMat);
  rightLed.position.set(0.51, -0.01, cabinetDepth / 2 + 0.004);
  const bottomLed = new Mesh(trackGeo(new BoxGeometry(0.76, 0.014, 0.02)), ledMat);
  bottomLed.position.set(0, -0.37, cabinetDepth / 2 + 0.005);

  const plaqueTex = createHeaderPlaqueTexture();
  const plaquePlane = new Mesh(
    trackGeo(new PlaneGeometry(0.74, 0.072)),
    trackMat(new MeshBasicMaterial({ map: plaqueTex })),
  );
  plaquePlane.position.set(0, 0.352, cabinetDepth / 2 + 0.003);

  group.add(
    basePlinth, baseStep, baseTrim, pillar, pillarFluteL, pillarFluteR,
    capital, capitalTrim, neckMount, outerFrame, cabinet, topCrown,
    bezelBacking, screenOffPlane, leftLed, rightLed, bottomLed, plaquePlane,
  );
  hitMeshes.push(cabinet, outerFrame, pillar, capital, basePlinth);

  return {
    group,
    hitMeshes,
    screenCenterY,
    screenFrontZ,
    screenWorldWidth,
    screenWorldHeight,
    setAccentColor(hex: number) {
      ledMat.color.setHex(hex);
      ledMat.emissive.setHex(hex);
    },
    dispose() {
      shadowTex.dispose();
      stoneTex.dispose();
      plaqueTex.dispose();
      screenOffTex.dispose();
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}
