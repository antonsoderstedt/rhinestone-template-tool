import { expect, it } from 'vitest';
import { createProject } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { defaults, parametric } from '../app/studio3/crystal/free/brief';
import { proposeDrawing, type Step } from '../app/studio3/crystal/free/session';
import { checkSketch } from '../app/studio3/crystal/free/checkSketch';

const project = createProject();
function make(tone: string, budget = 1800) {
  const p = { ...project, garment: { ...project.garment, tone } };
  const ctx = { p, scene: assemble(p), id: '' };
  const step: Step = {
    engine: 'manual',
    index: 2,
    idea: 'Svart och guld på båda benen',
    label: 'Exempel',
    base: {
      drawing: {
        title: 'Testbild',
        palette: ['#171726', '#ffda65'],
        parts: [parametric('flow'), parametric('star', 1)],
      },
      accents: { right: { flow: '#292b2b' } },
      seed: 2455,
      settings: { ...defaults, target: 'legs', side: 'both', budget },
    },
  };
  const preview = proposeDrawing(ctx, step);
  return { ctx, step, preview };
}
it('offers a reversible contrast pass only for weak added stones on both faces, retaining the variant', () => {
  const { ctx, step, preview } = make('#171726');
  const snapshot = JSON.stringify(preview);
  const { colour, faint } = checkSketch(preview);
  expect(faint).toBeGreaterThan(0);
  expect(faint).toBeLessThan(preview.q.count);
  expect(colour?.index).toBe(step.index);
  expect(colour?.base.drawing.palette[1]).toBe('#ffda65');
  expect(colour?.base.accents?.right?.flow).not.toBe('#292b2b');
  const second = proposeDrawing(ctx, colour!);
  expect(checkSketch(second).faint).toBe(0);
  expect(second.q.blocked).toBeFalsy();
  expect(second.q.stats).toEqual(preview.q.stats);
  expect(second.q.p.layers.slice(0, ctx.p.layers.length)).toEqual(ctx.p.layers);
  const positions = (p: typeof preview) =>
    p.q.added.map((l) => [l.side, l.x, l.y, l.dots?.map((d) => [d.x, d.y, d.d, d.ss])]);
  expect(positions(second)).toEqual(positions(preview));
  expect(JSON.stringify(preview)).toBe(snapshot);
});
it('darkens weak tones on light fabric while ignoring a custom photo and protected layers', () => {
  const { ctx, preview } = make('#f6e094');
  const { colour } = checkSketch(preview);
  expect(colour?.base.drawing.palette[0]).toBe('#171726');
  expect(colour?.base.drawing.palette[1]).not.toBe('#ffda65');
  expect(checkSketch(proposeDrawing(ctx, colour!)).faint).toBe(0);
  const { q } = preview;
  const photo = { ...q.p, garment: { ...q.p.garment, photo: 'private' } };
  expect(checkSketch({ ...preview, q: { ...q, p: photo } }).colour).toBeUndefined();
  const locked = q.added.map((l) => ({ ...l, locked: true }));
  expect(checkSketch({ ...preview, q: { ...q, added: locked } }).colour).toBeUndefined();
});
it('replans heavy thinning within the requested cap without raising it or removing guards', () => {
  const { ctx, step, preview } = make('#21212c', 96);
  const check = checkSketch(preview);
  expect(preview.q.stats.thinned).toBeGreaterThan(0);
  expect(check.spacing?.base.settings.density).toBeLessThan(step.base.settings.density);
  const adjusted = proposeDrawing(ctx, check.spacing!);
  expect(adjusted.q.stats.thinned).toBeLessThan(preview.q.stats.thinned);
  expect(adjusted.q.count).toBeLessThanOrEqual(96);
  expect(adjusted.plan.settings.budget).toBe(96);
  expect(adjusted.plan.settings.protect).toBe(true);
  expect(adjusted.q.blocked).toBeFalsy();
  expect(
    checkSketch({ ...preview, q: { ...preview.q, blocked: 'Fel på skärarket' } }).spacing
  ).toBeUndefined();
});
