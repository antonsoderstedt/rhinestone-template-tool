/** @vitest-environment jsdom */
import './studio3FamilyPack';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AlphabetPanel from '../app/studio3/alphabets/AlphabetPanel';
import * as storage from '../app/studio3/storage';
import { familyId, sportExtra } from '../app/studio3/alphabets/families';
import { createProject } from '../app/studio3/project';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const click = (label: string) => fireEvent.click(button(label));
const guide = 'Hämta schabloner och passningsguide';
const input = () => screen.getByRole('textbox', { name: 'Din text' }) as HTMLTextAreaElement;
const write = (word: string) => fireEvent.change(input(), { target: { value: word } });
function panel() {
  const remember = vi.fn();
  render(
    <AlphabetPanel p={{ ...createProject(), layers: [] }} id="" change={() => true} remember={remember} />
  );
  return () => remember.mock.calls.at(-1)?.[0];
}

it('selects one family, reveals its four faces and keeps the chosen spacing with new text', async () => {
  const save = vi.spyOn(storage, 'download').mockImplementation(() => undefined);
  const current = panel();
  const family = within(screen.getByRole('group', { name: 'Strasstypsnitt för SS10' }));
  expect(family.getAllByRole('button')).toHaveLength(2);
  expect(await family.findByRole('img', { name: 'Queen i Queen' })).toBeTruthy();
  expect(await family.findByRole('img', { name: 'LOVE i Simple Sport Narrow' })).toBeTruthy();
  click('Simple Sport Narrow');
  expect(input().value).toBe('LOVE');
  expect(familyId(current())).toBe('sport-filled');
  const variants = within(screen.getByRole('group', { name: 'Variant av Simple Sport Narrow' }));
  expect(variants.getAllByRole('button')).toHaveLength(4);
  const spacing = screen.getByRole('slider', { name: 'Extra bokstavsavstånd' }) as HTMLInputElement;
  expect(spacing.value).toBe('5');
  fireEvent.change(spacing, { target: { value: '6.5' } });
  click('Tvåfärgad');
  write('Max');
  expect(sportExtra(current())).toBe(6.5);
  expect(familyId(current())).toBe('sport-duo');
  expect(input().value).toBe('MAX');
  click('Förlagan · 0 mm');
  expect(sportExtra(current())).toBe(0);
  click('Standard · +5 mm');
  expect(sportExtra(current())).toBe(5);
  await waitFor(() => expect(button(guide).disabled).toBe(false));
  click(guide);
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.any(Uint8Array),
      'application/zip',
      'Simple Sport Narrow-Tvåfärgad-MAX-SS10.zip'
    )
  );
  click('Queen');
  expect(input().value).toBe('MAX');
  expect(familyId(current())).toBe('queen');
  expect(screen.queryByRole('slider', { name: 'Extra bokstavsavstånd' })).toBeNull();
  write('Habibi');
  await waitFor(() => expect(button(guide).disabled).toBe(false));
  const bend = screen.getByRole('slider', { name: /Böjning/ });
  fireEvent.change(bend, { target: { value: '10' } });
  expect(button(guide).disabled).toBe(true);
  click('Hämta hela alfabetet');
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      expect.any(Uint8Array),
      'application/zip',
      'Queen-Skrivstil-Alfabet-SS10.zip'
    )
  );
  click('Räta ut och återställ kortmåtten');
  expect(current().bend).toBe(0);
  await waitFor(() => expect(button(guide).disabled).toBe(false));
});

it('preserves user-entered unsupported letters with a useful explanation and lets the author change fonts', async () => {
  panel();
  write('Åsa');
  // Re-enter the same name deliberately. React ignores no-op change events.
  write('Åsa Ö');
  click('Queen');
  expect(input().value).toBe('Åsa Ö');
  await screen.findByText(/Alfabetet saknar Å Ö/);
  expect(button(guide).disabled).toBe(true);
  click('Fler typsnitt och schabloner');
  expect(input().value).toBe('Åsa Ö');
  const search = screen.getByRole('searchbox');
  fireEvent.change(search, { target: { value: 'simple sport' } });
  const catalog = within(screen.getByRole('group', { name: 'Välj alfabet' }));
  expect(catalog.getAllByRole('button')).toHaveLength(1);
  fireEvent.change(search, { target: { value: 'simple sport kontur' } });
  fireEvent.click(catalog.getByRole('button', { name: /Kontur/ }));
  expect(button('Kontur').getAttribute('aria-pressed')).toBe('true');
  click('Eget alfabet');
  expect(screen.queryByRole('button', { name: guide })).toBeNull();
});
