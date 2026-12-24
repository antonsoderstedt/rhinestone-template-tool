/** @vitest-environment jsdom */
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { add, createProject, layerBase } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { Fabric } from '../app/studio3/Panels';
import { loadWorkshop } from '../app/studio3/production/local';
import Review from '../app/studio3/production/Production';

vi.mock('../app/studio3/lettering', () => ({
  makeText: async () => ({ rings: [[{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }]] }),
}));
vi.mock('../app/studio3/preview/GroundArt', () => ({ default: () => null }));

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const open = (name: string) => fireEvent.click(button(name));
function edit(name: RegExp, value: string) {
  const input = screen.getByLabelText(name);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}
function fixture() {
  return add({ ...createProject(), layers: [], garment: { model: 'boxy', size: 'XL', side: 'front', tone: '#222222' } },
    [layerBase('dots', 'En sten', { y: 225, dots: [{ x: 0, y: 0, ss: 'SS6', color: '#ff1111', d: 2.54 }] })]);
}

beforeEach(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('updates local workshop values, records an explicit withdrawal and undoes it', () => {
  const p = fixture(), change = vi.fn();
  render(createElement(Review, { p, scene: assemble(p), change }));
  expect(screen.getByText(/Geometrin kontrollerad/)).toBeTruthy();
  open('Material & lager');
  edit(/I lager SS6/, '25');
  edit(/Pris per 100 SS6/, '4,20');
  const key = 'SS6/#ff1111';
  expect(loadWorkshop(localStorage).value.inventory[key]).toMatchObject({ available: 25, per100: 4.2 });
  open('Bokför förbrukning');
  expect(loadWorkshop(localStorage).value.inventory[key].available).toBe(25);
  open('Bekräfta uttag');
  expect(loadWorkshop(localStorage).value.inventory[key].available).toBe(24);
  open('Placering');
  open('Material & lager');
  open('Ångra uttag');
  expect(loadWorkshop(localStorage).value.inventory[key].available).toBe(25);
  expect(change).not.toHaveBeenCalled();
});

it('navigates to a blocking layer on the other side and keeps project recovery available', () => {
  const p = fixture(), locate = vi.fn();
  p.layers[0].x = 1400;
  render(createElement(Review, { p, scene: assemble(p), change: vi.fn(), onLocate: locate }));
  expect((button(/Hämta provmallar/) as HTMLButtonElement).disabled).toBe(true);
  expect((button('Spara redigerbart projekt') as HTMLButtonElement).disabled).toBe(false);
  fireEvent.click(button(/Visa En sten/));
  expect(locate).toHaveBeenCalledWith('back', 'l1');
});

it('keeps a test result local and requires explicit opt-in for each export session', () => {
  const p = fixture();
  const show = () => render(createElement(Review, { p, scene: assemble(p), change: vi.fn() }));
  show();
  open('Provskärning');
  fireEvent.change(screen.getByLabelText('Bäst passning SS6'), { target: { value: '2.59' } });
  expect(loadWorkshop(localStorage).value.samples.SS6.diameter).toBe(2.59);
  const check = () => screen.getByRole('checkbox', { name: /Använd valda provmått/ }) as HTMLInputElement;
  expect(check().checked).toBe(false);
  fireEvent.click(check());
  expect(check().checked).toBe(true);
  cleanup();
  show();
  open('Provskärning');
  expect(check().checked).toBe(false);
  expect((screen.getByLabelText('Bäst passning SS6') as HTMLSelectElement).value).toBe('2.59');
});

it('checks names before opening a separate editable copy and leaves the source intact', async () => {
  const p = fixture();
  p.layers.push(layerBase('text', 'Mall', {
    id: 'l2', material: 'vinyl', side: 'front', text: 'Mall', font: 'archivo-black', width: 42, y: 290,
    rings: [[{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }]],
  }));
  const before = structuredClone(p);
  const change = vi.fn(), onCopy = vi.fn();
  render(createElement(Review, { p, scene: assemble(p), change, onCopy }));
  open('Namnlista');
  const list = screen.getByLabelText('Namn eller CSV');
  fireEvent.change(list, { target: { value: 'Namn;Nr\nTina;1\nOlav;2' } });
  open('Kontrollera namn');
  await screen.findByRole('button', { name: /Hämta 2 projekt/ });
  expect(onCopy).not.toHaveBeenCalled();
  fireEvent.click(button('Öppna Tina som kopia'));
  expect(onCopy.mock.calls[0][0].layers[1].text).toBe('Tina');
  expect(change).not.toHaveBeenCalled();
  expect(p).toEqual(before);
  fireEvent.change(list, { target: { value: 'Nina' } });
  expect(screen.queryByRole('button', { name: /Hämta 2 projekt/ })).toBeNull();
});

it('previews each infill colour on the fabric before adding it to the project', () => {
  const p = { ...fixture(), layers: [] }, change = vi.fn();
  render(createElement(Fabric, { p, change }));
  const choose = (name: string, value: string) =>
    fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
  expect(screen.queryByRole('img', { name: /Färgprov/ })).toBeNull();
  choose('Mönster', 'infill');
  open('Färg SS10 Rubin');
  open('Accent SS6 Guld');
  const preview = () => screen.getByRole('img', { name: /Färgprov/ });
  const pair = (size: string) => preview().querySelector('circle[data-ss="' + size + '"]')?.getAttribute('fill');
  expect(pair('SS10')).toBe('#ce143f');
  expect(pair('SS6')).toBe('#f8ce77');
  open('Byt plats');
  expect(pair('SS10')).toBe('#f8ce77');
  expect(pair('SS6')).toBe('#ce143f');
  open('Byt plats');
  choose('Storlek', 'SS6');
  expect(pair('SS6')).toBe('#ce143f');
  expect(pair('SS10')).toBe('#f8ce77');
  choose('Storlek', 'SS16');
  expect(pair('SS16')).toBe('#ce143f');
  expect(pair('SS6')).toBe('#f8ce77');
  expect(change).not.toHaveBeenCalled();
  open('Lägg till på hela sidan');
  const scene = assemble(change.mock.calls[0][0]);
  expect(scene.errors).toEqual([]);
  expect(new Set(scene.dots.map(d => [d.ss, d.color].join(' ')))).toEqual(new Set(['SS16 #ce143f', 'SS6 #f8ce77']));
  choose('Mönster', 'hex');
  expect(screen.queryByRole('img', { name: /Färgprov/ })).toBeNull();
});
