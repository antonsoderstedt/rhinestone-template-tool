/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { initialDesign } from '../app/studio3/alphabets/data';
import { planLetters } from '../app/studio3/alphabets/build';
import WordTools from '../app/studio3/alphabets/WordTools';
import { add, createProject, layerBase, parseProject, type Project } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';

const blank: Project = {
  ...createProject(),
  garment: { model: 'boxy', size: 'XL', tone: '#442831', side: 'back' },
  layers: [],
};
const design = { ...initialDesign, source: 'studio:studio-block', word: 'LILLY' };
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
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
it('turns offline Studio Block into a seam word, reopens and splits all five occurrences', async () => {
  const plan = await planLetters(design);
  if (plan.kind !== 'cards') throw Error('Saknar tecken.');
  const props = { p: blank, id: '', design, change, parts: plan.parts, dots: plan.dots };
  const view = render(<WordTools {...props} />);
  click('Följ söm');
  fireEvent.change(screen.getByLabelText('Sömbredd (mm)'), { target: { value: '5' } });
  expect(screen.getByRole('alert').textContent).toContain('för kort');
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Sömbredd (mm)'), { target: { value: '180' } });
  click('Lägg ordet längs söm');
  expect(change).toHaveBeenCalledOnce();
  const placed = parseProject(JSON.stringify(change.mock.calls[0][0]));
  const { id, letterDesign } = placed.layers[0];
  expect(letterDesign?.seam?.guide).toHaveLength(65);
  view.unmount();
  render(<WordTools {...props} p={placed} id={id} design={letterDesign!} />);
  click('Dela ord');
  click('Lägg till 5 bokstavslager');
  const result = change.mock.calls[1][0];
  expect(result.layers.slice(1).map((l) => l.name)).toEqual(['1 · L', '2 · I', '3 · L', '4 · L', '5 · Y']);
  expect(assemble(result).dots).toHaveLength(plan.dots.length);
  expect(assemble(result).errors).toHaveLength(0);
});
it('keeps a drawn stroke in the original project and explicitly hides it on approval', async () => {
  const p = add(blank, [
    layerBase('stroke', 'Söm på bröstet', {
      x: 0,
      y: 280,
      width: 220,
      rings: [
        [
          { x: -110, y: 0 },
          { x: 0, y: 18 },
          { x: 110, y: 0 },
        ],
      ],
    }),
  ]);
  const plan = await planLetters(design);
  if (plan.kind !== 'cards') throw Error('Saknar tecken.');
  render(
    <WordTools
      p={p}
      id={p.layers[0].id}
      design={design}
      change={change}
      parts={plan.parts}
      dots={plan.dots}
    />,
  );
  click('Följ söm');
  expect(screen.getByText(/Penseldraget döljs/)).toBeTruthy();
  click('Lägg ordet längs söm');
  expect(p.layers[0].hidden).toBe(false);
  expect(change.mock.calls[0][0].layers[0].hidden).toBe(true);
});
