import { Activity, Boxes, CircleCheck, LoaderCircle, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Settings2, TriangleExclamationPoint, Truck, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import { BestVehicleModal } from './BestVehicleModal';
import { BulkImportModal } from './BulkImportModal';
import { CargoPanel } from './CargoPanel';
import { ManualEditOverlay } from './ManualEditOverlay';
import { SettingsPanel } from './SettingsPanel';
import { ShareModal } from './ShareModal';
import { StepPlayer } from './StepPlayer';
import { StudioProvider, useStudio, type LeftTab } from './studioContext';
import { TIER_LABELS } from './studioLogic';
import { TelemetryRail } from './TelemetryRail';
import { TopBar } from './TopBar';
import { TabList, TabPanel, cx } from './ui';
import { UpgradeModal } from './UpgradeModal';
import { useCheckoutClaim } from './useCheckoutClaim';
import { VehiclePanel } from './VehiclePanel';
import { ViewportCanvas } from './ViewportCanvas';
import { ViewportHUD } from './ViewportHUD';
import { WelcomeStrip } from './WelcomeStrip';
import './studio.css';

const LEFT_TABS: ReadonlyArray<{ value: LeftTab; label: string; icon: ReactNode }> = [
  { value: 'vehicle', label: 'Vehicle', icon: <Truck size={13} aria-hidden /> },
  { value: 'cargo', label: 'Cargo', icon: <Boxes size={13} aria-hidden /> },
  { value: 'settings', label: 'Settings', icon: <Settings2 size={13} aria-hidden /> },
];

function CollapsedRail({ side, label, icons, onExpand, testId }: { side: 'left' | 'right'; label: string; icons: ReactNode; onExpand: () => void; testId: string }) {
  return (
    <div
      className={cx(
        'hidden w-12 shrink-0 flex-col items-center gap-1.5 bg-[var(--surface-panel)] py-2 lg:flex',
        side === 'left' ? 'border-r border-[var(--border-subtle)]' : 'border-l border-[var(--border-subtle)]',
      )}
    >
      <button
        type="button"
        data-testid={testId}
        aria-label={`Expand ${label}`}
        title={`Expand ${label}`}
        onClick={onExpand}
        className="flex h-9 w-9 items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]"
      >
        {side === 'left' ? <PanelLeftOpen size={16} aria-hidden /> : <PanelRightOpen size={16} aria-hidden />}
      </button>
      <span aria-hidden className="my-0.5 h-px w-6 bg-[var(--border-subtle)]" />
      {icons}
    </div>
  );
}

function LeftDock() {
  const { leftTab, setLeftTab, leftDockOpen, setLeftDockOpen } = useStudio();

  if (!leftDockOpen) {
    return (
      <CollapsedRail
        side="left"
        label="left dock"
        testId="left-dock-expand"
        onExpand={() => setLeftDockOpen(true)}
        icons={LEFT_TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            aria-label={`Open ${t.label} panel`}
            title={t.label}
            onClick={() => {
              setLeftTab(t.value);
              setLeftDockOpen(true);
            }}
            className={cx(
              'flex h-9 w-9 items-center justify-center hover:bg-[var(--surface-subtle)]',
              leftTab === t.value ? 'text-[var(--accent-primary)]' : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]',
            )}
          >
            {t.icon}
          </button>
        ))}
      />
    );
  }

  return (
    <aside
      aria-label="Plan inputs"
      data-testid="left-dock"
      className="flex shrink-0 flex-col border-[var(--border-subtle)] bg-[var(--surface-panel)] max-lg:border-t lg:w-[324px] lg:border-r xl:w-[356px]"
    >
      <div className="flex items-stretch">
        <TabList
          idBase="lc-left"
          ariaLabel="Plan input panels"
          value={leftTab}
          onChange={setLeftTab}
          className="flex-1"
          tabs={LEFT_TABS.map((t) => ({ ...t, testId: `tab-${t.value}` }))}
        />
        <button
          type="button"
          data-testid="left-dock-collapse"
          aria-label="Collapse left dock"
          title="Collapse panel for wider 3D view"
          onClick={() => setLeftDockOpen(false)}
          className="hidden w-10 items-center justify-center border-b border-l border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)] lg:flex"
        >
          <PanelLeftClose size={15} aria-hidden />
        </button>
      </div>
      <TabPanel idBase="lc-left" value={leftTab} className="lc-scroll min-h-0 flex-1 lg:overflow-y-auto">
        {leftTab === 'vehicle' ? <VehiclePanel /> : leftTab === 'cargo' ? <CargoPanel /> : <SettingsPanel />}
      </TabPanel>
    </aside>
  );
}

