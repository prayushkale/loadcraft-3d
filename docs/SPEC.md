# LoadCraft 3D — Complete Product, Physics, Architecture & Monetization Specification

- **Project Slug:** `loadcraft-3d`
- **Originating SIH Problem Statement:** `SIH-2019-T7F1FC088` (PS `SIH2019-430`, Bridgestone — *"Find Optimised pattern for arranging the tyres in a truck"*, AI Buildability `94/100`, Tier 1, 0 blockers) — **expanded into a commercial-grade 3D Container, Truck & Tyre Load Planner** competing directly against EasyCargo ($79/mo), Goodloading, and SeaRates.
- **Target Cost to Build & Host:** **$0 upfront / $0/month** on Cloudflare Pages + Cloudflare Workers + D1 free tier.
- **Last Locked:** 2026-12-11

---

## 1. Product Vision, Differentiation & Anti-Goals

### 1.1 The Problem We Solve
Exporters, freight forwarders, 3PL warehouses, domestic Indian transporters, and manufacturers lose **10–25% of container/truck cubic capacity** (or trigger costly axle-overload fines and damaged cargo) when loading by guesswork. Existing incumbents fail small-to-mid shippers in three ways:
1. **EasyCargo** ($79/mo/user, $799/yr, $97 min 10-day-pass bundle) has a dated industrial UI and forces account signup/billing friction before proving value.
2. **Goodloading** aggressively paywalls even custom dimensions during testing.
3. **SeaRates** lacks real constraints (crush weights, multi-stop LIFO, axle loads, tyre cross-lacing, warehouse step-by-step PDFs).
4. **None of them** combine **Global ISO Containers + Indian Commercial Trucks (14ft–32ft SXL/MXL) + Mixed Cartons/Pallets/Cylinders/Cross-Laced Tyres + Zero-Signup Instant 3D + Printable Warehouse PDF + $9 / ₹499 Pay-Per-Shipment Pricing**.

### 1.2 Goals (Must Ship in v1)
1. **Instant Zero-Signup "Aha!" Moment:** Opening `/` or `/app` immediately renders a live, packed 3D 40ft High Cube container (or preset vehicle) at 60 FPS with utilization KPIs, CoG/axle loads, and interactive orbit/step scrubbing — zero login wall.
2. **100% Fidelity to `SIH-2019-T7F1FC088` (Bridgestone Tyre Spec):** Custom vehicle dimensions + **chimney/ventilation clearance** + payload weight + dedicated **Tyre/Cylinder solver** comparing **Vertical**, **Horizontal (Hex/Grid Chimney)**, and **Cross-Laced / Herringbone Interlocking** patterns with under/over-utilization advice.
3. **Commercial B2B Packing Engine:** Mixed boxes, pallets (including optional 2-stage carton-to-pallet-to-container packing), cylinders/drums, and tyres; real constraints (`allowedOrientations`, `stackable`, `fragile`, `maxLoadOnTopKg`, `maxStackLayers`, multi-stop `stopNumber` LIFO door order); **multi-container auto-split**; and **1-click Best Vehicle Recommender**.
4. **Provable Physics & Stability:** Every single placed item passes deterministic bounds, non-overlap, obstacle avoidance, gravity support (`>= 75%` base contact), cumulative crush-weight propagation, payload cap, 3D Center of Gravity (CoG), and Front/Rear Axle Load equilibrium checks.
5. **Interactive Manual Nudge & Edit (Goodloading parity):** Click any item in 3D to inspect, nudge along X/Y/Z with live collision/gravity feedback, rotate 90°, delete, or Undo/Redo (`Ctrl+Z` / `Ctrl+Y`).
6. **Print-Grade Warehouse Loading Plan PDF (100% Client-Side):** Multi-page PDF with captured 3D multi-angle snapshots (Isometric, Side, Top, Rear Door), progressive step-by-step loading diagrams, color-coded SKU manifest, axle/CoG safety card, unplaced items list, and warehouse supervisor sign-off boxes.
7. **Zero-Friction Data Import & Warehouse Sharing:** Direct copy-paste from Excel/Google Sheets, `.csv` and `.xlsx` upload, downloadable template, JSON/CSV manifest export, instant URL-hash `#plan=...` sharing ($0), and Cloudflare D1 short share links `/view/:slug` so warehouse crews open read-only 3D steps on any phone without logging in.
8. **Day-1 Revenue Rails Built-In:** Clean Free vs Pro entitlement engine, Cloudflare Worker (Hono + D1) handling **Dodo Payments** (primary global MoR — USD + India INR/UPI) and **Razorpay** (optional India direct rail) HMAC-verified webhooks, signed license keys, and dedicated preloaded SEO landing routes (`/containers/20ft`, `/containers/40ft-hc`, `/trucks/32ft-sxl-mxl`, `/tyre-loading-calculator`, `/pricing`).

### 1.3 Explicit Non-Goals (Do NOT Build in v1)
- No user account password auth / OAuth database bloat (stateless license keys + localStorage saved projects + optional email-delivered license key on checkout).
- No live freight rate quoting, carrier booking, or ERP/SAP live connectors (export clean JSON/CSV instead).
- No Rust/WASM compilation pipeline in v1 (pure strict TypeScript inside a Web Worker runs 500–2,000 items in <80ms with zero cross-compile toolchain friction).
- No irregular non-convex 3D mesh (`.stl`/`.obj`) packing — support boxes, pallets, cylinders, and tyres.
- No fake social proof, invented customer logos, or unverified ROI claims in UI copy.

