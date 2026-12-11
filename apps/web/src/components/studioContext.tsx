// Cross-component studio UI state that does not belong in the planner store:
// which modal is open, the active left-dock tab, and the live ViewportController bridge.
import {
  formatLength,
  formatWeight,
  type ContainerLoadResult,
  type ReportSnapshotBundle,
} from '@loadcraft/engine';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePlannerStore } from '../store/usePlannerStore';
import type { CameraPreset, ViewportController } from '../three/ViewportController';

export type ModalId = 'bulk' | 'best' | 'share' | 'upgrade';
export type LeftTab = 'vehicle' | 'cargo' | 'settings';
export type ViewportStatus = 'initializing' | 'ready' | 'unavailable';

export interface StudioContextValue {
  activeModal: ModalId | null;
  openModal: (id: ModalId) => void;
  closeModal: () => void;
  leftTab: LeftTab;
  setLeftTab: (tab: LeftTab) => void;
  leftDockOpen: boolean;
  setLeftDockOpen: (open: boolean) => void;
  rightRailOpen: boolean;
  setRightRailOpen: (open: boolean) => void;
  // Viewport bridge
  registerController: (controller: ViewportController | null) => void;
  viewportStatus: ViewportStatus;
  setViewportStatus: (status: ViewportStatus) => void;
  cameraPreset: CameraPreset;
  setCameraPreset: (preset: CameraPreset) => void;
  /** Capture PDF snapshots from the live 3D view; returns an empty bundle when WebGL is unavailable. */
  captureSnapshots: (load: ContainerLoadResult) => ReportSnapshotBundle;
}

const EMPTY_SNAPSHOTS: ReportSnapshotBundle = { iso: '', side: '', top: '', stepSnapshots: [] };

const StudioContext = createContext<StudioContextValue | null>(null);

export function StudioProvider({
  children,
  initialRightRailOpen = true,
}: {
  children: ReactNode;
  initialRightRailOpen?: boolean;
}) {
  const [activeModal, setActiveModal] = useState<ModalId | null>(null);
  const [leftTab, setLeftTab] = useState<LeftTab>('cargo');
  const [leftDockOpen, setLeftDockOpen] = useState(true);
  const [rightRailOpen, setRightRailOpen] = useState(initialRightRailOpen);
  const [viewportStatus, setViewportStatus] = useState<ViewportStatus>('initializing');
  const [cameraPreset, setCameraPresetState] = useState<CameraPreset>('iso');
  const controllerRef = useRef<ViewportController | null>(null);

  const registerController = useCallback((controller: ViewportController | null) => {
    controllerRef.current = controller;
  }, []);

  const setCameraPreset = useCallback((preset: CameraPreset) => {
    setCameraPresetState(preset);
    try {
      controllerRef.current?.setCameraPreset(preset);
    } catch {
      // camera move failures are cosmetic
    }
  }, []);

  const captureSnapshots = useCallback((load: ContainerLoadResult): ReportSnapshotBundle => {
    const controller = controllerRef.current;
    if (!controller) return EMPTY_SNAPSHOTS;
    try {
      return controller.captureReportSnapshots(load);
    } catch {
      return EMPTY_SNAPSHOTS;
    }
  }, []);

  const value = useMemo<StudioContextValue>(
    () => ({
      activeModal,
      openModal: setActiveModal,
      closeModal: () => setActiveModal(null),
      leftTab,
      setLeftTab,
      leftDockOpen,
      setLeftDockOpen,
      rightRailOpen,
      setRightRailOpen,
      registerController,
      viewportStatus,
      setViewportStatus,
      cameraPreset,
      setCameraPreset,
      captureSnapshots,
    }),
    [activeModal, leftTab, leftDockOpen, rightRailOpen, registerController, viewportStatus, cameraPreset, setCameraPreset, captureSnapshots],
  );

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

const FALLBACK: StudioContextValue = {
  activeModal: null,
  openModal: () => undefined,
  closeModal: () => undefined,
  leftTab: 'cargo',
  setLeftTab: () => undefined,
  leftDockOpen: true,
  setLeftDockOpen: () => undefined,
  rightRailOpen: true,
  setRightRailOpen: () => undefined,
  registerController: () => undefined,
  viewportStatus: 'initializing',
  setViewportStatus: () => undefined,
  cameraPreset: 'iso',
  setCameraPreset: () => undefined,
  captureSnapshots: () => EMPTY_SNAPSHOTS,
};

/** Components render standalone (e.g. in a page without the layout) by falling back to no-op actions. */
export function useStudio(): StudioContextValue {
  return useContext(StudioContext) ?? FALLBACK;
}

export interface UnitFormatters {
  lengthUnit: ReturnType<typeof usePlannerStore.getState>['lengthUnit'];
  weightUnit: ReturnType<typeof usePlannerStore.getState>['weightUnit'];
  isImperial: boolean;
  len: (mm: number) => string;
  wt: (kg: number) => string;
  /** Decimal places that make sense for editing values in the current length unit. */
  lengthDecimals: number;
}

export function useUnits(): UnitFormatters {
  const lengthUnit = usePlannerStore((s) => s.lengthUnit);
  const weightUnit = usePlannerStore((s) => s.weightUnit);
  return useMemo(
    () => ({
      lengthUnit,
      weightUnit,
      isImperial: lengthUnit === 'in' || lengthUnit === 'ft',
      len: (mm: number) => formatLength(mm, lengthUnit),
      wt: (kg: number) => formatWeight(kg, weightUnit),
      lengthDecimals: lengthUnit === 'mm' ? 0 : lengthUnit === 'cm' || lengthUnit === 'in' ? 1 : 2,
    }),
    [lengthUnit, weightUnit],
  );
}
