// Auto-claims a paid license when the payment provider redirects back to `/?checkout=success&sid=...`.
// Polls GET /api/checkout/claim (via the store's claimCheckout) and activates Pro without copy-pasting a key.
import type { LicenseTier } from '@loadcraft/engine';
import { useCallback, useEffect, useState } from 'react';
import { usePlannerStore, type CheckoutClaimResult } from '../store/usePlannerStore';
import { readCheckoutParams, stripCheckoutParams } from './studioLogic';

export type CheckoutClaimStatus = 'idle' | 'claiming' | 'claimed' | 'failed';

export interface CheckoutClaimState {
  status: CheckoutClaimStatus;
  licenseKey: string | null;
  tier: LicenseTier | null;
  error: string | null;
  dismiss: () => void;
}

// Shared across StrictMode double-mounts so a single checkout session is only polled once.
const claimsInFlight = new Map<string, Promise<CheckoutClaimResult>>();

export function useCheckoutClaim(): CheckoutClaimState {
  const [state, setState] = useState<Omit<CheckoutClaimState, 'dismiss'>>({
    status: 'idle',
    licenseKey: null,
    tier: null,
    error: null,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = readCheckoutParams(window.location.search);
    if (!params) return;

    let cancelled = false;
    setState({ status: 'claiming', licenseKey: null, tier: null, error: null });

    let promise = claimsInFlight.get(params.sid);
    if (!promise) {
      promise = usePlannerStore
        .getState()
        .claimCheckout(params.sid, { maxAttempts: 20, intervalMs: 3000 })
        .catch((err: unknown): CheckoutClaimResult => ({
          claimed: false,
          error: err instanceof Error ? err.message : 'Checkout claim failed.',
        }));
      claimsInFlight.set(params.sid, promise);
    }

    void promise.then((result) => {
      if (cancelled) return;
      if (result.claimed) {
        setState({
          status: 'claimed',
          licenseKey: result.licenseKey ?? null,
          tier: result.tier ?? null,
          error: null,
        });
        try {
          window.history.replaceState(window.history.state, '', stripCheckoutParams(window.location.href));
        } catch {
          // URL cleanup is cosmetic
        }
      } else {
        claimsInFlight.delete(params.sid); // allow a manual retry via reload
        setState({
          status: 'failed',
          licenseKey: null,
          tier: null,
          error: result.error ?? 'Payment confirmation is still processing.',
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const dismiss = useCallback(() => {
    setState((s) => ({ ...s, status: 'idle' }));
  }, []);

  return { ...state, dismiss };
}
