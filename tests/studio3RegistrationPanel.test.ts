/** @vitest-environment jsdom */
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { add, createProject, layerBase, shape, type Project } from '../app/studio3/project';
import {
  buildHtvDesignEntry,
  EMPTY_WORKSPACE_VAULT,
  WORKSPACE_VAULT_STORAGE_KEY,
} from '../app/lib/workspaceVault';
import { DEFAULT_HTV_STATE, createHtvVectorLayer } from '../app/htv/HtvState';
import { download, listDrafts, type Draft } from '../app/studio3/storage';
import Studio3Combine from '../app/combine/Studio3Combine';
import RegistrationPanel from '../app/studio3/registration/RegistrationPanel';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('../app/studio3/storage', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../app/studio3/storage')>()),
  download: vi.fn(),
  listDrafts: vi.fn(),
}));

const create = (revision = '1'): Draft => {
  const logo = layerBase('shape', 'Test', {
    material: 'vinyl',
    x: 0,
    y: 200,
    width: 40,
    rings: [shape('square')],
    color: '#7a415b',
  });
  const project = add(
    { ...createProject(), layers: [], garment: { model: 'boxy', size: 'XL', side: 'back', tone: '#292438' } },
    [logo, { ...logo, side: 'front', width: revision === '1' ? 20 : 52 }],
  );
  return { key: 'test', revision, project, changed: 2 };
};
const getButton = (name: RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: RegExp) => fireEvent.click(getButton(name));
const component = () =>
  createElement(Studio3Combine, { projectKey: 'test', revision: '1', htv: '', close: vi.fn() });
beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.mocked(listDrafts).mockResolvedValue([create()]);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

it('stops a changed front even when the visible side is the back and requires a new review before export', async () => {
  render(component());
  expect(await screen.findByText('Bak · 1 ark')).toBeTruthy();
  expect(screen.getByText('Fram · 1 ark')).toBeTruthy();
  expect(screen.getByText(/22 × 22 mm/)).toBeTruthy();
  vi.mocked(listDrafts).mockResolvedValue([create('2')]);
  click(/Hämta provpaket/);
  await waitFor(() => expect(getButton(/Hämta provpaket/).disabled).toBe(true));
  expect(download).not.toHaveBeenCalled();
  click(/Läs in senaste versionen/);
  expect(screen.getByText(/54 × 54 mm/)).toBeTruthy();
  expect(getButton(/Hämta provpaket/).disabled).toBe(false);
  click(/Hämta provpaket/);
  await waitFor(() => expect(download).toHaveBeenCalledOnce());
});
it('also rechecks on focus and never exports a missing draft', async () => {
  render(component());
  await screen.findByText('Bak · 1 ark');
  vi.mocked(listDrafts).mockResolvedValue([]);
  fireEvent.focus(window);
  await waitFor(() => expect(getButton(/Hämta provpaket/).disabled).toBe(true));
  expect(screen.queryByRole('button', { name: /Läs in senaste versionen/ })).toBeNull();
});
it('accepts one HTV copy only after review and flags a later change to the saved source', async () => {
  const vector = createHtvVectorLayer({
    id: 'a',
    polylines: [
      {
        points: [
          { x: 0, y: 0 },
          { x: 17, y: 0 },
          { x: 17, y: 11 },
        ],
        closed: true,
      },
    ],
    naturalWidthMm: 17,
    naturalHeightMm: 11,
    sourceKind: 'svg-upload',
  });
  const design = buildHtvDesignEntry({ ...DEFAULT_HTV_STATE, layers: [vector] });
  const update = () =>
    localStorage.setItem(
      WORKSPACE_VAULT_STORAGE_KEY,
      JSON.stringify({ ...EMPTY_WORKSPACE_VAULT, htvDesigns: [design] }),
    );
  update();
  history.replaceState(null, '', '/studio3?htv=' + design.designId);
  const change = vi.fn<(p: Project) => boolean>(() => true);
  const panel = (p: Project) => createElement(RegistrationPanel, { p, id: '', projectKey: 'test', change });
  const { rerender } = render(panel(create().project));
  await screen.findByRole('button', { name: /Kontrollera kopian/ });
  click(/Kontrollera kopian/);
  await screen.findByRole('button', { name: /Lägg till lager/ });
  expect(change).not.toHaveBeenCalled();
  click(/Lägg till lager/);
  expect(change).toHaveBeenCalledOnce();
  const next = change.mock.calls[0][0];
  expect(next.layers[2].side).toBe('front');
  rerender(panel(next));
  design.snapshot.layers[0].x = 14;
  update();
  fireEvent.focus(window);
  expect(await screen.findByText(/HTV-projektet .* har ändrats/)).toBeTruthy();
  expect(getButton(/Hämta provpaket/).disabled).toBe(true);
  click(/Frigör och behåll kopian/);
  expect(change.mock.calls[1][0].registration?.sources).toHaveLength(0);
});
it('opens Kombinera via a verified key and revision and refuses a stale tab', async () => {
  const panel = (p: Project) =>
    createElement(RegistrationPanel, { p, id: '', projectKey: 'test', change: vi.fn() });
  const { rerender } = render(panel(create().project));
  click(/Öppna i Kombinera/);
  await waitFor(() => expect(push).toHaveBeenCalledWith('/combine?studio3=test&revision=1'));
  rerender(panel(create('2').project));
  click(/Öppna i Kombinera/);
  expect(await screen.findByText(/Vänta tills projektet/)).toBeTruthy();
  expect(push).toHaveBeenCalledOnce();
});

it('reviews and cancels a refresh, rejects changes during review and commits only the approved version', async () => {
  const { vinylCopy } = await import('../app/studio3/registration/handoff');
  const vector = createHtvVectorLayer({
    id: 'a',
    naturalWidthMm: 17,
    naturalHeightMm: 11,
    sourceKind: 'svg-upload',
    polylines: [
      {
        points: [
          { x: 0, y: 0 },
          { x: 17, y: 0 },
          { x: 17, y: 11 },
        ],
        closed: true,
      },
    ],
  });
  const design = buildHtvDesignEntry({ ...DEFAULT_HTV_STATE, layers: [vector] });
  const p = await vinylCopy(create().project, design, 'full-front', 'front', 'free');
  const change = vi.fn<(p: Project) => boolean>(() => true);
  const update = (scale: number) => {
    design.snapshot.layers[0].scale = scale;
    localStorage.setItem(
      WORKSPACE_VAULT_STORAGE_KEY,
      JSON.stringify({ ...EMPTY_WORKSPACE_VAULT, htvDesigns: [design] }),
    );
  };
  update(2);
  render(createElement(RegistrationPanel, { p, change, id: '', projectKey: 'test' }));
  async function checkPreview() {
    fireEvent.click(await screen.findByRole('button', { name: /Jämför med sparad HTV/ }));
    await screen.findByRole('img', { name: 'Ny HTV-version' });
  }
  await checkPreview();
  click(/Avbryt uppdatering/);
  expect(change).not.toHaveBeenCalled();
  await checkPreview();
  update(3);
  click(/Uppdatera HTV-kopian/);
  expect(change).not.toHaveBeenCalled();
  expect(screen.getByText(/Källan ändrades igen/)).toBeTruthy();
  fireEvent.focus(window);
  await checkPreview();
  click(/Uppdatera HTV-kopian/);
  expect(change).toHaveBeenCalledOnce();
  expect(change.mock.calls[0][0].layers.at(-1)?.width).toBeCloseTo(51);
});
