import { ArrowLeft, Box, Cpu, Moon, Scale, Sun, Truck } from 'lucide-react';
import { useEffect, type ReactElement } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import '../components/studio.css';

interface ModelCredit {
  file: string;
  archetype: string;
  vehicles: string;
  reference: string;
  license: string;
  generator: string;
}

const MODEL_CREDITS: readonly ModelCredit[] = [
  {
    file: 'cab-eu-tractor.glb',
    archetype: 'EU Cab-Over Tractor',
    vehicles: 'Euro 13.6m Mega, ISO 20ft/40ft/45ft on Trailer',
    reference: 'Wikimedia Commons: Scania R400 front three-quarter',
    license: 'CC BY-SA 4.0 (Reference) · Generated 3D Mesh',
    generator: 'fal.ai / fal-ai/trellis',
  },
  {
    file: 'cab-na-tractor.glb',
    archetype: 'North America Conventional Tractor',
    vehicles: 'NA 53ft Dry Van Trailer',
    reference: 'Wikimedia Commons: Freightliner Cascadia Day Cab',
    license: 'CC BY-SA 4.0 (Reference) · Generated 3D Mesh',
    generator: 'fal.ai / fal-ai/trellis',
  },
  {
    file: 'cab-in-heavy-hcv.glb',
    archetype: 'India Heavy Commercial Cab (HCV)',
    vehicles: 'India 32ft SXL, 32ft MXL, 24ft Heavy, 22ft Closed',
    reference: 'Wikimedia Commons: Eicher Pro 8055 Heavy Truck',
    license: 'CC0 1.0 Public Domain (Reference) · Generated 3D Mesh',
    generator: 'fal.ai / fal-ai/trellis',
  },
  {
    file: 'cab-in-medium-lcv.glb',
    archetype: 'India Medium Commercial Cab (ICV/LCV)',
    vehicles: 'India 20ft Closed, 19ft Eicher, 17ft Eicher, 14ft Eicher',
    reference: 'Wikimedia Commons: Tata Prima Commercial Cab',
    license: 'CC BY-SA 4.0 (Reference) · Generated 3D Mesh',
    generator: 'fal.ai / fal-ai/trellis',
  },
  {
    file: 'cab-in-bolero.glb',
    archetype: 'India Pickup Cab',
    vehicles: 'Mahindra Bolero Pik-Up 8ft',
    reference: 'Wikimedia Commons: Mahindra Bolero Pik-Up',
    license: 'CC BY-SA 4.0 (Reference) · Generated 3D Mesh',
    generator: 'fal.ai / fal-ai/trellis',
  },
  {
    file: 'cab-in-ace.glb',
    archetype: 'India Mini-Truck Cab',
    vehicles: 'Tata Ace 7ft (Chota Hathi)',
    reference: 'Wikimedia Commons: Tata Ace EX2',
    license: 'CC BY-SA 4.0 (Reference) · Generated 3D Mesh',
    generator: 'fal.ai / fal-ai/trellis',
  },
];

const TECH_STACK: ReadonlyArray<{ name: string; role: string; license: string }> = [
  { name: 'Three.js', role: 'WebGL 3D scene, GLTFLoader, PMREM RoomEnvironment, instanced cargo', license: 'MIT' },
  { name: 'React 19 + Vite 6 + TypeScript 5', role: 'Studio UI, Web Worker solver orchestration, instant HMR & bundling', license: 'MIT / Apache-2.0' },
  { name: 'Zustand + Tailwind CSS v4', role: 'Reactive state store, undo/redo history, Daylight Bay & Night Shift tokens', license: 'MIT' },
  { name: 'jsPDF + SheetJS (xlsx)', role: 'Client-side multi-page warehouse PDF reports & Excel/CSV import', license: 'MIT / Apache-2.0' },
  { name: 'Lucide React', role: 'Crisp monochrome industrial vector iconography', license: 'ISC' },
  { name: 'Hono + Cloudflare Workers + D1', role: 'Optional serverless edge API for short share links & opt-in SaaS licensing', license: 'MIT' },
];