### 1.4 Anti-Goals (Failure Even If Tests Pass)
- Floating boxes in mid-air or overlapping geometry visible in 3D.
- Muddy, low-contrast 3D boxes where individual cartons blend together (every item MUST have crisp subtle edges + distinct high-contrast industrial palette).
- Unusable mobile/warehouse viewer or cut-off PDF tables.
- Blocking free users before they experience packing their own first few items (let them feel the magic on up to 3 SKU types / 40 items free!).

---

## 2. Universal Coordinate System, Units & Domain Data Model

### 2.1 Single Universal Coordinate System (Solver = Three.js = PDF = Tests)
- **Internal Storage Units:** Always **millimeters (`mm`)** for lengths and **kilograms (`kg`)** for mass.
- **Display/Input Units:** User toggleable between `Metric (mm / cm / m, kg)` and `Imperial (in / ft, lb)`. Conversion occurs strictly at UI boundaries (`packages/engine/src/units.ts`).
- **Right-Handed Axes (matches Three.js natively — zero axis flipping!):**
  - **`+X` (Length):** `0` = **Front Bulkhead (Cab/Nose wall)** → `container.lengthMm` = **Rear Loading Doors**.
  - **`+Y` (Height):** `0` = **Container Floor** → `container.heightMm` = **Ceiling**.
  - **`+Z` (Width):** `0` = **Left Wall (Driver/Port side looking from bulkhead)** → `container.widthMm` = **Right Wall**.
- **Placement Representation:** Every `PlacedItem` stores its **AABB min-corner `(x, y, z)`** and **oriented bounding extents `(dx, dy, dz)`** in `mm`.
  - In Three.js (`1 unit = 1 meter = 1000 mm`), mesh center is `((x + dx / 2) / 1000, (y + dy / 2) / 1000, (z + dz / 2) / 1000)`.
- **Tolerance Constant:** `EPS = 0.01` (`0.01 mm` for geometry comparisons; `0.001 kg` for mass comparisons).

### 2.2 Core TypeScript Interfaces (`packages/engine/src/types.ts`)

```ts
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

export interface AxleSpec {
  frontAxleXMm: number;       // distance from bulkhead (x=0) to front axle/kingpin
  rearAxleXMm: number;        // distance from bulkhead (x=0) to rear axle center
  maxFrontAxleKg: number;     // max allowable cargo + tare share on front axle
  maxRearAxleKg: number;      // max allowable cargo + tare share on rear axle
  tareWeightKg: number;       // empty container/truck body tare weight
  tareCogXMm: number;         // tare CoG along X (defaults to lengthMm * 0.48)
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
```

---

## 3. Verified Vehicle & Container Preset Catalog (`packages/engine/src/catalog.ts`)

Every dimension below is grounded in ISO 668 / verified Indian & NA/EU commercial freight specs:

| ID | Name | Region | Internal L × W × H (mm) | Door W × H (mm) | Max Payload (kg) | Tare (kg) | Front / Rear Axle X (mm) | Max Front / Rear Axle (kg) |
|---|---|---|---|---|---|---|---|---|
| `iso-20ft-gp` | 20ft Standard Container (GP) | `global_iso` | `5898 × 2352 × 2391` | `2340 × 2280` | `28330` | `2150` | `1000 / 4900` | `16000 / 16000` |
| `iso-40ft-gp` | 40ft Standard Container (GP) | `global_iso` | `12032 × 2352 × 2393` | `2340 × 2280` | `26780` | `3700` | `1200 / 10400` | `16000 / 18000` |
| `iso-40ft-hc` | 40ft High Cube (HC) | `global_iso` | `12032 × 2352 × 2698` | `2340 × 2585` | `28600` | `3900` | `1200 / 10400` | `16500 / 18500` |
| `iso-45ft-hc` | 45ft High Cube (HC) | `global_iso` | `13556 × 2352 × 2698` | `2340 × 2585` | `27700` | `4800` | `1300 / 11800` | `16500 / 18500` |
| `iso-20ft-reefer` | 20ft Reefer (Refrigerated) | `global_iso` | `5444 × 2268 × 2272` | `2268 × 2216` | `27400` | `3080` | `1000 / 4500` | `16000 / 16000` |
| `iso-40ft-reefer` | 40ft High Cube Reefer | `global_iso` | `11583 × 2294 × 2557` | `2294 × 2535` | `29520` | `4480` | `1200 / 10000` | `17000 / 19000` |
| `na-53ft-dry` | 53ft North America Dry Van | `na_eu_trailer` | `16002 × 2515 × 2794` | `2489 × 2743` | `20412` | `6800` | `914 / 13106` | `15422 / 15422` |
| `eu-136m-mega` | 13.6m Euro Mega Trailer | `na_eu_trailer` | `13600 × 2480 × 2950` | `2480 × 2900` | `24000` | `6700` | `1600 / 10500` | `12000 / 21000` |
| `in-7ft-ace` | India 7ft Mini (Tata Ace) | `india_truck` | `2134 × 1463 × 1524` | `1463 × 1524` | `750` | `850` | `300 / 1700` | `750 / 1050` |
| `in-8ft-pickup` | India 8ft Pickup (Bolero) | `india_truck` | `2438 × 1524 × 1524` | `1524 × 1524` | `1500` | `1350` | `350 / 1950` | `1200 / 1800` |
| `in-14ft-lcv` | India 14ft Eicher LCV | `india_truck` | `4267 × 1829 × 1829` | `1829 × 1829` | `4000` | `3200` | `600 / 3400` | `3000 / 5000` |
| `in-17ft-truck` | India 17ft Closed Truck | `india_truck` | `5182 × 1981 × 1981` | `1981 × 1981` | `5000` | `3800` | `700 / 4100` | `3500 / 6000` |
| `in-19ft-truck` | India 19ft Closed Truck | `india_truck` | `5791 × 2134 × 2134` | `2134 × 2134` | `7000` | `4500` | `800 / 4600` | `4500 / 8000` |
| `in-20ft-container` | India 20ft Closed Container | `india_truck` | `6096 × 2438 × 2438` | `2400 × 2380` | `8000` | `5000` | `900 / 4900` | `5000 / 9000` |
| `in-22ft-truck` | India 22ft Closed Truck | `india_truck` | `6706 × 2286 × 2286` | `2250 × 2250` | `9000` | `5500` | `950 / 5400` | `5500 / 10000` |
| `in-32ft-sxl` | India 32ft SXL (Single Axle, 8ft H) | `india_truck` | `9754 × 2438 × 2438` | `2400 × 2380` | `7500` | `7000` | `1100 / 7800` | `6000 / 10200` |
| `in-32ft-sxl-hq` | India 32ft SXL High Cube (10ft H) | `india_truck` | `9754 × 2438 × 3048` | `2400 × 2980` | `7500` | `7500` | `1100 / 7800` | `6000 / 10200` |
| `in-32ft-mxl` | India 32ft MXL (Multi Axle, 8ft H) | `india_truck` | `9754 × 2438 × 2438` | `2400 × 2380` | `16000` | `9000` | `1100 / 7800` | `6500 / 19000` |
| `in-32ft-mxl-hq` | India 32ft MXL High Cube (10ft H) | `india_truck` | `9754 × 2438 × 3048` | `2400 × 2980` | `16000` | `9500` | `1100 / 7800` | `6500 / 19000` |

