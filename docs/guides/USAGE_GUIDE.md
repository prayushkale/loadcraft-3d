# LoadCraft 3D — Complete Usage Guide

Welcome to the operator manual for **LoadCraft 3D**. Every feature described below is **100% free and unlocked** out of the box — no account, license key, or internet connection is required after loading the page.

---

## 1. Interface Overview

The studio (`/`) is arranged as a three-column industrial workbench:

- **Top Bar:** Brand mark, **Demo Presets** picker, active **Vehicle Pill**, **Best Vehicle Fit** button, **Share 3D Link**, **Export PDF**, **About & Guides** link, **Daylight Bay / Night Shift** theme toggle, and **Undo / Redo** controls.
- **Left Dock (3 Tabs):**
  - **Vehicle:** Choose from 19 ISO containers, India trucks, and NA/EU trailers, enter custom dimensions, adjust the roof chimney/ventilation gap, mount ISO containers on a tractor-trailer chassis, and add wheel-well obstacles.
  - **Cargo:** Add boxes, pallets, drums, or tyres manually, edit quantities/constraints inline, or bulk-import from Excel/CSV.
  - **Settings:** Switch units (`mm`/`cm`/`m`/`in`/`ft` and `kg`/`lb`), enable 2-stage palletization, toggle multi-container auto-split (up to 10 vehicles), configure custom PDF company branding, and export JSON/CSV coordinates.
- **Center 3D Loading Bay:** Real-time WebGL viewport with the full 3D truck cab, chassis, wheels, cutaway cargo body, packed cargo, and floating HUD (camera presets, color mode, **Tire Loads** toggle, body style, X-Ray, and **Step Player** along the bottom).
- **Right Telemetry Rail:** Live volume & weight utilization, placed/unplaced counts, **Axle & Tire Load** breakdown card (with Rear L/R balance bar), **Tyre Pattern Matrix** (when tyres are present), **Smart Advisor** recommendations, and clickable **Loading Steps** list.

Both side docks can be collapsed to maximize the 3D bay on smaller screens.

---

## 2. Quick Start With Built-In Demo Presets

Click the **Presets** dropdown in the Top Bar to explore 6 realistic logistics scenarios immediately:

1. **40ft HC Mixed Export** (default): Mixed pallets and export cartons on a 40ft High Cube mounted on a tractor-trailer chassis.
2. **Bridgestone Tyres (32ft MXL):** The Smart India Hackathon tyre-loading showcase with 100 mm roof chimney gap and Vertical vs. Horizontal vs. Cross-Laced comparison.
3. **India FMCG Multi-Stop (17ft Eicher):** Multi-stop LIFO delivery load demonstrating Stop 1 near the tail doors and Stop 3 at the bulkhead.
4. **Drums & Pallets (20ft GP):** Cylindrical steel drums and Euro pallets showing upright/non-stackable constraints.
5. **India Overweight 32ft SXL:** Intentionally overloaded SXL scenario demonstrating red 3D Tire Load overload warnings and 1-click upgrade to 32ft MXL.
6. **Multi-Container Export:** Large manifest demonstrating automatic splitting across multiple containers.

---

## 3. Selecting a Vehicle & 3D Truck Controls

Open the **Vehicle** tab in the Left Dock:

- **Region Filters:** Filter by **Global ISO** (20ft GP, 40ft GP, 40ft HC, 45ft HC, 40ft Reefer), **India Trucks** (Tata Ace 7ft, Bolero 8ft, 14ft/17ft/19ft/20ft/22ft/24ft Eicher, 32ft SXL, 32ft MXL), or **NA / EU Trailers** (NA 53ft Dry Van, Euro 13.6m Mega).
- **ISO Trailer Mount Toggle:** When an ISO shipping container is selected, toggle **Mount on tractor-trailer chassis** on to view the full semi-tractor cab, fifth-wheel, chassis frame, tandem/tridem wheels, and road axle loads — or turn it off to view the standalone shipping container resting on the bay floor.
- **Body Style (Viewport HUD):**
  - **Cutaway (default):** Solid far corrugated steel wall, front bulkhead, floor, and open near side/roof so cargo stays 100% visible inside the real truck silhouette.
  - **Wireframe:** Clean CAD frame lines for inspecting dense stacks from every angle.
  - **Solid:** Semi-translucent enclosure showing full exterior container geometry.
