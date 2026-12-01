'use client';

import { useCallback, useEffect, useState } from 'react';
import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { WorkspaceEmptyState, WorkspaceSurface } from '../components/workspace/WorkspaceChrome';
import { useT } from '../lib/i18n';

interface BackupList { enabled: boolean; backups: Array<{ key: string; bytes: number; uploaded: string }> }
type Load = { state: 'loading' } | { state: 'ready'; list: BackupList } | { state: 'failed' };

/** The nightly backup of the database into R2 (ADR 0078): when the last one was made, and a button to make one now. */
export default function BackupAdmin() {
  const t = useT();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(withBasePath('/api/admin/backups'), { cache: 'no-store', credentials: 'same-origin' });
      const ok = response.ok && (response.headers.get('content-type') ?? '').includes('application/json');
      setLoad(ok ? { state: 'ready', list: (await response.json()) as BackupList } : { state: 'failed' });
    } catch {
      setLoad({ state: 'failed' });
    }
  }, []);
  useEffect(() => {
    queueMicrotask(() => void refresh());
  }, [refresh]);

  const runNow = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(withBasePath('/api/admin/backups/run'), { method: 'POST', credentials: 'same-origin' });
      setMessage(response.ok ? t('A backup was made.') : t('The backup failed.'));
    } catch {
      setMessage(t('The backup failed.'));
    }
    setBusy(false);
    await refresh();
  };

  if (load.state === 'loading') return <p className="px-2 text-sm text-ink-secondary" role="status">{t('Loading the backups…')}</p>;
  if (load.state === 'failed') return <WorkspaceEmptyState title={t('The backups could not be loaded')} description={t('This needs the private site. Reload the page and sign in, or try again in a moment.')} />;
  if (!load.list.enabled) {
    return <WorkspaceEmptyState title={t('No backup bucket yet')} description={t('Make an R2 bucket (npx wrangler r2 bucket create <name>), add CF_BACKUP_BUCKET=<name> to .env.cloudflare and deploy again: the database is then backed up every night.')} />;
  }
  const latest = load.list.backups[0];
  return (
    <WorkspaceSurface className="space-y-4 p-6">
      <p className="text-sm text-ink-secondary">{latest ? t('The last backup: {when}.', { when: latest.uploaded.replace('T', ' ').slice(0, 16) }) : t('No backup has been made yet.')}</p>
      <button type="button" disabled={busy} onClick={() => void runNow()} className="rounded-md bg-accent-600 px-4 py-2 text-sm font-semibold text-white hover:bg-accent-700 disabled:opacity-50">
        {busy ? t('Backing up…') : t('Back up now')}
      </button>
      {message && <p role="status" className="text-sm text-ink">{message}</p>}
      {load.list.backups.length > 0 && (
        <ul className="divide-y divide-border/60 text-sm" aria-label={t('Backups')}>
          {load.list.backups.map((b) => (
            <li key={b.key} className="flex justify-between gap-3 py-1.5"><span className="font-mono text-xs text-ink-secondary">{b.key.replace('backups/', '')}</span><span className="tabular-nums text-ink-muted">{(b.bytes / 1024 / 1024).toFixed(1)} MB</span></li>
          ))}
        </ul>
      )}
      <p className="text-xs text-ink-muted">{t('The newest 20 are kept. To restore one: download it from R2 and run scripts/backup-d1.sh restore FILE --yes (a safety backup is made first).')}</p>
    </WorkspaceSurface>
  );
}
