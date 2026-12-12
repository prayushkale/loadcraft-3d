# The Core Idea & Origin — Smart India Hackathon 2019 (`SIH-2019-T7F1FC088`)

Before LoadCraft 3D became a universal open-source 3D truck and container load planner, its core idea began with a real industrial logistics problem posed at **Smart India Hackathon (SIH) 2019**.

---

## 1. The Original Problem Statement

| Field | Detail |
|---|---|
| **Event** | Smart India Hackathon 2019 (Software Edition) |
| **Organization** | **Bridgestone India Private Limited** |
| **Problem Code** | `SIH-2019-T7F1FC088` (also referenced as `SIH2019-430`) |
| **Problem Title** | *Optimization of Space Utilization in Truck Loading for Tyres* |
| **Domain** | Supply Chain, Fleet Optimization & Industrial Logistics |

### The Real-World Challenge at Bridgestone
When tyre manufacturers dispatch thousands of Passenger Car Radial (PCR), Light Truck, and Truck & Bus Radial (TBR) tyres daily across India in 20ft, 32ft SXL, 32ft MXL, and 40ft enclosed trucks:

1. **Manual Guesswork Wastes 15–25% of Truck Volume:** Dispatch supervisors manually estimate how many tyres of mixed outer diameters (`OD`) and tread widths (`W`) fit into a given truck. Conservative guesses leave expensive empty air; optimistic guesses leave tyres stranded on the loading dock.
2. **Tyres Are Not Rectangular Boxes:** Standard box-packing calculators treat every tyre as a cube (`OD × OD × W`), completely missing **hexagonal flat stacking** and **cross-laced (ricked / herringbone) interlocking**, where sidewalls nest into adjacent rims to pack 15–30% more tyres into the same volume.
3. **Mandatory 100 mm Roof Ventilation Chimney Gap:** Enclosed metal truck roofs in Indian summers reach extreme temperatures. Packing rubber tyres flush against the roof causes thermal deformation and bead damage, so operators must preserve a **100 mm ventilation gap** under the ceiling.
4. **Axle-Weight & Payload Safety:** Heavy commercial TBR tyres (50–65 kg each) can easily exceed the payload or rear-axle limit of a 32ft SXL (7.5 ton single-axle) even when the truck looks only 65% full by volume — requiring either load rebalancing or switching to a 32ft MXL (15 ton multi-axle).
5. **Multi-Dealer Stop Ordering:** One truck often serves 2–4 dealers along a highway route; tyres for Stop 1 must be packed near the rear doors (LIFO) without unbalancing the front/rear axles.

---

## 2. How Tyre Geometry Optimization Works

In LoadCraft 3D (`packages/engine/src/tyreSolver.ts`), every tyre SKU specifies:
- **Outer Diameter (`D`)** in mm (e.g., `635 mm` for PCR `205/55 R16`, `1050 mm` for TBR `295/80 R22.5`)
- **Rim Diameter (`R`)** in mm
- **Tread / Section Width (`W`)** in mm
- **Unit Weight** in kg

For any selected truck or container, the solver computes and compares three physical loading patterns subject to `usableHeight = container.heightMm - chimneyGapMm`:

### Pattern 1: Vertical Loading
- Tyres stand upright on their tread (`height = D`, `thickness = W`), arranged in neat rows across the width and along the length.
- **Pros:** Fastest manual rolling on/off the truck; zero sidewall compression.
- **Cons:** Lowest cubic density; upper air space above `floor(usableHeight / D) × D` goes unused.

### Pattern 2: Horizontal (Chimney) Loading
- Tyres lie flat on their sidewalls in vertical stacks (`stackHeight = floor(usableHeight / W)`).
- Adjacent columns offset in a hexagonal honeycomb grid (`rowPitch = D × sqrt(3) / 2 ≈ 0.866 × D`) whenever the truck width permits, cutting wasted corner voids.
- **Pros:** High floor stability and clean grouping by SKU/size.
- **Cons:** Limited when tread widths don't divide evenly into `usableHeight`.

### Pattern 3: Cross-Laced (Ricked / Herringbone) Loading
- Tyres are tilted at an interlocking angle (`~30°–45°`) in alternating left/right leaning rows so each tyre rests partway inside the hollow rim/sidewall pocket of the tyre beneath it.
- Effective vertical and longitudinal pitch shrink substantially compared to upright/flat bounding boxes, often achieving **15–30% higher tyre count** per 32ft MXL truck.
- **Pros:** Maximum cubic utilization for long-haul factory-to-depot shipments.
- **Cons:** Takes slightly more skill to load; LoadCraft 3D's 3D Step Player visualizes the exact lacing order layer-by-layer for warehouse crews.

---

## 3. From Hackathon Idea to Universal Open-Source LoadCraft 3D

While the SIH 2019 problem focused on Bridgestone tyre loading in Indian trucks, the underlying mathematical and operational problems are shared across **every freight industry**:

| Original SIH 2019 Requirement | Generalized in LoadCraft 3D |
|---|---|
| 32ft SXL / MXL Indian tyre trucks | Full **19-vehicle catalog** (ISO 20ft/40ft/45ft/Reefer, India 7ft–32ft fleet, NA 53ft, Euro 13.6m) + **custom trucks** + **real-reference 3D truck models** |
| Tyre vertical / horizontal / cross-laced solver | **Unified 3D solver** supporting Boxes, Pallets, Cylindrical Drums, and Tyres (plus 2-stage palletization & multi-container auto-split) |
| 100 mm roof ventilation gap | Configurable **chimney gap**, **door clearance**, and **wheel-well / reefer obstacle zones** |
| Rear axle overload prevention | **Multi-axle & Left/Right tire-load physics** rendered live as EasyCargo-style **3D downward force arrows** directly on the truck |
| Printed dispatch loading sheet | **Unwatermarked multi-page Warehouse PDFs** with 3D views + **QR mobile loading viewer** + **Excel/CSV bulk import** |

---

## 4. Try the SIH Bridgestone Preset Immediately

In the running app, either:
1. Open the **Presets** menu in the Top Bar and choose **`Bridgestone Tyres (32ft MXL)`**, or
2. Navigate directly to **`/?preset=bridgestone-tyres-32mxl`** (or **`/tyre-truck-loading-calculator`**).

Then:
- Look at the **Tyre Pattern Matrix** in the right rail to compare **Vertical**, **Horizontal**, and **Cross-Laced** counts live in 3D.
- Press **`W`** to inspect the **3D Tire & Axle Load** arrows across the 32ft MXL's front steer and rear tandem axles.
- Press **`Space`** to watch the step-by-step loading sequence animate from bulkhead to doors.
