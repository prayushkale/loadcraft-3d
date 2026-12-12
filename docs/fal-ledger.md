# LoadCraft 3D — `fal.ai` 3D Asset Generation Ledger

Transparent spend and media-provenance log for the 3D truck cab/tractor GLB assets bundled in `apps/web/public/models/vehicles/`.

- **Budget Cap Approved by Owner:** `$0.36 USD` (Budget Option A — 6 cab archetypes via cheapest image-to-3D model)
- **Actual Total Spend:** **`$0.12 USD`** (`6 × $0.02/generation` on `fal-ai/trellis`, zero retries needed)
- **Runtime Cost to End Users:** **`$0.00`** (static GLBs bundled in the web app)

## Generation Log

| # | Output Asset | Model Endpoint | Request ID | Reference Source (Wikimedia Commons) | License | Unit Cost | Running Total | Verdict |
|---|---|---|---|---|---|---:|---:|---|
| 1 | `apps/web/public/models/vehicles/cab-eu-tractor.glb` | `fal-ai/trellis` | `01a2683a-c9a3-7893-9dd7-09b5978caec2` | `File:Scania R 400 EA 4x2 NA, Nufam 2025, Rheinstetten (20250927-P1051307).jpg` (studio-isolated cab cutout) | CC BY-SA 4.0 | $0.02 | $0.02 | Keep |
| 2 | `apps/web/public/models/vehicles/cab-na-tractor.glb` | `fal-ai/trellis` | `01a2683a-c9a3-7893-9dd7-09a93816fa9b` | `File:Freightliner Cascadia.jpg` (studio-isolated cab cutout) | CC BY-SA 4.0 | $0.02 | $0.04 | Keep |
| 3 | `apps/web/public/models/vehicles/cab-in-heavy-hcv.glb` | `fal-ai/trellis` | `01a2683a-c99f-7722-8818-61f1ff08dca3` | `File:Eicher 8055.jpg` (studio-isolated cab cutout) | CC0 | $0.02 | $0.06 | Keep |
| 4 | `apps/web/public/models/vehicles/cab-in-medium-lcv.glb` | `fal-ai/trellis` | `01a2683a-c9a4-7721-9f8e-9d19b8b17363` | `File:0 Tata Prima Truck 1.jpg` (studio-isolated cab cutout) | CC BY-SA 4.0 | $0.02 | $0.08 | Keep |
| 5 | `apps/web/public/models/vehicles/cab-in-bolero.glb` | `fal-ai/trellis` | `01a2683a-c9a5-7561-8e75-56c4f3fdad02` | `File:500px photo (216824161).jpeg` (Mahindra Bolero Pickup, studio-isolated cab cutout) | CC BY 3.0 | $0.02 | $0.10 | Keep |
| 6 | `apps/web/public/models/vehicles/cab-in-ace.glb` | `fal-ai/trellis` | `01a2683a-c9a4-7721-9f8e-9d204390121b` | `File:Tata Ace EX2 (21729583101).jpg` (studio-isolated cab cutout) | CC BY-SA 2.0 | $0.02 | $0.12 | Keep |

## Parameters Used
- `texture_size: 1024`, `mesh_simplify: 0.95`, `ss_sampling_steps: 16`, `slat_sampling_steps: 16`, `seed: 42`.
- All 6 GLBs were post-processed with texture optimization (`512px` WebP/JPEG via `gltf-transform`) to keep initial page load fast while preserving crisp cab styling.

---

## Launch Demo & Promo Video Audio Log (2026-12-12)

Voiceover narration and instrumental soundtrack for the open-source launch demo video (`media/loadcraft-3d-demo.mp4`, not committed to keep git clones lean):

| # | Track | Model Endpoint | Request ID | Est. Unit Cost | Notes |
|---|---|---|---|---:|---|
| 1 | Act 1 Voiceover (Hook & Reveal) | `elevenlabs/tts/eleven-v4` | `01a2686d-58a5-7f62-bc4b-fc9df89e8f0b` | ~$0.013 | Voice `Chris`, `mp3_44100_192`, `timestamps: true` |
| 2 | Act 2 Voiceover (SIH 2019 Origin) | `elevenlabs/tts/eleven-v4` | `01a2686d-76f6-72a0-9605-9e28d9bc0f49` | ~$0.019 | Voice `Chris`, `mp3_44100_192`, `timestamps: true` |
| 3 | Act 3 Voiceover (Vehicles & 3D Axles) | `elevenlabs/tts/eleven-v4` | `01a2686d-9865-7ff0-9c9e-fae4ce399114` | ~$0.022 | Voice `Chris`, `mp3_44100_192`, `timestamps: true` |
| 4 | Act 4 Voiceover (Steps, Fit & PDFs) | `elevenlabs/tts/eleven-v4` | `01a2686d-b8ef-74e0-bd3d-06b1e441e2bf` | ~$0.016 | Voice `Chris`, `mp3_44100_192`, `timestamps: true` |
| 5 | Act 5 Voiceover (How It Was Built) | `elevenlabs/tts/eleven-v4` | `01a2686d-cefb-78d2-a8a6-bf4dbe3479a9` | ~$0.020 | Voice `Chris`, `mp3_44100_192`, `timestamps: true` |
| 6 | Act 6 Voiceover (MIT Rights & CTA) | `elevenlabs/tts/eleven-v4` | `01a2686d-f2ef-7e41-b8cd-cafb12868eb9` | ~$0.014 | Voice `Chris`, `mp3_44100_192`, `timestamps: true` |
| 7 | Background Instrumental (100s stereo) | `cassetteai/music-generator` | `01a2686e-103b-78f2-808e-70bbd6ff2d06` | ~$0.033 | 44.1 kHz stereo WAV, ducked under narration |

- **Total Launch Video Audio Spend:** **`~$0.14 USD`** (Total project `fal.ai` spend including all 6 3D truck cab GLBs: **`~$0.26 USD`**).
