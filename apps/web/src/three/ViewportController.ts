import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type {
  ColorMode,
  ContainerLoadResult,
  ContainerSpec,
  GhostPreview,
  PlacedItem,
  ReportSnapshotBundle,
} from '@loadcraft/engine';
import { CargoMeshLayer, PICK_LAYER } from './cargoMeshes';
import {
  applyContainerTheme,
  buildContainerGroup,
  createSharedUnitGeometries,
  disposeSharedUnitGeometries,
  type ContainerThemeHandles,
  type SharedUnitGeometries,
} from './containerMesh';
import {
  MM_TO_M,
  computeCameraPresetPose,
  selectStepMilestones,
} from './geometryMath';
import { BLUEPRINT_THEME, DARK_STUDIO_THEME } from './palette';
import { disposeSceneGroup } from './sceneUtils';

export type CameraPreset = 'iso' | 'side' | 'top' | 'door' | 'bulkhead';

export interface ViewportCallbacks {
  onSelectInstance: (id: string | null) => void;
  onHoverInstance: (
    item: PlacedItem | null,
    screenPos: { x: number; y: number } | null,
  ) => void;
}

export interface ViewportPlanOptions {
  visibleCount: number;
  colorMode: ColorMode;
  xrayMode: boolean;
  selectedInstanceId: string | null;
  previewGhost?: GhostPreview | null;
}

export class WebGLUnavailableError extends Error {
  readonly code = 'WEBGL_UNAVAILABLE';

  constructor(message = 'WebGL rendering context is unavailable in this browser or environment.', cause?: unknown) {
    super(message);
    this.name = 'WebGLUnavailableError';
    if (cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = cause;
    }
  }
}

const DEFAULT_FOV_DEG = 40;
const SNAPSHOT_WIDTH = 1200;
const SNAPSHOT_HEIGHT = 750;
// The white blueprint background is opaque, so lossy JPEG is safe and ~35× smaller than PNG in the PDF.
const SNAPSHOT_MIME = 'image/jpeg';
const SNAPSHOT_JPEG_QUALITY = 0.85;
const CAMERA_TWEEN_SEC = 0.35;
const CLICK_DRAG_THRESHOLD_PX = 5;

function computeContainerDimsKey(spec: ContainerSpec): string {
  return `${spec.lengthMm}|${spec.widthMm}|${spec.heightMm}`;
}

function computeContainerKey(load: ContainerLoadResult): string {
  const c = load.container;
  const obsKey = c.obstacles
    .map((o) => `${o.id}:${o.label}:${o.x},${o.y},${o.z},${o.dx},${o.dy},${o.dz}`)
    .join(';');
  const a = load.axleLoad;
  const cog = load.cog;
  return [
    c.id,
    c.lengthMm,
    c.widthMm,
    c.heightMm,
    c.doorWidthMm,
    c.doorHeightMm,
    c.chimneyGapMm,
    c.wallMarginMm,
    c.axleSpec.frontAxleXMm,
    c.axleSpec.rearAxleXMm,
    obsKey,
    load.placed.length > 0 ? 1 : 0,
    a.status,
    a.frontOverloaded ? 1 : 0,
    a.rearOverloaded ? 1 : 0,
    Math.round(a.frontUtilizationPct * 10),
    Math.round(a.rearUtilizationPct * 10),
    Math.round(cog.xMm * 10),
    Math.round(cog.yMm * 10),
    Math.round(cog.zMm * 10),
    cog.isBalanced ? 1 : 0,
    Math.round(cog.longitudinalPct * 10),
  ].join('|');
}

