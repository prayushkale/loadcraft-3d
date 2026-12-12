import * as THREE from 'three';

function isTextureLike(value: unknown): value is THREE.Texture {
  return (
    typeof value === 'object' &&
    value !== null &&
    'isTexture' in value &&
    (value as { isTexture?: unknown }).isTexture === true &&
    typeof (value as { dispose?: unknown }).dispose === 'function'
  );
}

const KNOWN_TEXTURE_SLOTS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
] as const;

export function disposeMaterial(material: THREE.Material): void {
  const seen = new Set<THREE.Texture>();
  const record = material as unknown as Record<string, unknown>;

  for (const key of KNOWN_TEXTURE_SLOTS) {
    const tex = record[key];
    if (isTextureLike(tex) && !seen.has(tex)) {
      seen.add(tex);
      tex.dispose();
    }
  }
  for (const value of Object.values(record)) {
    if (isTextureLike(value) && !seen.has(value)) {
      seen.add(value);
      value.dispose();
    }
  }
  material.dispose();
}

/**
 * Recursively disposes every geometry, material, texture, and per-object renderer state
 * owned by descendants of `group`, then clears `group`.
 * Any geometry or material included in `retainedGeometries` / `retainedMaterials` is spared.
 */
export function disposeSceneGroup(
  group: THREE.Group,
  retainedGeometries?: ReadonlySet<THREE.BufferGeometry>,
  retainedMaterials?: ReadonlySet<THREE.Material>,
): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const disposableObjects: THREE.Object3D[] = [];

  group.traverse((child) => {
    if (child === group) return;
    disposableObjects.push(child);

    const meshLike = child as THREE.Object3D & {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };

    if (meshLike.geometry && !retainedGeometries?.has(meshLike.geometry)) {
      geometries.add(meshLike.geometry);
    }

    if (meshLike.material) {
      const matList = Array.isArray(meshLike.material)
        ? meshLike.material
        : [meshLike.material];
      for (const mat of matList) {
        if (mat && !retainedMaterials?.has(mat)) {
          materials.add(mat);
        }
      }
    }
  });

  for (const geo of geometries) {
    geo.dispose();
  }
  for (const mat of materials) {
    disposeMaterial(mat);
  }
  for (const obj of disposableObjects) {
    if (typeof obj.dispose === 'function') {
      obj.dispose();
    }
  }

  group.clear();
}

export interface BadgeTextureOptions {
  background: string;
  textColor: string;
  borderColor?: string;
  accentColor?: string;
  fontSizePx?: number;
  paddingX?: number;
  paddingY?: number;
  width?: number;
  height?: number;
  fontWeight?: string;
}

