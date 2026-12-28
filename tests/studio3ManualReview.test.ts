import { expect, it } from 'vitest';
import {
  add,
  alter,
  centered,
  commit,
  createProject,
  gap,
  historyOf,
  holes,
  layerBase,
  parseProject,
  past,
  shape,
} from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { manualCard, manualChoices, reviewProject, sharedFrame } from '../app/studio3/crystal/manual';
import { placementStats } from '../src/lib/rhinestone-engine/studio3/quality';

function sample(style = 'contour') {
  const p = add(
    { ...createProject(), garment: { model: 'boxy', tone: '#343855', size: 'XL', side: 'back' }, layers: [] },
    [
      layerBase('shape', 'Prov', { width: 66, y: 300, rings: centered([shape('round')], 66).rings, style }),
      layerBase('shape', 'Fram', {
        side: 'front',
        width: 66,
        y: 300,
        rings: centered([shape('round')], 66).rings,
        style,
        locked: true,
      }),
    ]
  );
  return { p, id: 'l1', scene: assemble(p) };
}

it('31 checks both sides, including a locked issue on the opposite side', () => {
  const base = sample();
  const p = { ...base.p, layers: base.p.layers.map((l) => (l.locked ? { ...l, x: 1100 } : l)) };
  const [front, back] = reviewProject({ ...base, p });
  expect(front.layers.map((l) => l.id)).toEqual(['l2']);
  expect(front.marked).toBeGreaterThan(0);
  expect(back.messages).toEqual([]);
  expect(
    manualChoices(
      {
        p: { ...p, garment: { ...p.garment, side: 'front' } },
        id: 'l2',
        scene: assemble({ ...p, garment: { ...p.garment, side: 'front' } }),
      },
      false
    )
  ).toEqual([]);
});

it('37 starts each independent version at the unmodified source and accepts in one undo step', async () => {
  const ctx = sample();
  const before = JSON.stringify(ctx.p);
  const variants = await Promise.all(manualChoices(ctx, false).map((label) => manualCard(ctx, label)));
  expect(variants).toHaveLength(5);
  for (const card of variants) {
    expect(card.error).toBeUndefined();
    const saved = parseProject(JSON.stringify(card.proposal!.p));
    expect(saved.layers[1]).toEqual(ctx.p.layers[1]);
    expect(saved.layers[0]).toEqual({ ...ctx.p.layers[0], style: card.entry?.layer.style });
    expect(past(commit(historyOf(ctx.p), saved)).present).toBe(ctx.p);
  }
  expect(JSON.stringify(ctx.p)).toBe(before);
});
it.each(['rings', 'contour', 'fadeDown', 'pave'])(
  '39 compares physical holes and gap for %s',
  async (style) => {
    const ctx = sample(style);
    const [a, b] = await Promise.all(manualChoices(ctx, true).map((label) => manualCard(ctx, label)));
    expect(a.entry!.layer.ss).toBe('SS6');
    expect(b.entry!.layer.ss).toBe('SS10');
    for (const card of [a, b]) {
      expect(card.error).toBeUndefined();
      expect(placementStats(card.entry!.dots).minimumGap!).toBeGreaterThanOrEqual(gap - 1e-6);
      expect(card.note).toContain('hålkanter');
    }
    expect(sharedFrame([a, b]).w).toBeGreaterThan(45);
    if (style === 'contour') {
      expect(a.row!.length).toBeGreaterThan(2);
      expect(placementStats([...a.entry!.dots, ...a.row!]).minimumGap!).toBeGreaterThanOrEqual(gap - 1e-6);
    }
  }
);
it('39 preserves fixed centres and flags an unsafe larger diameter in a narrow opening', async () => {
  const base = sample();
  const dots = [0, 3.2, 6.4].map((x) => ({ x: x - 3.2, y: 0, d: holes.SS6, ss: 'SS6', color: '#ffffff' }));
  const p = alter(base.p, 'l1', { kind: 'dots', rings: undefined, width: 6.4 + holes.SS6, dots });
  const ctx = { ...base, p, scene: assemble(p) };
  const larger = await manualCard(ctx, 'SS10');
  expect(larger.entry!.dots.map((d) => d.x)).toEqual(ctx.scene.dots.map((d) => d.x));
  expect(larger.error).toMatch(/tätt/);
  expect(larger.proposal).toBeUndefined();
});
