import {
  CanvasTexture,
  Group,
  LinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type Object3D,
  type Texture,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { UniversalPosterTopic } from '../tour/universal-posters';

/** 3ds Max scene units (feet) to meters so parallax & walk distance match human scale */
const FEET_TO_METERS = 0.3048;

/** Recessed display surface dimensions matching Box003 inside Line034/Line035 bezel */
export const UNIVERSAL_SCREEN_WIDTH = 2.98 * FEET_TO_METERS;
export const UNIVERSAL_SCREEN_HEIGHT = 4.67 * FEET_TO_METERS;
export const UNIVERSAL_SCREEN_FRONT_Z = 0.245 * FEET_TO_METERS;

const MODEL_URL = `${import.meta.env.BASE_URL}models/universal/pantalla-universal.glb`;

let prototypePromise: Promise<Group> | null = null;

function buildCanonicalPrototype(rawScene: Group): Group {
  rawScene.updateMatrixWorld(true);

  let refPos = new Vector3(-22.573007, 11.875661, 8.849373);
  let refQuat = new Quaternion();

  rawScene.traverse((obj) => {
    if ((obj as Mesh).isMesh && obj.name === 'Line034') {
      const worldMat = obj.matrixWorld;
      const scale = new Vector3();
      worldMat.decompose(refPos, refQuat, scale);
    }
  });

  const invRot = new Matrix4().makeRotationFromQuaternion(refQuat.clone().invert());
  const invTrans = new Matrix4().makeTranslation(-refPos.x, -refPos.y, -refPos.z);
  const toMeters = new Matrix4().makeScale(FEET_TO_METERS, FEET_TO_METERS, FEET_TO_METERS);
  const canonicalMat = new Matrix4().multiplyMatrices(toMeters, invRot).multiply(invTrans);

  const root = new Group();
  root.name = 'UniversalScreenCanonical';

  const meshes: Mesh[] = [];
  rawScene.traverse((obj) => {
    if ((obj as Mesh).isMesh) meshes.push(obj as Mesh);
  });

  for (const src of meshes) {
    const geom = src.geometry.clone();
    const baked = new Matrix4().multiplyMatrices(canonicalMat, src.matrixWorld);
    geom.applyMatrix4(baked);
    geom.computeVertexNormals();
    geom.computeBoundingBox();
    geom.computeBoundingSphere();

    const clone = new Mesh(geom);
    clone.name = src.name;
    root.add(clone);
  }

  return root;
}

export function loadUniversalScreenPrototype(): Promise<Group> {
  if (!prototypePromise) {
    const loader = new GLTFLoader();
    prototypePromise = new Promise<Group>((resolve, reject) => {
      loader.load(
        MODEL_URL,
        (gltf) => resolve(buildCanonicalPrototype(gltf.scene)),
        undefined,
        (err) => {
          prototypePromise = null;
          reject(err);
        },
      );
    });
  }
  return prototypePromise;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function createTopicPosterTexture(
  topic: UniversalPosterTopic,
  mode: 'distant' | 'idle' | 'focused',
): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 1004;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 640, 1004);
  bg.addColorStop(0, '#07163d');
  bg.addColorStop(0.52, '#0b2159');
  bg.addColorStop(1, '#05102e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 640, 1004);

  const glow = ctx.createRadialGradient(320, 390, 24, 320, 390, 420);
  glow.addColorStop(0, `${topic.accentHex}38`);
  glow.addColorStop(0.6, 'rgba(37, 99, 235, 0.12)');
  glow.addColorStop(1, 'rgba(5, 16, 46, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 640, 1004);

  ctx.strokeStyle = 'rgba(136, 226, 255, 0.16)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 28, 28, 584, 948, 28);
  ctx.stroke();

  // Top brand header
  ctx.fillStyle = 'rgba(12, 34, 88, 0.85)';
  drawRoundedRect(ctx, 56, 62, 260, 42, 21);
  ctx.fill();
  ctx.strokeStyle = `${topic.accentHex}88`;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = topic.accentHex;
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(topic.badge, 78, 83);

  ctx.fillStyle = 'rgba(218, 241, 255, 0.72)';
  ctx.font = '700 17px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('UNIVERSAL · 360°', 580, 83);

  // Title
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 50px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const words = topic.label.split(' ');
  let line = '';
  let y = 140;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > 524 && line) {
      ctx.fillText(line, 56, y);
      line = word;
      y += 58;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, 56, y);
    y += 66;
  }

  // Accent bar
  const barGrad = ctx.createLinearGradient(56, 0, 260, 0);
  barGrad.addColorStop(0, topic.accentHex);
  barGrad.addColorStop(1, 'rgba(90, 212, 255, 0.05)');
  ctx.fillStyle = barGrad;
  drawRoundedRect(ctx, 56, y, 204, 6, 3);
  ctx.fill();
  y += 28;

  // Tagline
  ctx.fillStyle = '#cbe7ff';
  ctx.font = '500 24px system-ui, -apple-system, sans-serif';
  const tagWords = topic.tagline.split(' ');
  let tagLine = '';
  for (const w of tagWords) {
    const test = tagLine ? `${tagLine} ${w}` : w;
    if (ctx.measureText(test).width > 524 && tagLine) {
      ctx.fillText(tagLine, 56, y);
      tagLine = w;
      y += 33;
    } else {
      tagLine = test;
    }
  }
  if (tagLine) ctx.fillText(tagLine, 56, y);

  // Center video player focal ring
  const cy = 536;
  const ringGlow = ctx.createRadialGradient(320, cy, 20, 320, cy, 128);
  ringGlow.addColorStop(0, `${topic.accentHex}66`);
  ringGlow.addColorStop(1, 'rgba(79, 216, 255, 0)');
  ctx.fillStyle = ringGlow;
  ctx.beginPath();
  ctx.arc(320, cy, 128, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(9, 25, 68, 0.9)';
  ctx.beginPath();
  ctx.arc(320, cy, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = topic.accentHex;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(298, cy - 30);
  ctx.lineTo(298, cy + 30);
  ctx.lineTo(352, cy);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#e6f6ff';
  ctx.font = '700 20px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  const cueText =
    mode === 'focused'
      ? 'ESPACIO DE VIDEO · PRÓXIMAMENTE'
      : mode === 'distant'
        ? 'ACÉRCATE PARA VER EL VIDEO'
        : 'CLIC PARA ACERCAR Y VER VIDEO';
  ctx.fillText(cueText, 320, cy + 102);

  // Bottom bullet cards
  let by = 716;
  ctx.textAlign = 'left';
  for (const bullet of topic.bullets) {
    ctx.fillStyle = 'rgba(11, 31, 82, 0.78)';
    drawRoundedRect(ctx, 56, by, 528, 62, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(136, 226, 255, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = topic.accentHex;
    ctx.beginPath();
    ctx.arc(84, by + 31, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#eff8ff';
    ctx.font = '600 20px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(bullet, 104, by + 31, 462);
    by += 76;
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

export interface UniversalScreenInstanceModel {
  group: Group;
  hitMeshes: Object3D[];
  setScreenTexture(texture: Texture): void;
  setHighlight(state: 'idle' | 'hover' | 'focused'): void;
  dispose(): void;
}

export function createUniversalScreenInstance(
  prototype: Group,
  initialTexture: Texture,
): UniversalScreenInstanceModel {
  const group = new Group();

  const outerMat = new MeshStandardMaterial({
    color: 0xeef5ff,
    roughness: 0.3,
    metalness: 0.15,
    emissive: 0x162f63,
    emissiveIntensity: 0.28,
  });
  const ledRingMat = new MeshStandardMaterial({
    color: 0xf2fdff,
    roughness: 0.18,
    metalness: 0.05,
    emissive: 0x62dcff,
    emissiveIntensity: 0.92,
  });
  const backBoxMat = new MeshStandardMaterial({
    color: 0x050e26,
    roughness: 0.65,
    metalness: 0.1,
  });

  const screenGeo = new PlaneGeometry(UNIVERSAL_SCREEN_WIDTH, UNIVERSAL_SCREEN_HEIGHT);
  const screenMat = new MeshBasicMaterial({
    map: initialTexture,
    toneMapped: false,
  });
  const screenMesh = new Mesh(screenGeo, screenMat);
  screenMesh.name = 'UniversalScreenDisplay';
  screenMesh.position.set(0, 0, UNIVERSAL_SCREEN_FRONT_Z);

  const hitMeshes: Object3D[] = [screenMesh];

  for (const child of prototype.children) {
    if (!(child as Mesh).isMesh) continue;
    const src = child as Mesh;
    const mat =
      src.name === 'Line035'
        ? ledRingMat
        : src.name === 'Box003'
          ? backBoxMat
          : outerMat;
    const mesh = new Mesh(src.geometry, mat);
    mesh.name = src.name;
    group.add(mesh);
    hitMeshes.push(mesh);
  }

  group.add(screenMesh);

  return {
    group,
    hitMeshes,
    setScreenTexture(texture: Texture) {
      if (screenMat.map !== texture) {
        screenMat.map = texture;
        screenMat.needsUpdate = true;
      }
    },
    setHighlight(state) {
      if (state === 'focused') {
        ledRingMat.emissive.setHex(0x88ebff);
        ledRingMat.emissiveIntensity = 1.35;
        outerMat.emissiveIntensity = 0.42;
      } else if (state === 'hover') {
        ledRingMat.emissive.setHex(0x7be7ff);
        ledRingMat.emissiveIntensity = 1.2;
        outerMat.emissiveIntensity = 0.36;
      } else {
        ledRingMat.emissive.setHex(0x62dcff);
        ledRingMat.emissiveIntensity = 0.92;
        outerMat.emissiveIntensity = 0.28;
      }
    },
    dispose() {
      screenGeo.dispose();
      screenMat.dispose();
      outerMat.dispose();
      ledRingMat.dispose();
      backBoxMat.dispose();
    },
  };
}
