import { VEHICLE_CATALOG } from '@loadcraft/engine';
import { ArrowRight, BookOpen, Compass, Disc3, Gauge, GitBranch, Layers, Moon, Scale, Sun, Truck } from 'lucide-react';
import { useEffect, type ReactElement } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import '../components/studio.css';

const SHORTCUTS: ReadonlyArray<{ key: string; action: string }> = [
  { key: '1', action: 'Isometric 3/4 truck & cutaway view' },
  { key: '2', action: 'Side elevation (axle & stack profile)' },
  { key: '3', action: 'Top plan view' },
  { key: '4', action: 'Front bulkhead view' },
  { key: '5', action: 'Rear doors / L-R tire balance view' },
  { key: 'W', action: 'Cycle 3D Tire Load overlay (Off -> Axles -> Axles + L/R Balance)' },
  { key: 'X', action: 'Toggle X-Ray wireframe cargo view' },
  { key: 'Space', action: 'Play / pause step-by-step loading sequence' },
  { key: 'Arrow Left / Right', action: 'Step backward / forward through loading sequence' },
  { key: 'Ctrl+Z / Ctrl+Y', action: 'Undo / redo manual moves and cargo edits' },
];

export default function AboutGuidesPage(): ReactElement {
  const themeMode = usePlannerStore((s) => s.themeMode);

  useEffect(() => {
    document.title = 'About, Guides & SIH Origin | LoadCraft 3D';
    const desc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (desc) {
      desc.content =
        'LoadCraft 3D is a 100% free, MIT-licensed 3D container, truck, and tyre load planner born from Smart India Hackathon 2019 (Bridgestone SIH-2019-T7F1FC088).';
    }
  }, []);

  return (
    <div data-theme={themeMode} className="lc-studio min-h-dvh bg-[var(--lc-bg-canvas)] text-[var(--lc-ink-primary)]">
      <header className="sticky top-0 z-20 border-b border-[var(--lc-border)] bg-[var(--lc-bg-elevated)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <div className="flex items-center gap-3">
            <a href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight text-[var(--lc-ink-primary)]">
              <span className="flex h-6 w-6 items-center justify-center rounded-[4px] bg-[var(--lc-accent)] text-white">
                <Truck size={14} aria-hidden />
              </span>
              <span className="font-['Space_Grotesk',sans-serif] text-base font-bold tracking-tight">LoadCraft 3D</span>
            </a>
            <span className="hidden rounded-[3px] border border-[var(--lc-safe)]/30 bg-[var(--lc-safe-soft)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--lc-safe)] sm:inline-block">
              MIT Open Source
            </span>
          </div>
          <nav aria-label="Primary" className="flex items-center gap-4 text-xs font-medium">
            <a href="#origin" className="hidden text-[var(--lc-ink-secondary)] hover:text-[var(--lc-ink-primary)] md:inline">
              SIH Origin
            </a>
            <a href="#usage" className="hidden text-[var(--lc-ink-secondary)] hover:text-[var(--lc-ink-primary)] md:inline">
              Usage Guide
            </a>
            <a href="#deploy" className="hidden text-[var(--lc-ink-secondary)] hover:text-[var(--lc-ink-primary)] md:inline">
              Self-Host & Monetize
            </a>
            <a href="/credits" className="text-[var(--lc-ink-secondary)] hover:text-[var(--lc-ink-primary)]">
              Credits
            </a>
            <a
              href="https://github.com/prayushkale/loadcraft-3d"
              target="_blank"
              rel="noreferrer"
              className="hidden text-[var(--lc-ink-secondary)] hover:text-[var(--lc-ink-primary)] sm:inline"
            >
              GitHub
            </a>
            <button
              type="button"
              aria-label={themeMode === 'daylight' ? 'Switch to Night Shift' : 'Switch to Daylight Bay'}
              onClick={() => usePlannerStore.getState().setThemeMode(themeMode === 'daylight' ? 'night' : 'daylight')}
              className="flex h-7 w-7 items-center justify-center rounded-[4px] border border-[var(--lc-border)] bg-[var(--lc-bg-panel)] text-[var(--lc-ink-secondary)] hover:text-[var(--lc-ink-primary)]"
            >
              {themeMode === 'daylight' ? <Moon size={13} aria-hidden /> : <Sun size={13} aria-hidden />}
            </button>
            <a
              href="/"
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-[var(--lc-accent)] px-3 text-xs font-semibold text-white hover:opacity-95"
            >
              Open 3D Studio <ArrowRight size={13} aria-hidden />
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-12">
        {/* Hero */}
        <section className="grid gap-8 border-b border-[var(--lc-border)] pb-12 lg:grid-cols-[1.35fr_1fr] lg:items-end">
          <div>
            <p className="lc-num text-xs font-semibold uppercase tracking-[0.14em] text-[var(--lc-accent-ink)]">
              FREE FOREVER · MIT LICENSE · ZERO ACCOUNTS
            </p>
            <h1 className="mt-3 font-['Space_Grotesk',sans-serif] text-3xl font-bold tracking-tight text-[var(--lc-ink-primary)] sm:text-5xl sm:leading-[1.08]">
              Open-source 3D truck, container &amp; tyre load engineering.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[var(--lc-ink-secondary)]">
              LoadCraft 3D is a not-for-profit, browser-native 3D cargo packing and axle-weight workbench. Use it completely free for personal,
              academic, or warehouse operations — or fork it under the MIT License to self-host, rebrand, or launch your own commercial SaaS.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href="/"
                className="inline-flex h-10 items-center gap-2 rounded-[4px] bg-[var(--lc-accent)] px-4 text-sm font-semibold text-white hover:opacity-95"
              >
                Launch 3D Planner <ArrowRight size={15} aria-hidden />
              </a>
              <a
                href="/?preset=bridgestone-tyres-32mxl"
                className="inline-flex h-10 items-center gap-2 rounded-[4px] border border-[var(--lc-border-strong)] bg-[var(--lc-bg-elevated)] px-4 text-sm font-semibold text-[var(--lc-ink-primary)] hover:border-[var(--lc-accent)]"
              >
                <Disc3 size={15} aria-hidden /> Try Bridgestone Tyre Preset
              </a>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-3 rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-5">
            <div className="border-r border-b border-[var(--lc-border)] pb-3 pr-3">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-[var(--lc-ink-muted)]">Fleet Catalog</dt>
              <dd className="lc-num mt-1 font-['Space_Grotesk',sans-serif] text-2xl font-bold text-[var(--lc-ink-primary)]">
                {VEHICLE_CATALOG.length} Vehicles
              </dd>
              <dd className="mt-0.5 text-[11px] text-[var(--lc-ink-secondary)]">ISO, India &amp; NA/EU + 3D Cabs</dd>
            </div>
            <div className="border-b border-[var(--lc-border)] pb-3 pl-2">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-[var(--lc-ink-muted)]">Solver Ceiling</dt>
              <dd className="lc-num mt-1 font-['Space_Grotesk',sans-serif] text-2xl font-bold text-[var(--lc-ink-primary)]">2,500 Items</dd>
              <dd className="mt-0.5 text-[11px] text-[var(--lc-ink-secondary)]">Up to 10 containers, 100% client-side</dd>
            </div>
            <div className="border-r border-[var(--lc-border)] pr-3 pt-2">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-[var(--lc-ink-muted)]">Axle &amp; Tire Loads</dt>
              <dd className="lc-num mt-1 font-['Space_Grotesk',sans-serif] text-2xl font-bold text-[var(--lc-ink-primary)]">Multi-Axle</dd>
              <dd className="mt-0.5 text-[11px] text-[var(--lc-ink-secondary)]">3D force vectors &amp; L/R balance</dd>
            </div>
            <div className="pl-2 pt-2">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-[var(--lc-ink-muted)]">License &amp; Cost</dt>
              <dd className="lc-num mt-1 font-['Space_Grotesk',sans-serif] text-2xl font-bold text-[var(--lc-safe)]">$0 · MIT</dd>
              <dd className="mt-0.5 text-[11px] text-[var(--lc-ink-secondary)]">Commercial monetization allowed</dd>
            </div>
          </dl>
        </section>

        {/* Origin: SIH 2019 */}
        <section id="origin" className="grid gap-6 border-b border-[var(--lc-border)] py-12 lg:grid-cols-[0.9fr_1.5fr]">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--lc-accent-ink)]">
              <Compass size={14} aria-hidden /> The Core Idea &amp; Origin
            </div>
            <h2 className="mt-2 font-['Space_Grotesk',sans-serif] text-2xl font-bold tracking-tight text-[var(--lc-ink-primary)]">
              Born from Smart India Hackathon 2019 (Bridgestone India)
            </h2>
            <p className="lc-num mt-2 text-xs text-[var(--lc-ink-muted)]">Problem Code: SIH-2019-T7F1FC088 / SIH2019-430</p>
          </div>
          <div className="space-y-4 text-sm leading-relaxed text-[var(--lc-ink-secondary)]">
            <p>
              LoadCraft 3D grew directly out of <strong className="text-[var(--lc-ink-primary)]">Smart India Hackathon 2019</strong> Problem Statement{' '}
              <code className="lc-num rounded-[3px] bg-[var(--lc-bg-subtle)] px-1.5 py-0.5 text-xs text-[var(--lc-ink-primary)]">
                SIH-2019-T7F1FC088
              </code>{' '}
              issued by <strong className="text-[var(--lc-ink-primary)]">Bridgestone India</strong>:{' '}
              <em>&ldquo;Optimization of Space Utilization in Truck Loading for Tyres.&rdquo;</em>
            </p>
            <p>
              In automotive tyre logistics across Indian 32ft SXL/MXL and 20ft/40ft fleets, manual loading leaves 15–25% of truck volume unused,
              causes rear-axle overloads, and fails to account for the mandatory <strong className="text-[var(--lc-ink-primary)]">100 mm roof ventilation chimney</strong>{' '}
              required to prevent rubber heat distortion in transit.
            </p>
            <div className="grid gap-3 pt-2 sm:grid-cols-3">
              <div className="rounded-[5px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-3.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--lc-ink-primary)]">1. Vertical Rows</h3>
                <p className="mt-1.5 text-xs text-[var(--lc-ink-secondary)]">
                  Tyres stand upright on tread side-by-side. Fast to roll off at destination, ideal for narrow mixed loads.
                </p>
              </div>
              <div className="rounded-[5px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-3.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--lc-ink-primary)]">2. Horizontal Chimneys</h3>
                <p className="mt-1.5 text-xs text-[var(--lc-ink-secondary)]">
                  Flat stacked columns using hexagonal offset rows to maximize floor contact while respecting roof clearance.
                </p>
              </div>
              <div className="rounded-[5px] border border-[var(--lc-accent)]/40 bg-[var(--lc-accent-soft)] p-3.5">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--lc-accent-ink)]">3. Cross-Laced (Ricked)</h3>
                <p className="mt-1.5 text-xs text-[var(--lc-ink-primary)]">
                  Interlocking tilted herringbone layers that nest sidewall-into-rim, boosting tyre count by 15–30% per 32ft truck.
                </p>
              </div>
            </div>
            <p className="text-xs text-[var(--lc-ink-muted)]">
              Read the complete problem breakdown, constraints, and mathematical model in{' '}
              <code className="lc-num">docs/guides/ORIGIN_SIH_PROBLEM_STATEMENT.md</code> in the GitHub repository.
            </p>
          </div>
        </section>

        {/* Usage Guide */}
        <section id="usage" className="border-b border-[var(--lc-border)] py-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--lc-accent-ink)]">
                <BookOpen size={14} aria-hidden /> Operator Usage Guide
              </div>
              <h2 className="mt-2 font-['Space_Grotesk',sans-serif] text-2xl font-bold tracking-tight text-[var(--lc-ink-primary)]">
                From manifest to 3D loading bay in 4 steps
              </h2>
            </div>
            <span className="lc-num text-xs text-[var(--lc-ink-muted)]">Full manual: docs/guides/USAGE_GUIDE.md</span>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: '01',
                icon: <Truck size={15} aria-hidden />,
                title: 'Select Vehicle & 3D Chassis',
                body: 'Pick any of 19 ISO containers, India trucks (Tata Ace 7ft to 32ft MXL), or NA/EU trailers. Toggle ISO Trailer Mount to put a 20ft/40ft container on a full tractor-trailer chassis.',
              },
              {
                step: '02',
                icon: <Layers size={15} aria-hidden />,
                title: 'Add or Paste Cargo Manifest',
                body: 'Enter Boxes, Pallets, Drums, or Tyres manually or paste directly from Excel / upload CSV & XLSX. Configure stackability, fragility, crush limits, and multi-stop LIFO order.',
              },
              {
                step: '03',
                icon: <Gauge size={15} aria-hidden />,
                title: 'Inspect 3D Tire & Axle Loads',
                body: 'Click Tire Loads (or press W) to project real-time downward force arrows, kg/lb readouts, utilization % on every axle station, plus Rear L/R lateral balance from the tail doors.',
              },
              {
                step: '04',
                icon: <Scale size={15} aria-hidden />,
                title: 'Export PDF, Coordinates & QR',
                body: 'Download unwatermarked multi-page warehouse PDFs with 3D views & step diagrams, export JSON/CSV coordinates, or generate a QR link for mobile loading crews.',
              },
            ].map((card) => (
              <article key={card.step} className="rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-4">
                <div className="flex items-center justify-between">
                  <span className="lc-num text-xs font-bold text-[var(--lc-accent-ink)]">STEP {card.step}</span>
                  <span className="text-[var(--lc-ink-muted)]">{card.icon}</span>
                </div>
                <h3 className="mt-2 font-['Space_Grotesk',sans-serif] text-base font-semibold text-[var(--lc-ink-primary)]">{card.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--lc-ink-secondary)]">{card.body}</p>
              </article>
            ))}
          </div>

          <div className="mt-8 rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--lc-ink-muted)]">Studio Keyboard Shortcuts</h3>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {SHORTCUTS.map((s) => (
                <div key={s.key} className="flex items-center justify-between gap-3 border-t border-[var(--lc-border)] pt-2 text-xs">
                  <span className="text-[var(--lc-ink-secondary)]">{s.action}</span>
                  <kbd className="lc-num shrink-0 rounded-[3px] border border-[var(--lc-border-strong)] bg-[var(--lc-bg-panel)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--lc-ink-primary)]">
                    {s.key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Self-hosting & Monetization */}
        <section id="deploy" className="grid gap-6 border-b border-[var(--lc-border)] py-12 lg:grid-cols-2">
          <div className="rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-6">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--lc-accent-ink)]">
              <GitBranch size={14} aria-hidden /> Deployment &amp; Self-Hosting
            </div>
            <h2 className="mt-2 font-['Space_Grotesk',sans-serif] text-xl font-bold text-[var(--lc-ink-primary)]">
              Zero-cost static deploy or full edge stack
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--lc-ink-secondary)]">
              All 3D rendering, bin-packing, multi-axle physics, tyre lacing, and PDF generation run 100% locally in the user&rsquo;s browser.
              Deploy <code className="lc-num">apps/web/dist</code> to Cloudflare Pages, Vercel, Netlify, or GitHub Pages for <strong className="text-[var(--lc-ink-primary)]">$0/month</strong>.
            </p>
            <pre className="lc-num mt-4 overflow-x-auto rounded-[4px] border border-[var(--lc-border)] bg-[var(--lc-bg-panel)] p-3 text-xs text-[var(--lc-ink-primary)]">
              {`git clone https://github.com/prayushkale/loadcraft-3d.git
cd loadcraft-3d
pnpm install
pnpm dev`}
            </pre>
            <p className="mt-3 text-xs text-[var(--lc-ink-muted)]">
              Need short cloud links (<code className="lc-num">/view/:slug</code>)? Deploy the optional Cloudflare Worker + D1 backend in{' '}
              <code className="lc-num">apps/worker</code>. See <code className="lc-num">docs/guides/DEPLOYMENT_GUIDE.md</code>.
            </p>
          </div>

          <div className="rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-6">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--lc-safe)]">
              MIT Commercial Freedom
            </div>
            <h2 className="mt-2 font-['Space_Grotesk',sans-serif] text-xl font-bold text-[var(--lc-ink-primary)]">
              Allowed to white-label &amp; monetize
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--lc-ink-secondary)]">
              This repository is released under the permissive <strong className="text-[var(--lc-ink-primary)]">MIT License</strong>. You are
              explicitly permitted to modify, integrate into proprietary ERP/WMS software, white-label for logistics clients, or operate your own
              paid SaaS using the codebase.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[var(--lc-ink-secondary)]">
              An optional SaaS paywall and Dodo Payments / Razorpay license engine are already built and tested in the repository. By default,
              everything is 100% unlocked. To turn on paid tiers in your own fork, set:
            </p>
            <pre className="lc-num mt-3 overflow-x-auto rounded-[4px] border border-[var(--lc-border)] bg-[var(--lc-bg-panel)] p-3 text-xs text-[var(--lc-ink-primary)]">
              {`VITE_MONETIZATION_MODE=saas`}
            </pre>
            <p className="mt-3 text-xs text-[var(--lc-ink-muted)]">
              Full instructions &amp; webhook setup are documented in <code className="lc-num">docs/guides/DEPLOYMENT_GUIDE.md</code> and{' '}
              <code className="lc-num">docs/guides/HOW_IT_WAS_BUILT.md</code>.
            </p>
          </div>
        </section>

        {/* Footer links */}
        <footer className="flex flex-wrap items-center justify-between gap-4 pt-8 text-xs text-[var(--lc-ink-muted)]">
          <span>LoadCraft 3D · MIT License · Free &amp; Open-Source Logistics Engineering</span>
          <div className="flex flex-wrap gap-4">
            <a href="/" className="hover:text-[var(--lc-ink-primary)]">3D Studio</a>
            <a href="/containers/40ft-hc-container-load-calculator" className="hover:text-[var(--lc-ink-primary)]">40ft HC Calculator</a>
            <a href="/trucks/32ft-sxl-mxl-load-calculator" className="hover:text-[var(--lc-ink-primary)]">32ft SXL/MXL Calculator</a>
            <a href="/tyre-truck-loading-calculator" className="hover:text-[var(--lc-ink-primary)]">Tyre Calculator</a>
            <a href="/credits" className="hover:text-[var(--lc-ink-primary)]">3D Asset Credits</a>
            <a href="https://github.com/prayushkale/loadcraft-3d" target="_blank" rel="noreferrer" className="hover:text-[var(--lc-ink-primary)]">
              GitHub Repo
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
