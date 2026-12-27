/** @vitest-environment jsdom */
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Library from '../app/studio3/ideas/Library';

const request = vi.fn();
beforeEach(() => {
  vi.stubGlobal('location', { hostname: 'studio.example.workers.dev' });
  vi.stubGlobal('fetch', request.mockResolvedValue({ ok: true, json: async () => ({ version: 1, designs: [] }) }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  request.mockReset();
});

it('opens the private catalog with the existing same-origin Access session and no redirects', async () => {
  vi.stubEnv('NEXT_PUBLIC_STUDIO_PRIVATE', '1');
  const view = render(<Library onApply={vi.fn()} />);
  await waitFor(() => expect(view.queryByText('Läser mallar…')).toBeNull());
  expect(request).toHaveBeenCalledWith('/design-library/studio2/catalog.json', expect.objectContaining({
    credentials: 'same-origin', mode: 'same-origin', redirect: 'error',
  }));
});
it('does not probe for private catalog data on the public site', async () => {
  vi.stubEnv('NEXT_PUBLIC_STUDIO_PRIVATE', '0');
  const view = render(<Library onApply={vi.fn()} />);
  await waitFor(() => expect(view.queryByText('Läser mallar…')).toBeNull());
  expect(request).not.toHaveBeenCalled();
});
