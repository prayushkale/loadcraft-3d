import {
  DEFAULT_PACK_OPTIONS,
  DEMO_PRESETS,
  EPS,
  VEHICLE_CATALOG,
  buildLoadingStepGroups,
  checkEntitlementGate,
  compareVehiclesForCargo,
  computeAxleLoad,
  computeCenterOfGravity,
  getContainerById,
  recomputeCumulativeLoads,
  validateManualMove,
  type CargoItemInput,
  type ColorMode,
  type ContainerLoadResult,
  type ContainerSpec,
  type DisplayLengthUnit,
  type DisplayWeightUnit,
  type EntitlementCheckResult,
  type GhostPreview,
  type LicenseTier,
  type PackOptions,
  type PackResult,
  type PlacedItem,
  type PlacementValidation,
  type RotationCode,
  type SharedPlanPayload,
  type ShipmentMeta,
  type TyrePattern,
  type UnplacedItemSummary,
  type VehicleFitCandidate,
  type VehicleRegion,
} from '@loadcraft/engine';
import { create } from 'zustand';
import type { ContainerBodyStyle } from '../three/containerMesh';
import type { TireLoadViewMode } from '../three/tireLoadOverlay';
import type { StudioThemeMode } from '../three/ViewportController';
import { isSupersededError, solveAsync } from '../workers/solverClient';

const LICENSE_STORAGE_KEY = 'loadcraft:license:v1';
const PROJECTS_STORAGE_KEY = 'loadcraft:saved-projects:v1';
const THEME_STORAGE_KEY = 'loadcraft:theme:v1';
const HISTORY_CAP = 100;
const SOLVE_DEBOUNCE_MS = 120;
const MAX_SAVED_PROJECTS = 30;

/**
 * LoadCraft 3D is 100% free & MIT open-source by default.
 * Anyone who forks the repo to run a paid SaaS can opt in via VITE_MONETIZATION_MODE=saas.
 */
export function isSaasMonetizationEnabled(): boolean {
  return getEnvVar('VITE_MONETIZATION_MODE').toLowerCase() === 'saas';
}

function readStoredThemeMode(): StudioThemeMode {
  if (typeof localStorage === 'undefined') return 'daylight';
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'night' ? 'night' : 'daylight';
  } catch {
    return 'daylight';
  }
}

function writeStoredThemeMode(mode: StudioThemeMode): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

const PAID_TIERS = new Set<LicenseTier>(['day_pass', 'pro_monthly', 'pro_annual']);

export interface LicenseState {
  tier: LicenseTier;
  key: string | null;
  expiresAt: string | null;
  signedToken?: string | null;
}

export interface LicenseActivationResult {
  ok: boolean;
  tier: LicenseTier;
  expiresAt?: string | null;
  error?: string;
}

export interface CheckoutClaimResult {
  claimed: boolean;
  licenseKey?: string;
  tier?: LicenseTier;
  expiresAt?: string | null;
  error?: string;
}

export interface SavedProjectRecord {
  id: string;
  name: string;
  savedAt: string;
  container: ContainerSpec;
  items: CargoItemInput[];
  options: PackOptions;
  shipmentMeta: ShipmentMeta;
}

export interface PlannerHistorySnapshot {
  kind: 'inputs' | 'manual';
  container: ContainerSpec;
  items: CargoItemInput[];
  options: PackOptions;
  packResult: PackResult | null;
  activeContainerIndex: number;
  selectedInstanceId: string | null;
}

export interface PlannerState {
  activePresetId: string | null;
  container: ContainerSpec;
  items: CargoItemInput[];
  options: PackOptions;
  packResult: PackResult | null;
  isSolving: boolean;
  solveError: string | null;
  activeContainerIndex: number;
  selectedInstanceId: string | null;
  previewGhost: GhostPreview | null;
  manualMoveError: string | null;
  lastMoveValidation: PlacementValidation | null;
  currentStepCount: number;
  isPlaying: boolean;
  playbackSpeed: 1 | 2 | 5;
  colorMode: ColorMode;
  xrayMode: boolean;
  tireLoadMode: TireLoadViewMode;
  mountIsoOnTrailer: boolean;
  bodyStyle: ContainerBodyStyle;
  themeMode: StudioThemeMode;
  lengthUnit: DisplayLengthUnit;
  weightUnit: DisplayWeightUnit;
  shipmentMeta: ShipmentMeta;
  license: LicenseState;
  savedProjects: SavedProjectRecord[];
  historyPast: PlannerHistorySnapshot[];
  historyFuture: PlannerHistorySnapshot[];
}

export interface PlannerActions {
  solveNow: () => Promise<void>;
  loadPreset: (presetId: string) => void;
  loadSharedPlan: (payload: SharedPlanPayload) => void;
  setContainer: (container: ContainerSpec) => void;
  updateContainer: (patch: Partial<ContainerSpec>) => void;
  applyVehicle: (containerId: string) => void;
  setOptions: (patch: Partial<PackOptions>) => void;
  upsertItem: (item: CargoItemInput) => void;
  removeItem: (itemId: string) => void;
  clearItems: () => void;
  bulkImportItems: (items: CargoItemInput[], mode?: 'replace' | 'append') => void;
  setTyrePattern: (itemId: string, pattern: TyrePattern) => void;
  selectInstance: (instanceId: string | null) => void;
  setGhostPreview: (ghost: GhostPreview | null) => void;
  nudgeSelectedItem: (delta: { x?: number; y?: number; z?: number }) => PlacementValidation;
  rotateSelectedItem: () => PlacementValidation;
  deletePlacedItem: (instanceId?: string) => PlacementValidation;
  clearManualMoveError: () => void;
  undo: () => void;
  redo: () => void;
  setUnits: (lengthUnit: DisplayLengthUnit, weightUnit: DisplayWeightUnit) => void;
  setLengthUnit: (lengthUnit: DisplayLengthUnit) => void;
  setWeightUnit: (weightUnit: DisplayWeightUnit) => void;
  setColorMode: (colorMode: ColorMode) => void;
  toggleXray: (force?: boolean) => void;
  setTireLoadMode: (mode: TireLoadViewMode) => void;
  setMountIsoOnTrailer: (mounted: boolean) => void;
  setBodyStyle: (style: ContainerBodyStyle) => void;
  setThemeMode: (mode: StudioThemeMode) => void;
  setStep: (stepCount: number) => void;
  setPlaying: (isPlaying: boolean) => void;
  setPlaybackSpeed: (speed: 1 | 2 | 5) => void;
  setActiveContainer: (containerIndex: number) => void;
  setShipmentMeta: (patch: Partial<ShipmentMeta>) => void;
  getEntitlement: () => EntitlementCheckResult;
  activateLicense: (keyOrToken: string) => Promise<LicenseActivationResult>;
  claimCheckout: (
    sid: string,
    opts?: { maxAttempts?: number; intervalMs?: number },
  ) => Promise<CheckoutClaimResult>;
  deactivateLicense: () => void;
  unlockDemoPro: () => boolean;
  saveLocalProject: (name?: string) => SavedProjectRecord;
  loadLocalProject: (projectId: string) => boolean;
  deleteLocalProject: (projectId: string) => void;
  getBestVehicleCandidates: (regionFilter?: VehicleRegion | 'all') => VehicleFitCandidate[];
}

