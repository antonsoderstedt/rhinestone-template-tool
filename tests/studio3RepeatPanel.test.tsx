/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import RepeatPanel from '../app/studio3/repeat/RepeatPanel';
import { add, createProject, layerBase, parseProject, type Project } from '../app/studio3/project';
import { productionPlan } from '../app/studio3/export';
import { detachSlot } from '../app/studio3/repeat/model';
import { assemble } from '../app/studio3/scene';

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (name: string) => fireEvent.click(button(name));
const set = (name: string, value: string) =>
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
const empty: Project = {
  ...createProject(),
  garment: { model: 'boxy', size: 'XL', tone: '#ffffff', side: 'back' },
  layers: [],
};
const apply = 'Lägg till på plagget';
const change = vi.fn<(p: Project, id?: string) => boolean>(() => true);

beforeEach(() => {
  change.mockClear();
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  expect(fetch).not.toHaveBeenCalled();
  cleanup();
  vi.unstubAllGlobals();
});

it('offers a valid first action in the demo project and checks the final seam as a user moves a control', () => {
  render(<RepeatPanel p={createProject()} id="l1" change={change} />);
  expect(screen.queryByRole('alert')?.textContent).toBeUndefined();
  expect(button(apply).disabled).toBe(false);
  set('Bana', 'ring');
  set('Antal kopior', '8');
  set('Diameter (mm)', '10');
  expect(screen.getByRole('alert').textContent).toContain('för tätt');
  expect(button(apply).disabled).toBe(true);
  expect(change).not.toHaveBeenCalled();
  set('Diameter (mm)', '70');
  click(apply);
  expect(change).toHaveBeenCalledTimes(1);
  expect(assemble(change.mock.calls[0][0]).errors).toHaveLength(0);
});
it('previews, saves, reopens, edits linked copies, undoes and releases a single instance', () => {
  const { rerender } = render(<RepeatPanel p={empty} id="" change={change} />);
  click(apply);
  const p = parseProject(JSON.stringify(change.mock.calls[0][0]));
  const id = p.layers[0].id;
  rerender(<RepeatPanel p={p} id={id} change={change} />);
  set('Bana', 'line');
  click('Uppdatera mönstret');
  const straight = change.mock.calls[1][0];
  expect(straight.layers).toHaveLength(1);
  rerender(<RepeatPanel p={straight} id={id} change={change} />);
  expect((screen.getByLabelText('Bana') as HTMLSelectElement).value).toBe('line');
  rerender(<RepeatPanel p={p} id={id} change={change} />);
  expect((screen.getByLabelText('Bana') as HTMLSelectElement).value).toBe('neck');
  fireEvent.click(screen.getByText('Frigör en kopia'));
  set('Kopia att frigöra', '4');
  click('Frigör kopia 4');
  const detached = change.mock.calls[2][0];
  expect(detached.layers).toHaveLength(2);
  expect(detached.layers[0].repeat?.detached).toEqual([3]);
  expect(detached.layers[1].repeat).toBeUndefined();
});
it('requires explicit acceptance of 95 places and keeps the actual 67/19/9 mix', () => {
  render(<RepeatPanel p={empty} id="" change={change} />);
  click('Strössel');
  set('Bredd (mm)', '93.1');
  set('Höjd (mm)', '24.5');
  expect(screen.getByText(/95 av 100/).textContent).toMatch(/67.*19.*9/);
  expect(button(apply).disabled).toBe(true);
  fireEvent.click(screen.getByLabelText(/Godkänn 95/));
  click(apply);
  expect(change.mock.calls[0][0].layers[0].dots).toHaveLength(95);
});
it('stores a single board override and independent stops without any model', () => {
  render(<RepeatPanel p={empty} id="" change={change} />);
  click('Schack');
  set('Platsnummer', '4');
  set('Färg', '#cf43ab');
  set('Storlek', 'SS8');
  click(apply);
  expect(change.mock.calls[0][0].layers[0].dots?.[3]).toMatchObject({ ss: 'SS8', color: '#cf43ab' });
  click('Stenrad');
  click('V · fem storlekar');
  fireEvent.click(screen.getByText('Storlek · 5 stopp'));
  set('Läge för Storlek 2', '26');
  click(apply);
  const row = change.mock.calls[1][0].layers[0];
  expect(row.repeat?.sizes[1].at).toBe(26);
  expect(new Set(row.dots?.map((d) => d.ss)).size).toBe(5);
});
it('requires explicit approval to move any stone', async () => {
  const dots = Array.from({ length: 21 }, (_, i) => ({
    x: (i - 10) * 3.1,
    y: 0,
    ss: 'SS6',
    d: 2.44,
    color: '#ffffff',
  }));
  const p = add(empty, [
    layerBase('dots', 'Rad', { x: 0, y: 250, side: 'back', dots, width: 64.44, limit: 21 }),
  ]);
  render(<RepeatPanel p={p} id={p.layers[0].id} change={change} />);
  fireEvent.click(screen.getByText('Byt storlek och jämför avstånd'));
  await screen.findByText(/21 stenar blir för täta/);
  const commit = 'Använd SS10 på en kopia';
  click('Förslag');
  expect(button(commit).disabled).toBe(true);
  expect(change).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText(/Jag godkänner/));
  click(commit);
  const after = change.mock.calls[0][0];
  expect(after.layers[0].hidden).toBe(true);
  expect(after.layers[1].dots?.every((d) => d.ss === 'SS10')).toBe(true);
  expect(p.layers[0].dots).toEqual(dots);
});
it('reuses a named master as an independent group in another project', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
  const first = render(<RepeatPanel p={empty} id="" change={change} />);
  set('Bana', 'ring');
  set('Antal kopior', '8');
  fireEvent.click(screen.getByText('Mina favoriter · 0'));
  set('Namn på favorit', 'Vinterkrans');
  click('Spara favorit');
  expect(change).not.toHaveBeenCalled();
  first.unmount();
  render(<RepeatPanel p={createProject()} id="" change={change} />);
  fireEvent.click(screen.getByText('Mina favoriter · 1'));
  click('Vinterkrans');
  click(apply);
  expect(change.mock.calls[0][0].layers.at(-1)?.repeat).toMatchObject({
    route: 'ring',
    count: 8,
    detached: [],
  });
});
it('turns an existing physical stroke into an adjustable path and preserves its absolute position', () => {
  const p = add(empty, [
    layerBase('stroke', 'Linje', {
      x: 0,
      y: 250,
      side: 'back',
      width: 80,
      rings: [
        [
          { x: -40, y: 0 },
          { x: 40, y: 0 },
        ],
      ],
    }),
  ]);
  render(<RepeatPanel p={p} id={p.layers[0].id} change={change} />);
  click('Stenrad');
  click('Följ markerat penseldrag');
  click(apply);
  const next = change.mock.calls[0][0];
  expect(next.layers[0].hidden).toBe(true);
  expect(next.layers[1].repeat?.route).toBe('guide');
  const dots = assemble(next).dots;
  expect(dots.length).toBeGreaterThan(12);
  expect(dots.every((v) => Math.abs(v.y - 250) < 1e-6)).toBe(true);
  expect(dots[0].x).toBeCloseTo(-40);
});
it('lets the user restore an externally resized repeat only after approving the replacement', () => {
  const view = render(<RepeatPanel p={empty} id="" change={change} />);
  click(apply);
  const p = change.mock.calls[0][0];
  const layer = p.layers[0];
  const resized = { ...p, layers: [{ ...layer, width: layer.width * 1.1 }] };
  view.rerender(<RepeatPanel p={resized} id={layer.id} change={change} />);
  expect(button('Uppdatera mönstret').disabled).toBe(true);
  fireEvent.click(screen.getByLabelText(/Stenarna har ändrats utanför verktyget/));
  expect(button('Uppdatera mönstret').disabled).toBe(false);
  click('Uppdatera mönstret');
  const restored = change.mock.calls[1][0];
  expect(restored.layers[0].width).toBeCloseTo(layer.width);
  expect(assemble(restored).dots).toEqual(assemble(p).dots);
  view.rerender(<RepeatPanel p={restored} id={layer.id} change={change} />);
  expect(button('Uppdatera mönstret').disabled).toBe(true);
});
it('preserves released copy three through a tile preview and a temporary count reduction', () => {
  const view = render(<RepeatPanel p={empty} id="" change={change} />);
  click(apply);
  const p = change.mock.calls[0][0],
    id = p.layers[0].id;
  const detached = detachSlot(p, id, 2);
  const moved = {
    ...detached.p,
    layers: detached.p.layers.map((l) => (l.id === detached.id ? { ...l, y: 390 } : l)),
  };
  view.rerender(<RepeatPanel p={moved} id={id} change={change} />);
  set('Bana', 'tile');
  set('Kolumner', '1');
  set('Rader', '1');
  set('Bana', 'neck');
  click('Uppdatera mönstret');
  const next = change.mock.calls[1][0];
  expect(next.layers[0].repeat?.detached).toEqual([2]);
  expect(next.layers[1].y).toBe(390);
  expect(assemble(next).dots).toHaveLength(35);
  const exported = productionPlan(next);
  expect(exported.errors).toHaveLength(0);
  expect(
    exported.files
      .filter((f) => f.name.includes('/strass/'))
      .reduce((n, f) => n + (f.data.match(/<circle\b/g)?.length ?? 0), 0),
  ).toBe(35);
});
