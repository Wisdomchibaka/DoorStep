export type QuantityPrice = { min_qty: number; price_mwk: number }

export function calculateUnitPrice(
  basePrice: number,
  quantity: number,
  tiers: readonly QuantityPrice[],
  discountPercent = 0
): number {
  let selected: QuantityPrice | undefined
  for (const tier of tiers) {
    if (tier.min_qty <= quantity && (!selected || tier.min_qty > selected.min_qty)) selected = tier
  }
  return Math.max(1, Math.round((selected?.price_mwk ?? basePrice) * (100 - discountPercent) / 100))
}
