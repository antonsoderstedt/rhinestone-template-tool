/** @vitest-environment jsdom */
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { listReferences, originalFile } from '../app/studio3/ideas/board';
import { upload, type Picture } from '../app/studio3/ideas/pictures';
import { learnStyle, readStyleProfile, writeStyleProfile } from '../app/studio3/ideas/styleProfile';
import { readTaste, type Taste } from '../app/studio3/crystal/styleMemory';
import { reviewImage, type Analysis } from '../app/studio3/crystal/visionClient';
import References from '../app/studio3/crystal/free/References';

vi.mock('../app/studio3/ideas/pictures', () => ({ upload: vi.fn() }));
vi.mock('../app/studio3/ideas/board', () => ({ listReferences: vi.fn(), originalFile: vi.fn() }));
vi.mock('../app/studio3/crystal/visionClient', () => ({ reviewImage: vi.fn() }));

function picture(r: number): Picture {
  const rgba = new Uint8ClampedArray(40 * 40 * 4).fill(255);
  for (let y = 2; y < 15; y++) for (let x = 3; x < 13; x++) rgba.set([r, 0, 34, 255], 4 * (x + 40 * y));
  const preview = 'data:image/png;base64,AA' + r + 'A';
  return { image: { widthPx: 40, heightPx: 40, rgba }, name: 'Private title', preview, reference: preview };
}
const files = [1, 2, 3, 4].map((i) => new File(['local'], 'private' + i + '.png', { type: 'image/png' }));
const changes = vi.fn<(taste?: Taste) => void>();
const busy = vi.fn<(working: boolean) => void>();
const start = (vision = true) => {
  const app = render(createElement(References, { vision, onChange: changes, onBusy: busy, disabled: false }));
  fireEvent.click(screen.getByText('Referensbilder och stil'));
  return app;
};
const choose = (n: number) =>
  fireEvent.change(screen.getByLabelText('Lägg till referensbilder'), {
    target: { files: files.slice(0, n) },
  });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const taste = () => changes.mock.calls.at(-1)?.[0];
const ai: Analysis = {
  words: 'wide diagonal placement',
  palette: ['#b16177'],
  advice: 'Discard advice',
  picks: [],
  observation: 'Discard observation',
};
const stored = new Map<string, string>();
beforeEach(() => {
  stored.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: stored.set.bind(stored),
    removeItem: stored.delete.bind(stored),
  });
  vi.stubGlobal('fetch', vi.fn());
  vi.mocked(listReferences).mockResolvedValue([]);
  vi.mocked(upload).mockImplementation(async (file) => picture(16 * (1 + files.indexOf(file))));
  vi.mocked(reviewImage).mockResolvedValue(ai);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it('assigns three editable roles locally and gives the colour reference precedence', async () => {
  start();
  expect(taste()).toBeUndefined();
  choose(3);
  await screen.findByLabelText('Roll för bild 3');
  const roles = [1, 2, 3].map(
    (i) => (screen.getByLabelText('Roll för bild ' + i) as HTMLSelectElement).value
  );
  expect(roles).toEqual(['placement', 'mood', 'colour']);
  expect(screen.getAllByRole('img')).toHaveLength(3);
  expect((screen.getByLabelText('Stilord för bild 1') as HTMLInputElement).value).toMatch(/vänster/i);
  await waitFor(() => expect(taste()?.palette).toEqual(['#300022']));
  expect(Object.keys(taste()!).sort()).toEqual(['palette', 'words']);
  expect(JSON.stringify(changes.mock.calls)).not.toMatch(/private|data:image|.png/i);
  expect(reviewImage).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
  expect(stored.size).toBe(0);
  change('Roll för bild 3', 'mood');
  change('Roll för bild 1', 'colour');
  change('Stilord för bild 2', 'luftig och klassisk');
  expect(taste()?.palette).toEqual(['#100022']);
  expect(taste()?.words).toContain('luftig och klassisk');
  click('Ta bort bild 1');
  expect(screen.queryByLabelText('Roll för bild 3')).toBeNull();
  expect(taste()?.palette).not.toContain('#100022');
  click('Ta bort bild 1');
  click('Ta bort bild 1');
  expect(taste()).toBeUndefined();
});

