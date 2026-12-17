import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createKiroAudio } from './kiro-audio';
import { KIRO_NARRATION, KIRO_PARTS_SPEC, type KiroNarrationCue } from './robot-dog-data';

export type KiroBehaviorMode = 'idle' | 'greet' | 'walk' | 'sit' | 'exploded';

export interface KiroStageState {
  installed: boolean[];
  installedCount: number;
  installingIndex: number;
  awake: boolean;
  behavior: KiroBehaviorMode;
  pickedIndex: number;
  autoAssembling: boolean;
  narrationText: string;
}

export interface KiroStageOptions {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  getPanelInset?: () => { left?: number; right?: number; bottom: number };
  onStateChange: (state: KiroStageState) => void;
  onNarrationCue?: (cue: KiroNarrationCue) => void;
}

export interface KiroStageController {
  installPart: (index: number) => void;
  autoAssembleAll: () => void;
  disassembleAll: () => void;
  setBehavior: (mode: KiroBehaviorMode) => void;
  resetCamera: () => void;
  selectPart: (index: number) => void;
  getPickedIndex: () => number;
  dispose: () => void;
}

interface KiroPartEntry {
  index: number;
  label: string;
  side: number;
  a: THREE.Vector3;
  b: THREE.Vector3;
  explodeOffset: THREE.Vector3;
  h: number;
  r: number;
  g: THREE.Group;
  ghost: THREE.Mesh;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const PI = Math.PI;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

function restPos(side: number): THREE.Vector3 {
  return V(side * 2.82, 3.46, -1.7);
}

export function createKiroStage({
  canvas,
  container,
  getPanelInset,
  onStateChange,
  onNarrationCue,
}: KiroStageOptions): KiroStageController {
  const audio = createKiroAudio();
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const trackGeo = <G extends THREE.BufferGeometry>(geo: G): G => {
    disposableGeos.push(geo);
    return geo;
  };
  const trackMat = <M extends THREE.Material>(m: M): M => {
    disposableMats.push(m);
    return m;
  };

  const group = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    parent.add(g);
    g.position.set(x, y, z);
    return g;
  };

