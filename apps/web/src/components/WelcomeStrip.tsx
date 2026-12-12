import { ArrowRight, Scale, X } from 'lucide-react';
import { useState } from 'react';
import { isSaasMonetizationEnabled, usePlannerStore } from '../store/usePlannerStore';
import { useStudio } from './studioContext';
import { Button, IconButton } from './ui';

const STORAGE_KEY = 'loadcraft:welcome-dismissed:v2';

function readDismissed(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function WelcomeStrip() {
  const { setLeftTab, setLeftDockOpen } = useStudio();
  const [dismissed, setDismissed] = useState(readDismissed);
  if (dismissed) return null;

  const saasMode = isSaasMonetizationEnabled();

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // private mode
    }
  };

  return (
    <div
      role="region"
      aria-label="Welcome"
      data-testid="welcome-strip"
      className="flex min-h-10 shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 py-1.5 text-xs"
    >
      <p className="min-w-0 flex-1 text-[var(--ink-secondary)]">
        <span className="font-display font-semibold text-[var(--ink-primary)]">Free &amp; Open-Source 3D Load Planner</span>
        <span className="mx-1.5 text-[var(--border-strong)]">—</span>
        realistic 3D trucks, live tire &amp; axle load vectors, Bridgestone tyre lacing &amp; unwatermarked warehouse PDFs.{' '}
        <span className="font-medium text-[var(--accent-primary)]">MIT licensed — free to use, self-host, or commercialize.</span>
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          size="xs"
          variant="outline"
          testId="welcome-tire-loads-btn"
          onClick={() => usePlannerStore.getState().setTireLoadMode('axles')}
        >
          <Scale size={12} aria-hidden className="text-[var(--accent-primary)]" />
          Show Tire Loads
        </Button>
        <Button
          size="xs"
          variant="secondary"
          testId="try-own-cargo-btn"
          onClick={() => {
            setLeftDockOpen(true);
            setLeftTab('cargo');
            window.setTimeout(() => document.getElementById('lc-cargo-form-sku')?.focus(), 50);
          }}
        >
          Try Your Own Cargo
          <ArrowRight size={12} aria-hidden />
        </Button>
        <a
          href={saasMode ? '/pricing' : '/about'}
          className="inline-flex h-7 items-center px-2 text-xs font-medium text-[var(--ink-primary)] underline-offset-4 hover:text-[var(--accent-primary)] hover:underline"
        >
          {saasMode ? 'Pricing' : 'Guides & SIH Origin'}
        </a>
        <IconButton label="Dismiss welcome message" icon={<X size={14} />} variant="ghost" size="xs" onClick={dismiss} testId="welcome-dismiss" />
      </div>
    </div>
  );
}
