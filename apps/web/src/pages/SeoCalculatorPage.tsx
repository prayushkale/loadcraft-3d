import { useEffect, useRef, type ReactElement } from 'react';
import { getContainerById, type ContainerSpec } from '@loadcraft/engine';
import { Truck } from 'lucide-react';
import { StudioLayout } from '../components/StudioLayout';
import { usePlannerStore } from '../store/usePlannerStore';
import '../components/studio.css';

const SITE_ORIGIN = 'https://load.prayush.dev';

interface FaqItem {
  q: string;
  a: string;
}

export interface SeoConfig {
  routePath: string;
  containerId: string;
  preload: { kind: 'vehicle' } | { kind: 'preset'; presetId: string };
  title: string;
  description: string;
  h1: string;
  intro: string;
  howItWorks: string[];
  faq: FaqItem[];
  extra: 'none' | 'truck-compare' | 'tyre-guide';
}

const COMMON_HOW_IT_WORKS = [
  'Pick the vehicle or keep the preloaded one. Dimensions and 3D chassis geometry come from the built-in catalog.',
  'Add cargo by SKU, or paste rows from a spreadsheet. Each SKU gets its own dimensions, weight, and quantity.',
  'Inspect volume and weight utilisation, 3D tire & axle loads, and the unplaced-items list.',
  'Step through the loading sequence in 3D, then export the unwatermarked warehouse PDF.',
];

