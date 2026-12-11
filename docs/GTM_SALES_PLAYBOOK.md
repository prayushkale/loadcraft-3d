# LoadCraft 3D — "$0 to First Revenue" Go-To-Market & Sales Playbook

> **Rule #1:** Software in a repo makes $0. The moment the autonomous build passes `pnpm test:e2e`, switch 80% of your daily hours to **deployment, direct Trojan-Horse outreach, and visual distribution** until the first ₹50,000 / $600 hits your bank account.

---

## 1. Positioning & Unfair Pricing Advantage

### One-Sentence Pitch
> **"Plan 3D container & truck loads in 60 seconds, check axle weight limits, and print step-by-step warehouse loading PDFs — no signup required, starting at $9 / ₹499 per shipment (not $79/mo)."**

### Why Buyers Switch Immediately (Verified Benchmarks)
| Competitor | Price / Friction | LoadCraft 3D Angle |
|---|---|---|
| **EasyCargo** | **$79/mo/user** ($799/yr) or **$97 minimum** for a 10-day-pass bundle; requires signup; dated UI | **Zero signup to test**, **$9 / ₹499 single 24-hr Day Pass** (no 10-pack lock-in!), **$29/mo Pro** (63% cheaper), modern 3D + Indian truck presets |
| **Goodloading** | Paywalls even custom dimensions during trial | Full custom dimensions + up to 3 SKUs / 40 items completely **free** |
| **SeaRates** | Estimator only — no crush weights, multi-stop LIFO, axle equilibrium, or warehouse PDF steps | Full physics, axle loads, Bridgestone tyre cross-lacing, and printable loading-dock PDFs |
| **Excel / Guesswork** | Wastes 10–25% cubic capacity ($400–$1,500 per ocean container) or causes axle fines | Instant proof in 30 seconds by pasting their existing Excel packing list |

### Pricing Ladder (Dual Currency: Global USD + India INR)
1. **Free (`$0` — No Login):** All 19 ISO & Indian trucks, custom sizes, up to 3 SKUs / 40 items, full 3D + axle check, 1-page watermarked PDF. *(Purpose: trust-building & viral forwarding inside companies.)*
2. **24-Hour Day Pass (`$9 USD` / `₹499 INR`):** Zero-commitment impulse buy for occasional exporters & freight brokers! Unlocks unlimited SKUs, multi-container split, unwatermarked multi-page warehouse PDF, Excel import, and shareable 3D mobile link for 24 hours.
3. **Pro Monthly (`$29/mo USD` / `₹1,999/mo INR`):** Unlimited shipments, custom company logo on PDFs, saved templates & item catalog, JSON/CSV manifest exports.
4. **Pro Annual (`$249/yr USD` / `₹16,999/yr INR`):** Anchors against EasyCargo's $799/yr (~69% savings) — pitch to freight forwarders & manufacturers after their 2nd Day Pass.
5. **Day-1 Cash Accelerator — "Done-For-You Shipment Optimization" (`$99 USD` / `₹4,999 INR` one-time):** For busy export managers/factories shipping this week: *"Send me your Excel packing list for your next 40ft container or 32ft truck fleet. Within 2 hours I'll send you an optimized 3D load plan, axle-balance report, printable dock PDF, and tell you whether you can downsize a container — plus a free 30-day Pro license."* **This closes cash on Day 1–3 before self-serve traffic exists.**

---

## 2. Day-0 Go-Live Checklist (30–45 Minutes, $0 Infra Cost)

Execute in exact order right after the autonomous agent finishes building `loadcraft-3d/`:

- [ ] **1. Deploy Cloudflare D1 + Worker (`$0` free tier):**
  ```bash
  cd /Users/prayushkale/projects/sih-money/loadcraft-3d/apps/worker
  pnpm exec wrangler login
  pnpm exec wrangler d1 create loadcraft-db
  # Paste returned database_id into apps/worker/wrangler.toml
  pnpm exec wrangler d1 migrations apply loadcraft-db --remote
  pnpm exec wrangler secret put LICENSE_SIGNING_SECRET   # random 32-byte hex
  pnpm exec wrangler deploy
  ```
- [ ] **2. Deploy Frontend to Cloudflare Pages (`$0` free tier):**
  - Connect repo or run `pnpm exec wrangler pages deploy apps/web/dist --project-name loadcraft-3d`.
  - Set `VITE_API_BASE_URL=https://loadcraft-worker.<your-subdomain>.workers.dev` and `VITE_ENABLE_TEST_UNLOCK=false`.
  - Attach a clean subdomain on your existing domain immediately (`load.prayush.dev` — **$0**) until your first ₹2,000 / $25 in sales pays for a dedicated `.com` domain (e.g., `loadcraft3d.com`).
