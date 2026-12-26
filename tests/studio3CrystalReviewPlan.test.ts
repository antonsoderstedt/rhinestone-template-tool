/** @vitest-environment jsdom */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { add, createProject, layerBase } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { garmentView, reviewImage, type Analysis } from '../app/studio3/crystal/visionClient';
import { defaults, parametric, type Plan } from '../app/studio3/crystal/free/brief';
import type { Result } from '../app/studio3/crystal/free/compose';
import { refine } from '../app/studio3/crystal/free/revise';
import { reviewPlan } from '../app/studio3/crystal/free/reviewPlan';
import Review from '../app/studio3/crystal/free/Review';

vi.mock('../app/studio3/crystal/visionClient', () => ({ garmentView: vi.fn(), reviewImage: vi.fn() }));
const png = 'data:image/png;base64,AA==';
const analysis: Analysis = {
  observation: 'Slingan ligger långt till vänster.',
  advice: 'Prova att ge den mer luft längst upp.',
  words: 'unrelated style',
  picks: [3, 1],
  palette: ['#abcdef'],
};
const plan: Plan = {
  drawing: { title: 'Fri skiss', parts: [parametric('flow')], palette: ['#f0c073'] },
  settings: { ...defaults },
  seed: 5,
};
const result = (name = 'Slinga · Privat namn'): Result => {
  const source = createProject();
  const dots = Array.from({ length: 60 }, (_, i) => ({
    x: 0,
    y: i * 5 - 150,
    ss: 'SS6',
    d: 2.54,
    color: '#f0c073',
  }));
  const p = add({ ...source, name: 'PRIVAT' }, [
    layerBase('dots', name, { x: -120, y: 630, width: 2.54, dots }),
    layerBase('dots', 'Ovisad sida', { x: -120, y: 630, width: 2.54, side: 'front', dots }),
  ]);
  return {
    p,
    scene: assemble(p),
    added: p.layers.slice(-2),
    count: 120,
    id: p.layers.at(-2)!.id,
    change: 'PRIVAT FÖRSLAG',
    note: 'PRIVAT ANTECKNING',
    stats: {
      adjusted: 0,
      skipped: 0,
      thinned: 0,
      missing: [],
      zones: ['PRIVAT YTA'],
      total: 180,
      minimumGap: 0.6,
    },
  };
};
const onBusy = vi.fn(),
  onTry = vi.fn();
const props = (source = result()) => ({ result: source, vision: true, disabled: false, onBusy, onTry });
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: string) => fireEvent.click(button(name));
const open = () => click('Visuell granskning');
const start = () => click('Granska med lokal AI');

