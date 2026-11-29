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

function createBrushedMetalTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1e312b';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255, 250, 240, 0.04)' : 'rgba(10, 18, 15, 0.07)';
    ctx.fillRect(0, y, 128, 1);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createTopBarDecalTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 48;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#14241f';
  ctx.fillRect(0, 0, 512, 48);
  ctx.strokeStyle = '#c89b57';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, 504, 40);
  ctx.fillStyle = '#ffe9c2';
  ctx.font = '700 18px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GAIA PAD · ASISTENTE DE CAMPO', 256, 25);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createTabletModel(): TabletModelHandle {
  const group = new Group();
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const hitMeshes: Mesh[] = [];

  const trackGeo = <T extends BufferGeometry>(geo: T): T => { geometries.push(geo); return geo; };
  const trackMat = <T extends Material>(mat: T): T => { materials.push(mat); return mat; };

  const metalTex = createBrushedMetalTexture();
  const chassisMat = trackMat(new MeshStandardMaterial({
    map: metalTex,
    color: 0x223831,
    roughness: 0.36,
    metalness: 0.62,
  }));
  const gripMat = trackMat(new MeshStandardMaterial({
    color: 0x162621,
    roughness: 0.72,
    metalness: 0.18,
  }));
  const bronzeMat = trackMat(new MeshStandardMaterial({
    color: 0xc99c58,
    roughness: 0.28,
    metalness: 0.82,
  }));
  const glassBackMat = trackMat(new MeshBasicMaterial({ color: 0x0a1512 }));
  const ledMat = trackMat(new MeshStandardMaterial({
    color: 0x62e5d6,
    emissive: new Color(0x2ca899),
    emissiveIntensity: 0.75,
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

  const decalTex = createTopBarDecalTexture();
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
      ledMat.color.setHex(active ? 0x7ef5e7 : 0xffe0a6);
      ledMat.emissive.setHex(active ? 0x36b8a8 : 0xc89548);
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
