/** The Lighthouse budget check (plan 3.8): a report inside the budget passes, a worse one is named, a missing number fails. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs script without types
import { BUDGET, checkReport } from '../scripts/lighthouse-check.mjs';

const good = {
  categories: { accessibility: { score: 0.95 }, 'best-practices': { score: 0.96 } },
  audits: { 'cumulative-layout-shift': { numericValue: 0.3 }, 'total-blocking-time': { numericValue: 1200 } },
};

describe('lighthouse budget', () => {
  it('passes a report inside the budget', () => {
    expect(checkReport(good, BUDGET).failures).toEqual([]);
  });
  it('names every number that is over the budget', () => {
    const bad = { ...good, categories: { ...good.categories, accessibility: { score: 0.7 } }, audits: { ...good.audits, 'total-blocking-time': { numericValue: 5000 } } };
    const { failures } = checkReport(bad, BUDGET);
    expect(failures).toHaveLength(2);
    expect(failures.join(' ')).toMatch(/accessibility/);
    expect(failures.join(' ')).toMatch(/total-blocking-time/);
  });
  it('fails when a number is missing instead of passing silently', () => {
    expect(checkReport({ categories: {}, audits: {} }, BUDGET).failures).toHaveLength(4);
  });
});