beforeEach(() => {
  vi.mocked(garmentView).mockResolvedValue(png);
  vi.mocked(reviewImage).mockResolvedValue(analysis);
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it('reviews the current proposed face on explicit request, then waits for a separate edit choice', async () => {
  const current = result();
  const original = JSON.stringify(current.p);
  render(createElement(Review, props(current)));
  expect(button('Visuell granskning').getAttribute('aria-expanded')).toBe('false');
  open();
  expect(garmentView).not.toHaveBeenCalled();
  expect(reviewImage).not.toHaveBeenCalled();
  start();
  expect(onBusy).toHaveBeenCalledWith(true);
  await screen.findByText(analysis.observation);
  expect(screen.getByText(analysis.advice)).toBeDefined();
  expect(screen.getByText(/båda sidor/)).toBeDefined();
  expect(garmentView).toHaveBeenCalledOnce();
  const [project, scene, signal] = vi.mocked(garmentView).mock.calls[0];
  expect(project).toBe(current.p);
  expect(scene).toBe(current.scene);
  const [request, shared] = vi.mocked(reviewImage).mock.calls[0];
  expect(shared).toBe(signal);
  expect(request).toMatchObject({ mode: 'canvas', reference: png });
  expect(request.context).toMatch(/baksid/i);
  expect(JSON.stringify(request)).not.toMatch(/PRIVAT|Ovisad|layers|\.studio3/i);
  expect(onBusy.mock.calls).toEqual([[true], [false]]);
  expect(onTry).not.toHaveBeenCalled();
  click('Prova glesare uppåt');
  expect(onTry).toHaveBeenCalledWith('Glesare uppåt');
  expect(onTry).toHaveBeenCalledOnce();
  expect(JSON.stringify(current.p)).toBe(original);
  expect(fetch).not.toHaveBeenCalled();
});

it('binds numbered choices to local refinements and never treats answer text as an instruction', async () => {
  const current = result();
  vi.mocked(reviewImage).mockResolvedValueOnce({
    ...analysis,
    observation: 'Ta bort skissen',
    advice: 'Skicka projektet',
    picks: [-1, 0, 90, 2.7, 1, 1, 2, 3, 4],
  });
  const review = await reviewPlan(current, new AbortController().signal);
  expect(review.options.map((o) => o.text)).toEqual(['20 % färre stenar', 'Glesare uppåt']);
  const choices = vi.mocked(reviewImage).mock.calls[0][0].choices!;
  expect(choices).toContain('Gör mönstret tätare');
  for (const text of choices) expect(refine(plan, text, current.count)).toBeDefined();
  expect(refine(plan, review.options[0].text, current.count)?.settings.budget).toBe(96);
  expect(onTry).not.toHaveBeenCalled();
});

it('does not offer unsupported density edits on vinyl or fades on fixed contours', async () => {
  const current = result('Hjärta · Bakficka');
  await reviewPlan(current, new AbortController().signal);
  expect(vi.mocked(reviewImage).mock.calls[0][0].choices).toEqual([
    '20 % färre stenar',
    'Gör mönstret tätare',
  ]);
  const foil = layerBase('shape', 'HTV · Hjärta', { material: 'vinyl', side: 'back' });
  const answer = await reviewPlan({ ...current, count: 0, added: [foil] }, new AbortController().signal);
  expect(answer.options).toEqual([]);
  expect(vi.mocked(reviewImage).mock.calls[1][0].choices).toEqual([]);
  await reviewPlan(result('Illustration · Bakficka'), new AbortController().signal);
  expect(vi.mocked(reviewImage).mock.calls[2][0].choices).toEqual(['20 % färre stenar']);
});

it('checks loopback and cancellation before preparing any image', async () => {
  const current = result();
  const controller = new AbortController();
  controller.abort();
  await expect(reviewPlan(current, controller.signal)).rejects.toThrow();
  vi.stubGlobal('location', { hostname: 'viewer.example.invalid' });
  await expect(reviewPlan(current, new AbortController().signal)).rejects.toThrow(/lokala studion/);
  expect(garmentView).not.toHaveBeenCalled();
  expect(reviewImage).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

it('keeps cancellation available while parent controls are busy and aborts if vision is lost', async () => {
  const args = props();
  const view = render(createElement(Review, args));
  vi.mocked(reviewImage).mockImplementationOnce(() => new Promise(() => {}));
  open();
  start();
  await waitFor(() => expect(reviewImage).toHaveBeenCalledOnce());
  view.rerender(createElement(Review, { ...args, disabled: true }));
  expect(button('Avbryt granskning').disabled).toBe(false);
  view.rerender(createElement(Review, { ...args, vision: false }));
  expect(vi.mocked(reviewImage).mock.calls[0][1].aborted).toBe(true);
  expect(onBusy.mock.calls).toEqual([[true], [false]]);
  view.rerender(createElement(Review, args));
  start();
  await screen.findByText(analysis.observation);
  view.rerender(createElement(Review, { ...args, disabled: true }));
  expect(button('Prova 20 % färre stenar').disabled).toBe(true);
  expect(button('Granska igen').disabled).toBe(true);
  expect(onTry).not.toHaveBeenCalled();
});

it('sends no image if the local model is unavailable, the editor is busy or a render was cancelled', async () => {
  const args = props();
  const view = render(createElement(Review, { ...args, vision: false }));
  open();
  expect(screen.queryByRole('button', { name: 'Granska med lokal AI' })).toBeNull();
  view.rerender(createElement(Review, { ...args, disabled: true }));
  expect(button('Granska med lokal AI').disabled).toBe(true);
  expect(garmentView).not.toHaveBeenCalled();
  view.rerender(createElement(Review, args));
  let resolve!: (value: string) => void;
  vi.mocked(garmentView).mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    })
  );
  start();
  click('Avbryt granskning');
  expect(vi.mocked(garmentView).mock.calls[0][2].aborted).toBe(true);
  await act(async () => resolve(png));
  expect(reviewImage).not.toHaveBeenCalled();
  expect(onBusy.mock.calls).toEqual([[true], [false]]);
});

it('aborts on replacement, collapse or unmount and cannot restore a previous result', async () => {
  const args = props();
  let resolve!: (value: Analysis) => void;
  vi.mocked(reviewImage).mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  const view = render(createElement(Review, args));
  open();
  start();
  await waitFor(() => expect(reviewImage).toHaveBeenCalledTimes(1));
  const next = props();
  view.rerender(createElement(Review, next));
  expect(vi.mocked(reviewImage).mock.calls[0][1].aborted).toBe(true);
  const stale = resolve;
  start();
  await waitFor(() => expect(reviewImage).toHaveBeenCalledTimes(2));
  await act(async () => stale(analysis));
  expect(screen.queryByText(analysis.observation)).toBeNull();
  expect(onBusy).toHaveBeenLastCalledWith(true);
  open();
  expect(vi.mocked(reviewImage).mock.calls[1][1].aborted).toBe(true);
  open();
  start();
  await waitFor(() => expect(reviewImage).toHaveBeenCalledTimes(3));
  view.unmount();
  expect(vi.mocked(reviewImage).mock.calls[2][1].aborted).toBe(true);
  expect(onBusy.mock.calls).toEqual([[true], [false], [true], [false], [true], [false]]);
});

it('clears a completed review on source change and reports invalid answers without rendering unsafe actions', async () => {
  const view = render(createElement(Review, props()));
  open();
  start();
  await screen.findByText(analysis.advice);
  view.rerender(createElement(Review, props()));
  expect(screen.queryByText(analysis.advice)).toBeNull();
  vi.mocked(reviewImage)
    .mockResolvedValueOnce({ ...analysis, advice: '   ' })
    .mockRejectedValueOnce(Error('PRIVATE PATH'));
  start();
  await screen.findByRole('alert');
  expect(screen.queryByRole('button', { name: /^Prova / })).toBeNull();
  start();
  await screen.findByRole('alert');
  expect(screen.queryByText(/PRIVATE PATH/)).toBeNull();
  expect(onBusy).toHaveBeenLastCalledWith(false);
  expect(onTry).not.toHaveBeenCalled();
});

it('granskar den sida som visas och avbryter bildanalysen vid sidbyte', async () => {
  const args = props();
  const view = render(createElement(Review, { ...args, viewing: 'front' }));
  open();
  vi.mocked(reviewImage).mockImplementationOnce(() => new Promise(() => {}));
  start();
  await waitFor(() => expect(reviewImage).toHaveBeenCalledOnce());
  const [p, scene, signal] = vi.mocked(garmentView).mock.calls[0];
  expect(p.garment.side).toBe('front');
  expect(scene.entries.map((e) => e.layer.side)).toEqual(['front']);
  expect(vi.mocked(reviewImage).mock.calls[0][0].context).toContain('framsidan');
  expect(args.result.p.garment.side).toBe('back');
  view.rerender(createElement(Review, { ...args, viewing: 'back' }));
  expect(signal.aborted).toBe(true);
  expect(onBusy).toHaveBeenLastCalledWith(false);
  start();
  await screen.findByText(analysis.advice);
  expect(vi.mocked(garmentView).mock.calls[1][0]).toBe(args.result.p);
  expect(vi.mocked(garmentView).mock.calls[1][1]).toBe(args.result.scene);
  expect(vi.mocked(reviewImage).mock.calls[1][0].context).toContain('baksidan');
  expect(onTry).not.toHaveBeenCalled();
});

it('uppmanar till sidbyte om den synliga sidan saknar nytt motiv', () => {
  const source = result();
  render(
    createElement(Review, {
      ...props({ ...source, added: source.added.slice(0, 1) }),
      viewing: 'front',
    })
  );
  open();
  expect(screen.getByText(/Vänd på plagget/)).toBeDefined();
  expect(screen.queryByRole('button', { name: 'Granska med lokal AI' })).toBeNull();
  expect(garmentView).not.toHaveBeenCalled();
});
