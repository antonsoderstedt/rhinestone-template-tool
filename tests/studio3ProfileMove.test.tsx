/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import PortableProfile from '../app/studio3/profile/PortableProfile';
import { parseProfile, profileFormat, type Portable } from '../app/studio3/profile/file';
import { techniqueKey } from '../app/studio3/profile/collections';
import { restore, snapshot } from '../app/studio3/profile/transfer';
import { initialTechnique } from '../app/studio3/ideas/techniques';
import { boardStorageKey } from '../app/studio3/ideas/pinterest';
import { createProject } from '../app/studio3/project';
import { download, restoreDrafts } from '../app/studio3/storage';

vi.mock('../app/studio3/storage', () => ({
  listDrafts: async () => [],
  download: vi.fn(),
  restoreDrafts: vi.fn(),
}));
vi.mock('../app/studio3/ideas/board', () => ({ listReferences: async () => [] }));
const board = { name: 'Sömmar', url: 'https://se.pinterest.com/user/seams/' };
const data: Portable = { format: profileFormat, boards: [board], techniques: [initialTechnique] };
const local = new Map<string, string>();
function open(host: string, initialRead: boolean) {
  const [hostname, port] = host.split(':');
  vi.stubGlobal('location', { host, hostname, port, protocol: 'http:' });
  render(
    <PortableProfile p={createProject()} onWriting={vi.fn()} refresh={vi.fn()} initialRead={initialRead} />
  );
}
beforeEach(() => {
  local.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => local.get(key) ?? null,
    setItem: (key: string, v: string) => local.set(key, v),
  });
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
const click = (label: string) => fireEvent.click(screen.getByRole('button', { name: label }));
const choice = (name: RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement;
it('exports selected boards and techniques from the old origin and points to the Dock without network or auto-transfer', async () => {
  local.set(boardStorageKey, JSON.stringify([board]));
  local.set(techniqueKey, JSON.stringify([initialTechnique]));
  open('localhost:3033', false);
  const link = screen.getByRole('link', { name: /Läs profil i Dock/ });
  expect(link.getAttribute('href')).toBe('http://localhost:3031/studio3?tool=profile-import');
  expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  await screen.findByRole('button', { name: 'Hämta profilfil' });
  for (const label of [/^Projekt/, /^Pinterest/, /^Teknikfavoriter/])
    expect(choice(label).checked).toBe(false);
  fireEvent.click(choice(/^Lager/));
  fireEvent.click(choice(/^Pinterest/));
  fireEvent.click(choice(/^Teknikfavoriter/));
  click('Hämta profilfil');
  await screen.findByText(/Profilfilen är hämtad/);
  expect(parseProfile(String(vi.mocked(download).mock.calls[0][0]))).toEqual(data);
  expect(fetch).not.toHaveBeenCalled();
});
it('starts in import with all sections off and keeps an existing board name without duplicating techniques', async () => {
  local.set(boardStorageKey, JSON.stringify([{ ...board, name: 'Eget namn' }]));
  local.set(techniqueKey, JSON.stringify([initialTechnique]));
  open('localhost:3031', true);
  expect(screen.getByRole('link').getAttribute('href')).toBe(
    'http://localhost:3033/studio3?tool=profile-export'
  );
  expect(screen.getByRole('button', { name: 'Läs profil' }).getAttribute('aria-pressed')).toBe('true');
  const extra = { name: 'Vågor', url: 'https://www.pinterest.com/user/waves/' };
  const alias = { ...board, url: 'https://www.pinterest.com/user/seams/' };
  const file = {
    size: 1200,
    text: async () => JSON.stringify({ ...data, boards: [alias, extra], projects: [createProject()] }),
  };
  fireEvent.change(screen.getByLabelText('Läs Studio 3-profil'), { target: { files: [file] } });
  const button = await screen.findByRole('button', { name: 'Importera valda delar' });
  expect(button.hasAttribute('disabled')).toBe(true);
  expect(JSON.parse(local.get(boardStorageKey)!)).toHaveLength(1);
  for (const label of [/^Pinterest/, /^Teknikfavoriter/]) fireEvent.click(choice(label));
  fireEvent.click(button);
  await screen.findByText(/Importen är klar/);
  expect(JSON.parse(local.get(boardStorageKey)!)).toEqual([{ ...board, name: 'Eget namn' }, extra]);
  expect(JSON.parse(local.get(techniqueKey)!)).toEqual([initialTechnique]);
  expect(restoreDrafts).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});
it('withholds origin shortcuts externally and rejects malformed or oversized imports before project writes', async () => {
  open('example.org:3031', true);
  expect(screen.queryByRole('link')).toBeNull();
  for (const invalid of [
    { boards: [{ name: 'x', url: 'https://example.org/a/b' }] },
    { techniques: [{ ...initialTechnique, width: 0 }] },
    { techniques: Array(51).fill(initialTechnique) },
  ])
    expect(() => parseProfile(JSON.stringify({ ...data, ...invalid }))).toThrow();
  local.set(
    boardStorageKey,
    JSON.stringify(
      Array.from({ length: 40 }, (_, i) => ({
        name: 'B' + i,
        url: 'https://www.pinterest.com/user/board' + i + '/',
      }))
    )
  );
  const selected = {
    boards: true,
    projects: true,
    workshop: false,
    style: false,
    favorites: false,
    references: false,
  };
  await expect(
    restore(
      { selected, local: snapshot(), data: { ...data, projects: [createProject()] } },
      () => true,
      vi.fn()
    )
  ).rejects.toThrow(/40/);
  expect(restoreDrafts).not.toHaveBeenCalled();
});