export type PlannerStore = PlannerState & PlannerActions;

function getEnvVar(name: string): string {
  // Must be the literal `import.meta.env` so Vite statically replaces it in production builds.
  // `?? {}` keeps Node-run checks (no Vite env) from throwing.
  const env = (import.meta.env ?? {}) as unknown as Record<string, string | boolean | undefined>;
  const val = env[name];
  return typeof val === 'string' ? val : val === true ? 'true' : '';
}

function getApiBaseUrl(): string {
  return getEnvVar('VITE_API_BASE_URL').replace(/\/+$/, '');
}

function cloneContainer(spec: ContainerSpec): ContainerSpec {
  return {
    ...spec,
    obstacles: spec.obstacles.map((o) => ({ ...o })),
    axleSpec: { ...spec.axleSpec },
  };
}

function cloneItems(items: readonly CargoItemInput[]): CargoItemInput[] {
  return items.map((item) => ({ ...item }));
}

function clonePackResult(result: PackResult | null): PackResult | null {
  if (!result) return null;
  return {
    ...result,
    containers: result.containers.map((c) => ({
      ...c,
      container: cloneContainer(c.container),
      placed: c.placed.map((p) => ({ ...p })),
      stepGroups: c.stepGroups.map((g) => ({
        ...g,
        instanceIds: [...g.instanceIds],
        bayRangeMm: [g.bayRangeMm[0], g.bayRangeMm[1]],
        layerYRangeMm: [g.layerYRangeMm[0], g.layerYRangeMm[1]],
      })),
      cog: { ...c.cog },
      axleLoad: { ...c.axleLoad },
      ...(c.tyreComparisons
        ? { tyreComparisons: c.tyreComparisons.map((t) => ({ ...t })) }
        : {}),
    })),
    unplaced: result.unplaced.map((u) => ({ ...u })),
    recommendations: result.recommendations.map((r) => ({ ...r })),
    verificationErrors: [...result.verificationErrors],
  };
}

function normalizeCargoInvariant(item: CargoItemInput): CargoItemInput {
  if (item.fragile) {
    return { ...item, stackable: false, maxLoadOnTopKg: 0 };
  }
  if (!item.stackable && item.maxLoadOnTopKg === null) {
    return { ...item, maxLoadOnTopKg: 0 };
  }
  if (item.maxLoadOnTopKg === 0) {
    return { ...item, stackable: false };
  }
  return { ...item };
}

export function isLicenseActive(license: LicenseState): boolean {
  if (!PAID_TIERS.has(license.tier)) {
    return false;
  }
  if (!license.expiresAt) {
    return true;
  }
  const expiryMs = Date.parse(license.expiresAt);
  return Number.isFinite(expiryMs) && expiryMs > Date.now();
}

export function getEffectiveLicenseTier(license: LicenseState): LicenseTier {
  return isLicenseActive(license) ? license.tier : 'free';
}

const FREE_LICENSE: LicenseState = {
  tier: 'free',
  key: null,
  expiresAt: null,
  signedToken: null,
};

function readStoredLicense(): LicenseState {
  if (typeof localStorage === 'undefined') {
    return { ...FREE_LICENSE };
  }
  try {
    const raw = localStorage.getItem(LICENSE_STORAGE_KEY);
    if (!raw) return { ...FREE_LICENSE };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return { ...FREE_LICENSE };
    }
    const rec = parsed as Record<string, unknown>;
    const tier = rec.tier;
    const key = typeof rec.key === 'string' ? rec.key : null;
    const expiresAt = typeof rec.expiresAt === 'string' ? rec.expiresAt : null;
    const signedToken = typeof rec.signedToken === 'string' ? rec.signedToken : null;

    if (typeof tier !== 'string' || !PAID_TIERS.has(tier as LicenseTier)) {
      return { ...FREE_LICENSE };
    }

    const candidate: LicenseState = {
      tier: tier as LicenseTier,
      key,
      expiresAt,
      signedToken,
    };

    if (!isLicenseActive(candidate)) {
      localStorage.removeItem(LICENSE_STORAGE_KEY);
      return { ...FREE_LICENSE };
    }

    return candidate;
  } catch {
    return { ...FREE_LICENSE };
  }
}

function writeStoredLicense(license: LicenseState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (license.tier === 'free') {
      localStorage.removeItem(LICENSE_STORAGE_KEY);
    } else {
      localStorage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(license));
    }
  } catch {
    // ignore storage quota / private mode errors
  }
}

function readStoredProjects(): SavedProjectRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SavedProjectRecord =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as SavedProjectRecord).id === 'string' &&
        typeof (entry as SavedProjectRecord).name === 'string' &&
        typeof (entry as SavedProjectRecord).container === 'object' &&
        Array.isArray((entry as SavedProjectRecord).items),
    );
  } catch {
    return [];
  }
}

function writeStoredProjects(projects: SavedProjectRecord[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
  } catch {
    // ignore storage quota errors
  }
}

function decodeBase64UrlToUtf8(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    if (typeof atob === 'function') {
      const binary = atob(padded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder().decode(bytes);
    }
    return null;
  } catch {
    return null;
  }
}

function tryParseSignedEntitlementToken(token: string): LicenseState | null {
  const parts = token.trim().split('.');
  if (parts.length !== 2 && parts.length !== 3) {
    return null;
  }

  const payloadSegment = parts.length === 3 ? parts[1]! : parts[0]!;
  const sigSegment = parts.length === 3 ? parts[2]! : parts[1]!;

  // Require non-trivial HMAC signature segment
  if (!sigSegment || sigSegment.length < 16 || !/^[A-Za-z0-9_-]+$/.test(sigSegment)) {
    return null;
  }

  const jsonStr = decodeBase64UrlToUtf8(payloadSegment);
  if (!jsonStr) return null;

  try {
    const payload: unknown = JSON.parse(jsonStr);
    if (typeof payload !== 'object' || payload === null) return null;
    const rec = payload as Record<string, unknown>;
    const tier = rec.tier;
    const expiresAt =
      typeof rec.expiresAt === 'string'
        ? rec.expiresAt
        : typeof rec.exp === 'number'
          ? new Date(rec.exp * 1000).toISOString()
          : null;

    if (typeof tier !== 'string' || !PAID_TIERS.has(tier as LicenseTier) || !expiresAt) {
      return null;
    }

    const expiryMs = Date.parse(expiresAt);
    if (!Number.isFinite(expiryMs) || expiryMs <= Date.now()) {
      return {
        tier: 'free',
        key: null,
        expiresAt,
        signedToken: null,
      };
    }

    const key =
      typeof rec.licenseKey === 'string'
        ? rec.licenseKey
        : typeof rec.key === 'string'
          ? rec.key
          : typeof rec.sub === 'string'
            ? rec.sub
            : token.slice(0, 24);

    return {
      tier: tier as LicenseTier,
      key,
      expiresAt,
      signedToken: token,
    };
  } catch {
    return null;
  }
}

