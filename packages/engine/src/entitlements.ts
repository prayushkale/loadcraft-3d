// CONTRACT STUB — Wave 2A worker (T7) overwrites this file entirely with the real implementation.
import type { CargoItemInput, EntitlementCheckResult, LicenseTier, PackOptions } from './types';

export const FREE_LIMITS = { maxSkus: 3, maxTotalItems: 40, maxContainers: 1 } as const;

export function checkEntitlementGate(items: CargoItemInput[], _o: PackOptions, tier: LicenseTier): EntitlementCheckResult {
  const totalItems = items.reduce((s, i) => s + i.quantity, 0);
  const skuCount = items.length;
  const free = tier === 'free';
  const exceededSkuLimit = free && skuCount > FREE_LIMITS.maxSkus;
  const exceededItemLimit = free && totalItems > FREE_LIMITS.maxTotalItems;
  return { allowed: !exceededSkuLimit && !exceededItemLimit, exceededSkuLimit, exceededItemLimit, exceededContainerLimit: false, skuCount, totalItems };
}