it('lets the designer edit, remember and forget words and colours without persisting pictures', async () => {
  start(false);
  choose(1);
  await screen.findByLabelText('Roll för bild 1');
  change('Stilord för förslaget', 'tunna silverlinjer');
  change('Förslagets färg 1', '#abcdee');
  const expected = { words: 'tunna silverlinjer', palette: ['#abcdee'] };
  expect(taste()).toEqual(expected);
  expect(readTaste()).toBeUndefined();
  click('Spara i Crystals stilminne');
  expect(readTaste()).toEqual(expected);
  expect([...stored.values()].join('')).not.toMatch(/private|png|data:image/i);
  click('Glöm Crystals stilminne');
  expect(readTaste()).toBeUndefined();
  expect(taste()).toEqual(expected);
  expect(reviewImage).not.toHaveBeenCalled();
});

it('only sends each small image with its role to local vision on request and falls back on a failed image', async () => {
  let finish!: (a: Analysis) => void;
  vi.mocked(reviewImage)
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    )
    .mockRejectedValueOnce(Error('failure'));
  start();
  choose(3);
  await screen.findByLabelText('Roll för bild 3');
  click('Analysera med lokal AI');
  expect(reviewImage).toHaveBeenCalledOnce();
  expect(busy).toHaveBeenLastCalledWith(true);
  await act(async () => finish(ai));
  await waitFor(() => expect(busy).toHaveBeenLastCalledWith(false));
  const requests = vi.mocked(reviewImage).mock.calls.map(([input]) => input);
  expect(requests.map((req) => req.reference)).toEqual([16, 32, 48].map((r) => picture(r).reference));
  expect(new Set(requests.map((req) => req.prompt)).size).toBe(3);
  expect(requests.every((req) => req.mode === 'style')).toBe(true);
  expect(JSON.stringify(requests)).not.toMatch(/private|Discard/i);
  expect(taste()?.words).toContain('wide diagonal placement');
  expect(JSON.stringify(changes.mock.calls)).not.toMatch(/Discard/);
  expect(screen.getByRole('status').textContent).toContain('2');
  expect(stored.size).toBe(0);
});

it('aborts sequential reviews and never applies a late result', async () => {
  let finish!: (a: Analysis) => void;
  vi.mocked(reviewImage).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  start();
  choose(2);
  await screen.findByLabelText('Roll för bild 2');
  const original = taste();
  click('Analysera med lokal AI');
  click('Avbryt analys');
  expect(vi.mocked(reviewImage).mock.calls[0][1].aborted).toBe(true);
  await act(async () => finish(ai));
  expect(reviewImage).toHaveBeenCalledOnce();
  expect(taste()).toEqual(original);
  expect(busy).toHaveBeenLastCalledWith(false);
});

it('only uses the saved Inspiration profile and individually selected favorites after opt-in', async () => {
  const profile = learnStyle([picture(64).image]);
  writeStyleProfile(profile);
  vi.mocked(listReferences).mockResolvedValue(
    [true, false].map((favorite, i) => ({
      favorite,
      changed: 1,
      name: 'Favorit ' + i,
      id: String(i),
      tags: [],
      thumbnail: picture(i).preview,
      group: '',
      prompt: 'Unrelated prompt',
    }))
  );
  vi.mocked(originalFile).mockResolvedValue(files[2]);
  start(false);
  await screen.findByText('Favorit 0');
  expect(screen.queryByText('Favorit 1')).toBeNull();
  expect(originalFile).not.toHaveBeenCalled();
  expect(taste()).toBeUndefined();
  click('Min stil från Inspiration');
  expect(taste()).toEqual({ words: profile.words, palette: profile.palette });
  click('Min stil från Inspiration');
  expect(taste()).toBeUndefined();
  change('Välj favorit från Inspiration', '0');
  await screen.findByLabelText('Roll för bild 1');
  expect(originalFile).toHaveBeenCalledWith('0');
  // The photo's controls mount before the effect that notifies the parent.
  await waitFor(() => expect(taste()?.palette).toEqual(['#300022']));
  expect(JSON.stringify(changes.mock.calls)).not.toMatch(/prompt|favorit/i);
  expect(readStyleProfile()).toEqual(profile);
  expect(readTaste()).toBeUndefined();
});

