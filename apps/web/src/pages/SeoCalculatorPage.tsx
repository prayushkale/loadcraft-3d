import { useEffect, useRef, type ReactElement } from 'react';
import { getContainerById, type ContainerSpec } from '@loadcraft/engine';
import { StudioLayout } from '../components/StudioLayout';
import { usePlannerStore } from '../store/usePlannerStore';
import '../components/studio.css';

// Placeholder host: replace `loadcraft3d.example` with the real production origin at deploy.
const SITE_ORIGIN = 'https://loadcraft3d.example';

interface FaqItem {
  q: string;
  a: string;
}

export interface SeoConfig {
  routePath: string;
  /** Catalog container shown in the spec table. Numbers always come from VEHICLE_CATALOG. */
  containerId: string;
  /** How the live workspace is preloaded on mount. */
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
  'Pick the vehicle or keep the preloaded one. Dimensions come from the built-in catalog.',
  'Add cargo by SKU, or paste rows from a spreadsheet. Each SKU gets its own dimensions, weight, and quantity.',
  'Read volume and weight utilisation, the axle load card, and the unplaced-items list.',
  'Step through the loading sequence in 3D, then export the warehouse PDF.',
];

export const SEO_CONFIG: Readonly<Record<string, SeoConfig>> = {
  '/containers/20ft-container-load-calculator': {
    routePath: '/containers/20ft-container-load-calculator',
    containerId: 'iso-20ft-gp',
    preload: { kind: 'vehicle' },
    title: '20ft Container Load Calculator — 3D Loading Plan',
    description:
      'Free 3D 20ft container load calculator. Plan cartons and pallets in a 20ft GP container, check volume, weight, and axle loads, then print a warehouse loading PDF.',
    h1: '20ft Container Load Calculator',
    intro:
      'Plan cartons, pallets, and drums in a 20ft GP container in 3D. The free tier handles small loads with no signup; paid plans lift the SKU and item limits.',
    howItWorks: COMMON_HOW_IT_WORKS,
    faq: [
      {
        q: 'How many cartons fit in a 20ft container?',
        a: 'It depends on carton size, stacking rules, and weight. Enter your real carton dimensions and the planner reports how many fit and what limits the load.',
      },
      {
        q: 'Is this calculator free?',
        a: 'Yes. Free mode lets you plan up to 3 SKU types and 40 items without an account.',
      },
      {
        q: 'Does it check the weight limit?',
        a: 'Yes. The planner compares the cargo weight to the container payload and shows axle load and centre of gravity.',
      },
      {
        q: 'Can I export the plan?',
        a: 'The free plan exports a one-page watermarked summary. Day Pass and Pro export the full multi-page PDF with step diagrams.',
      },
    ],
    extra: 'none',
  },
  '/containers/40ft-hc-container-load-calculator': {
    routePath: '/containers/40ft-hc-container-load-calculator',
    containerId: 'iso-40ft-hc',
    preload: { kind: 'vehicle' },
    title: '40ft High Cube Container Load Calculator — 3D Loading Plan',
    description:
      'Free 3D 40ft high cube container load calculator. Plan mixed cartons in a 40HC, check cubic and weight utilisation, and export a warehouse loading PDF.',
    h1: '40ft High Cube Container Load Calculator',
    intro:
      'Load a 40ft HC container in 3D with mixed cartons and pallets. Watch cubic and weight utilisation update as you change the cargo.',
    howItWorks: COMMON_HOW_IT_WORKS,
    faq: [
      {
        q: 'What is the difference between a 40ft and a 40ft high cube?',
        a: 'A 40ft high cube (40HC) has more internal height than a standard 40ft GP container. The catalog figures for each are shown in the spec table below.',
      },
      {
        q: 'Can the planner split a shipment across containers?',
        a: 'Multi-container auto-split is available on Day Pass and Pro, up to 10 containers. The free tier allows one container.',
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
    title: '32ft SXL vs MXL Truck Load Calculator — India',
    description:
      'Plan loads for India 32ft SXL and MXL trucks. Compare internal dimensions, payload, and tare weight, then check axle loads and print a loading PDF.',
    h1: '32ft SXL vs MXL Truck Load Calculator',
    intro:
      'Plan a 32ft MXL truck load in 3D and compare it with the 32ft SXL. The table below uses the catalog figures for both vehicles.',
    howItWorks: COMMON_HOW_IT_WORKS,
    faq: [
      {
        q: 'What is the difference between SXL and MXL?',
        a: 'SXL is a single-axle 32ft body with a lower payload. MXL is a multi-axle body with a higher payload. The comparison table shows the catalog values.',
      },
      {
        q: 'Why does the planner warn about the weight limit?',
        a: 'If total cargo weight is above the vehicle payload, or an axle is above its limit, the planner shows a warning and suggests a vehicle that can take the load.',
      },
      {
        q: 'Can I use the planner for multi-stop deliveries?',
        a: 'Yes. Assign stop numbers to cargo to see the loading order. Multi-stop sequencing is part of the cargo constraints.',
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
      'Plan tyre loads in a 32ft MXL truck with a 100 mm ventilation gap. Compare vertical, horizontal, and cross-laced tyre patterns in 3D.',
    h1: 'Tyre Truck Loading Calculator',
    intro:
      'Compare vertical, horizontal, and cross-laced tyre patterns in a 32ft MXL truck. The preloaded example uses a 100 mm ventilation gap under the roof.',
    howItWorks: [
      'The preloaded example is a Bridgestone tyre load in a 32ft MXL.',
      'Switch between vertical, horizontal, and cross-laced patterns in the Tyre Pattern Matrix in the telemetry rail.',
      'Each pattern shows its tyre count, so you can see which layout fits the most tyres.',
      'Add your own tyre SKUs with the outer diameter and tread width from your datasheet.',
    ],
    faq: [
      {
        q: 'What is cross-laced tyre loading?',
        a: 'Cross-laced loading alternates the tyre orientation in layers so the stack interlocks. The planner compares it with vertical and horizontal patterns for the same tyres.',
      },
      {
        q: 'Does the planner leave space for ventilation?',
        a: 'Yes. The preset reserves a 100 mm gap under the roof. You can change the chimney gap in the vehicle settings.',
      },
      {
        q: 'Can I use my own tyre sizes?',
        a: 'Yes. Enter the outer diameter, tread width, and rim diameter for each tyre SKU. The tyre solver uses those values.',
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
          <tr key={label} className="border-t border-zinc-800">
            <th scope="row" className="py-2 pr-4 text-left font-normal text-zinc-400">
              {label}
            </th>
            <td className="lc-num py-2 text-right text-zinc-100">{value}</td>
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
      <h2 id="sxl-mxl-heading" className="mb-3 text-base font-semibold text-white">
        SXL vs MXL — catalog comparison
      </h2>
      <table className="w-full border border-zinc-800 text-sm">
        <thead className="bg-zinc-900 text-left text-zinc-400">
          <tr>
            <th scope="col" className="px-3 py-2 font-normal">
              Spec
            </th>
            <th scope="col" className="px-3 py-2 font-normal">
              {sxl.shortName}
            </th>
            <th scope="col" className="px-3 py-2 font-normal">
              {mxl.shortName}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-zinc-800">
              <th scope="row" className="px-3 py-2 text-left font-normal text-zinc-400">
                {row.label}
              </th>
              <td className="lc-num px-3 py-2 text-zinc-100">{row.get(sxl)}</td>
              <td className="lc-num px-3 py-2 text-zinc-100">{row.get(mxl)}</td>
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
      body: 'Tyres stand upright on their tread, one row per slot. Simple to load and unload, but it uses floor length quickly.',
    },
    {
      name: 'Horizontal',
      body: 'Tyres lie flat, stacked by layer. It uses less length but more height, so check the roof clearance and ventilation gap.',
    },
    {
      name: 'Cross-laced',
      body: 'Layers alternate orientation so the stack interlocks. It can fit more tyres in the same space; the Tyre Pattern Matrix shows the exact count for your load.',
    },
  ];
  return (
    <section aria-labelledby="tyre-guide-heading" className="mt-10">
      <h2 id="tyre-guide-heading" className="mb-3 text-base font-semibold text-white">
        Vertical, horizontal, and cross-laced loading
      </h2>
      <div className="grid gap-3 md:grid-cols-3">
        {patterns.map((p) => (
          <div key={p.name} className="border border-zinc-800 bg-zinc-900 p-4">
            <h3 className="text-sm font-semibold text-zinc-100">{p.name}</h3>
            <p className="mt-2 text-sm text-zinc-400">{p.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function SeoCalculatorPage(props: { routePath: string }): ReactElement {
  const { routePath } = props;
  const config = SEO_CONFIG[routePath];
  const preloadedFor = useRef<string | null>(null);

  // Preload the workspace once per routePath.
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

  // Document head: title, description, canonical, FAQPage JSON-LD.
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
      <main className="lc-studio min-h-dvh bg-zinc-950 p-8 text-zinc-200">
        <h1 className="text-xl font-semibold text-white">Page not found</h1>
        <a href="/" className="mt-4 inline-block text-amber-300 hover:text-amber-200">
          Open the planner
        </a>
      </main>
    );
  }

  const spec = getContainerById(config.containerId);

  return (
    <div className="lc-studio bg-zinc-950 text-zinc-200">
      <header className="border-b border-zinc-800 bg-zinc-900">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <a href="/" className="text-sm font-semibold text-zinc-100 hover:text-white">
            LoadCraft 3D
          </a>
          <nav aria-label="Site" className="flex gap-4 text-sm">
            <a href="/pricing" className="text-zinc-300 hover:text-white">
              Pricing
            </a>
            <a href="/" className="text-amber-300 hover:text-amber-200">
              Open the planner
            </a>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 pt-8">
        <h1 data-testid="seo-h1" className="text-2xl font-semibold text-white md:text-3xl">
          {config.h1}
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-zinc-400">{config.intro}</p>
      </section>

      <div className="mx-auto mt-6 h-[100dvh] max-w-[1600px] border-y border-zinc-800">
        <StudioLayout />
      </div>

      <main className="mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-8 md:grid-cols-2">
          <section aria-labelledby="spec-heading">
            <h2 id="spec-heading" className="mb-3 text-base font-semibold text-white">
              {spec ? `${spec.name} — specifications` : 'Specifications'}
            </h2>
            {spec ? <SpecRows spec={spec} /> : <p className="text-sm text-zinc-400">Specification not available.</p>}
          </section>

          <section aria-labelledby="how-heading">
            <h2 id="how-heading" className="mb-3 text-base font-semibold text-white">
              How it works
            </h2>
            <ol className="list-decimal space-y-2 pl-5 text-sm text-zinc-400">
              {config.howItWorks.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </section>
        </div>

        {config.extra === 'truck-compare' ? <TruckCompare /> : null}
        {config.extra === 'tyre-guide' ? <TyreGuide /> : null}

        <section aria-labelledby="faq-heading" className="mt-10">
          <h2 id="faq-heading" className="mb-3 text-base font-semibold text-white">
            Frequently asked questions
          </h2>
          <div className="divide-y divide-zinc-800 border border-zinc-800 bg-zinc-900">
            {config.faq.map((item) => (
              <details key={item.q} className="px-5 py-3">
                <summary className="cursor-pointer text-sm font-medium text-zinc-100">{item.q}</summary>
                <p className="mt-2 text-sm text-zinc-400">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section aria-label="Next steps" className="mt-10 flex flex-wrap gap-3">
          <a href="/pricing" className="border border-zinc-600 bg-zinc-800 px-4 py-2 text-sm font-semibold text-zinc-100 hover:bg-zinc-700">
            See pricing
          </a>
          <a href="/" className="border border-amber-300 bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-300">
            Open the planner
          </a>
        </section>
      </main>
    </div>
  );
}
