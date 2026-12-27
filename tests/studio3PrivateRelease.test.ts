import { expect, it, vi } from 'vitest';
import { verifyAccess } from '../scripts/private-release';

const worker = 'studio';
const origin = 'https://studio.example.workers.dev';
const team = 'https://team.cloudflareaccess.com';
const login = team + '/cdn-cgi/access/login/studio.example.workers.dev?kid=private&redirect_url=%2F';

it('checks anonymous requests for both libraries, the actual editor and the sync route', async () => {
  const request = vi.fn(async () => Response.redirect(login, 302));
  await verifyAccess(worker, origin, team, 'private', request);
  for (const path of ['/design-library/studio2/pack.json', '/font-library/catalog.json', '/studio3/', '/api/sync/studio3'])
    expect(request).toHaveBeenCalledWith(origin + path, expect.objectContaining({ redirect: 'manual', credentials: 'omit' }));
});

it.each([null, login.replace('kid=private', 'kid=wrong'), login.replace('team.', 'wrong.'), login.replace('studio.', 'other.')])(
  'blocks an exposed library or a redirect to the wrong Access app (%s)', async location => {
    const request = async (url: RequestInfo | URL) => {
      if (!String(url).includes('font-library')) return Response.redirect(login, 302);
      return location ? Response.redirect(location, 302) : new Response('public');
    };
    await expect(verifyAccess(worker, origin, team, 'private', request)).rejects.toThrow('font-library');
  }
);

it('never probes an unrelated host or another worker', async () => {
  const request = vi.fn();
  for (const url of [origin + '.example', 'https://other.example.workers.dev', 'http://studio.example.workers.dev'])
    await expect(verifyAccess(worker, url, team, 'private', request)).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});
