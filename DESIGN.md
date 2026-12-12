# LoadCraft 3D — Design System & Spatial Architecture (`DESIGN.md`)

> Single normative visual, spatial, typography, color, motion, and 3D craft contract for LoadCraft 3D (v2 — Daylight Bay Open-Source Release).

## 1. Identity, Surface Class & Ambition Tier

- **Product:** LoadCraft 3D — 100% Free & MIT Open-Source 3D Container, Truck & Tyre Load Planner (originating from Smart India Hackathon 2019 Problem Statement `SIH-2019-T7F1FC088` / Bridgestone).
- **Surface Classification:**
  - **Studio Routes (`/`, `/containers/*`, `/trucks/*`, `/tyre-truck-loading-calculator`, `/view/:slug`):** Direct-Manipulation 3D Engineering Workbench + Live 3D Specimen Stage. Zero preloaders, zero scroll-hijacks, zero decorative background shaders; all 4 data states (`populated`, `empty`, `loading`, `error`) mandatory.
  - **Editorial / Open-Source Routes (`/about`, `/credits`, `/pricing`):** Hybrid Architectural Showcase — calm daylight typographic editorial bands paired with functional spec tables and self-host guides.
- **Dominant Constraint:** Instant spatial comprehension of 3D cargo geometry, real vehicle proportions (cab, axles, wheels, cutaway body), and live tire/axle load distribution without dark-mode muddiness or sidebar crowding.
- **Ambition Tier:** `Tier L — Showcase Breakthrough` (Direction 1: **Daylight Bay — Architectural Loading Stage**).
- **Originality Mode:** `Craft & Structure Study` (0% copied layouts, copy, or brands; 100% domain-native freight/weighbridge design language).
- **Single Climax:** Real-time 3D truck + cutaway corrugated cargo bay grounded on a sunlit concrete bay floor, with interactive **3D Tire & Axle Load Force Vectors** (emerald/amber/crimson downward arrows + floating kg/lb badges + rear L/R balance arrows) responding live to vehicle switches and cargo placement.

---

## 2. Signature Centerpiece Spec (First-Viewport Wow-Factor Gate)

- **The Pause Question:** *"What on the first viewport (`1440×900` & `390×844`) makes a visitor pause?"*
  A sunlit, physically grounded 3D commercial vehicle (realistic GLB truck cab/tractor + steel ladder chassis + multi-axle rubber/alloy wheels + corrugated cutaway cargo body packed with crisp, edge-outlined cartons, pallets, drums, or cross-laced tyres) standing on a bright concrete cyclorama with soft directional contact shadows and 1-click **3D Tire Load Vectors** pointing straight onto every wheel station.
- **Layer A Mechanism & Incumbent Capability Leverage:** Actively leverages incumbent `three` (`0.187.0`) with `GLTFLoader` + `RoomEnvironment` PMREM studio reflections, `ACESFilmicToneMapping`, `SRGBColorSpace`, PCF soft shadows, and cached async GLB loading (`apps/web/public/models/vehicles/*.glb`).
- **Explicitly Rejected Weak Substitutes:** Eliminated the v1 dark `#0f172a` cyan wireframe box, tiny cylinder axle stubs, neon cyan HUD pills, and system-font-only terminal shell.
- **Rung 0 & Performance Guardrails:**
  - First-paint solid ground (`#ECEEF0` light / `#10151C` dark) set in first CSS rule to eliminate flash.
  - `DPR <= 2` capped; offscreen/hidden tab pause via `document.visibilityState`; clean procedural cab fallback while GLBs stream or offline; explicit WebGL unavailable fallback preserving all KPIs, tables, and PDF export.
  - `prefers-reduced-motion`: camera preset switches snap instantaneously (`0ms` tween), overload arrow pulse animations disable, UI transitions collapse cleanly.
  - Floating HUD controls sit on high-opacity frosted drafting plates (`rgba(255,255,255,0.92)` daylight / `rgba(22,28,36,0.92)` night) guaranteeing `>= 4.5:1` contrast over any 3D frame.

---

## 3. Component-Slot Inventory & Web Craft Vault Audit Table

Audited via `vault.py kit "industrial logistics architectural daylight cad 3d studio" --mode light --categories 3d-webgl,modal-drawer,accordion-tabs,chart-data-viz,form-input,carousel-gallery,404-empty`.

