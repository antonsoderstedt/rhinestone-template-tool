/** @vitest-environment jsdom */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import MyGarments from '../app/studio3/profile/MyGarments';
import PortableProfile from '../app/studio3/profile/PortableProfile';
import { download } from '../app/studio3/storage';
import {
  deleteOwnGarment,
  garmentWithLabel,
  listOwnGarments,
  readableGarments,
  saveOwnGarments,
  type OwnGarment,
} from '../app/studio3/profile/garments';
import { createProject } from '../app/studio3/project';
import { restore, snapshot } from '../app/studio3/profile/transfer';
import { profileFormat } from '../app/studio3/profile/file';

vi.mock('../app/studio3/storage', () => ({ download: vi.fn(), listDrafts: async () => [] }));
vi.mock('../app/studio3/ideas/board', () => ({ listReferences: async () => [] }));
vi.mock('../app/studio3/profile/garments', async (original) => ({
  ...(await original<typeof import('../app/studio3/profile/garments')>()),
  listOwnGarments: vi.fn(),
  saveOwnGarments: vi.fn(),
  deleteOwnGarment: vi.fn(),
}));
const row = (garment: OwnGarment) => ({ garment, key: 'sample', changed: 100 });
const project = createProject();
const label = { brand: 'Pull&Bear', name: 'Denim', size: 'W28' };
const own = garmentWithLabel(project.garment, label, { w: 420.5, h: 990 });

beforeEach(() => {
  vi.mocked(listOwnGarments).mockResolvedValue(readableGarments([]));
  vi.mocked(saveOwnGarments).mockImplementation(async (items) => items.map(row));
  vi.mocked(deleteOwnGarment).mockResolvedValue(undefined);
  vi.stubGlobal('localStorage', { getItem: () => null });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});
function open() {
  const apply = vi.fn();
  render(<MyGarments project={project} apply={apply} preview={() => null} busy={false} writing={() => {}} />);
  return apply;
}
const fill = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
async function complete() {
  fireEvent.click(await screen.findByRole('button', { name: 'Pull&Bear' }));
  expect((screen.getByLabelText('Bredd (mm)') as HTMLInputElement).value).toBe('');
  fill('Modellnamn', 'Denim');
  fill('Etikettstorlek', 'W28');
  fill('Bredd (mm)', '39');
  fill('Höjd (mm)', '990');
  expect(button('Spara och använd').disabled).toBe(true);
  fill('Bredd (mm)', '420,5');
  expect(button('Spara och använd').disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
}
it('saves a copy without changing the active draft and requires an explicit apply', async () => {
  const apply = open();
  await complete();
  fireEvent.click(button('Spara kopia'));
  await screen.findByText('Pull&Bear · Denim · W28');
  expect(apply).not.toHaveBeenCalled();
  expect(saveOwnGarments).toHaveBeenCalledWith([own]);
  fireEvent.click(button('Använd i projekt'));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ garment: own }));
});
it('requires fresh confirmation after the measurements change and preserves the draft on storage failure', async () => {
  const apply = open();
  await complete();
  fill('Bredd (mm)', '430');
  expect(button('Spara och använd').disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox'));
  vi.mocked(saveOwnGarments).mockRejectedValueOnce(new DOMException('QuotaExceededError'));
  fireEvent.click(button('Spara och använd'));
  await screen.findByRole('alert');
  expect(apply).not.toHaveBeenCalled();
  expect((screen.getByLabelText('Bredd (mm)') as HTMLInputElement).value).toBe('430');
});
it('searches stored labels and confirms deletion without changing the project', async () => {
  vi.mocked(listOwnGarments).mockResolvedValue(readableGarments([row(own)]));
  const apply = open();
  await screen.findByText('Pull&Bear · Denim · W28');
  fill('Sök bland mina plagg', 'zara');
  expect(screen.queryByText('Pull&Bear · Denim · W28')).toBeNull();
  fill('Sök bland mina plagg', 'W28');
  fireEvent.click(button('Ta bort Pull&Bear · Denim · W28'));
  expect(deleteOwnGarment).not.toHaveBeenCalled();
  fireEvent.click(button('Ta bort'));
  await waitFor(() => expect(screen.queryByText('Pull&Bear · Denim · W28')).toBeNull());
  expect(deleteOwnGarment).toHaveBeenCalledWith('sample');
  expect(apply).not.toHaveBeenCalled();
});
it('keeps intact garments available for use and backup when a local row is unreadable', async () => {
  const bad = { ...row(own), key: 'bad', garment: { ...own, measurement: { w: 0, h: 990 } } };
  const rows = [bad, row(own)];
  const result = readableGarments(rows);
  expect(result.items).toEqual([row(own)]);
  expect(result.warning).toContain('Ett sparat plagg kunde inte läsas');
  vi.mocked(listOwnGarments).mockResolvedValue(result);
  const apply = open();
  await screen.findByText(result.warning);
  fireEvent.click(button('Använd i projekt'));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ garment: own }));
  cleanup();

  render(<PortableProfile p={project} refresh={() => {}} onWriting={() => {}} />);
  await screen.findByText(result.warning);
  fireEvent.click(screen.getByRole('checkbox', { name: /^Lager/ }));
  fireEvent.click(screen.getByRole('checkbox', { name: /^Mina plagg/ }));
  fireEvent.click(button('Hämta profilfil'));
  await waitFor(() => expect(download).toHaveBeenCalledOnce());
  expect(JSON.parse(String(vi.mocked(download).mock.calls[0][0]))).toEqual({
    format: profileFormat,
    garments: [own],
  });
  expect(rows[0].garment.measurement.w).toBe(0);
  expect(deleteOwnGarment).not.toHaveBeenCalled();
});
it('imports personal garments only when selected and reports completion after successful storage', async () => {
  const selected = { style: false, projects: false, workshop: false, references: false, favorites: false };
  const source = {
    local: snapshot(),
    data: { format: profileFormat as typeof profileFormat, garments: [own] },
  };
  const done = vi.fn();
  await restore({ ...source, selected }, () => true, done);
  expect(saveOwnGarments).not.toHaveBeenCalled();
  vi.mocked(saveOwnGarments).mockRejectedValueOnce(new Error('full'));
  await expect(
    restore({ ...source, selected: { ...selected, garments: true } }, () => true, done)
  ).rejects.toThrow('full');
  expect(done).not.toHaveBeenCalled();
  await restore({ ...source, selected: { ...selected, garments: true } }, () => true, done);
  expect(done).toHaveBeenCalledWith('garments');
});