export default function CreditsPage(): ReactElement {
  const themeMode = usePlannerStore((s) => s.themeMode);

  useEffect(() => {
    document.title = '3D Asset Credits & Open-Source Attribution | LoadCraft 3D';
  }, []);

  return (
    <div data-theme={themeMode} className="lc-studio min-h-dvh bg-[var(--lc-bg-canvas)] text-[var(--lc-ink-primary)]">
      <header className="sticky top-0 z-20 border-b border-[var(--lc-border)] bg-[var(--lc-bg-elevated)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-3">
          <a href="/" className="flex items-center gap-2 text-sm font-semibold text-[var(--lc-ink-primary)]">
            <span className="flex h-6 w-6 items-center justify-center rounded-[4px] bg-[var(--lc-accent)] text-white">
              <Truck size={14} aria-hidden />
            </span>
            <span className="font-['Space_Grotesk',sans-serif] text-base font-bold tracking-tight">LoadCraft 3D</span>
          </a>
          <div className="flex items-center gap-3 text-xs font-medium">
            <a href="/about" className="text-[var(--lc-ink-secondary)] hover:text-[var(--lc-ink-primary)]">
              About &amp; Guides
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
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[var(--lc-border-strong)] bg-[var(--lc-bg-panel)] px-3 text-xs font-semibold text-[var(--lc-ink-primary)] hover:border-[var(--lc-accent)]"
            >
              <ArrowLeft size={13} aria-hidden /> Back to Studio
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-10">
        <p className="lc-num text-xs font-semibold uppercase tracking-[0.14em] text-[var(--lc-accent-ink)]">TRANSPARENCY &amp; ATTRIBUTION</p>
        <h1 className="mt-2 font-['Space_Grotesk',sans-serif] text-3xl font-bold tracking-tight text-[var(--lc-ink-primary)]">
          3D Vehicle Models, Open-Source Stack &amp; License
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--lc-ink-secondary)]">
          LoadCraft 3D uses a hybrid 3D truck architecture: 6 real-reference truck cab GLB meshes generated via <code className="lc-num">fal-ai/trellis</code>{' '}
          ($0.12 total generation cost across the entire fleet), paired with a millimeter-accurate parametric Three.js ladder chassis, realistic
          multi-axle wheel assemblies, and cutaway corrugated cargo bodies so every vehicle matches exact internal catalog specs.
        </p>

        {/* 3D Cab GLBs */}
        <section className="mt-8">
          <h2 className="flex items-center gap-2 font-['Space_Grotesk',sans-serif] text-lg font-bold text-[var(--lc-ink-primary)]">
            <Box size={16} className="text-[var(--lc-accent)]" aria-hidden /> 3D Truck Cab Archetypes (6 GLBs)
          </h2>
          <div className="mt-3 overflow-x-auto rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)]">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="bg-[var(--lc-bg-panel)] text-[10.5px] font-semibold uppercase tracking-wide text-[var(--lc-ink-muted)]">
                <tr>
                  <th className="px-3 py-2.5">GLB Asset</th>
                  <th className="px-3 py-2.5">Archetype &amp; Mapped Vehicles</th>
                  <th className="px-3 py-2.5">Reference &amp; Pipeline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--lc-border)]">
                {MODEL_CREDITS.map((m) => (
                  <tr key={m.file}>
                    <td className="lc-num whitespace-nowrap px-3 py-2.5 font-medium text-[var(--lc-ink-primary)]">{m.file}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-[var(--lc-ink-primary)]">{m.archetype}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--lc-ink-secondary)]">{m.vehicles}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="text-[var(--lc-ink-primary)]">{m.reference}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--lc-ink-muted)]">
                        {m.license} · {m.generator}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-[var(--lc-ink-muted)]">
            Complete fal.ai request IDs, Wikimedia URLs, and asset checksums are tracked in <code className="lc-num">docs/fal-ledger.md</code>.
          </p>
        </section>

        {/* Tech stack */}
        <section className="mt-10">
          <h2 className="flex items-center gap-2 font-['Space_Grotesk',sans-serif] text-lg font-bold text-[var(--lc-ink-primary)]">
            <Cpu size={16} className="text-[var(--lc-accent)]" aria-hidden /> Open-Source Dependencies
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {TECH_STACK.map((t) => (
              <div key={t.name} className="rounded-[5px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--lc-ink-primary)]">{t.name}</span>
                  <span className="lc-num rounded-[3px] border border-[var(--lc-border)] bg-[var(--lc-bg-panel)] px-1.5 py-0.5 text-[10px] text-[var(--lc-ink-secondary)]">
                    {t.license}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--lc-ink-secondary)]">{t.role}</p>
              </div>
            ))}
          </div>
        </section>

        {/* MIT License */}
        <section className="mt-10 rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-5">
          <h2 className="flex items-center gap-2 font-['Space_Grotesk',sans-serif] text-lg font-bold text-[var(--lc-ink-primary)]">
            <Scale size={16} className="text-[var(--lc-safe)]" aria-hidden /> MIT License
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[var(--lc-ink-secondary)]">
            Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files, to deal
            in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense,
            and/or sell copies of the Software, subject to preserving the copyright and permission notice. See root <code className="lc-num">LICENSE</code>{' '}
            for the full text.
          </p>
        </section>
      </main>
    </div>
  );
}