| Page Widget / Feature | Vault `primary_category` | Audited Craft-4/5 Vault IDs | Chosen Direction & License Handling |
|---|---|---|---|
| **3D Daylight Loading Stage** | `3d-webgl` | `mengto-skills-demos:light-a-threejs-workspace` (Craft 5, `commercial_ok`), `21st-components:ham7a311--route-globe-paper-theme` (Craft 5, `commercial_ok`) | Native Three.js sunlit cyclorama + `RoomEnvironment` PMREM + shadow catcher + cached GLB vehicle loader (clean-room architecture). |
| **Top Navigation Bar** | `navbar` | `animorio:plumb-line-menu` (Craft 4, `commercial_ok`), `animorio:menu-on-the-guide` (Craft 4, `commercial_ok`) | Clean architectural top drafting bar with crisp hairline dividers, 1 primary CTA (Export PDF), theme switcher, and `<= 2` compact controls on `< 768px` mobile. |
| **Vehicle & Cargo Dock Tabs** | `accordion-tabs` | `21st-components:andrewlu0--3d-icon-tabs-1` (Craft 4, `commercial_ok`), `animorio:table-with-pockets` | Native WAI-ARIA roving-tabindex tabs with sharp signal-orange indicator bar and axle-configuration badges (`4×2`, `6×2 Tandem`, `Tridem Semi`). |
| **Axle & Tire Load Telemetry** | `chart-data-viz` | `animorio:truck-fleet-map` (Craft 4, `commercial_ok`), `animorio:year-of-daylight` (Craft 4) | Interactive per-axle load meters (Steer, Drive, Rear 1/2/3), L/R kg balance gauge, and direct 3D Axle Arrows / Rear Balance mode buttons. |
| **Cargo & Spec Forms** | `form-input` | `animorio:address-that-becomes-a-label` (Craft 5, `commercial_ok`), `threeui:skeuomorphic-toggle` (Craft 4) | High-contrast architectural drafting inputs with unit adornments, tabular mono numbers, and `>= 16px` mobile font-size floor. |
| **Bulk Import / Best Fit / Share Modals** | `modal-drawer` | `animorio:drafted-share-dialog` (Craft 4, `commercial_ok`), `animorio:finishes-drawer-with-the-bench-flying-into-favourites` (Craft 5) | Clean drafted modal sheets with focus trap, Escape dismiss, generous `24px` breathing room, and QR / instant share parity. |
| **Empty / Error / Fallback Views** | `404-empty` | `21st-components:navedux--illos-queue-empty-state` (Craft 4, `commercial_ok`) | Native architectural empty/error panels with clear recovery actions across viewport fallback, empty cargo manifest, and invalid share links. |
| **Visual Reference Study** | `visual_ref` | `cta-gallery:cta-gallery-21` (Craft 4, `reference_only`), `landing-inspiration:daylightcomputer` (Craft 5, `reference_only`) | Clean-room study of high-contrast architectural daylight hierarchy and restrained warm/mineral signal accents (0% copied assets). |

---

## 4. Asset Manifest & Media Provenance

All 3D truck cab/tractor GLBs are generated once at build time via `fal-ai/trellis` ($0.02/generation, **$0.36 USD hard cap**) from real open-licensed Wikimedia Commons truck reference photographs, compressed statically into `apps/web/public/models/vehicles/*.glb` ($0 runtime cost forever), logged in `docs/fal-ledger.md`, and transparently credited on `/credits`.

---

## 5. Color Triplets & Adaptive Theme Tokens

60-30-10 budget: 85%+ architectural daylight neutrals, <= 10% Signal Orange primary accent, semantic emerald/ochre/crimson strictly paired with icons & text labels.

### Daylight Bay (Default — `:root`)

| Gloss | Hex | OKLCH | Semantic Role | Contrast Verification |
|---|---|---|---|---|
| **Architectural Concrete Bay** | `#ECEEF0` | `oklch(0.942 0.004 247)` | `--bay-bg` (3D cyclorama & page canvas) | Base ground |
| **Drafting Vellum White** | `#F8F9FA` | `oklch(0.980 0.002 247)` | `--surface-panel` (docks, header, rails) | Base surface |
| **Pure Spec Sheet** | `#FFFFFF` | `oklch(1.000 0.000 0)` | `--surface-card` (active cards, inputs, HUD) | Elevated surface |
| **Muted Well** | `#E4E8EC` | `oklch(0.925 0.006 247)` | `--surface-subtle` (hover fills, meter tracks) | Recessed surface |
| **Structural Hairline** | `#CFD6DD` | `oklch(0.869 0.010 247)` | `--border-subtle` (panel & table dividers) | `>= 3:1` on strong borders `#94A3B8` |
| **Deep Carbon Ink** | `#11161C` | `oklch(0.195 0.014 250)` | `--ink-primary` (headings, primary values) | `16.8:1` on `#FFFFFF` |
| **Industrial Slate Ink** | `#475467` | `oklch(0.445 0.025 256)` | `--ink-secondary` (labels, body prose) | `7.3:1` on `#FFFFFF` |
| **Muted Drafting Ink** | `#5B6878` | `oklch(0.515 0.022 252)` | `--ink-muted` (units, secondary metadata) | `5.4:1` on `#FFFFFF` (`>= 4.5:1`) |
| **International Signal Orange** | `#C8430C` | `oklch(0.545 0.190 38)` | `--accent-primary` (primary CTA, active tab) | `5.0:1` with `#FFFFFF` ink |
| **Signal Orange Tint** | `#FFF3ED` | `oklch(0.968 0.020 45)` | `--accent-soft` (selected option tint) | Paired with `#9A3412` (`7.1:1`) |
| **Load Safe Emerald** | `#047857` | `oklch(0.515 0.130 163)` | `--status-safe` (safe axle/CoG) | `5.4:1` on `#FFFFFF` |
| **Axle Caution Ochre** | `#B45309` | `oklch(0.545 0.150 58)` | `--status-warn` (90–100% near limit) | `5.0:1` on `#FFFFFF` |
| **Overload Crimson** | `#DC2626` | `oklch(0.565 0.215 27)` | `--status-danger` (> 100% overloaded) | `4.8:1` on `#FFFFFF` |

