import { useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import '../components/studio.css';

// Placeholder host: replace `loadcraft3d.example` with the real production origin at deploy.
const SITE_ORIGIN = 'https://loadcraft3d.example';

type Currency = 'USD' | 'INR';
type PaidTier = 'day_pass' | 'pro_monthly' | 'pro_annual';
type PlanTier = 'free' | PaidTier;

interface PlanSpec {
  tier: PlanTier;
  name: string;
  price: Record<Currency, string>;
  period: string;
  blurb: string;
  accent: boolean;
}

// Plan order and prices are locked by docs/SPEC.md §7.1 and docs/GTM_SALES_PLAYBOOK.md.
const PLANS: readonly PlanSpec[] = [
  {
    tier: 'free',
    name: 'Free',
    price: { USD: '$0', INR: '₹0' },
    period: 'No signup',
    blurb: 'Try the planner on a small load before you pay anything.',
    accent: false,
  },
  {
    tier: 'day_pass',
    name: 'Day Pass',
    price: { USD: '$9', INR: '₹499' },
    period: '24 hours',
    blurb: 'One shipment, full features, no recurring bill.',
    accent: false,
  },
  {
    tier: 'pro_monthly',
    name: 'Pro Monthly',
    price: { USD: '$29', INR: '₹1,999' },
    period: 'per month',
    blurb: 'For teams that plan loads every week.',
    accent: true,
  },
  {
    tier: 'pro_annual',
    name: 'Pro Annual',
    price: { USD: '$249', INR: '₹16,999' },
    period: 'per year',
    blurb: 'Pro features for a full year at a lower yearly rate.',
    accent: false,
  },
];

// Exact feature gates from docs/SPEC.md §7.1.
const FEATURE_ROWS: ReadonlyArray<{ label: string; values: Record<PlanTier, string> }> = [
  {
    label: 'All 19+ ISO & Indian vehicles + custom',
    values: { free: 'Yes', day_pass: 'Yes', pro_monthly: 'Yes', pro_annual: 'Yes' },
  },
  {
    label: 'Interactive 3D + step player + axle / CoG',
    values: { free: 'Yes', day_pass: 'Yes', pro_monthly: 'Yes', pro_annual: 'Yes' },
  },
  {
    label: 'Max SKU types / total items',
    values: {
      free: '3 SKUs / 40 items',
      day_pass: 'Unlimited (up to 2,500)',
      pro_monthly: 'Unlimited (up to 2,500)',
      pro_annual: 'Unlimited (up to 2,500)',
    },
  },
  {
    label: 'Multi-container auto-split',
    values: { free: '1 container max', day_pass: 'Up to 10 containers', pro_monthly: 'Up to 10 containers', pro_annual: 'Up to 10 containers' },
  },
  {
    label: 'Excel / CSV bulk import',
    values: { free: 'First 3 SKUs preview', day_pass: 'Full, unlimited', pro_monthly: 'Full, unlimited', pro_annual: 'Full, unlimited' },
  },
  {
    label: 'Warehouse PDF export',
    values: {
      free: '1-page watermarked summary',
      day_pass: 'Full multi-page, unwatermarked, step diagrams',
      pro_monthly: 'Full + custom company branding',
      pro_annual: 'Full + custom company branding',
    },
  },
  {
    label: 'Shareable 3D warehouse link',
    values: {
      free: 'URL-hash (small plans)',
      day_pass: 'Short /view/:slug cloud links (30 days)',
      pro_monthly: 'Short links (1 year) + saved templates',
      pro_annual: 'Short links (1 year) + saved templates',
    },
  },
  {
    label: 'JSON / CSV packing coordinates export',
    values: { free: 'No', day_pass: 'Yes', pro_monthly: 'Yes', pro_annual: 'Yes' },
  },
];

const FAQ: ReadonlyArray<{ q: string; a: string }> = [
  {
    q: 'Do I need an account to try LoadCraft 3D?',
    a: 'No. The planner runs in your browser with no signup. Free mode works without any account.',
  },
  {
    q: 'What does the Day Pass cover?',
    a: 'A Day Pass unlocks the paid features for 24 hours from activation: unlimited SKUs up to 2,500 items, up to 10 containers, full bulk import, the multi-page unwatermarked PDF, and short 30-day share links.',
  },
  {
    q: 'What is the difference between Pro Monthly and Pro Annual?',
    a: 'Both include the same features. Pro adds custom company branding on PDFs, saved templates, and share links that last one year. Monthly is billed per month; Annual is billed once per year.',
  },
  {
    q: 'How do I activate a license key?',
    a: 'Paste the key into the license box on this page and press Activate. A valid key unlocks your plan on this browser. If you bought a plan, the app can also unlock automatically after checkout.',
  },
  {
    q: 'Which currency will I be charged in?',
    a: 'Use the USD / INR toggle to pick a price list. The checkout page shows the final amount before you pay.',
  },
  {
    q: 'What if the checkout service is unreachable?',
    a: 'The planner still works in Free mode. You can retry checkout later or paste a license key once you have one.',
  },
];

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

function apiBase(): string {
  return import.meta.env.VITE_API_BASE_URL ?? '';
}

type CheckoutState = { kind: 'idle' } | { kind: 'busy'; tier: PaidTier } | { kind: 'error'; message: string };

async function startCheckout(tier: PaidTier, currency: Currency): Promise<CheckoutState> {
  try {
    const response = await fetch(`${apiBase()}/api/checkout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ tier, currency }),
    });
    if (response.status === 503) {
      return { kind: 'error', message: 'Checkout is not configured on this server yet. Use Free mode or try again later.' };
    }
    if (!response.ok) {
      return { kind: 'error', message: `Checkout failed (HTTP ${response.status}). Please try again.` };
    }
    const data: unknown = await response.json();
    const checkoutUrl =
      typeof data === 'object' && data !== null && 'checkoutUrl' in data ? (data as { checkoutUrl: unknown }).checkoutUrl : null;
    if (typeof checkoutUrl !== 'string' || checkoutUrl.length === 0) {
      return { kind: 'error', message: 'Checkout did not return a payment link. Please try again.' };
    }
    window.location.assign(checkoutUrl);
    return { kind: 'idle' };
  } catch {
    return { kind: 'error', message: 'Checkout is offline. Check your connection, or use Free mode.' };
  }
}

export default function PricingPage(): ReactElement {
  const [currency, setCurrency] = useState<Currency>('USD');
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseStatus, setLicenseStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [checkout, setCheckout] = useState<CheckoutState>({ kind: 'idle' });

  useEffect(() => {
    const title = 'LoadCraft 3D Pricing — Day Pass from $9 / ₹499';
    const description =
      'Simple LoadCraft 3D pricing: free planning, a $9 / ₹499 24-hour Day Pass, Pro Monthly at $29 / ₹1,999, and Pro Annual at $249 / ₹16,999.';
    document.title = title;
    setMeta('description', description);
    setCanonical(`${SITE_ORIGIN}/pricing`);
  }, []);

  async function onActivate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const key = licenseInput.trim();
    if (!key) {
      setLicenseStatus({ ok: false, message: 'Enter a license key first.' });
      return;
    }
    const result = await usePlannerStore.getState().activateLicense(key);
    if (result.ok) {
      setLicenseStatus({ ok: true, message: `License activated. Plan: ${result.tier.replace('_', ' ')}.` });
      setLicenseInput('');
    } else {
      setLicenseStatus({ ok: false, message: result.error ?? 'Invalid or expired license key.' });
    }
  }

  async function onCheckout(tier: PaidTier): Promise<void> {
    setCheckout({ kind: 'busy', tier });
    const next = await startCheckout(tier, currency);
    setCheckout(next);
  }

  return (
    <div className="lc-studio min-h-dvh bg-zinc-950 text-zinc-200">
      <header className="border-b border-zinc-800 bg-zinc-900">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <a href="/" className="text-sm font-semibold text-zinc-100 hover:text-white">
            LoadCraft 3D
          </a>
          <a href="/" className="text-sm text-amber-300 hover:text-amber-200">
            Open the planner
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10">
        <section className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-white md:text-3xl">Pricing</h1>
            <p className="mt-2 max-w-2xl text-sm text-zinc-400">
              Plan container and truck loads for free. Pay only for the days you need the full toolset.
            </p>
          </div>
          <div role="group" aria-label="Currency" data-testid="currency-toggle" className="inline-flex border border-zinc-700">
            {(['USD', 'INR'] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={currency === c}
                onClick={() => setCurrency(c)}
                className={`lc-num px-4 py-2 text-sm ${currency === c ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-300 hover:bg-zinc-800'}`}
              >
                {c}
              </button>
            ))}
          </div>
        </section>

        <section aria-label="Plans" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {PLANS.map((plan) => {
            const paid = plan.tier !== 'free';
            const busy = checkout.kind === 'busy' && paid && checkout.tier === plan.tier;
            return (
              <article
                key={plan.tier}
                className={`flex flex-col border bg-zinc-900 p-5 ${plan.accent ? 'border-amber-400' : 'border-zinc-800'}`}
              >
                <h2 className="text-base font-semibold text-white">{plan.name}</h2>
                <p className="mt-1 text-xs text-zinc-500">{plan.blurb}</p>
                <p className="mt-4">
                  <span className="lc-num text-3xl font-semibold text-white">{plan.price[currency]}</span>
                  <span className="ml-2 text-xs text-zinc-500">{plan.period}</span>
                </p>
                <ul className="mt-4 flex-1 space-y-2 text-xs text-zinc-300">
                  {FEATURE_ROWS.map((row) => (
                    <li key={row.label} className="border-t border-zinc-800 pt-2">
                      <span className="block text-zinc-500">{row.label}</span>
                      <span className="lc-num">{row.values[plan.tier]}</span>
                    </li>
                  ))}
                </ul>
                {paid ? (
                  <button
                    type="button"
                    disabled={checkout.kind === 'busy'}
                    onClick={() => void onCheckout(plan.tier as PaidTier)}
                    className={`mt-5 h-9 border text-sm font-semibold disabled:opacity-50 ${
                      plan.accent
                        ? 'border-amber-300 bg-amber-400 text-zinc-950 hover:bg-amber-300'
                        : 'border-zinc-600 bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
                    }`}
                  >
                    {busy ? 'Opening checkout…' : `Buy ${plan.name}`}
                  </button>
                ) : (
                  <a href="/" className="mt-5 flex h-9 items-center justify-center border border-zinc-600 bg-zinc-800 text-sm font-semibold text-zinc-100 hover:bg-zinc-700">
                    Start free
                  </a>
                )}
              </article>
            );
          })}
        </section>

        {checkout.kind === 'error' ? (
          <p role="alert" className="mt-4 border border-amber-800 bg-amber-950/40 px-4 py-3 text-sm text-amber-200">
            {checkout.message}
          </p>
        ) : null}

        <section aria-labelledby="easycargo-heading" className="mt-12 border border-zinc-800 bg-zinc-900 p-5">
          <h2 id="easycargo-heading" className="text-base font-semibold text-white">
            Compared with EasyCargo
          </h2>
          <p className="mt-2 text-sm text-zinc-400">
            EasyCargo lists $79/month. LoadCraft Pro Monthly lists at $29/month, and the Day Pass is $9 for a single 24-hour window with no
            monthly commitment.
          </p>
        </section>

        <section aria-labelledby="license-heading" className="mt-12 border border-zinc-800 bg-zinc-900 p-5">
          <h2 id="license-heading" className="text-base font-semibold text-white">
            Already have a license key?
          </h2>
          <form onSubmit={(e) => void onActivate(e)} className="mt-3 flex flex-col gap-2 sm:flex-row">
            <label htmlFor="license-key" className="sr-only">
              License key
            </label>
            <input
              id="license-key"
              data-testid="license-input"
              type="text"
              value={licenseInput}
              onChange={(e) => setLicenseInput(e.target.value)}
              placeholder="LC-XXXX-XXXX-XXXX"
              autoComplete="off"
              spellCheck={false}
              className="lc-num h-9 flex-1 border border-zinc-700 bg-zinc-950 px-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
            />
            <button type="submit" className="h-9 border border-zinc-600 bg-zinc-800 px-4 text-sm font-semibold text-zinc-100 hover:bg-zinc-700">
              Activate
            </button>
          </form>
          {licenseStatus ? (
            <p role="status" className={`mt-3 text-sm ${licenseStatus.ok ? 'text-emerald-300' : 'text-red-300'}`}>
              {licenseStatus.message}
            </p>
          ) : null}
        </section>

        <section aria-labelledby="faq-heading" className="mt-12">
          <h2 id="faq-heading" className="mb-3 text-base font-semibold text-white">
            Frequently asked questions
          </h2>
          <div className="divide-y divide-zinc-800 border border-zinc-800 bg-zinc-900">
            {FAQ.map((item) => (
              <details key={item.q} className="group px-5 py-3">
                <summary className="cursor-pointer text-sm font-medium text-zinc-100 marker:text-zinc-500">{item.q}</summary>
                <p className="mt-2 text-sm text-zinc-400">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
