import type { CargoItemInput, EntitlementCheckResult, LicenseTier, PackOptions } from './types';

export const FREE_LIMITS = { maxSkus: 3, maxTotalItems: 40, maxContainers: 1 } as const;

export function checkEntitlementGate(items: CargoItemInput[], options: PackOptions, tier: LicenseTier): EntitlementCheckResult {
  const skuCount = new Set(items.map(i => i.sku)).size;
  const totalItems = items.reduce((s,i) => s + i.quantity, 0);
  const free = tier === 'free';
  const exceededSkuLimit = free && skuCount > FREE_LIMITS.maxSkus;
  const exceededItemLimit = totalItems > (free ? FREE_LIMITS.maxTotalItems : 2500);
  const exceededContainerLimit = free && options.multiContainer;
  return { allowed: !(exceededSkuLimit || exceededItemLimit || exceededContainerLimit),
    skuCount, totalItems, exceededSkuLimit, exceededItemLimit, exceededContainerLimit };
}
