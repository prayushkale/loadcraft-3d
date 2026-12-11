// CONTRACT STUB — Wave 2A worker (T7) overwrites this file entirely with the real implementation.
import type {
  CargoItemInput, ContainerLoadResult, LoadingStepGroup, PackOptions, PlacedItem,
  UnplacedItemSummary, UtilizationRecommendation, VehicleFitCandidate, VehicleRegion,
} from './types';

export function buildLoadingStepGroups(_placed: PlacedItem[]): LoadingStepGroup[] { return []; }
export function generateRecommendations(_c: ContainerLoadResult[], _u: UnplacedItemSummary[], _items: CargoItemInput[], _o: PackOptions): UtilizationRecommendation[] { return []; }
export function compareVehiclesForCargo(_items: CargoItemInput[], _region?: VehicleRegion | 'all', _o?: Partial<PackOptions>): VehicleFitCandidate[] { return []; }
