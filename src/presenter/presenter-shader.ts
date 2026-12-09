import {
  CanvasTexture,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  type VideoTexture,
} from 'three';

const KEY_R = 0.0648;
const KEY_G = 0.9578;
const KEY_B = 0.0298;
const SIMILARITY = 0.16;
const SMOOTHNESS = 0.14;

function toCbCr(r: number, g: number, b: number): [number, number] {
  return [
    -0.168736 * r - 0.331264 * g + 0.5 * b,
    0.5 * r - 0.418688 * g - 0.081312 * b,
  ];
}

const [KEY_CB, KEY_CR] = toCbCr(KEY_R, KEY_G, KEY_B);

/**
 * Evaluates the exact same YCbCr chroma-key alpha on CPU (0..255 RGB)
 * so pointer hit-testing only triggers on the presenter's actual silhouette.
 */
export function computeChromaAlpha(r255: number, g255: number, b255: number): number {
  const [cb, cr] = toCbCr(r255 / 255, g255 / 255, b255 / 255);
  const dist = Math.hypot(cb - KEY_CB, cr - KEY_CR);
  const t = Math.max(0, Math.min(1, (dist - SIMILARITY) / SMOOTHNESS));
  return t * t * (3 - 2 * t);
}

function createFloorShadowTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(6, 14, 32, 0.42)');
    grad.addColorStop(0.55, 'rgba(6, 14, 32, 0.18)');
    grad.addColorStop(1, 'rgba(6, 14, 32, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  return texture;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uKeyColor;
  uniform float uSimilarity;
  uniform float uSmoothness;
  varying vec2 vUv;

  vec2 rgbToCbCr(vec3 c) {
    return vec2(
      -0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b,
       0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b
    );
  }

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    float dist = distance(rgbToCbCr(tex.rgb), rgbToCbCr(uKeyColor));
    float alpha = smoothstep(uSimilarity, uSimilarity + uSmoothness, dist);
    if (alpha < 0.004) discard;

    vec3 col = tex.rgb;
    float rbMax = max(col.r, col.b);
    float spill = max(0.0, col.g - rbMax);
    float despillMask = 1.0 - smoothstep(uSimilarity, uSimilarity + uSmoothness * 2.4, dist);
    col.g -= spill * despillMask * 0.9;
    col.rb += spill * despillMask * 0.18;

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
  }
`;

export function createPresenterModel(videoTexture: VideoTexture, width: number, height: number) {
  const group = new Group();

  const shadowTex = createFloorShadowTexture();
  const shadowGeo = new PlaneGeometry(width * 0.68, width * 0.32);
  const shadowMat = new MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
  });
  const shadowMesh = new Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.004;
  shadowMesh.renderOrder = 0;

  const planeGeo = new PlaneGeometry(width, height);
  const chromaMat = new ShaderMaterial({
    uniforms: {
      uMap: { value: videoTexture },
      uKeyColor: { value: new Vector3(KEY_R, KEY_G, KEY_B) },
      uSimilarity: { value: SIMILARITY },
      uSmoothness: { value: SMOOTHNESS },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
  });

  const videoMesh = new Mesh(planeGeo, chromaMat);
  videoMesh.position.y = height * 0.5;
  videoMesh.renderOrder = 1;

  group.add(shadowMesh, videoMesh);

  return {
    group,
    videoMesh,
    dispose() {
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      planeGeo.dispose();
      chromaMat.dispose();
    },
  };
}
