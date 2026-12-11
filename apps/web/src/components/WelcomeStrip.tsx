import { ArrowRight, X } from 'lucide-react';
import { useState } from 'react';
import { useStudio } from './studioContext';
import { Button, IconButton } from './ui';

const STORAGE_KEY = 'loadcraft:welcome-dismissed:v1';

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

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // private mode — dismiss for this session only
    }
  };

  return (
    <div
      role="region"
      aria-label="Welcome"
      data-testid="welcome-strip"
      className="flex min-h-9 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs"
    >
      <p className="min-w-0 flex-1 text-zinc-300">
        <span className="font-semibold text-white">3D Container &amp; Truck Load Planner</span>
        <span className="text-zinc-500"> — </span>
        pack mixed cargo, check axle loads &amp; print warehouse PDFs.{' '}
        <span className="text-cyan-300">No signup required.</span>
      </p>
      <div className="flex items-center gap-1.5">
        <Button
          size="sm"
          variant="secondary"
          testId="try-own-cargo-btn"
          onClick={() => {
            setLeftDockOpen(true);
            setLeftTab('cargo');
            window.setTimeout(() => document.getElementById('lc-cargo-form-sku')?.focus(), 50);
          }}
        >
          Try Your Own Cargo
          <ArrowRight size={13} aria-hidden />
        </Button>
        <a
          href="/pricing"
          className="inline-flex h-7 items-center border border-transparent px-2 text-xs text-zinc-300 underline-offset-4 hover:text-white hover:underline"
        >
          Pricing
        </a>
        <IconButton label="Dismiss welcome message" icon={<X size={14} />} variant="ghost" onClick={dismiss} testId="welcome-dismiss" />
      </div>
    </div>
  );
}
