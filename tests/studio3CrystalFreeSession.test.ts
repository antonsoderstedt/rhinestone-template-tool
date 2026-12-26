import { expect, it, vi } from 'vitest';
import { assemble } from '../app/studio3/scene';
import { createProject } from '../app/studio3/project';
import { defaults } from '../app/studio3/crystal/free/brief';
import {
  sketch,
  proposeDrawing,
  lastDrawing,
  saveDrawing,
  record,
} from '../app/studio3/crystal/free/session';
const p = createProject(),
  ctx = { p, scene: assemble(p), id: 'l1' };
const input = {
  ctx,
  settings: defaults,
  engine: 'manual' as const,
  seed: 783,
  prompt: 'En slinga med fjärilar och stjärnor på båda byxbenen',
};
const signal = new AbortController().signal;
it('explains a missing placement before using any model, also for illustrations and two sides', async () => {
  const calls = vi.spyOn(globalThis, 'fetch').mockRejectedValue(Error('Unexpected model call'));
  try {
    for (const engine of ['manual', 'picture', 'local', 'curves'] as const) {
      const request = { ...input, engine, translate: true, prompt: 'En sol på bröstet' };
      await expect(sketch(request, signal)).rejects.toThrow(/Bröst.*Jeans.*byxbenen/i);
    }
    const top = { ...p, garment: { ...p.garment, model: 'hoodie', side: 'front' as const }, layers: [] };
    await expect(
      sketch(
        {
          ...input,
          engine: 'local',
          ctx: { p: top, scene: assemble(top), id: '' },
          prompt: 'En stjärna på fickan på båda sidor',
        },
        signal
      )
    ).rejects.toThrow(/Ficka.*baksidan/);
    expect(calls).not.toHaveBeenCalled();
  } finally {
    calls.mockRestore();
  }
});
it('keeps the original context for a five-step conversation and only resumes on the untouched project', async () => {
  const spy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(Error('No network'));
  try {
    let steps = [await sketch(input, signal)];
    let previous = proposeDrawing(ctx, steps[0]);
    const first = previous.q;
    for (const prompt of [
      'Gör den lite mer dramatisk längst ner.',
      'Ta bort fjärilarna och ersätt dem med små kors. Behåll resten.',
      'Gör högra benet lite mer asymmetriskt.',
      'Jag har bara 2 000 SS6-stenar hemma. Anpassa designen efter det.',
    ]) {
      const next = await sketch({ ...input, prompt, settings: previous.plan.settings, previous }, signal);
      steps = record(steps, next);
      previous = proposeDrawing(ctx, next);
      expect(previous.q.blocked).toBeFalsy();
      expect(previous.sheets).toBeGreaterThan(0);
    }
    expect(steps).toHaveLength(5);
    expect(previous.plan.settings).toMatchObject({
      asym: true,
      fade: 'up',
      sizes: ['SS6'],
      budget: 2000,
      total: true,
    });
    expect(previous.q.stats.total).toBeLessThanOrEqual(2000);
    for (const cap of [previous.q.stats.total, previous.q.stats.total + 1]) {
      const exact = await sketch(
        { ...input, previous, settings: previous.plan.settings, prompt: `Max ${cap} stenar totalt` },
        signal
      );
      expect(proposeDrawing(ctx, exact).q.positions).toEqual(previous.q.positions);
    }
    expect(previous.q.added.some((l) => l.name.includes('Kors'))).toBe(true);
    expect(previous.q.p.layers.length).toBe(first.p.layers.length);
    expect(previous.q.p.layers.slice(0, p.layers.length)).toEqual(p.layers);
    saveDrawing(previous.q.p, { source: ctx, steps });
    expect(lastDrawing(previous.q.p)?.source).toBe(ctx);
    expect(lastDrawing({ ...previous.q.p })).toBeUndefined();
    expect(spy).not.toHaveBeenCalled();
  } finally {
    spy.mockRestore();
  }
});
it('can stop before a model call and uses explicit style colours locally', async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(sketch({ ...input, engine: 'local' }, controller.signal)).rejects.toThrow();
  const step = await sketch({ ...input, taste: { words: 'pastell', palette: ['#cceeff'] } }, signal);
  expect(step.base.drawing.palette).toEqual(['#cceeff']);
  expect(record([step], { ...step, index: 3 }, true)).toHaveLength(1);
});