const YAW_ROTATION_MAP: Record<RotationCode, RotationCode> = {
  LWH: 'WLH',
  WLH: 'LWH',
  LHW: 'HLW',
  HLW: 'LHW',
  WHL: 'HWL',
  HWL: 'WHL',
};

const VALIDATION_REASON_MESSAGES: Record<string, string> = {
  out_of_bounds: 'Move exceeds container internal walls or floor bounds.',
  chimney_gap: 'Move intrudes into reserved ceiling chimney/airflow clearance.',
  door_clearance: 'Item dimensions exceed container door opening clearance.',
  obstacle_collision: 'Move collides with a container obstacle zone.',
  overlap: 'Move overlaps another placed cargo item.',
  weight_limit: 'Container maximum payload weight limit exceeded.',
  insufficient_support: 'Insufficient gravity base support (< 75% footprint supported).',
  unstackable_supporter: 'Cannot rest on top of a non-stackable item.',
  fragile_supporter: 'Cannot rest on top of a fragile item.',
  crush_limit_exceeded: 'Cumulative weight exceeds lower item crush limit (maxLoadOnTopKg).',
  max_stack_layers: 'Maximum vertical stack layer count exceeded for this SKU.',
};

function formatValidationReason(reason: PlacementValidation['reason'] | string | undefined): string {
  if (!reason) return 'Invalid placement.';
  return VALIDATION_REASON_MESSAGES[reason] ?? `Invalid move: ${reason}`;
}

function computePlacedItemVolumeCbm(item: PlacedItem): number {
  if (item.shape === 'cylinder' || item.shape === 'tyre') {
    // Approximate cylinder/tyre solid envelope or bounding volume consistently in m^3
    return (item.dx * item.dy * item.dz) / 1e9;
  }
  return (item.dx * item.dy * item.dz) / 1e9;
}

function rebuildPackResultAfterManualEdit(
  prevResult: PackResult,
  containerIndex: number,
  nextPlaced: PlacedItem[],
  nextUnplaced?: UnplacedItemSummary[],
): PackResult {
  const targetContainer = prevResult.containers[containerIndex];
  if (!targetContainer) return prevResult;

  const spec = targetContainer.container;
  recomputeCumulativeLoads(nextPlaced);
  const cog = computeCenterOfGravity(nextPlaced, spec);
  const axleLoad = computeAxleLoad(nextPlaced, spec);
  const computedGroups = buildLoadingStepGroups(nextPlaced);

  const usableHeight = Math.max(0, spec.heightMm - spec.chimneyGapMm);
  const usableLength = Math.max(0, spec.lengthMm - 2 * spec.wallMarginMm);
  const usableWidth = Math.max(0, spec.widthMm - 2 * spec.wallMarginMm);
  const containerVolumeCbm =
    targetContainer.containerVolumeCbm > 0
      ? targetContainer.containerVolumeCbm
      : (usableLength * usableWidth * usableHeight) / 1e9;

  const volumeUsedCbm = nextPlaced.reduce((sum, p) => sum + computePlacedItemVolumeCbm(p), 0);
  const volumeUtilizationPct =
    containerVolumeCbm > 0 ? Math.min(100, (volumeUsedCbm / containerVolumeCbm) * 100) : 0;

  const weightUsedKg = nextPlaced.reduce((sum, p) => sum + p.weightKg, 0);
  const weightUtilizationPct =
    spec.maxPayloadKg > 0 ? Math.min(100, (weightUsedKg / spec.maxPayloadKg) * 100) : 0;

  let limitingFactor: ContainerLoadResult['limitingFactor'] = 'empty';
  if (nextPlaced.length > 0) {
    if (Math.abs(volumeUtilizationPct - weightUtilizationPct) <= 5) {
      limitingFactor = 'balanced';
    } else if (weightUtilizationPct > volumeUtilizationPct) {
      limitingFactor = 'weight';
    } else {
      limitingFactor = 'volume';
    }
  }

  const updatedContainer: ContainerLoadResult = {
    ...targetContainer,
    placed: nextPlaced,
    stepGroups: computedGroups.length > 0 ? computedGroups : targetContainer.stepGroups,
    volumeUsedCbm,
    containerVolumeCbm,
    volumeUtilizationPct,
    weightUsedKg,
    weightUtilizationPct,
    cog,
    axleLoad,
    limitingFactor,
  };

  const nextContainers = prevResult.containers.map((c, idx) =>
    idx === containerIndex ? updatedContainer : c,
  );

  const totalPlacedQty = nextContainers.reduce((s, c) => s + c.placed.length, 0);
  const totalVolumeUsedCbm = nextContainers.reduce((s, c) => s + c.volumeUsedCbm, 0);
  const totalContainerVol = nextContainers.reduce((s, c) => s + c.containerVolumeCbm, 0);
  const overallVolumeUtilizationPct =
    totalContainerVol > 0 ? (totalVolumeUsedCbm / totalContainerVol) * 100 : 0;
  const totalWeightUsedKg = nextContainers.reduce((s, c) => s + c.weightUsedKg, 0);

  return {
    ...prevResult,
    containers: nextContainers,
    ...(nextUnplaced ? { unplaced: nextUnplaced } : {}),
    totalPlacedQty,
    totalVolumeUsedCbm,
    overallVolumeUtilizationPct,
    totalWeightUsedKg,
  };
}

function createInitialPresetState(): {
  presetId: string;
  container: ContainerSpec;
  items: CargoItemInput[];
  options: PackOptions;
  title: string;
} {
  const defaultPreset =
    DEMO_PRESETS.find((p) => p.id === 'export-40hc-mixed') ?? DEMO_PRESETS[0]!;
  const catalogVehicle =
    getContainerById(defaultPreset.containerId) ?? VEHICLE_CATALOG[0]!;
  const container = cloneContainer(catalogVehicle);
  if (defaultPreset.chimneyGapMm !== undefined) {
    container.chimneyGapMm = defaultPreset.chimneyGapMm;
  }

  return {
    presetId: defaultPreset.id,
    container,
    items: cloneItems(defaultPreset.items),
    options: {
      ...DEFAULT_PACK_OPTIONS,
      ...defaultPreset.options,
    },
    title: defaultPreset.name,
  };
}

function captureSnapshot(
  state: PlannerState,
  kind: PlannerHistorySnapshot['kind'],
): PlannerHistorySnapshot {
  return {
    kind,
    container: cloneContainer(state.container),
    items: cloneItems(state.items),
    options: { ...state.options },
    packResult: clonePackResult(state.packResult),
    activeContainerIndex: state.activeContainerIndex,
    selectedInstanceId: state.selectedInstanceId,
  };
}

