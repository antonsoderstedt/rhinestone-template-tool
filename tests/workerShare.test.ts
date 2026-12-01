/** View links on Miniflare's real D1 (ADR 0079): a token is the key, it expires, the owner can revoke it, nothing else is ever served. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Miniflare } from 'miniflare';
import { MAX_DAYS, handleShare, newToken, resetShareState } from '../worker/share';
import { resetAuditState } from '../worker/audit';
import type { D1Database, SyncEnv } from '../worker/types';

let mf: Miniflare;
let db: D1Database;
let env: SyncEnv;
/** What a visitor has: the site is behind Access and sends no token, as a customer's browser would after a bypass. */
let visitorEnv: SyncEnv;

beforeAll(async () => {
  mf = new Miniflare({ modules: true, script: 'export default { fetch() { return new Response("ok"); } }', d1Databases: { DB: 'share-test' } });
  db = (await mf.getD1Database('DB')) as unknown as D1Database;
  env = { DB: db, ALLOW_UNAUTHENTICATED: 'true' };
  visitorEnv = { DB: db, TEAM_DOMAIN: 'https://t.cloudflareaccess.com', POLICY_AUD: 'aud' };
  resetShareState();
  resetAuditState();
});
afterAll(async () => {
  await mf.dispose();
});

const T0 = '2026-12-01T10:00:00.000Z';
const at = (offsetDays: number) => () => new Date(Date.parse(T0) + offsetDays * 86_400_000).toISOString();
const call = (path: string, init?: RequestInit, withEnv: SyncEnv = env, now = at(0)) => handleShare(new Request(`https://x${path}`, init), withEnv, fetch, now);
const post = (body: unknown, now = at(0)) => call('/api/share', { method: 'POST', body: JSON.stringify(body) }, env, now);
const design = (over: Record<string, unknown> = {}) => ({ name: 'Hej design', project: '{"schemaVersion":1}', preview: [[10, 10, 3.43], [20, 10, 3.43]], ...over });

describe('making and opening a view link', () => {
  it('a token is 128 random bits as 22 characters, and no two are alike', () => {
    const tokens = new Set(Array.from({ length: 200 }, () => newToken()));
    expect(tokens.size).toBe(200);
    for (const t of tokens) expect(t).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });

  it('the owner makes one and a visitor opens it with no login, and gets the design and nothing else', async () => {
    const made = (await (await post(design())).json()) as { ok: boolean; token: string; expiresAt: string };
    expect(made.ok).toBe(true);
    expect(made.expiresAt).toBe(at(14)());
    const opened = await call(`/api/share/${made.token}`, undefined, visitorEnv, at(1));
    expect(opened.status).toBe(200);
    expect(opened.headers.get('x-robots-tag')).toContain('noindex');
    expect(opened.headers.get('cache-control')).toBe('no-store');
    const body = (await opened.json()) as Record<string, unknown>;
    expect(body).toEqual({ name: 'Hej design', stones: 2, expiresAt: made.expiresAt, preview: [[10, 10, 3.43], [20, 10, 3.43]], project: '{"schemaVersion":1}' });
    // the owner's identity is not given away
    expect(JSON.stringify(body)).not.toContain('local-development');
  });

  it('making one needs a login, listing and revoking too: the visitor route is the only open one', async () => {
    expect((await call('/api/share', { method: 'POST', body: JSON.stringify(design()) }, visitorEnv)).status).toBe(403);
    expect((await call('/api/share', undefined, visitorEnv)).status).toBe(403);
    expect((await call(`/api/share/${newToken()}`, { method: 'DELETE' }, visitorEnv)).status).toBe(403);
  });

  it('an unknown, a badly written and an expired link all answer the same, so nothing can be learned by trying', async () => {
    const made = (await (await post(design({ name: 'Short' }))).json()) as { token: string };
    const unknown = await call(`/api/share/${newToken()}`, undefined, visitorEnv);
    const bad = await call('/api/share/not-a-token', undefined, visitorEnv);
    const expired = await call(`/api/share/${made.token}`, undefined, visitorEnv, at(15));
    for (const r of [unknown, bad, expired]) expect(r.status).toBe(404);
    const bodies = await Promise.all([unknown, bad, expired].map((r) => r.text()));
    expect(new Set(bodies).size).toBe(1);
    // still open one day before it ends, closed on the last moment
    expect((await call(`/api/share/${made.token}`, undefined, visitorEnv, at(13))).status).toBe(200);
    expect((await call(`/api/share/${made.token}`, undefined, visitorEnv, at(14))).status).toBe(404);
  });

  it('the number of days is chosen within limits, and a silly value gives the default', async () => {
    const a = (await (await post(design({ days: 3 }))).json()) as { expiresAt: string };
    expect(a.expiresAt).toBe(at(3)());
    const b = (await (await post(design({ days: MAX_DAYS }))).json()) as { expiresAt: string };
    expect(b.expiresAt).toBe(at(MAX_DAYS)());
    for (const days of [0, 91, -4, 2.5, 'x']) expect(((await (await post(design({ days }))).json()) as { expiresAt: string }).expiresAt, String(days)).toBe(at(14)());
  });

  it('refuses a design that is not one: no stones, a wrong row, too many, no project, bad JSON', async () => {
    for (const bad of [design({ preview: [] }), design({ preview: [[1, 2]] }), design({ preview: [[1, 2, 'x']] }), design({ preview: 'x' }), design({ project: '' }), design({ project: 5 }), design({ preview: Array.from({ length: 20_001 }, () => [1, 1, 3]) })]) {
      expect((await post(bad)).status).toBe(400);
    }
    expect((await call('/api/share', { method: 'POST', body: 'not json' })).status).toBe(400);
  });

  it('lists the owner\'s links without their data, and an owner can revoke only their own', async () => {
    const made = (await (await post(design({ name: 'To revoke' }))).json()) as { token: string };
    const list = (await (await call('/api/share')).json()) as { links: Array<{ token: string; name: string; expired: boolean }> };
    const mine = list.links.find((l) => l.token === made.token)!;
    expect(mine).toMatchObject({ name: 'To revoke', expired: false });
    expect(JSON.stringify(list)).not.toContain('"project"');
    // someone else's link is not found for this owner
    await db.prepare("INSERT INTO shares (token, owner, name, stones, created_at, expires_at, preview, project) VALUES ('AAAAAAAAAAAAAAAAAAAAAA', 'someone-else', 'x', 1, ?, ?, '[[1,1,3]]', '{}')").bind(T0, at(30)()).run();
    expect((await call('/api/share/AAAAAAAAAAAAAAAAAAAAAA', { method: 'DELETE' })).status).toBe(404);
    expect((await call('/api/share/AAAAAAAAAAAAAAAAAAAAAA', undefined, visitorEnv)).status).toBe(200);
    // revoking one's own closes the link at once
    expect((await call(`/api/share/${made.token}`, { method: 'DELETE' })).status).toBe(200);
    expect((await call(`/api/share/${made.token}`, undefined, visitorEnv)).status).toBe(404);
  });

  it('a person cannot hold more than 50 live links, an expired one does not count, and every link made or revoked is in the audit log', async () => {
    await db.prepare("DELETE FROM shares WHERE owner = 'local-development'").run();
    for (let i = 0; i < 50; i++) expect((await post(design())).status).toBe(200);
    expect((await post(design())).status).toBe(429);
    // thirty days later they have all expired, so there is room again
    expect((await post(design(), at(30))).status).toBe(200);
    const audit = await db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE path = '/api/share'").first<{ n: number }>();
    expect(audit!.n).toBeGreaterThan(50);
  }, 120_000);
});