- [ ] **3. Activate Payments (No US LLC Required!):**
  - **Primary (Global USD + India INR/UPI): Dodo Payments (`dodopayments.com`)**
    - Create 3 products: `Day Pass ($9)`, `Pro Monthly ($29/mo)`, `Pro Annual ($249/yr)` (plus INR pricing if configured).
    - Add webhook URL `https://<worker-url>/api/webhooks/dodo` for `payment.succeeded` & `subscription.active`.
    - Set Worker secrets: `DODO_API_KEY`, `DODO_WEBHOOK_SECRET`, `DODO_PRODUCT_DAY_PASS`, `DODO_PRODUCT_PRO_MONTHLY`, `DODO_PRODUCT_PRO_ANNUAL`.
  - **Optional India Direct UPI Backup: Razorpay**
    - If Dodo KYC takes 24–48h, create 3 instant **Razorpay Payment Links** (`₹499 Day Pass`, `₹1,999/mo`, `₹4,999 Done-For-You Audit`) and wire `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` so you can collect UPI **today**!
- [ ] **4. Live Money Smoke Test:** Run one real ₹1 / test checkout, verify webhook mints `LC3D-...` key in D1, paste key into Upgrade Modal, confirm unwatermarked multi-page PDF downloads cleanly.
- [ ] **5. Record Two 30-Second Screen Recordings (Silent-Friendly with Big Captions!):**
  - **Clip A (Global Hook):** Paste 120 cartons from Excel → 40ft HC packs in 0.2 seconds → play 3D loading animation → show CoG & Axle bar → export multi-page warehouse PDF.
  - **Clip B (Bridgestone Tyre Viral Hook):** Show 32ft MXL truck loading tyres → click `Vertical (280 tyres)` → click `Cross-Laced (348 tyres — +24% more tyres in the same truck!)` in 3D.

---

## 3. The 5 Target Buyer Personas (Ranked by Speed to First Cash)

| Priority | Buyer Persona | Why They Pay Fast | Where to Find 30+ Today ($0) | Ticket Size |
|---|---|---|---|---|
| **1** | **Indian Exporters & Freight Forwarders (Start in Nagpur/MIHAN + Pune/Mumbai/Delhi/Tiruppur/Ludhiana)** | Ship 20ft/40ft containers & 32ft SXL/MXL trucks weekly; love WhatsApp + UPI; zero existing affordable tool for Indian truck specs | Google Maps (`freight forwarder Nagpur`, `customs house agent`, `export house MIDC Hingna/Butibori`), IndiaMART exporter listings, LinkedIn (`Export Manager`, `Logistics Manager` + India) | ₹499 Day Pass · ₹1,999/mo · ₹4,999 DFY Audit |
| **2** | **Global Freight Forwarders, NVOCCs & Container Stuffing Coordinators (US/UK/EU/UAE/SG)** | Actively searching for EasyCargo alternatives; $9/plan or $29/mo goes straight on a company credit card without VP approval | LinkedIn (`Freight Forwarding Operations`, `Container Planner`, `Export Coordinator`), Reddit `r/logistics`, `r/supplychain`, `r/freightbrokers` | $9 Day Pass · $29/mo · $249/yr |
| **3** | **Amazon FBA / Shopify D2C Importers (US/EU/India)** | Pay $3,000–$6,000 per 40ft container from China/India; optimizing carton sizing/loading saves 1 container every 4–5 shipments | Reddit `r/FulfillmentByAmazon`, `r/ecommerce`, FBA Discord/FB groups, YouTube/Twitter FBA sellers | $9 Day Pass · $29/mo |
| **4** | **Tyre, Drum, Furniture & Auto-Parts Manufacturers / Distributors** | Irregular cylindrical/non-stackable loads where Excel completely fails; Bridgestone cross-lacing demo immediately hooks operations heads | IndiaMART / LinkedIn (`Plant Dispatch Manager`, `Warehouse Head` at tyre/lubricant/furniture/appliance factories) | ₹1,999–₹16,999/yr · $249/yr |
| **5** | **3PL Warehouses & Domestic Fleet Dispatchers (India 14ft–32ft)** | Multi-stop delivery loading order + SXL vs MXL axle overload avoidance | Google Maps (`3PL warehouse`, `transport company MIHAN/Wadi Nagpur`), LinkedIn (`Dispatch Supervisor`) | ₹1,999/mo |

---