export const SEO_CONFIG: Readonly<Record<string, SeoConfig>> = {
  '/containers/20ft-container-load-calculator': {
    routePath: '/containers/20ft-container-load-calculator',
    containerId: 'iso-20ft-gp',
    preload: { kind: 'vehicle' },
    title: '20ft Container Load Calculator — Free Open-Source 3D Loading Plan',
    description:
      'Free MIT open-source 3D 20ft container load calculator. Plan cartons and pallets in a 20ft GP container, inspect 3D tire & axle loads, and print a warehouse loading PDF.',
    h1: '20ft Container Load Calculator',
    intro:
      'Plan cartons, pallets, and drums in a 20ft GP container in 3D — 100% free and open source with no signup, unlimited SKUs, and full warehouse PDF export.',
    howItWorks: COMMON_HOW_IT_WORKS,
    faq: [
      {
        q: 'How many cartons fit in a 20ft container?',
        a: 'It depends on carton size, stacking rules, and weight. Enter your real carton dimensions and the planner reports how many fit and what limits the load.',
      },
      {
        q: 'Is this calculator free?',
        a: 'Yes. LoadCraft 3D is 100% free and MIT open source — unlimited SKUs up to 2,500 items, multi-container auto-split, and full PDF export with no account.',
      },
      {
        q: 'Does it check the weight and axle limits?',
        a: 'Yes. The planner compares cargo weight to container payload and renders live 3D downward axle/tire load arrows and centre of gravity.',
      },
      {
        q: 'Can I export the loading plan?',
        a: 'Yes. Export a multi-page unwatermarked warehouse PDF with 3D step views, JSON/CSV coordinates, or a QR link for loading crews.',
      },
    ],
    extra: 'none',
  },
  '/containers/40ft-hc-container-load-calculator': {
    routePath: '/containers/40ft-hc-container-load-calculator',
    containerId: 'iso-40ft-hc',
    preload: { kind: 'vehicle' },
    title: '40ft High Cube Container Load Calculator — Free 3D Loading Plan',
    description:
      'Free open-source 3D 40ft high cube container load calculator. Plan mixed cartons in a 40HC, inspect 3D tire loads on trailer chassis, and export warehouse PDFs.',
    h1: '40ft High Cube Container Load Calculator',
    intro:
      'Load a 40ft HC container in 3D with mixed cartons and pallets. Mount it on a tractor-trailer chassis to inspect full multi-axle and tire load distribution.',
    howItWorks: COMMON_HOW_IT_WORKS,
    faq: [
      {
        q: 'What is the difference between a 40ft and a 40ft high cube?',
        a: 'A 40ft high cube (40HC) has more internal height than a standard 40ft GP container. The catalog figures for each are shown in the spec table below.',
      },
      {
        q: 'Can the planner split a shipment across multiple containers?',
        a: 'Yes. Enable multi-container auto-split in Settings to split large shipments across up to 10 containers automatically.',
      },
      {
        q: 'Are the dimensions exact?',
        a: 'The dimensions are the internal usable figures in the built-in catalog. Check the door opening and any obstacles against your own container before final loading.',
      },
    ],
    extra: 'none',
  },
  '/trucks/32ft-sxl-mxl-load-calculator': {
    routePath: '/trucks/32ft-sxl-mxl-load-calculator',
    containerId: 'in-32ft-mxl',
    preload: { kind: 'vehicle' },
    title: '32ft SXL vs MXL Truck Load Calculator — India (Free 3D)',
    description:
      'Free 3D planner for India 32ft SXL and MXL trucks. Compare internal dimensions, payload, multi-axle tire loads, and print a loading PDF.',
    h1: '32ft SXL vs MXL Truck Load Calculator',
    intro:
      'Plan a 32ft MXL truck load in 3D with realistic cab, chassis, and 3D tire-load arrows, and compare it directly against a 32ft SXL.',
    howItWorks: COMMON_HOW_IT_WORKS,
    faq: [
      {
        q: 'What is the difference between SXL and MXL?',
        a: 'SXL is a single-axle 32ft body with a lower payload (~7,500 kg). MXL is a multi-axle tandem body with a higher payload (~15,000 kg). The comparison table shows exact catalog values.',
      },
      {
        q: 'Why does the planner warn about the weight limit?',
        a: 'If total cargo weight is above the vehicle payload, or a front/rear axle station exceeds its limit, the 3D tire-load arrow turns red and flags the overload.',
      },
      {
        q: 'Can I use the planner for multi-stop deliveries?',
        a: 'Yes. Assign stop numbers to cargo so Stop 1 sits closest to the rear doors (LIFO unloading order).',
      },
    ],
    extra: 'truck-compare',
  },
  '/tyre-truck-loading-calculator': {
    routePath: '/tyre-truck-loading-calculator',
    containerId: 'in-32ft-mxl',
    preload: { kind: 'preset', presetId: 'bridgestone-tyres-32mxl' },
    title: 'Tyre Truck Loading Calculator — Vertical, Horizontal & Cross-Laced',
    description:
      'Free 3D tyre truck loading calculator born from Smart India Hackathon 2019 (Bridgestone). Compare vertical, horizontal, and cross-laced tyre patterns in a 32ft MXL.',
    h1: 'Tyre Truck Loading Calculator',
    intro:
      'Compare vertical, horizontal, and cross-laced tyre patterns in a 32ft MXL truck with a 100 mm roof ventilation chimney gap.',
    howItWorks: [
      'The preloaded example is the Smart India Hackathon Bridgestone tyre load in a 32ft MXL.',
      'Switch between vertical, horizontal, and cross-laced patterns in the Tyre Pattern Matrix in the telemetry rail.',
      'Each pattern shows its exact tyre count so you can compare space utilization side-by-side.',
      'Add your own tyre SKUs with outer diameter, rim diameter, and tread width from your datasheet.',
    ],
    faq: [
      {
        q: 'What is cross-laced tyre loading?',
        a: 'Cross-laced (ricked) loading tilts and interleaves tyres in herringbone layers so sidewalls nest together, typically fitting 15–30% more tyres.',
      },
      {
        q: 'Does the planner leave space for ventilation?',
        a: 'Yes. The preset reserves a 100 mm chimney gap under the roof. You can adjust it in Vehicle Settings.',
      },
      {
        q: 'Can I use my own tyre sizes?',
        a: 'Yes. Enter the outer diameter, tread width, and rim diameter for each tyre SKU.',
      },
    ],
    extra: 'tyre-guide',
  },
};

function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

function setMeta(name: string, content: string): void {
  let el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.name = name;
    document.head.appendChild(el);
  }
  el.content = content;
}

function setCanonical(href: string): void {
  let el = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.rel = 'canonical';
    document.head.appendChild(el);
  }
  el.href = href;
}

function faqJsonLd(faq: FaqItem[]): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  });
}

