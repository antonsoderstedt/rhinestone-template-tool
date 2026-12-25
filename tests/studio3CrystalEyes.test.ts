import { expect, it } from 'vitest';
import {
  commit,
  createProject,
  crystal,
  historyOf,
  layerBase,
  parseProject,
  past,
  swatches,
  type Layer,
  type Project,
  type Stone,
} from '../app/studio3/project';
import { assemble, dotBounds, renderLayer } from '../app/studio3/scene';
import { defaultEyes, eyeEntry, eyeFrame, eyeProposal, eyeSelection } from '../app/studio3/crystal/eyes';
import { conflictsWithEyes, suggestEyes } from '../app/studio3/crystal/eyesDetection';

it('keeps an existing pair when a guessed centre is above the eye, and ignores ordering', () => {
  const current = [0.37, 0.64].map((x) => ({ x, y: 0.387, rx: 0.069, ry: 0.043 }));
  const brow = [0.395, 0.605].map((x) => ({ x, y: 0.3, rx: 0.05, ry: 0.05 }));
  expect(conflictsWithEyes(current, brow)).toBe(true);
  expect(conflictsWithEyes(current, [current[0], brow[1]])).toBe(true);
  expect(conflictsWithEyes(current, [current[1], current[0]])).toBe(false);
  expect(conflictsWithEyes([], brow)).toBe(false);
});

// Synthetic cut-outs and a line drawing. Both include a prominent mouth.
function portrait(kind: 'mask' | 'ink' | 'plain' = 'mask', changes: Partial<Layer> = {}) {
  const dots: Stone[] = [];
  for (let v = -24; v <= 24; v++)
    for (let u = -24; u <= 24; u++) {
      const face = (u / 23) ** 2 + (v / 24) ** 2;
      const eye = ((Math.abs(u) - 8) / 4.5) ** 2 + ((v + 5) / 2.5) ** 2;
      const lips = (u / 7) ** 2 + ((v - 12) / 2) ** 2;
      if (face > 1 || (kind === 'mask' && (eye < 1 || lips < 1))) continue;
      if (
        kind === 'ink' &&
        !(
          face > 0.88 ||
          lips < 1 ||
          (Math.abs(Math.abs(u) - 8) < 4 && v === -7) ||
          (Math.abs(u) === 8 && v === -5)
        )
      )
        continue;
      dots.push({ x: u * 4, y: v * 4, color: '#ffffff', d: 2.54, ss: 'SS6' });
    }
  const layer = layerBase('dots', 'Mask', {
    id: 'l5',
    y: 354,
    width: dotBounds(dots).w,
    dots,
    ...changes,
  });
  const p: Project = {
    ...createProject(),
    garment: { model: 'boxy', tone: '#191920', size: 'L', side: 'back' },
    layers: [layer, { ...createProject().layers[0], side: 'front', locked: true }],
  };
  return { p, scene: assemble(p), id: layer.id };
}

it.each(['mask', 'ink'] as const)('locates two eyes in a %s and edits only their colours', (kind) => {
  const ctx = portrait(kind);
  const previous = JSON.stringify(ctx.p);
  const frame = eyeFrame(eyeEntry(ctx));
  const pair = suggestEyes(frame);
  expect(pair).toHaveLength(2);
  expect(pair).toEqual(suggestEyes(frame));
  expect(pair[0].x).toBeCloseTo(0.34, 2);
  expect(pair[1].x).toBeCloseTo(0.66, 2);
  expect(pair.every((e) => Math.abs(e.y - 0.4) < 0.02)).toBe(true);
  const proposal = eyeProposal(ctx, pair);
  expect(proposal.blocked).toBeFalsy();
  const next = proposal.scene.dots;
  expect(next.filter((d) => d.color === crystal)).toHaveLength(2);
  expect(next.filter((d) => d.color === swatches[7])).toHaveLength(kind === 'ink' ? 2 : 0);
  expect(next.filter((d) => d.color === defaultEyes.color).length).toBeGreaterThan(4);
  expect(next.map((d, i) => ({ ...d, color: ctx.scene.dots[i].color }))).toEqual(ctx.scene.dots);
  next.forEach((d, i) => {
    if (d.color === ctx.scene.dots[i].color) return;
    const { x, y } = frame[i];
    expect(pair.some((a) => Math.hypot((x - a.x) / a.rx, (y - a.y) / a.ry) <= 1)).toBe(true);
    expect(y).toBeLessThan(0.5);
  });
  expect(proposal.p.layers[1]).toBe(ctx.p.layers[1]);
  expect(JSON.stringify(ctx.p)).toBe(previous);
  expect(parseProject(JSON.stringify(proposal.p))).toEqual(proposal.p);
  expect(past(commit(historyOf(ctx.p), proposal.p)).present).toBe(ctx.p);
});