function RightRail() {
  const { rightRailOpen, setRightRailOpen } = useStudio();
  if (!rightRailOpen) {
    return (
      <CollapsedRail
        side="right"
        label="telemetry rail"
        testId="right-rail-expand"
        onExpand={() => setRightRailOpen(true)}
        icons={<Activity size={15} className="mt-1 text-[var(--accent-primary)]" aria-hidden />}
      />
    );
  }
  return (
    <aside
      aria-label="Telemetry and recommendations"
      data-testid="telemetry-rail"
      className="flex shrink-0 flex-col border-[var(--border-subtle)] bg-[var(--surface-panel)] max-lg:border-t lg:w-[296px] lg:border-l xl:w-[318px]"
    >
      <div className="flex h-10 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-card)] pl-3.5">
        <h2 className="font-display flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
          <Activity size={13} className="text-[var(--accent-primary)]" aria-hidden /> Telemetry &amp; Loads
        </h2>
        <button
          type="button"
          data-testid="right-rail-collapse"
          aria-label="Collapse telemetry rail"
          title="Collapse panel for wider 3D view"
          onClick={() => setRightRailOpen(false)}
          className="hidden h-full w-10 items-center justify-center border-l border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)] lg:flex"
        >
          <PanelRightClose size={15} aria-hidden />
        </button>
      </div>
      <div className="lc-scroll min-h-0 flex-1 lg:overflow-y-auto">
        <TelemetryRail />
      </div>
    </aside>
  );
}

function CheckoutClaimBanner() {
  const claim = useCheckoutClaim();
  const { openModal } = useStudio();
  if (claim.status === 'idle') return null;

  const tone =
    claim.status === 'claimed'
      ? 'border-[var(--status-safe-border)] bg-[var(--status-safe-bg)] text-[var(--status-safe)]'
      : claim.status === 'failed'
        ? 'border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn)]'
        : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-soft-ink)]';

  return (
    <div role={claim.status === 'failed' ? 'alert' : 'status'} data-testid="checkout-claim-banner" data-status={claim.status} className={cx('flex min-h-9 shrink-0 flex-wrap items-center gap-2 border-b px-3.5 py-1.5 text-xs', tone)}>
      {claim.status === 'claiming' ? (
        <>
          <LoaderCircle size={13} className="animate-spin" aria-hidden />
          Confirming your payment… this usually takes a few seconds.
        </>
      ) : claim.status === 'claimed' ? (
        <>
          <CircleCheck size={13} aria-hidden />
          <span>
            <span className="font-semibold">{claim.tier ? TIER_LABELS[claim.tier] : 'Pro'} activated.</span>
            {claim.licenseKey ? (
              <>
                {' '}
                Save your license key: <span className="lc-num select-all font-semibold" data-testid="claimed-license-key">{claim.licenseKey}</span>
              </>
            ) : null}
          </span>
        </>
      ) : (
        <>
          <TriangleExclamationPoint size={13} aria-hidden />
          <span>{claim.error}</span>
          <button type="button" onClick={() => openModal('upgrade')} className="underline underline-offset-2">
            Enter license key
          </button>
        </>
      )}
      {claim.status !== 'claiming' ? (
        <button type="button" aria-label="Dismiss" onClick={claim.dismiss} className="ml-auto flex h-7 w-7 items-center justify-center opacity-75 hover:opacity-100">
          <X size={13} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

function StudioShell() {
  const { activeModal, closeModal } = useStudio();
  const themeMode = usePlannerStore((s) => s.themeMode);
  return (
    <div
      data-theme={themeMode}
      className="lc-studio flex min-h-dvh flex-col bg-[var(--bay-bg)] text-[var(--ink-primary)] lg:h-dvh lg:overflow-hidden"
      data-testid="studio-layout"
    >
      <TopBar />
      <WelcomeStrip />
      <CheckoutClaimBanner />
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <LeftDock />
        <main
          aria-label="3D load plan viewport"
          className="lc-blueprint relative order-first h-[62svh] min-h-[380px] min-w-0 overflow-hidden lg:order-none lg:h-auto lg:min-h-0 lg:flex-1"
        >
          <ViewportCanvas />
          <ViewportHUD />
          <StepPlayer />
          <ManualEditOverlay />
        </main>
        <RightRail />
      </div>

      <BulkImportModal open={activeModal === 'bulk'} onClose={closeModal} />
      <BestVehicleModal open={activeModal === 'best'} onClose={closeModal} />
      <ShareModal open={activeModal === 'share'} onClose={closeModal} />
      <UpgradeModal open={activeModal === 'upgrade'} onClose={closeModal} />
    </div>
  );
}

/** Full-viewport 3-pane studio: TopBar + left input dock + sunlit 3D truck viewport + telemetry rail + modals. */
export function StudioLayout() {
  return (
    <StudioProvider>
      <StudioShell />
    </StudioProvider>
  );
}

export default StudioLayout;
