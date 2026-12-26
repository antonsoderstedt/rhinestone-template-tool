/** @vitest-environment jsdom */
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { unzipSync } from 'fflate';
import { download } from '../app/studio3/storage';
import { defaults, parametric, type Plan } from '../app/studio3/crystal/free/brief';
import Collection from '../app/studio3/crystal/free/Collection';

vi.mock('../app/studio3/storage', () => ({ download: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});
const plan: Plan = {
  settings: { ...defaults, budget: 180 },
  seed: 35,
  drawing: { title: 'Fjäder', parts: [parametric('leaf')], palette: ['#fe8bdd'] },
};
const button = () => screen.getByRole('button', { name: 'Hämta kollektion (zip)' }) as HTMLButtonElement;
const choose = (name: string) => fireEvent.click(screen.getByRole('checkbox', { name }));
function panel(source = plan) {
  const view = render(createElement(Collection, { plan: source, disabled: false, side: 'back' }));
  fireEvent.click(screen.getByText('Skapa matchande plagg'));
  return view;
}

it('downloads only explicitly selected projects with the clothing size and no new model call', async () => {
  vi.stubGlobal('fetch', vi.fn());
  panel();
  expect(screen.getByText(/anpassas till baksidan/)).toBeTruthy();
  expect(download).not.toHaveBeenCalled();
  choose('Jeans');
  choose('Hoodie');
  choose('Tygkasse');
  expect(button().disabled).toBe(true);
  choose('T-shirt');
  choose('Keps');
  fireEvent.change(screen.getByLabelText('Klädstorlek'), { target: { value: 'XS' } });
  fireEvent.click(button());
  await waitFor(() => expect(download).toHaveBeenCalledOnce());
  const [bytes, mime, filename] = vi.mocked(download).mock.calls[0];
  expect(mime).toBe('application/zip');
  expect(filename).toBe('Crystal-kollektion.zip');
  expect(Object.keys(unzipSync(bytes as Uint8Array))).toEqual([
    'T-shirt-XS.studio3.json',
    'Keps-Standard.studio3.json',
  ]);
  expect(screen.getByRole('status').textContent).toContain('2 projekt');
  expect(fetch).not.toHaveBeenCalled();
});

it('discards a cancelled or stale job and reports which garment blocked a new one', async () => {
  const view = panel();
  fireEvent.click(button());
  fireEvent.click(screen.getByRole('button', { name: 'Avbryt kollektion' }));
  fireEvent.click(button());
  const changed = { ...plan, settings: { ...defaults, budget: 1 } };
  view.rerender(createElement(Collection, { plan: changed, disabled: true, side: 'front' }));
  expect(button().disabled).toBe(true);
  view.rerender(createElement(Collection, { plan: changed, disabled: false, side: 'front' }));
  fireEvent.click(button());
  expect((await screen.findByRole('alert')).textContent).toMatch(/Jeans/);
  expect(download).not.toHaveBeenCalled();
});
