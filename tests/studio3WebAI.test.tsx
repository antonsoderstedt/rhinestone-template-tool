/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import LocalStatus from '../app/workspace/LocalStatus';
import IdeasPanel from '../app/studio3/ideas/IdeasPanel';
import Crystal from '../app/studio3/crystal/Crystal';
import { createProject } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { upload, generate } from '../app/studio3/ideas/pictures';

vi.mock('../app/studio3/ideas/pictures', () => ({ upload: vi.fn(), generate: vi.fn() }));
const button = (name: string) => screen.getByRole('button', { name });
const privatePrompt = 'Lägg till ett hjärta 60 mm';
const request = vi.fn();
function expectLocalLink(tool: 'image' | 'crystal') {
  const link = screen.getByRole('link', { name: tool === 'image' ? 'Öppna AI-bild på Mac' : 'Öppna Crystal på Mac' });
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  expect(link.getAttribute('href')).toBe('http://localhost:3031/studio3?tool=' + tool);
}
beforeEach(() => {
  vi.stubGlobal('location', new URL('https://private.example/studio3?project=private-work'));
  vi.stubGlobal('fetch', request);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'rt-language' ? 'sv' : null, setItem: vi.fn() });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
it('distinguishes hosted status from offline and never probes the Mac or a model', async () => {
  render(<LocalStatus />);
  fireEvent.click(await screen.findByText('AI på Mac'));
  expectLocalLink('crystal');
  expectLocalLink('image');
  expect(screen.queryByText(/Lokal AI av|Kontrollera igen/)).toBeNull();
  window.dispatchEvent(new Event('focus'));
  expect(request).not.toHaveBeenCalled();
});
it('reports partial Mac readiness including image analysis', async () => {
  vi.stubGlobal('location', new URL('http://localhost:3031/workspace'));
  request.mockResolvedValue({ ok: true, json: async () => ({ text: true, image: true, vision: false }) });
  render(<LocalStatus />);
  fireEvent.click(await screen.findByText('Lokal AI · 2 av 3'));
  expect(screen.getByText('Analysera en bild').closest('div')?.dataset.on).toBe('false');
  expect(request).toHaveBeenCalledWith('/_atelier/status', expect.objectContaining({
    credentials: 'omit', mode: 'same-origin', redirect: 'error',
  }));
  expect(screen.queryByRole('link')).toBeNull();
});
it('copies a prompt only on request, keeps edits on clipboard denial and still creates a web proposal', async () => {
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'));
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const apply = vi.fn();
  render(<IdeasPanel mode="ideas" initialMode="image" onApply={apply} />);
  const description = await screen.findByLabelText('Bildbeskrivning');
  fireEvent.change(description, { target: { value: privatePrompt } });
  expectLocalLink('image');
  expect(writeText).not.toHaveBeenCalled();
  expect(screen.queryByText(/Kontrollera igen|Skapa AI-bild och strassförslag/)).toBeNull();
  fireEvent.click(button('Kopiera text'));
  await screen.findByText(/Kopierat/);
  expect(writeText).toHaveBeenCalledWith(privatePrompt);
  fireEvent.change(description, { target: { value: 'En fjäril' } });
  expect(screen.queryByText(/Kopierat/)).toBeNull();
  fireEvent.click(button('Kopiera text'));
  await screen.findByText(/Markera texten/);
  expect(screen.getByDisplayValue('En fjäril')).toBeTruthy();
  fireEvent.click(button('Prova med redigerbara former'));
  fireEvent.click(button('Skapa strassförslag'));
  await screen.findByText('Lägg till på plagget');
  expect(apply).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});
it('focuses the latest web idea while preserving a hand-edited motif', async () => {
  render(<IdeasPanel mode="ideas" initialMode="image" onApply={vi.fn()} />);
  async function transfer(description: string) {
    const field = await screen.findByRole('textbox', { name: 'Bildbeskrivning' });
    fireEvent.change(field, { target: { value: description } });
    fireEvent.click(button('Prova med redigerbara former'));
    const idea = screen.getByRole('textbox', { name: 'Din idé' }) as HTMLTextAreaElement;
    await waitFor(() => expect(document.activeElement).toBe(idea));
    return idea;
  }
  expect((await transfer('En fjäril')).value).toBe('En fjäril');
  fireEvent.click(button('Fri AI-bild'));
  const next = await transfer('En rosa ros');
  expect(next.value).toBe('En rosa ros');
  fireEvent.change(next, { target: { value: 'Min egen ros' } });
  fireEvent.click(button('Fri AI-bild'));
  expect((await transfer('En stjärna')).value).toBe('Min egen ros');
  expect(request).not.toHaveBeenCalled();
});
it('keeps a web reference and converts it directly without invoking Draw Things', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const rgba = new Uint8ClampedArray(32 * 48 * 4).fill(255);
  for (let i = 0; i < 768; i++) rgba.fill(0, 4 * i, 4 * i + 3);
  vi.mocked(upload).mockResolvedValue({
    name: 'Privat', preview: 'data:image/png;base64,AAAA', reference: 'data:image/png;base64,BBBB',
    image: { widthPx: 32, heightPx: 48, rgba },
  });
  const file = new File(['example'], 'privat.png', { type: 'image/png' });
  render(<IdeasPanel mode="ideas" menuRequest={{ mode: 'image', file, version: 1 }} onApply={vi.fn()} />);
  await screen.findByAltText('Din referens');
  fireEvent.click(button('Gör om min bild till strass utan AI'));
  fireEvent.click(button('Gör om min bild till strass'));
  await screen.findByText('Strassförslag');
  expect(upload).toHaveBeenCalledOnce();
  expect(generate).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});
it('keeps direct Crystal commands functional on web without opening another tab or applying a proposal', async () => {
  const p = createProject();
  const update = vi.fn();
  const apply = vi.fn();
  const navigate = vi.fn();
  render(<Crystal
    p={p} id="" scene={assemble(p)} text={privatePrompt} write={vi.fn()} onThinking={vi.fn()}
    update={update} status={{ web: true, text: false, image: false }} apply={apply}
    navigate={navigate} undo={vi.fn()} canUndo={false}
  />);
  expectLocalLink('crystal');
  fireEvent.click(button('Visa förslag'));
  await waitFor(() => expect(update).toHaveBeenCalledWith(expect.objectContaining({ proposal: expect.any(Object) })));
  expect(navigate).not.toHaveBeenCalled();
  expect(apply).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
});
