/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import LayoutPanel from '../app/studio3/layout/LayoutPanel';
import { combineLayers } from '../app/studio3/layout/combine';
import Review from '../app/studio3/production/Production';
import { add, createProject, layerBase, parseProject, shape } from '../app/studio3/project';
import { assemble, dotBounds } from '../app/studio3/scene';

vi.mock('../app/studio3/preview/GroundArt', () => ({ default: () => null }));

function fixture() {
  const dots = [-36, -30.5, 0, 30.5, 36].map(x => ({ x, y: 0, ss: 'SS6', d: 2.54, color: '#ad65c7' }));
  return add(
    { ...createProject(), garment: { model: 'boxy', size: 'XL', tone: '#363348', side: 'back' }, layers: [] },
    [
      layerBase('dots', 'Rad', { y: 250, width: dotBounds(dots).w, dots }),
      layerBase('shape', 'Kvadrat', { width: 60, y: 250, rings: [shape('square')] }),
    ]
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('explains whole-hole clearance before punching and keeps centre selection distinct', () => {
  const p = fixture();
  const change = vi.fn();
  render(<LayoutPanel p={p} scene={assemble(p)} id="l1" change={change} />);
  fireEvent.click(screen.getByLabelText('Kvadrat'));
  const picker = screen.getByLabelText('Kombinera lager');
  fireEvent.change(picker, { target: { value: 'mask' } });
  expect(screen.getByText(/Stenens mitt/)).toBeTruthy();
  fireEvent.change(picker, { target: { value: 'punch' } });
  expect(screen.queryByText(/Stenens mitt/)).toBeNull();
  expect(screen.getByText(/hela skärhålet/).textContent).toContain('största provmåttet');
  expect(change).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Stansa ut med övre lagret' }));
  expect(assemble(change.mock.calls[0][0]).dots.map(d => d.x)).toEqual([-36, 36]);
});

it.each(['Stansa ut med övre lagret', 'Utstansade stenar'])('warns before export of old %s without modifying or blocking the layer', name => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  const p = fixture();
  const current = combineLayers(p, ['l1', 'l2'], 'punch').p;
  const old = parseProject(JSON.stringify(current));
  // Files made before editable masks only retained the result and its name.
  delete old.layers[2].punch;
  const dots = p.layers[0].dots!.filter(d => d.x !== 0);
  old.layers[2] = { ...old.layers[2], name, dots, limit: dots.length };
  const original = structuredClone(old);
  const change = vi.fn();
  const panel = (project: typeof p) => <Review p={project} scene={assemble(project)} change={change} />;
  const { rerender } = render(panel(old));
  expect(screen.getByText(/Äldre utstansning/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Skärark' }));
  expect(screen.getByText(/Äldre utstansning/)).toBeTruthy();
  expect((screen.getByRole('button', { name: /Hämta provmallar/ }) as HTMLButtonElement).disabled).toBe(false);
  expect(change).not.toHaveBeenCalled();
  expect(old).toEqual(original);
  rerender(panel(current));
  expect(screen.queryByText(/Äldre utstansning/)).toBeNull();
});
