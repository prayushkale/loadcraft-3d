export type CargoShape = 'box' | 'pallet' | 'cylinder' | 'tyre';
export type OrientationRule = 'any' | 'upright' | 'upright_no_rotate' | 'flat_only';
export type TyrePattern = 'auto' | 'vertical' | 'horizontal' | 'cross_laced';
export type VehicleRegion = 'global_iso' | 'india_truck' | 'na_eu_trailer' | 'custom';
export type DisplayLengthUnit = 'mm' | 'cm' | 'm' | 'in' | 'ft';
export type DisplayWeightUnit = 'kg' | 'lb';

export interface ObstacleZone {
  id: string;
  label: string;
  x: number; y: number; z: number;      // min corner in mm
  dx: number; dy: number; dz: number;   // extents in mm
}

export type VehicleChassisType = 'iso_container' | 'rigid_truck' | 'tractor_semitrailer';
export type AxleGroupKind = 'steer' | 'drive' | 'trailer';

export interface AxleStationSpec {
  id: string;
  label: string;
  kind: AxleGroupKind;
  /** Longitudinal position in mm relative to container front bulkhead (X=0). May be negative when under a forward cab. */
  xMm: number;
  maxKg: number;
  dualTires: boolean;
  /** Maps back to the primary front/rear equilibrium pair. */
  group: 'front' | 'rear';
}

export interface AxleSpec {
  frontAxleXMm: number;       // distance from bulkhead (x=0) to front axle/kingpin
  rearAxleXMm: number;        // distance from bulkhead (x=0) to rear axle center
  maxFrontAxleKg: number;     // max allowable cargo + tare share on front axle
  maxRearAxleKg: number;      // max allowable cargo + tare share on rear axle
  tareWeightKg: number;       // empty container/truck body tare weight
  tareCogXMm: number;         // tare CoG along X (defaults to lengthMm * 0.48)
  chassisType?: VehicleChassisType;
  axleStations?: readonly AxleStationSpec[];
}

export interface AxleStationLoad {
  id: string;
  label: string;
  kind: AxleGroupKind;
  xMm: number;
  loadKg: number;
  maxKg: number;
  utilizationPct: number;
  leftWheelKg: number;
  rightWheelKg: number;
  dualTires: boolean;
  status: 'safe' | 'warning' | 'overloaded';
}

export interface DetailedAxleLoadResult extends AxleLoadResult {
  chassisType: VehicleChassisType;
  stations: AxleStationLoad[];
  leftSideKg: number;
  rightSideKg: number;
  leftSidePct: number;
  rightSidePct: number;
  lateralStatus: 'safe' | 'warning' | 'overloaded';
}

export interface ContainerSpec {
  id: string;
  name: string;
  shortName: string;
  region: VehicleRegion;
  lengthMm: number;           // internal usable X
  widthMm: number;            // internal usable Z
  heightMm: number;           // internal usable Y
  doorWidthMm: number;        // door opening width (<= widthMm)
  doorHeightMm: number;       // door opening height (<= heightMm)
  maxPayloadKg: number;       // max cargo weight
  chimneyGapMm: number;       // top clearance / air gap reserved under ceiling (default 0; e.g. 100mm for airflow/tyre chimney)
  wallMarginMm: number;       // side/bulkhead dunnage clearance (default 0)
  obstacles: ObstacleZone[];  // e.g. reefer bulkhead or wheel arches
  axleSpec: AxleSpec;
  costEstimateUsd?: number;   // indicative relative cost index for Best Vehicle Recommender
  notes?: string;
}

export interface CargoItemInput {
  id: string;
  sku: string;
  name: string;
  shape: CargoShape;
  // For 'box' | 'pallet': lengthMm, widthMm, heightMm
  // For 'cylinder': lengthMm = diameterMm, widthMm = diameterMm, heightMm = cylinderHeightMm
  // For 'tyre': lengthMm = outerDiameterMm, widthMm = outerDiameterMm, heightMm = treadWidthMm
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  rimDiameterMm?: number;     // tyres only (default outerDiameterMm * 0.55)
  weightKg: number;
  quantity: number;           // integer >= 1
  color: string;              // hex string e.g. '#3b82f6'
  orientation: OrientationRule;
  stackable: boolean;         // can OTHER items be placed on top of this item?
  fragile: boolean;           // if true, NOTHING can be placed on top (forces maxLoadOnTopKg = 0)
  maxLoadOnTopKg: number | null; // null = unlimited (up to container payload); 0 = non-stackable
  maxStackLayers: number | null; // optional cap on vertical stack count of same SKU
  stopNumber: number;         // 1 = first delivery stop (unloaded FIRST -> packed nearest rear door!)
  tyrePattern?: TyrePattern;  // tyres only (default 'auto')
  palletize?: boolean;        // if true and 2-stage palletization enabled, pack onto pallets first
}