it('limits uploads to three, leaves existing drafts intact and ignores a replaced async decode', async () => {
  const view = start();
  choose(4);
  expect(screen.getByRole('alert').textContent).toMatch(/3|tre/i);
  expect(upload).not.toHaveBeenCalled();
  choose(1);
  await screen.findByLabelText('Roll för bild 1');
  const previous = taste();
  choose(3);
  expect(upload).toHaveBeenCalledOnce();
  expect(taste()).toEqual(previous);
  let finish!: (pic: Picture) => void;
  vi.mocked(upload).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  choose(1);
  await waitFor(() => expect(upload).toHaveBeenCalledTimes(2));
  view.unmount();
  await act(async () => finish(picture(77)));
  expect(busy).toHaveBeenLastCalledWith(false);
  expect(changes.mock.calls.some(([value]) => value?.palette.includes('#4d0022'))).toBe(false);
});

it('keeps all roles in short style words and preserves the edited palette through wording updates', async () => {
  writeStyleProfile(learnStyle([picture(64).image]));
  start();
  choose(3);
  await screen.findByLabelText('Roll för bild 3');
  click('Min stil från Inspiration');
  change('Förslagets färg 1', '#af7377');
  for (let i = 1; i <= 3; i++) change('Stilord för bild ' + i, 'tunna linjer '.repeat(5));
  expect(taste()?.palette).toEqual(['#af7377']);
  expect(taste()!.words.length).toBeLessThanOrEqual(180);
  for (const label of ['Placering', 'Stämning', 'Färg', 'Inspiration'])
    expect(taste()?.words).toContain(label);
  click('Välj paletten från bild 2');
  expect(taste()?.palette).toEqual(['#200022']);
  click('Återställ från källorna');
  expect(taste()?.palette).toEqual(['#300022']);
  change('Stilord för förslaget', 'mina egna stilord');
  vi.mocked(reviewImage).mockRejectedValue(Error('offline'));
  click('Analysera med lokal AI');
  await waitFor(() => expect(busy).toHaveBeenLastCalledWith(false));
  expect(taste()?.words).toBe('mina egna stilord');
});

it('can remove the chosen Inspiration style even if another tab clears the profile', () => {
  writeStyleProfile(learnStyle([picture(64).image]));
  start(false);
  click('Min stil från Inspiration');
  act(() => writeStyleProfile(null));
  click('Min stil från Inspiration');
  expect(taste()).toBeUndefined();
});

it('keeps the previous reference if a batch cannot be decoded and reports storage failure', async () => {
  start(false);
  choose(1);
  await screen.findByLabelText('Roll för bild 1');
  const previous = taste();
  vi.mocked(upload).mockResolvedValueOnce(picture(77)).mockRejectedValueOnce(Error('Välj PNG'));
  choose(2);
  expect((await screen.findByRole('alert')).textContent).toContain('PNG');
  expect(screen.queryByLabelText('Roll för bild 2')).toBeNull();
  expect(taste()).toEqual(previous);
  vi.stubGlobal('localStorage', undefined);
  click('Spara i Crystals stilminne');
  expect(screen.getByRole('alert').textContent).toContain('lagring');
  expect(screen.queryByRole('status')).toBeNull();
});
