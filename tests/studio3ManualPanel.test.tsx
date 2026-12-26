/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import StoneTools from '../app/studio3/layout/StoneTools';
import { add, createProject, layerBase, shape } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import Techniques from '../app/studio3/ideas/TechniqueLab';
import Pinterest from '../app/studio3/ideas/PinterestLinks';
import Library from '../app/studio3/ideas/Library';
import { boardStorageKey } from '../app/studio3/ideas/pinterest';

const btn = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => fireEvent.click(btn(name));
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const storage = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => storage.get(name) ?? null,
    setItem: (name: string, value: string) => storage.set(name, value),
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const source = () => {
  const p = add(
    { ...createProject(), garment: { model: 'boxy', size: 'XL', side: 'back', tone: '#101010' }, layers: [] },
    [layerBase('shape', 'Ros', { width: 50, style: 'hex', rings: [shape('square')], y: 250 })]
  );
  return {
    p,
    scene: assemble(p),
    id: 'l1',
    tracing: false,
    onTrace: vi.fn(),
    clearTrace: vi.fn(),
    change: vi.fn(() => true),
  };
};

it('lets the user manually pick, preview, cancel and accept a single stone with no AI', () => {
  const props = source();
  render(<StoneTools {...props} />);
  click('En sten');
  click('Nästa sten');
  click('Färg för urvalet Rubin');
  click('Förhandsvisa färg');
  expect(props.change).not.toHaveBeenCalled();
  click('Före');
  click('Tillbaka till urvalet');
  click('Förhandsvisa färg');
  click('Godkänn ändring');
  expect(props.change).toHaveBeenCalledTimes(1);
  const result = vi.mocked(props.change).mock.calls[0] as unknown as [typeof props.p, string];
  expect(result[1]).toBe('l2');
  expect(result[0].layers[0].hidden).toBe(true);
  const actual = assemble(result[0]).dots;
  expect(actual[1].color).toBe('#ce143f');
  expect(actual[0].color).toBe(props.scene.dots[0].color);
});
it('prevents accepting a stale stone preview when lasso or project changes', () => {
  const props = source();
  const app = render(<StoneTools {...props} />);
  click('Lasso');
  expect(props.onTrace).toHaveBeenCalledTimes(1);
  app.rerender(
    <StoneTools
      {...props}
      region={[
        { x: -90, y: 220 },
        { x: 0, y: 220 },
        { x: 0, y: 280 },
        { x: -90, y: 280 },
      ]}
    />
  );
  click('Ta bort markerade stenar');
  expect(btn('Godkänn ändring')).toBeTruthy();
  app.rerender(<StoneTools {...source()} />);
  expect(screen.queryByText('Godkänn ändring')).toBeNull();
  expect(props.change).not.toHaveBeenCalled();
});
it('compares two techniques, remembers the selected settings and inserts an editable layer', () => {
  const place = vi.fn();
  const app = render(<Techniques place={place} />);
  click('Välj Tät fyllning');
  click('Spara i Mina tekniker');
  app.unmount();
  render(<Techniques place={place} />);
  fireEvent.change(screen.getByLabelText('Mina tekniker'), { target: { value: '0' } });
  click('Lägg formen på plagget');
  expect(place).toHaveBeenCalledWith(expect.objectContaining({ style: 'hex', kind: 'shape', width: 70 }));
  click('Ta bort från Mina tekniker');
  expect(screen.queryByLabelText('Mina tekniker')).toBeNull();
});
it('edits local Pinterest shortcuts and filters the local collection without visiting Pinterest', async () => {
  const filter = vi.fn();
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  localStorage.setItem(
    boardStorageKey,
    JSON.stringify([{ name: 'Sömmar', url: 'https://se.pinterest.com/user/seams/' }])
  );
  render(<Pinterest current="" filter={filter} />);
  fireEvent.click(screen.getByText(/Pinterest · Mina tavlor/));
  const target = await screen.findByRole('link', { name: 'Sömmar' });
  expect(target.getAttribute('rel')).toBe('noopener noreferrer');
  click('Välj samling · Sömmar');
  expect(filter).toHaveBeenCalledWith('Sömmar');
  click('Ändra tavla · Sömmar');
  fireEvent.change(screen.getByLabelText('Tavlans namn'), { target: { value: 'Fållar' } });
  click('Spara tavla');
  expect(screen.getByRole('link', { name: 'Fållar' })).toBeTruthy();
  expect(fetch).not.toHaveBeenCalled();
});

