import { beforeEach, describe, expect, it } from 'vitest';
import worker from '../worker/index';
import { auditDetail, handleAudit, isAuditable, resetAuditState } from '../worker/audit';
import { resetTrackState } from '../worker/track';
import type { D1Database, D1PreparedStatement } from '../worker/types';

interface Call { query: string; values: unknown[] }

function fakeDb(rows: unknown[] = []) {
  const calls: Call[] = [];
  const statement = (query: string): D1PreparedStatement => {
    let values: unknown[] = [];
    const self: D1PreparedStatement = {
      bind: (...v) => { values = v; return self; },
      run: async () => { calls.push({ query, values }); return undefined; },
      all: async () => { calls.push({ query, values }); return { results: (query.includes('FROM audit_log') ? rows : []) as never[] }; },
      first: async () => { calls.push({ query, values }); return null; },
    };
    (self as unknown as { query: string; values: () => unknown[] }).query = query;
    (self as unknown as { values: () => unknown[] }).values = () => values;
    return self;
  };
  const db: D1Database = {
    prepare: statement,
    batch: async (list) => { for (const s of list) { const x = s as unknown as { query: string; values: () => unknown[] }; calls.push({ query: x.query, values: x.values() }); } return []; },
  };
  return { db, calls };
}

const logged = (calls: Call[]) => calls.filter((c) => c.query.startsWith('INSERT INTO audit_log'));
beforeEach(() => { resetAuditState(); resetTrackState(); });

describe('what is logged', () => {
  it('is every change under /api/admin/, and nothing that only reads', () => {
    expect(isAuditable('PUT', '/api/admin/tracking')).toBe(true);
    expect(isAuditable('DELETE', '/api/admin/events')).toBe(true);
    expect(isAuditable('POST', '/api/admin/x')).toBe(true);
    expect(isAuditable('GET', '/api/admin/stats')).toBe(false);
    expect(isAuditable('PUT', '/api/sync/item')).toBe(false);
  });

  it('keeps the kind and id from the address, never a body', () => {
    expect(auditDetail(new URL('https://x/api/admin/template?kind=template&id=abc&secret=1'))).toBe('kind=template id=abc');
    expect(auditDetail(new URL('https://x/api/admin/events'))).toBe('');
  });
});

describe('the Worker writes a row for each admin change that went through', () => {
  const env = (db: D1Database) => ({ DB: db, ALLOW_UNAUTHENTICATED: 'true' });

  it('logs a successful change, with who, what and when', async () => {
    const { db, calls } = fakeDb();
    const response = await worker.fetch(new Request('https://x/api/admin/events', { method: 'DELETE' }), env(db));
    expect(response.status).toBe(200);
    const [row] = logged(calls);
    expect(row).toBeDefined();
    expect(row!.values[1]).toBe('local-development');
    expect(row!.values.slice(2)).toEqual(['DELETE', '/api/admin/events', '', 200]);
    expect(Number.isFinite(Date.parse(row!.values[0] as string))).toBe(true);
  });

  it('logs nothing for a change that was refused, or for a read', async () => {
    const { db, calls } = fakeDb();
    const bad = await worker.fetch(new Request('https://x/api/admin/tracking', { method: 'PUT', body: 'not json' }), env(db));
    expect(bad.status).toBe(400);
    await worker.fetch(new Request('https://x/api/admin/stats'), env(db));
    expect(logged(calls)).toHaveLength(0);
  });

  it('a failing log does not undo or hide the change', async () => {
    const { db } = fakeDb();
    const broken: D1Database = { ...db, prepare: (q) => (q.includes('audit_log') ? ({ bind: () => { throw new Error('down'); } } as unknown as D1PreparedStatement) : db.prepare(q)), batch: async (l) => db.batch(l) };
    const response = await worker.fetch(new Request('https://x/api/admin/events', { method: 'DELETE' }), env(broken));
    expect(response.status).toBe(200);
  });

  it('the log can be read, newest first, but not changed or switched off through the API', async () => {
    const rows = [{ ts: 'T2', owner: 'a', method: 'PUT', path: '/p', detail: '', status: 200 }];
    const { db, calls } = fakeDb(rows);
    const read = await handleAudit(new Request('https://x/api/admin/audit?limit=5'), env(db));
    expect(await read.json()).toEqual({ rows });
    expect(calls.find((c) => c.query.includes('FROM audit_log'))!.query).toContain('ORDER BY id DESC');
    expect(calls.find((c) => c.query.includes('FROM audit_log'))!.values).toEqual([5]);
    for (const method of ['PUT', 'DELETE', 'POST']) expect((await handleAudit(new Request('https://x/api/admin/audit', { method }), env(db))).status).toBe(404);
  });

  it('refuses a request without Access', async () => {
    const { db } = fakeDb();
    const response = await handleAudit(new Request('https://x/api/admin/audit'), { DB: db, TEAM_DOMAIN: 'https://t.cloudflareaccess.com', POLICY_AUD: 'aud' });
    expect(response.status).toBe(403);
  });
});