function SpecRows({ spec }: { spec: ContainerSpec }): ReactElement {
  const rows: Array<[string, string]> = [
    ['Internal length × width × height', `${fmt(spec.lengthMm)} × ${fmt(spec.widthMm)} × ${fmt(spec.heightMm)} mm`],
    ['Door opening (width × height)', `${fmt(spec.doorWidthMm)} × ${fmt(spec.doorHeightMm)} mm`],
    ['Max payload', `${fmt(spec.maxPayloadKg)} kg`],
    ['Tare weight', `${fmt(spec.axleSpec.tareWeightKg)} kg`],
    ['Max front axle / rear axle', `${fmt(spec.axleSpec.maxFrontAxleKg)} / ${fmt(spec.axleSpec.maxRearAxleKg)} kg`],
  ];
  return (
    <table className="w-full text-sm">
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label} className="border-t border-[var(--lc-border)]">
            <th scope="row" className="py-2 pr-4 text-left font-normal text-[var(--lc-ink-secondary)]">
              {label}
            </th>
            <td className="lc-num py-2 text-right font-medium text-[var(--lc-ink-primary)]">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TruckCompare(): ReactElement | null {
  const sxl = getContainerById('in-32ft-sxl');
  const mxl = getContainerById('in-32ft-mxl');
  if (!sxl || !mxl) return null;
  const rows: Array<{ label: string; get: (s: ContainerSpec) => string }> = [
    { label: 'Internal L × W × H (mm)', get: (s) => `${fmt(s.lengthMm)} × ${fmt(s.widthMm)} × ${fmt(s.heightMm)}` },
    { label: 'Door (W × H, mm)', get: (s) => `${fmt(s.doorWidthMm)} × ${fmt(s.doorHeightMm)}` },
    { label: 'Max payload (kg)', get: (s) => fmt(s.maxPayloadKg) },
    { label: 'Tare weight (kg)', get: (s) => fmt(s.axleSpec.tareWeightKg) },
  ];
  return (
    <section aria-labelledby="sxl-mxl-heading" className="mt-10">
      <h2 id="sxl-mxl-heading" className="mb-3 font-['Space_Grotesk',sans-serif] text-base font-bold">
        SXL vs MXL — catalog comparison
      </h2>
      <table className="w-full rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] text-sm">
        <thead className="bg-[var(--lc-bg-panel)] text-left text-[var(--lc-ink-muted)]">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">Spec</th>
            <th scope="col" className="px-3 py-2 font-medium">{sxl.shortName}</th>
            <th scope="col" className="px-3 py-2 font-medium">{mxl.shortName}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-[var(--lc-border)]">
              <th scope="row" className="px-3 py-2 text-left font-normal text-[var(--lc-ink-secondary)]">
                {row.label}
              </th>
              <td className="lc-num px-3 py-2">{row.get(sxl)}</td>
              <td className="lc-num px-3 py-2">{row.get(mxl)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function TyreGuide(): ReactElement {
  const patterns: Array<{ name: string; body: string }> = [
    {
      name: 'Vertical',
      body: 'Tyres stand upright on their tread, one row per slot. Simple to load and unload, but uses floor length quickly.',
    },
    {
      name: 'Horizontal',
      body: 'Tyres lie flat, stacked by layer. Uses less length but more height, so check roof clearance and the ventilation gap.',
    },
    {
      name: 'Cross-laced',
      body: 'Layers alternate orientation so the stack interlocks. Fits more tyres in the same space; the Tyre Pattern Matrix shows exact counts.',
    },
  ];
  return (
    <section aria-labelledby="tyre-guide-heading" className="mt-10">
      <h2 id="tyre-guide-heading" className="mb-3 font-['Space_Grotesk',sans-serif] text-base font-bold">
        Vertical, horizontal, and cross-laced loading
      </h2>
      <div className="grid gap-3 md:grid-cols-3">
        {patterns.map((p) => (
          <div key={p.name} className="rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-4">
            <h3 className="text-sm font-semibold">{p.name}</h3>
            <p className="mt-2 text-sm text-[var(--lc-ink-secondary)]">{p.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function SeoCalculatorPage(props: { routePath: string }): ReactElement {
  const { routePath } = props;
  const config = SEO_CONFIG[routePath];
  const themeMode = usePlannerStore((s) => s.themeMode);
  const preloadedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!config || preloadedFor.current === routePath) return;
    preloadedFor.current = routePath;
    const store = usePlannerStore.getState();
    if (config.preload.kind === 'preset') {
      store.loadPreset(config.preload.presetId);
    } else {
      store.applyVehicle(config.containerId);
    }
  }, [config, routePath]);

  useEffect(() => {
    if (!config) return;
    document.title = config.title;
    setMeta('description', config.description);
    setCanonical(`${SITE_ORIGIN}${config.routePath}`);
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = 'seo-faq-jsonld';
    script.textContent = faqJsonLd(config.faq);
    document.head.appendChild(script);
    return () => {
      script.remove();
    };
  }, [config]);

  if (!config) {
    return (
      <main data-theme={themeMode} className="lc-studio min-h-dvh bg-[var(--lc-bg-canvas)] p-8 text-[var(--lc-ink-primary)]">
        <h1 className="text-xl font-semibold">Page not found</h1>
        <a href="/" className="mt-4 inline-block text-[var(--lc-accent-ink)] underline">
          Open the planner
        </a>
      </main>
    );
  }

  const spec = getContainerById(config.containerId);

  return (
    <div data-theme={themeMode} className="lc-studio bg-[var(--lc-bg-canvas)] text-[var(--lc-ink-primary)]">
      <header className="border-b border-[var(--lc-border)] bg-[var(--lc-bg-elevated)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <a href="/" className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex h-6 w-6 items-center justify-center rounded-[4px] bg-[var(--lc-accent)] text-white">
              <Truck size={14} aria-hidden />
            </span>
            <span className="font-['Space_Grotesk',sans-serif] font-bold">LoadCraft 3D</span>
          </a>
          <nav aria-label="Site" className="flex items-center gap-4 text-xs font-medium">
            <a href="/about" className="text-[var(--lc-ink-secondary)] hover:text-[var(--lc-ink-primary)]">
              About &amp; Guides
            </a>
            <a href="/credits" className="text-[var(--lc-ink-secondary)] hover:text-[var(--lc-ink-primary)]">
              Credits
            </a>
            <a href="/" className="rounded-[4px] bg-[var(--lc-accent)] px-3 py-1.5 font-semibold text-white">
              Open Studio
            </a>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 pt-8">
        <h1 data-testid="seo-h1" className="font-['Space_Grotesk',sans-serif] text-2xl font-bold md:text-3xl">
          {config.h1}
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-[var(--lc-ink-secondary)]">{config.intro}</p>
      </section>

      <div className="mx-auto mt-6 h-[100dvh] max-w-[1600px] border-y border-[var(--lc-border)]">
        <StudioLayout />
      </div>

      <main className="mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-8 md:grid-cols-2">
          <section aria-labelledby="spec-heading">
            <h2 id="spec-heading" className="mb-3 font-['Space_Grotesk',sans-serif] text-base font-bold">
              {spec ? `${spec.name} — specifications` : 'Specifications'}
            </h2>
            {spec ? <SpecRows spec={spec} /> : <p className="text-sm text-[var(--lc-ink-secondary)]">Specification not available.</p>}
          </section>

          <section aria-labelledby="how-heading">
            <h2 id="how-heading" className="mb-3 font-['Space_Grotesk',sans-serif] text-base font-bold">
              How it works
            </h2>
            <ol className="list-decimal space-y-2 pl-5 text-sm text-[var(--lc-ink-secondary)]">
              {config.howItWorks.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </section>
        </div>

        {config.extra === 'truck-compare' ? <TruckCompare /> : null}
        {config.extra === 'tyre-guide' ? <TyreGuide /> : null}

        <section aria-labelledby="faq-heading" className="mt-10">
          <h2 id="faq-heading" className="mb-3 font-['Space_Grotesk',sans-serif] text-base font-bold">
            Frequently asked questions
          </h2>
          <div className="divide-y divide-[var(--lc-border)] rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)]">
            {config.faq.map((item) => (
              <details key={item.q} className="px-5 py-3">
                <summary className="cursor-pointer text-sm font-medium">{item.q}</summary>
                <p className="mt-2 text-sm text-[var(--lc-ink-secondary)]">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section aria-label="Next steps" className="mt-10 flex flex-wrap gap-3">
          <a href="/about" className="rounded-[4px] border border-[var(--lc-border-strong)] bg-[var(--lc-bg-elevated)] px-4 py-2 text-sm font-semibold">
            Read Guides &amp; SIH Origin
          </a>
          <a href="/" className="rounded-[4px] bg-[var(--lc-accent)] px-4 py-2 text-sm font-semibold text-white">
            Open the planner
          </a>
        </section>
      </main>
    </div>
  );
}