Note: Reefer presets default to `chimneyGapMm: 100` (mandatory top airflow clearance); dry containers default to `0` (user-editable for Bridgestone chimney clearance!).

---

## 4. Packing Algorithms & Physics Specification

### 4.1 Hard Physical Invariants (`packages/engine/src/physics.ts`)
Every candidate placement `(x, y, z, dx, dy, dz)` MUST satisfy ALL 6 invariants:
1. **Usable Envelope Bounds:**
   - `x >= wallMarginMm`, `x + dx <= lengthMm - wallMarginMm`
   - `y >= 0`, `y + dy <= heightMm - chimneyGapMm`
   - `z >= wallMarginMm`, `z + dz <= widthMm - wallMarginMm`
   - If `enforceDoorClearance`: `dz <= doorWidthMm` and `dy <= doorHeightMm`.
   - Must NOT intersect any `container.obstacles` AABB.
2. **Strict Non-Overlap:** For every existing placed item `b` in the same container, at least one axis separates them by `>= -EPS`:
   `x + dx <= b.x + EPS || b.x + b.dx <= x + EPS || y + dy <= b.y + EPS || b.y + b.dy <= y + EPS || z + dz <= b.z + EPS || b.z + b.dz <= z + EPS`.
   *(Explicit exception for Bridgestone cross-laced tyres: when BOTH items have `tyrePatternUsed === 'cross_laced'`, verify 3D center-to-center distance `>= Math.min(treadWidth * 0.55, outerDiameter * 0.25)` so interlocked angled tyres nest physically inside adjacent hollow rim cavities without triggering false AABB overlap errors; ALL other pairs including box–tyre enforce strict AABB separation!)*
3. **Gravity & Support Area (`y > EPS`):**
   - Collect all existing items `s` where `| (s.y + s.dy) - y | <= EPS` and XZ overlap area `overlapXZ(newItem, s) > EPS`.
   - Total supported area `sum(overlapXZ) / (dx * dz) >= options.minSupportRatio` (default `0.75`).
   - Center-of-footprint check: `(x + dx/2, z + dz/2)` must lie within `[minSupportX - EPS, maxSupportX + EPS] × [minSupportZ - EPS, maxSupportZ + EPS]`.
4. **Stackability & Fragility:** Every supporting item `s` MUST have `s.stackable === true` and `s.fragile === false`.
5. **Recursive Cumulative Crush-Weight Check:**
   - Distribute new item's mass `w` across supporting items `s_i` proportional to `overlapXZ(newItem, s_i) / totalSupportedArea`.
   - Propagate recursively downward through all indirect supporters to the floor (`y = 0`) using a DAG traversal (memoized or topological order by descending `y`).
   - Reject placement if ANY item `u` would have `u.loadAboveKg + deltaLoad(u) > u.maxLoadOnTopKg` (when `u.maxLoadOnTopKg !== null`).
6. **Container Max Payload:** `totalWeightKg + item.weightKg <= container.maxPayloadKg`.

