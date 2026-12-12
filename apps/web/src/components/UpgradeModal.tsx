import { Check, Crown, FlaskConical, KeyRound, LoaderCircle, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { selectIsPro, usePlannerStore } from '../store/usePlannerStore';
import { isTestUnlockEnabled, postJson } from './api';
import {
  PLAN_CARDS,
  TIER_LABELS,
  defaultCurrencyFor,
  describeCheckoutFailure,
  formatPlanPrice,
  type Currency,
  type PaidTier,
} from './studioLogic';
import { Badge, Button, FieldLabel, Modal, Notice, cx } from './ui';

function detectCurrency(): Currency {
  try {
    const locale = typeof navigator !== 'undefined' ? navigator.language : 'en-US';
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    return defaultCurrencyFor(locale, tz);
  } catch {
    return 'USD';
  }
}

type CheckoutState = { status: 'idle' } | { status: 'loading'; tier: PaidTier } | { status: 'error'; message: string };
type LicenseMsg = { tone: 'safe' | 'danger'; text: string } | null;

export function UpgradeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const isPro = usePlannerStore(selectIsPro);
  const license = usePlannerStore((s) => s.license);
  const [currency, setCurrency] = useState<Currency>(detectCurrency);
  const [checkout, setCheckout] = useState<CheckoutState>({ status: 'idle' });
  const [keyInput, setKeyInput] = useState('');
  const [activating, setActivating] = useState(false);
  const [licenseMsg, setLicenseMsg] = useState<LicenseMsg>(null);
  const testUnlock = isTestUnlockEnabled();

  const startCheckout = async (tier: PaidTier) => {
    setCheckout({ status: 'loading', tier });
    const res = await postJson('/api/checkout', { tier, currency });
    const body = res.body as Record<string, unknown> | null;
    const url = body && typeof body.checkoutUrl === 'string' ? body.checkoutUrl : null;
    if (res.ok && url && /^https:\/\//i.test(url)) {
      window.location.assign(url);
      return;
    }
    setCheckout({ status: 'error', message: describeCheckoutFailure(res.ok ? 502 : res.status, res.body) });
  };

  const activate = async () => {
    setActivating(true);
    setLicenseMsg(null);
    try {
      const r = await usePlannerStore.getState().activateLicense(keyInput);
      setLicenseMsg(r.ok ? { tone: 'safe', text: `${TIER_LABELS[r.tier]} activated${r.expiresAt ? ` until ${new Date(r.expiresAt).toLocaleString()}` : ''}.` } : { tone: 'danger', text: r.error ?? 'That license key could not be verified.' });
      if (r.ok) setKeyInput('');
    } catch {
      setLicenseMsg({ tone: 'danger', text: 'Activation failed. Check your connection and try again.' });
    } finally {
      setActivating(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      testId="upgrade-modal"
      icon={<Crown size={15} className="text-[var(--lc-accent)]" aria-hidden />}
      title={isPro ? 'Your LoadCraft license' : 'Unlock unlimited load planning'}
      description="Pay per shipment or subscribe. No account needed — your license key unlocks Pro in this browser."
    >
      {isPro ? (
        <Notice tone="safe" icon={<ShieldCheck size={14} aria-hidden />} testId="license-active">
          <span className="font-semibold">{TIER_LABELS[license.tier]} active.</span>{' '}
          {license.key ? (
            <>
              Key <span className="lc-num select-all">{license.key}</span>.{' '}
            </>
          ) : null}
          {license.expiresAt ? <>Valid until {new Date(license.expiresAt).toLocaleString()}.</> : null}
          <button type="button" onClick={() => usePlannerStore.getState().deactivateLicense()} className="ml-2 text-[11px] underline underline-offset-2 opacity-80 hover:opacity-100" data-testid="deactivate-license-btn">
            Remove from this browser
          </button>
        </Notice>
      ) : null}

      <div className={cx('flex flex-wrap items-center justify-between gap-2', isPro && 'mt-4')}>
        <p className="text-xs text-[var(--lc-ink-secondary)]">
          <span className="font-medium text-[var(--lc-ink-primary)]">Free</span> stays free: 3 SKUs / 40 items, 1 vehicle, all 3D, axle & step features, 1-page watermarked PDF.
        </p>
        <button
          type="button"
          role="switch"
          aria-checked={currency === 'INR'}
          aria-label={`Prices shown in ${currency === 'USD' ? 'US dollars' : 'Indian rupees'}. Toggle currency.`}
          data-testid="currency-toggle"
          data-currency={currency}
          onClick={() => setCurrency((c) => (c === 'USD' ? 'INR' : 'USD'))}
          className="lc-num inline-flex h-7 overflow-hidden rounded-[4px] border border-[var(--lc-border)] text-xs"
        >
          <span className={cx('flex items-center px-2.5', currency === 'USD' ? 'bg-[var(--lc-accent)] font-semibold text-white' : 'text-[var(--lc-ink-secondary)]')}>USD $</span>
          <span className={cx('flex items-center border-l border-[var(--lc-border)] px-2.5', currency === 'INR' ? 'bg-[var(--lc-accent)] font-semibold text-white' : 'text-[var(--lc-ink-secondary)]')}>INR ₹</span>
        </button>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {PLAN_CARDS.map((plan) => {
          const current = isPro && license.tier === plan.tier;
          const highlight = plan.tier === 'day_pass';
          const loading = checkout.status === 'loading' && checkout.tier === plan.tier;
          return (
            <div
              key={plan.tier}
              data-testid={`plan-card-${plan.tier}`}
              className={cx(
                'flex flex-col rounded-[6px] border p-3',
                highlight ? 'border-[var(--lc-accent)] bg-[var(--lc-accent-soft)]' : 'border-[var(--lc-border)] bg-[var(--lc-bg-panel)]',
              )}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--lc-ink-primary)]">{plan.name}</h3>
                {highlight ? <Badge tone="accent">Per shipment</Badge> : null}
              </div>
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="lc-num text-2xl font-semibold text-[var(--lc-ink-primary)]" data-testid={`price-${plan.tier}`}>
                  {formatPlanPrice(plan.tier, currency)}
                </span>
                <span className="text-xs text-[var(--lc-ink-muted)]">{plan.cadence}</span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--lc-ink-secondary)]">{plan.blurb}</p>
              <ul className="mt-3 grid flex-1 content-start gap-1">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-1.5 text-[11.5px] text-[var(--lc-ink-primary)]">
                    <Check size={12} className="mt-0.5 shrink-0 text-[var(--lc-accent)]" aria-hidden />
                    {f}
                  </li>
                ))}
              </ul>
              <Button
                className="mt-3 w-full"
                variant={highlight ? 'primary' : 'secondary'}
                testId={`checkout-${plan.tier}`}
                disabled={checkout.status === 'loading' || current}
                onClick={() => void startCheckout(plan.tier)}
              >
                {loading ? <LoaderCircle size={13} className="animate-spin" aria-hidden /> : null}
                {current ? 'Current plan' : loading ? 'Opening checkout…' : `Get ${plan.name}`}
              </Button>
            </div>
          );
        })}
      </div>

      {checkout.status === 'error' ? (
        <div className="mt-3">
          <Notice tone="warn" testId="checkout-error">
            {checkout.message}
          </Notice>
        </div>
      ) : null}
      <p className="mt-2 text-[10.5px] text-[var(--lc-ink-muted)]">
        Secure checkout by Dodo Payments (cards, international) or Razorpay (UPI / cards, India). After paying you return here and Pro activates automatically.
      </p>

      <form
        className="mt-4 border-t border-[var(--lc-border)] pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void activate();
        }}
      >
        <FieldLabel htmlFor="lc-license-input">Already have a license key?</FieldLabel>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <KeyRound size={13} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[var(--lc-ink-muted)]" aria-hidden />
            <input
              id="lc-license-input"
              data-testid="license-input"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="LC3D-XXXX-XXXX-XXXX"
              autoComplete="off"
              spellCheck={false}
              className="lc-num h-8 w-full rounded-[4px] border border-[var(--lc-border)] bg-[var(--lc-bg-panel)] pl-7 pr-2 text-base uppercase text-[var(--lc-ink-primary)] placeholder:normal-case placeholder:text-[var(--lc-ink-muted)] focus:border-[var(--lc-accent)] focus:outline-none sm:text-[13px]"
            />
          </div>
          <Button type="submit" variant="secondary" testId="activate-license-btn" disabled={activating || keyInput.trim().length === 0}>
            {activating ? <LoaderCircle size={13} className="animate-spin" aria-hidden /> : null}
            Activate
          </Button>
        </div>
        {licenseMsg ? (
          <p role={licenseMsg.tone === 'danger' ? 'alert' : 'status'} data-testid="license-message" className={cx('mt-1.5 text-[11px] font-medium', licenseMsg.tone === 'safe' ? 'text-[var(--lc-safe)]' : 'text-[var(--lc-danger)]')}>
            {licenseMsg.text}
          </p>
        ) : null}
      </form>

      {testUnlock && !isPro ? (
        <div className="mt-4 rounded-[4px] border border-dashed border-[var(--lc-warn)]/60 p-2.5">
          <p className="mb-2 flex items-center gap-1.5 text-[11px] text-[var(--lc-warn)]">
            <FlaskConical size={12} aria-hidden /> Test build only — VITE_ENABLE_TEST_UNLOCK is on.
          </p>
          <Button size="sm" variant="outline" testId="unlock-demo-pro" onClick={() => usePlannerStore.getState().unlockDemoPro()}>
            Unlock Demo Pro
          </Button>
        </div>
      ) : null}
    </Modal>
  );
}
