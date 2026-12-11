import { useEffect, useRef } from 'react';
import { StudioLayout } from '../components/StudioLayout';
import { decodePlanFromHash } from '../store/shareCodec';
import { usePlannerStore } from '../store/usePlannerStore';

export default function StudioPage({ preset, hash }: { preset: string | null; hash: string }) {
  const appliedLink = useRef<string | null>(null);

  useEffect(() => {
    const planHash = /(?:^#|&)plan=/.test(hash) ? hash : '';
    const link = JSON.stringify([preset, planHash]);
    if (appliedLink.current === link) return;
    appliedLink.current = link;

    const planner = usePlannerStore.getState();
    const plan = planHash ? decodePlanFromHash(planHash) : null;
    if (plan) {
      planner.loadSharedPlan(plan);
    } else if (preset) {
      planner.loadPreset(preset);
    }
  }, [preset, hash]);

  return <StudioLayout />;
}