### 4.2 Center of Gravity & Axle Load Math (`packages/engine/src/axle.ts`)
- For `N` placed items with mass `m_i` and center `(cx_i, cy_i, cz_i)`:
  - `M = sum(m_i)` (cargo total mass).
  - `cogX = sum(m_i * cx_i) / M`, `cogY = sum(m_i * cy_i) / M`, `cogZ = sum(m_i * cz_i) / M`.
  - `longitudinalPct = (cogX / container.lengthMm) * 100`.
  - `lateralOffsetPct = ((cogZ - container.widthMm / 2) / container.widthMm) * 100`.
- **Static Lever-Arm Equilibrium (Axle Load):**
  - Wheelbase `WB = rearAxleXMm - frontAxleXMm` (guard `WB > 0`).
  - For any mass `m` at position `x`:
    - `rearShare = clamp((x - frontAxleXMm) / WB, 0, 1.25) * m` (allows overhang cantilever > 1.0!)
    - `frontShare = m - rearShare`.
  - Compute separately for cargo (`cargoFrontKg`, `cargoRearKg`) and tare (`tareFrontKg`, `tareRearKg`), then sum to `totalFrontKg`, `totalRearKg`.
  - `frontUtilizationPct = (totalFrontKg / maxFrontAxleKg) * 100`, `rearUtilizationPct = (totalRearKg / maxRearAxleKg) * 100`.
  - `status`: `'overloaded'` if either `> 100%`, `'warning'` if either `>= 90%` or `|lateralOffsetPct| > 12%`, else `'safe'`.

### 4.3 Multi-Strategy Extreme-Point 3D Packing Engine (`packages/engine/src/packer.ts`)
1. **Multi-Stop Ordering (LIFO Physical Guarantee):**
   - Group items by `stopNumber` **descending** (`Stop N` first → packed deepest at bulkhead `x = 0`; `Stop 1` last → packed nearest rear doors `x = lengthMm` so Stop 1 unloads first without digging!).
   - Within each stop group, test 4 ordering portfolios:
     - `strategy_volume_heavy`: sort by `(fragile ? 1 : 0)` asc, `volume * (weightKg^0.25)` desc.
     - `strategy_base_area`: sort by `(fragile ? 1 : 0)` asc, `(lengthMm * widthMm)` desc, `weightKg` desc.
     - `strategy_weight_first`: sort by `(fragile ? 1 : 0)` asc, `weightKg` desc, `volume` desc (best for keeping CoG low!).
     - `strategy_height_layers`: group by `heightMm` desc, then `baseArea` desc (forms flat shelves for superior stackability!).
2. **Extreme Points (EP) Generation & Pruning:**
   - Start with `EPs = [{ x: wallMarginMm, y: 0, z: wallMarginMm }]` (plus obstacle top/side corners if obstacles exist).
   - After placing item `p` at `(x, y, z, dx, dy, dz)`, generate up to 6 projected extreme points:
     - `(x + dx, y, z)`, `(x, y + dy, z)`, `(x, y, z + dz)`
     - Plus floor/wall projections dropping `(x + dx, y, z)` and `(x, y, z + dz)` down to the highest surface beneath them (`y_drop`), and projecting left to nearest wall/item (`z_proj`)!
   - Deduplicate EPs within `1 mm` and discard EPs inside existing items or outside bounds.
3. **Candidate Scoring Function (Deterministic, Fast):**
   For each valid `(EP, allowedRotation)`:
   - Primary term: **Bulkhead-first + Floor-first** (`score = ep.x * 10 + ep.y * 6 + ep.z * 1.5`) — keeps load tightly packed against bulkhead (`x = 0`) and low to floor (`y = 0`).
   - Contact Bonus: subtract bonus for touching container walls, floor, or adjacent boxes (maximizes interlocking stability!).
   - CoG / Axle Balance Term (when `prioritizeAxleBalance` is true): penalize lateral shift away from `widthMm / 2` and longitudinal shift that pushes axle utilization over 85%.
   - Same-SKU Affinity Bonus: slight bonus when placing next to an identical SKU (produces clean, human-loadable warehouse columns instead of scrambled confetti!).
