import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace,
  type BufferGeometry, type Material,
} from 'three';

export interface TabletModelHandle {
  group: Group;
  hitMeshes: Mesh[];
  screenCenterY: number;
  screenFrontZ: number;
  screenWorldWidth: number;
  screenWorldHeight: number;
  setActive(active: boolean): void;
  dispose(): void;
}

export interface TabletModelOptions {
  variant?: 'gaia' | 'universal';
  decalText?: string;
}

function createBrushedMetalTexture(baseHex: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255, 250, 240, 0.05)' : 'rgba(6, 12, 28, 0.08)';
    ctx.fillRect(0, y, 128, 1);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createTopBarDecalTexture(isUniversal: boolean, decalText: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 48;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = isUniversal ? '#0c1d4a' : '#14241f';
  ctx.fillRect(0, 0, 512, 48);
  ctx.strokeStyle = isUniversal ? '#5ad4ff' : '#c89b57';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, 504, 40);
  ctx.fillStyle = isUniversal ? '#eff7ff' : '#ffe9c2';
  ctx.font = isUniversal ? '700 17px system-ui, sans-serif' : '700 18px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(decalText, 256, 25);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createTabletModel(options: TabletModelOptions = {}): TabletModelHandle {
  const isUniversal = options.variant === 'universal';
  const decalLabel = options.decalText ?? (isUniversal ? 'UNI PAD · UNIVERSO DE IDIOMAS' : 'GAIA PAD · ASISTENTE DE CAMPO');
  const group = new Group();
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const hitMeshes: Mesh[] = [];

  const trackGeo = <T extends BufferGeometry>(geo: T): T => { geometries.push(geo); return geo; };
  const trackMat = <T extends Material>(mat: T): T => { materials.push(mat); return mat; };

  const metalTex = createBrushedMetalTexture(isUniversal ? '#162d66' : '#1e312b');
  const chassisMat = trackMat(new MeshStandardMaterial({
    map: metalTex,
    color: isUniversal ? 0x1c3a82 : 0x223831,
    roughness: 0.34,
    metalness: 0.66,
  }));
  const gripMat = trackMat(new MeshStandardMaterial({
    color: isUniversal ? 0x0e1e48 : 0x162621,
    roughness: 0.70,
    metalness: 0.22,
  }));
  const bronzeMat = trackMat(new MeshStandardMaterial({
    color: isUniversal ? 0xa6cff5 : 0xc99c58,
    roughness: 0.24,
    metalness: 0.85,
  }));
  const glassBackMat = trackMat(new MeshBasicMaterial({ color: isUniversal ? 0x060f28 : 0x0a1512 }));
  const ledMat = trackMat(new MeshStandardMaterial({
    color: isUniversal ? 0x5ad4ff : 0x62e5d6,
    emissive: new Color(isUniversal ? 0x2299e6 : 0x2ca899),
    emissiveIntensity: 0.80,
    roughness: 0.2,
  }));

  const screenWorldWidth = 0.538;
  const screenWorldHeight = 0.432;
  const screenCenterY = -0.004;
  const bodyDepth = 0.024;
  const screenFrontZ = bodyDepth / 2 + 0.0025;

  const outerRim = new Mesh(trackGeo(new BoxGeometry(0.592, 0.476, bodyDepth - 0.004)), bronzeMat);
  outerRim.position.set(0, 0, -0.001);

  const mainChassis = new Mesh(trackGeo(new BoxGeometry(0.576, 0.462, bodyDepth)), chassisMat);

  const leftGrip = new Mesh(trackGeo(new BoxGeometry(0.022, 0.35, bodyDepth + 0.006)), gripMat);
  leftGrip.position.set(-0.290, -0.006, 0.001);
  const rightGrip = new Mesh(trackGeo(new BoxGeometry(0.022, 0.35, bodyDepth + 0.006)), gripMat);
  rightGrip.position.set(0.290, -0.006, 0.001);

  const topHandleTab = new Mesh(trackGeo(new BoxGeometry(0.21, 0.022, bodyDepth + 0.004)), bronzeMat);
  topHandleTab.position.set(0, 0.238, 0.001);

  const topCameraLens = new Mesh(trackGeo(new CylinderGeometry(0.005, 0.005, 0.004, 16)), glassBackMat);
  topCameraLens.rotation.x = Math.PI / 2;
  topCameraLens.position.set(-0.155, 0.221, bodyDepth / 2 + 0.001);

  const topLedBar = new Mesh(trackGeo(new BoxGeometry(0.14, 0.005, 0.006)), ledMat);
  topLedBar.position.set(0, 0.238, bodyDepth / 2 + 0.003);

  const leftLedStrip = new Mesh(trackGeo(new BoxGeometry(0.005, 0.29, 0.006)), ledMat);
  leftLedStrip.position.set(-0.281, -0.006, bodyDepth / 2 + 0.002);
  const rightLedStrip = new Mesh(trackGeo(new BoxGeometry(0.005, 0.29, 0.006)), ledMat);
  rightLedStrip.position.set(0.281, -0.006, bodyDepth / 2 + 0.002);

  const bezelPlate = new Mesh(
    trackGeo(new PlaneGeometry(screenWorldWidth + 0.010, screenWorldHeight + 0.010)),
    glassBackMat,
  );
  bezelPlate.position.set(0, screenCenterY, bodyDepth / 2 + 0.001);

  const decalTex = createTopBarDecalTexture(isUniversal, decalLabel);
  const topDecal = new Mesh(
    trackGeo(new PlaneGeometry(0.27, 0.017)),
    trackMat(new MeshBasicMaterial({ map: decalTex })),
  );
  topDecal.position.set(0, 0.221, bodyDepth / 2 + 0.0018);

  group.add(
    outerRim, mainChassis, leftGrip, rightGrip, topHandleTab,
    topCameraLens, topLedBar, leftLedStrip, rightLedStrip,
    bezelPlate, topDecal,
  );
  hitMeshes.push(outerRim, mainChassis, leftGrip, rightGrip, topHandleTab);

  return {
    group,
    hitMeshes,
    screenCenterY,
    screenFrontZ,
    screenWorldWidth,
    screenWorldHeight,
    setActive(active: boolean) {
      if (isUniversal) {
        ledMat.color.setHex(active ? 0x69dcff : 0xff6254);
        ledMat.emissive.setHex(active ? 0x2299f0 : 0xd9382c);
      } else {
        ledMat.color.setHex(active ? 0x7ef5e7 : 0xffe0a6);
        ledMat.emissive.setHex(active ? 0x36b8a8 : 0xc89548);
      }
      ledMat.emissiveIntensity = active ? 0.95 : 0.65;
    },
    dispose() {
      metalTex.dispose();
      decalTex.dispose();
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}
