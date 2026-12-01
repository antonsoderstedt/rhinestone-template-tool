'use client';

import { STONE_SIZES_SMALL_TO_LARGE, defaultEdgeStoneSize, type StoneSizeId } from '@/src/lib/rhinestone-engine/index';
import { useT } from '../../lib/i18n';

/**
 * "Smaller stones along the edge": a design with two stone sizes (ADR 0076). `stoneSize` is the stone that fills the inside; the edge stone is
 * one of the smaller sizes. Shown for the solid look of artwork and for filled letters; nothing when no smaller stone exists.
 */
export default function EdgeStoneSizeControl({ stoneSize, edgeStoneSize, onChange }: { stoneSize: StoneSizeId; edgeStoneSize: StoneSizeId | null; onChange: (size: StoneSizeId | null) => void }) {
  const t = useT();
  const smaller = STONE_SIZES_SMALL_TO_LARGE.slice(0, STONE_SIZES_SMALL_TO_LARGE.indexOf(stoneSize));
  if (smaller.length === 0) return null;
  const suggested = defaultEdgeStoneSize(stoneSize)!;
  const active = edgeStoneSize !== null && smaller.includes(edgeStoneSize) ? edgeStoneSize : null;
  return (
    <div className="space-y-1.5" data-testid="two-sizes">
      <label className="flex items-start gap-2 text-sm text-ink-secondary">
        <input type="checkbox" checked={active !== null} onChange={(event) => onChange(event.target.checked ? suggested : null)} className="mt-0.5 h-3.5 w-3.5 rounded" />
        <span>
          {t('Smaller stones along the edge')}
          <span className="block text-xs text-ink-muted">{t('Small stones follow the outline and fill the thin parts; the stone size below fills the inside.')}</span>
        </span>
      </label>
      {active !== null && (
        <label className="flex items-center gap-2 pl-5 text-sm text-ink-secondary">
          {t('Edge stones')}
          <select
            aria-label={t('Edge stones')}
            value={active}
            onChange={(event) => onChange(event.target.value as StoneSizeId)}
            className="rounded-md border border-[var(--studio-border-strong)] bg-[var(--studio-well)] px-2 py-1 text-sm text-[var(--studio-ink)]"
          >
            {smaller.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