function pushHistory(
  past: readonly PlannerHistorySnapshot[],
  snapshot: PlannerHistorySnapshot,
): PlannerHistorySnapshot[] {
  const next = [...past, snapshot];
  return next.length > HISTORY_CAP ? next.slice(next.length - HISTORY_CAP) : next;
}

let solveDebounceTimer: ReturnType<typeof setTimeout> | null = null;

function clearSolveDebounce(): void {
  if (solveDebounceTimer !== null) {
    clearTimeout(solveDebounceTimer);
    solveDebounceTimer = null;
  }
}

const initialBoot = createInitialPresetState();

export const usePlannerStore = create<PlannerStore>((set, get) => {
  const triggerDebouncedSolve = (): void => {
    clearSolveDebounce();
    set({ isSolving: true, solveError: null });
    solveDebounceTimer = setTimeout(() => {
      solveDebounceTimer = null;
      void get().solveNow();
    }, SOLVE_DEBOUNCE_MS);
  };

  return {
    activePresetId: initialBoot.presetId,
    container: initialBoot.container,
    items: initialBoot.items,
    options: initialBoot.options,
    packResult: null,
    isSolving: true,
    solveError: null,
    activeContainerIndex: 0,
    selectedInstanceId: null,
    previewGhost: null,
    manualMoveError: null,
    lastMoveValidation: null,
    currentStepCount: 0,
    isPlaying: false,
    playbackSpeed: 1,
    colorMode: 'sku',
    xrayMode: false,
    tireLoadMode: 'axles',
    mountIsoOnTrailer: true,
    bodyStyle: 'cutaway',
    themeMode: readStoredThemeMode(),
    lengthUnit: 'mm',
    weightUnit: 'kg',
    shipmentMeta: {
      title: initialBoot.title,
      reference: 'LC-2026-0401',
      companyName: '',
    },
    license: readStoredLicense(),
    savedProjects: readStoredProjects(),
    historyPast: [],
    historyFuture: [],

    solveNow: async (): Promise<void> => {
      clearSolveDebounce();
      const { container, items, options } = get();
      set({ isSolving: true, solveError: null });

      try {
        const result = await solveAsync(container, items, options);
        const currentIdx = get().activeContainerIndex;
        const clampedIdx =
          result.containers.length > 0
            ? Math.min(currentIdx, result.containers.length - 1)
            : 0;
        const activePlacedCount = result.containers[clampedIdx]?.placed.length ?? 0;

        set({
          packResult: result,
          isSolving: false,
          solveError: null,
          activeContainerIndex: clampedIdx,
          currentStepCount: activePlacedCount,
          isPlaying: false,
          selectedInstanceId: null,
          previewGhost: null,
          manualMoveError: null,
          lastMoveValidation: null,
        });
      } catch (err: unknown) {
        if (isSupersededError(err)) {
          // A newer solve request is already running; keep isSolving true
          return;
        }
        const message = err instanceof Error ? err.message : String(err);
        set({
          isSolving: false,
          solveError: message,
        });
      }
    },

    loadPreset: (presetId: string): void => {
      const preset = DEMO_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const baseVehicle = getContainerById(preset.containerId);
      if (!baseVehicle) return;

      const nextContainer = cloneContainer(baseVehicle);
      if (preset.chimneyGapMm !== undefined) {
        nextContainer.chimneyGapMm = preset.chimneyGapMm;
      }
      const nextItems = cloneItems(preset.items);
      const nextOptions: PackOptions = {
        ...DEFAULT_PACK_OPTIONS,
        ...preset.options,
      };

      const prev = get();
      set({
        activePresetId: preset.id,
        container: nextContainer,
        items: nextItems,
        options: nextOptions,
        activeContainerIndex: 0,
        selectedInstanceId: null,
        previewGhost: null,
        manualMoveError: null,
        lastMoveValidation: null,
        isPlaying: false,
        shipmentMeta: {
          ...prev.shipmentMeta,
          title: preset.name,
        },
        historyPast: pushHistory(prev.historyPast, captureSnapshot(prev, 'inputs')),
        historyFuture: [],
      });

      void get().solveNow();
    },

    loadSharedPlan: (payload: SharedPlanPayload): void => {
      const prev = get();
      set({
        activePresetId: null,
        container: cloneContainer(payload.container),
        items: cloneItems(payload.items),
        options: { ...DEFAULT_PACK_OPTIONS, ...payload.options },
        activeContainerIndex: 0,
        selectedInstanceId: null,
        previewGhost: null,
        manualMoveError: null,
        lastMoveValidation: null,
        isPlaying: false,
        shipmentMeta: payload.shipmentMeta
          ? { ...payload.shipmentMeta }
          : { ...prev.shipmentMeta, title: payload.title },
        historyPast: pushHistory(prev.historyPast, captureSnapshot(prev, 'inputs')),
        historyFuture: [],
      });

      void get().solveNow();
    },

    setContainer: (container: ContainerSpec): void => {
      const prev = get();
      set({
        activePresetId: null,
        container: cloneContainer(container),
        selectedInstanceId: null,
        previewGhost: null,
        manualMoveError: null,
        historyPast: pushHistory(prev.historyPast, captureSnapshot(prev, 'inputs')),
        historyFuture: [],
      });
      triggerDebouncedSolve();
    },

    updateContainer: (patch: Partial<ContainerSpec>): void => {
      const prev = get();
      const merged: ContainerSpec = {
        ...cloneContainer(prev.container),
        ...patch,
        axleSpec: patch.axleSpec
          ? { ...prev.container.axleSpec, ...patch.axleSpec }
          : { ...prev.container.axleSpec },
        obstacles: patch.obstacles
          ? patch.obstacles.map((o) => ({ ...o }))
          : prev.container.obstacles.map((o) => ({ ...o })),
      };
      set({
        activePresetId: null,
        container: merged,
        selectedInstanceId: null,
        previewGhost: null,
        manualMoveError: null,
        historyPast: pushHistory(prev.historyPast, captureSnapshot(prev, 'inputs')),
        historyFuture: [],
      });
      triggerDebouncedSolve();
    },

    applyVehicle: (containerId: string): void => {
      const vehicle = getContainerById(containerId);
      if (!vehicle) return;
      const prev = get();
      set({
        activePresetId: null,
        container: cloneContainer(vehicle),
        activeContainerIndex: 0,
        selectedInstanceId: null,
        previewGhost: null,
        manualMoveError: null,
        historyPast: pushHistory(prev.historyPast, captureSnapshot(prev, 'inputs')),
        historyFuture: [],
      });
      triggerDebouncedSolve();
    },

    setOptions: (patch: Partial<PackOptions>): void => {
      const prev = get();
      set({
        options: { ...prev.options, ...patch },
        selectedInstanceId: null,
        previewGhost: null,
        manualMoveError: null,
        historyPast: pushHistory(prev.historyPast, captureSnapshot(prev, 'inputs')),
        historyFuture: [],
      });
      triggerDebouncedSolve();
    },

    upsertItem: (item: CargoItemInput): void => {
      const prev = get();
      const normalized = normalizeCargoInvariant(item);
      const existingIdx = prev.items.findIndex((i) => i.id === normalized.id);
      const nextItems =
        existingIdx >= 0
          ? prev.items.map((existing, idx) => (idx === existingIdx ? normalized : existing))
          : [...prev.items, normalized];

      set({
        activePresetId: null,
        items: nextItems,
        manualMoveError: null,
        historyPast: pushHistory(prev.historyPast, captureSnapshot(prev, 'inputs')),
        historyFuture: [],
      });
      triggerDebouncedSolve();
    },

    removeItem: (itemId: string): void => {
      const prev = get();
      const nextItems = prev.items.filter((i) => i.id !== itemId);
      set({
        activePresetId: null,
        items: nextItems,
        selectedInstanceId: null,
        previewGhost: null,
        manualMoveError: null,
        historyPast: pushHistory(prev.historyPast, captureSnapshot(prev, 'inputs')),
        historyFuture: [],
      });
      triggerDebouncedSolve();
    },

    clearItems: (): void => {
      const prev = get();
      set({
        activePresetId: null,
        items: [],
        selectedInstanceId: null,
        previewGhost: null,
        manualMoveError: null,
        historyPast: pushHistory(prev.historyPast, captureSnapshot(prev, 'inputs')),
        historyFuture: [],
      });
      triggerDebouncedSolve();
    },

    bulkImportItems: (importedItems: CargoItemInput[], mode: 'replace' | 'append' = 'replace'): void => {
      const prev = get();
      const normalizedBatch = importedItems.map(normalizeCargoInvariant);
      const nextItems =
        mode === 'append' ? [...prev.items, ...normalizedBatch] : normalizedBatch;

      set({
        activePresetId: null,
        items: nextItems,
        activeContainerIndex: 0,
        selectedInstanceId: null,
        previewGhost: null,
        manualMoveError: null,
        historyPast: pushHistory(prev.historyPast, captureSnapshot(prev, 'inputs')),
        historyFuture: [],
      });
      triggerDebouncedSolve();
    },

    setTyrePattern: (itemId: string, pattern: TyrePattern): void => {
      const prev = get();
      const applyToAll = itemId === 'all' || itemId === '*';
      let changed = false;
      const nextItems = prev.items.map((item) => {
        if (item.shape === 'tyre' && (applyToAll || item.id === itemId)) {
          changed = true;
          return { ...item, tyrePattern: pattern };
        }
        return item;
      });

      if (!changed) return;

      set({
        items: nextItems,
        manualMoveError: null,
        historyPast: pushHistory(prev.historyPast, captureSnapshot(prev, 'inputs')),
        historyFuture: [],
      });
      triggerDebouncedSolve();
    },

    selectInstance: (instanceId: string | null): void => {
      set({
        selectedInstanceId: instanceId,
        previewGhost: null,
        manualMoveError: null,
        lastMoveValidation: null,
      });
    },

    setGhostPreview: (ghost: GhostPreview | null): void => {
      set({ previewGhost: ghost });
    },

    clearManualMoveError: (): void => {
      set({ manualMoveError: null, lastMoveValidation: null, previewGhost: null });
    },

    nudgeSelectedItem: (delta: { x?: number; y?: number; z?: number }): PlacementValidation => {
      const state = get();
      const containerLoad = state.packResult?.containers[state.activeContainerIndex];
      if (!state.packResult || !containerLoad || !state.selectedInstanceId) {
        return { valid: false, supportRatio: 0, reason: 'out_of_bounds' };
      }

      const target = containerLoad.placed.find(
        (p) => p.instanceId === state.selectedInstanceId,
      );
      if (!target) {
        return { valid: false, supportRatio: 0, reason: 'out_of_bounds' };
      }

      const nextPos = {
        x: target.x + (delta.x ?? 0),
        y: target.y + (delta.y ?? 0),
        z: target.z + (delta.z ?? 0),
        dx: target.dx,
        dy: target.dy,
        dz: target.dz,
        rotation: target.rotation,
      };

      const itemsById = new Map(state.items.map((item) => [item.id, item]));

      try {
        const validation = validateManualMove(
          target.instanceId,
          nextPos,
          containerLoad.container,
          containerLoad.placed,
          itemsById,
          state.options,
        );

        if (!validation.valid) {
          const message = formatValidationReason(validation.reason);
          set({
            manualMoveError: message,
            lastMoveValidation: validation,
            previewGhost: {
              x: nextPos.x,
              y: nextPos.y,
              z: nextPos.z,
              dx: nextPos.dx,
              dy: nextPos.dy,
              dz: nextPos.dz,
              valid: false,
              reason: message,
            },
          });
          return validation;
        }

        const snapshot = captureSnapshot(state, 'manual');
        const nextPlaced = containerLoad.placed.map((p) =>
          p.instanceId === target.instanceId
            ? {
                ...p,
                x: nextPos.x,
                y: nextPos.y,
                z: nextPos.z,
                supportRatio: validation.supportRatio,
              }
            : { ...p },
        );

        const nextPackResult = rebuildPackResultAfterManualEdit(
          state.packResult,
          state.activeContainerIndex,
          nextPlaced,
        );

        set({
          packResult: nextPackResult,
          manualMoveError: null,
          lastMoveValidation: validation,
          previewGhost: null,
          historyPast: pushHistory(state.historyPast, snapshot),
          historyFuture: [],
        });

        return validation;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        const failure: PlacementValidation = {
          valid: false,
          supportRatio: 0,
          reason: 'out_of_bounds',
        };
        set({
          manualMoveError: message,
          lastMoveValidation: failure,
        });
        return failure;
      }
    },

    rotateSelectedItem: (): PlacementValidation => {
      const state = get();
      const containerLoad = state.packResult?.containers[state.activeContainerIndex];
      if (!state.packResult || !containerLoad || !state.selectedInstanceId) {
        return { valid: false, supportRatio: 0, reason: 'out_of_bounds' };
      }

      const target = containerLoad.placed.find(
        (p) => p.instanceId === state.selectedInstanceId,
      );
      if (!target) {
        return { valid: false, supportRatio: 0, reason: 'out_of_bounds' };
      }

      const sourceCargo = state.items.find((i) => i.id === target.itemId);
      if (sourceCargo?.orientation === 'upright_no_rotate') {
        const forbidden: PlacementValidation = {
          valid: false,
          supportRatio: target.supportRatio,
          reason: 'out_of_bounds',
        };
        set({
          manualMoveError: 'Item orientation rule locks rotation (upright_no_rotate).',
          lastMoveValidation: forbidden,
        });
        return forbidden;
      }

      const nextRotation = YAW_ROTATION_MAP[target.rotation];
      const nextPos = {
        x: target.x,
        y: target.y,
        z: target.z,
        dx: target.dz,
        dy: target.dy,
        dz: target.dx,
        rotation: nextRotation,
      };

      const itemsById = new Map(state.items.map((item) => [item.id, item]));

      try {
        const validation = validateManualMove(
          target.instanceId,
          nextPos,
          containerLoad.container,
          containerLoad.placed,
          itemsById,
          state.options,
        );

        if (!validation.valid) {
          const message = formatValidationReason(validation.reason);
          set({
            manualMoveError: message,
            lastMoveValidation: validation,
            previewGhost: {
              x: nextPos.x,
              y: nextPos.y,
              z: nextPos.z,
              dx: nextPos.dx,
              dy: nextPos.dy,
              dz: nextPos.dz,
              valid: false,
              reason: message,
            },
          });
          return validation;
        }

        const snapshot = captureSnapshot(state, 'manual');
        const nextPlaced = containerLoad.placed.map((p) =>
          p.instanceId === target.instanceId
            ? {
                ...p,
                dx: nextPos.dx,
                dy: nextPos.dy,
                dz: nextPos.dz,
                rotation: nextPos.rotation,
                supportRatio: validation.supportRatio,
              }
            : { ...p },
        );

        const nextPackResult = rebuildPackResultAfterManualEdit(
          state.packResult,
          state.activeContainerIndex,
          nextPlaced,
        );

        set({
          packResult: nextPackResult,
          manualMoveError: null,
          lastMoveValidation: validation,
          previewGhost: null,
          historyPast: pushHistory(state.historyPast, snapshot),
          historyFuture: [],
        });

        return validation;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        const failure: PlacementValidation = {
          valid: false,
          supportRatio: 0,
          reason: 'out_of_bounds',
        };
        set({
          manualMoveError: message,
          lastMoveValidation: failure,
        });
        return failure;
      }
    },

    deletePlacedItem: (instanceId?: string): PlacementValidation => {
      const state = get();
      const targetId = instanceId ?? state.selectedInstanceId;
      const containerLoad = state.packResult?.containers[state.activeContainerIndex];
      if (!state.packResult || !containerLoad || !targetId) {
        return { valid: false, supportRatio: 0, reason: 'out_of_bounds' };
      }

      const target = containerLoad.placed.find((p) => p.instanceId === targetId);
      if (!target) {
        return { valid: false, supportRatio: 0, reason: 'out_of_bounds' };
      }

      const remaining = containerLoad.placed
        .filter((p) => p.instanceId !== targetId)
        .map((p) => ({ ...p }));

      const itemsById = new Map(state.items.map((item) => [item.id, item]));
      const targetTopY = target.y + target.dy;

      try {
        // Verify removing this item does not leave any upper item without gravity support
        for (const candidateAbove of remaining) {
          if (candidateAbove.y >= targetTopY - EPS * 10 && candidateAbove.y > EPS) {
            const check = validateManualMove(
              candidateAbove.instanceId,
              {
                x: candidateAbove.x,
                y: candidateAbove.y,
                z: candidateAbove.z,
                dx: candidateAbove.dx,
                dy: candidateAbove.dy,
                dz: candidateAbove.dz,
                rotation: candidateAbove.rotation,
              },
              containerLoad.container,
              remaining,
              itemsById,
              state.options,
            );
            if (!check.valid) {
              const reasonMsg =
                'Cannot remove supporting item: cargo resting above would lose gravity support.';
              set({
                manualMoveError: reasonMsg,
                lastMoveValidation: check,
              });
              return check;
            }
          }
        }

        const snapshot = captureSnapshot(state, 'manual');

        // Renumber stepIndex sequentially after removal
        remaining.forEach((p, idx) => {
          p.stepIndex = idx + 1;
        });

        // Track removed unit in unplaced summary
        const nextUnplaced = state.packResult.unplaced.map((u) => ({ ...u }));
        const existingUnplaced = nextUnplaced.find((u) => u.itemId === target.itemId);
        if (existingUnplaced) {
          existingUnplaced.unplacedQty += 1;
        } else {
          nextUnplaced.push({
            itemId: target.itemId,
            sku: target.sku,
            name: target.name,
            unplacedQty: 1,
            reason: 'no_space',
          });
        }

        const nextPackResult = rebuildPackResultAfterManualEdit(
          state.packResult,
          state.activeContainerIndex,
          remaining,
          nextUnplaced,
        );

        set({
          packResult: nextPackResult,
          selectedInstanceId:
            state.selectedInstanceId === targetId ? null : state.selectedInstanceId,
          currentStepCount: Math.min(state.currentStepCount, remaining.length),
          manualMoveError: null,
          lastMoveValidation: { valid: true, supportRatio: 1 },
          previewGhost: null,
          historyPast: pushHistory(state.historyPast, snapshot),
          historyFuture: [],
        });

        return { valid: true, supportRatio: 1 };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        const failure: PlacementValidation = {
          valid: false,
          supportRatio: 0,
          reason: 'insufficient_support',
        };
        set({
          manualMoveError: message,
          lastMoveValidation: failure,
        });
        return failure;
      }
    },

    undo: (): void => {
      const state = get();
      if (state.historyPast.length === 0) return;

      clearSolveDebounce();
      const previous = state.historyPast[state.historyPast.length - 1]!;
      const nextPast = state.historyPast.slice(0, -1);
      const currentSnap = captureSnapshot(state, previous.kind);
      const nextFuture = pushHistory(state.historyFuture, currentSnap);

      const restoredResult = clonePackResult(previous.packResult);
      const activePlacedCount =
        restoredResult?.containers[previous.activeContainerIndex]?.placed.length ?? 0;

      set({
        container: cloneContainer(previous.container),
        items: cloneItems(previous.items),
        options: { ...previous.options },
        packResult: restoredResult,
        activeContainerIndex: previous.activeContainerIndex,
        selectedInstanceId: previous.selectedInstanceId,
        currentStepCount: activePlacedCount,
        isPlaying: false,
        manualMoveError: null,
        lastMoveValidation: null,
        previewGhost: null,
        historyPast: nextPast,
        historyFuture: nextFuture,
      });

      if (!restoredResult) {
        triggerDebouncedSolve();
      }
    },

    redo: (): void => {
      const state = get();
      if (state.historyFuture.length === 0) return;

      clearSolveDebounce();
      const nextSnap = state.historyFuture[state.historyFuture.length - 1]!;
      const remainingFuture = state.historyFuture.slice(0, -1);
      const currentSnap = captureSnapshot(state, nextSnap.kind);
      const nextPast = pushHistory(state.historyPast, currentSnap);

      const restoredResult = clonePackResult(nextSnap.packResult);
      const activePlacedCount =
        restoredResult?.containers[nextSnap.activeContainerIndex]?.placed.length ?? 0;

      set({
        container: cloneContainer(nextSnap.container),
        items: cloneItems(nextSnap.items),
        options: { ...nextSnap.options },
        packResult: restoredResult,
        activeContainerIndex: nextSnap.activeContainerIndex,
        selectedInstanceId: nextSnap.selectedInstanceId,
        currentStepCount: activePlacedCount,
        isPlaying: false,
        manualMoveError: null,
        lastMoveValidation: null,
        previewGhost: null,
        historyPast: nextPast,
        historyFuture: remainingFuture,
      });

      if (!restoredResult) {
        triggerDebouncedSolve();
      }
    },

    setUnits: (lengthUnit: DisplayLengthUnit, weightUnit: DisplayWeightUnit): void => {
      set({ lengthUnit, weightUnit });
    },

    setLengthUnit: (lengthUnit: DisplayLengthUnit): void => {
      set({ lengthUnit });
    },

    setWeightUnit: (weightUnit: DisplayWeightUnit): void => {
      set({ weightUnit });
    },

    setColorMode: (colorMode: ColorMode): void => {
      set({ colorMode });
    },

    toggleXray: (force?: boolean): void => {
      set((s) => ({ xrayMode: typeof force === 'boolean' ? force : !s.xrayMode }));
    },

    setTireLoadMode: (tireLoadMode: TireLoadViewMode): void => {
      set({ tireLoadMode });
    },

    setMountIsoOnTrailer: (mountIsoOnTrailer: boolean): void => {
      set({ mountIsoOnTrailer });
    },

    setBodyStyle: (bodyStyle: ContainerBodyStyle): void => {
      set({ bodyStyle });
    },

    setThemeMode: (themeMode: StudioThemeMode): void => {
      writeStoredThemeMode(themeMode);
      set({ themeMode });
    },

    setStep: (stepCount: number): void => {
      const state = get();
      const maxSteps =
        state.packResult?.containers[state.activeContainerIndex]?.placed.length ?? 0;
      const clamped = Math.max(0, Math.min(maxSteps, Math.round(stepCount)));
      set({ currentStepCount: clamped });
    },

    setPlaying: (isPlaying: boolean): void => {
      set({ isPlaying });
    },

    setPlaybackSpeed: (playbackSpeed: 1 | 2 | 5): void => {
      set({ playbackSpeed });
    },

    setActiveContainer: (containerIndex: number): void => {
      const state = get();
      const total = state.packResult?.containers.length ?? 0;
      if (total === 0) {
        set({ activeContainerIndex: 0, currentStepCount: 0, selectedInstanceId: null });
        return;
      }
      const clamped = Math.max(0, Math.min(total - 1, containerIndex));
      const placedCount = state.packResult?.containers[clamped]?.placed.length ?? 0;
      set({
        activeContainerIndex: clamped,
        currentStepCount: placedCount,
        selectedInstanceId: null,
        previewGhost: null,
        manualMoveError: null,
        isPlaying: false,
      });
    },

    setShipmentMeta: (patch: Partial<ShipmentMeta>): void => {
      set((s) => ({
        shipmentMeta: {
          ...s.shipmentMeta,
          ...patch,
        },
      }));
    },

    getEntitlement: (): EntitlementCheckResult => {
      const state = get();
      if (!isSaasMonetizationEnabled()) {
        return checkEntitlementGate(state.items, state.options, 'pro_annual');
      }
      const effectiveTier = getEffectiveLicenseTier(state.license);
      if (effectiveTier === 'free' && state.license.tier !== 'free') {
        // License expired mid-session: clean up state asynchronously
        writeStoredLicense(FREE_LICENSE);
      }
      try {
        return checkEntitlementGate(state.items, state.options, effectiveTier);
      } catch {
        const totalItems = state.items.reduce((sum, i) => sum + i.quantity, 0);
        const skuCount = state.items.length;
        const isFree = effectiveTier === 'free';
        const exceededSkuLimit = isFree && skuCount > 3;
        const exceededItemLimit = isFree && totalItems > 40;
        const exceededContainerLimit = isFree && state.options.multiContainer;
        return {
          allowed: !exceededSkuLimit && !exceededItemLimit && !exceededContainerLimit,
          exceededSkuLimit,
          exceededItemLimit,
          exceededContainerLimit,
          skuCount,
          totalItems,
        };
      }
    },

    activateLicense: async (keyOrToken: string): Promise<LicenseActivationResult> => {
      const trimmed = keyOrToken.trim();
      if (!trimmed) {
        return {
          ok: false,
          tier: getEffectiveLicenseTier(get().license),
          error: 'Please enter a license key or entitlement token.',
        };
      }

      const apiBase = getApiBaseUrl();
      let remoteError: string | null = null;
      let serverRespondedInvalid = false;

      if (typeof fetch === 'function') {
        try {
          const response = await fetch(`${apiBase}/api/license/verify`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ licenseKey: trimmed }),
          });

          const contentType = response.headers.get('content-type') ?? '';
          if (contentType.includes('application/json')) {
            const data: unknown = await response.json();
            if (typeof data === 'object' && data !== null) {
              const rec = data as Record<string, unknown>;
              if (
                response.ok &&
                rec.valid === true &&
                typeof rec.tier === 'string' &&
                PAID_TIERS.has(rec.tier as LicenseTier)
              ) {
                const expiresAt = typeof rec.expiresAt === 'string' ? rec.expiresAt : null;
                const signedToken =
                  typeof rec.signedToken === 'string' ? rec.signedToken : null;
                const nextLicense: LicenseState = {
                  tier: rec.tier as LicenseTier,
                  key: trimmed,
                  expiresAt,
                  signedToken,
                };
                if (!isLicenseActive(nextLicense)) {
                  return {
                    ok: false,
                    tier: 'free',
                    error: 'This license key has expired.',
                  };
                }
                writeStoredLicense(nextLicense);
                set({ license: nextLicense });
                return { ok: true, tier: nextLicense.tier, expiresAt };
              }

              if (rec.valid === false) {
                serverRespondedInvalid = true;
                remoteError =
                  typeof rec.error === 'string'
                    ? rec.error
                    : 'Invalid or expired license key.';
              }
            }
          }
        } catch {
          remoteError =
            'Unable to reach license verification service (offline). Paste a signed entitlement token or check your connection.';
        }
      }

      // Offline / signed token fallback acceptance
      const parsedToken = tryParseSignedEntitlementToken(trimmed);
      if (parsedToken) {
        if (parsedToken.tier === 'free') {
          return {
            ok: false,
            tier: 'free',
            error: 'Signed entitlement token has expired.',
          };
        }
        writeStoredLicense(parsedToken);
        set({ license: parsedToken });
        return {
          ok: true,
          tier: parsedToken.tier,
          expiresAt: parsedToken.expiresAt,
        };
      }

      return {
        ok: false,
        tier: getEffectiveLicenseTier(get().license),
        error: serverRespondedInvalid
          ? (remoteError ?? 'Invalid or expired license key.')
          : (remoteError ?? 'License verification failed.'),
      };
    },

    claimCheckout: async (
      sid: string,
      opts?: { maxAttempts?: number; intervalMs?: number },
    ): Promise<CheckoutClaimResult> => {
      const cleanSid = sid.trim();
      if (!cleanSid || typeof fetch !== 'function') {
        return { claimed: false, error: 'Missing checkout session ID.' };
      }

      const maxAttempts = Math.max(1, Math.min(20, opts?.maxAttempts ?? 8));
      const intervalMs = Math.max(5, opts?.intervalMs ?? 1500);
      const apiBase = getApiBaseUrl();

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
          const response = await fetch(
            `${apiBase}/api/checkout/claim?sid=${encodeURIComponent(cleanSid)}`,
            {
              method: 'GET',
              headers: { accept: 'application/json' },
            },
          );

          const contentType = response.headers.get('content-type') ?? '';
          if (response.ok && contentType.includes('application/json')) {
            const data: unknown = await response.json();
            if (typeof data === 'object' && data !== null) {
              const rec = data as Record<string, unknown>;
              if (
                rec.ready === true &&
                typeof rec.tier === 'string' &&
                PAID_TIERS.has(rec.tier as LicenseTier)
              ) {
                const licenseKey =
                  typeof rec.licenseKey === 'string' ? rec.licenseKey : null;
                const expiresAt =
                  typeof rec.expiresAt === 'string' ? rec.expiresAt : null;
                const signedToken =
                  typeof rec.signedToken === 'string' ? rec.signedToken : null;

                const nextLicense: LicenseState = {
                  tier: rec.tier as LicenseTier,
                  key: licenseKey,
                  expiresAt,
                  signedToken,
                };

                if (isLicenseActive(nextLicense)) {
                  writeStoredLicense(nextLicense);
                  set({ license: nextLicense });
                  return {
                    claimed: true,
                    ...(licenseKey ? { licenseKey } : {}),
                    tier: nextLicense.tier,
                    expiresAt,
                  };
                }
              }
            }
          }
        } catch {
          // Transient network error during webhook poll; retry until maxAttempts
        }

        if (attempt < maxAttempts - 1) {
          await new Promise((resolve) => setTimeout(resolve, intervalMs));
        }
      }

      return {
        claimed: false,
        error: 'Payment confirmation still processing. If you received a license key, activate it directly.',
      };
    },

    deactivateLicense: (): void => {
      writeStoredLicense(FREE_LICENSE);
      set({ license: { ...FREE_LICENSE } });
    },

    unlockDemoPro: (): boolean => {
      if (getEnvVar('VITE_ENABLE_TEST_UNLOCK') !== 'true') {
        return false;
      }
      const expiresAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
      const testLicense: LicenseState = {
        tier: 'pro_monthly',
        key: 'LC3D-DEMO-TEST-PRO',
        expiresAt,
        signedToken: null,
      };
      writeStoredLicense(testLicense);
      set({ license: testLicense });
      return true;
    },

    saveLocalProject: (name?: string): SavedProjectRecord => {
      const state = get();
      const cleanName =
        name?.trim() || state.shipmentMeta.title.trim() || state.container.name;
      const record: SavedProjectRecord = {
        id: `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        name: cleanName,
        savedAt: new Date().toISOString(),
        container: cloneContainer(state.container),
        items: cloneItems(state.items),
        options: { ...state.options },
        shipmentMeta: { ...state.shipmentMeta, title: cleanName },
      };

      const nextList = [record, ...state.savedProjects].slice(0, MAX_SAVED_PROJECTS);
      writeStoredProjects(nextList);
      set({ savedProjects: nextList });
      return record;
    },

    loadLocalProject: (projectId: string): boolean => {
      const state = get();
      const target = state.savedProjects.find((p) => p.id === projectId);
      if (!target) return false;

      set({
        activePresetId: null,
        container: cloneContainer(target.container),
        items: cloneItems(target.items),
        options: { ...DEFAULT_PACK_OPTIONS, ...target.options },
        shipmentMeta: { ...target.shipmentMeta },
        activeContainerIndex: 0,
        selectedInstanceId: null,
        previewGhost: null,
        manualMoveError: null,
        isPlaying: false,
        historyPast: pushHistory(state.historyPast, captureSnapshot(state, 'inputs')),
        historyFuture: [],
      });

      void get().solveNow();
      return true;
    },

    deleteLocalProject: (projectId: string): void => {
      const nextList = get().savedProjects.filter((p) => p.id !== projectId);
      writeStoredProjects(nextList);
      set({ savedProjects: nextList });
    },

    getBestVehicleCandidates: (regionFilter: VehicleRegion | 'all' = 'all'): VehicleFitCandidate[] => {
      const state = get();
      try {
        return compareVehiclesForCargo(state.items, regionFilter, state.options);
      } catch {
        return [];
      }
    },
  };
});

// Trigger initial pack solve immediately upon store creation for instant zero-signup 3D load
void usePlannerStore.getState().solveNow();

// ---------------------------------------------------------------------------
// Typed Selectors & Convenience Hooks
// ---------------------------------------------------------------------------

export function selectActiveContainerLoad(state: PlannerStore): ContainerLoadResult | null {
  if (!state.packResult || state.packResult.containers.length === 0) {
    return null;
  }
  return (
    state.packResult.containers[state.activeContainerIndex] ??
    state.packResult.containers[0] ??
    null
  );
}

export function selectSelectedPlacedItem(state: PlannerStore): PlacedItem | null {
  if (!state.selectedInstanceId) return null;
  const active = selectActiveContainerLoad(state);
  if (!active) return null;
  return active.placed.find((p) => p.instanceId === state.selectedInstanceId) ?? null;
}

export function selectIsPro(state: PlannerStore): boolean {
  if (!isSaasMonetizationEnabled()) {
    return true;
  }
  return isLicenseActive(state.license);
}

export function selectEntitlement(state: PlannerStore): EntitlementCheckResult {
  return state.getEntitlement();
}

export function selectCanUndo(state: PlannerStore): boolean {
  return state.historyPast.length > 0;
}

export function selectCanRedo(state: PlannerStore): boolean {
  return state.historyFuture.length > 0;
}

export function useActiveContainerLoad(): ContainerLoadResult | null {
  return usePlannerStore(selectActiveContainerLoad);
}

export function useSelectedPlacedItem(): PlacedItem | null {
  return usePlannerStore(selectSelectedPlacedItem);
}

export function useIsPro(): boolean {
  return usePlannerStore(selectIsPro);
}

export function useEntitlement(): EntitlementCheckResult {
  return usePlannerStore((s) => {
    const tier = isSaasMonetizationEnabled() ? getEffectiveLicenseTier(s.license) : 'pro_annual';
    try {
      return checkEntitlementGate(s.items, s.options, tier);
    } catch {
      const totalItems = s.items.reduce((sum, i) => sum + i.quantity, 0);
      const skuCount = s.items.length;
      const isFree = tier === 'free';
      const exceededSkuLimit = isFree && skuCount > 3;
      const exceededItemLimit = isFree && totalItems > 40;
      const exceededContainerLimit = isFree && s.options.multiContainer;
      return {
        allowed: !exceededSkuLimit && !exceededItemLimit && !exceededContainerLimit,
        exceededSkuLimit,
        exceededItemLimit,
        exceededContainerLimit,
        skuCount,
        totalItems,
      };
    }
  });
}
