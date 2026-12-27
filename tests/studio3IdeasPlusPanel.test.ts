/** @vitest-environment jsdom */
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import IdeasPanel, { type IdeaRequest } from '../app/studio3/ideas/IdeasPanel';
import { upload, generate, correctedPicture } from '../app/studio3/ideas/pictures';
import { boardEntry, listReferences, originalFile } from '../app/studio3/ideas/board';

vi.mock('../app/studio3/ideas/pictures', () => ({
  generate: vi.fn(),
  upload: vi.fn(),
  correctedPicture: vi.fn(),
}));
vi.mock('../app/studio3/ideas/board', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../app/studio3/ideas/board')>()),
  listReferences: vi.fn(),
  originalFile: vi.fn(),
}));
const frame = {
  name: 'Vit ros',
  preview: 'data:image/png;base64,AAAA',
  reference: 'data:image/png;base64,AAAA',
  image: { widthPx: 32, heightPx: 48, rgba: new Uint8ClampedArray(32 * 48 * 4).fill(255) },
};
for (let y = 8; y < 40; y++)
  for (let x = 6; x < 26; x++) frame.image.rgba.set([x < 15 ? 190 : 0, 0, 65, 255], 4 * (y * 32 + x));
const file = new File(['image'], 'ros.png', { type: 'image/png' });
const btn = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => fireEvent.click(btn(name));
const props = { mode: 'ideas' as const, onApply: vi.fn(), onModeChange: vi.fn(), onStatus: vi.fn() };
const view = (menuRequest: IdeaRequest, library = false) =>
  createElement(IdeasPanel, { ...props, mode: library ? 'library' : 'ideas', menuRequest });
const request = vi.fn();
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal(
    'fetch',
    request.mockResolvedValue({ ok: true, json: async () => ({ image: true, text: false }) }),
  );
  vi.mocked(upload).mockResolvedValue({ ...frame, file });
  vi.mocked(generate).mockResolvedValue(frame);
  vi.mocked(originalFile).mockResolvedValue(file);
  vi.mocked(listReferences).mockResolvedValue([
    boardEntry({ name: 'Ros', group: 'Vår', tags: 'Rosa, Sommar' }, frame.preview),
  ]);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('opens a Crystal request only once and never generates or inserts without consent', async () => {
  const input: IdeaRequest = { mode: 'image', prompt: 'Ändra vingarna', version: 1, file };
  const app = render(view(input));
  await screen.findByText('Din referens');
  expect(props.onModeChange).not.toHaveBeenCalled();
  expect(props.onStatus).toHaveBeenCalledWith({ image: true, text: false });
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Ändra vingarna');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Kraftiga linjer' } });
  app.rerender(view({ ...input }));
  expect(upload).toHaveBeenCalledTimes(1);
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Kraftiga linjer');
  app.rerender(view({ mode: 'image', version: 2, prompt: 'Ny ballonghund' }));
  await screen.findByDisplayValue('Ny ballonghund');
  expect(screen.queryByText('Din referens')).toBeNull();
  app.rerender(view({ mode: 'text', version: 3, prompt: 'O’Connor' }));
  await screen.findByDisplayValue('O’Connor');
  expect(props.onModeChange).not.toHaveBeenCalled();
  expect(props.onApply).not.toHaveBeenCalled();
  expect(generate).not.toHaveBeenCalled();
});

