/** @vitest-environment jsdom */
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import IdeasPanel from '../app/studio3/ideas/IdeasPanel';
import { generate, upload, type Picture } from '../app/studio3/ideas/pictures';
import { learnStyle, readStyleProfile, writeStyleProfile } from '../app/studio3/ideas/styleProfile';

vi.mock('../app/studio3/ideas/pictures', () => ({ generate: vi.fn(), upload: vi.fn() }));
// jsdom has no PNG encoder. The pixel adapter has independent coverage in studio3IdeasNext.
vi.mock('../app/studio3/ideas/FusionPanel', async (load) => ({
  ...(await load<typeof import('../app/studio3/ideas/FusionPanel')>()),
  useGuide: (source?: Picture) => ({ guide: source }),
}));
const request = vi.fn();
const apply = vi.fn();
const image = { widthPx: 32, heightPx: 32, rgba: new Uint8ClampedArray(32 * 32 * 4).fill(255) };
for (let x = 8; x < 24; x++) for (let y = 8; y < 24; y++) image.rgba.set([220, 0, 0], (x + 32 * y) * 4);
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const type = (value: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value } });
beforeEach(() => {
  const entries = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: entries.get.bind(entries),
    setItem: entries.set.bind(entries),
    removeItem: entries.delete.bind(entries),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal(
    'fetch',
    request.mockResolvedValue({ ok: true, json: async () => ({ image: true, text: true }) }),
  );
  vi.mocked(generate).mockResolvedValue({
    name: 'Prov',
    image,
    preview: 'data:image/png;base64,AAA=',
    reference: 'data:image/png;base64,AAA=',
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('keeps plain motifs plain even after asking Ollama for a style and choosing another variant', async () => {
  render(createElement(IdeasPanel, { mode: 'ideas', onApply: apply }));
  const assisted = await screen.findByRole('checkbox', { name: 'Låt lokal AI föreslå stil och detaljer' });
  fireEvent.click(assisted);
  type('Två fjärilar i Y2K med stjärnor');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Ingen stil eller extra dekor' }));
  expect((assisted as HTMLInputElement).disabled).toBe(true);
  click('Skapa strassförslag');
  await screen.findByText('Variant 2');
  click('Variant 2');
  click('Lägg till på plagget');
  expect(apply.mock.calls[0][0][0].recipe).toMatchObject({ style: 'none', decoration: 'none' });
  expect(request).toHaveBeenCalledTimes(1);
  expect(generate).not.toHaveBeenCalled();
});
it('starts a free image without prior settings, restores a pin even after clearing the history and keeps the approved style', async () => {
  const profile = learnStyle([image]);
  writeStyleProfile(profile);
  render(createElement(IdeasPanel, { mode: 'ideas', initialMode: 'image', onApply: apply }));
  await screen.findByText('Tre varianter');
  type('Silver star');
  click('Använd min stil');
  click('Tre varianter');
  expect(generate).not.toHaveBeenCalled();
  click('Börja om utan referens eller stil');
  type('Small seahorse');
  click('Skapa AI-bild och strassförslag');
  await screen.findByText('Ny AI-bild');
  expect(vi.mocked(generate).mock.calls[0].slice(1)).toEqual(['Small seahorse', 'free', 55, undefined]);
  click('Fäst för jämförelse');
  click('Rensa listan');
  click('Börja om utan referens eller stil');
  click('Återställ fäst bild');
  await screen.findByDisplayValue('Small seahorse');
  expect(request).toHaveBeenCalledTimes(1);
  expect(generate).toHaveBeenCalledTimes(1);
  expect(apply).not.toHaveBeenCalled();
  expect(readStyleProfile()).toEqual(profile);
});

async function pick(name: string, second = false) {
  const preview = 'data:image/png;base64,' + btoa(name);
  vi.mocked(upload).mockResolvedValueOnce({ name, preview, reference: preview, image });
  const file = new File([name], name + '.png', { type: 'image/png' });
  fireEvent.change(screen.getByLabelText(second ? 'Välj referens 2' : 'Välj bild'), {
    target: { files: [file] },
  });
  if (second) await screen.findByText('Behåll som två lager utan AI');
  else {
    await screen.findByText('Gör om min bild till strass');
    click('Gör om min bild till strass');
  }
}
const pairWidth = (n: number) => screen.getByLabelText(`Bildbredd ${n} (mm)`) as HTMLInputElement;
async function preparePair() {
  render(createElement(IdeasPanel, { mode: 'ideas', initialMode: 'reference', onApply: apply }));
  await pick('A');
  click('Kombinera med en annan bild');
  await pick('B');
  click('Granska bildparet');
  click('Ovanför varandra');
  fireEvent.change(pairWidth(1), { target: { value: '75' } });
  fireEvent.change(pairWidth(2), { target: { value: '88' } });
}
function checkPair(first: string, second: string, layout: 'stack' | 'row' = 'stack') {
  expect(apply).not.toHaveBeenCalled();
  click('Lägg till båda lagren');
  expect(apply).toHaveBeenCalledTimes(1);
  expect(apply).toHaveBeenCalledWith(
    [expect.objectContaining({ name: first, pairLayout: layout }), expect.objectContaining({ name: second })],
    'add',
  );
}
it('restores the reviewed layer order, arrangement and widths from a pinned variant even after swapping the references', async () => {
  await preparePair();
  click('Blanda till en ny AI-bild');
  click('Skapa AI-bild från två referenser');
  await screen.findByText('Fäst för jämförelse');
  click('Fäst för jämförelse');
  click('Byt plats');
  click('Skapa AI-bild från två referenser');
  await screen.findByAltText('Nuvarande AI-bild');
  click('Återställ fäst bild');
  click('Behåll som två lager utan AI');
  expect(pairWidth(1).value).toBe('75');
  expect(pairWidth(2).value).toBe('88');
  checkPair('A', 'B');
  expect(generate).toHaveBeenCalledTimes(2);
});
it('keeps B queued while changing A to C in the first conversion from a two-source guide', async () => {
  render(createElement(IdeasPanel, { mode: 'ideas', initialMode: 'reference', onApply: apply }));
  await pick('A');
  click('Blanda två referenser');
  await pick('B', true);
  click('Behåll som två lager utan AI');
  await pick('C');
  click('Fortsätt till bild 2');
  click('Granska bildparet');
  checkPair('C', 'B', 'row');
  expect(generate).not.toHaveBeenCalled();
});
it.each([
  { reverse: false, slot: 1, first: 'C', second: 'B', width: '88' },
  { reverse: false, slot: 2, first: 'A', second: 'C', width: '75' },
  { reverse: true, slot: 1, first: 'C', second: 'A', width: '75' },
  { reverse: true, slot: 2, first: 'B', second: 'C', width: '88' },
])(
  'replaces visible slot $slot and keeps the other layer with reversed order $reverse',
  async ({ reverse, slot, first, second, width }) => {
    await preparePair();
    if (reverse) click('Byt ordning');
    click('Byt bild ' + slot);
    expect(screen.getByText('Välj bild ' + slot)).toBeTruthy();
    await pick('C');
    expect(screen.getByText('Granska bild ' + slot + ' av 2')).toBeTruthy();
    click('Granska bildparet');
    expect(pairWidth(3 - slot).value).toBe(width);
    checkPair(first, second);
    expect(generate).not.toHaveBeenCalled();
  },
);