export type RotationCode =
  | 'LWH' // dx=L, dy=H, dz=W (standard upright)
  | 'WLH' // dx=W, dy=H, dz=L (90° yaw upright)
  | 'LHW' // dx=L, dy=W, dz=H (tilted on side)
  | 'HLW' // dx=H, dy=W, dz=L
  | 'WHL' // dx=W, dy=L, dz=H
  | 'HWL'; // dx=H, dy=L, dz=W

export interface PlacedItem {
  instanceId: string;         // unique per placed unit e.g. `${itemId}#${idx}`
  itemId: string;
  sku: string;
  name: string;
  shape: CargoShape;
  color: string;
  stopNumber: number;
  weightKg: number;
  x: number; y: number; z: number;      // AABB min corner in mm
  dx: number; dy: number; dz: number;   // placed extents in mm
  rotation: RotationCode;
  tiltAngleDeg?: number;      // non-zero for cross-laced tyres (e.g., 35°)
  tyrePatternUsed?: Exclude<TyrePattern, 'auto'>;
  rimDiameterMm?: number;
  stepIndex: number;          // 1-based physical loading order (bulkhead -> door, floor -> ceiling)
  stepGroupId: number;        // grouped warehouse instruction step (consecutive same-SKU row/layer placements)
  supportRatio: number;       // 0..1 base area supported (1.0 when on floor y=0)
  loadAboveKg: number;        // computed cumulative load resting on top of this item
  containerIndex: number;     // 0-based container index for multi-container splits
}

export interface UnplacedItemSummary {
  itemId: string;
  sku: string;
  name: string;
  unplacedQty: number;
  reason: 'no_space' | 'weight_limit' | 'oversized_for_container' | 'door_clearance' | 'crush_constraint';
}

export interface CenterOfGravity {
  xMm: number; yMm: number; zMm: number;
  longitudinalPct: number;    // 0% = bulkhead, 50% = center, 100% = door
  lateralOffsetPct: number;   // -50% = far left, 0% = centered, +50% = far right
  isBalanced: boolean;        // |lateralOffsetPct| <= 10% and longitudinal within axle limits
}

export interface AxleLoadResult {
  cargoFrontKg: number;
  cargoRearKg: number;
  totalFrontKg: number;       // includes tare distribution
  totalRearKg: number;
  frontUtilizationPct: number;
  rearUtilizationPct: number;
  frontOverloaded: boolean;
  rearOverloaded: boolean;
  status: 'safe' | 'warning' | 'overloaded'; // warning >= 90%, overloaded > 100%
}

export interface LoadingStepGroup {
  stepGroupId: number;        // 1..K
  sku: string;
  name: string;
  color: string;
  stopNumber: number;
  count: number;
  instanceIds: string[];
  bayRangeMm: [number, number]; // [minX, maxX]
  layerYRangeMm: [number, number];
  instructionText: string;    // e.g. "Load 12x Carton A (Stop 2) upright at Bay 0.0m-1.8m, Floor Layer"
}

export interface TyrePatternComparison {
  pattern: Exclude<TyrePattern, 'auto'>;
  placedCount: number;
  volumeUtilizationPct: number;
  weightUtilizationPct: number;
  totalWeightKg: number;
}

export interface ContainerLoadResult {
  containerIndex: number;
  container: ContainerSpec;
  placed: PlacedItem[];
  stepGroups: LoadingStepGroup[];
  volumeUsedCbm: number;
  containerVolumeCbm: number;
  volumeUtilizationPct: number;
  weightUsedKg: number;
  weightUtilizationPct: number;
  cog: CenterOfGravity;
  axleLoad: AxleLoadResult;
  limitingFactor: 'volume' | 'weight' | 'balanced' | 'empty';
  tyreComparisons?: TyrePatternComparison[]; // populated when tyres are present
}