it('orders three local draws one at a time and restores a proposal without calling AI again', async () => {
  let current = 0,
    peak = 0;
  vi.mocked(generate).mockImplementation(async () => {
    peak = Math.max(peak, ++current);
    await Promise.resolve();
    current--;
    return frame;
  });
  render(view({ mode: 'image', version: 1, prompt: 'Rita en ros' }));
  await screen.findByDisplayValue('Rita en ros');
  click('Tre varianter');
  click('Skapa tre AI-bilder');
  await screen.findByText('Ny AI-bild');
  expect(generate).toHaveBeenCalledTimes(3);
  expect(peak).toBe(1);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'En annan stil' } });
  expect(screen.queryByText('Ny AI-bild')).toBeNull();
  click(/Visa senaste AI-bilder/);
  click(/Visa AI-bild 2/);
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Rita en ros');
  expect(generate).toHaveBeenCalledTimes(3);
  expect(props.onApply).not.toHaveBeenCalled();
});
it('stops waiting for older draws and keeps completed suggestions after cancellation', async () => {
  vi.mocked(generate)
    .mockResolvedValueOnce(frame)
    .mockImplementationOnce(() => new Promise(() => {}));
  render(view({ mode: 'image', version: 1, prompt: 'En blomma' }));
  await screen.findByDisplayValue('En blomma');
  click('Tre varianter');
  click('Skapa tre AI-bilder');
  await screen.findByText('Draw Things ritar variant 2 av 3…');
  click('Avbryt');
  expect(vi.mocked(generate).mock.calls[1][0].aborted).toBe(true);
  click(/Visa senaste AI-bilder/);
  click(/Visa AI-bild 1/);
  await screen.findByText('Ny AI-bild');
  expect(generate).toHaveBeenCalledTimes(2);
});
it('shows three actual previews and inserts only the chosen multicolor artwork', async () => {
  render(view({ mode: 'reference', file, version: 1 }));
  await screen.findByText('Din bild');
  click('Gör om min bild till strass');
  click('Jämför tre förslag');
  expect(screen.getAllByText(/\d+ st$/).length).toBe(3);
  click('Fylld');
  fireEvent.click(screen.getByLabelText('Hämta upp till tre färger från bilden'));
  fireEvent.click(screen.getByLabelText('Beskär tomma kanter före måttsättning'));
  click('Lägg till på plagget');
  const [item] = props.onApply.mock.calls[0][0];
  expect(item.showColors).toBe(true);
  expect(new Set(item.dots.map((p: { color: string }) => p.color)).size).toBeGreaterThan(1);
  expect(Object.hasOwn(item, 'image')).toBe(false);
  expect(generate).not.toHaveBeenCalled();
});
it('opens Inspiration directly and passes the selected local file back without a model or remote catalogue', async () => {
  const intent: IdeaRequest = { mode: 'inspiration', version: 1, prompt: 'Rosa' };
  const app = render(view(intent, true));
  await screen.findByText('Ros');
  click('Öppna Ros');
  click('Använd som AI-referens');
  await waitFor(() => expect(props.onModeChange).toHaveBeenCalledWith('image'));
  app.rerender(view(intent));
  await screen.findByText('Din referens');
  expect(upload).toHaveBeenCalledWith(file);
  expect(generate).not.toHaveBeenCalled();
  expect(request.mock.calls.map(([url]) => url)).toEqual(['/_atelier/status']);
});
it('guides an editable text example without confusing it with an AI drawing', async () => {
  render(view({ mode: 'motif', version: 1 }));
  await screen.findByText('Ollama är avstängt. Former och text fungerar ändå.');
  click('Vilket läge passar min idé?');
  click(/Stava namnet exakt/);
  await screen.findByDisplayValue('Habibi');
  expect(generate).not.toHaveBeenCalled();
  expect(props.onApply).not.toHaveBeenCalled();
});

