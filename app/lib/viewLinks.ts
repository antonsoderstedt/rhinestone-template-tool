/** The client of the view-link API (`worker/share.ts`, ADR 0079). Everything takes the fetch function so it can be tested. */

import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';

export interface ViewLink { token: string; name: string; stones: number; createdAt: string; expiresAt: string; expired: boolean }
export type ViewLinkResult<T> = { ok: true; value: T } | { ok: false; reason: 'unavailable' | 'signin' | 'too-many' | 'too-big' | 'error' };

const failure = (status: number): { ok: false; reason: 'unavailable' | 'signin' | 'too-many' | 'too-big' | 'error' } => ({
  ok: false,
  reason: status === 401 || status === 403 ? 'signin' : status === 404 ? 'unavailable' : status === 429 ? 'too-many' : status === 413 ? 'too-big' : 'error',
});

/** The address a customer opens: the token is after the `#`, so it is not sent to a server by the browser when the page is fetched. */
export function viewLinkUrl(origin: string, token: string): string {
  return `${origin}${withBasePath('/share/')}#${token}`;
}

/** The stones as [x, y, diameter] rows, the way the link stores them. */
export function previewRows(stones: ReadonlyArray<{ center: { x: number; y: number }; holeDiameterMm: number }>): number[][] {
  return stones.map((s) => [s.center.x, s.center.y, s.holeDiameterMm]);
}

export async function createViewLink(input: { name: string; project: string; preview: number[][]; days: number }, fetcher: typeof fetch = fetch): Promise<ViewLinkResult<{ token: string; expiresAt: string }>> {
  try {
    const response = await fetcher(withBasePath('/api/share'), { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) });
    if (!response.ok) return failure(response.status);
    const body = (await response.json()) as { token?: string; expiresAt?: string };
    return typeof body.token === 'string' && typeof body.expiresAt === 'string' ? { ok: true, value: { token: body.token, expiresAt: body.expiresAt } } : { ok: false, reason: 'error' };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

export async function listViewLinks(fetcher: typeof fetch = fetch): Promise<ViewLinkResult<ViewLink[]>> {
  try {
    const response = await fetcher(withBasePath('/api/share'), { cache: 'no-store', credentials: 'same-origin' });
    // a static host answers an unknown path with its 404 page (HTML): there is no server here
    if (response.ok && !(response.headers.get('content-type') ?? '').includes('application/json')) return { ok: false, reason: 'unavailable' };
    if (!response.ok) return failure(response.status);
    const body = (await response.json()) as { links?: ViewLink[] };
    return Array.isArray(body.links) ? { ok: true, value: body.links } : { ok: false, reason: 'error' };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

export async function revokeViewLink(token: string, fetcher: typeof fetch = fetch): Promise<ViewLinkResult<true>> {
  try {
    const response = await fetcher(withBasePath(`/api/share/${token}`), { method: 'DELETE', credentials: 'same-origin' });
    return response.ok ? { ok: true, value: true } : failure(response.status);
  } catch {
    return { ok: false, reason: 'error' };
  }
}
