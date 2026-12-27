import { describe, expect, it } from 'vitest';
import { consume, estimate, emptyWorkshop, stockKey } from '../app/studio3/production/materials';
import { loadWorkshop, saveWorkshop, workshopKey } from '../app/studio3/production/local';
import type { ProductionPlan } from '../app/studio3/export';

const stock = [{ ss: 'SS6', color: '#FA1200', count: 66 }, { ss: 'SS10', color: '#fa1200', count: 41 }];
const sheets: ProductionPlan['sheets'] = [
  { name: 'a', side: 'front', material: 'vinyl', color: '#123456', w: 200, h: 500, x: 0, y: 220, count: 1 },
  { name: 'b', side: 'front', material: 'flock', color: '#fa1200', ss: 'SS6', w: 200, h: 100, x: 0, y: 220, count: 66 },
  { name: 'c', side: 'back', material: 'flock', color: '#fa1200', ss: 'SS10', w: 100, h: 100, x: 0, y: 220, count: 41 },
];
const plan = { stock, sheets };
const first = stockKey(stock[0]), second = stockKey(stock[1]);
const workshop = {
  ...emptyWorkshop(), reserve: 10,
  inventory: {
    [first]: { available: 144, per100: 20 },
    [second]: { available: 90, per100: 50 },
  },
  prices: { flock: 100, vinyl: 30 },
};

describe('Workshop quantities and cost', () => {
  it('rounds reserve per stock after multiplying garment quantity and reuses only flock templates', () => {
    const estimate2 = estimate(plan, workshop, 2, true);
    expect(estimate2.lines.map(r => [r.need, r.withReserve, r.missing])).toEqual([[132, 146, 2], [82, 91, 1]]);
    expect(estimate2.area.flock).toBeCloseTo(0.03);
    expect(estimate2.area.vinyl).toBeCloseTo(0.2);
    expect(estimate2.cost).toBeCloseTo(29.2 + 45.5 + 3 + 6);
    expect(estimate(plan, workshop, 2, false).cost).toBeCloseTo(estimate2.cost + 3);
    expect(estimate2.missingPrices).toEqual(0);
  });
  it('keeps an unknown quantity distinct from an empty bin and an unknown cost distinct from free', () => {
    const quote = estimate(plan, { ...emptyWorkshop(), inventory: { [first]: { available: 0, per100: 0 } } }, 1, true);
    expect(quote.missingPrices).toBe(3);
    expect(quote.lines[0].missing).toBeGreaterThan(0);
    expect(quote.lines[1].missing).toBeUndefined();
    expect(() => estimate(plan, workshop, -1, true)).toThrow();
  });
  it('deducts only actual stones as one explicit action and refuses missing amounts', () => {
    const before = structuredClone(workshop);
    const used = consume(workshop, estimate(plan, workshop, 2, true).lines);
    expect(used.inventory[first].available).toBe(12);
    expect(used.inventory[second].available).toBe(8);
    expect(workshop).toEqual(before);
    expect(() => consume(used, estimate(plan, used, 1, false).lines)).toThrow();
    expect(() => consume(emptyWorkshop(), estimate(plan, emptyWorkshop(), 1, false).lines)).toThrow();
  });
});

describe('Local storage for workshop values', () => {
  function store(data: string | null = null) {
    return {
      getItem: (key: string) => key === workshopKey ? data : null,
      setItem: (key: string, next: string) => { if (key === workshopKey) data = next; },
    };
  }
  it('isolates stock from projects, keeps test values and refuses stale writes', () => {
    const local = store();
    const before = loadWorkshop(local);
    const config = { ...workshop, samples: { SS6: { diameter: 2.59, notes: 'Flock · test' } } };
    const next = saveWorkshop(local, before.raw, config);
    expect(loadWorkshop(local)).toEqual(next);
    expect(next.value).toEqual(config);
    expect(() => saveWorkshop(local, before.raw, workshop)).toThrow();
    expect(loadWorkshop(local).value).toEqual(config);
  });
  it('rejects damaged local data and invalid prices, stock and measured values', () => {
    for (const data of [
      '{', '{}', '{"version":1}', JSON.stringify({ ...workshop, reserve: -1 }),
      JSON.stringify({ ...workshop, samples: { SS6: { diameter: 4.99 } } }),
      JSON.stringify({ ...workshop, inventory: { [first]: { available: 1.5 } } }),
      JSON.stringify({ ...workshop, prices: { flock: -1 } }),
    ]) expect(() => loadWorkshop(store(data))).toThrow();
    expect(() => saveWorkshop(store(), null, { ...workshop, reserve: NaN })).toThrow();
  });
});
