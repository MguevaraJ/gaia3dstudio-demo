import * as THREE from 'three';
import {
  FLAVOR_CANELAZO_URL,
  FLAVOR_DRINKS_ATLAS_URL,
  FLAVOR_TEXTURES_URL,
  getCountryById,
  type CountryId,
  type DishPartKey,
  type RecipeKind,
} from './flavor-island-data';

export interface Flavor3DStage {
  readonly element: HTMLElement;
  setRecipe(kind: RecipeKind, countryId: CountryId, stepCount: number): void;
  setStep(stepCount: number): void;
  setExploded(exploded: boolean): void;
  isExploded(): boolean;
  setActive(active: boolean): void;
  resize(width: number, height: number): void;
  dispose(): void;
}

const PI = Math.PI;

function createRng(initialSeed: number): () => number {
  let seed = initialSeed;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function buildBarShader(
  type: number,
  drinkIndex: number,
  atlasTex: THREE.Texture,
  amberTex: THREE.Texture,
  initialStep: number,
): THREE.ShaderMaterial {
  const rimLimit = [1.86, 2.7, 2.405, 2.66, 2.55][drinkIndex] ?? 2.55;
  return new THREE.ShaderMaterial({
    uniforms: {
      atlas: { value: atlasTex },
      hot: { value: amberTex },
      k: { value: initialStep },
    },
    transparent: type === 1 || type === 3 || type === 2,
    depthWrite: type !== 1 && type !== 3,
    side: type === 1 ? THREE.DoubleSide : THREE.FrontSide,
    vertexShader: `
      varying vec3 P, N, V;
      varying vec2 U;
      void main() {
        P = position;
        U = uv;
        N = normalMatrix * normal;
        vec4 p = modelViewMatrix * vec4(position, 1.0);
        V = -p.xyz;
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      #define B ${drinkIndex}
      #define M ${type}
      varying vec3 P, N, V;
      varying vec2 U;
      uniform sampler2D atlas, hot;
      uniform float k;
      float hash(vec2 p) {
        vec3 r = fract(vec3(p.xyx) * 0.1031);
        r += dot(r, r.yzx + 33.33);
        return fract((r.x + r.y) * r.z);
      }
      float drops(vec2 p) {
        vec2 q = floor(p);
        vec2 d = fract(p) - 0.5 + 0.54 * (vec2(hash(q), hash(q + 2.0)) - 0.5);
        float z = hash(q + 3.0);
        float r = 0.035 + 0.175 * z * z * z;
        float a = length(d) / r;
        return (0.6 * smoothstep(0.58, 0.97, a) - 0.43 + (1.0 - smoothstep(0.1, 0.4, length(d / r - vec2(-0.26, 0.4))))) * (1.0 - smoothstep(0.88, 1.12, a));
      }
      void main() {
        vec3 n = normalize(N), v = normalize(V), r = reflect(-v, n);
        float f = abs(dot(n, v)), e = pow(max(0.0, 1.0 - f), 3.0);
        vec2 p = U;
        float glint = pow(max(0.0, 1.0 - abs(r.x + 0.68)), 30.0) + 0.62 * pow(max(0.0, 1.0 - abs(r.x - 0.85)), 55.0);
        float g = hash(floor(P.xy * 560.0 + P.z * 78.0));
        #if M == 1
          float s = 0.5 + 0.5 * sin(7.0 * r.x + 2.0 * sin(r.y * 8.0));
          float edge = pow(1.0 - min(1.0, f), 1.8);
          vec3 c = mix(vec3(0.075, 0.11, 0.095), vec3(0.88, 0.98, 1.0), smoothstep(0.19, 0.62, s));
          float a = 0.016 + 0.52 * edge + 0.29 * glint;
          if (P.y < 0.11 || P.y > ${rimLimit.toFixed(3)}) { a += 0.42; c += 0.24; }
          gl_FragColor = vec4(c + glint * 0.62, clamp(a, 0.0, 0.94) * (gl_FrontFacing ? 1.0 : 0.49));
        #elif M == 2
          vec2 q = P.xz * 0.62 + 0.5;
          vec3 c = texture2D(atlas, vec2(0.22 + q.x * 0.44, 1.0 - (float(B) + 0.023 + 0.15 * q.y) * 0.2)).rgb;
          #if B == 0
            c = k < 1.5 ? vec3(0.82, 0.85, 0.78) : vec3(0.50, 0.18, 0.014) + vec3(0.38, 0.25, 0.05) * q.x + 0.32 * glint + 0.1 * sin(8.0 * q.y + 2.0 * q.x);
          #endif
          float rim = smoothstep(0.91, 0.99, length(P.xz) / 0.5);
          gl_FragColor = vec4(c * (0.82 + 0.19 * q.x) + 0.02 * g + 0.16 * rim + 0.2 * pow(g, 36.0), B == 0 && k < 1.5 ? 0.37 : 1.0);
        #elif M == 3
          vec2 q = vec2(0.08 + fract(0.25 + P.x * 0.42 + P.z * 0.15 + r.x * 0.017) * 0.42, 1.0 - (float(B) + 0.018 + 0.19 * fract(0.43 + P.y + P.z * 0.31 + r.y * 0.02)) * 0.2);
          vec3 c = texture2D(atlas, q).rgb;
          float t = sin(11.0 * P.x + 8.0 * P.y + 4.0 * sin(P.z * 5.0));
          c = mix(c, vec3(0.92, 0.98, 0.96), 0.1 + 0.68 * e + 0.39 * glint + 0.09 * t + 0.045 * pow(abs(t), 60.0));
          gl_FragColor = vec4(c * (0.87 + 0.17 * n.y) + 0.65 * glint + 0.23 * pow(g, 24.0) + 0.19 * pow(abs(n.y), 12.0), 0.93);
        #elif M == 4
          vec2 d = P.xz;
          float a = atan(d.y, d.x), l = length(d);
          float rib = abs(sin(a * 5.0 + 0.018 * sin(l * 37.0)));
          vec3 c = B == 1 ? vec3(1.0, 0.8, 0.14) : vec3(0.81, 0.86, 0.32);
          c *= 0.83 + 0.16 * g + 0.09 * sin(a * 128.0 + l * 12.0);
          if (rib < 0.023 / max(0.001, l) || l > 0.333 || l < 0.035) c = vec3(1.0, 0.97, 0.74);
          if (l > 0.367) c = B == 1 ? vec3(1.0, 0.69, 0.015) : vec3(0.32, 0.47, 0.04);
          gl_FragColor = vec4(c * (0.94 + 0.1 * g) + pow(g, 24.0) * 0.18, 1.0);
        #elif M == 5
          float a = atan(P.z, P.x);
          float h = 0.46 + 0.21 * sin(24.0 * a + P.y) + 0.15 * sin(53.0 * a + sin(P.y * 9.0)) + 0.13 * g;
          gl_FragColor = vec4(vec3(0.77, 0.35, 0.125) * h * (0.82 + 0.31 * n.y - 0.25 * n.x), 1.0);
        #else
          float y = clamp(p.y, 0.008, 0.987);
          float u = p.x;
          vec3 c = texture2D(atlas, vec2(u, 1.0 - (float(B) + 1.0 - y) * 0.2)).rgb;
          if (u < 0.085) c = mix(texture2D(atlas, vec2(1.0 - u, 1.0 - (float(B) + 1.0 - y) * 0.2)).rgb, c, smoothstep(0.0, 0.085, u));
          #if B == 0
            c = texture2D(hot, vec2(0.458 - 0.21 * sin((p.x - 0.49) * 6.283), 0.31 + 0.351 * y)).rgb;
            if (k < 2.5) c = mix(c, vec3(0.93, 0.45, 0.051), 0.84);
          #elif B == 2
            if (k < 3.5) c = vec3(0.22, 0.32, 0.03) + 0.19 * c.g;
          #elif B == 3
            if (k < 3.5) c = mix(c, vec3(1.0, 0.965, 0.85), 0.72);
          #endif
          c *= 0.99 - 0.21 * n.x - 0.23 * pow(abs(n.x), 5.0) - 0.19 * exp(-y * 30.0);
          c += vec3(1.0, 0.76, 0.42) * 0.18 * exp(-abs(y - 0.042) * 52.0) + 0.026 * (g - 0.5);
          #if B != 0
            c += drops(vec2(u * 73.0, y * 31.0)) * 0.73 + drops(vec2(u * 164.0, y * 79.0)) * 0.44;
          #endif
          gl_FragColor = vec4(c, 1.0);
        #endif
      }
    `,
  });
}

export function createFlavor3DStage(): Flavor3DStage {
  const container = document.createElement('div');
  container.className = 'fi-3d-stage';

  let renderer: THREE.WebGLRenderer | null = null;
  let scene: THREE.Scene | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let modelRoot: THREE.Group | null = null;

  let skinImage: HTMLImageElement | null = null;
  let drinksAtlasTex: THREE.Texture | null = null;
  let amberTex: THREE.Texture | null = null;
  const tileCache: Array<[THREE.CanvasTexture, THREE.CanvasTexture] | undefined> = [];

  let currentKind: RecipeKind = 'dish';
  let currentCountryId: CountryId = 'colombia';
  let currentStep = 0;
  let exploded = false;
  let spread = 0;
  let active = false;
  let disposed = false;
  let rafId = 0;

  let yawAngle = -0.42;
  let elevAngle = 0.52;
  let autoSpin = true;

  // Dish animation state
  let dishGroups: THREE.Group[] = [];
  let dishDropOffsets: number[] = [];
  let dishHeight = 0.8;
  let dishAoMesh: THREE.Mesh | null = null;

  // Drink animation state
  let drinkLevel = 0;
  let drinkTargetLevel = 0;
  let drinkHeight = 2.4;
  let drinkRadius = 0.76;
  let drinkLiquidGroup: THREE.Group | null = null;
  let drinkLiquidTop: THREE.Mesh | null = null;
  let drinkWaterMesh: THREE.Mesh | null = null;
  let drinkFoamMesh: THREE.Mesh | null = null;
  let drinkIceGroup: THREE.Group | null = null;
  let drinkStixGroup: THREE.Group | null = null;
  let drinkGarnishGroup: THREE.Group | null = null;
  let drinkBubblesGroup: THREE.Group | null = null;

  // Load texture atlases once
  const assetsReady = Promise.all([
    loadHtmlImage(FLAVOR_TEXTURES_URL),
    loadHtmlImage(FLAVOR_DRINKS_ATLAS_URL),
    loadHtmlImage(FLAVOR_CANELAZO_URL),
  ])
    .then(([skin, drinksImg, canelaImg]) => {
      if (disposed) return;
      skinImage = skin;
      drinksAtlasTex = new THREE.Texture(drinksImg);
      drinksAtlasTex.needsUpdate = true;
      drinksAtlasTex.anisotropy = 4;
      amberTex = new THREE.Texture(canelaImg);
      amberTex.needsUpdate = true;
      amberTex.anisotropy = 4;
      rebuildModel();
    })
    .catch(() => {
      // Fallback gracefully if textures fail
    });
  void assetsReady;

  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'fi-3d-canvas';
    container.append(renderer.domElement);
  } catch {
    renderer = null;
  }

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
  scene.add(new THREE.HemisphereLight(0xfff9f0, 0xdbc6ac, 1.25));
  const sun = new THREE.DirectionalLight(0xfff7ec, 2.0);
  sun.position.set(-4, 7, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { near: 1, far: 18, left: -3, right: 3, top: 3, bottom: -3 });
  sun.shadow.normalBias = 0.012;
  sun.shadow.bias = -0.00015;
  sun.shadow.radius = 4;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xfff7db, 0.92);
  rim.position.set(3, 2, -4);
  scene.add(rim);

  // Drag on 3D food/drink to inspect it 360° without dragging the panorama
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  container.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    dragging = true;
    autoSpin = false;
    lastX = e.clientX;
    lastY = e.clientY;
    container.setPointerCapture(e.pointerId);
  });
  container.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    e.stopPropagation();
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    yawAngle += dx * 0.012;
    elevAngle = Math.max(0.05, Math.min(1.28, elevAngle + dy * 0.009));
  });
  const endDrag = () => {
    dragging = false;
  };
  container.addEventListener('pointerup', endDrag);
  container.addEventListener('pointercancel', endDrag);

  function getTileTextures(id: number): [THREE.CanvasTexture, THREE.CanvasTexture] | null {
    if (tileCache[id]) return tileCache[id]!;
    if (!skinImage) return null;
    const w = skinImage.naturalWidth / 4;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 304;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(skinImage, w * (id % 4) + 4, w * Math.floor(id / 4) + 4, w - 8, w - 8, 0, 0, 304, 304);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const bump = tex.clone();
    bump.colorSpace = THREE.NoColorSpace;
    bump.needsUpdate = true;
    tileCache[id] = [tex, bump];
    return tileCache[id]!;
  }

  function coatMesh(
    mesh: THREE.Mesh,
    tileId: number,
    rough: number,
    bumpScale: number,
    uvScale = 0,
    seedX = 0,
  ): THREE.Mesh {
    const pair = getTileTextures(tileId);
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (!pair) return mesh;
    mat.map = pair[0];
    mat.bumpMap = pair[1];
    mat.bumpScale = bumpScale;
    mat.roughness = rough;
    mat.color.setHex(0xffffff);
    if (uvScale) {
      const p = mesh.geometry.attributes.position;
      const uv = mesh.geometry.attributes.uv;
      for (let j = 0; j < p.count; j++) {
        const u = p.getX(j);
        const v = p.getY(j);
        const w = p.getZ(j);
        uv.setXY(j, 0.5 + seedX + (u + 0.38 * v) / uvScale, 0.5 + (w + 0.68 * v) / uvScale);
      }
      uv.needsUpdate = true;
    }
    mat.needsUpdate = true;
    return mesh;
  }

  function addMesh(
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    rough = 0.57,
  ): THREE.Mesh {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: rough,
      vertexColors: Boolean(geo.attributes.color),
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  function addOval(
    parent: THREE.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    seg = 18,
  ): THREE.Mesh {
    const m = addMesh(parent, new THREE.SphereGeometry(1, seg, Math.ceil(seg * 0.68)), color, x, y, z, 0.39);
    m.scale.set(sx, sy, sz);
    return m;
  }

  function addDisk(
    parent: THREE.Object3D,
    color: number,
    y: number,
    r: number,
    h: number,
    t = 0.02,
    rnd: () => number,
  ): THREE.Mesh {
    const pts: THREE.Vector2[] = [];
    const n = 33;
    for (let i = 0; i <= n; i++) {
      const u = (i * PI) / n;
      pts.push(
        new THREE.Vector2(
          r * Math.pow(Math.sin(u), 0.23),
          -h * 0.5 * Math.sign(Math.cos(u)) * Math.pow(Math.abs(Math.cos(u)), 0.34),
        ),
      );
    }
    const geo = new THREE.LatheGeometry(pts, 96);
    const p = geo.attributes.position;
    const cols: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const z = p.getZ(i);
      const v = p.getY(i);
      let f = 0.87 + rnd() * 0.16;
      const edge = Math.hypot(x, z) / r;
      const noise = Math.sin(11 * x + z) * 0.52 + Math.cos(14 * z + 5 * x) * 0.4 + rnd() - 0.5;
      p.setXYZ(i, x * (1 + noise * t), v + noise * t, z * (1 + noise * t));
      if (t > 0.027 && edge > 0.8 && noise < -0.58) f *= 0.34;
      cols.push(f, f, f);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    return addMesh(parent, geo, color, 0, y);
  }

  function detailMesh(mesh: THREE.Mesh, id: number, amount: number): THREE.Mesh {
    const geo = mesh.geometry;
    const p = geo.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const x = p.getX(j);
      const z = p.getZ(j);
      const y = p.getY(j);
      const a = Math.atan2(z, x);
      const k = 1 + amount * (0.8 * Math.sin(a * 5 + 1.6) + 0.57 * Math.sin(a * 11) + 0.42 * Math.cos(a * 18));
      let dy = amount * (0.61 * Math.sin(x * 9 + z * 6) + 0.33 * Math.cos(16 * z + 3 * x) + 0.26 * Math.cos(23 * x - 8 * z));
      if (id === 1) {
        dy -= Math.pow(Math.max(0, Math.sin(8 * a + Math.cos(3 * a))) * Math.min(1, Math.hypot(x, z) / 1.21), 7) * 0.17;
      }
      p.setXYZ(j, x * k, y + dy, z * k);
    }
    geo.computeVertexNormals();
    return mesh;
  }

  function clearModel(): void {
    if (!modelRoot || !scene) return;
    scene.remove(modelRoot);
    modelRoot.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.map && !tileCache.some((t) => t && (t[0] === std.map || t[1] === std.map)) && std.map !== drinksAtlasTex && std.map !== amberTex) {
          std.map.dispose();
        }
        mat.dispose();
      }
    });
    modelRoot = null;
    dishGroups = [];
    dishDropOffsets = [];
    dishAoMesh = null;
    drinkLiquidGroup = null;
    drinkLiquidTop = null;
    drinkWaterMesh = null;
    drinkFoamMesh = null;
    drinkIceGroup = null;
    drinkStixGroup = null;
    drinkGarnishGroup = null;
    drinkBubblesGroup = null;
  }

  function buildDishModel(root: THREE.Group, countryIndex: number, partKeys: DishPartKey[]): void {
    const rnd = createRng(72);
    const plate = addMesh(
      root,
      new THREE.LatheGeometry(
        [[0, -0.1], [1.36, -0.1], [1.6, -0.07], [1.94, 0.06], [1.99, 0.12], [1.99, 0.16], [1.9, 0.16], [1.6, 0.035], [1.35, 0], [0, 0]].map(
          (v) => new THREE.Vector2(v[0], v[1]),
        ),
        96,
      ),
      0xefe2cd,
    );
    const ring = addMesh(root, new THREE.TorusGeometry(1.96, 0.018, 12, 120), 0xd6a54d, 0, 0.164);
    ring.rotation.x = PI / 2;
    (ring.material as THREE.MeshStandardMaterial).metalness = 0.44;

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = shadowCanvas.height = 128;
    const sCtx = shadowCanvas.getContext('2d');
    if (sCtx) {
      const grad = sCtx.createRadialGradient(64, 64, 15, 64, 64, 64);
      grad.addColorStop(0, '#281104bf');
      grad.addColorStop(0.68, '#28110480');
      grad.addColorStop(1, '#28110400');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 128, 128);
    }
    const sh = new THREE.Mesh(
      new THREE.PlaneGeometry(4.9, 4.9),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }),
    );
    sh.rotation.x = -PI / 2;
    sh.position.y = -0.13;
    root.add(sh);

    const ao = sh.clone();
    ao.material = (sh.material as THREE.MeshBasicMaterial).clone();
    ao.material.opacity = 0.25;
    ao.scale.setScalar(countryIndex === 4 ? 0.51 : 0.7);
    ao.position.y = 0.011;
    root.add(ao);
    dishAoMesh = ao;

    let y = 0.016;
    const r = countryIndex === 4 ? 0.89 : 1.3;

    partKeys.forEach((key) => {
      const g = new THREE.Group();
      g.userData.base = y;
      g.userData.partKey = key;
      dishGroups.push(g);
      dishDropOffsets.push(0);
      root.add(g);

      switch (key) {
        case 'corn':
          addDisk(g, 0xf3af3d, 0.19, 1.26, 0.38, 0.04, rnd);
          y += 0.38;
          break;
        case 'cheese':
          addDisk(g, 0xffedbd, 0.075, 1.19, 0.18, 0.023, rnd);
          y += 0.16;
          break;
        case 'red':
          for (let i = 0; i < 110; i++) {
            const a = rnd() * 6.28;
            const b = Math.sqrt(rnd()) * 0.97;
            const m = addOval(
              g,
              [0xd8320c, 0xed4c1b, 0xc82509, 0xffad68, 0xb82308, 0x55902a][i % 6],
              b * Math.cos(a),
              0.07 + rnd() * 0.09,
              b * Math.sin(a),
              0.14,
              0.09,
              0.115,
              8,
            );
            m.rotation.set(rnd(), a, rnd());
          }
          y += 0.215;
          break;
        case 'avo':
          for (let i = -1; i <= 1; i++) {
            const geo = new THREE.SphereGeometry(1, 48, 36);
            const p = geo.attributes.position;
            const c: number[] = [];
            for (let j = 0; j < p.count; j++) {
              const t = p.getZ(j);
              const x = p.getX(j);
              const v = p.getY(j);
              const z = t * 0.82;
              const w = 0.244 * (1 - 0.24 * t);
              p.setXYZ(j, 0.48 * t * t - 0.16 + x * w, 0.112 + 0.124 * v - 0.046 * x, z);
              const col = new THREE.Color(0xf5dc66)
                .lerp(new THREE.Color(0x95c527), 0.52 * (1 - x))
                .lerp(new THREE.Color(0x306321), Math.max(0, (-x - 0.56) * 2.22));
              c.push(col.r, col.g, col.b);
            }
            geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
            geo.computeVertexNormals();
            const m = addMesh(g, geo, 0xffffff, i * 0.382, 0.025 + i * 0.027, -0.06 * i);
            m.rotation.y = 0.56 + i * 0.19;
            m.rotation.z = 0.31;
          }
          y += 0.265;
          break;
        case 'dough': {
          addDisk(g, 0xe2933d, 0.11, 1.58, 0.22, 0.042, rnd);
          const tor = addMesh(g, new THREE.TorusGeometry(1.47, 0.135, 16, 84), 0xe99949, 0, 0.205);
          tor.rotation.x = PI / 2;
          for (let i = 0; i < 64; i++) {
            const a = rnd() * 6.28;
            addOval(g, i % 3 ? 0x853c1e : 0x482312, 1.48 * Math.sin(a), 0.328, 1.48 * Math.cos(a), rnd() * 0.072, 0.015, 0.052, 8);
          }
          y += 0.22;
          break;
        }
        case 'sauce':
          addDisk(g, 0xcf3511, 0.027, 1.36, 0.075, 0.02, rnd);
          y += 0.062;
          break;
        case 'mozza':
          for (let i = 0; i < 8; i++) {
            addOval(g, 0xffefc7, i ? 0.91 * Math.sin(i * 0.9) : 0, 0.035, i ? 0.91 * Math.cos(i * 0.9) : 0, 0.33, 0.06, 0.29);
          }
          y += 0.085;
          break;
        case 'basil':
          for (let i = 0; i < 5; i++) {
            const a = i * 1.26;
            const leaf = addOval(g, 0x539226, 0.5 * Math.sin(a), 0.05, 0.5 * Math.cos(a), 0.16, 0.055, 0.35);
            leaf.rotation.y = a + 0.34;
          }
          y += 0.09;
          break;
        case 'rice':
          addOval(g, 0xfff3db, 0, 0.31, 0, 1.16, 0.34, 0.57);
          for (let i = 0; i < 240; i++) {
            const a = rnd() * 6.28;
            const b = Math.acos(2 * rnd() - 1);
            const grain = addOval(
              g,
              i % 2 ? 0xfff5da : 0xfffdf4,
              1.14 * Math.cos(a) * Math.sin(b),
              0.355 + 0.3 * Math.cos(b),
              0.56 * Math.sin(a) * Math.sin(b),
              0.124,
              0.062,
              0.058,
              7,
            );
            grain.rotation.set(rnd(), rnd(), rnd());
          }
          y += 0.68;
          break;
        case 'salmon': {
          const geom = new THREE.SphereGeometry(1, 96, 64);
          const p = geom.attributes.position;
          const uv = geom.attributes.uv;
          const spow = (x: number, n: number) => Math.sign(x) * Math.pow(Math.abs(x), n);
          for (let j = 0; j < p.count; j++) {
            const a = spow(p.getX(j), 0.38);
            const b = spow(p.getY(j), 0.53);
            const c = spow(p.getZ(j), 0.5);
            const x = a * 1.37;
            const z = c * 0.64 * (1 - 0.1 * a);
            const vy = 0.046 + b * 0.123 - 0.52 * Math.pow(a, 4) - 0.162 * c * c + 0.018 * Math.sin(5 * x + z);
            p.setXYZ(j, x + 0.07 * c, vy, z);
            uv.setXY(j, 0.5 + 0.49 * a, 0.5 + 0.47 * c + 0.02 * b);
          }
          geom.computeVertexNormals();
          const fish = coatMesh(addMesh(g, geom, 0xffffff), 9, 0.275, 0.009);
          (fish.material as THREE.MeshStandardMaterial).color.setHex(0xffe6dd);
          y += 0.18;
          break;
        }
        case 'onion':
          for (let j = 0; j < 6; j++) {
            addOval(g, 0x608e24, 0, 0.04, j * 0.059 - 0.18, 0.44, 0.04, 0.037).rotation.y = j * 0.15;
          }
          y += 0.07;
          break;
        case 'seeds':
          for (let i = 0; i < 26; i++) {
            addOval(g, 0x201410, rnd() * 0.8 - 0.4, 0.02, rnd() * 0.4 - 0.2, 0.04, 0.02, 0.019, 8).rotation.y = rnd() * PI;
          }
          y += 0.04;
          break;
        case 'torta':
          addDisk(g, 0xd79736, 0.047, 1.39, 0.096, 0.036, rnd);
          y += 0.1;
          break;
        case 'beans':
          addDisk(g, 0x602b21, 0.075, 1.26, 0.16, 0.02, rnd);
          for (let i = 0; i < 56; i++) {
            const a = rnd() * PI * 2;
            const b = Math.sqrt(rnd()) * 1.15;
            addOval(g, 0x46221c, b * Math.cos(a), 0.135, b * Math.sin(a), 0.13, 0.07, 0.097, 8).rotation.y = a;
          }
          y += 0.16;
          break;
        case 'potato':
          addDisk(g, 0xfcc134, 0.18, r, 0.36, 0.009, rnd);
          y += 0.36;
          break;
        case 'chicken':
          addDisk(g, 0xffdba2, 0.13, r, 0.26, 0.02, rnd);
          for (let i = 0; i < 84; i++) {
            const a = rnd() * 6.28;
            addOval(g, 0xf6c087, 0.833 * Math.cos(a), 0.02 + rnd() * 0.23, 0.833 * Math.sin(a), 0.15, 0.03, 0.055, 8).rotation.y = -a + 1.57;
          }
          y += 0.28;
          break;
        case 'olive':
          addOval(g, 0x281521, 0, 0.19, 0, 0.18, 0.21, 0.19);
          y += 0.4;
          break;
      }
    });

    coatMesh(plate, 14, 0.38, 0.002, 2.7);
    (plate.material as THREE.MeshStandardMaterial).color.setHex(0xfff9ea);
    dishHeight = y;

    // Apply photographic food textures and micro-displacement
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m.material as THREE.Material).transparent) {
        m.receiveShadow = true;
        m.castShadow = true;
      }
    });

    dishGroups.forEach((g) => {
      const k = g.userData.partKey as DishPartKey;
      const first = g.children[0] as THREE.Mesh | undefined;
      if (!first) return;
      if (k === 'corn') coatMesh(detailMesh(first, 0, 0.018), 0, 0.79, 0.054, 2.49);
      if (k === 'cheese') coatMesh(detailMesh(first, 1, 0.03), 1, 0.39, 0.015, 2.46);
      if (k === 'torta') coatMesh(detailMesh(first, 10, 0.038), 10, 0.77, 0.025, 2.75);
      if (k === 'dough') {
        coatMesh(detailMesh(first, 4, 0.025), 4, 0.76, 0.042, 1.63);
        const edge = g.children[1] as THREE.Mesh | undefined;
        if (edge) {
          detailMesh(edge, 4, 0.046);
          const uv = edge.geometry.attributes.uv;
          for (let idx = 0; idx < uv.count; idx++) uv.setX(idx, uv.getX(idx) * 7);
          coatMesh(edge, 4, 0.64, 0.035);
        }
      }
      if (k === 'red') {
        g.children.forEach((child, i) => {
          const bit = child as THREE.Mesh;
          bit.scale.multiplyScalar(0.68 + 0.38 * rnd());
          bit.position.y *= 0.83;
          if (i % 8 === 0) {
            bit.scale.y *= 0.43;
            (bit.material as THREE.MeshStandardMaterial).color.setHex(0x3f7416);
          } else if (i % 5 === 0) {
            (bit.material as THREE.MeshStandardMaterial).color.setHex(countryIndex === 3 ? 0xf3c9c1 : 0xf4a149);
            bit.scale.multiplyScalar(0.66);
          } else {
            coatMesh(bit, i % 3 ? 15 : 2, 0.31, 0.009, 4.35, rnd() * 2);
          }
        });
        const sauce = addDisk(g, 0xff3311, 0.055, 0.97, 0.123, 0.04, rnd);
        coatMesh(detailMesh(sauce, 2, 0.05), 2, 0.39, 0.02, 1.6);
        sauce.castShadow = sauce.receiveShadow = true;
      }
      if (k === 'avo') {
        g.children.forEach((child, i) => {
          const mm = child as THREE.Mesh;
          coatMesh(mm, 3, 0.46, 0.008, 1.82, i * 0.25);
          (mm.material as THREE.MeshStandardMaterial).color.setHex(0xfffaff);
          mm.rotation.z = 0.22;
          mm.position.y += i * 0.018;
        });
      }
      if (k === 'sauce') coatMesh(detailMesh(first, 5, 0.035), 5, 0.34, 0.025, 2.68);
      if (k === 'mozza') {
        g.children.forEach((child) => {
          const mm = child as THREE.Mesh;
          const s = 0.86 + rnd() * 0.41;
          mm.scale.x *= s;
          mm.scale.z *= s;
          mm.position.x += rnd() * 0.16 - 0.08;
          mm.position.z += rnd() * 0.21 - 0.105;
          coatMesh(detailMesh(mm, 6, 0.11), 6, 0.39, 0.02, 2.8, rnd());
        });
      }
      if (k === 'basil') {
        g.children.forEach((child) => {
          const mm = child as THREE.Mesh;
          mm.geometry.dispose();
          const geo = (mm.geometry = new THREE.SphereGeometry(1, 24, 24));
          const pos = geo.attributes.position;
          for (let j = 0; j < pos.count; j++) {
            const x = pos.getX(j);
            const z = pos.getZ(j);
            pos.setXYZ(j, x * (1 - 0.44 * z * z), 0.21 * pos.getY(j) + 0.75 * Math.abs(x) + 1.16 * z * z, z);
          }
          geo.computeVertexNormals();
          coatMesh(mm, 7, 0.55, 0.012, 2.1);
          mm.scale.z *= 0.75 + 0.65 * rnd();
          mm.rotation.y -= 0.3;
          mm.position.x += (rnd() - 0.5) * 0.52;
          mm.position.z += (rnd() - 0.5) * 0.48;
        });
      }
      if (k === 'potato') coatMesh(detailMesh(first, 12, 0.009), 12, 0.66, 0.023, 1.69);
      if (k === 'chicken') {
        coatMesh(first, 13, 0.52, 0.02, 1.42);
        g.children.slice(1).forEach((child) => {
          const mm = child as THREE.Mesh;
          mm.rotation.z = rnd() * 0.75 - 0.4;
          mm.scale.y *= 0.55;
          coatMesh(mm, 13, 0.55, 0.011, 5, rnd());
        });
      }
      if (k === 'olive') {
        (first.material as THREE.MeshStandardMaterial).roughness = 0.19;
        first.scale.x *= 0.85;
        for (let i = 0; i < 30; i++) {
          const a = rnd() * 6.28;
          const rad = 0.22 + 0.51 * rnd();
          addOval(g, i % 4 ? 0x356723 : 0xb54510, Math.cos(a) * rad, 0.016, Math.sin(a) * rad, 0.033, 0.014, 0.014, 7).rotation.y = a * 2;
        }
      }
      if (k === 'beans') {
        coatMesh(first, 11, 0.55, 0.032, 1.47);
        g.children.slice(1).forEach((child) => {
          const mm = child as THREE.Mesh;
          mm.scale.y *= 0.8;
          coatMesh(mm, 11, 0.49, 0.012, 3.4, rnd());
        });
      }
      if (k === 'rice') {
        coatMesh(first, 8, 0.49, 0.021, 1.82);
        g.children.slice(1).forEach((child) => {
          const mm = child as THREE.Mesh;
          (mm.material as THREE.MeshStandardMaterial).roughness = 0.23;
          mm.scale.set(0.103, 0.063, 0.051);
        });
      }
    });
  }

  function buildDrinkModel(root: THREE.Group, b: number): void {
    if (!drinksAtlasTex || !amberTex) return;
    const rnd = createRng(136);
    const H = (drinkHeight = [1.88, 2.72, 2.42, 2.68, 2.57][b] ?? 2.4);
    const R = (drinkRadius = b === 0 ? 0.865 : 0.76);
    root.position.y = -H * 0.49;

    const saucer = addMesh(
      root,
      new THREE.LatheGeometry(
        [[0, -0.19], [1.11, -0.19], [1.33, -0.1], [1.39, 0.014], [1.39, 0.052], [1.32, 0.067], [1.22, 0.03], [0.99, -0.03], [0, -0.03]].map(
          (v) => new THREE.Vector2(v[0], v[1]),
        ),
        84,
      ),
      0xf9e5be,
    );
    coatMesh(saucer, 14, 0.48, 0.002, 2);
    saucer.receiveShadow = true;

    const addLoop = (parent: THREE.Object3D, yPos: number, rPos: number, t: number, color: number) => {
      const m = addMesh(parent, new THREE.TorusGeometry(rPos, t, 12, 84), color, 0, yPos, 0);
      m.rotation.x = PI / 2;
      (m.material as THREE.MeshStandardMaterial).roughness = 0.23;
      (m.material as THREE.MeshStandardMaterial).metalness = 0.41;
      return m;
    };
    addLoop(root, 0.055, 1.36, 0.017, 0xd4a458);

    const shadow = addMesh(root, new THREE.CircleGeometry(1.23, 72), 0x301605, 0, -0.023, 0);
    shadow.rotation.x = -PI / 2;
    shadow.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: 'varying vec2 p; void main(){ p = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 p; void main(){ gl_FragColor = vec4(0.15, 0.07, 0.02, 0.79 * (1.0 - smoothstep(0.23, 0.445, length(p)))); }',
    });

    const skin = buildBarShader(1, b, drinksAtlasTex, amberTex, currentStep);
    const glass = new THREE.Mesh(
      new THREE.LatheGeometry(
        [[0, 0], [R * 0.87, 0], [R * 0.9, 0.035], [R, H - 0.02], [R - 0.012, H], [R - 0.036, H], [R - 0.045, H - 0.02], [R * 0.9 - 0.05, 0.15], [0, 0.147]].map(
          (v) => new THREE.Vector2(v[0], v[1]),
        ),
        96,
      ),
      skin,
    );
    glass.renderOrder = 8;
    root.add(glass);

    for (const yPos of [0.025, 0.097, H]) {
      const rimMesh = addLoop(root, yPos, yPos === H ? R - 0.018 : R * 0.886, yPos === H ? 0.014 : 0.022, 0xffffff);
      rimMesh.material = skin;
      rimMesh.renderOrder = 9;
    }

    if (b === 0) {
      const handle = new THREE.CatmullRomCurve3(
        [[0.81, 1.41, 0], [1.37, 1.4, 0], [1.38, 0.86, 0], [0.76, 0.29, 0]].map((v) => new THREE.Vector3(v[0], v[1], v[2])),
      );
      root.add(new THREE.Mesh(new THREE.TubeGeometry(handle, 36, 0.095, 14, false), skin));
    }

    drinkLiquidGroup = new THREE.Group();
    drinkLiquidGroup.position.y = 0.135;
    root.add(drinkLiquidGroup);

    const cylGeo = new THREE.CylinderGeometry(R - 0.017, R * 0.9 - 0.02, 1, 96, 1, true);
    drinkLiquidTop = addMesh(drinkLiquidGroup, cylGeo, 0xffffff, 0, 0.5, 0);
    drinkLiquidTop.material = buildBarShader(0, b, drinksAtlasTex, amberTex, currentStep);
    drinkLiquidTop.castShadow = true;

    drinkFoamMesh = addMesh(root, new THREE.CircleGeometry(0.5, 84), 0xffffff);
    drinkFoamMesh.rotation.x = -PI / 2;
    drinkFoamMesh.material = buildBarShader(2, b, drinksAtlasTex, amberTex, currentStep);
    drinkFoamMesh.renderOrder = 2;

    drinkWaterMesh = new THREE.Mesh(cylGeo.clone(), skin);
    drinkWaterMesh.renderOrder = 2;
    drinkWaterMesh.position.y = 0.5;
    drinkLiquidGroup.add(drinkWaterMesh);

    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.498, 0.005, 8, 84), skin);
    lip.renderOrder = 7;
    drinkFoamMesh.add(lip);

    drinkIceGroup = new THREE.Group();
    root.add(drinkIceGroup);
    for (let i = 0; i < 4; i++) {
      const cube = new THREE.BoxGeometry(0.47, 0.44, 0.45, 12, 12, 12);
      const p = cube.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const v = new THREE.Vector3().fromBufferAttribute(p, j);
        const q = v.clone().clampScalar(-0.153, 0.153);
        v.sub(q).normalize().multiplyScalar(0.071 + 0.009 * Math.sin(q.x * 23 + q.z * 31 + q.y * 12)).add(q);
        p.setXYZ(j, v.x, v.y, v.z);
      }
      cube.computeVertexNormals();
      const m = addMesh(drinkIceGroup, cube, 0xffffff, 0.358 * Math.cos((i * PI) / 2), rnd() * 0.114, 0.358 * Math.sin((i * PI) / 2));
      m.rotation.set(0.12 + rnd() * 0.74, rnd() * 2, rnd() - 0.49);
      m.material = buildBarShader(3, b, drinksAtlasTex, amberTex, currentStep);
      m.renderOrder = 5;
    }

    drinkStixGroup = new THREE.Group();
    root.add(drinkStixGroup);
    if (b === 0 || b === 3) {
      for (let j = 0; j < (b === 0 ? 2 : 1); j++) {
        const stick = addMesh(drinkStixGroup, new THREE.CylinderGeometry(0.076, 0.067, 1.47, 24), 0x964919, 0.33 + j * 0.16, 0.036 - j * 0.09, -0.21 + j * 0.07);
        stick.rotation.z = -0.31 - j * 0.09;
        stick.material = buildBarShader(5, b, drinksAtlasTex, amberTex, currentStep);
        stick.castShadow = true;
        addMesh(stick, new THREE.CylinderGeometry(0.05, 0.05, 0.003, 18), 0x351203, 0, 0.737, 0);
      }
    }

    drinkGarnishGroup = new THREE.Group();
    root.add(drinkGarnishGroup);
    if (b === 3) {
      const grains = new THREE.BufferGeometry();
      const pts: number[] = [];
      for (let j = 0; j < 650; j++) {
        const a = rnd() * 6.28;
        const rad = rnd() * 0.63;
        pts.push(Math.sin(a) * rad, 0.026 + rnd() * 0.018, Math.cos(a) * rad);
      }
      grains.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      drinkGarnishGroup.add(new THREE.Points(grains, new THREE.PointsMaterial({ size: 0.019, color: 0x87421b })));
    } else if (b === 1 || b === 4 || b === 0) {
      const wheel = new THREE.Group();
      drinkGarnishGroup.add(wheel);
      wheel.position.set(b === 0 ? -0.76 : b === 1 ? -0.53 : 0.57, b === 0 ? 0.166 : 0.18, 0.39);
      wheel.rotation.set(1.14, 0, b === 4 ? 0.51 : -0.38);
      const slice = addMesh(wheel, new THREE.CylinderGeometry(0.39, 0.39, 0.071, 64), 0xffff00);
      slice.material = buildBarShader(4, b, drinksAtlasTex, amberTex, currentStep);
      slice.castShadow = true;
      if (b === 1) {
        for (let j = 0; j < 3; j++) {
          const m = addOval(drinkGarnishGroup, 0x599721, 0.25 + 0.12 * j, 0.285 + j * 0.058, 0.09, 0.173, 0.019, 0.338, 24);
          m.rotation.set(0.45 + j * 0.22, j - 0.45, 0.34);
          coatMesh(m, 7, 0.5, 0.006, 1);
          addOval(m, 0xc6d76b, 0, 0.84, 0, 0.019, 0.23, 0.91, 10);
        }
      }
    }

    drinkBubblesGroup = new THREE.Group();
    root.add(drinkBubblesGroup);
    for (let j = 0; j < 32; j++) {
      const a = rnd() * PI * 2;
      const u = rnd();
      const rad = R * (0.84 + 0.09 * u);
      const s = rnd() * 0.017 + 0.007;
      addOval(drinkBubblesGroup, 0xfff6ca, rad * Math.cos(a), u, rad * Math.sin(a), s, s, s, 6);
    }
  }

  function updateDrinkFill(): void {
    if (!drinkLiquidGroup || !drinkLiquidTop || !drinkWaterMesh || !drinkFoamMesh || !drinkIceGroup || !drinkStixGroup || !drinkGarnishGroup || !drinkBubblesGroup) {
      return;
    }
    const country = getCountryById(currentCountryId);
    const b = country.index;
    const totalSteps = country.drink.steps.length;
    const top = 0.135 + (drinkHeight - 0.135) * drinkLevel;
    drinkLiquidGroup.visible = drinkLevel > 0.001;
    drinkLiquidTop.visible = !(b === 0 && currentStep === 1);
    drinkWaterMesh.visible = !drinkLiquidTop.visible;
    drinkLiquidGroup.scale.y = Math.max(0.001, top - 0.135);
    const sXZ = (drinkRadius * (0.9 + 0.1 * drinkLevel) - 0.017) / (drinkRadius - 0.017);
    drinkLiquidGroup.scale.x = drinkLiquidGroup.scale.z = sXZ;

    (drinkLiquidTop.material as THREE.ShaderMaterial).uniforms.k.value = currentStep;
    (drinkFoamMesh.material as THREE.ShaderMaterial).uniforms.k.value = currentStep;

    const iceStep = [99, 3, 3, 4, 4][b] ?? 99;
    drinkIceGroup.visible = currentStep >= iceStep;
    drinkIceGroup.position.y = top - 0.153;

    drinkGarnishGroup.visible = currentStep >= totalSteps;
    drinkGarnishGroup.position.y = top;

    drinkStixGroup.visible = b === 0 ? currentStep >= 3 : b === 3 && currentStep >= 5;
    drinkStixGroup.position.y = top;

    drinkFoamMesh.visible = drinkLevel > 0.001;
    drinkFoamMesh.position.y = top;
    drinkFoamMesh.scale.setScalar(2 * (drinkRadius * (0.9 + 0.1 * drinkLevel) - 0.017));

    drinkBubblesGroup.visible = b === 1 && currentStep >= 4;
    drinkBubblesGroup.scale.y = Math.max(0.01, top - 0.14);
    drinkBubblesGroup.position.y = 0.14;
  }

  function rebuildModel(): void {
    if (!scene) return;
    clearModel();
    const country = getCountryById(currentCountryId);
    modelRoot = new THREE.Group();
    scene.add(modelRoot);

    if (currentKind === 'drink') {
      elevAngle = 0.30;
      buildDrinkModel(modelRoot, country.index);
      const vols = country.drink.volumes;
      drinkTargetLevel = currentStep > 0 ? (vols[Math.min(currentStep - 1, vols.length - 1)] ?? 0.88) : 0;
      drinkLevel = drinkTargetLevel;
      updateDrinkFill();
    } else {
      elevAngle = 0.50;
      const partKeys = country.dish.steps
        .map((s) => s.partKey)
        .filter((k): k is DishPartKey => Boolean(k));
      buildDishModel(modelRoot, country.index, partKeys);
    }
  }

  function renderFrame(): void {
    if (!renderer || !scene || !camera || !modelRoot) return;

    if (autoSpin) {
      yawAngle += 0.0055;
    }

    if (currentKind === 'drink') {
      if (Math.abs(drinkTargetLevel - drinkLevel) > 0.0005) {
        drinkLevel += (drinkTargetLevel - drinkLevel) * 0.14;
        updateDrinkFill();
      }
      const b = getCountryById(currentCountryId).index;
      const dist = (b === 0 ? 5.65 : b === 3 ? 6.55 : 6.2) / Math.min(1, camera.aspect * 1.32);
      camera.position.set(0, dist * Math.sin(elevAngle), dist * Math.cos(elevAngle));
      camera.lookAt(0, 0, 0);
      modelRoot.rotation.y = yawAngle;
    } else {
      spread += ((exploded ? 1 : 0) - spread) * 0.18;
      const f = Math.max(4.85, 6.7 / camera.aspect) + spread * 1.35;
      camera.position.set(0, f * Math.sin(elevAngle), f * Math.cos(elevAngle));
      camera.lookAt(0, 0, 0);
      modelRoot.rotation.y = yawAngle;
      modelRoot.position.y = -dishHeight * 0.34 - spread * 1.15;
      if (dishAoMesh) dishAoMesh.visible = currentStep > 0;
      dishGroups.forEach((g, idx) => {
        const shown = idx < currentStep;
        g.visible = shown;
        if (shown && dishDropOffsets[idx] > 0.002) {
          dishDropOffsets[idx] *= 0.82;
        } else if (!shown) {
          dishDropOffsets[idx] = 0;
        }
        const baseY = (g.userData.base as number) ?? 0;
        g.position.y = baseY + dishDropOffsets[idx] + spread * ((idx + 1) * 2.35) / Math.max(1, dishGroups.length);
      });
    }

    renderer.render(scene, camera);
  }

  function startLoop(): void {
    if (rafId || !active || disposed) return;
    const tick = () => {
      if (!active || disposed) {
        rafId = 0;
        return;
      }
      renderFrame();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop(): void {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  return {
    element: container,
    setRecipe(kind, countryId, stepCount) {
      const changed = kind !== currentKind || countryId !== currentCountryId;
      currentKind = kind;
      currentCountryId = countryId;
      currentStep = stepCount;
      if (changed || !modelRoot) {
        autoSpin = true;
        rebuildModel();
      } else {
        this.setStep(stepCount);
      }
    },
    setStep(stepCount) {
      const prev = currentStep;
      currentStep = stepCount;
      if (currentKind === 'drink') {
        const vols = getCountryById(currentCountryId).drink.volumes;
        drinkTargetLevel = stepCount > 0 ? (vols[Math.min(stepCount - 1, vols.length - 1)] ?? 0.88) : 0;
        updateDrinkFill();
      } else {
        for (let i = prev; i < stepCount; i++) {
          if (i >= 0 && i < dishDropOffsets.length) {
            dishDropOffsets[i] = 1.15;
          }
        }
      }
    },
    setExploded(nextExploded) {
      exploded = nextExploded;
    },
    isExploded() {
      return exploded;
    },
    setActive(nextActive) {
      active = nextActive;
      if (active) {
        if (!modelRoot) rebuildModel();
        startLoop();
      } else {
        stopLoop();
      }
    },
    resize(width, height) {
      if (!renderer || !camera || width <= 0 || height <= 0) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    },
    dispose() {
      disposed = true;
      active = false;
      stopLoop();
      clearModel();
      tileCache.forEach((pair) => {
        pair?.[0].dispose();
        pair?.[1].dispose();
      });
      drinksAtlasTex?.dispose();
      amberTex?.dispose();
      renderer?.dispose();
      container.remove();
    },
  };
}