## 4. Word-for-Word Outreach Scripts (Trojan Horse Method)

> **Golden Rule of Cold Outreach:** Never write *"Check out my startup."* Show **proof on their exact vehicle/cargo** in under 70 words with a direct zero-signup link!

### Script 1 — Nagpur / India Transporter & Export House (WhatsApp / LinkedIn)
```text
Hi [Name], I'm an engineer based in Nagpur. I noticed [Company] handles [export shipments / 32ft container transport from MIHAN/Butibori].

I built a fast 3D truck & container load planner with Indian 14ft–32ft SXL/MXL and 20ft/40ft ISO presets — paste your Excel packing list, check front/rear axle balance, and print a step-by-step loading PDF for the dock team:
[link]/trucks/32ft-sxl-mxl-load-calculator (free to try, no login)

If you share one upcoming packing list (Excel/CSV), I'll run a free 3D optimization + printable loading plan for you in 15 mins to see if we can save space or avoid an extra truck. Worth trying on your next dispatch?
```

### Script 2 — Global Freight Forwarder / Export Coordinator (Cold Email / LinkedIn — EasyCargo Switcher)
```text
Subject: 3D container load plan for [Company] ($9/plan vs $79/mo)

Hi [Name],

Saw you manage export / container operations at [Company]. Are you currently planning 20ft/40ft container stuffing in Excel or paying ~$80/mo per seat for tools like EasyCargo?

I built LoadCraft 3D — you paste directly from Excel, it checks stackability/crush-weight/axle balance in 3D, and outputs a printable step-by-step warehouse loading PDF + a phone link for dock staff (no login required):
[link]/containers/40ft-hc-container-load-calculator

It's free for quick loads, or $9 for a single-shipment Day Pass ($29/mo unlimited). Want me to run one of your real packing lists through it today so you can compare the cubic utilization?

— Prayush
```

### Script 3 — Tyre / Lubricant Drum / Auto-Parts Factory (Clip B Video DM)
```text
Hi [Name], built a 3D truck loading engine specifically modeled on tyre/cylinder cross-lacing vs vertical/horizontal stacking (including roof chimney clearance + axle balance).

[Attach 20-sec Clip B video showing +20% tyres via Cross-Lacing in a 32ft MXL / 40ft HC]

Live interactive calculator (no signup): [link]/tyre-truck-loading-calculator

Happy to load your exact tyre/drum dimensions and truck specs for free so your dispatch team can test it on one truck this week. Interested?
```

### Script 4 — Amazon FBA / Importer (Community Post / Direct Reply)
```text
If you're trying to figure out whether your next shipment fits in a 20ft GP or needs a 40ft HC without paying $80/mo for load-planning software, I built a free browser 3D container planner where you paste straight from Excel/Sheets and get exact CBM %, weight distribution, and a printable stuffing PDF to send to your supplier in China/India:
[link]/containers/40ft-hc-container-load-calculator

Built it so suppliers can open a read-only 3D step-by-step link right on their phone without creating an account. Feedback on any missing carton/pallet constraints welcome!
```

### Script 5 — Day-3 & Day-7 Follow-Up (Short, Non-Pushy)
- **Day 3:** *"Quick bump [Name] — if you have a 20ft/40ft or 32ft Excel packing list handy this week, send it over and I'll turn around the 3D step-by-step PDF in 15 mins free so you can see the utilization diff."*
- **Day 7:** *"Last ping — leaving the free 3D calculator link here whenever your next tight container comes up: [link]. Cheers!"*

---

## 5. Objection-Handling Cheat Sheet

| Prospect Says | Exact Senior-to-Senior Reply |
|---|---|
| *"Our warehouse loaders just eyeball it — they've done this for 15 years."* | *"Experienced loaders are great at fitting boxes, but they don't know until the truck is 80% full whether the last 12 cartons won't fit or whether the rear axle is 1.5 tonnes overweight. This takes 30 seconds BEFORE loading starts so you know if you need a 20ft or 40ft — and they still get a clear visual bay guide on their phone."* |
| *"We already use Excel for CBM."* | *"Excel adds up total cubic meters, which misses geometry dead-space by 12–20% — 28 CBM of odd-sized cartons often won't fit in a 33 CBM container. Paste that same Excel sheet into LoadCraft and you immediately see the real 3D fit + exact unplaced boxes."* |
| *"My dock workers won't log into a software dashboard."* | *"They don't have to. Click Share → send the link on WhatsApp → they open a touch-friendly Step 1, Step 2, Step 3 visual guide right in their phone browser, or print the 2-page PDF."* |
| *"Can I trust the weight and crush rules?"* | *"Every single placement runs deterministic bounds, 75% floor-support, cumulative crush-weight, and front/rear axle lever-arm checks — and you can manually nudge any carton in 3D if a real-world dock constraint changes."* |
| *"Why pay $29/mo if we only ship twice a month?"* | *"Don't! Grab the $9 / ₹499 24-hour Day Pass only on the days you actually stuff a container. Zero recurring bill."* |