function computeCargoTopologyKey(placed: readonly PlacedItem[]): string {
  if (placed.length === 0) return 'empty';
  let h1 = 2166136261 >>> 0;
  let h2 = 33554467 >>> 0;

  const mixInt = (n: number): void => {
    const v = Math.round(n * 100) | 0;
    h1 = Math.imul(h1 ^ v, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ (v + 0x9e3779b9), 2246822519) >>> 0;
  };
  const mixStr = (s: string): void => {
    for (let i = 0; i < s.length; i++) {
      const ch = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 16777619) >>> 0;
      h2 = Math.imul(h2 ^ (ch + i), 2246822519) >>> 0;
    }
  };

  mixInt(placed.length);
  for (let i = 0; i < placed.length; i++) {
    const p = placed[i]!;
    mixStr(p.instanceId);
    mixStr(p.sku);
    mixStr(p.shape);
    mixStr(p.color);
    mixStr(p.rotation);
    mixInt(p.stopNumber);
    mixInt(p.weightKg);
    mixInt(p.x);
    mixInt(p.y);
    mixInt(p.z);
    mixInt(p.dx);
    mixInt(p.dy);
    mixInt(p.dz);
    mixInt(p.tiltAngleDeg ?? 0);
    mixInt(p.rimDiameterMm ?? 0);
    mixInt(p.stepIndex);
  }
  return `${placed.length}:${h1.toString(16)}:${h2.toString(16)}`;
}

export class ViewportController {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: ViewportCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly timer: THREE.Timer;
  private readonly shared: SharedUnitGeometries;
  private readonly cargoLayer: CargoMeshLayer;

  private readonly containerRoot = new THREE.Group();
  private readonly studioGroup = new THREE.Group();
  private readonly studioGrid: THREE.GridHelper;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private containerThemeHandles: ContainerThemeHandles | null = null;

  // Preallocated scratch objects — zero per-frame allocations inside animate()
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly tweenStartPos = new THREE.Vector3();
  private readonly tweenEndPos = new THREE.Vector3();
  private readonly tweenStartTarget = new THREE.Vector3();
  private readonly tweenEndTarget = new THREE.Vector3();
  private tweenActive = false;
  private tweenElapsed = 0;

  private resizeObserver: ResizeObserver | null = null;
  private disposed = false;
  private blueprintMode = false;
  private hasFramedOnce = false;

  private lastContainerLoad: ContainerLoadResult | null = null;
  private lastOptions: ViewportPlanOptions | null = null;
  private lastContainerKey = '';
  private lastDimsKey = '';
  private lastCargoKey = '';
  private lastSelectedInstanceId: string | null = null;
  private hoveredItem: PlacedItem | null = null;

  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerDownButton = -1;

  constructor(canvas: HTMLCanvasElement, callbacks: ViewportCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      if (!renderer.getContext()) {
        renderer.dispose();
        throw new WebGLUnavailableError('Unable to acquire a WebGL rendering context.');
      }
    } catch (err: unknown) {
      if (err instanceof WebGLUnavailableError) {
        throw err;
      }
      throw new WebGLUnavailableError(
        'WebGL is unavailable or disabled on this device.',
        err,
      );
    }

