import { checkAccess } from './access';
import { auditDetail, handleAudit, isAuditable, recordAudit } from './audit';
import { handleBackup, runBackup } from './backup';
import { handleCatalog } from './catalog';
import { handleLibrary } from './library';
import { handleShare } from './share';
import { handleSiteMeta } from './siteMeta';
import { handleSync } from './sync';
import { handleTrack } from './track';
import type { BackupEnv, SyncEnv } from './types';

/** The admin paths that belong to statistics and tracking; the rest of /api/admin/* is the template catalog. */
const TRACK_ADMIN_PATHS: ReadonlySet<string> = new Set(['/api/admin/tracking', '/api/admin/stats', '/api/admin/events']);

/**
 * Only /api/sync/*, /api/catalog/*, /api/track/*, /api/site/*, /api/library/* and /api/admin/* reach this Worker (see run_worker_first in the Wrangler config); every other
 * path is a static file served by Cloudflare directly.
 */
const worker = {
  async fetch(request: Request, env: SyncEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    try {
      const response = await route(request, env, pathname);
      // every admin change that went through is written to the audit log (ADR 0074)
      if (response.ok && isAuditable(request.method, pathname)) {
        const access = await checkAccess(request, env);
        if (access.ok) await recordAudit(env.DB, { ts: new Date().toISOString(), owner: access.owner, method: request.method, path: pathname, detail: auditDetail(url), status: response.status });
      }
      return response;
    } catch {
      return new Response(JSON.stringify({ error: 'The request failed.' }), { status: 500, headers: { 'content-type': 'application/json' } });
    }
  },
};

async function route(request: Request, env: SyncEnv, pathname: string): Promise<Response> {
  if (pathname === '/api/share' || pathname.startsWith('/api/share/')) return handleShare(request, env);
  if (pathname === '/api/admin/audit') return handleAudit(request, env);
  if (pathname.startsWith('/api/admin/backups')) return handleBackup(request, env as BackupEnv);
  if (pathname.startsWith('/api/library/') || pathname.startsWith('/api/admin/library/')) return handleLibrary(request, env);
  if (pathname.startsWith('/api/site/') || pathname === '/api/admin/metadata') return handleSiteMeta(request, env);
  if (pathname.startsWith('/api/track/') || TRACK_ADMIN_PATHS.has(pathname)) return handleTrack(request, env);
  if (pathname.startsWith('/api/catalog/') || pathname.startsWith('/api/admin/')) return handleCatalog(request, env);
  return handleSync(request, env);
}

const studioWorker = {
  ...worker,
  /** The cron trigger (set in the Wrangler config when a backup bucket is given): a backup of the database into R2 (ADR 0078). */
  async scheduled(_event: unknown, env: BackupEnv): Promise<void> {
    await runBackup(env);
  },
};

export default studioWorker;
