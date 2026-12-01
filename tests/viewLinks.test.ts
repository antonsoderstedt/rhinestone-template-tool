import { describe, expect, it } from 'vitest';
import { createViewLink, listViewLinks, previewRows, revokeViewLink, viewLinkUrl } from '../app/lib/viewLinks';
import { translateExact } from '../app/lib/domTranslation';

const reply = (status: number, body: unknown = {}, type = 'application/json') => (async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': type } })) as unknown as typeof fetch;
const TOKEN = 'abcdefghijklmnopqrstuv';

describe('the view-link client (ADR 0079)', () => {
  it('puts the token after the #, so a browser does not send it when it fetches the page', () => {
    expect(viewLinkUrl('https://site.example', TOKEN)).toBe(`https://site.example/share/#${TOKEN}`);
    expect(new URL(viewLinkUrl('https://site.example', TOKEN)).pathname).toBe('/share/');
  });

  it('sends the stones as [x, y, diameter] rows', () => {
    expect(previewRows([{ center: { x: 1, y: 2 }, holeDiameterMm: 3.43 }, { center: { x: 4, y: 5 }, holeDiameterMm: 2.54 }])).toEqual([[1, 2, 3.43], [4, 5, 2.54]]);
  });

  it('makes a link and gives the token and the end date', async () => {
    let sent: { url: string; init?: RequestInit } | null = null;
    const fetcher = (async (url: string, init?: RequestInit) => { sent = { url, init }; return new Response(JSON.stringify({ ok: true, token: TOKEN, expiresAt: '2026-12-15T00:00:00.000Z' }), { status: 200 }); }) as unknown as typeof fetch;
    const result = await createViewLink({ name: 'Hej', project: '{}', preview: [[1, 1, 3]], days: 7 }, fetcher);
    expect(result).toEqual({ ok: true, value: { token: TOKEN, expiresAt: '2026-12-15T00:00:00.000Z' } });
    expect(sent!.url).toBe('/api/share');
    expect(sent!.init!.method).toBe('POST');
    expect(JSON.parse(sent!.init!.body as string)).toMatchObject({ name: 'Hej', days: 7 });
  });

  it('says why it failed: not signed in, no server, too many links, too big, anything else', async () => {
    const make = (status: number) => createViewLink({ name: 'x', project: '{}', preview: [[1, 1, 3]], days: 7 }, reply(status));
    expect(await make(403)).toEqual({ ok: false, reason: 'signin' });
    expect(await make(404)).toEqual({ ok: false, reason: 'unavailable' });
    expect(await make(429)).toEqual({ ok: false, reason: 'too-many' });
    expect(await make(413)).toEqual({ ok: false, reason: 'too-big' });
    expect(await make(500)).toEqual({ ok: false, reason: 'error' });
    expect(await createViewLink({ name: 'x', project: '{}', preview: [], days: 1 }, (async () => { throw new Error('offline'); }) as unknown as typeof fetch)).toEqual({ ok: false, reason: 'error' });
  });

  it('lists the links, treats a static host\'s HTML page as "no server", and revokes', async () => {
    const links = [{ token: TOKEN, name: 'Hej', stones: 10, createdAt: 'a', expiresAt: 'b', expired: false }];
    expect(await listViewLinks(reply(200, { links }))).toEqual({ ok: true, value: links });
    expect(await listViewLinks(reply(200, '<html>', 'text/html'))).toEqual({ ok: false, reason: 'unavailable' });
    expect(await listViewLinks(reply(200, { nope: 1 }))).toEqual({ ok: false, reason: 'error' });
    expect(await revokeViewLink(TOKEN, reply(200, { ok: true }))).toEqual({ ok: true, value: true });
    expect(await revokeViewLink(TOKEN, reply(404))).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('has the Swedish for what the owner is told', () => {
    expect(translateExact('sv', 'View link copied. It works until 2026-12-15.')).toBe('Visningslänken är kopierad. Den gäller till 2026-12-15.');
    expect(translateExact('sv', 'The link is revoked: it no longer opens.')).toContain('återkallad');
  });
});
