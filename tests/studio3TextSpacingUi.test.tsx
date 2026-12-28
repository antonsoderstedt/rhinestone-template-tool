/** @vitest-environment jsdom */
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TextForm } from '../app/studio3/Inspector';
import { createProject } from '../app/studio3/project';
import { makeText } from '../app/studio3/lettering';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('uses the same character spacing in the ordinary text preview and the edited layer', async () => {
  const bytes = Uint8Array.from(readFileSync('public/studio3-fonts/pacifico/pacifico.woff')).buffer;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, arrayBuffer: async () => bytes }))
  );
  const done = vi.fn();
  const original = await makeText('Anna', 160, 'pacifico', 0, 'SS6', undefined, 3);
  render(<TextForm project={createProject()} initial={original} done={done} />);
  const slider = screen.getByRole('slider', { name: /Teckenavstånd/ }) as HTMLInputElement;
  expect(slider.value).toBe('3');
  const path = async () =>
    (await screen.findByLabelText('Förhandsvisning av Anna')).querySelector('path')?.getAttribute('d');
  const before = await path();
  fireEvent.change(slider, { target: { value: '7.5' } });
  expect(await path()).not.toEqual(before);
  fireEvent.click(screen.getByRole('button', { name: 'Uppdatera text' }));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
  const next = done.mock.calls[0][0];
  expect(next.tracking).toBe(7.5);
  expect(next.rings).toEqual((await makeText('Anna', 160, 'pacifico', 0, 'SS6', undefined, 7.5)).rings);
  fireEvent.change(screen.getByRole('textbox', { name: 'Din text' }), { target: { value: 'حبيبي' } });
  expect(screen.queryByRole('slider', { name: /Teckenavstånd/ })).toBeNull();
});
