'use client';

import { useEffect, useState } from 'react';
import { WorkspaceEmptyState, WorkspaceSurface } from '../components/workspace/WorkspaceChrome';
import { useT } from '../lib/i18n';
import { fetchAudit, type AuditRow, type TrackingFailure } from '../lib/tracking/trackingClient';

type Load = { state: 'loading' } | { state: 'ready'; rows: AuditRow[] } | { state: 'failed'; reason: TrackingFailure };

/** The audit log: every change made in the admin panel, newest first. Read only: it cannot be switched off or edited. */
export default function AuditAdmin() {
  const t = useT();
  const [load, setLoad] = useState<Load>({ state: 'loading' });

  useEffect(() => {
    let cancelled = false;
    void fetchAudit().then((result) => {
      if (!cancelled) setLoad(result.ok ? { state: 'ready', rows: result.value } : { state: 'failed', reason: result.reason });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (load.state === 'loading') return <p className="px-2 text-sm text-ink-secondary" role="status">{t('Loading the log…')}</p>;
  if (load.state === 'failed') {
    return (
      <WorkspaceEmptyState
        title={load.reason === 'signin' ? t('Sign in to open the log') : load.reason === 'unavailable' ? t('The log needs the private site') : t('The log could not be loaded')}
        description={load.reason === 'unavailable' ? t('Changes are logged in the database of your private Cloudflare site.') : t('Reload the page and sign in, or try again in a moment.')}
      />
    );
  }
  if (load.rows.length === 0) return <WorkspaceEmptyState title={t('Nothing logged yet')} description={t('Every change made in the admin panel will be listed here, with who made it and when.')} />;

  return (
    <WorkspaceSurface className="overflow-x-auto p-6">
      <p className="mb-4 text-sm text-ink-secondary">{t('Every change made in the admin panel, newest first. Kept for a year. It cannot be switched off or edited.')}</p>
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead>
          <tr className="text-xs uppercase tracking-[0.14em] text-ink-muted">
            <th className="pb-2 pr-4 font-semibold">{t('When')}</th>
            <th className="pb-2 pr-4 font-semibold">{t('Who')}</th>
            <th className="pb-2 pr-4 font-semibold">{t('Change')}</th>
            <th className="pb-2 font-semibold">{t('What')}</th>
          </tr>
        </thead>
        <tbody>
          {load.rows.map((row, i) => (
            <tr key={`${row.ts}-${i}`} className="border-t border-border/60">
              <td className="whitespace-nowrap py-2 pr-4 tabular-nums text-ink-secondary">{row.ts.replace('T', ' ').slice(0, 19)}</td>
              <td className="py-2 pr-4 text-ink">{row.owner}</td>
              <td className="whitespace-nowrap py-2 pr-4 font-mono text-xs text-ink">{row.method}</td>
              <td className="py-2 font-mono text-xs text-ink-secondary">{row.path}{row.detail ? ` · ${row.detail}` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </WorkspaceSurface>
  );
}