- **Chimney / Roof Ventilation Gap:** Reserve top clearance (e.g., `100 mm` for tyre shipments) so no item packs flush against the hot roof.
- **Custom Dimensions & Obstacles:** Edit internal length, width, height, door opening, or max payload for any custom truck, and add wheel-well or refrigeration-unit obstacle boxes that cargo automatically avoids.

---

## 4. Adding Cargo & Bulk Excel/CSV Import

### Adding Individual SKUs (Cargo Tab)
1. Pick a **Shape**: `Box`, `Pallet`, `Drum` (cylinder), or `Tyre` (torus).
2. Enter **SKU**, optional **Name**, color swatch, **Dimensions** (`L × W × H`, or `Outer Ø / Rim Ø / Tread W` for tyres), **Unit Weight**, **Quantity**, and **Delivery Stop #**.
3. Expand **Constraints** to configure:
   - **Orientation:** Any rotation, Upright (yaw allowed), Upright no-rotate, or Flat only.
   - **Stackable / Fragile:** Fragile items never allow weight on top.
   - **Max Load on Top (`kg`/`lb`) & Max Stack Layers:** Enforces crush-weight limits through the entire stack column.
   - **Palletize:** Marks cartons to be pre-stacked onto pallets when 2-stage palletization is active in Settings.
   - **Stop # (LIFO):** Higher stop numbers pack toward the front bulkhead; Stop 1 packs closest to the rear doors so it unloads first.

### Bulk Import from Excel / Google Sheets / CSV
Click **Bulk Import** in the Cargo tab:
- **Paste from Excel:** Select rows in Excel or Google Sheets (including headers like `sku, name, shape, length, width, height, weight, qty, stop`), copy, and paste straight into the text box. Headers are matched automatically.
- **Upload `.csv` / `.xlsx`:** Drag and drop a CSV or Excel workbook (or download the included `Sample CSV` template to see the exact format).
- Choose the file's length and weight units (`mm`/`cm`/`m`/`in`/`ft`, `kg`/`lb`) and choose **Replace manifest** or **Append**.

---

## 5. Visualizing 3D Tire & Axle Loads (EasyCargo-Style)

Click **Tire Loads** in the top Viewport HUD (or press **`W`** on your keyboard) to cycle through three modes:

1. **Off:** Clean 3D truck and cargo view without force vectors.
2. **Axles (default):** Projects thick 3D downward arrows directly over every real axle station (Front Steer, Tractor Drive, Rear Single/Tandem/Tridem) plus a sky-blue **Center of Gravity (CoG)** marker above the cargo bed. Each station displays a floating metric tag showing:
   - Exact load in `kg` (or `lb`)
   - Maximum legal limit & utilization percentage (`%`)
   - Color coding: **Emerald Green** (`<= 85%` safe), **Amber** (`85–100%` warning), **Signal Red** (`> 100%` overloaded, with subtle pulse animation unless reduced-motion is enabled).
3. **Axles + L/R Balance:** Adds rear **Left Tire** vs. **Right Tire** downward balance arrows and percentage split behind the tail doors — click the **Rear / Balance** camera preset (or press **`5`**) to inspect lateral stability head-on.

The **Axle & Tire Load Card** in the right telemetry rail mirrors every station numerically, shows gross total weight (`Tare + Cargo`), and displays the longitudinal CoG position and Left/Right lateral percentage bar.

---

## 6. Tyre Pattern Matrix (Vertical vs. Horizontal vs. Cross-Laced)

Whenever your manifest contains at least one **Tyre** SKU, the **Tyre Pattern Matrix** appears automatically in the right telemetry rail:

