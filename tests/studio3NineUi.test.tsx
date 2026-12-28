/** @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, fireEvent, screen, within } from '@testing-library/react';
import SourcePicker from '../app/studio3/alphabets/SourcePicker';
import { initialDesign } from '../app/studio3/alphabets/data';
import { editLetters } from '../app/studio3/alphabets/build';
import { originalFaces } from '../src/lib/rhinestone-engine/studio3/originals/catalog';

// jsdom lacks the native modal methods. Chrome covers Escape and focus.
const proto = HTMLDialogElement.prototype;
const saved = Object.getOwnPropertyDescriptors(proto);
afterEach(() => {
  cleanup();
  for (const key of ['showModal', 'close'] as const) {
    if (saved[key]) Object.defineProperty(proto, key, saved[key]);
    else Reflect.deleteProperty(proto, key);
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it('compares all Studio 3 variants locally, discards a cancelled draft and selects text, family and size together', async () => {
  const fetch = vi.fn(),
    patch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  proto.showModal = function () {
    this.open = true;
  };
  proto.close = function () {
    this.open = false;
  };
  render(
    <SourcePicker
      design={editLetters(initialDesign, { source: 'original:line', word: 'Åsa' })}
      patch={patch}
    />,
  );
  const group = within(screen.getByRole('group', { name: 'Välj alfabet' }));
  expect(group.getAllByRole('button')).toHaveLength(12);
  for (const face of originalFaces) await group.findByRole('img', { name: 'Åsa i ' + face.label });
  const search = screen.getByRole('searchbox');
  fireEvent.change(search, { target: { value: 'tröjnummer' } });
  expect(group.getByRole('button', { name: /Arena/ })).toBeDefined();
  fireEvent.change(search, { target: { value: 'Svala SS10' } });
  expect(group.getAllByRole('button')).toHaveLength(1);
  expect(group.getByRole('button', { name: /Svala/ })).toBeDefined();
  fireEvent.change(search, { target: { value: '' } });
  const compare = screen.getByRole('button', { name: 'Jämför stort' });
  fireEvent.click(compare);
  fireEvent.change(screen.getByLabelText('Din jämförelsetext'), { target: { value: 'Örebro' } });
  fireEvent.click(screen.getByRole('button', { name: 'Stäng' }));
  expect(patch).not.toHaveBeenCalled();
  fireEvent.click(compare);
  const dialog = within(screen.getByRole('dialog'));
  fireEvent.change(dialog.getByLabelText('Din jämförelsetext'), { target: { value: 'A漢' } });
  await dialog.findByText(/Alfabetet saknar 漢/);
  fireEvent.change(dialog.getByLabelText('Din jämförelsetext'), { target: { value: 'ÅΣЇ漢' } });
  await dialog.findByText(/Ingen av stilarna/);
  expect(dialog.getByRole('status').textContent).toMatch(/Kontrollera/);
  fireEvent.change(dialog.getByLabelText('Din jämförelsetext'), { target: { value: 'Σοφία' } });
  await dialog.findByRole('img', { name: 'Σοφία i Dagg' });
  expect(dialog.getAllByRole('img')).toHaveLength(1);
  fireEvent.change(dialog.getByLabelText('Din jämförelsetext'), { target: { value: 'Habibi' } });
  fireEvent.click(dialog.getByRole('button', { name: 'SS10' }));
  for (const face of originalFaces) await dialog.findByRole('img', { name: 'Habibi i ' + face.label });
  fireEvent.click(dialog.getByRole('button', { name: /Svala/ }));
  expect(patch).toHaveBeenCalledWith({ word: 'Habibi', source: 'original:script', ss: 'SS10' });
  expect(fetch).not.toHaveBeenCalled();
});