4. **Stop-Zone Wall Enforcement:** When transitioning from Stop `k` to Stop `k-1`, prefer placing Stop `k-1` items at `x >= stopZoneBoundaryX` where possible so unloading Stop 1 never requires moving Stop 2 cargo!
5. **Best-of-Portfolio Selection & Multi-Container Loop:**
   - Run all 4 strategies for the active container, pick the winner with highest `(placedVolumeCbm * 1000 - (axleOverloaded ? 50000 : 0) - |lateralOffsetPct| * 10)`.
   - If `options.multiContainer` and items remain unplaced (and aren't individually oversized), open container `k + 1` (up to max 10 containers) and repeat.

### 4.4 Dedicated Bridgestone Tyre & Cylinder Engine (`packages/engine/src/tyreSolver.ts`)
When an input manifest contains `shape === 'tyre'` items (pure tyre manifest OR tyre items packed cleanly in bays):
- **Pattern 1 — `vertical` (Upright Rows):**
  - Tyres stand vertically (`dy = D`, `dx = T`, `dz = D` or rotated `dx = D`, `dz = T`) in tight columns from floor to usable height `H - chimneyGapMm`.
- **Pattern 2 — `horizontal` (Hexagonal Close-Packed Chimneys):**
  - Tyres lie flat (`dy = T`), stacked vertically `floor(usableH / T)` high per chimney stack.
  - Across the XZ floor plane, compare rectangular grid (`pitch = D`) vs **hexagonal close packing** (`rowPitch = D * Math.sqrt(3) / 2`, alternating rows shifted by `D / 2`) — automatically picks whichever fits more stacks!
- **Pattern 3 — `cross_laced` (Bridgestone Herringbone / Riced Lacing!):**
  - Industry-standard tyre container lacing used by Bridgestone/Michelin/Apollo:
    - Base starter tyre lies flat at bulkhead (`y = 0`, `dy = T`).
    - Subsequent tyres lean at tilt angle `θ = 35°` (clamped so `D * sin(θ) + T * cos(θ)` fits within layer height) with longitudinal advance `stepX = T / sin(θ) * 0.62` (nesting the lower sidewall into the previous tyre's hollow rim cavity `rimDiameterMm`), alternating tilt polarity across layers so tyres interlock tightly!
    - Vertical layer pitch `layerY = D * sin(θ) * 0.82 + T * cos(θ) * 0.5`.
    - Strictly bounded by `usableL`, `usableW`, `usableH = heightMm - chimneyGapMm`, and `maxPayloadKg`!
- **Auto Comparison Mode (`tyrePattern === 'auto'`):**
  - Runs all 3 patterns, populates `containerResult.tyreComparisons` with exact counts & utilization %, and selects the highest-capacity valid pattern!
  - Users can also click `Vertical` / `Horizontal` / `Cross-Laced` radio pills in the UI to visually compare all 3 patterns in 3D instantaneously!
- **Mixed Manifest Partitioning (Boxes + Tyres Together):**
  - When a manifest contains BOTH `tyre` items and `box`/`pallet`/`cylinder` items, `packLoadPlan()` packs standard items first from bulkhead (`x = wallMarginMm`), computes `bayBoundaryX = max(p.x + p.dx)`, and invokes `solveTyresAutoCompare()` strictly in the remaining rear bay `[bayBoundaryX, lengthMm - wallMarginMm]` using remaining payload budget `maxPayloadKg - standardWeightKg`. This guarantees zero overlap between cartons and cross-laced tyres and 100% pass on `verifyContainerLoad()`.

### 4.5 2-Stage Palletization (`packages/engine/src/palletizer.ts`)
- Presets: `EUR (1200 × 800 × 144 mm, tare 25 kg)`, `US GMA (1219 × 1016 × 144 mm, tare 22 kg)`, `India Standard (1200 × 1000 × 150 mm, tare 25 kg)`.
- When `palletizeEnabled` is true:
  - Packs all `palletize !== false` cartons (`shape === 'box'`) onto virtual pallet containers (`length = pallet.L, width = pallet.W, height = palletMaxHeightMm - pallet.H`, `maxPayload = palletMaxWeightKg - pallet.tareKg`) using the same core packer.
  - Emits composite `pallet` cargo units (`height = pallet.H + maxStackedBoxY`, `weight = pallet.tareKg + sum(boxWeights)`, `stackable = false` by default unless configured) into the main container solver!

### 4.6 Loading Sequence Grouping & Under/Over-Utilization Advisor (`packages/engine/src/advisor.ts`)
- **Step Grouping:** Sort placed items strictly in physical loading order: `x` bucket (500mm bays, ascending from bulkhead `0` to door `L`) → `y` (floor up) → `z` (left to right). Merge consecutive same-SKU items in the same bay/layer into a `LoadingStepGroup` with plain English instructions (*"Step 3: Load 8× 205/55R16 Tyres (Cross-Laced) at Bay 1.2m–2.4m, Layer 1"*).
- **Smart Recommendations (`advisor.ts`):**
  - If `volumeUtilizationPct < 60%` and `weightUtilizationPct < 60%` and a smaller vehicle in the same region fits 100% of items safely → emit `savings` card (*"Under-utilized (48% vol): 100% of this load fits inside a 20ft Standard Container (84% vol), saving significant freight cost."*) with a 1-click **"Switch Vehicle"** button!
  - If `volumeUtilizationPct > 85%` and `weightUtilizationPct < 45%` on `32ft MXL` → emit `savings` card (*"Cargo cubes out before weight limit: switch to 32ft SXL High Cube to save multi-axle truck hire cost."*).
  - If `axleLoad.status === 'overloaded'` or `weight_limit` unplaced items → emit `warning` card recommending higher-payload vehicle (e.g. `32ft SXL` → `32ft MXL`) or enabling **Auto-Rebalance Heavy Items**.

---

## 5. Three.js 3D Visualization & Interactive Studio (`apps/web/src/three/`)

Follows `threejs-fundamentals` (Three.js r186+):
- **Renderer:** `THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true })`, `pixelRatio = Math.min(window.devicePixelRatio, 2)`, `toneMapping = THREE.ACESFilmicToneMapping`, `shadowMap.enabled = true`, `shadowMap.type = THREE.PCFShadowMap`.
- **Lighting:** Studio warehouse lighting — soft neutral-cool background (`#0f172a` dark engineering studio OR crisp `#f8fafc` blueprint light mode for PDF snapshot captures!), `HemisphereLight`, directional key light casting soft shadows onto container floor, subtle rim light so box depth pops immediately.
- **Container 3D Shell:**
  - Textured subtle metallic floor plane with **1-meter metric (or 2-ft imperial) bay ruler lines** and distance markings (`0m`, `2m`, `4m`...) along the container floor.
  - Translucent steel frame beams + subtle semi-transparent side/roof glass panels + highlighted **FRONT BULKHEAD** plate (`X=0`) and open hinged **REAR DOORS** frame (`X=L`) so orientation is unmistakable at a glance!
  - If `chimneyGapMm > 0`, render a crisp dashed amber ceiling-clearance plane at `Y = heightMm - chimneyGapMm`.
  - Render axle markers underneath the chassis (`Front Axle`, `Rear Axle`) colored Green/Amber/Red by live load %.
  - Render a glowing 3D **Center of Gravity (CoG) sphere + vertical plumb line** to the floor!
- **Cargo Rendering (High-Craft + 60 FPS):**
  - **Boxes & Pallets:** `BoxGeometry` with crisp `EdgesGeometry` (`LineSegments`, subtle dark border) + PBR matte cardboard/industrial material; pallets include visible wooden deck + 3 bottom runners!
  - **Cylinders / Drums:** `CylinderGeometry(r, r, h, 24)` oriented accurately to `RotationCode` with metallic rim accents.
  - **Tyres:** Custom rubber torus/lathe geometry (`ExtrudeGeometry` annular ring with realistic sidewall chamfer & dark charcoal tread + subtle steel/void center) tilted accurately by `tiltAngleDeg` for Bridgestone cross-laced visual clarity!
  - **Performance:** Group static repeated meshes or use `InstancedMesh` when `placed.length > 250`, calling `computeBoundingSphere()` after updates.
  - **Memory Hygiene:** Strict `disposeSceneGroup(group)` disposing every geometry, material, and texture before every re-pack, plus `renderer.setAnimationLoop(null); renderer.dispose();` on component unmount.
- **Interactive Features:**
  - Smooth `OrbitControls` with quick camera preset buttons (`Iso`, `Side`, `Top`, `Rear Door`, `Bulkhead`, `Reset`).
  - **Step-by-Step Loading Scrubber:** Slider (`0 .. placed.length`) + Play/Pause (`1x / 2x / 5x` speed) + "By Step Group" vs "Item by Item" mode; items beyond current step fade out or hide cleanly!
  - **Color Modes:** `By SKU`, `By Delivery Stop`, `By Weight Heatmap`, `X-Ray (35% opacity)` toggle.
  - **Raycasting Hover & Click Inspector:** Hover highlights item wireframe + floating HUD chip; clicking selects item and opens the **Manual Edit Panel** (Nudge `±X / ±Z / ±Y`, Rotate 90°, Delete item, Undo/Redo) with live `validateManualMove()` green/red bounding-box feedback!
- **Snapshot Capture API (For PDF Export):**
  - `controller.captureReportSnapshots(plan)` temporarily switches to a crisp **white studio blueprint background**, renders and captures `dataURL` PNGs (`1200×750`) from:
    1. Isometric 3/4 view (100% loaded)
    2. Side elevation orthographic/low-FOV view (showing layer heights + CoG + axles)
    3. Top-down plan view (showing floor layout + lateral balance)
    4. Progressive step thumbnails (up to 6 evenly spaced loading milestones: e.g. Step 1, Step 2, ... Final)
  - Then restores the user's exact camera pose and background instantaneously!

---

## 6. UI/UX Architecture & Visual Craft (`apps/web`)

### 6.1 Aesthetic Direction
- **Theme:** Industrial Precision CAD / Modern Logistics Cockpit (inspired by Linear + Goodloading + Autodesk Web Viewer — clean slate/zinc dark-chrome controls paired with high-clarity bright/studio 3D viewport, crisp monospace numbers for `mm / kg / CBM / %`, zero generic purple AI gradients!).
- **Responsive Layout:**
  - **Top Command Bar (52px):** Brand mark (`LoadCraft 3D`) · Demo Preset Quick-Picker dropdown · Vehicle Selector pill · Metric/Imperial toggle · **Best Vehicle Fit** button · **Share 3D Link** button · **Export PDF** primary CTA · **Pro / Unlock** status pill.
  - **3-Pane Studio Workspace (Full Viewport Height `100dvh`):**
    - **Left Dock (`360px` collapsible):** 3 crisp tabs:
      1. `Vehicle` (Region filter: Global ISO / India Trucks / NA-EU / Custom; custom L×W×H, payload, chimney gap, door dims, obstacles; 2-Stage Palletization toggle).
      2. `Cargo` (Quick-add SKU form + compact SKU list with color chips, shape selector `Box/Pallet/Cylinder/Tyre`, quantity stepper, constraints popover `Upright/Fragile/MaxLoad/Stop#/TyrePattern` + **Bulk Import Modal** for Excel Copy-Paste / CSV / `.xlsx` + download sample CSV).
      3. `Settings` (Multi-container split toggle, Auto-rebalance heavy items, Min support %, Company name & Shipment Ref for PDF header).
    - **Center 3D Viewport (Flex 1):** Full-bleed interactive Three.js canvas with floating minimal overlays:
      - Top-left: Camera view pills (`Iso`, `Side`, `Top`, `Door`) + Color mode pills (`SKU`, `Stop`, `Weight`, `X-Ray`) + Container Switcher tabs (`Container 1`, `Container 2`...) when multi-container!
      - Bottom-center: **Loading Sequence Player** (`Play/Pause`, step scrubber, current step instruction callout).
      - Bottom-right (when item clicked): Compact **Manual Nudge & Inspect Card** (`±50mm`, `Rotate 90°`, `Undo`, `Remove`).
    - **Right Telemetry & Recommendations Rail (`310px` collapsible):**
      - Big scannable KPIs: **Volume Utilization %** (ring/bar + `CBM`), **Weight Utilization %** (`kg / max`), **Items Placed (`placed / total`)**.
      - **Axle Load & Center of Gravity Card:** Visual mini truck silhouette showing Front vs Rear Axle % bars + Lateral L/R balance gauge + Green/Amber/Red badge.
      - **Bridgestone Tyre Pattern Matrix** (auto-visible whenever tyres are in manifest — 1-click toggle between `Vertical`, `Horizontal`, `Cross-Laced` showing exact tyre count gain!).
      - **Smart Advisor Cards:** Under/over-utilization alerts with 1-click "Switch to Recommended Vehicle".
      - **Unplaced Items Alert** (if any, with exact reason: `oversized`, `weight_limit`, `no_space`).
      - **Step-by-Step Loading List** (clicking any step jumps the 3D scrubber directly to that step!).

### 6.2 Dedicated Routes (Zero-Friction + High-Intent SEO)
- `/` — **Studio App First** with a sleek dismissible 1-line hero strip (*"3D Container & Truck Load Planner — Pack 15% more cargo, check axle loads & print warehouse PDFs. No signup required."*) OR dedicated `/landing`? **Decision locked:**
  - **`/` opens directly into the live 3D Planner loaded with the 40ft HC Export Mixed Cartons demo** (with a subtle dismissible top welcome banner + 1-click `Try Your Own Cargo` / `Pricing` buttons) — zero friction, instant product proof in <1 second!
  - **`/pricing`** — Clean transparent pricing comparison page (`Free` vs `$9 / ₹499 24-Hr Day Pass` vs `$29/mo / ₹1,999/mo Pro` vs `$249/yr / ₹16,999/yr Annual` + side-by-side comparison vs EasyCargo $79/mo + License Key activation box + FAQ).
  - **`/view/:slug`** (and `#plan=<lz-compressed>`) — **Mobile-First Warehouse Floor Viewer** (read-only 3D + big touch-friendly Prev Step / Next Step buttons + step checklist + Download PDF button — zero clutter so dock workers use it on a phone!).
  - **Preloaded High-Intent SEO Calculator Routes** (render clean SEO header + preloaded live 3D workspace + FAQ/spec table below fold):
    - `/containers/20ft-container-load-calculator` (preloads `iso-20ft-gp`)
    - `/containers/40ft-hc-container-load-calculator` (preloads `iso-40ft-hc`)
    - `/trucks/32ft-sxl-mxl-load-calculator` (preloads `in-32ft-mxl` + SXL vs MXL comparison demo)
    - `/tyre-truck-loading-calculator` (preloads `in-32ft-mxl` + Bridgestone Tyre Cross-Lacing demo)

---

## 7. Monetization, Entitlements & Cloudflare Backend (`apps/worker`)

### 7.1 Pricing Tiers & Exact Feature Gates (`packages/engine/src/entitlements.ts`)

| Capability | Free (`$0` — No Signup) | Day Pass (`$9` / `₹499` · 24h) | Pro Monthly (`$29/mo` / `₹1,999/mo`) | Pro Annual (`$249/yr` / `₹16,999/yr`) |
|---|---|---|---|---|
| All 19+ ISO & Indian Vehicles + Custom | Yes | Yes | Yes | Yes |
| Interactive 3D + Step Player + Axle/CoG | Yes | Yes | Yes | Yes |
| Max SKU types / Total Items per plan | **3 SKUs / 40 items** | **Unlimited (up to 2,500)** | **Unlimited (up to 2,500)** | **Unlimited (up to 2,500)** |
| Multi-Container Auto-Split | 1 container max | Up to 10 containers | Up to 10 containers | Up to 10 containers |
| Excel / CSV Bulk Import | First 3 SKUs preview | Full unlimited | Full unlimited | Full unlimited |
| Warehouse PDF Export | 1-page watermarked summary | **Full multi-page unwatermarked + step diagrams** | **Full + Custom Company Branding** | **Full + Custom Company Branding** |
| Shareable 3D Warehouse Link | URL-hash (small plans) | **Short `/view/:slug` cloud links (30d)** | **Short links (1yr) + Saved Templates** | **Short links (1yr) + Saved Templates** |
| JSON / CSV Packing Coordinates Export | No | Yes | Yes | Yes |

### 7.2 Cloudflare Worker + D1 Architecture (`apps/worker`)
- **Runtime:** Cloudflare Workers (`Hono` router) + Cloudflare D1 SQLite database.
- **Database Schema (`apps/worker/migrations/0001_init.sql`):**
  ```sql
  CREATE TABLE IF NOT EXISTS licenses (
    license_key TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    tier TEXT NOT NULL CHECK (tier IN ('day_pass', 'pro_monthly', 'pro_annual')),
    status TEXT NOT NULL CHECK (status IN ('active', 'expired', 'revoked')),
    provider TEXT NOT NULL CHECK (provider IN ('dodo', 'razorpay', 'manual')),
    provider_customer_id TEXT,
    provider_subscription_id TEXT,
    currency TEXT NOT NULL,
    amount_minor INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS webhook_events (
    event_id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    event_type TEXT NOT NULL,
    received_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS shared_plans (
    slug TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS checkout_sessions (
    session_id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    tier TEXT NOT NULL,
    currency TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'completed', 'expired')),
    license_key TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  ```
- **API Endpoints:**
  - `GET /api/health` → `{ ok: true, version: "1.0.0" }`
  - `POST /api/checkout` → Body `{ tier, currency: 'USD' | 'INR', email?, provider?: 'dodo' | 'razorpay' }` → generates `sessionId`, inserts `pending` row into `checkout_sessions`, passes `session_id` in provider metadata and `return_url` (`<APP_URL>/?checkout=success&sid=<sessionId>`), returns `{ checkoutUrl, sessionId, provider }` (returns structured 503 with setup instructions if keys are absent in local dev).
  - `GET /api/checkout/claim?sid=<sessionId>` → polls `checkout_sessions` + `licenses`; once webhook marks `completed`, returns `{ ready: true, licenseKey, tier, expiresAt, signedToken }` so the returning browser **auto-activates Pro instantaneously without copy-pasting**!
  - `POST /api/webhooks/dodo` → Verifies Standard Webhooks / Dodo HMAC-SHA256 signature (`webhook-id`, `webhook-timestamp`, `webhook-signature`), idempotently checks `webhook_events`, inserts/renews `licenses` row, updates matching `checkout_sessions` row if `metadata.session_id` present, optionally sends license key email via Resend if `RESEND_API_KEY` secret is configured, returns `{ ok: true, licenseKey }`.
  - `POST /api/webhooks/razorpay` → Verifies `x-razorpay-signature` HMAC-SHA256, idempotently checks `webhook_events`, inserts/renews `licenses` row, updates `checkout_sessions` if `notes.session_id` present.
  - `POST /api/license/verify` → Body `{ licenseKey }` → validates against D1, returns `{ valid, tier, expiresAt, features, signedToken }`.
  - `POST /api/shares` → Body `{ title, payload, licenseKey? }` → validates payload size (`<= 512 KB`), generates 8-char URL-safe slug, stores in `shared_plans`, returns `{ slug, url }`.
  - `GET /api/shares/:slug` → returns stored `{ title, payload, createdAt, expiresAt }` (404 if missing or expired).
- **CORS:** Driven by `ALLOWED_ORIGINS` env var (defaults to `*` in dev; set to production Pages origin in `wrangler.toml`).
- **Offline/Graceful Client Behavior:** If `apps/web` runs purely statically without a deployed Worker (e.g., local preview or Day-0 static test), URL-hash `#plan=` sharing and Free mode work 100% natively without errors; Upgrade modal gracefully explains checkout config or accepts valid signed license keys!

---

## 8. Global Constraints & Review Focus (Edge Cases Every Test Must Pin)

### Global Constraints
- TypeScript `strict: true`, zero `any` leaks in `packages/engine` and `apps/worker`.
- Zero paid runtime dependencies; zero external network calls required for core packing, 3D rendering, or PDF generation.
- Every Three.js geometry/material/texture disposed on scene teardown; `THREE.PCFShadowMap` and `THREE.Timer` (no deprecated r182+ APIs).
- `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm test:e2e` must ALL exit 0.

### Review Focus — Top 6 Edge Cases Likely to Bite Real Shippers
1. **Oversized or Door-Blocked Item:** Item dimensions fit internal width (`2352 mm`) but exceed door width (`2340 mm`) or container height minus `chimneyGapMm` → must NOT hang or crash solver; must appear cleanly in `unplaced[]` with reason `'door_clearance'` or `'oversized_for_container'`.
2. **Cumulative Crush-Weight Cascade:** 3 stacked 100 kg boxes resting on a bottom box with `maxLoadOnTopKg: 250` → 2nd box (100 kg) succeeds, 3rd box (200 kg total above bottom) succeeds, 4th box (300 kg total above bottom) MUST be rejected on that column and placed elsewhere.
3. **Multi-Stop LIFO Door Accessibility:** Stop 1 (`stopNumber: 1`) and Stop 2 (`stopNumber: 2`) in the same truck → average `x` of Stop 1 items MUST be strictly greater (closer to rear door `X = L`) than Stop 2 items so drivers unload Stop 1 first.
4. **Heavy Item Axle Overload Trap (India 32ft SXL vs MXL):** 10,000 kg dense cargo on a `32ft SXL` (`maxPayload: 7,500 kg`) → solver MUST cap placed weight `<= 7,500 kg`, flag remaining items as `'weight_limit'`, and advisor MUST recommend `32ft MXL` (`16,000 kg`).
5. **Bridgestone Cross-Laced Tyre Density Gain:** Packing 150 standard truck/PCR tyres (`D=650mm, T=215mm`) in a container → `cross_laced` pattern must stay strictly inside container bounds and `heightMm - chimneyGapMm`, report all 3 pattern comparisons (`vertical`, `horizontal`, `cross_laced`), and achieve strictly `>=` count vs naive un-laced grid.
6. **Zero-Item / Huge-Manifest Resilience:** Empty manifest (`[]`) renders empty container cleanly with 0% utilization and no `NaN` in CoG/axle math; 1,000-item manifest completes in a Web Worker in `< 2000ms` without freezing UI and passes `verifyLoadPlan()` with 0 errors.