it('preserves the exact stones outside a replacement, even under a budget', async () => {
  const original = await sketch(input, signal);
  const previous = proposeDrawing(ctx, original);
  const edited = await sketch(
    {
      ...input,
      previous,
      settings: previous.plan.settings,
      prompt: 'Ta bort fjärilarna och ersätt dem med små kors. Behåll resten.',
    },
    signal
  );
  const q = proposeDrawing(ctx, edited).q;
  for (const l of previous.q.added.filter((l) => !l.name.startsWith('Fjäril'))) {
    const current = q.added.find((v) => v.name === l.name)!;
    expect([current.x, current.y, current.dots]).toEqual([l.x, l.y, l.dots]);
  }
});
it('keeps the same lasso after a garment noun and a fresh composition, resumes on accepted side', async () => {
  const trace = [
    { x: -130, y: 560 },
    { x: -90, y: 560 },
    { x: -90, y: 620 },
    { x: -130, y: 620 },
  ];
  const settings = { ...defaults, target: 'lasso' as const };
  const start = await sketch({ ...input, trace, settings, prompt: 'Glitter på byxbenet' }, signal);
  const previous = proposeDrawing(ctx, start);
  expect(previous.q.stats.zones).toEqual(['Bak · Inringad yta']);
  const next = await sketch(
    { ...input, settings, prompt: 'Ett heltäckande mönster', previous, fresh: true },
    signal
  );
  expect(next.base.trace).toEqual(trace);
  expect(next.base.settings.target).toBe('lasso');
  const front = await sketch({ ...input, settings: { ...defaults, side: 'front' } }, signal);
  const active = proposeDrawing(ctx, front);
  saveDrawing(active.q.p, { source: ctx, steps: [front] });
  expect(lastDrawing(active.q.p)?.source.p.garment.side).toBe('front');
});
it('keeps all positions exactly when an inventory limit already fits the design', async () => {
  const previous = proposeDrawing(ctx, await sketch(input, signal));
  const next = await sketch(
    { ...input, previous, settings: previous.plan.settings, prompt: 'Jag har 4 000 stenar hemma.' },
    signal
  );
  const q = proposeDrawing(ctx, next).q;
  expect(next.base.settings).toMatchObject({ budget: 4000, total: true });
  expect(q.positions).toEqual(previous.q.positions);
});
it('combines stock and percentage constraints, also with the SS size beside the limit', async () => {
  const previous = proposeDrawing(
    ctx,
    await sketch({ ...input, prompt: 'Heltäckande glitter. Högst 850 stenar totalt.' }, signal)
  );
  expect(previous.q.stats.total).toBeLessThanOrEqual(850);
  const capped = await sketch(
    {
      ...input,
      previous,
      settings: previous.plan.settings,
      prompt: '20 % färre stenar men högst 650 stenar totalt',
    },
    signal
  );
  expect(capped.base.settings).toMatchObject({ budget: 650, total: true });
  expect(proposeDrawing(ctx, capped).q.stats.total).toBeLessThanOrEqual(650);
  const extra = await sketch({ ...input, prompt: 'Heltäckande glitter med max 500 nya SS6-stenar.' }, signal);
  expect(proposeDrawing(ctx, extra).q.count).toBeLessThanOrEqual(500);
  const stock = await sketch(
    { ...input, prompt: 'Heltäckande glitter. Jag har bara 500 SS6 i lager.' },
    signal
  );
  expect(proposeDrawing(ctx, stock).q.stats.total).toBeLessThanOrEqual(500);
});
it('recolors the right leg in place without dropping the left, then resets both', async () => {
  const previous = proposeDrawing(
    ctx,
    await sketch({ ...input, prompt: 'En stjärna på båda byxbenen' }, signal)
  );
  const next = proposeDrawing(
    ctx,
    await sketch(
      {
        ...input,
        previous,
        settings: previous.plan.settings,
        prompt: 'Gör bara högra benet rosa. Behåll resten.',
      },
      signal
    )
  );
  expect(next.q.positions).toHaveLength(2);
  expect(next.q.positions?.find((v) => !v.right)).toEqual(previous.q.positions?.find((v) => !v.right));
  expect(next.q.positions?.find((v) => v.right)?.dots).toEqual(
    previous.q.positions?.find((v) => v.right)?.dots.map((d) => ({ ...d, color: '#f395c8' }))
  );
  const both = await sketch(
    { ...input, previous: next, settings: next.plan.settings, prompt: 'Gör hela motivet blått.' },
    signal
  );
  expect(
    proposeDrawing(ctx, both).q.positions?.every((v) => v.dots.every((d) => d.color === '#609bf9'))
  ).toBe(true);
});
it('requests coordinates for new marks in pen-only mode, including follow-ups', async () => {
  vi.stubGlobal('location', { hostname: 'localhost' });
  const draw = vi.fn().mockImplementation(() =>
    Response.json({
      drawing: {
        title: 'Fritt',
        palette: ['#ecf3ff'],
        parts: [
          {
            kind: 'path',
            x: 50,
            y: 50,
            w: 65,
            h: 90,
            turns: 3,
            count: 1,
            tilt: 0,
            fill: 'outline',
            ink: 0,
            points: [
              [10, 5],
              [75, 50],
              [10, 95],
            ],
          },
        ],
      },
    })
  );
  vi.stubGlobal('fetch', draw);
  try {
    const previous = proposeDrawing(
      ctx,
      await sketch({ ...input, engine: 'curves', prompt: 'Rita en kurva på båda byxbenen' }, signal)
    );
    const edit = await sketch(
      {
        ...input,
        engine: 'curves',
        previous,
        settings: previous.plan.settings,
        prompt: 'Lägg till en liten stjärna.',
      },
      signal
    );
    expect(draw).toHaveBeenCalledTimes(2);
    expect(JSON.parse(draw.mock.calls[1][1].body).freehand).toBe(true);
    expect(edit.base.drawing.parts).toHaveLength(2);
    expect(edit.base.drawing.parts.every((part) => part.kind === 'path' && part.points)).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each(['legs', 'sketch', 'lasso', 'both'] as const)(
  'bevarar ursprunglig skissyta och stenpositioner i %s efter godkännande på motsatt sida',
  async (mode) => {
    const plain = { ...p, layers: [] };
    const source = { p: plain, scene: assemble(plain), id: '' };
    const line = [
      { x: -130, y: 560 },
      { x: -90, y: 560 },
      { x: -90, y: 620 },
      { x: -130, y: 620 },
    ];
    const request = {
      ...input,
      ctx: source,
      seed: 1,
      prompt: 'En svart slinga på båda byxbenen',
    };
    const first = await sketch(
      {
        ...request,
        settings: {
          ...defaults,
          target: mode === 'both' ? 'legs' : mode,
          side: mode === 'both' ? 'both' : 'current',
          budget: mode === 'both' ? 421 : defaults.budget,
        },
        trace: mode === 'lasso' || mode === 'sketch' ? line : undefined,
      },
      signal
    );
    const previous = proposeDrawing(source, first);
    const next = await sketch(
      {
        ...request,
        previous,
        prompt: '',
        settings: { ...defaults, target: 'legs', side: 'front' },
      },
      signal
    );
    const accepted = proposeDrawing(source, next);
    expect(accepted.q.p.garment.side).toBe('front');
    saveDrawing(accepted.q.p, { source, steps: [first, next] });
    const saved = lastDrawing(accepted.q.p)!;
    expect(saved.source.p.garment.side).toBe('front');
    const old = proposeDrawing(saved.source, saved.steps[0]);
    expect(old.q.p.garment.side).toBe('back');
    expect(old.q.p.layers).toEqual(previous.q.p.layers);
    expect(old.q.stats).toEqual(previous.q.stats);
    const update = await sketch(
      {
        ...request,
        ctx: saved.source,
        previous: old,
        prompt: '',
        settings: old.plan.settings,
      },
      signal
    );
    expect(proposeDrawing(saved.source, update).q.p.layers).toEqual(previous.q.p.layers);
    expect(source.p.garment.side).toBe('back');
    expect(first.sourceSide).toBeUndefined();
  }
);
