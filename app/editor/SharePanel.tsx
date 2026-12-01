'use client';

import { useCallback, useEffect, useState } from 'react';
import { Link2 } from 'lucide-react';
import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { buildShareLink } from '../lib/shareLink';
import { createViewLink, listViewLinks, previewRows, revokeViewLink, viewLinkUrl, type ViewLink } from '../lib/viewLinks';

import { useT } from '../lib/i18n';
/** "Copy a link to this design": the design is inside the link, nothing is uploaded. */
export default function SharePanel({
  getProjectJson,
  getStones,
  designName,
  onDone,
}: {
  getProjectJson: () => string | null;
  /** The stones of the design as it will be exported, for the picture a view link shows. */
  getStones?: () => ReadonlyArray<{ center: { x: number; y: number }; holeDiameterMm: number }>;
  designName?: string;
  onDone: (message: string, tone: 'success' | 'warning' | 'error') => void;
}) {
  const t = useT();
  const [days, setDays] = useState(14);
  const [links, setLinks] = useState<ViewLink[] | null>(null);
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const result = await listViewLinks();
    setAvailable(result.ok);
    setLinks(result.ok ? result.value : null);
  }, []);
  useEffect(() => {
    queueMicrotask(() => void refresh());
  }, [refresh]);

  const makeViewLink = async () => {
    const json = getProjectJson();
    const stones = getStones?.() ?? [];
    if (!json || stones.length === 0) {
      onDone('There is no design to share yet.', 'warning');
      return;
    }
    setBusy(true);
    const result = await createViewLink({ name: designName ?? 'Design', project: json, preview: previewRows(stones), days });
    setBusy(false);
    if (!result.ok) {
      onDone(result.reason === 'too-many' ? 'Too many active links. Revoke one first.' : result.reason === 'too-big' ? 'This design is too big for a view link. Send the project file instead.' : result.reason === 'signin' ? 'Sign in again to make a view link.' : 'Could not make the link.', 'error');
      return;
    }
    const url = viewLinkUrl(window.location.origin, result.value.token);
    try {
      await navigator.clipboard.writeText(url);
      onDone(`View link copied. It works until ${result.value.expiresAt.slice(0, 10)}.`, 'success');
    } catch {
      onDone(`View link made: ${url}`, 'success');
    }
    await refresh();
  };

  const revoke = async (token: string) => {
    const result = await revokeViewLink(token);
    onDone(result.ok ? 'The link is revoked: it no longer opens.' : 'Could not revoke the link.', result.ok ? 'success' : 'error');
    await refresh();
  };

  const copy = async () => {
    const json = getProjectJson();
    if (!json) {
      onDone('There is no design to share yet.', 'warning');
      return;
    }
    const result = await buildShareLink(json, window.location.origin, withBasePath('/rhinestone'));
    if (!result.ok) {
      onDone('This design is too big for a link. Send the project file instead (Save project file).', 'warning');
      return;
    }
    try {
      await navigator.clipboard.writeText(result.url);
      onDone('Link copied. Whoever opens it gets their own copy of the design.', 'success');
    } catch {
      onDone('Could not copy the link here. Your browser did not allow it.', 'error');
    }
  };
  return (
    <div className="mt-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3 text-xs text-zinc-300">
      <p className="flex items-center gap-1.5 font-semibold text-zinc-100">
        <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
        {t('Share this design')}
      </p>
      <p className="mt-1 leading-5 text-zinc-400">
        {t('A link with the whole design inside it. Nothing is uploaded; the design never leaves your computer except where you paste the link.')}
      </p>
      <button
        type="button"
        onClick={() => void copy()}
        className="mt-2 inline-flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 font-medium text-zinc-100 hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-purple-400"
      >
        {t('Copy link')}
      </button>

      {available && (
        <div className="mt-3 border-t border-zinc-800 pt-3" data-testid="view-links">
          <p className="font-semibold text-zinc-100">{t('View link for a customer')}</p>
          <p className="mt-1 leading-5 text-zinc-400">{t('A link that shows the design, view only, to someone with no login. It expires, and you can revoke it. The design is stored on your private site until then.')}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-zinc-300">
              {t('Works for')}
              <select value={days} onChange={(event) => setDays(Number(event.target.value))} className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1 text-zinc-100" aria-label={t('Days the link works')}>
                {[1, 7, 14, 30, 90].map((d) => <option key={d} value={d}>{d === 1 ? t('1 day') : t('{n} days', { n: d })}</option>)}
              </select>
            </label>
            <button type="button" disabled={busy} onClick={() => void makeViewLink()} className="inline-flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 font-medium text-zinc-100 hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-purple-400 disabled:opacity-50">
              {t('Make a view link')}
            </button>
          </div>
          {links && links.filter((l) => !l.expired).length > 0 && (
            <ul className="mt-2 space-y-1" aria-label={t('Your view links')}>
              {links.filter((l) => !l.expired).map((l) => (
                <li key={l.token} className="flex items-center justify-between gap-2 text-zinc-300">
                  <span className="min-w-0 truncate">{l.name} · {l.expiresAt.slice(0, 10)}</span>
                  <button type="button" onClick={() => void revoke(l.token)} className="shrink-0 rounded border border-zinc-700 px-2 py-0.5 text-zinc-200 hover:bg-zinc-800">{t('Revoke')}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
