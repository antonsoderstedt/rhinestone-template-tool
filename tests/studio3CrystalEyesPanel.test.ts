/** @vitest-environment jsdom */
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import EyeStudio from '../app/studio3/crystal/EyeStudio';
import type { EyeArea, EyeLocator } from '../app/studio3/crystal/eyes';
import { createProject, layerBase, type Project } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';

const pair = [0.35, 0.65].map((x) => ({ x, y: 0.41, rx: 0.075, ry: 0.048 }));
function context() {
  // Few dots with no automatic suggestion. The frame is fixed by four corners.
  const points = [
    [-45, -45],
    [-45, 45],
    [45, -45],
    [45, 45],
  ];
  for (const x of [-14, 14]) points.push([x, -9], [x - 4, -10], [x + 4, -10], [x, -5]);
  const p: Project = {
    ...createProject(),
    garment: { model: 'boxy', size: 'L', tone: '#111222', side: 'back' },
    layers: [
      layerBase('dots', 'Mask', {
        id: 'l2',
        y: 300,
        width: 92.54,
        dots: points.map(([x, y]) => ({ x, y, ss: 'SS6', d: 2.54, color: '#ffffff' })),
      }),
    ],
  };
  return { p, scene: assemble(p), id: 'l2' };
}
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const preview = () => button(/Visa på plagget/);
const stage = () => button('Placera ögon i stenmotivet');
const png = 'data:image/png;base64,AA==';
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    fillRect() {},
    beginPath() {},
    fill() {},
    arc() {},
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (this: HTMLCanvasElement) {
    expect([this.width, this.height]).toEqual([512, 512]);
    return png;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('marks two eyes offline with the keyboard and clears stale previews on scope or colour changes', () => {
  const ctx = context(),
    onPreview = vi.fn(),
    onEdit = vi.fn(),
    onClose = vi.fn();
  render(createElement(EyeStudio, { ctx, onPreview, onClose, onEdit }));
  expect(screen.queryByText('Hitta med lokal AI')).toBeNull();
  expect(preview().disabled).toBe(true);
  const surface = stage();
  const nudge = (key: string, steps: number) => {
    for (let i = 0; i < steps; i++) fireEvent.keyDown(surface, { key, shiftKey: true });
  };
  nudge('ArrowLeft', 5);
  nudge('ArrowUp', 3);
  fireEvent.click(surface, { detail: 0 });
  expect(preview().disabled).toBe(true);
  nudge('ArrowRight', 10);
  fireEvent.click(surface, { detail: 0 });
  expect(preview().disabled).toBe(false);
  expect(onPreview).not.toHaveBeenCalled();
  fireEvent.click(preview());
  expect(onPreview).toHaveBeenCalledOnce();
  onEdit.mockClear();
  fireEvent.click(button('Närbild'));
  expect(screen.getByRole('img', { name: /Ögonen i närbild/ })).toBeTruthy();
  expect(onEdit).not.toHaveBeenCalled();
  fireEvent.click(button('Guld'));
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.change(screen.getByRole('slider', { name: 'Bredd' }), { target: { value: 0.1 } });
  fireEvent.keyDown(surface, { key: 'ArrowDown' });
  expect(onEdit).toHaveBeenCalledTimes(4);
  fireEvent.click(preview());
  expect(onPreview).toHaveBeenCalledTimes(2);
  expect(onPreview.mock.calls[1][0].scene.dots[4].color).toBe('#f8ce77');
  expect(ctx.scene.dots[4].color).toBe('#ffffff');
  fireEvent.click(button('Markera själv'));
  expect(preview().disabled).toBe(true);
  expect(onEdit).toHaveBeenCalledTimes(5);
  expect(HTMLCanvasElement.prototype.toDataURL).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
});

it('sends just the unmarked square on request, accepts a pair and keeps it when the next answer is invalid', async () => {
  const locate = vi
    .fn<EyeLocator>()
    .mockResolvedValueOnce(pair)
    .mockResolvedValueOnce([...pair, pair[0]]);
  const onPreview = vi.fn();
  render(createElement(EyeStudio, { ctx: context(), onPreview, onClose: vi.fn(), locate, color: '#007755' }));
  expect(locate).not.toHaveBeenCalled();
  fireEvent.click(button('Hitta med lokal AI'));
  await screen.findByText(/Förslag från lokal AI/);
  expect(locate).toHaveBeenCalledWith(png, expect.any(AbortSignal));
  expect(HTMLCanvasElement.prototype.toDataURL).toHaveBeenCalledWith('image/png');
  expect(preview().disabled).toBe(false);
  fireEvent.click(button('Hitta med lokal AI'));
  await screen.findByText(/inget användbart ögonpar/);
  expect(onPreview).not.toHaveBeenCalled();
  fireEvent.click(preview());
  expect(onPreview.mock.calls[0][0].scene.dots[4].color).toBe('#007755');
});

it('ignores late results after cancellation or a change of source, even if the layer id is reused', async () => {
  let finish!: (pair: EyeArea[]) => void;
  const locate = vi.fn<EyeLocator>(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  const props = { ctx: context(), onPreview: vi.fn(), onClose: vi.fn(), locate };
  const { rerender } = render(createElement(EyeStudio, props));
  fireEvent.click(button('Hitta med lokal AI'));
  fireEvent.click(button('Avbryt sökning'));
  expect(locate.mock.calls[0][1].aborted).toBe(true);
  await act(async () => finish(pair));
  expect(preview().disabled).toBe(true);
  fireEvent.click(button('Hitta med lokal AI'));
  rerender(createElement(EyeStudio, { ...props, ctx: context() }));
  expect(locate.mock.calls[1][1].aborted).toBe(true);
  await act(async () => finish(pair));
  expect(screen.getByRole('alert').textContent).toContain('ändrats');
  expect(props.onPreview).not.toHaveBeenCalled();
  fireEvent.click(button('Tillbaka till Crystal'));
  expect(props.onClose).toHaveBeenCalledOnce();
});
