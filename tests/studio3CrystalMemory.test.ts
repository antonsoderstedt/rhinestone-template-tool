/** @vitest-environment jsdom */
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import StyleMemory from '../app/studio3/crystal/StyleMemoryPanel';
import { layerTaste, readTaste, sanitizeTaste, writeTaste } from '../app/studio3/crystal/styleMemory';
import IdeasPanel, { type IdeaRequest } from '../app/studio3/ideas/IdeasPanel';
import { generate, upload, type Picture } from '../app/studio3/ideas/pictures';
import { learnStyle, readStyleProfile, writeStyleProfile } from '../app/studio3/ideas/styleProfile';
import { layerBase, motif } from '../app/studio3/project';

vi.mock('../app/studio3/ideas/pictures', () => ({ generate: vi.fn(), upload: vi.fn() }));
const memory = { words: 'silver, flowing lines', palette: ['#8393af'] };
const reference = { words: 'burgundy, bold outlines', palette: ['#810020'] };
const image = { widthPx: 32, heightPx: 32, rgba: new Uint8ClampedArray(32 * 32 * 4).fill(255) };
for (let y = 7; y < 25; y++) for (let x = 7; x < 25; x++) image.rgba.set([76, 3, 172], (y * 32 + x) * 4);
const frame: Picture = {
  name: 'Test',
  image,
  preview: 'data:image/png;base64,AAAA',
  reference: 'data:image/png;base64,AAAA',
};
const file = new File(['image'], 'secret.png', { type: 'image/png' });
const request = vi.fn();
const props = { mode: 'ideas' as const, onApply: vi.fn(), onStatus: vi.fn() };
const view = (menuRequest: IdeaRequest) => createElement(IdeasPanel, { ...props, menuRequest });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const entries = new Map<string, string>();
beforeEach(() => {
  entries.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: entries.set.bind(entries),
    removeItem: entries.delete.bind(entries),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal(
    'fetch',
    request.mockImplementation(async (path) => ({
      ok: true,
      json: async () =>
        path === '/_atelier/text'
          ? { imagePrompt: 'A flying bird.' }
          : { image: true, text: true, vision: true },
    }))
  );
  vi.mocked(generate).mockResolvedValue(frame);
  vi.mocked(upload).mockResolvedValue(frame);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('keeps only bounded style words and color swatches in a versioned, optional local memory', () => {
  expect(sanitizeTaste(null)).toBeUndefined();
  expect(sanitizeTaste({ words: '\0 \u2066\t', palette: ['#ababab'] })).toBeUndefined();
  expect(sanitizeTaste({ words: 'a'.repeat(200) })?.words).toHaveLength(180);
  const input = {
    words: '  silver,\nflowing\u200e lines   ',
    palette: ['#8393AF', '#8393af', 'black', 'url(secret)', null, 42],
    filename: 'secret.png',
    file,
    prompt: 'secret',
  };
  expect(sanitizeTaste(input)).toEqual(memory);
  writeTaste({ ...input, palette: memory.palette });
  expect(readTaste()).toEqual(memory);
  const [[key, text]] = entries;
  expect(JSON.parse(text)).toEqual({ version: 1, ...memory });
  for (const corrupt of ['{invalid', JSON.stringify({ ...memory, version: 2 }), 'a'.repeat(2400)]) {
    entries.set(key, corrupt);
    expect(readTaste()).toBeUndefined();
  }
  vi.stubGlobal('localStorage', undefined);
  expect(readTaste()).toBeUndefined();
  expect(() => writeTaste(memory)).toThrow(/lokal lagring/);
  expect(() => writeTaste(null)).toThrow(/lokal lagring/);
});

it('extracts style and colors from a layer while discarding private labels, text and geometry', () => {
  const artwork = layerBase('text', 'Secret layer', {
    id: 'private',
    text: 'Secret name',
    pair: true,
    color: '#ff9ed4',
    style: 'double',
  });
  expect(layerTaste(artwork)).toEqual({
    palette: ['#ff9ed4'],
    words: 'double outlines, mirror symmetry, rose pink palette',
  });
  expect(layerTaste(motif({ style: 'gothic', decoration: 'hearts' })).words).toContain('gothic');
  const dots = ['#010101', '#FF0000', '#FF0000'].map((color) => ({ color, x: 2, y: 2, d: 3, ss: 'SS6' }));
  expect(layerTaste(layerBase('dots', 'secret.png', { dots })).palette).toEqual(['#ff0000', '#010101']);
});

it('requires a deliberate save, supports editable sources and forgets independently of Inspiration', () => {
  const profile = learnStyle([image]);
  writeStyleProfile(profile);
  const onClose = vi.fn();
  const layer = layerBase('shape', 'Secret name', { style: 'spiral' });
  render(createElement(StyleMemory, { layer, suggestion: reference, onClose }));
  const words = screen.getByLabelText('Mina stilord') as HTMLTextAreaElement;
  expect(words.value).toBe(reference.words);
  click('Inspiration');
  expect(words.value).toBe(profile.words);
  click('Valt lager');
  expect(words.value).toContain('spiral');
  click('Referensbild');
  fireEvent.change(words, { target: { value: memory.words } });
  fireEvent.change(screen.getByLabelText('Färg 1'), { target: { value: memory.palette[0] } });
  expect(readTaste()).toBeUndefined();
  click('Kom ihåg för nya förslag');
  expect(readTaste()).toEqual(memory);
  expect(entries.size).toBe(2);
  click('Glöm Crystals stilminne');
  expect(readTaste()).toBeUndefined();
  expect(readStyleProfile()).toEqual(profile);
  expect(entries.size).toBe(1);
  click('Stäng stilminnet');
  expect(onClose).toHaveBeenCalledOnce();
  expect(request).not.toHaveBeenCalled();
});

it('shows a storage failure instead of claiming that Crystal remembered the draft', () => {
  vi.stubGlobal('localStorage', undefined);
  render(createElement(StyleMemory, { suggestion: reference, onClose: vi.fn() }));
  click('Kom ihåg för nya förslag');
  expect(screen.getByRole('alert').textContent).toContain('lokal lagring');
  expect(screen.queryByRole('status')).toBeNull();
});

it('applies reviewed words after translation, surfaces the memory and lets one image opt out', async () => {
  writeTaste(memory);
  const app = render(view({ mode: 'image', version: 1, prompt: 'En fågel' }));
  await screen.findByDisplayValue('En fågel');
  expect(props.onStatus).toHaveBeenCalledWith({ image: true, text: true, vision: true });
  expect(screen.getByDisplayValue(memory.words)).toBeTruthy();
  const toggle = screen.getByRole('checkbox', { name: 'Använd Crystals stilminne för bilden' });
  fireEvent.click(toggle);
  expect(screen.queryByDisplayValue(memory.words)).toBeNull();
  fireEvent.click(toggle);
  expect(screen.getByDisplayValue(memory.words)).toBeTruthy();
  expect(generate).not.toHaveBeenCalled();
  click('Skapa AI-bild och strassförslag');
  await screen.findByText('Ny AI-bild');
  expect(JSON.parse(request.mock.calls[1][1].body).prompt).toBe('En fågel');
  expect(vi.mocked(generate).mock.calls[0].slice(1)).toEqual([
    'A flying bird, silver, flowing lines',
    'free',
    55,
    undefined,
  ]);
  expect(props.onApply).not.toHaveBeenCalled();
  click('Lägg till på plagget');
  expect(props.onApply.mock.calls[0][0][0].name).toBe('AI · En fågel');
  click('Ta bort stilord');
  click('Skapa AI-bild och strassförslag');
  await screen.findByText('Ny AI-bild');
  expect(vi.mocked(generate).mock.calls[1][1]).toBe('A flying bird.');
  expect(readTaste()).toEqual(memory);
  app.rerender(view({ mode: 'image', version: 2, prompt: 'En ros' }));
  await screen.findByDisplayValue('En ros');
  expect(screen.getByDisplayValue(memory.words)).toBeTruthy();
  click('Glöm Crystals stilminne');
  expect(readTaste()).toBeUndefined();
  expect(screen.queryByDisplayValue(memory.words)).toBeNull();
  expect(props.onApply).toHaveBeenCalledOnce();
});

it('prioritizes a specific guide and its editable style, then clears the guide for a new motif', async () => {
  writeTaste(memory);
  const style = { words: reference.words, strength: 80 as const, translate: true };
  const app = render(view({ mode: 'image', version: 1, prompt: 'En fågel', style, file }));
  await screen.findByText('Din referens');
  expect(screen.queryByDisplayValue(memory.words)).toBeNull();
  const hint = screen.getByDisplayValue(reference.words);
  fireEvent.change(hint, { target: { value: 'bold outlines' } });
  expect(request).toHaveBeenCalledTimes(1);
  expect(generate).not.toHaveBeenCalled();
  click('Skapa ny AI-bild från min bild');
  await screen.findByText('Ny AI-bild');
  expect(vi.mocked(generate).mock.calls[0].slice(1)).toEqual([
    'A flying bird, bold outlines',
    'free',
    80,
    frame,
  ]);
  click('Fäst för jämförelse');
  app.rerender(view({ mode: 'image', version: 2, prompt: 'An iris', style: reference }));
  await screen.findByDisplayValue('An iris');
  expect(screen.queryByText('Din referens')).toBeNull();
  click('Skapa AI-bild och strassförslag');
  await screen.findByText('Ny AI-bild');
  expect(vi.mocked(generate).mock.calls[1].slice(1)).toEqual([
    'An iris, burgundy, bold outlines',
    'free',
    55,
    undefined,
  ]);
  click('Börja om utan referens eller stil');
  expect(screen.queryByLabelText('Stilord till AI-bilden')).toBeNull();
  click('Återställ fäst bild');
  expect(screen.getByDisplayValue('bold outlines')).toBeTruthy();
  expect(screen.getByAltText('Din uppladdade bild').getAttribute('src')).toBe(frame.preview);
  expect(generate).toHaveBeenCalledTimes(2);
  expect(readTaste()).toEqual(memory);
});

it('ignores a replaced decode and reacts to memory changes across tabs without touching explicit styles', async () => {
  let resolve!: (value: Picture) => void;
  vi.mocked(upload).mockReturnValueOnce(new Promise<Picture>((done) => (resolve = done)));
  const app = render(view({ mode: 'image', version: 1, prompt: 'Old', style: reference, file }));
  await waitFor(() => expect(upload).toHaveBeenCalledOnce());
  app.rerender(view({ mode: 'image', version: 2, prompt: 'New', style: reference }));
  await screen.findByDisplayValue('New');
  await act(async () => resolve(frame));
  expect(screen.queryByText('Din referens')).toBeNull();
  act(() => writeTaste(memory));
  expect(screen.getByDisplayValue(reference.words)).toBeTruthy();
  app.rerender(view({ mode: 'image', version: 3, prompt: 'Another' }));
  await screen.findByDisplayValue('Another');
  expect(screen.getByDisplayValue(memory.words)).toBeTruthy();
  entries.clear();
  act(() => {
    window.dispatchEvent(new Event('storage'));
  });
  expect(screen.queryByDisplayValue(memory.words)).toBeNull();
  expect(generate).not.toHaveBeenCalled();
});

it('keeps explicit repairs style-free even when memory is active', async () => {
  writeTaste(memory);
  render(view({ mode: 'reference', version: 1, file }));
  await screen.findByText('Din bild');
  click('Återskapa svaga detaljer med AI');
  expect(screen.queryByLabelText('Stilord till AI-bilden')).toBeNull();
  click('Skapa ny AI-bild från min bild');
  await screen.findByText('Ny AI-bild');
  expect(vi.mocked(generate).mock.calls[0][1]).not.toContain(memory.words);
  expect(vi.mocked(generate).mock.calls[0][3]).toBe(30);
  expect(readTaste()).toEqual(memory);
});