### Night Shift (`[data-theme="dark"]`)

| Gloss | Hex | OKLCH | Semantic Role |
|---|---|---|---|
| **Night Yard Asphalt** | `#10151C` | `oklch(0.190 0.015 252)` | `--bay-bg` |
| **Control Room Slate** | `#151B23` | `oklch(0.220 0.014 252)` | `--surface-panel` |
| **Instrument Deck** | `#1C232E` | `oklch(0.255 0.016 252)` | `--surface-card` |
| **Steel Seam** | `#2E3846` | `oklch(0.340 0.018 252)` | `--border-subtle` |
| **Chalk White Ink** | `#F1F5F9` | `oklch(0.968 0.006 247)` | `--ink-primary` |
| **Mist Slate Ink** | `#B0BCCB` | `oklch(0.790 0.018 250)` | `--ink-secondary` (`>= 8.5:1`) |
| **Signal Flare Orange** | `#F97316` | `oklch(0.705 0.191 47)` | `--accent-primary` (paired with `#11161C` dark ink `7.2:1`) |

---

## 6. Typography & Spatial Scale

- **Font Families (loaded in `apps/web/index.html` with `display=swap`):**
  - **Display / Headings:** `'Space Grotesk', system-ui, sans-serif` (weights 500, 600, 700)
  - **UI & Prose:** `'IBM Plex Sans', system-ui, sans-serif` (weights 400, 500, 600)
  - **Telemetry & Dimensions:** `'IBM Plex Mono', ui-monospace, monospace` (weights 400, 500, 600; `font-variant-numeric: tabular-nums slashed-zero`)
- **Scale & Floors:**
  - Editorial `<h1>` (`/about`, `/credits`, SEO pages): `clamp(2rem, 4vw, 3.25rem)` (32px–52px), line-height `1.08`, tight tracking `-0.025em`.
  - Body prose: `16px` (`1rem`), measure `45–70ch`, line-height `1.6`.
  - Mobile `<input>` / `<select>` / `<textarea>` (`< 768px`): `16px` minimum to prevent iOS Safari zoom; touch targets `>= 44px`.
  - Spatial scale: strict `4px` increments (`4, 8, 12, 16, 24, 32, 48, 64`).
- **Anti-Gimmick Law:** Zero gradient-clipped text, zero single-word italic/recolored headline tricks, zero emoji headings, zero arbitrary `01/02/03` badges on unordered grids.

---

## 7. Motion Taxonomy & Performance Ceilings

Single motion system: CSS transitions (`<= 220ms cubic-bezier(0.2, 0.8, 0.2, 1)`) for UI chrome + Three.js cubic ease-out (`350ms`) for camera preset transitions.

| Element | Driver | Visitor-Facing Job | Timing / Ceiling |
|---|---|---|---|
| Camera preset tween (`Iso`/`Side`/`Top`/`Door`/`Rear Balance`) | Plays once | Orients the operator smoothly around the truck without losing spatial reference | `350ms` cubic ease-out (`0ms` under `prefers-reduced-motion`) |
| Overloaded tire-load arrow pulse | Moves on its own | Draws immediate eye attention to an axle exceeding 100% legal rating | `1.4s` sine pulse; paused offscreen & disabled under `prefers-reduced-motion` |
| Panel collapse / modal appear | Plays once | Reveals extra 3D viewport width or dialog context cleanly | `160ms` transform/opacity only (`0ms` under `prefers-reduced-motion`) |
| Step-by-step loading playback | State-driven | Shows physical bulkhead-to-door warehouse loading order | User-controlled `1x`/`2x`/`5x` |