export interface UtilizationRecommendation {
  severity: 'info' | 'savings' | 'warning';
  headline: string;
  detail: string;
  suggestedContainerId?: string;
}

export interface PackOptions {
  multiContainer: boolean;         // if true, spawns extra containers until all valid items placed (cap 10)
  minSupportRatio: number;         // default 0.75
  enforceDoorClearance: boolean;   // default true
  prioritizeAxleBalance: boolean;  // default true
  palletizeEnabled: boolean;       // default false
  palletPresetId?: 'eur_1200x800' | 'us_1219x1016' | 'india_1200x1000';
  palletMaxHeightMm?: number;      // default 1600
  palletMaxWeightKg?: number;      // default 1000
}

export interface PackResult {
  containers: ContainerLoadResult[];
  unplaced: UnplacedItemSummary[];
  totalRequestedQty: number;
  totalPlacedQty: number;
  totalVolumeUsedCbm: number;
  overallVolumeUtilizationPct: number;
  totalWeightUsedKg: number;
  solverStrategyUsed: string;
  solveTimeMs: number;
  recommendations: UtilizationRecommendation[];
  verificationPassed: boolean;
  verificationErrors: string[];
}

export type LicenseTier = 'free' | 'day_pass' | 'pro_monthly' | 'pro_annual';
export type ColorMode = 'sku' | 'stop' | 'weight';

export interface BoxBounds {
  x: number; y: number; z: number;
  dx: number; dy: number; dz: number;
}

export interface CandidatePlacement extends BoxBounds {
  item: CargoItemInput;
  rotation: RotationCode;
}

export interface SupportCheckResult {
  supported: boolean;
  supportRatio: number;
  supporters: Array<{ placed: PlacedItem; contactArea: number }>;
  reason?: 'insufficient_support' | 'unstackable_supporter' | 'fragile_supporter' | 'crush_limit_exceeded' | 'max_stack_layers';
}

export interface PlacementValidation {
  valid: boolean;
  supportRatio: number;
  reason?: 'out_of_bounds' | 'chimney_gap' | 'door_clearance' | 'obstacle_collision' | 'overlap' | 'weight_limit' | SupportCheckResult['reason'];
}

export interface DemoPreset {
  id: string;
  name: string;
  description: string;
  containerId: string;
  chimneyGapMm?: number;
  options?: Partial<PackOptions>;
  items: CargoItemInput[];
}

export interface PalletPreset {
  id: 'eur_1200x800' | 'us_1219x1016' | 'india_1200x1000';
  name: string;
  lengthMm: number;
  widthMm: number;
  deckHeightMm: number;
  tareWeightKg: number;
}

export interface PalletBuildSummary {
  palletIndex: number;
  presetId: PalletPreset['id'];
  itemCount: number;
  totalHeightMm: number;
  totalWeightKg: number;
  skus: Array<{ sku: string; qty: number }>;
}

export interface VehicleFitCandidate {
  container: ContainerSpec;
  containersNeeded: number;
  placedQty: number;
  unplacedQty: number;
  volumeUtilizationPct: number;
  weightUtilizationPct: number;
  axleStatus: AxleLoadResult['status'];
  estimatedRelativeCost: number;
}

export interface EntitlementCheckResult {
  allowed: boolean;
  exceededSkuLimit: boolean;
  exceededItemLimit: boolean;
  exceededContainerLimit: boolean;
  skuCount: number;
  totalItems: number;
}

export interface ShipmentMeta {
  title: string;
  reference: string;
  companyName: string;
  logoDataUrl?: string;
}

export interface ReportSnapshotBundle {
  iso: string;
  side: string;
  top: string;
  stepSnapshots: Array<{ stepLabel: string; placedCount: number; dataUrl: string }>;
}

export interface GhostPreview extends BoxBounds {
  valid: boolean;
  reason?: string;
}

export interface SharedPlanPayload {
  v: 1;
  title: string;
  container: ContainerSpec;
  items: CargoItemInput[];
  options: PackOptions;
  shipmentMeta?: ShipmentMeta;
}

export interface ImportParseResult {
  items: CargoItemInput[];
  warnings: string[];
  skippedRows: number;
}