it.each(['change', 'remove'])('clears the active pin source on shortcut %s', async (action) => {
  const filter = vi.fn();
  const source = vi.fn();
  const url = 'https://se.pinterest.com/user/seams/';
  localStorage.setItem(boardStorageKey, JSON.stringify([{ name: 'Sömmar', url }]));
  const view = render(<Pinterest current="" filter={filter} source={source} />);
  fireEvent.click(screen.getByText(/Pinterest · Mina tavlor/));
  await screen.findByRole('link', { name: 'Sömmar' });
  click('Välj samling · Sömmar');
  expect(source).toHaveBeenCalledWith(url);
  view.rerender(<Pinterest current="Sömmar" filter={filter} source={source} activeSource={url} />);
  click('Ändra tavla · Sömmar');
  if (action === 'remove') click('Ta bort genvägen');
  else {
    fireEvent.change(screen.getByLabelText('Länk till tavlan'), {
      target: { value: 'https://www.pinterest.com/user/other/' },
    });
    click('Spara tavla');
  }
  expect(source).toHaveBeenLastCalledWith('');
  expect(filter).toHaveBeenLastCalledWith('');
});

it('navigates the grid, saves named collections and returns focus to the same tile', async () => {
  const props = { onApply: vi.fn() };
  const view = render(<Library {...props} />);
  const tile = await screen.findByRole('button', { name: 'Fjäril Studio' });
  tile.focus();
  fireEvent.keyDown(tile, { key: 'ArrowRight' });
  expect(document.activeElement).toBe(btn('Hjärta Studio'));
  fireEvent.keyDown(btn('Hjärta Studio'), { key: 'Home' });
  expect(document.activeElement).toBe(tile);
  fireEvent.keyDown(tile, { key: 's' });
  const groups = screen.getByLabelText('Motivsamlingar');
  expect(document.activeElement).toBe(groups);
  fireEvent.change(groups, { target: { value: 'Fest, Denim, Denim' } });
  click('Spara samlingar lokalt');
  fireEvent.keyDown(groups, { key: 'Escape' });
  expect(document.activeElement).toBe(btn('Fjäril Studio'));
  view.unmount();
  render(<Library {...props} />);
  const picker = await screen.findByLabelText('Motivsamling');
  fireEvent.change(picker, { target: { value: 'Denim' } });
  expect(screen.getByText('1 motiv')).toBeTruthy();
  expect(props.onApply).not.toHaveBeenCalled();
});

it('tries up to three motifs on the current garment and only applies the chosen action', async () => {
  const { p } = source();
  const onApply = vi.fn();
  render(<Library onApply={onApply} libraryContext={{ p, active: p.layers[0], zone: '' }} />);
  const tile = await screen.findByRole('button', { name: 'Fjäril Studio' });
  fireEvent.keyDown(tile, { key: 'p' });
  click('Jämför · Hjärta');
  click('Jämför · Rosett');
  expect(btn('Jämför · Flammor').hasAttribute('disabled')).toBe(true);
  click('Jämför 3 motiv på plagget');
  await screen.findByRole('img', { name: 'Så placeras motivet på plagget' });
  click('Närbild');
  click('Nästa jämförelsemotiv');
  fireEvent.click(screen.getByLabelText('Prova i stället för Ros'));
  expect(onApply).not.toHaveBeenCalled();
  expect(p.layers).toHaveLength(1);
  fireEvent.click(await screen.findByRole('button', { name: 'Ersätt Ros' }));
  expect(onApply).toHaveBeenCalledWith([expect.objectContaining({ name: 'Hjärta' })], 'replace');
});
