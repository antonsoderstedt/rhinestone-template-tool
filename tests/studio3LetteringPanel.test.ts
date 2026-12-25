/** @vitest-environment jsdom */
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import { add, createProject, layerBase, type Layer } from '../app/studio3/project';
import { TextForm } from '../app/studio3/Inspector';
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(initial?: Layer) {
  const bytes = Uint8Array.from(readFileSync('public/studio3-fonts/pacifico/pacifico.woff')).buffer;
  const local = vi.fn(async () => ({ ok: true, arrayBuffer: async () => bytes }));
  vi.stubGlobal('fetch', local);
  const done = vi.fn();
  const project = add({ ...createProject(), layers: [] }, [
    layerBase('stroke', 'Guidelinje', {
      rings: [
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ],
      ],
      width: 110,
      x: -105,
      y: 270,
      rotation: 90,
      style: 'smooth',
    }),
  ]);
  render(createElement(TextForm, { project, initial, done }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Din text' }), { target: { value: 'Margit' } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Typsnitt' }), { target: { value: 'pacifico' } });
  return done;
}
it('uses a line on the active side as an editable vertical placement', async () => {
  const done = setup();
  fireEvent.change(screen.getByRole('combobox', { name: 'Följ penseldrag' }), { target: { value: 'l1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lägg till text' }));
  await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
  expect(done.mock.calls[0]).toMatchObject([
    { text: 'Margit', font: 'pacifico', rotation: 90, width: 110, x: -105, y: 270 },
    true,
    'l1',
    { id: 'l1', kind: 'stroke' },
  ]);
  const first = done.mock.calls[0][0];
  expect(first.textPath).toHaveLength(49);
  cleanup();
  const edit = setup(first);
  fireEvent.click(screen.getByRole('button', { name: 'Ta bort textbanan' }));
  fireEvent.click(screen.getByRole('button', { name: 'Uppdatera text' }));
  await waitFor(() => expect(edit).toHaveBeenCalledTimes(1));
  expect(edit.mock.calls[0][0].textPath).toBeUndefined();
});
it('draws a guide without a mouse and provides a preview before placing', async () => {
  const done = setup();
  const draw = screen.getByLabelText('Rita textbana');
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter'])
    fireEvent.keyDown(draw, { key });
  expect(await screen.findByLabelText('Förhandsvisning av Margit')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Strass' }));
  await waitFor(() =>
    expect(screen.getByLabelText('Förhandsvisning av Margit').querySelectorAll('circle').length).toBeGreaterThan(
      2,
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Lägg till text' }));
  await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
  expect(done.mock.calls[0][0].textPath).toHaveLength(49);
});
it('requires reselection if a chosen stroke moves, rotates, resizes or is replaced under the same ID', async () => {
  const done = vi.fn();
  const p = add({ ...createProject(), layers: [] }, [
    layerBase('stroke', 'Linje', {
      x: 0,
      y: 300,
      width: 160,
      rings: [
        [
          { x: 0, y: 0 },
          { x: 160, y: 0 },
        ],
      ],
      style: 'smooth',
    }),
  ]);
  const form = (source: Layer) => createElement(TextForm, { project: { ...p, layers: [source] }, done });
  const { rerender } = render(form(p.layers[0]));
  fireEvent.change(screen.getByRole('textbox', { name: 'Din text' }), {
    target: { value: 'Monica Alexandersson' },
  });
  const pick = () => screen.getByRole('combobox', { name: 'Följ penseldrag' });
  const submit = () => screen.getByRole('button', { name: 'Lägg till text' }) as HTMLButtonElement;
  let source = p.layers[0];
  for (const change of [
    { x: 18 },
    { rotation: 65 },
    { width: 142 },
    {
      rings: [
        [
          { x: 0, y: 0 },
          { x: 35, y: 2 },
          { x: 70, y: 0 },
        ],
      ],
    },
    {},
  ]) {
    fireEvent.change(pick(), { target: { value: source.id } });
    expect(submit().disabled).toBe(false);
    source = { ...source, ...change };
    rerender(form(source));
    expect(submit().disabled).toBe(true);
    expect((pick() as HTMLSelectElement).value).toBe('');
    expect(screen.getByRole('alert').textContent).toMatch(/välj.*igen/i);
    fireEvent.submit(submit().form!);
    expect(done).not.toHaveBeenCalled();
  }
  fireEvent.change(pick(), { target: { value: source.id } });
  expect(submit().disabled).toBe(false);
  expect(screen.queryByRole('alert')).toBeNull();
});