const uploadNext = () => fireEvent.change(screen.getByLabelText('Välj bild'), { target: { files: [file] } });
it('keeps the previous result and its conversion settings when a replacement fails or is cancelled', async () => {
  render(view({ mode: 'reference', file, version: 1 }));
  await screen.findByText('Din bild');
  click('Gör om min bild till strass');
  click('Kontur');
  vi.mocked(upload).mockRejectedValueOnce(Error('Skadad bild.'));
  uploadNext();
  await screen.findByText('Skadad bild.');
  expect(btn('Kontur').getAttribute('aria-pressed')).toBe('true');
  vi.mocked(upload).mockImplementationOnce(() => new Promise(() => {}));
  uploadNext();
  click('Avbryt');
  expect(btn('Kontur').getAttribute('aria-pressed')).toBe('true');
  click('Lägg till på plagget');
  expect(props.onApply.mock.calls[0][0][0].name).toBe(frame.name);
});
it('asks before accepting a rectified copy that no longer has a detectable dot pattern', async () => {
  const original = {
    ...frame,
    file,
    pattern: {
      widthPx: 32,
      heightPx: 48,
      diameter: 3,
      inverted: false,
      points: Array.from({ length: 17 }, (_, i) => ({ x: i, y: i })),
    },
  };
  vi.mocked(upload).mockResolvedValueOnce(original);
  vi.mocked(correctedPicture).mockResolvedValueOnce({
    ...frame,
    preview: 'data:image/png;base64,BBBB',
    correction: { original, corners: [], measure: { width: 48, height: 72 } },
  });
  const app = render(view({ mode: 'reference', file, version: 1 }));
  await screen.findByText('Din bild');
  Object.defineProperties(app.container.querySelector('dialog')!, {
    showModal: {
      value: function (this: HTMLDialogElement) {
        this.open = true;
      },
      configurable: true,
    },
    close: {
      value: function (this: HTMLDialogElement) {
        this.open = false;
        this.dispatchEvent(new Event('close'));
      },
      configurable: true,
    },
  });
  click('Räta upp och beskär');
  fireEvent.keyDown(btn('Övre vänstra hörnet'), { key: 'ArrowRight' });
  fireEvent.change(screen.getByLabelText('Bredd (mm)'), { target: { value: '48' } });
  expect((btn('Förhandsvisa kopia') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Höjd (mm)'), { target: { value: '72' } });
  click('Förhandsvisa kopia');
  await screen.findByText(/Antalet hittade prickar har ändrats/);
  expect(vi.mocked(correctedPicture).mock.calls[0][1][0].x).toBe(1 / 32);
  expect((btn('Använd kopian') as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  click('Använd kopian');
  click('Gör om min bild till strass');
  expect((screen.getByLabelText('Bildbredd (mm)') as HTMLInputElement).value).toBe('48');
  click('Återställ original');
  expect(screen.getByText(/Hittade 17 prickar/)).toBeDefined();
  expect(props.onApply).not.toHaveBeenCalled();
  expect(generate).not.toHaveBeenCalled();
});
it('keeps independent sources available, disallows duplicate files and sends one explicit pair action', async () => {
  render(
    createElement(IdeasPanel, {
      ...props,
      selected: 'Låst',
      available: { width: 104, height: 110, label: 'Ficka' },
      menuRequest: { mode: 'reference', file, version: 1 },
    }),
  );
  await screen.findByText('Din bild');
  click('Gör om min bild till strass');
  click('Kombinera med en annan bild');
  uploadNext();
  await screen.findByText('Din bild');
  click('Gör om min bild till strass');
  click('Granska bildparet');
  await screen.findByText(/Det är samma bild/);
  vi.mocked(upload).mockResolvedValueOnce({ ...frame, name: 'B', preview: 'data:image/png;base64,BBBB' });
  uploadNext();
  await screen.findByText('Gör om min bild till strass');
  click('Gör om min bild till strass');
  click('Granska bildparet');
  click('Ovanför varandra');
  click('Byt ordning');
  click('Prova storlek för Ficka');
  expect(props.onApply).not.toHaveBeenCalled();
  expect(screen.queryByText(/Ersätt/)).toBeNull();
  click('Lägg till båda lagren');
  const [items, action] = props.onApply.mock.calls[0];
  expect(items).toHaveLength(2);
  expect(action).toBe('add');
  expect(items[0]).toMatchObject({ name: 'B', pairLayout: 'stack' });
  expect(items[1].name).toBe(frame.name);
  expect(items[1].pairLayout).toBeUndefined();
  expect(JSON.stringify(items)).not.toContain('data:image');
  expect(generate).not.toHaveBeenCalled();
  expect(request.mock.calls.map(([url]) => url)).toEqual(['/_atelier/status']);
});
