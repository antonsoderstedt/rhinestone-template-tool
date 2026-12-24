import type { ProductionPlan } from '../export';

type Bin = { available?: number; per100?: number; article?: string };
export type Sample = { diameter?: number; notes?: string };
export type Workshop = {
  version: 1;
  reserve: number;
  inventory: Record<string, Bin>;
  prices: { flock?: number; vinyl?: number };
  samples: Record<string, Sample>;
};

export function emptyWorkshop(): Workshop {
  return { version: 1, reserve: 5, inventory: {}, prices: {}, samples: {} };
}

export const stockKey = ({ ss, color }: { ss: string; color: string }) => ss + '/' + color.toLowerCase();

export function estimate(
  plan: Pick<ProductionPlan, 'stock' | 'sheets'>,
  shop: Workshop,
  copies: number,
  reuse: boolean
) {
  if (!Number.isInteger(copies) || copies < 1 || copies > 1000) throw Error('Välj 1–1 000 plagg.');
  let cost = 0, missingPrices = 0;
  const lines = plan.stock.map(row => {
    const key = stockKey(row);
    const { available, per100, article } = shop.inventory[key] ?? {};
    const need = copies * row.count;
    const withReserve = Math.ceil(need * (100 + shop.reserve) / 100);
    const missing = available === undefined ? undefined : Math.max(0, withReserve - available);
    if (per100 === undefined) missingPrices++;
    else cost += withReserve * per100 / 100;
    return { key, ...row, need, withReserve, available, per100, article, missing };
  });
  // Gross stock cut from rectangles including the actual SVG margins.
  const area = { flock: 0, vinyl: 0 };
  for (const { material, w, h } of plan.sheets) {
    const quantity = material === 'flock' && reuse ? 1 : copies;
    area[material] += w * h * quantity / 1_000_000;
  }
  for (const material of ['flock', 'vinyl'] as const) {
    if (!area[material]) continue;
    const price = shop.prices[material];
    if (price === undefined) missingPrices++;
    else cost += area[material] * price;
  }
  return { lines, cost, area, missingPrices };
}

export function consume(shop: Workshop, lines: ReturnType<typeof estimate>['lines']): Workshop {
  const inventory = { ...shop.inventory };
  for (const { key, need } of lines) {
    const available = inventory[key]?.available;
    if (available === undefined || available < need || !Number.isSafeInteger(need) || need < 1)
      throw Error('Fyll i ett tillräckligt lagersaldo för alla stenar.');
    inventory[key] = { ...inventory[key], available: available - need };
  }
  return { ...shop, inventory };
}
