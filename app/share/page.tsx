'use client';

import { useEffect, useState } from 'react';
import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { buildShareLink } from '../lib/shareLink';
import { useT } from '../lib/i18n';
import { bodyPath, shadowPath, sparkPath, FLOCK_COLOURS } from '../editor/canvas/previewLayers';

interface SharedDesign { name: string; stones: number; expiresAt: string; preview: number[][]; project: string }
type Load = { state: 'loading' } | { state: 'ready'; design: SharedDesign } | { state: 'gone' } | { state: 'failed' };

/** What a customer sees from a view link (ADR 0079): the design as stones on flock, its name and size, and nothing of the studio. The token is after the `#`, so it is never sent anywhere but to the API. */
export default function SharePage() {
  const t = useT();
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [flock, setFlock] = useState(FLOCK_COLOURS[0]!.hex);

  useEffect(() => {
    const token = window.location.hash.replace(/^#/, '');
    if (!/^[A-Za-z0-9_-]{22}$/.test(token)) {
      queueMicrotask(() => setLoad({ state: 'gone' }));
      return;
    }
    let cancelled = false;
    void fetch(withBasePath(`/api/share/${token}`), { cache: 'no-store', credentials: 'omit' })
      .then(async (response) => {
        if (cancelled) return;
        if (response.status === 404) setLoad({ state: 'gone' });
        else if (response.ok) setLoad({ state: 'ready', design: (await response.json()) as SharedDesign });
        else setLoad({ state: 'failed' });
      })
      .catch(() => {
        if (!cancelled) setLoad({ state: 'failed' });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (load.state === 'loading') return <p className="p-8 text-center text-sm text-ink-secondary" role="status">{t('Opening the design…')}</p>;
  if (load.state !== 'ready') {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-3 p-8 text-center" data-testid="share-gone">
        <h1 className="text-lg font-semibold text-ink">{load.state === 'gone' ? t('This link does not exist or has expired') : t('The design could not be opened')}</h1>
        <p className="text-sm text-ink-secondary">{load.state === 'gone' ? t('Ask the person who sent it for a new link.') : t('Try again in a moment.')}</p>
      </div>
    );
  }

  const { design } = load;
  const stones = design.preview.map(([x, y, d]) => ({ center: { x: x!, y: y! }, holeDiameterMm: d! }));
  const xs = stones.map((s) => s.center.x);
  const ys = stones.map((s) => s.center.y);
  const pad = 6;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  const width = Math.max(...xs) - minX + pad;
  const height = Math.max(...ys) - minY + pad;

  const openCopy = async () => {
    const result = await buildShareLink(design.project, window.location.origin, withBasePath('/rhinestone'));
    if (result.ok) window.location.href = result.url;
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4 sm:p-8">
      <header>
        <h1 className="text-2xl font-semibold text-ink" data-testid="share-name">{design.name}</h1>
        <p className="mt-1 text-sm text-ink-secondary">{t('{n} stones · {w} × {h} mm · view only', { n: design.stones, w: Math.round(width - pad), h: Math.round(height - pad) })}</p>
      </header>
      <div className="overflow-hidden rounded-2xl border border-border" style={{ backgroundColor: flock }}>
        <svg role="img" aria-label={t('The design as stones on flock')} viewBox={`${minX} ${minY} ${width} ${height}`} className="block h-auto w-full" data-testid="share-preview">
          <defs>
            <radialGradient id="share-gem" cx="0.38" cy="0.32" r="0.8"><stop offset="0" stopColor="#ffffff" /><stop offset="0.4" stopColor="#dfe9ff" /><stop offset="1" stopColor="#8fa3c9" /></radialGradient>
          </defs>
          <path d={shadowPath(stones)} fill="rgba(0,0,0,0.55)" />
          <path d={bodyPath(stones)} fill="url(#share-gem)" />
          <path d={sparkPath(stones)} fill="rgba(255,255,255,0.8)" />
        </svg>
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('Flock colour')}>
        <span className="text-xs text-ink-muted">{t('Flock')}</span>
        {FLOCK_COLOURS.map((c) => (
          <button key={c.id} type="button" aria-label={t(c.label)} aria-pressed={flock === c.hex} onClick={() => setFlock(c.hex)} className={`h-6 w-6 rounded-full border-2 ${flock === c.hex ? 'border-accent-500' : 'border-border'}`} style={{ backgroundColor: c.hex }} />
        ))}
      </div>
      <p className="text-xs text-ink-muted">{t('This link works until {date}.', { date: design.expiresAt.slice(0, 10) })}</p>
      <div>
        <button type="button" onClick={() => void openCopy()} className="rounded-md border border-border px-3 py-2 text-sm font-medium text-ink hover:bg-surface-raised">{t('Open a copy in the studio')}</button>
      </div>
    </div>
  );
}
