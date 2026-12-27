/** @vitest-environment jsdom */
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import Inspector from '../app/studio3/Inspector';
import { add, createProject, layerBase, nice, shape, type Layer, type Project } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';

function panel(extra: Partial<Layer> = {}) {
  const layer = layerBase('shape', 'Stjärna', {
    rings: [shape('star')],
    y: 240,
    width: 96,
    style: 'rings',
    ...extra,
  });
  const p = add(
    { ...createProject(), garment: { model: 'boxy', tone: '#332244', size: 'XL', side: 'back' }, layers: [] },
    [layer],
  );
  const scene = assemble(p);
  const change = vi.fn<(project: Project, id?: string) => void>();
  render(
    createElement(Inspector, {
      p,
      scene,
      id: 'l1',
      change,
      copy: vi.fn(),
      close: vi.fn(),
      select: vi.fn(),
      remove: vi.fn(),
      review: vi.fn(),
    }),
  );
  return { p, scene, change };
}
afterEach(cleanup);
it('only offers all-over accent colours for an actual two-colour field', () => {
  panel({ kind: 'fabric', style: 'pave', limit: 150 });
  expect(screen.queryByRole('button', { name: 'Accent Rosa' })).toBeNull();
  cleanup();
  panel({ kind: 'fabric', style: 'infill', limit: 150 });
  expect(screen.getByRole('button', { name: 'Accent Rosa' })).toBeTruthy();
});
it('offers the new fills and deterministic variants on a shape', () => {
  const { change } = panel();
  const options = screen.getByRole('combobox', { name: 'Fyllning' });
  for (const style of ['infill', 'spiral', 'rings', 'fadeRadial']) {
    expect(options.querySelector('option[value="' + style + '"]')).toBeTruthy();
    fireEvent.change(options, { target: { value: style } });
    expect(change.mock.lastCall?.[0].layers[0].style).toBe(style);
  }
  fireEvent.click(screen.getByRole('button', { name: 'Ny fördelning' }));
  expect(change.mock.lastCall?.[0].layers[0].seed).toBe(8);
});
it('shows the real hole metrics including a locked pair without enabling edits', async () => {
  const { change, scene } = panel({ x: -88, style: 'infill', pair: true, locked: true });
  fireEvent.click(screen.getByText(/Mått och kvalitet/));
  expect(await screen.findByText('Minsta avstånd mellan hål')).toBeTruthy();
  expect(screen.getByText('Skärlängd för hål')).toBeTruthy();
  expect(screen.getByText(nice(scene.dots.length) + ' stenar')).toBeTruthy();
  expect(screen.queryByRole('combobox', { name: 'Fyllning' })).toBeNull();
  expect(change).not.toHaveBeenCalled();
});
it('creates just one contour after explicit choice and keeps the original', () => {
  const { p, change } = panel({ material: 'vinyl' });
  fireEvent.change(screen.getByRole('combobox', { name: 'Kontursten' }), { target: { value: 'SS10' } });
  const field = screen.getByRole('spinbutton', { name: 'Avstånd (mm)' });
  fireEvent.change(field, { target: { value: '1.5' } });
  fireEvent.blur(field);
  expect(change).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Lägg till strasskontur' }));
  expect(change).toHaveBeenCalledTimes(1);
  const [next, id] = change.mock.calls[0];
  expect(next.layers[0]).toBe(p.layers[0]);
  expect(next.layers[1]).toMatchObject({ id, material: 'stone', style: 'contour', ss: 'SS10' });
});
it('shows a visible refusal without inserting unsafe stones', () => {
  const { change } = panel({ material: 'vinyl', x: 1200 });
  fireEvent.click(screen.getByRole('button', { name: 'Lägg till strasskontur' }));
  expect(screen.getByRole('alert').textContent).toMatch(/utanför/);
  expect(change).not.toHaveBeenCalled();
});
