import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  computeDetailedAxleLoads,
  type ColorMode,
  type ContainerLoadResult,
  type ContainerSpec,
  type DisplayWeightUnit,
  type GhostPreview,
  type PlacedItem,
  type ReportSnapshotBundle,
} from '@loadcraft/engine';
import { CargoMeshLayer, PICK_LAYER } from './cargoMeshes';
import { buildChassisAndWheelsGroup } from './chassisAndWheels';
import {
  applyContainerTheme,
  buildContainerGroup,
  createSharedUnitGeometries,
  disposeSharedUnitGeometries,
  type ContainerBodyStyle,
  type ContainerThemeHandles,
  type SharedUnitGeometries,
} from './containerMesh';
import {
  MM_TO_M,
  computeCameraPresetPose,
  selectStepMilestones,
  type CameraFramePadding,
} from './geometryMath';
import { BLUEPRINT_THEME, DARK_STUDIO_THEME, DAYLIGHT_BAY_THEME } from './palette';
import { disposeSceneGroup } from './sceneUtils';
import { buildTireLoadOverlay, type TireLoadViewMode } from './tireLoadOverlay';
import { resolveVehicle3DProfile, type Vehicle3DProfile } from './vehicleCatalog3d';
import {
  buildProceduralCabFallback,
  collectCachedVehicleResources,
  getCachedCabGlbSync,
  loadCabGlbTemplate,
  mountNormalizedCabGlb,
} from './vehicleLoader';

export type CameraPreset = 'iso' | 'side' | 'top' | 'door' | 'bulkhead' | 'rear_balance';
export type StudioThemeMode = 'daylight' | 'night';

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
  tireLoadMode?: TireLoadViewMode;
  mountIsoOnTrailer?: boolean;
  bodyStyle?: ContainerBodyStyle;
  themeMode?: StudioThemeMode;
  weightUnit?: DisplayWeightUnit;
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

const DEFAULT_FOV_DEG = 38;
const SNAPSHOT_WIDTH = 1200;
const SNAPSHOT_HEIGHT = 750;
const SNAPSHOT_MIME = 'image/jpeg';
const SNAPSHOT_JPEG_QUALITY = 0.86;
const CAMERA_TWEEN_SEC = 0.35;
const CLICK_DRAG_THRESHOLD_PX = 5;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function computeContainerDimsKey(spec: ContainerSpec, mountIsoOnTrailer: boolean): string {
  return `${spec.id}|${spec.lengthMm}|${spec.widthMm}|${spec.heightMm}|${mountIsoOnTrailer ? 1 : 0}`;
}

