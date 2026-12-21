import { describe, expect, it } from 'vitest';
import { createStudioPlanner } from '../studio2/planner';

const engine = createStudioPlanner();
const groups = [
  { id: 'a', zone: 'pL' },
  { id: 'b', zone: 'pR' },
];
const dot = (x: number, y: number, id = 'a') => ({ x, y, id, ss: 'SS6', d: 2.54, color: '#eeffaa' });
const source = [dot(-103, 65), dot(-1, 83), dot(108, 65, 'b'), dot(210, 83, 'b')];
function check(plan: ReturnType<typeof engine.prepare>) {
  expect(plan.errors).toHaveLength(0);
  const seen: unknown[] = [];
  const files = plan.pages.map((sheet: unknown, i: number) => {
    const svg = engine.createPage(plan, sheet, i);
    engine.checkPage(plan, svg, i, seen);
    return svg;
  });
  engine.checkAll(plan, seen);
  return { files, seen };
}
describe('Studio 2.0 material plan and SVG readback', () => {
  it('reassembles fixed and translated groups but keeps attached layers together', () => {
    const cfg = engine.defaults({});
    const fixed = engine.prepare(groups, source, cfg, false, {});
    expect(check(fixed).files).toHaveLength(2);
    const packed = engine.prepare(groups, source, cfg, true, {});
    expect(check(packed).files).toHaveLength(1);
    expect(packed.reuse).toBe(true);
    expect(
      engine.prepare(
        groups.map((o) => ({ ...o, attach: '1' })),
        source,
        cfg,
        true,
        {}
      ).packed
    ).toBe(false);
  });
  it('rejects changed positions, foreign sizes, missing circles, stale fills and tight pairs', () => {
    const cfg = engine.defaults({});
    const plan = engine.prepare(groups, source, cfg, false, {});
    const { files, seen } = check(plan);
    expect(() =>
      engine.checkPage(plan, files[0].replace('data-stone-size="SS6"', 'data-stone-size="SS20"'), 0, [])
    ).toThrow();
    expect(() => engine.checkPage(plan, files[0].replace(/ cx="[^"]+"/, ' cx="244"'), 0, [])).toThrow();
    expect(() => engine.checkAll(plan, seen.slice(1))).toThrow();
    const pending = engine.prepare(groups, source, cfg, false, {}, ['Stenändring behöver granskas']);
    expect(pending.errors).toHaveLength(1);
    expect(() => engine.createPage(pending, pending.pages[0], 0)).toThrow('Granska');
    expect(engine.prepare(groups, [dot(0, 0), dot(3.045, 0)], cfg, false, {}).errors).toHaveLength(1);
  });
  it('never applies measured values to fixed holes, nor approval to a trial', () => {
    const calibrated = createStudioPlanner(() => new Map([['SS6', 2.55]]));
    const cfg = engine.defaults({});
    const verified = calibrated.prepare(groups, source, cfg, false, {});
    expect(verified.approved).toBe(true);
    expect(check(verified).files[0]).not.toContain('uncalibrated-override');
    const exact = calibrated.prepare(
      groups,
      source.map((p) => ({ ...p, exact: true })),
      cfg,
      false,
      {}
    );
    expect(exact.approved).toBe(false);
    expect(exact.pts[0].d).toBe(2.54);
    expect(check(exact).files[0]).toContain('uncalibrated-override');
  });
  it('counts remapped stock without rewriting the artwork', () => {
    const cfg = engine.defaults({});
    cfg.map['SS6/#eeffaa'] = '#a52ba4';
    cfg.stock['SS6/#a52ba4'] = { article: 'DK6', finish: 'AB', available: 870, unit: 0.125 };
    const plan = engine.prepare(groups, source, cfg, false, {});
    expect(engine.inventory(cfg)).toEqual({ SS6: 870 });
    expect(plan.stock[0]).toMatchObject({ available: 870, unit: 0.125, count: 4 });
    expect(check(plan).files[0]).toContain('data-stone-colour="#a52ba4"');
    expect(source[0]?.color).toBe('#eeffaa');
  });
  it('reassembles all 30,000 centres on a garment', () => {
    const dots = Array.from({ length: 30000 }, (_, i) => dot((i % 150) * 3.4, Math.floor(i / 150) * 3.4));
    const plan = engine.prepare(groups, dots, engine.defaults({}), false, {});
    expect(plan.pages.length).toBeGreaterThan(1);
    expect(check(plan).seen).toHaveLength(30000);
  }, 30000);
});
