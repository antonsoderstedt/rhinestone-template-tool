import { expect, it } from 'vitest';
import { createProject } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { defaults } from '../app/studio3/crystal/free/brief';
import { sketch, proposeDrawing } from '../app/studio3/crystal/free/session';
import { append, resumeSketch, snapshot, type Journal } from '../app/studio3/crystal/journal';

it('resumes an exact, structured-cloned sketch without duplicating applied layers', async () => {
  const p = createProject();
  const source = { p, id: 'l1', scene: assemble(p) };
  const step = await sketch(
    {
      ctx: source,
      settings: defaults,
      engine: 'manual',
      prompt: 'Rita stjärnor på båda byxbenen',
      seed: 129,
    },
    new AbortController().signal
  );
  const first = proposeDrawing(source, step).q;
  const journey = { source, steps: [step] };
  const preview = snapshot(p, journey);
  expect('scene' in preview.source).toBe(false);
  const applied = snapshot(first.p, journey);
  const stored = append({ turns: [], preview }, { applied });
  expect(stored.preview).toBeUndefined();
  const next = structuredClone(stored);
  const current = structuredClone(first.p);
  const restored = resumeSketch(next.applied, current)!;
  expect(proposeDrawing(restored.source, restored.steps[0]).q.p).toEqual(first.p);
  expect(resumeSketch(next.applied, p)).toBeUndefined();
  expect(resumeSketch(structuredClone(preview), p)?.steps).toEqual(journey.steps);
  for (const props of [
    { sizes: 'SS6' },
    { sizes: ['SS500'] },
    { target: 'unknown' },
    { budget: 0 },
    { density: NaN },
    { width: -2 },
  ]) {
    const bad = structuredClone(preview);
    Object.assign(bad.steps[0].base.settings, props);
    expect(resumeSketch(bad, p)).toBeUndefined();
  }
  const badImage = structuredClone(preview);
  badImage.steps[0].base.art = { widthPx: 2, heightPx: 2, rgba: new Uint8ClampedArray(8) };
  expect(resumeSketch(badImage, p)).toBeUndefined();
  const badSide = structuredClone(preview);
  Object.assign(badSide.steps[0], { sourceSide: 'left' });
  expect(resumeSketch(badSide, p)).toBeUndefined();
  current.layers[0].locked = true;
  expect(resumeSketch(next.applied, current)).toBeUndefined();
  next.applied!.steps[0].base.drawing.parts.length = 0;
  expect(resumeSketch(next.applied, first.p)).toBeUndefined();
});
it('keeps prompts paired with answers and bounds history without mutating earlier turns', () => {
  const blank: Journal = { turns: [] };
  let updated = blank;
  for (let i = 0; i < 37; i++)
    updated = append(updated, { turn: { prompt: 'Fråga ' + i, answer: 'Svar ' + i } });
  expect(blank.turns).toEqual([]);
  expect(updated.turns).toHaveLength(32);
  expect(updated.turns[0]).toEqual({ prompt: 'Fråga 36', answer: 'Svar 36' });
  expect(updated.turns.at(-1)?.answer).toBe('Svar 5');
});
