import { Check, Truck } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { isSaasMonetizationEnabled, usePlannerStore } from '../store/usePlannerStore';
import '../components/studio.css';

const SITE_ORIGIN = 'https://load.prayush.dev';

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

const FEATURE_ROWS: ReadonlyArray<{ label: string; values: Record<PlanTier, string> }> = [
  {
    label: 'All 19+ ISO & Indian vehicles + 3D cabs',
    values: { free: 'Yes', day_pass: 'Yes', pro_monthly: 'Yes', pro_annual: 'Yes' },
  },
  {
    label: 'Interactive 3D + step player + 3D tire & axle loads',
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
    a: 'No. The planner runs in your browser with no signup.',
  },
  {
    q: 'Can I self-host and monetize LoadCraft 3D commercially?',
    a: 'Yes. LoadCraft 3D is MIT-licensed. You may self-host it free for your team, integrate it into internal tools, or turn on VITE_MONETIZATION_MODE=saas to sell Day Passes and Pro subscriptions.',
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
  const saasMode = isSaasMonetizationEnabled();
  const themeMode = usePlannerStore((s) => s.themeMode);
  const [currency, setCurrency] = useState<Currency>('USD');
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseStatus, setLicenseStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [checkout, setCheckout] = useState<CheckoutState>({ kind: 'idle' });

  useEffect(() => {
    document.title = saasMode ? 'LoadCraft 3D Pricing' : '100% Free & MIT Open Source | LoadCraft 3D';
    setMeta(
      'description',
      saasMode
        ? 'LoadCraft 3D self-hosted SaaS pricing tiers.'
        : 'LoadCraft 3D is 100% free and MIT open source — unlimited SKUs, multi-container split, 3D tire loads, and unwatermarked PDFs unlocked for everyone.',
    );
    setCanonical(`${SITE_ORIGIN}/pricing`);
  }, [saasMode]);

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
    <div data-theme={themeMode} className="lc-studio min-h-dvh bg-[var(--lc-bg-canvas)] text-[var(--lc-ink-primary)]">
      <header className="border-b border-[var(--lc-border)] bg-[var(--lc-bg-elevated)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <a href="/" className="flex items-center gap-2 text-sm font-semibold text-[var(--lc-ink-primary)]">
            <span className="flex h-6 w-6 items-center justify-center rounded-[4px] bg-[var(--lc-accent)] text-white">
              <Truck size={14} aria-hidden />
            </span>
            <span className="font-['Space_Grotesk',sans-serif] text-base font-bold">LoadCraft 3D</span>
          </a>
          <nav className="flex items-center gap-4 text-xs font-medium">
            <a href="/about" className="text-[var(--lc-ink-secondary)] hover:text-[var(--lc-ink-primary)]">About &amp; Guides</a>
            <a href="/" className="rounded-[4px] bg-[var(--lc-accent)] px-3 py-1.5 font-semibold text-white">
              Open 3D Studio
            </a>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-12">
        {!saasMode ? (
          <>
            <section className="max-w-3xl">
              <p className="lc-num text-xs font-semibold uppercase tracking-[0.14em] text-[var(--lc-safe)]">NOT-FOR-PROFIT · MIT LICENSE</p>
              <h1 className="mt-2 font-['Space_Grotesk',sans-serif] text-3xl font-bold tracking-tight sm:text-4xl">
                100% Free &amp; Open Source — Every Feature Unlocked
              </h1>
              <p className="mt-3 text-base text-[var(--lc-ink-secondary)]">
                This public instance of LoadCraft 3D has zero paywalls, zero watermarks, and zero account requirements. Anyone can use it freely —
                and anyone can fork it under the MIT License to self-host or monetize their own version.
              </p>
            </section>

            <section className="mt-8 grid gap-4 md:grid-cols-2">
              <div className="rounded-[6px] border border-[var(--lc-safe)]/40 bg-[var(--lc-bg-elevated)] p-6">
                <h2 className="font-['Space_Grotesk',sans-serif] text-lg font-bold">Included Free ($0 Forever)</h2>
                <ul className="mt-4 space-y-2 text-sm text-[var(--lc-ink-secondary)]">
                  {[
                    'All 19 ISO, India & NA/EU vehicles with realistic 3D truck cabs & wheels',
                    'Live 3D Tire & Axle Load force overlay + Rear L/R lateral balance',
                    'Up to 2,500 items & multi-container auto-split (up to 10 vehicles)',
                    'Bridgestone Vertical, Horizontal & Cross-Laced tyre packing engine',
                    'Full unwatermarked multi-page warehouse PDF export + custom company header',
                    'Excel / CSV bulk import & JSON / CSV 3D placement coordinate export',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check size={15} className="mt-0.5 shrink-0 text-[var(--lc-safe)]" aria-hidden />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <a
                  href="/"
                  className="mt-6 inline-flex h-10 items-center justify-center rounded-[4px] bg-[var(--lc-accent)] px-4 text-sm font-semibold text-white hover:opacity-95"
                >
                  Open LoadCraft 3D Studio
                </a>
              </div>

              <div className="rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-6">
                <h2 className="font-['Space_Grotesk',sans-serif] text-lg font-bold">Want to Monetize Your Own Fork?</h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--lc-ink-secondary)]">
                  Because LoadCraft 3D is MIT-licensed, you are explicitly free to rebrand, bundle, or sell it. We kept the tested Day Pass &amp;
                  Pro license engine (Cloudflare Worker + D1 + Dodo Payments / Razorpay) right in the codebase behind a single environment flag:
                </p>
                <pre className="lc-num mt-4 overflow-x-auto rounded-[4px] border border-[var(--lc-border)] bg-[var(--lc-bg-panel)] p-3 text-xs text-[var(--lc-ink-primary)]">
                  {`# In apps/web/.env.production
VITE_MONETIZATION_MODE=saas`}
                </pre>
                <p className="mt-3 text-xs text-[var(--lc-ink-muted)]">
                  See <code className="lc-num">docs/guides/DEPLOYMENT_GUIDE.md</code> or visit <a href="/about#deploy" className="underline">About &amp; Guides</a>{' '}
                  for step-by-step instructions.
                </p>
              </div>
            </section>
          </>
        ) : (
          <>
            <section className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <h1 className="font-['Space_Grotesk',sans-serif] text-2xl font-bold md:text-3xl">Pricing</h1>
                <p className="mt-2 max-w-2xl text-sm text-[var(--lc-ink-secondary)]">
                  Plan container and truck loads for free. Pay only for the days you need the full toolset.
                </p>
              </div>
              <div role="group" aria-label="Currency" data-testid="currency-toggle" className="inline-flex overflow-hidden rounded-[4px] border border-[var(--lc-border)]">
                {(['USD', 'INR'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={currency === c}
                    onClick={() => setCurrency(c)}
                    className={`lc-num px-4 py-2 text-sm font-medium ${currency === c ? 'bg-[var(--lc-accent)] text-white' : 'bg-[var(--lc-bg-elevated)] text-[var(--lc-ink-secondary)]'}`}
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
                    className={`flex flex-col rounded-[6px] border bg-[var(--lc-bg-elevated)] p-5 ${plan.accent ? 'border-[var(--lc-accent)]' : 'border-[var(--lc-border)]'}`}
                  >
                    <h2 className="text-base font-semibold">{plan.name}</h2>
                    <p className="mt-1 text-xs text-[var(--lc-ink-muted)]">{plan.blurb}</p>
                    <p className="mt-4">
                      <span className="lc-num text-3xl font-semibold">{plan.price[currency]}</span>
                      <span className="ml-2 text-xs text-[var(--lc-ink-muted)]">{plan.period}</span>
                    </p>
                    <ul className="mt-4 flex-1 space-y-2 text-xs text-[var(--lc-ink-secondary)]">
                      {FEATURE_ROWS.map((row) => (
                        <li key={row.label} className="border-t border-[var(--lc-border)] pt-2">
                          <span className="block text-[var(--lc-ink-muted)]">{row.label}</span>
                          <span className="lc-num text-[var(--lc-ink-primary)]">{row.values[plan.tier]}</span>
                        </li>
                      ))}
                    </ul>
                    {paid ? (
                      <button
                        type="button"
                        disabled={checkout.kind === 'busy'}
                        onClick={() => void onCheckout(plan.tier as PaidTier)}
                        className={`mt-5 h-9 rounded-[4px] border text-sm font-semibold disabled:opacity-50 ${
                          plan.accent
                            ? 'border-[var(--lc-accent)] bg-[var(--lc-accent)] text-white'
                            : 'border-[var(--lc-border-strong)] bg-[var(--lc-bg-panel)] text-[var(--lc-ink-primary)]'
                        }`}
                      >
                        {busy ? 'Opening checkout…' : `Buy ${plan.name}`}
                      </button>
                    ) : (
                      <a href="/" className="mt-5 flex h-9 items-center justify-center rounded-[4px] border border-[var(--lc-border-strong)] bg-[var(--lc-bg-panel)] text-sm font-semibold">
                        Start free
                      </a>
                    )}
                  </article>
                );
              })}
            </section>

            {checkout.kind === 'error' ? (
              <p role="alert" className="mt-4 rounded-[4px] border border-[var(--lc-warn)]/40 bg-[var(--lc-warn-soft)] px-4 py-3 text-sm text-[var(--lc-warn)]">
                {checkout.message}
              </p>
            ) : null}

            <section aria-labelledby="license-heading" className="mt-10 rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)] p-5">
              <h2 id="license-heading" className="text-base font-semibold">
                Already have a license key?
              </h2>
              <form onSubmit={(e) => void onActivate(e)} className="mt-3 flex flex-col gap-2 sm:flex-row">
                <label htmlFor="license-key" className="sr-only">License key</label>
                <input
                  id="license-key"
                  data-testid="license-input"
                  type="text"
                  value={licenseInput}
                  onChange={(e) => setLicenseInput(e.target.value)}
                  placeholder="LC-XXXX-XXXX-XXXX"
                  autoComplete="off"
                  spellCheck={false}
                  className="lc-num h-9 flex-1 rounded-[4px] border border-[var(--lc-border)] bg-[var(--lc-bg-panel)] px-3 text-base sm:text-sm focus:border-[var(--lc-accent)] focus:outline-none"
                />
                <button type="submit" className="h-9 rounded-[4px] bg-[var(--lc-accent)] px-4 text-sm font-semibold text-white">
                  Activate
                </button>
              </form>
              {licenseStatus ? (
                <p role="status" className={`mt-3 text-sm ${licenseStatus.ok ? 'text-[var(--lc-safe)]' : 'text-[var(--lc-danger)]'}`}>
                  {licenseStatus.message}
                </p>
              ) : null}
            </section>
          </>
        )}

        <section aria-labelledby="faq-heading" className="mt-12">
          <h2 id="faq-heading" className="mb-3 font-['Space_Grotesk',sans-serif] text-base font-bold">
            Frequently asked questions
          </h2>
          <div className="divide-y divide-[var(--lc-border)] rounded-[6px] border border-[var(--lc-border)] bg-[var(--lc-bg-elevated)]">
            {FAQ.map((item) => (
              <details key={item.q} className="group px-5 py-3">
                <summary className="cursor-pointer text-sm font-medium">{item.q}</summary>
                <p className="mt-2 text-sm text-[var(--lc-ink-secondary)]">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
