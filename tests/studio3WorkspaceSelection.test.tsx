/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useState } from 'react';
import Inspector from '../app/studio3/Inspector';
import LayoutPanel from '../app/studio3/layout/LayoutPanel';
import LetterControls from '../app/studio3/LetterControls';
import { add, createProject, layerBase, shape, type Project } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { initialDesign, type LetterDesign } from '../app/studio3/alphabets/data';
import { planLetters, placeLetters } from '../app/studio3/alphabets/build';

afterEach(cleanup);

function Sample({ close }: { close: () => void }) {
  const [p, setProject] = useState(() =>
    add(
      { ...createProject(), layers: [] },
      ['Måne', 'Sol', 'Jord'].map((name, i) =>
        layerBase('shape', name, {
          x: -100,
          y: 280 + i * 70,
          rings: [shape('square')],
          material: 'vinyl',
          width: 40,
          color: i === 2 ? '#aabbcc' : '#112233',
        })
      )
    )
  );
  const [ids, pick] = useState(['l1']);
  const props = {
    id: ids[0] ?? '',
    p,
    scene: assemble(p),
    selectedIds: ids,
    pickMany: pick,
    toggleSelection: (id: string) => pick(ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]),
    change: (next: Project) => {
      setProject(next);
      return true;
    },
  };
  return (
    <>
      <div data-testid="layout">
        <LayoutPanel {...props} />
      </div>
      <Inspector
        {...props}
        select={(id) => pick([id])}
        close={close}
        copy={vi.fn()}
        remove={vi.fn()}
        review={vi.fn()}
      />
    </>
  );
}

it('shares the active selection across panels and hides single-item edits while grouping', () => {
  const close = vi.fn();
  render(<Sample close={close} />);
  const right = within(screen.getByRole('complementary', { name: 'Lager och egenskaper' }));
  const left = within(screen.getByTestId('layout'));
  expect(right.getByLabelText('Bredd (mm)')).toBeTruthy();
  fireEvent.click(right.getByRole('button', { name: /^Sol\s*Vinyl/ }), { shiftKey: true });
  expect(right.queryByLabelText('Bredd (mm)')).toBeNull();
  expect(right.getByText('2 lager markerade')).toBeTruthy();
  expect(left.getByText('2 av 3 lager')).toBeTruthy();
  fireEvent.click(right.getByRole('button', { name: 'Gruppera markerade lager' }));
  expect(left.getByRole<HTMLButtonElement>('button', { name: 'Dela upp' }).disabled).toBe(false);
  fireEvent.click(left.getByRole('button', { name: 'Dela upp' }));
  fireEvent.click(right.getByRole('checkbox', { name: /Markera Sol/ }));
  expect(left.getByText('1 av 3 lager')).toBeTruthy();
  fireEvent.click(left.getByRole('button', { name: 'Markera alla' }));
  expect(right.getByText('3 lager markerade')).toBeTruthy();
  fireEvent.click(right.getByRole('button', { name: 'Stäng egenskaper' }));
  expect(close).toHaveBeenCalledOnce();
});

it('switches tabs by keyboard and selects actual visible materials rather than every layer', () => {
  render(<Sample close={vi.fn()} />);
  const tabs = screen.getByRole('tab', { name: 'Lager · 3' });
  fireEvent.keyDown(tabs, { key: 'ArrowRight' });
  const colors = screen.getByRole('tab', { name: 'Materialfärger', selected: true });
  expect(document.activeElement).toBe(colors);
  fireEvent.click(screen.getByRole('button', { name: /#112233 · Vinyl/ }));
  expect(screen.getByText('2 av 3 lager')).toBeTruthy();
  fireEvent.keyDown(colors, { key: 'Home' });
  expect(document.activeElement).toBe(tabs);
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: /Markera Sol/ }).checked).toBe(true);
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: /Markera Jord/ }).checked).toBe(false);
});

it('commits one keyboard adjustment to a repeated letter, rejects unsafe shifts and closes with Escape', async () => {
  const d: LetterDesign = {
    ...initialDesign,
    mode: 'own',
    ss: 'SS10',
    tracking: 1,
    word: 'AAA',
    glyphs: [
      {
        character: 'A',
        points: [
          { x: 2, y: -3 },
          { x: 2, y: -9 },
        ],
      },
    ],
  };
  const { project } = await placeLetters(
    { ...createProject(), layers: [] },
    undefined,
    d,
    await planLetters(d)
  );
  const change = vi.fn<(p: Project) => true>(() => true);
  const close = vi.fn();
  const props = { change, close, axis: 0, scale: 3, dx: 0, dy: 0, preview: vi.fn(), wheel: vi.fn() };
  const ui = (p: Project) => <LetterControls {...props} project={p} entry={assemble(p).entries[0]} />;
  const view = render(ui(project));
  await screen.findByRole('option', { name: '2 · A' });
  fireEvent.change(screen.getByLabelText('Välj bokstav'), { target: { value: '1' } });
  const group = screen.getByRole('group', { name: 'Flytta en bokstav' });
  fireEvent.keyDown(group, { key: 'ArrowRight', shiftKey: true });
  await waitFor(() => expect(change).toHaveBeenCalledOnce());
  const next = change.mock.calls[0][0];
  expect(next.layers[0].letterDesign?.pairs).toEqual([0.1, -0.1]);
  view.rerender(ui(next));
  await screen.findByRole('option', { name: '2 · A' });
  fireEvent.keyDown(group, { key: 'ArrowRight' });
  await screen.findByText(/hamnar för nära/);
  expect(change).toHaveBeenCalledOnce();
  fireEvent.keyDown(group, { key: 'Escape' });
  expect(close).toHaveBeenCalledOnce();
});