it('declines sparse, blank and repetitive material and allows two manual areas', () => {
  expect(suggestEyes([])).toEqual([]);
  const grid = Array.from({ length: 32 * 32 }, (_, i) => ({
    x: ((i % 32) + 0.5) / 32,
    y: (Math.floor(i / 32) + 0.5) / 32,
    color: '#ffffff',
    d: 0.024,
  }));
  expect(suggestEyes(grid)).toEqual([]);
  const ctx = portrait('plain');
  expect(suggestEyes(eyeFrame(eyeEntry(ctx)))).toEqual([]);
  const pair = [0.33, 0.67].map((x) => ({ x, y: 0.43, rx: 0.055, ry: 0.036 }));
  const proposal = eyeProposal(ctx, pair, { color: '#3366ee', contrast: false });
  expect(new Set(proposal.scene.dots.map((d) => d.color))).toEqual(new Set(['#ffffff', '#3366ee']));
});

it('keeps unrendered sources, orientation and both copies when the budget is below the raw count', () => {
  const ctx = portrait('mask', { rotation: 15, flip: true, pair: true, x: -116, width: 191, limit: 1300 });
  const entry = eyeEntry(ctx),
    frame = eyeFrame(entry);
  const pair = [0.34, 0.66].map((x) => ({ x, y: 0.4, rx: 0.11, ry: 0.08 }));
  const colors = eyeSelection(frame, pair, defaultEyes);
  const q = eyeProposal(ctx, pair);
  expect(q.blocked).toBeFalsy();
  expect(q.note).toContain('spegelparet');
  expect(q.scene.dots).toEqual(ctx.scene.dots.map((d) => ({ ...d, color: colors.get(d.source) ?? d.color })));
  const base = entry.layer,
    result = q.p.layers[0];
  expect({ ...result, dots: base.dots }).toEqual(base);
  expect(result.dots!.filter((d, i) => d !== base.dots![i])).toHaveLength(colors.size);
  const all = (layer: Layer) => renderLayer({ ...layer, limit: 40000 }).local;
  expect(all(result).map(({ x, y, d, ss }) => [x, y, d, ss])).toEqual(
    all(base).map(({ x, y, d, ss }) => [x, y, d, ss])
  );
});

it('rejects bad or extra areas, unrelated selections, empty rings and unsafe colours', () => {
  const ctx = portrait();
  const pair = suggestEyes(eyeFrame(eyeEntry(ctx)));
  const [a, b] = pair;
  for (const bad of [
    [],
    [a],
    [...pair, b],
    [b, b],
    [a, { ...b, x: NaN }],
    [a, { ...b, ry: 1 }],
    [a, { ...b, x: 0, y: 0 }],
    [a, { ...b, rx: -1 }],
  ])
    expect(() => eyeProposal(ctx, bad)).toThrow();
  expect(() => eyeProposal(ctx, pair, { color: 'blue', contrast: true })).toThrow();
  expect(() => eyeProposal(ctx, pair, { color: '#FFFFFF', contrast: false })).toThrow(/redan/);
  expect(() => eyeProposal({ ...ctx, region: [] }, pair)).toThrow(/lasso/);
  expect(() => eyeProposal({ ...ctx, scene: portrait().scene }, pair)).toThrow(/ändrats/);
  for (const change of [{ locked: true }, { hidden: true }, { side: 'front' as const }])
    expect(() => eyeProposal(portrait('mask', change), pair)).toThrow();
  const p = createProject();
  expect(() => eyeEntry({ p, id: 'l1', scene: assemble(p) })).toThrow(/enskilda stenar/);
});

it('never bypasses the existing preflight on an already colliding or misplaced layer', () => {
  for (const change of [{ y: -100 }, { width: 110 }]) {
    const ctx = portrait('mask', change);
    const pair = suggestEyes(eyeFrame(eyeEntry(ctx)));
    expect(eyeProposal(ctx, pair).blocked).toMatch(/utanför|tätt/);
  }
});
