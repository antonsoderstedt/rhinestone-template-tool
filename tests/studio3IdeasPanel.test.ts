/** @vitest-environment jsdom */
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import IdeasPanel from '../app/studio3/ideas/IdeasPanel';
import { generate, upload } from '../app/studio3/ideas/pictures';

vi.mock('../app/studio3/ideas/pictures', () => ({ generate: vi.fn(), upload: vi.fn() }));
const pic = {
  name: 'Mitt motiv',
  preview: 'data:image/png;base64,AAAA',
  reference: 'data:image/png;base64,BBBB',
  image: { widthPx: 32, heightPx: 48, rgba: new Uint8ClampedArray(32 * 48 * 4).fill(255) },
};
for (let i = 0; i < 768; i++) pic.image.rgba.fill(0, 4 * i, 4 * i + 3);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const type = (text: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
const status = vi.fn();
beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k),
    setItem: (k: string, v: string) => data.set(k, v),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal(
    'fetch',
    status.mockResolvedValue({ ok: true, json: async () => ({ image: true, text: false }) }),
  );
  vi.mocked(upload).mockResolvedValue(pic);
  vi.mocked(generate).mockResolvedValue({ ...pic, name: 'Ny bild' });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it('keeps generated layers as proposals until explicitly inserted or replaced', async () => {
  const apply = vi.fn();
  render(createElement(IdeasPanel, { mode: 'ideas', selected: 'Stjärna 1', onApply: apply }));
  click('Två fjärilar på bakfickorna');
  click('Skapa strassförslag');
  await screen.findByText('Spegelpar');
  expect(apply).not.toHaveBeenCalled();
  click('Variant 2');
  click('Lägg till på plagget');
  expect(apply.mock.calls[0][0][0].placement).toBe('pair');
  click('Byt stjärnor mot hjärtan');
  expect(screen.queryByText('Spegelpar')).toBeNull();
  click('Skapa strassförslag');
  await screen.findByText('Ersätt Stjärna 1');
  click('Ersätt Stjärna 1');
  expect(apply.mock.calls[1][1]).toBe('replace');
  expect(apply.mock.calls[1][0][0].recipe.kind).toBe('heart');
  expect(status).toHaveBeenCalledTimes(1);
});
it('guides unknown subjects to image generation and cancels stale results', async () => {
  render(createElement(IdeasPanel, { mode: 'ideas', onApply: vi.fn() }));
  type('En ballonghund med vingar');
  click('Skapa strassförslag');
  await screen.findByRole('alert');
  click('Öppna idén i Fri AI-bild');
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('En ballonghund med vingar');
  vi.mocked(generate).mockImplementationOnce(() => new Promise(() => {}));
  click('Skapa AI-bild och strassförslag');
  expect(vi.mocked(generate).mock.calls[0][0].aborted).toBe(false);
  type('En ny idé');
  expect(vi.mocked(generate).mock.calls[0][0].aborted).toBe(true);
  expect(screen.queryByText('Lägg till på plagget')).toBeNull();
});
it('keeps the original available for local conversion and as a reference', async () => {
  const apply = vi.fn();
  render(createElement(IdeasPanel, { mode: 'ideas', initialMode: 'reference', onApply: apply }));
  const file = new File(['IMAGE'], 'motiv.jpg', { type: 'image/jpeg' });
  fireEvent.change(screen.getByLabelText('Välj bild'), { target: { files: [file] } });
  await screen.findByText('Din bild');
  click('Gör om min bild till strass');
  await screen.findByText('Strassförslag');
  expect(generate).not.toHaveBeenCalled();
  click('Kontur');
  click('Lägg till på plagget');
  expect(apply.mock.calls[0][0][0].dots.length).toBeGreaterThan(0);
  click('Skapa en ny bild med min som inspiration');
  type('Draw stars');
  fireEvent.change(screen.getByLabelText('Hur mycket ska AI:n ändra?'), { target: { value: '80' } });
  click('Skapa ny AI-bild från min bild');
  await screen.findByText('Ny AI-bild');
  expect(generate).toHaveBeenCalledWith(expect.anything(), 'Draw stars', 'stencil', 80, pic);
  click('Ta bort bild');
  expect(screen.queryByText('Ny AI-bild')).toBeNull();
});
it('keeps library favorites across visits without sending searches', async () => {
  const props = { mode: 'library' as const, onApply: vi.fn() };
  const first = render(createElement(IdeasPanel, props));
  await waitFor(() => expect(screen.queryByText('Läser lokala mallar…')).toBeNull());
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'fjaril' } });
  click('Favorit · Fjäril');
  first.unmount();
  render(createElement(IdeasPanel, props));
  await waitFor(() => expect(screen.queryByText('Läser lokala mallar…')).toBeNull());
  click('Favoriter');
  expect(screen.getByText('1 motiv')).toBeTruthy();
  expect(status.mock.calls.some(([url]) => url.includes('fjaril'))).toBe(false);
});

it('responds to the editor menu without discarding uploaded art or typing', async () => {
  const props = { mode: 'ideas' as const, onApply: vi.fn() };
  const panel = render(createElement(IdeasPanel, { ...props, menuRequest: { mode: 'image', version: 1 } }));
  type('Min egen idé');
  fireEvent.change(screen.getByLabelText('Välj bild'), {
    target: { files: [new File(['...'], 'pic.png', { type: 'image/png' })] },
  });
  await screen.findByText('Din referens');
  panel.rerender(createElement(IdeasPanel, { ...props, menuRequest: { mode: 'reference', version: 2 } }));
  await screen.findByText('Din bild');
  panel.rerender(createElement(IdeasPanel, { ...props, menuRequest: { mode: 'image', version: 3 } }));
  await screen.findByText('Din referens');
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Min egen idé');
});
it('prefers existing dots and sends their positions to a single editable layer only after approval', async () => {
  const apply = vi.fn();
  const pattern = {
    widthPx: 144,
    heightPx: 85,
    diameter: 5,
    inverted: false,
    points: Array.from({ length: 40 }, (_, i) => ({ x: 6 + 14 * (i % 8), y: 6 + 14 * Math.floor(i / 8) })),
  };
  vi.mocked(upload).mockResolvedValueOnce({ ...pic, pattern });
  render(createElement(IdeasPanel, { mode: 'ideas', initialMode: 'reference', onApply: apply }));
  fireEvent.change(screen.getByLabelText('Välj bild'), {
    target: { files: [new File(['...'], 'pic.png', { type: 'image/png' })] },
  });
  await screen.findByText('Din bild');
  click('Gör om min bild till strass');
  expect(button('Befintliga prickar').getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText(/40 stenar SS6/)).toBeTruthy();
  click('Tolka om bilden');
  expect(button('Detaljer').getAttribute('aria-pressed')).toBe('true');
  click('Befintliga prickar');
  expect(apply).not.toHaveBeenCalled();
  click('Lägg till på plagget');
  const [items, action] = apply.mock.calls[0];
  expect(items).toHaveLength(1);
  expect(items[0].dots).toHaveLength(40);
  expect(action).toBe('add');
  expect(generate).not.toHaveBeenCalled();
});
