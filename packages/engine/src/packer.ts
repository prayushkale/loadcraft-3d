// CONTRACT STUB — Wave 2A worker (T5/T6/T7) overwrites this file entirely with the real implementation.
import type { CargoItemInput, ContainerSpec, PackOptions, PackResult } from './types';

export const DEFAULT_PACK_OPTIONS: PackOptions = {
  multiContainer: false,
  minSupportRatio: 0.75,
  enforceDoorClearance: true,
  prioritizeAxleBalance: true,
  palletizeEnabled: false,
};

export function packLoadPlan(_container: ContainerSpec, _items: CargoItemInput[], _options?: Partial<PackOptions>): PackResult {
  return {
    containers: [], unplaced: [], totalRequestedQty: 0, totalPlacedQty: 0, totalVolumeUsedCbm: 0,
    overallVolumeUtilizationPct: 0, totalWeightUsedKg: 0, solverStrategyUsed: 'stub', solveTimeMs: 0,
    recommendations: [], verificationPassed: true, verificationErrors: [],
  };
}