  const stdMat = (color: number, metalness = 0.35, roughness = 0.29) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(color),
        metalness,
        roughness,
        envMapIntensity: 0.42,
      }),
    );

  const glowMat = (color: number) => trackMat(new THREE.MeshBasicMaterial({ color }));

  const iv = stdMat(0xe6ded1, 0.24, 0.23);
  const steel = stdMat(0xbab4ad, 0.96, 0.21);
  const gold = stdMat(0xd2a779, 0.94, 0.25);
  const dark = stdMat(0x49494a, 0.85, 0.3);
  const rub = stdMat(0x13181c, 0.1, 0.6);
  const blue = glowMat(0x66faff);
  const amber = glowMat(0xffedbb);
  const floorMat = stdMat(0xa69282, 0.86, 0.41);
  const chrome = stdMat(0xcccccc, 0.98, 0.14);
  const bronze = stdMat(0x987457, 0.92, 0.27);

  const obj = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const mesh = new THREE.Mesh(trackGeo(geo), m);
    parent.add(mesh);
    mesh.position.set(x, y, z);
    const casts = !(m instanceof THREE.MeshBasicMaterial);
    mesh.castShadow = casts;
    mesh.receiveShadow = casts;
    return mesh;
  };

  const box = (
    parent: THREE.Object3D,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.04,
  ) => obj(parent, new RoundedBoxGeometry(w, h, d, 4, r), m, x, y, z);

  const cyl = (
    parent: THREE.Object3D,
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
  ) => obj(parent, new THREE.CylinderGeometry(r, r, h, 48), m, x, y, z);

  const link = (
    parent: THREE.Object3D,
    m: THREE.Material,
    r: number,
    a: THREE.Vector3,
    b: THREE.Vector3,
  ) => {
    const n = cyl(parent, m, 0, 0, 0, r, a.distanceTo(b));
    n.position.lerpVectors(a, b, 0.5);
    n.quaternion.setFromUnitVectors(Y_AXIS, b.clone().sub(a).normalize());
    return n;
  };

  const ring = (parent: THREE.Object3D, m: THREE.Material, y: number, r: number, t: number) => {
    const mesh = obj(parent, new THREE.TorusGeometry(r, t, 10, 64), m, 0, y, 0);
    mesh.rotation.x = PI / 2;
    return mesh;
  };

  const screw = (parent: THREE.Object3D, x: number, y: number, z: number, r: number) => {
    cyl(parent, chrome, x, y, z, r, 0.012);
    obj(parent, new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.008, 6), rub, x, y + 0.007, z);
  };

  const bolts = (parent: THREE.Object3D, r: number, y: number, n: number, k: number) => {
    for (let i = 0; i < n; i++) {
      screw(parent, r * Math.cos((i * 2 * PI) / n), y, r * Math.sin((i * 2 * PI) / n), k);
    }
  };

  const hub = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    r: number,
    m: THREE.Material,
    side = 1,
  ) => {
    const g = group(parent, x, y, z);
    g.rotation.x = (side * PI) / 2;
    const layers: Array<[number, number, number, THREE.Material]> = [
      [1, 0, 1, m],
      [0.8, 0.51, 0.12, steel],
      [0.61, 0.59, 0.1, dark],
      [0.43, 0.65, 0.08, gold],
      [0.22, 0.7, 0.06, rub],
    ];
    for (const [f, h, u, c] of layers) cyl(g, c, 0, h * r, 0, f * r, u * r);
    bolts(g, 0.69 * r, 0.578 * r, 8, r * 0.056);
    ring(g, chrome, 0.44 * r, 0.68 * r, 0.018 * r);
  };

  // Studio lighting + PMREM environment
  scene.add(new THREE.HemisphereLight(0xfff6ee, 0xd9aea1, 0.9));
  const sun = new THREE.DirectionalLight(0xffe3bf, 2.1);
  sun.position.set(5, 9, 4);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.012;
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0xc4eaff, 1.35);
  rim.position.set(-4, 4, -6);
  scene.add(rim);

  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0.055, 0.042, 0.036);
  const addLightPanel = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    intensity: number,
    t = 0.87,
    b = 0.72,
  ) => {
    const pGeo = new THREE.PlaneGeometry(w, h);
    const pMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(intensity, intensity * t, intensity * b),
      side: THREE.DoubleSide,
    });
    const p = new THREE.Mesh(pGeo, pMat);
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    studio.add(p);
    disposableGeos.push(pGeo);
    disposableMats.push(pMat);
  };
  addLightPanel(0, 7, 0, 13, 10, 1.3);
  addLightPanel(-5, 4, 3, 3, 9, 7);
  addLightPanel(6, 2, 3, 1, 9, 9);
  addLightPanel(0, 2, -6, 12, 2, 5);
  addLightPanel(2, 0, 6, 1, 10, 2, 0.98, 1.2);
  addLightPanel(-4, 0, -5, 0.5, 12, 14);
  addLightPanel(0, -6, 0, 18, 18, 0.42);
  addLightPanel(-6, 0, 0, 0.32, 10, 5);
  addLightPanel(0, 1, 7, 9, 0.22, 3);
  addLightPanel(4, 6, -3, 3, 6, 5, 1, 1.14);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(studio, 0.01);
  scene.environment = envTarget.texture;
  pmrem.dispose();

  const applyGrain = (m: THREE.MeshStandardMaterial, repeatY: number) => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    for (let i = 0; i < 256; i++) {
      for (let j = 0; j < 4; j++) {
        ctx.fillStyle = `hsl(0,0%,${81 + Math.random() * 19}%)`;
        ctx.fillRect(j * 64, i, 64, 1);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, repeatY);
    disposableTextures.push(tex);
    m.map = tex;
    m.bumpMap = tex;
    m.bumpScale = 0.0014;
  };
  applyGrain(steel, 1);
  applyGrain(gold, 1);
  applyGrain(floorMat, 3);
  applyGrain(dark, 1);

  // Workbench
  const slab = (y: number, h: number, w: number, d: number, r: number, m: THREE.Material) => {
    const a = w / 2 - r;
    const b = d / 2 - r;
    const shape = new THREE.Shape();
    shape.moveTo(-a, -b - r);
    shape.lineTo(a, -b - r);
    shape.absarc(a, -b, r, -PI / 2, 0, false);
    shape.absarc(a, b, r, 0, PI / 2, false);
    shape.absarc(-a, b, r, PI / 2, PI, false);
    shape.absarc(-a, -b, r, PI, 1.5 * PI, false);
    const mesh = obj(
      tableRoot,
      new THREE.ExtrudeGeometry(shape, {
        depth: h,
        bevelThickness: 0.014,
        bevelSize: 0.014,
        bevelSegments: 3,
      }),
      m,
      0,
      y - h / 2,
      0,
    );
    mesh.rotation.x = -PI / 2;
  };
  const tableRoot = group(scene);
  slab(-0.065, 0.18, 11.6, 7.1, 0.95, floorMat);
  slab(-0.19, 0.055, 11.61, 7.11, 0.95, chrome);
  slab(-0.47, 0.51, 11.6, 7.1, 0.95, bronze);
  slab(-0.75, 0.05, 11.59, 7.09, 0.95, amber);
  slab(-0.85, 0.15, 11.52, 7.02, 0.95, gold);
  slab(-0.96, 0.08, 11.14, 6.64, 0.85, rub);

  const bench = group(scene, 0, 0.04, 0);
  cyl(bench, steel, 0, 0.06, 0, 1.96, 0.12);
  const benchGlow = cyl(bench, amber.clone(), 0, 0.128, 0, 1.93, 0.018);
  disposableMats.push(benchGlow.material as THREE.Material);
  cyl(bench, dark, 0, 0.17, 0, 1.91, 0.08);
  cyl(bench, gold, 0, 0.55, 0, 0.33, 0.7);
  cyl(bench, rub, 0, 0.945, 0, 0.49, 0.12);
  ring(bench, chrome, 0.21, 1.87, 0.018);
  ring(bench, steel, 0.211, 1.66, 0.008);
  bolts(bench, 1.77, 0.214, 12, 0.038);

  // Holographic ghost silhouettes showing target slots during assembly
  const ghostGroup = group(bench);
  const createGhost = (
    geo: THREE.BufferGeometry,
    pos: THREE.Vector3,
    rotZ = 0,
  ): THREE.Mesh => {
    const m = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x66faff,
        wireframe: true,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
    );
    const mesh = new THREE.Mesh(trackGeo(geo), m);
    mesh.position.copy(pos);
    mesh.rotation.z = rotZ;
    ghostGroup.add(mesh);
    return mesh;
  };

  // 7 Kiro modular parts
  const parts: KiroPartEntry[] = [];
  const addPart = (
    label: string,
    side: number,
    a: THREE.Vector3,
    b: THREE.Vector3,
    explodeOffset: THREE.Vector3,
    h: number,
    r: number,
    ghost: THREE.Mesh,
  ) => {
    const g = group(bench);
    const entry: KiroPartEntry = { index: parts.length, label, side, a, b, explodeOffset, h, r, g, ghost };
    parts.push(entry);
    return g;
  };

  const bodyGhost = createGhost(new RoundedBoxGeometry(2.55, 0.86, 0.88, 2, 0.26), V(0, 1.43, 0));
  const body = addPart('Chasis central', -1, V(0, 0.44, 2.65), V(0, 1.43, 0), V(0, 0.45, 0), 0.44, 0.42, bodyGhost);
  box(body, dark, 0, 0, 0, 2.55, 0.86, 0.88, 0.32);
  box(body, steel, 0, 0.35, 0, 1.88, 0.18, 0.73, 0.09);
  for (const s of [-1, 1]) {
    box(body, rub, 0, 0, s * 0.437, 1.35, 0.37, 0.05);
    box(body, blue, 0, 0.05, s * 0.468, 0.78, 0.025, 0.02);
    for (let i = -3; i <= 3; i++) {
      box(body, steel, i * 0.105, -0.06, s * 0.47, 0.04, 0.075, 0.02);
    }
  }

  for (const z of [-1, 1]) {
    for (const s of [-1, 1]) {
      const label = `Pata ${s < 0 ? 'trasera' : 'delantera'} ${z < 0 ? 'izquierda' : 'derecha'}`;
      const legTarget = V(s * 0.96, 1.43, z * 0.53);
      const legGhost = createGhost(
        new THREE.BoxGeometry(0.45, 1.25, 0.34),
        legTarget.clone().add(V(0, -0.52, 0)),
      );
      const g = addPart(
        label,
        s,
        V(s * 2.72, 1.22, z * 1.45),
        legTarget,
        V(s * 0.85, -0.15, z * 0.85),
        0.19,
        0.13,
        legGhost,
      );
      const a = V();
      const b = V(-0.29, -0.59, 0);
      const c = V(0.03, -1.03, 0);
      link(g, dark, 0.135, a, b);
      link(g, steel, 0.087, b, c);
      link(g, rub, 0.11, b, b.clone().lerp(c, 0.53));
      hub(g, 0, 0, 0, 0.205, dark, z);
      hub(g, b.x, b.y, 0, 0.158, dark, z);
      hub(g, c.x, c.y, 0, 0.114, dark, z);
      box(g, rub, 0.1, -1.12, 0, 0.44, 0.2, 0.28, 0.09);
      for (let i = 0; i < 3; i++) {
        box(g, dark, 0.227, -1.114, (i - 1) * 0.09, 0.235, 0.156, 0.084, 0.041);
      }
      for (let i = 0; i < 3; i++) {
        link(g, chrome, 0.112, b.clone().lerp(c, 0.17 + i * 0.11), b.clone().lerp(c, 0.2 + i * 0.11));
      }
    }
  }

  const tailGhost = createGhost(new THREE.CylinderGeometry(0.09, 0.09, 0.85, 12), V(-1.55, 1.72, 0), 1.0);
  const tail = addPart(
    'Cola articulada',
    -1,
    V(-3.98, 0.11, 0.55),
    V(-1.19, 1.49, 0),
    V(-1.1, 0.75, 0),
    0.11,
    0.11,
    tailGhost,
  );
  link(tail, dark, 0.102, V(), V(-0.62, 0, 0));
  link(tail, gold, 0.07, V(-0.62, 0, 0), V(-0.82, 0, 0));
  hub(tail, 0, 0, 0, 0.115, steel);

  const headGhost = createGhost(new RoundedBoxGeometry(1.06, 0.75, 0.8, 2, 0.22), V(1.48, 1.96, 0));
  const head = addPart(
    'Cabeza y sensores',
    1,
    V(4, 0.48, 0.62),
    V(1.48, 1.96, 0),
    V(1.15, 0.95, 0),
    0.38,
    0.32,
    headGhost,
  );
  box(head, dark, 0, 0, 0, 1.06, 0.75, 0.8, 0.26);
  box(head, rub, 0.43, -0.06, 0, 0.43, 0.49, 0.69, 0.17);
  link(head, steel, 0.215, V(-0.32, -0.29, 0), V(-0.47, -0.48, 0));
  for (const s of [-1, 1]) {
    const ear = box(head, dark, -0.32, 0.12, s * 0.41, 0.33, 0.53, 0.135, 0.065);
    ear.rotation.z = -0.46;
    const eye = group(head, 0.19, 0.035, s * 0.394);
    eye.rotation.x = PI / 2;
    cyl(eye, blue, 0, 0, 0, 0.091, 0.03);
    cyl(eye, rub, 0, 0, 0, 0.054, 0.04);
  }
  for (const s of [-1, 1]) {
    const q = group(body, 0, 0, 0.461 * s);
    q.rotation.x = (s * PI) / 2;
    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) screw(q, i * 0.57, 0.009, j * 0.12, 0.026);
    }
    for (let i = 0; i < 6; i++) {
      box(body, rub, (i - 2.5) * 0.134, 0.443, s * 0.21, 0.075, 0.01, 0.19, 0.005);
    }
    const lens = group(head, 0.19, 0.035, s * 0.413);
    lens.rotation.x = PI / 2;
    ring(lens, chrome, 0, 0.102, 0.011);
    const earTrim = box(head, steel, -0.32, 0.12, s * 0.483, 0.21, 0.37, 0.023, 0.01);
    earTrim.rotation.z = -0.46;
    const collar = group(body, s * 0.79, 0, 0);
    collar.rotation.z = PI / 2;
    ring(collar, steel, 0, 0.437, 0.017);
  }

  // Dual IK robotic assembly arms
  const arms: Array<(pos: THREE.Vector3, width: number) => void> = [];
  for (const s of [-1, 1]) {
    const base = group(bench, s * 4.46, 0, -2.49);
    const baseLayers: Array<[number, number, number, THREE.Material]> = [
      [0.11, 0.82, 0.22, dark],
      [0.47, 0.72, 0.58, gold],
      [0.73, 0.74, 0.05, amber],
      [0.83, 0.67, 0.12, steel],
      [1.18, 0.46, 0.63, iv],
    ];
    for (const [y, r, h, m] of baseLayers) cyl(base, m, 0, y, 0, r, h);
    bolts(base, 0.748, 0.224, 10, 0.043);
    ring(base, chrome, 0.2, 0.811, 0.019);
    ring(base, rub, 0.27, 0.722, 0.016);
    ring(base, chrome, 0.685, 0.72, 0.025);
    for (let i = 0; i < 16; i++) {
      const q = group(base);
      q.rotation.y = (i * PI) / 8;
      box(q, i % 4 ? bronze : amber, 0, 0.5, 0.719, 0.024, 0.32, 0.013, 0.006);
    }

    const A = base.position.clone().add(V(0, 1.56, 0));
    const B = V();
    const E = V();
    const gripper = group(bench);
    const joints = [0.47, 0.39, 0.25].map((r) => {
      const g = group(bench);
      hub(g, 0, 0, 0, r, iv);
      return g;
    });
    const armLinks = [0.31, 0.225].map((r) => {
      const g = group(bench);
      cyl(g, iv, 0, 0.49, 0, r, 0.86);
      for (const y of [0.12, 0.85]) {
        cyl(g, steel, 0, y, 0, r * 1.04, 0.065);
        cyl(g, dark, 0, y + 0.04, 0, r * 1.04, 0.017);
      }
      box(g, steel, 0, 0.5, r, 0.12, 0.41, 0.018);
      box(g, iv, 0, 0.5, r + 0.01, 0.106, 0.39, 0.017);
      for (const y of [0.25, 0.75]) {
        const q = group(g, 0, y, r);
        q.rotation.x = PI / 2;
        screw(q, 0, 0, 0, 0.033);
      }
      const cable = new THREE.CatmullRomCurve3([
        V(-r, 0.15, 0),
        V(-r - 0.085, 0.23, 0.06),
        V(-r - 0.13, 0.52, 0.07),
        V(-r - 0.08, 0.76, 0.04),
        V(-r, 0.82, 0),
      ]);
      obj(g, new THREE.TubeGeometry(cable, 20, 0.022, 8, false), rub, 0, 0, 0);
      cyl(g, rub, r + 0.033, 0.5, 0, 0.031, 0.8);
      return g;
    });

    cyl(gripper, dark, 0, -0.18, 0, 0.18, 0.38);
    cyl(gripper, amber, 0, -0.3, 0, 0.19, 0.04);
    box(gripper, steel, 0, -0.405, 0, 0.22, 0.125, 1.11);
    const fingers = [-1, 1].map((k) => {
      const f = group(gripper);
      box(f, rub, 0, -0.6, 0, 0.185, 0.38, 0.072);
      box(f, gold, 0, -0.788, -k * 0.02, 0.185, 0.075, 0.1);
      return f;
    });

    arms.push((P, width) => {
      E.copy(P).add(V(0, 0.53, 0));
      const d = E.clone().sub(A);
      const len = d.length();
      d.normalize();
      const pole = V(s * 0.35, 1, -0.24);
      pole.addScaledVector(d, -pole.dot(d)).normalize();
      B.lerpVectors(A, E, 0.5).addScaledVector(pole, Math.sqrt(Math.max(0, 3.57 ** 2 - (len * len) / 4)));
      const pts = [A, B, E];
      pts.forEach((pt, idx) => {
        joints[idx].position.copy(pt);
        if (idx < 2) {
          const v = pts[idx + 1].clone().sub(pt);
          armLinks[idx].position.copy(pt);
          armLinks[idx].scale.y = v.length();
          armLinks[idx].quaternion.setFromUnitVectors(Y_AXIS, v.normalize());
        }
      });
      gripper.position.copy(E);
      fingers.forEach((f, idx) => {
        f.position.z = (idx ? 1 : -1) * width;
      });
    });
  }

  // Contact shadows
  const shadeCanvas = document.createElement('canvas');
  shadeCanvas.width = shadeCanvas.height = 128;
  const sCtx = shadeCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(20,10,4,.8)');
  grad.addColorStop(0.5, 'rgba(20,10,4,.39)');
  grad.addColorStop(1, 'rgba(20,10,4,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadeCanvas);
  disposableTextures.push(shadowTex);

  const contactShadow = (x: number, z: number, w: number, d: number) => {
    const m = trackMat(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    const mesh = obj(bench, new THREE.PlaneGeometry(w, d), m, x, 0.006, z);
    mesh.rotation.x = -PI / 2;
    return mesh;
  };
  contactShadow(0, 0, 5.5, 5.5);
  for (const s of [-1, 1]) contactShadow(s * 4.46, -2.49, 2.35, 2.3);
  const partShadows = parts.map(({ a }, i) =>
    contactShadow(a.x, a.z, i === 0 ? 3.7 : i === 6 ? 1.8 : 1.1, i === 0 || i === 6 ? 1.45 : 0.66),
  );

  // Clone materials per part for independent emissive glow/selection
  const partStdMats: THREE.MeshStandardMaterial[][] = parts.map(({ g }, idx) => {
    const mats: THREE.MeshStandardMaterial[] = [];
    g.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.userData.partIndex = idx;
        const cloned = (node.material as THREE.Material).clone();
        disposableMats.push(cloned);
        node.material = cloned;
        if (cloned instanceof THREE.MeshStandardMaterial) mats.push(cloned);
      }
    });
    return mats;
  });

  // Interactive assembly & awake state
  const installed = new Array<boolean>(7).fill(false);
  let installingIndex = -1;
  let installProgress = 0;
  let autoAssembling = false;
  let awake = false;
  let wakeFlash = 0;
  let behavior: KiroBehaviorMode = 'idle';
  let behaviorTime = 0;
  let explodeBlend = 0;
  let hoveredIndex = -1;
  let pickedIndex = -1;
  let narrationText: string = KIRO_NARRATION.welcome.text;

  let angle = 0.14;
  let elev = 0.36;
  let zoom = 1;
  let tapEvent: PointerEvent | null = null;
  let rafId = 0;
  let lastTime = performance.now();
  let disposed = false;

  const raycaster = new THREE.Raycaster();
  const pointers = new Map<number, PointerEvent>();

  const canInstall = (idx: number) => idx >= 0 && idx < 7 && !installed[idx] && installingIndex < 0;

  const nextAutoPart = (): number => {
    for (let i = 0; i < 7; i++) {
      if (!installed[i]) return i;
    }
    return -1;
  };

  const notify = () => {
    onStateChange({
      installed: [...installed],
      installedCount: installed.filter(Boolean).length,
      installingIndex,
      awake,
      behavior,
      pickedIndex,
      autoAssembling,
      narrationText,
    });
  };

  const say = (cue: KiroNarrationCue) => {
    narrationText = cue.text;
    onNarrationCue?.(cue);
    notify();
  };

  const startInstallPart = (idx: number, narrate = true) => {
    if (!canInstall(idx)) return;
    installingIndex = idx;
    installProgress = 0;
    pickedIndex = idx;
    audio.playServoGrab();
    if (narrate && !autoAssembling) {
      const spec = KIRO_PARTS_SPEC[idx];
      say({ text: spec.narration, audioSrc: spec.audioSrc });
    } else {
      notify();
    }
  };

  const look = () => {
    camera.position.set(
      20 * Math.sin(angle) * Math.cos(elev),
      1.75 + 20 * Math.sin(elev),
      20 * Math.cos(angle) * Math.cos(elev),
    );
    camera.lookAt(0, 1.75, 0);
  };

  const updateCamera = () => {
    const rect = container.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
    const mobile = window.matchMedia('(max-width:860px) and (orientation:portrait)').matches;
    const inset = getPanelInset?.();
    const dx = !mobile
      ? inset
        ? (inset.right ?? 0) - (inset.left ?? 0)
        : Math.min(430, Math.max(350, w * 0.3))
      : 0;
    const dy = mobile ? (inset?.bottom ?? h * 0.42) : 0;
    const k = Math.max((13 * h) / Math.max(160, w - Math.abs(dx)), (11.3 * h) / Math.max(160, h - dy)) / zoom;
    camera.left = (-k * w) / h / 2 + (dx * k) / h / 2;
    camera.right = (k * w) / h / 2 + (dx * k) / h / 2;
    camera.top = k / 2 - (dy * k) / h / 2;
    camera.bottom = -k / 2 - (dy * k) / h / 2;
    camera.updateProjectionMatrix();
    look();
  };

  const selectPart = (index: number) => {
    pickedIndex = index;
    notify();
  };

  const updateVisuals = (dt: number, nowSec: number) => {
    // Advance active robotic installation
    if (installingIndex >= 0) {
      const speed = autoAssembling ? 1.55 : 1.05;
      installProgress = Math.min(1, installProgress + dt * speed);
      if (installProgress >= 1) {
        installed[installingIndex] = true;
        const justFinished = installingIndex;
        installingIndex = -1;
        installProgress = 0;
        if (installed.every(Boolean)) {
          awake = true;
          autoAssembling = false;
          wakeFlash = 1;
          behavior = 'greet';
          behaviorTime = 0;
          audio.playBootUp();
          say(KIRO_NARRATION.awake);
        } else {
          audio.playSnapLock();
          if (autoAssembling) {
            const next = nextAutoPart();
            if (next >= 0) startInstallPart(next, false);
          } else {
            notify();
          }
        }
      }
    }

    if (wakeFlash > 0) {
      wakeFlash = Math.max(0, wakeFlash - dt * 1.4);
    }

    // Smooth exploded view blend
    const targetExplode = awake && behavior === 'exploded' ? 1 : 0;
    explodeBlend += (targetExplode - explodeBlend) * Math.min(1, dt * 6);

    // Arms default to rest
    arms.forEach((arm, i) => arm(restPos(i * 2 - 1), 0.41));

    // Bench LED ring shifts from amber to vivid cyan when awake
    const benchMat = benchGlow.material as THREE.MeshBasicMaterial;
    if (awake) {
      benchMat.color.setHex(0x66faff);
    } else {
      benchMat.color.setHex(0xffedbb);
    }

    behaviorTime += dt;

    // Position all 7 parts
    parts.forEach((part, i) => {
      const { g, a, b, side, h, r, ghost, explodeOffset } = part;
      const isInstalled = installed[i];
      const isInstalling = installingIndex === i;

      // Ghost guide visibility (any order allowed)
      const showGhost = !awake && !isInstalled;
      ghost.visible = showGhost;
      if (showGhost) {
        const gm = ghost.material as THREE.MeshBasicMaterial;
        const isHighlighted = hoveredIndex === i || isInstalling;
        gm.opacity = isHighlighted ? 0.34 + 0.14 * Math.sin(nowSec * 5) : 0.12;
        gm.color.setHex(isHighlighted ? 0x66faff : 0xffdfae);
      }

      if (isInstalling) {
        const v = installProgress;
        const u = smooth((v - 0.35) / 0.3);
        const lift = smooth((v - 0.2) / 0.15) - smooth((v - 0.65) / 0.15);
        g.position.lerpVectors(a, b, u);
        g.position.y += (Math.max(a.y, b.y) + 1.05 - a.y + (a.y - b.y) * u) * lift;
        (partShadows[i].material as THREE.MeshBasicMaterial).opacity = 1 - smooth((v - 0.2) / 0.15);
        g.rotation.set(0, 0, i === 5 ? -0.58 * smooth((v - 0.82) / 0.18) : 0);

        const hand = g.position.clone().add(V(0, h, 0));
        const home = restPos(side);
        if (v < 0.24) {
          hand.y += 0.84 * (1 - smooth((v - 0.12) / 0.085));
          hand.lerp(home, 1 - smooth(v / 0.12));
        }
        if (v > 0.78) {
          hand.y += 0.84 * smooth((v - 0.82) / 0.065);
          hand.lerp(home, smooth((v - 0.89) / 0.11));
        }
        const grab = smooth((v - 0.2) / 0.04) - smooth((v - 0.78) / 0.04);
        arms[side === 1 ? 1 : 0](hand, r + 0.035 + 0.1 * (1 - grab));
      } else if (!isInstalled) {
        g.position.copy(a);
        g.rotation.set(0, 0, 0);
        (partShadows[i].material as THREE.MeshBasicMaterial).opacity = 1;
      } else {
        // Installed position + awake life animations + exploded offset
        g.position.copy(b);
        g.rotation.set(0, 0, i === 5 ? -0.58 : 0);
        (partShadows[i].material as THREE.MeshBasicMaterial).opacity = 0;

        if (awake) {
          const liveWeight = 1 - explodeBlend;
          const t = behaviorTime;
          if (liveWeight > 0.01) {
            if (behavior === 'idle' || behavior === 'exploded') {
              const breath = Math.sin(t * 2.4) * 0.035 * liveWeight;
              if (i === 0) g.position.y += breath;
              if (i === 6) {
                g.position.y += breath * 1.1;
                g.rotation.y = Math.sin(t * 1.2) * 0.16 * liveWeight;
                g.rotation.z = Math.sin(t * 1.9) * 0.05 * liveWeight;
              }
              if (i === 5) {
                g.rotation.y = Math.sin(t * 4.8) * 0.28 * liveWeight;
              }
            } else if (behavior === 'greet') {
              const wave = Math.sin(t * 6.5);
              if (i === 0) {
                g.rotation.z = 0.14 * liveWeight;
                g.position.y += 0.04 * liveWeight;
              } else if (i === 4) {
                // Front-right paw waves hello
                g.rotation.z = (1.18 + wave * 0.28) * liveWeight;
                g.position.y += 0.16 * liveWeight;
                g.position.x += 0.12 * liveWeight;
              } else if (i === 6) {
                g.rotation.z = (-0.12 + Math.sin(t * 3.2) * 0.08) * liveWeight;
                g.rotation.y = 0.18 * liveWeight;
                g.position.y += 0.1 * liveWeight;
              } else if (i === 5) {
                g.rotation.y = Math.sin(t * 9) * 0.45 * liveWeight;
              }
            } else if (behavior === 'walk') {
              const phase = t * 5.2;
              const bounce = Math.abs(Math.sin(phase)) * 0.055 * liveWeight;
              if (i === 0) {
                g.position.y += bounce;
                g.rotation.x = Math.sin(phase) * 0.035 * liveWeight;
              } else if (i >= 1 && i <= 4) {
                // Diagonal trot pairs: (1 & 4) vs (2 & 3)
                const diag = i === 1 || i === 4 ? 0 : PI;
                const swing = Math.sin(phase + diag);
                const liftLeg = Math.max(0, Math.cos(phase + diag));
                g.rotation.z = swing * 0.34 * liveWeight;
                g.position.y += liftLeg * 0.14 * liveWeight;
              } else if (i === 6) {
                g.position.y += bounce * 1.1;
                g.rotation.z = Math.sin(phase * 0.5) * 0.06 * liveWeight;
              } else if (i === 5) {
                g.rotation.y = Math.sin(phase) * 0.34 * liveWeight;
              }
            } else if (behavior === 'sit') {
              if (i === 0) {
                g.rotation.z = 0.34 * liveWeight;
                g.position.y -= 0.18 * liveWeight;
              } else if (i === 1 || i === 3) {
                g.rotation.z = -0.62 * liveWeight;
                g.position.y -= 0.28 * liveWeight;
              } else if (i === 2 || i === 4) {
                g.rotation.z = 0.12 * liveWeight;
              } else if (i === 6) {
                g.position.y += 0.12 * liveWeight;
                g.rotation.y = Math.sin(t * 1.8) * 0.22 * liveWeight;
              } else if (i === 5) {
                g.position.y -= 0.32 * liveWeight;
                g.rotation.y = Math.sin(t * 6.2) * 0.38 * liveWeight;
              }
            }
          }

          // Exploded 3D inspection offset
          if (explodeBlend > 0.001) {
            g.position.addScaledVector(explodeOffset, explodeBlend);
          }
        }
      }

      // Emissive visual feedback (selected > hover > ready-to-install pulse > wake flash)
      const isSelected = pickedIndex === i;
      const isHovered = hoveredIndex === i;
      const isReadyPulse = !awake && canInstall(i);
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 4.2 + i * 0.7);

      for (const m of partStdMats[i]) {
        if (isSelected) {
          m.emissive.setHex(0x0a6c78);
        } else if (wakeFlash > 0.05) {
          m.emissive.setRGB(0.06 * wakeFlash, 0.35 * wakeFlash, 0.38 * wakeFlash);
        } else if (isHovered && (isInstalled || canInstall(i))) {
          m.emissive.setHex(isInstalled ? 0x084c56 : 0x4b3812);
        } else if (isReadyPulse) {
          const k = 0.08 + pulse * 0.09;
          m.emissive.setRGB(k * 1.1, k * 0.78, k * 0.28);
        } else {
          m.emissive.setHex(0x000000);
        }
      }
    });
  };

  const hitTest = (e: PointerEvent): number | undefined => {
    const b = canvas.getBoundingClientRect();
    if (!b.width || !b.height) return undefined;
    raycaster.setFromCamera(
      new THREE.Vector2(
        (2 * (e.clientX - b.left)) / b.width - 1,
        1 - (2 * (e.clientY - b.top)) / b.height,
      ),
      camera,
    );
    const hit = raycaster.intersectObjects(
      parts.map((p) => p.g),
      true,
    )[0];
    return typeof hit?.object.userData.partIndex === 'number'
      ? (hit.object.userData.partIndex as number)
      : undefined;
  };

  const pinchDist = () => {
    const [a, b] = Array.from(pointers.values());
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };

  const scaleZoom = (factor: number) => {
    zoom = Math.max(0.72, Math.min(2.6, zoom * factor));
    updateCamera();
  };

  const onPointerDown = (e: PointerEvent) => {
    tapEvent = pointers.size === 0 ? e : null;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (tapEvent && Math.hypot(e.clientX - tapEvent.clientX, e.clientY - tapEvent.clientY) > 6) {
      tapEvent = null;
    }
    const prev = pointers.get(e.pointerId);
    if (!prev) {
      if (!pointers.size) {
        const hit = hitTest(e);
        hoveredIndex = hit ?? -1;
        canvas.style.cursor = hit !== undefined ? 'pointer' : 'grab';
      }
      return;
    }
    const span = pointers.size === 2 ? pinchDist() : 0;
    pointers.set(e.pointerId, e);
    if (span) {
      scaleZoom(pinchDist() / span);
      return;
    }
    angle = Math.max(-1.35, Math.min(1.35, angle - (e.clientX - prev.clientX) * 0.007));
    elev = Math.min(1.25, Math.max(0.09, elev + (e.clientY - prev.clientY) * 0.006));
    look();
  };

  const onPointerUp = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (tapEvent && tapEvent.pointerId === e.pointerId) {
      const idx = hitTest(e);
      if (idx !== undefined) {
        if (!awake && canInstall(idx)) {
          autoAssembling = false;
          startInstallPart(idx, true);
        } else {
          selectPart(idx);
          const spec = KIRO_PARTS_SPEC[idx];
          if (spec) say({ text: spec.narration, audioSrc: spec.audioSrc });
        }
      }
    }
    tapEvent = null;
  };

  const onPointerCancel = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    tapEvent = null;
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    scaleZoom(Math.exp(-e.deltaY * 0.001));
  };

  const onResize = () => updateCamera();

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('resize', onResize);

  const loop = (now: number) => {
    if (disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    updateVisuals(dt, now / 1000);
    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(loop);
  };

  updateCamera();
  say(KIRO_NARRATION.welcome);
  rafId = window.requestAnimationFrame(loop);

  return {
    installPart(index) {
      if (awake) {
        selectPart(index);
        return;
      }
      if (canInstall(index)) {
        autoAssembling = false;
        startInstallPart(index, true);
      } else if (installed[index]) {
        selectPart(index);
      }
    },
    autoAssembleAll() {
      if (awake) return;
      autoAssembling = true;
      say(KIRO_NARRATION.autoStart);
      if (installingIndex < 0) {
        const next = nextAutoPart();
        if (next >= 0) startInstallPart(next, false);
      }
    },
    disassembleAll() {
      autoAssembling = false;
      installingIndex = -1;
      installProgress = 0;
      awake = false;
      wakeFlash = 0;
      behavior = 'idle';
      explodeBlend = 0;
      installed.fill(false);
      pickedIndex = -1;
      audio.playActionCue();
      say(KIRO_NARRATION.disassembled);
    },
    setBehavior(mode) {
      if (!awake) return;
      behavior = behavior === mode && mode !== 'idle' ? 'idle' : mode;
      behaviorTime = 0;
      audio.playActionCue();
      notify();
    },
    resetCamera() {
      angle = 0.14;
      elev = 0.36;
      zoom = 1;
      updateCamera();
    },
    selectPart,
    getPickedIndex: () => pickedIndex,
    dispose() {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      audio.dispose();
      envTarget.dispose();
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTextures.forEach((t) => t.dispose());
      renderer.dispose();
    },
  };
}
