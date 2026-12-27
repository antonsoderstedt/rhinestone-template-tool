/** @vitest-environment jsdom */
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import { createProject } from '../app/studio3/project';
import { TextForm } from '../app/studio3/Inspector';
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it('shows automatic Arabic typesetting and uses only the local font asset', async () => {
  const bytes = Uint8Array.from(readFileSync('public/studio3-fonts/Tajawal-Bold.ttf')).buffer;
  const local = vi
    .fn(async () => ({ ok: true, arrayBuffer: async () => bytes }))
    .mockRejectedValueOnce(Error('Offline asset unavailable'));
  vi.stubGlobal('fetch', local);
  vi.stubEnv('NEXT_PUBLIC_BASE_PATH', '/studio-qa/');
  const done = vi.fn();
  render(createElement(TextForm, { project: createProject(), done }));
  const input = screen.getByRole('textbox', { name: 'Din text' });
  expect(input.getAttribute('dir')).toBe('auto');
  fireEvent.click(screen.getByRole('button', { name: /حبيبي/ }));
  expect((input as HTMLInputElement).value).toBe('حبيبي');
  expect(screen.getByText(/Tajawal/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Versaler' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Lägg till text' }));
  expect((await screen.findByRole('alert')).textContent).toMatch(/Tajawal Bold lokalt/);
  expect(done).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Lägg till text' }));
  await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
  expect(local).toHaveBeenCalledWith(
    '/studio-qa/studio3-fonts/Tajawal-Bold.ttf',
    expect.objectContaining({ mode: 'same-origin' }),
  );
  expect(done.mock.calls[0][0]).toMatchObject({ text: 'حبيبي', font: 'tajawal-bold' });
  fireEvent.change(input, { target: { value: 'علي 2026' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lägg till text' }));
  expect((await screen.findByRole('alert')).textContent).toContain('egna lager');
  expect(done).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Prova Habibi' }));
  expect(screen.queryByRole('alert')).toBeNull();
});