- Compares all three physical tyre-loading geometries on your currently selected truck:
  - **Vertical:** Standing upright on tread in rows.
  - **Horizontal:** Stacked flat in hexagonal/grid chimneys.
  - **Cross-Laced (Ricked):** Interlocking herringbone tilted rows (typically +15% to +30% more tyres).
- Click any pattern card to preview it live in 3D, or click **Auto-best** to let the solver pick the highest-count layout automatically.

---

## 7. Interactive 3D Controls, Step Player & Manual Editing

- **Orbit / Pan / Zoom:** Left-drag to orbit, right-drag (or two-finger drag) to pan, scroll wheel (or pinch) to zoom.
- **Color Modes (HUD):** Color cargo by **SKU**, **Delivery Stop**, or **Weight Heatmap** (light to heavy).
- **X-Ray (`X`):** Renders cargo translucent with crisp edges so you can inspect inner layers and buried fragile cartons.
- **Step-by-Step Player (Bottom Dock):** Press **`Space`** to animate loading order from bulkhead to rear doors, scrub the slider, or click any step in the right rail to jump directly to that layer.
- **Manual Nudge & Rotate:** Click any placed box/pallet/drum in 3D to open the **Manual Inspector** overlay:
  - Hover over `±50 mm` nudge buttons (`Front / Door`, `Left / Right`, `Up / Down`) to see a live **green (valid)** or **red (invalid)** ghost preview before committing.
  - Click **90°** to rotate in place, **Remove** to delete that instance, or **Undo** (`Ctrl+Z`). Every manual edit re-runs axle load and support validation immediately.

---

## 8. Best Vehicle Fit Advisor

Not sure which truck or container is the most economical for your manifest?
Click **Best Vehicle Fit** in the Top Bar:
- Packs your current manifest into all 19 catalog vehicles (filterable by Global ISO, India Trucks, or NA/EU).
- Ranks every option by fewest vehicles needed, zero unplaced items, safe axle status, and relative transport cost index.
- Click **Apply This Vehicle** on any row to switch your 3D studio instantly.

---

## 9. Exporting PDFs, Coordinates & Sharing QR Links

- **Warehouse PDF (`Export PDF` in Top Bar):** Generates a clean, **unwatermarked multi-page PDF** containing:
  - Cover summary (vehicle dimensions, volume/weight utilization, axle/CoG table, custom company name/logo from Settings)
  - High-resolution 3D Isometric, Side, and Top views captured straight from your WebGL canvas
  - Itemized SKU manifest and step-by-step visual loading diagrams.
- **JSON & CSV Placement Export (Settings Tab):** Download exact `(x, y, z, dx, dy, dz, rotation, stepIndex, stopNumber)` coordinates for every placed item for ERP/WMS or robotics integration.
- **Share 3D Link & Mobile Warehouse Viewer (`Share` in Top Bar):**
  - **Instant Link:** Compresses the entire load plan right into the URL hash — works 100% offline with zero server storage.
  - **QR Code & Mobile View (`/view/local#...`):** Scan with any warehouse tablet or phone to open a touch-friendly read-only 3D viewer with large **Prev / Next Step** buttons, **Tire Loads** toggle, persistent loading checklist, and PDF download.
  - **Short Cloud Link (`/view/:slug`):** Available when connected to an optional self-hosted Cloudflare Worker + D1 backend.

---

## 10. Keyboard Shortcuts

| Key | Action |
|---|---|
| `1` | Isometric 3/4 view (cab + cutaway cargo) |
| `2` | Side elevation view |
| `3` | Top plan view |
| `4` | Front bulkhead view |
| `5` | Rear doors / L-R tire balance view |
| `W` | Cycle 3D Tire Load overlay (`Off` -> `Axles` -> `Axles + L/R Balance`) |
| `X` | Toggle X-Ray cargo view |
| `Space` | Play / pause loading sequence animation |
| `Arrow Left` / `Arrow Right` | Previous / next loading step |
| `Ctrl+Z` / `Cmd+Z` | Undo last edit |
| `Ctrl+Y` / `Cmd+Shift+Z` | Redo |
| `Esc` | Close active modal or deselect cargo item |