---

## 6. 14-Day Launch & Distribution Execution Calendar

| Days | Primary Revenue Actions | Daily Quota & Deliverable |
|---|---|---|
| **Day 1** | Deploy Worker + Pages + Dodo/Razorpay + record Clip A & Clip B | Live URL + real ₹1/$1 checkout verified + 10 local Nagpur MIHAN/MIDC exporter/transporter outreaches |
| **Day 2–3** | Direct outbound blitz (India + Global) + offer 5 free Trojan-Horse sample plans | **30 personalized outreaches/day** (15 LinkedIn Global Freight/FBA + 15 India/Nagpur Exporters via WhatsApp/Email) |
| **Day 4** | Visual social launches (Clip A + Clip B) | Post Clip B (Bridgestone Tyre Cross-Lacing +20% proof) on LinkedIn & X; post helpful tool walkthrough in `r/logistics` / `r/FulfillmentByAmazon` / `r/IndiaBusiness` (value-first, zero spam!) |
| **Day 5** | Show HN + IndieHackers Launch | *"Show HN: Browser-native 3D container & truck load planner with axle equilibrium and tyre cross-lacing (zero signup)"* — emphasize the pure-TS geometry & Bridgestone cross-lacing math! |
| **Day 6–7** | Convert sample-plan recipients + ship top 3 buyer-requested tweaks | Follow up on all 90+ Week-1 leads; close first Day Passes / DFY audits; fix ONLY friction reported by real shippers |
| **Day 8–10** | Product Hunt Launch + SEO Indexing | Submit sitemap + 4 SEO calculator URLs in Google Search Console; launch on Product Hunt with Clip A & Clip B; add 2 more high-intent preset pages based on search queries |
| **Day 11–14** | Freight-Forwarder Agency / Annual Upsell Push | Convert repeat Day Pass buyers into `$29/mo` or `$249/yr` Pro; reach out to 20 Indian/global customs brokers offering team multi-seat annual packs |

---

## 7. Unit Economics & Strict Kill / Double-Down Gates

- **Fixed Monthly Cost:** `$0` (Cloudflare Pages + Workers + D1 free tier; optional `$10/yr` domain paid ONLY out of first revenue).
- **Gross Margin:** `~95%` (after Dodo ~4% + $0.40 or Razorpay ~2% payment fees).
- **Break-Even Target to Replace Monthly Runway:**
  - **Milestone 1 (Day 1–7 Proof of Cash):** First `$50` / `₹4,000` (e.g., 2 Day Passes + 1 DFY Audit OR 2 Pro subscriptions).
  - **Milestone 2 (Month 1 — Survival Floor):** `₹40,000–₹80,000/mo` (`$500–$1,000/mo`) = ~20 Pro Monthly seats OR 15 Pro + 35 Day Passes + 2 DFY Audits.
  - **Milestone 3 (Month 3 — Strong Solo SaaS):** `$3,000/mo` (`~₹2.5L/mo`) = ~80 Pro Monthly + ~75 Day Passes/mo + 5 Annual renewals/mo.

### Non-Negotiable Kill / Pivot Rules (Anti-Sunk-Cost Guardrail)
- **Day 7 Gate (after >= 100 targeted outreaches + 3 community posts):**
  - **If `>= 3` paid checkouts OR `>= 10` real packing lists sent by shippers:** **DOUBLE DOWN.** Buy dedicated `.com`, expand SEO calculator pages (`53ft dry van`, `pallet calculator`, `LCL vs FCL`), build CSV templates for top buyer verticals.
  - **If `0` paid checkouts AND `< 5%` reply rate on 100 outreaches:** Diagnose *before* coding anything new — run 5 live 10-minute feedback calls with local Nagpur transporters/exporters to find whether the friction is **price, missing feature (e.g. LCL cost / GST invoice / mobile capture), or channel**.
- **Day 14 Gate:** If after fixing the #1 buyer objection and sending another 100 outreaches revenue is still `$0`, freeze `loadcraft-3d` cleanly as an automated SEO asset (it costs `$0/mo` to leave online forever!) and immediately spin up **Project #2** in `/Users/prayushkale/projects/sih-money/`!