    this.renderer = renderer;
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    this.renderer.setPixelRatio(dpr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(DARK_STUDIO_THEME.backgroundHex);

    const { width, height } = this.measureCanvasSize();
    this.renderer.setSize(width, height, false);

    this.camera = new THREE.PerspectiveCamera(
      DEFAULT_FOV_DEG,
      width / Math.max(1, height),
      0.05,
      300,
    );
    this.camera.position.set(12, 8, 12);

    // Studio warehouse lighting: Hemisphere + Key (PCF shadows) + Rim
    this.hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffffff, 1.85);
    this.keyLight.position.set(14, 18, 14);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.bias = -0.0003;
    this.keyLight.shadow.normalBias = 0.02;
    this.keyLight.shadow.radius = 2;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.72);
    this.rimLight.position.set(-10, 12, -12);
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    // Subtle dark-studio engineering reference grid below chassis (hidden during blueprint snapshots)
    this.studioGrid = new THREE.GridHelper(64, 64, 0x334155, 0x1e293b);
    this.studioGrid.position.set(6, -0.52, 1.2);
    const gridMaterials = Array.isArray(this.studioGrid.material)
      ? this.studioGrid.material
      : [this.studioGrid.material];
    for (const gm of gridMaterials) {
      gm.transparent = true;
      gm.opacity = 0.42;
    }
    this.studioGroup.name = 'studio-environment';
    this.studioGroup.add(this.studioGrid);
    this.scene.add(this.studioGroup);

    this.shared = createSharedUnitGeometries();
    this.containerRoot.name = 'container-root';
    this.scene.add(this.containerRoot);

    this.cargoLayer = new CargoMeshLayer(this.shared);
    this.scene.add(this.cargoLayer.cargoGroup);
    this.scene.add(this.cargoLayer.overlayGroup);

    // Damped OrbitControls
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 80;
    this.controls.maxPolarAngle = Math.PI * 0.62;
    this.controls.target.set(6, 1.3, 1.2);
    this.controls.addEventListener('start', this.handleControlsStart);
    this.controls.update(0);

    // Raycaster configured strictly on PICK_LAYER
    this.raycaster.layers.set(PICK_LAYER);

    // Three.js r186+ Timer (never deprecated THREE.Clock)
    this.timer = new THREE.Timer();
    if (typeof document !== 'undefined') {
      this.timer.connect(document);
    }

    // Bind resize & pointer listeners
    const resizeTarget = this.canvas.parentElement ?? this.canvas;
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(resizeTarget);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this.handleResize);
    }

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointerleave', this.handlePointerLeave);

    // Start Three.js managed animation loop (never raw requestAnimationFrame)
    this.renderer.setAnimationLoop(this.animate);
  }

  private measureCanvasSize(): { width: number; height: number } {
    const parent = this.canvas.parentElement;
    const rect = parent?.getBoundingClientRect() ?? this.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || this.canvas.clientWidth || 800));
    const height = Math.max(1, Math.round(rect.height || this.canvas.clientHeight || 500));
    return { width, height };
  }

  private fitLightingToContainer(container: ContainerSpec): void {
    const L = Math.max(1, container.lengthMm * MM_TO_M);
    const W = Math.max(1, container.widthMm * MM_TO_M);
    const H = Math.max(1, container.heightMm * MM_TO_M);
    const cx = L * 0.5;
    const cy = H * 0.5;
    const cz = W * 0.5;
    const maxSpan = Math.max(L, W, H);

    this.keyLight.target.position.set(cx, cy, cz);
    this.keyLight.target.updateMatrixWorld();
    this.keyLight.position.set(cx + maxSpan * 0.65, H + maxSpan * 1.15, cz + maxSpan * 0.85);

    // Fit directional shadow frustum tightly around the container for crisp PCF shadows
    const shadowHalf = maxSpan * 0.85;
    const shadowCam = this.keyLight.shadow.camera;
    shadowCam.left = -shadowHalf;
    shadowCam.right = shadowHalf;
    shadowCam.top = shadowHalf;
    shadowCam.bottom = -shadowHalf;
    shadowCam.near = 0.5;
    shadowCam.far = maxSpan * 4.5;
    shadowCam.updateProjectionMatrix();

    this.rimLight.target.position.set(cx, cy, cz);
    this.rimLight.target.updateMatrixWorld();
    this.rimLight.position.set(cx - maxSpan * 0.75, H + maxSpan * 0.7, cz - maxSpan * 0.9);

    const wheelR = Math.max(0.11, Math.min(0.18, H * 0.08));
    this.studioGrid.position.set(cx, -(0.048 + wheelR * 2 + 0.04), cz);

    this.controls.minDistance = Math.max(0.6, Math.min(W, H) * 0.55);
    this.controls.maxDistance = Math.max(20, maxSpan * 5.2);
  }

  private applyBlueprintTheme(blueprintMode: boolean): void {
    this.blueprintMode = blueprintMode;
    const theme = blueprintMode ? BLUEPRINT_THEME : DARK_STUDIO_THEME;
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.set(theme.backgroundHex);
    } else {
      this.scene.background = new THREE.Color(theme.backgroundHex);
    }
    this.studioGrid.visible = !blueprintMode;
    this.hemiLight.intensity = blueprintMode ? 1.12 : 0.95;
    this.keyLight.intensity = blueprintMode ? 1.65 : 1.85;
    if (this.containerThemeHandles) {
      applyContainerTheme(this.containerThemeHandles, blueprintMode);
    }
    this.cargoLayer.applyBlueprintMode(blueprintMode);
  }

  setPlan(containerLoad: ContainerLoadResult | null, options: ViewportPlanOptions): void {
    if (this.disposed) return;

    this.lastContainerLoad = containerLoad;
    this.lastOptions = { ...options };

    if (!containerLoad) {
      if (this.lastContainerKey !== '') {
        disposeSceneGroup(this.containerRoot, this.shared.all);
        this.containerThemeHandles = null;
        this.lastContainerKey = '';
      }
      if (this.lastCargoKey !== '') {
        this.cargoLayer.rebuildCargo([], options.colorMode, options.xrayMode, this.blueprintMode, 0);
        this.lastCargoKey = '';
      }
      this.clearHoverState();
      this.cargoLayer.applySelection(null);
      this.cargoLayer.applyPreviewGhost(null);
      this.renderer.shadowMap.needsUpdate = true;
      return;
    }

    let shadowDirty = false;

    // 1. Rebuild container shell ONLY if dimensions / obstacles / axles / CoG changed
    const nextContainerKey = computeContainerKey(containerLoad);
    if (nextContainerKey !== this.lastContainerKey) {
      disposeSceneGroup(this.containerRoot, this.shared.all);
      const built = buildContainerGroup(
        containerLoad.container,
        containerLoad.cog,
        containerLoad.axleLoad,
        containerLoad.placed.length > 0,
        this.blueprintMode,
        this.shared,
      );
      this.containerRoot.add(built.group);
      this.containerThemeHandles = built.themeHandles;
      this.fitLightingToContainer(containerLoad.container);
      this.lastContainerKey = nextContainerKey;
      shadowDirty = true;
    }

    // Auto-frame iso camera on initial load or when vehicle physical dimensions change
    const nextDimsKey = computeContainerDimsKey(containerLoad.container);
    if (!this.hasFramedOnce || nextDimsKey !== this.lastDimsKey) {
      this.applyCameraPresetInternal(containerLoad.container, 'iso', false, DEFAULT_FOV_DEG);
      this.hasFramedOnce = true;
      this.lastDimsKey = nextDimsKey;
    }

    // 2. Rebuild cargo meshes ONLY when placement topology changed; otherwise update in-place!
    const nextCargoKey = computeCargoTopologyKey(containerLoad.placed);
    if (nextCargoKey !== this.lastCargoKey) {
      this.cargoLayer.rebuildCargo(
        containerLoad.placed,
        options.colorMode,
        options.xrayMode,
        this.blueprintMode,
        options.visibleCount,
      );
      this.lastCargoKey = nextCargoKey;
      this.clearHoverState();
      shadowDirty = true;
    } else {
      if (options.colorMode !== this.cargoLayer.getCurrentColorMode()) {
        this.cargoLayer.applyColorMode(options.colorMode);
      }
      if (options.xrayMode !== this.cargoLayer.getCurrentXrayMode()) {
        this.cargoLayer.applyXrayMode(options.xrayMode);
      }
      this.cargoLayer.applyVisibleCount(options.visibleCount);
      shadowDirty = true;
    }

    // 3. Selection, hover consistency, and manual-edit preview ghost
    this.lastSelectedInstanceId = options.selectedInstanceId;
    this.cargoLayer.applySelection(options.selectedInstanceId);
    this.cargoLayer.applyHover(this.hoveredItem, options.selectedInstanceId);
    this.cargoLayer.applyPreviewGhost(options.previewGhost ?? null);

    if (shadowDirty) {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  private applyCameraPresetInternal(
    container: ContainerSpec,
    preset: CameraPreset,
    animate: boolean,
    fovDeg = DEFAULT_FOV_DEG,
  ): void {
    const pose = computeCameraPresetPose(container, preset, this.camera.aspect, fovDeg);
    if (!animate) {
      this.tweenActive = false;
      this.camera.fov = fovDeg;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(pose.position.x, pose.position.y, pose.position.z);
      this.controls.target.set(pose.target.x, pose.target.y, pose.target.z);
      this.controls.update(0);
      return;
    }

    this.tweenStartPos.copy(this.camera.position);
    this.tweenEndPos.set(pose.position.x, pose.position.y, pose.position.z);
    this.tweenStartTarget.copy(this.controls.target);
    this.tweenEndTarget.set(pose.target.x, pose.target.y, pose.target.z);
    this.tweenElapsed = 0;
    this.tweenActive = true;
  }

  setCameraPreset(preset: CameraPreset): void {
    if (this.disposed || !this.lastContainerLoad) return;
    this.applyCameraPresetInternal(this.lastContainerLoad.container, preset, true, DEFAULT_FOV_DEG);
  }

  /**
   * Temporarily switches to a crisp white blueprint studio at 1200×750, renders high-resolution
   * Isometric, Side elevation, Top plan, and up to 6 progressive loading step JPEG data URLs,
   * and restores the exact live camera pose, background, size, and step visibility immediately.
   */
  captureReportSnapshots(containerLoad: ContainerLoadResult): ReportSnapshotBundle {
    if (this.disposed) {
      return { iso: '', side: '', top: '', stepSnapshots: [] };
    }

    const prevLoad = this.lastContainerLoad;
    const prevOptions = this.lastOptions ? { ...this.lastOptions } : null;
    const prevPos = this.camera.position.clone();
    const prevQuat = this.camera.quaternion.clone();
    const prevFov = this.camera.fov;
    const prevAspect = this.camera.aspect;
    const prevTarget = this.controls.target.clone();
    const prevBg =
      this.scene.background instanceof THREE.Color
        ? this.scene.background.clone()
        : new THREE.Color(DARK_STUDIO_THEME.backgroundHex);
    const prevPixelRatio = this.renderer.getPixelRatio();
    const prevSize = new THREE.Vector2();
    this.renderer.getSize(prevSize);
    const prevBlueprint = this.blueprintMode;
    const prevTweenActive = this.tweenActive;

    const switchedLoad = prevLoad !== containerLoad;

    try {
      this.tweenActive = false;

      const maxStep = Math.max(
        containerLoad.placed.length,
        containerLoad.placed.reduce((m, p) => Math.max(m, p.stepIndex), 0),
      );

      if (switchedLoad) {
        this.setPlan(containerLoad, {
          visibleCount: maxStep,
          colorMode: prevOptions?.colorMode ?? 'sku',
          xrayMode: false,
          selectedInstanceId: null,
          previewGhost: null,
        });
      } else {
        if (this.cargoLayer.getCurrentXrayMode()) {
          this.cargoLayer.applyXrayMode(false);
        }
        this.cargoLayer.applyVisibleCount(maxStep);
      }

      this.cargoLayer.setOverlaysVisible(false);
      this.applyBlueprintTheme(true);

      this.renderer.setPixelRatio(1);
      this.renderer.setSize(SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT, false);
      const snapshotAspect = SNAPSHOT_WIDTH / SNAPSHOT_HEIGHT;
      this.camera.aspect = snapshotAspect;

      const capturePose = (preset: CameraPreset, fovDeg: number): string => {
        this.camera.fov = fovDeg;
        this.camera.updateProjectionMatrix();
        const pose = computeCameraPresetPose(
          containerLoad.container,
          preset,
          snapshotAspect,
          fovDeg,
          0.8,
        );
        this.camera.position.set(pose.position.x, pose.position.y, pose.position.z);
        this.camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
        this.camera.updateMatrixWorld(true);
        this.renderer.shadowMap.needsUpdate = true;
        this.renderer.render(this.scene, this.camera);
        return this.canvas.toDataURL(SNAPSHOT_MIME, SNAPSHOT_JPEG_QUALITY);
      };

      const iso = capturePose('iso', 38);
      const side = capturePose('side', 22);
      const top = capturePose('top', 22);

      // Progressive step-by-step diagrams from crisp Isometric view
      const milestones = selectStepMilestones(containerLoad, 6);
      const stepSnapshots: ReportSnapshotBundle['stepSnapshots'] = [];

      if (milestones.length > 0) {
        this.camera.fov = 38;
        this.camera.updateProjectionMatrix();
        const isoPose = computeCameraPresetPose(
          containerLoad.container,
          'iso',
          snapshotAspect,
          38,
          0.8,
        );
        this.camera.position.set(isoPose.position.x, isoPose.position.y, isoPose.position.z);
        this.camera.lookAt(isoPose.target.x, isoPose.target.y, isoPose.target.z);
        this.camera.updateMatrixWorld(true);

        for (const ms of milestones) {
          this.cargoLayer.applyVisibleCount(ms.visibleStepIndex);
          this.renderer.shadowMap.needsUpdate = true;
          this.renderer.render(this.scene, this.camera);
          stepSnapshots.push({
            stepLabel: ms.stepLabel,
            placedCount: ms.placedCount,
            dataUrl: this.canvas.toDataURL(SNAPSHOT_MIME, SNAPSHOT_JPEG_QUALITY),
          });
        }
      }

      return { iso, side, top, stepSnapshots };
    } finally {
      this.applyBlueprintTheme(prevBlueprint);
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(prevBg);
      } else {
        this.scene.background = prevBg;
      }
      this.cargoLayer.setOverlaysVisible(true);

      if (switchedLoad) {
        if (prevOptions) {
          this.setPlan(prevLoad, prevOptions);
        } else if (!prevLoad) {
          this.setPlan(null, {
            visibleCount: 0,
            colorMode: 'sku',
            xrayMode: false,
            selectedInstanceId: null,
            previewGhost: null,
          });
        }
      } else if (prevOptions) {
        if (prevOptions.xrayMode !== this.cargoLayer.getCurrentXrayMode()) {
          this.cargoLayer.applyXrayMode(prevOptions.xrayMode);
        }
        this.cargoLayer.applyVisibleCount(prevOptions.visibleCount);
        this.cargoLayer.applySelection(prevOptions.selectedInstanceId);
        this.cargoLayer.applyHover(this.hoveredItem, prevOptions.selectedInstanceId);
        this.cargoLayer.applyPreviewGhost(prevOptions.previewGhost ?? null);
      }

      this.renderer.setPixelRatio(prevPixelRatio);
      this.renderer.setSize(Math.max(1, prevSize.x), Math.max(1, prevSize.y), false);
      this.camera.fov = prevFov;
      this.camera.aspect = prevAspect;
      this.camera.position.copy(prevPos);
      this.camera.quaternion.copy(prevQuat);
      this.camera.updateProjectionMatrix();
      this.controls.target.copy(prevTarget);
      this.controls.update(0);
      this.tweenActive = prevTweenActive;
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.render(this.scene, this.camera);
    }
  }

  getMemoryStats(): { geometries: number; textures: number; calls: number } {
    return {
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      calls: this.renderer.info.render.calls,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    this.renderer.setAnimationLoop(null);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this.handleResize);
    }

    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);

    this.controls.removeEventListener('start', this.handleControlsStart);
    this.controls.dispose();
    this.timer.dispose();

    disposeSceneGroup(this.containerRoot, this.shared.all);
    this.cargoLayer.dispose();
    disposeSceneGroup(this.studioGroup, this.shared.all);
    disposeSharedUnitGeometries(this.shared);

    this.renderer.dispose();
    this.renderer.forceContextLoss();

    this.containerThemeHandles = null;
    this.lastContainerLoad = null;
    this.lastOptions = null;
    this.hoveredItem = null;
  }

  private readonly animate = (): void => {
    if (this.disposed) return;

    this.timer.update();
    const delta = Math.min(this.timer.getDelta(), 0.1);

    if (this.tweenActive) {
      this.tweenElapsed += delta;
      const t = Math.min(1, this.tweenElapsed / CAMERA_TWEEN_SEC);
      // Cubic ease-out
      const ease = 1 - (1 - t) * (1 - t) * (1 - t);
      this.camera.position.lerpVectors(this.tweenStartPos, this.tweenEndPos, ease);
      this.controls.target.lerpVectors(this.tweenStartTarget, this.tweenEndTarget, ease);
      if (t >= 1) {
        this.tweenActive = false;
      }
    }

    this.controls.update(delta);
    this.renderer.render(this.scene, this.camera);
  };

  private readonly handleControlsStart = (): void => {
    this.tweenActive = false;
  };

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const { width, height } = this.measureCanvasSize();
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  };

  private pickItemAtEvent(event: PointerEvent): {
    item: PlacedItem | null;
    screenPos: { x: number; y: number };
  } {
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (rect.width <= 0 || rect.height <= 0) {
      return { item: null, screenPos: { x, y } };
    }

    this.pointerNdc.set((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const pickables = this.cargoLayer.getPickables();
    if (pickables.length === 0) {
      return { item: null, screenPos: { x, y } };
    }

    const hits = this.raycaster.intersectObjects(pickables as THREE.Object3D[], false);
    for (let i = 0; i < hits.length; i++) {
      const resolved = this.cargoLayer.resolveRaycastHit(hits[i]!);
      if (resolved) {
        return { item: resolved, screenPos: { x, y } };
      }
    }
    return { item: null, screenPos: { x, y } };
  }

  private clearHoverState(): void {
    if (this.hoveredItem !== null) {
      this.hoveredItem = null;
      this.cargoLayer.applyHover(null, this.lastSelectedInstanceId);
      this.canvas.style.cursor = 'grab';
      this.callbacks.onHoverInstance(null, null);
    }
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    this.pointerDownX = event.clientX;
    this.pointerDownY = event.clientY;
    this.pointerDownButton = event.button;
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (this.disposed) return;
    if (event.buttons !== 0) {
      this.canvas.style.cursor = 'grabbing';
      return;
    }

    const { item, screenPos } = this.pickItemAtEvent(event);
    if (item) {
      this.hoveredItem = item;
      this.cargoLayer.applyHover(item, this.lastSelectedInstanceId);
      this.canvas.style.cursor = 'pointer';
      this.callbacks.onHoverInstance(item, screenPos);
    } else if (this.hoveredItem !== null) {
      this.clearHoverState();
    } else {
      this.canvas.style.cursor = 'grab';
    }
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (this.disposed) return;
    if (this.pointerDownButton !== 0 || event.button !== 0) {
      this.pointerDownButton = -1;
      return;
    }
    this.pointerDownButton = -1;

    const dragDistance = Math.hypot(
      event.clientX - this.pointerDownX,
      event.clientY - this.pointerDownY,
    );
    if (dragDistance > CLICK_DRAG_THRESHOLD_PX) {
      return;
    }

    const { item } = this.pickItemAtEvent(event);
    this.callbacks.onSelectInstance(item ? item.instanceId : null);
  };

  private readonly handlePointerLeave = (): void => {
    if (this.disposed) return;
    this.clearHoverState();
  };
}