function createCanvas2d(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

/**
 * Generates a crisp high-DPI canvas badge texture for 3D sprites and container sign plates.
 */
export function createBadgeTexture(
  text: string,
  options: BadgeTextureOptions,
): THREE.CanvasTexture | null {
  const fontSize = options.fontSizePx ?? 34;
  const weight = options.fontWeight ?? '700';
  const paddingX = options.paddingX ?? 24;
  const paddingY = options.paddingY ?? 14;

  // Estimate width cleanly before allocating final canvas
  const estWidth = options.width ?? Math.max(128, Math.ceil(text.length * fontSize * 0.64 + paddingX * 2));
  const height = options.height ?? Math.max(64, Math.ceil(fontSize * 1.45 + paddingY * 2));

  // Rasterise at 2× so labels stay crisp when magnified; draw in logical (1×) units via ctx.scale.
  const pair = createCanvas2d(estWidth * BADGE_SUPERSAMPLE, height * BADGE_SUPERSAMPLE);
  if (!pair) return null;
  const { canvas, ctx } = pair;
  ctx.scale(BADGE_SUPERSAMPLE, BADGE_SUPERSAMPLE);
  const logicalW = estWidth;
  const logicalH = height;

  const radius = Math.min(14, height * 0.22);
  ctx.clearRect(0, 0, logicalW, logicalH);

  // Rounded badge body
  ctx.beginPath();
  ctx.roundRect(3, 3, logicalW - 6, logicalH - 6, radius);
  ctx.fillStyle = options.background;
  ctx.fill();

  if (options.borderColor) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = options.borderColor;
    ctx.stroke();
  }

  if (options.accentColor) {
    ctx.fillStyle = options.accentColor;
    ctx.fillRect(6, 10, 8, logicalH - 20);
  }

  ctx.fillStyle = options.textColor;
  ctx.font = `${weight} ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, logicalW * 0.5 + (options.accentColor ? 4 : 0), logicalH * 0.52);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // three.js clamps anisotropy to the renderer's getMaxAnisotropy() at upload time.
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const BADGE_SUPERSAMPLE = 2;
/** Minimum on-screen label height (CSS px) so badges never collapse into smudges on small canvases. */
const MIN_LABEL_SCREEN_PX = 15;

const _labelWorldPos = new THREE.Vector3();
const _labelViewport = new THREE.Vector2();

/**
 * Perspective sprites shrink with distance; on small (mobile) canvases that makes them unreadable.
 * Before each draw, grow the sprite just enough to keep it >= MIN_LABEL_SCREEN_PX tall, otherwise
 * restore its authored world size. Sprites read scale from matrixWorld, so it is refreshed here.
 */
function enforceMinScreenHeight(sprite: THREE.Sprite, worldHeightM: number, aspect: number): void {
  sprite.onBeforeRender = (renderer, _scene, camera) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    renderer.getSize(_labelViewport);
    _labelWorldPos.setFromMatrixPosition(sprite.matrixWorld);
    const dist = _labelWorldPos.distanceTo(camera.position);
    if (!(dist > 0) || _labelViewport.y <= 0) return;
    const pxPerMetre =
      (_labelViewport.y * camera.zoom) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * dist);
    const screenPx = worldHeightM * pxPerMetre;
    const factor = screenPx > 0 && screenPx < MIN_LABEL_SCREEN_PX ? MIN_LABEL_SCREEN_PX / screenPx : 1;
    const h = worldHeightM * factor;
    if (Math.abs(sprite.scale.y - h) < 1e-6) return;
    sprite.scale.set(h * aspect, h, 1);
    sprite.updateMatrix();
    if (sprite.parent) {
      sprite.matrixWorld.multiplyMatrices(sprite.parent.matrixWorld, sprite.matrix);
    } else {
      sprite.matrixWorld.copy(sprite.matrix);
    }
  };
}

export function createLabelSprite(
  text: string,
  options: BadgeTextureOptions,
  worldHeightM: number,
): THREE.Sprite | null {
  const texture = createBadgeTexture(text, options);
  if (!texture) return null;
  const img = texture.image as { width?: number; height?: number } | undefined;
  const aspect = img && img.width && img.height ? img.width / img.height : 2.5;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(worldHeightM * aspect, worldHeightM, 1);
  enforceMinScreenHeight(sprite, worldHeightM, aspect);
  return sprite;
}

/**
 * Generates a crisp repeating diagonal red/slate hazard-stripe texture for container obstacle zones.
 */
export function createHazardStripeTexture(): THREE.CanvasTexture | null {
  const size = 128;
  const pair = createCanvas2d(size, size);
  if (!pair) return null;
  const { canvas, ctx } = pair;

  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 22;
  for (let offset = -size; offset <= size * 2; offset += 48) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + size, size);
    ctx.stroke();
  }

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 14;
  for (let offset = -size + 24; offset <= size * 2; offset += 48) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + size, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Subtle brushed deck plank texture so the container floor looks engineered rather than flat plastic.
 */
export function createFloorDeckTexture(
  baseHex: string,
  seamHex: string,
): THREE.CanvasTexture | null {
  const size = 256;
  const pair = createCanvas2d(size, size);
  if (!pair) return null;
  const { canvas, ctx } = pair;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle longitudinal plank seams
  const plankCount = 8;
  const plankH = size / plankCount;
  ctx.strokeStyle = seamHex;
  ctx.lineWidth = 2;
  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();

    // Very subtle alternating shade variation per plank
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.025)';
    ctx.fillRect(0, y + 1, size, plankH - 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Crisp vertical corrugated steel wall texture (matching real ISO shipping containers
 * and closed freight truck bodies in the EasyCargo reference).
 */
export function createCorrugatedWallTexture(
  baseHex = '#dde3ea',
  ridgeLightHex = '#f1f5f9',
  grooveDarkHex = '#94a3b8',
): THREE.CanvasTexture | null {
  const w = 256;
  const h = 128;
  const pair = createCanvas2d(w, h);
  if (!pair) return null;
  const { canvas, ctx } = pair;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, w, h);

  const ribs = 16;
  const ribW = w / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * ribW;
    // Raised rib highlight
    ctx.fillStyle = ridgeLightHex;
    ctx.fillRect(x, 0, ribW * 0.36, h);
    // Angled shadow groove
    ctx.fillStyle = grooveDarkHex;
    ctx.fillRect(x + ribW * 0.44, 0, ribW * 0.24, h);
  }

  // Subtle horizontal structural weld seam along top & bottom border
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.fillRect(0, 0, w, 5);
  ctx.fillRect(0, h - 5, w, 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
