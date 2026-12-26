import { expect, it, vi } from 'vitest';
import { petalDrawing, alignedVariation, needsContour } from '../app/studio3/crystal/free/original';
import { validateDrawing } from '../app/studio3/crystal/free/composeClient';
import { defaults } from '../app/studio3/crystal/free/brief';
import { createProject } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { proposeDrawing, sketch } from '../app/studio3/crystal/free/session';

it('keeps a subject explicit even when common decorations are requested', () => {
  expect(needsContour('Rita en svan med små stjärnor.')).toBe(true);
  expect(needsContour('En våg och stjärnor i en form av glitter')).toBe(false);
  expect(needsContour('Rita en ros med blad')).toBe(true);
});
it('generates custom petals entirely locally and asks the local model for coordinates for an original subject', async () => {
  const p = createProject();
  const ctx = { p, id: 'l1', scene: assemble(p) };
  const signal = new AbortController().signal;
  const options = {
    ctx,
    settings: defaults,
    seed: 106,
    prompt: 'Blommandala med 7 kronblad i rosa och guld. Högst 900 stenar.',
  };
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('location', { hostname: 'localhost' });
  try {
    const manual = await sketch({ ...options, engine: 'manual' }, signal);
    expect(fetch).not.toHaveBeenCalled();
    expect(manual.base.drawing.parts).toHaveLength(7);
    expect(proposeDrawing(ctx, manual).q.blocked).toBeFalsy();
    const drawing = {
      title: 'Skiss från modellen',
      palette: ['#ecf3ff'],
      parts: manual.base.drawing.parts.slice(0, 2),
    };
    fetch.mockResolvedValue(Response.json({ drawing }));
    const original = await sketch(
      { ...options, engine: 'local', prompt: 'En örn bland stjärnor i silver.' },
      signal
    );
    expect(JSON.parse(fetch.mock.calls[0][1].body).freehand).toBe(true);
    expect(original.base.drawing.parts).toEqual(drawing.parts);
  } finally {
    vi.unstubAllGlobals();
  }
});
it('varies the drawing without independently scattering its contours', () => {
  const d = petalDrawing('Blommandala med sex kronblad', 291, [], 0.8);
  expect(validateDrawing(d).parts).toHaveLength(6);
  expect(d).toEqual(petalDrawing('6 kronblad', 291, [], 0.8));
  expect(d).not.toEqual(petalDrawing('6 kronblad', 322, [], 0.8));
  expect(() => petalDrawing('11 kronblad', 1, [], 1)).toThrow();
  const p = createProject();
  for (let i = 0; i < 5; i++) {
    const parts = alignedVariation(d.parts, i);
    expect(parts).toHaveLength(6);
    if (i === 1) expect(parts[0].x + d.parts[0].x).toBeCloseTo(100);
    if (i === 2) expect(parts[0].points).toEqual(d.parts[0].points);
    const q = proposeDrawing(
      { p, id: 'l1', scene: assemble(p) },
      {
        base: { settings: defaults, manual: 'regular', drawing: { ...d, parts }, seed: 291 },
        label: 'Skiss',
        index: 0,
        engine: 'manual',
        idea: 'Blommandala',
      }
    ).q;
    expect(q.blocked).toBeFalsy();
    expect(q.count).toBeGreaterThan(0);
  }
});