function computeContainerKey(
  load: ContainerLoadResult,
  bodyStyle: ContainerBodyStyle,
  mountIsoOnTrailer: boolean,
  tireLoadMode: TireLoadViewMode,
  weightUnit: DisplayWeightUnit,
  themeMode: StudioThemeMode,
): string {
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
    bodyStyle,
    mountIsoOnTrailer ? 1 : 0,
    tireLoadMode,
    weightUnit,
    themeMode,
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
  private readonly envRenderTarget: THREE.WebGLRenderTarget | null;

  private readonly containerRoot = new THREE.Group();
  private readonly vehicleCabRoot = new THREE.Group();
  private readonly chassisRoot = new THREE.Group();
  private readonly tireLoadRoot = new THREE.Group();
  private readonly studioGroup = new THREE.Group();
  private readonly studioGrid: THREE.GridHelper;
  private readonly shadowFloor: THREE.Mesh;
  private readonly shadowFloorMat: THREE.ShadowMaterial;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private containerThemeHandles: ContainerThemeHandles | null = null;
  private pulseTargets: THREE.Object3D[] = [];
  private pulseClockSec = 0;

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
  private themeMode: StudioThemeMode = 'daylight';
  private hasFramedOnce = false;
  private activeCabRequestId = 0;
  private currentProfile: Vehicle3DProfile | null = null;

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
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(DAYLIGHT_BAY_THEME.backgroundHex);

    // Subtle studio IBL environment so painted truck cabs & corrugated steel look tactile
    let envRt: THREE.WebGLRenderTarget | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      envRt = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = envRt.texture;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      envRt = null;
    }
    this.envRenderTarget = envRt;

    const { width, height } = this.measureCanvasSize();
    this.renderer.setSize(width, height, false);

    this.camera = new THREE.PerspectiveCamera(
      DEFAULT_FOV_DEG,
      width / Math.max(1, height),
      0.05,
      320,
    );
    this.camera.position.set(12, 8, 12);

    // Architectural Daylight Bay lighting: crisp sky hemisphere + warm key + cool rim fill
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.15);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfffcf7, 1.75);
    this.keyLight.position.set(-10, 20, 16);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.bias = -0.00025;
    this.keyLight.shadow.normalBias = 0.025;
    this.keyLight.shadow.radius = 2.5;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.rimLight = new THREE.DirectionalLight(0xdbeafe, 0.65);
    this.rimLight.position.set(14, 12, -14);
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    // Daylight concrete shadow catcher + subtle engineering yard grid
    this.shadowFloorMat = new THREE.ShadowMaterial({ opacity: 0.2 });
    const shadowGeo = new THREE.PlaneGeometry(90, 90);
    this.shadowFloor = new THREE.Mesh(shadowGeo, this.shadowFloorMat);
    this.shadowFloor.rotation.x = -Math.PI * 0.5;
    this.shadowFloor.receiveShadow = true;
    this.shadowFloor.position.set(6, -1.2, 1.2);

    this.studioGrid = new THREE.GridHelper(72, 72, 0xb8c2cc, 0xd4dbe2);
    this.studioGrid.position.set(6, -1.21, 1.2);
    const gridMaterials = Array.isArray(this.studioGrid.material)
      ? this.studioGrid.material
      : [this.studioGrid.material];
    for (const gm of gridMaterials) {
      gm.transparent = true;
      gm.opacity = 0.55;
    }

    this.studioGroup.name = 'studio-environment';
    this.studioGroup.add(this.shadowFloor);
    this.studioGroup.add(this.studioGrid);
    this.scene.add(this.studioGroup);

    this.shared = createSharedUnitGeometries();
    this.containerRoot.name = 'container-root';
    this.vehicleCabRoot.name = 'vehicle-cab-root';
    this.chassisRoot.name = 'vehicle-chassis-root';
    this.tireLoadRoot.name = 'tire-load-root';
    this.scene.add(this.containerRoot);
    this.scene.add(this.vehicleCabRoot);
    this.scene.add(this.chassisRoot);
    this.scene.add(this.tireLoadRoot);

    this.cargoLayer = new CargoMeshLayer(this.shared);
    this.scene.add(this.cargoLayer.cargoGroup);
    this.scene.add(this.cargoLayer.overlayGroup);

    // Damped OrbitControls
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 85;
    this.controls.maxPolarAngle = Math.PI * 0.495; // keep camera above concrete bay floor
    this.controls.target.set(5, 1.2, 1.2);
    this.controls.addEventListener('start', this.handleControlsStart);
    this.controls.update(0);

    this.raycaster.layers.set(PICK_LAYER);

    this.timer = new THREE.Timer();
    if (typeof document !== 'undefined') {
      this.timer.connect(document);
    }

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

    this.renderer.setAnimationLoop(this.animate);
  }

  private measureCanvasSize(): { width: number; height: number } {
    const parent = this.canvas.parentElement;
    const rect = parent?.getBoundingClientRect() ?? this.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || this.canvas.clientWidth || 800));
    const height = Math.max(1, Math.round(rect.height || this.canvas.clientHeight || 500));
    return { width, height };
  }

  private getFramePadding(profile: Vehicle3DProfile | null): CameraFramePadding {
    if (!profile) return {};
    return {
      frontExtraM: profile.cabLengthM > 0 ? profile.cabLengthM + profile.cabGapM : 0,
      bottomExtraM: profile.deckHeightM,
    };
  }

  private fitLightingToContainer(container: ContainerSpec, profile: Vehicle3DProfile): void {
    const L = Math.max(1, container.lengthMm * MM_TO_M);
    const W = Math.max(1, container.widthMm * MM_TO_M);
    const H = Math.max(1, container.heightMm * MM_TO_M);
    const totalLen = L + profile.cabLengthM + profile.cabGapM;
    const cx = (L - profile.cabLengthM) * 0.5;
    const cy = H * 0.45;
    const cz = W * 0.5;
    const maxSpan = Math.max(totalLen, W, H + profile.deckHeightM);

    this.keyLight.target.position.set(cx, cy, cz);
    this.keyLight.target.updateMatrixWorld();
    this.keyLight.position.set(cx - maxSpan * 0.55, H + maxSpan * 1.15, cz + maxSpan * 0.85);

    const shadowHalf = maxSpan * 0.78;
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
    this.rimLight.position.set(cx + maxSpan * 0.75, H + maxSpan * 0.7, cz - maxSpan * 0.9);

    const groundY = -profile.deckHeightM;
    this.shadowFloor.position.set(cx, groundY - 0.002, cz);
    this.studioGrid.position.set(cx, groundY - 0.008, cz);

    this.controls.minDistance = Math.max(0.8, Math.min(W, H) * 0.55);
    this.controls.maxDistance = Math.max(24, maxSpan * 4.8);
  }

  private applyStudioVisualTheme(blueprintMode: boolean, themeMode: StudioThemeMode): void {
    this.blueprintMode = blueprintMode;
    this.themeMode = themeMode;
    const daylight = themeMode === 'daylight';
    const theme = blueprintMode
      ? BLUEPRINT_THEME
      : daylight
        ? DAYLIGHT_BAY_THEME
        : DARK_STUDIO_THEME;

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.set(theme.backgroundHex);
    } else {
      this.scene.background = new THREE.Color(theme.backgroundHex);
    }

    this.studioGrid.visible = !blueprintMode;
    this.shadowFloor.visible = !blueprintMode;
    this.shadowFloorMat.opacity = daylight ? 0.2 : 0.36;

    const gridMaterials = Array.isArray(this.studioGrid.material)
      ? this.studioGrid.material
      : [this.studioGrid.material];
    for (const gm of gridMaterials) {
      gm.opacity = daylight ? 0.45 : 0.25;
      if ('color' in gm && gm.color instanceof THREE.Color) {
        gm.color.set(daylight ? 0xb8c2cc : 0x334155);
      }
    }

    this.hemiLight.intensity = blueprintMode ? 1.2 : daylight ? 1.18 : 0.92;
    this.keyLight.intensity = blueprintMode ? 1.65 : daylight ? 1.75 : 1.85;

    if (this.containerThemeHandles) {
      applyContainerTheme(this.containerThemeHandles, blueprintMode, daylight);
    }
    this.cargoLayer.applyBlueprintMode(blueprintMode || daylight);
  }

  private clearVehicleSubgroups(): void {
    const cached = collectCachedVehicleResources();
    const retainedGeos = new Set<THREE.BufferGeometry>([...this.shared.all, ...cached.geometries]);
    disposeSceneGroup(this.vehicleCabRoot, retainedGeos, cached.materials);
    disposeSceneGroup(this.chassisRoot, this.shared.all);
    disposeSceneGroup(this.tireLoadRoot, this.shared.all);
    this.pulseTargets = [];
  }

  private rebuildVehicleAndAxles(
    load: ContainerLoadResult,
    profile: Vehicle3DProfile,
    tireLoadMode: TireLoadViewMode,
    mountIsoOnTrailer: boolean,
    weightUnit: DisplayWeightUnit,
  ): void {
    this.clearVehicleSubgroups();
    const requestId = ++this.activeCabRequestId;

    const detailedAxles = computeDetailedAxleLoads(load.placed, load.container, { mountIsoOnTrailer });
    const W = Math.max(0.5, load.container.widthMm * MM_TO_M);
    const tireActive = tireLoadMode !== 'off';

    // Mount cab: sync GLB if cached, otherwise instant procedural silhouette + async GLB swap
    let hasLoadedGlb = false;
    if (profile.cabGlbUrl) {
      const cachedTemplate = getCachedCabGlbSync(profile.cabGlbUrl);
      if (cachedTemplate) {
        this.vehicleCabRoot.add(mountNormalizedCabGlb(cachedTemplate, profile, W));
        hasLoadedGlb = true;
      } else {
        this.vehicleCabRoot.add(buildProceduralCabFallback(profile, W, this.shared));
        void loadCabGlbTemplate(profile.cabGlbUrl).then((template) => {
          if (this.disposed || requestId !== this.activeCabRequestId || !template) return;
          const cached = collectCachedVehicleResources();
          const retainedGeos = new Set<THREE.BufferGeometry>([...this.shared.all, ...cached.geometries]);
          disposeSceneGroup(this.vehicleCabRoot, retainedGeos, cached.materials);
          this.vehicleCabRoot.add(mountNormalizedCabGlb(template, profile, W));

          // Refresh chassis so front steer wheel duplication matches loaded GLB
          disposeSceneGroup(this.chassisRoot, this.shared.all);
          this.chassisRoot.add(
            buildChassisAndWheelsGroup(
              load.container,
              profile,
              detailedAxles,
              tireActive,
              true,
              this.shared,
            ),
          );
          this.renderer.shadowMap.needsUpdate = true;
        });
      }
    }

    // Mount steel ladder chassis & real multi-axle wheel bogies
    this.chassisRoot.add(
      buildChassisAndWheelsGroup(
        load.container,
        profile,
        detailedAxles,
        tireActive,
        hasLoadedGlb,
        this.shared,
      ),
    );

    // Mount 3D Tire & Axle Load force arrows overlay
    const overlay = buildTireLoadOverlay(
      load.container,
      profile,
      detailedAxles,
      load.cog,
      load.placed.length > 0,
      tireLoadMode,
      weightUnit,
    );
    this.tireLoadRoot.add(overlay.group);
    this.pulseTargets = overlay.pulseTargets;
  }

  setPlan(containerLoad: ContainerLoadResult | null, options: ViewportPlanOptions): void {
    if (this.disposed) return;

    this.lastContainerLoad = containerLoad;
    this.lastOptions = { ...options };

    const tireLoadMode: TireLoadViewMode = options.tireLoadMode ?? 'off';
    const mountIsoOnTrailer = options.mountIsoOnTrailer ?? false;
    const bodyStyle: ContainerBodyStyle = options.bodyStyle ?? 'cutaway';
    const themeMode: StudioThemeMode = options.themeMode ?? 'daylight';
    const weightUnit: DisplayWeightUnit = options.weightUnit ?? 'kg';

    if (themeMode !== this.themeMode && !this.blueprintMode) {
      this.applyStudioVisualTheme(false, themeMode);
    }

    if (!containerLoad) {
      if (this.lastContainerKey !== '') {
        disposeSceneGroup(this.containerRoot, this.shared.all);
        this.clearVehicleSubgroups();
        this.containerThemeHandles = null;
        this.currentProfile = null;
        this.lastContainerKey = '';
      }
      if (this.lastCargoKey !== '') {
        this.cargoLayer.rebuildCargo([], options.colorMode, options.xrayMode, true, 0);
        this.lastCargoKey = '';
      }
      this.clearHoverState();
      this.cargoLayer.applySelection(null);
      this.cargoLayer.applyPreviewGhost(null);
      this.renderer.shadowMap.needsUpdate = true;
      return;
    }

    let shadowDirty = false;
    const profile = resolveVehicle3DProfile(containerLoad.container, mountIsoOnTrailer);
    this.currentProfile = profile;

    // 1. Rebuild container shell, truck cab, chassis/wheels & tire load arrows only when relevant state changes
    const nextContainerKey = computeContainerKey(
      containerLoad,
      bodyStyle,
      mountIsoOnTrailer,
      tireLoadMode,
      weightUnit,
      themeMode,
    );
    if (nextContainerKey !== this.lastContainerKey) {
      disposeSceneGroup(this.containerRoot, this.shared.all);
      const built = buildContainerGroup(
        containerLoad.container,
        containerLoad.cog,
        containerLoad.axleLoad,
        containerLoad.placed.length > 0,
        this.blueprintMode,
        this.shared,
        {
          daylightMode: themeMode === 'daylight',
          bodyStyle,
          profile,
          showCogBadge: tireLoadMode !== 'balance',
        },
      );
      this.containerRoot.add(built.group);
      this.containerThemeHandles = built.themeHandles;

      this.rebuildVehicleAndAxles(
        containerLoad,
        profile,
        tireLoadMode,
        mountIsoOnTrailer,
        weightUnit,
      );

      this.fitLightingToContainer(containerLoad.container, profile);
      this.lastContainerKey = nextContainerKey;
      shadowDirty = true;
    }

    // Auto-frame iso camera on initial load or when vehicle physical footprint changes
    const nextDimsKey = computeContainerDimsKey(containerLoad.container, mountIsoOnTrailer);
    if (!this.hasFramedOnce || nextDimsKey !== this.lastDimsKey) {
      this.applyCameraPresetInternal(containerLoad.container, 'iso', false, DEFAULT_FOV_DEG);
      this.hasFramedOnce = true;
      this.lastDimsKey = nextDimsKey;
    }

    // 2. Rebuild cargo meshes ONLY when placement topology changed; otherwise update in-place
    const nextCargoKey = computeCargoTopologyKey(containerLoad.placed);
    const lightCargoEdges = this.blueprintMode || themeMode === 'daylight';
    if (nextCargoKey !== this.lastCargoKey) {
      this.cargoLayer.rebuildCargo(
        containerLoad.placed,
        options.colorMode,
        options.xrayMode,
        lightCargoEdges,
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
    const padding = this.getFramePadding(this.currentProfile);
    const pose = computeCameraPresetPose(container, preset, this.camera.aspect, fovDeg, 0.78, padding);
    if (!animate || prefersReducedMotion()) {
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
        : new THREE.Color(DAYLIGHT_BAY_THEME.backgroundHex);
    const prevPixelRatio = this.renderer.getPixelRatio();
    const prevSize = new THREE.Vector2();
    this.renderer.getSize(prevSize);
    const prevBlueprint = this.blueprintMode;
    const prevTheme = this.themeMode;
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
          tireLoadMode: prevOptions?.tireLoadMode ?? 'off',
          mountIsoOnTrailer: prevOptions?.mountIsoOnTrailer ?? false,
          bodyStyle: 'cutaway',
          themeMode: 'daylight',
          weightUnit: prevOptions?.weightUnit ?? 'kg',
        });
      } else {
        if (this.cargoLayer.getCurrentXrayMode()) {
          this.cargoLayer.applyXrayMode(false);
        }
        this.cargoLayer.applyVisibleCount(maxStep);
      }

      this.cargoLayer.setOverlaysVisible(false);
      this.applyStudioVisualTheme(true, 'daylight');

      this.renderer.setPixelRatio(1);
      this.renderer.setSize(SNAPSHOT_WIDTH, SNAPSHOT_HEIGHT, false);
      const snapshotAspect = SNAPSHOT_WIDTH / SNAPSHOT_HEIGHT;
      this.camera.aspect = snapshotAspect;

      const padding = this.getFramePadding(this.currentProfile);

      const capturePose = (preset: CameraPreset, fovDeg: number): string => {
        this.camera.fov = fovDeg;
        this.camera.updateProjectionMatrix();
        const pose = computeCameraPresetPose(
          containerLoad.container,
          preset,
          snapshotAspect,
          fovDeg,
          0.8,
          padding,
        );
        this.camera.position.set(pose.position.x, pose.position.y, pose.position.z);
        this.camera.lookAt(pose.target.x, pose.target.y, pose.target.z);
        this.camera.updateMatrixWorld(true);
        this.renderer.shadowMap.needsUpdate = true;
        this.renderer.render(this.scene, this.camera);
        return this.canvas.toDataURL(SNAPSHOT_MIME, SNAPSHOT_JPEG_QUALITY);
      };

      const iso = capturePose('iso', 38);
      const side = capturePose('side', 24);
      const top = capturePose('top', 24);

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
          padding,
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
      this.applyStudioVisualTheme(prevBlueprint, prevTheme);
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
    this.activeCabRequestId++;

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
    this.clearVehicleSubgroups();
    this.cargoLayer.dispose();
    disposeSceneGroup(this.studioGroup, this.shared.all);
    disposeSharedUnitGeometries(this.shared);

    if (this.envRenderTarget) {
      this.scene.environment = null;
      this.envRenderTarget.dispose();
    }

    this.renderer.dispose();
    this.renderer.forceContextLoss();

    this.containerThemeHandles = null;
    this.lastContainerLoad = null;
    this.lastOptions = null;
    this.hoveredItem = null;
  }

  private readonly animate = (): void => {
    if (this.disposed) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    this.timer.update();
    const delta = Math.min(this.timer.getDelta(), 0.1);

    if (this.tweenActive) {
      this.tweenElapsed += delta;
      const t = Math.min(1, this.tweenElapsed / CAMERA_TWEEN_SEC);
      const ease = 1 - (1 - t) * (1 - t) * (1 - t);
      this.camera.position.lerpVectors(this.tweenStartPos, this.tweenEndPos, ease);
      this.controls.target.lerpVectors(this.tweenStartTarget, this.tweenEndTarget, ease);
      if (t >= 1) {
        this.tweenActive = false;
      }
    }

    // Subtle attention pulse on overloaded tire-load arrows (disabled under prefers-reduced-motion)
    if (this.pulseTargets.length > 0 && !prefersReducedMotion()) {
      this.pulseClockSec += delta;
      const scalePulse = 1 + Math.sin(this.pulseClockSec * 4.5) * 0.06;
      for (const target of this.pulseTargets) {
        target.scale.setScalar(scalePulse);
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
    const moved = Math.hypot(event.clientX - this.pointerDownX, event.clientY - this.pointerDownY);
    const wasPrimary = this.pointerDownButton === 0;
    this.pointerDownButton = -1;
    if (!wasPrimary || moved > CLICK_DRAG_THRESHOLD_PX) return;

    const { item } = this.pickItemAtEvent(event);
    this.callbacks.onSelectInstance(item ? item.instanceId : null);
  };

  private readonly handlePointerLeave = (): void => {
    this.clearHoverState();
  };
}
