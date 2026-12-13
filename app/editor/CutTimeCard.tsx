'use client';

import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_CUT_TIME_SETTINGS, describeCutTime, estimateCutTime, type CutTimeSettings, type CutTimeStone } from '@/src/lib/rhinestone-engine/index';
import { readCutTimeSettings, writeCutTimeSettings } from '../lib/cutTimeSettings';
import { editorFieldLabelClassName, editorInputClassName } from './controls/controlStyles';
import { useT } from '../lib/i18n';

/** How long the cutter takes for this design: an estimate from typical speeds, or the owner's own timed seconds per stone. */
export default function CutTimeCard({ stones }: { stones: ReadonlyArray<CutTimeStone> }) {
  const t = useT();
  const [settings, setSettings] = useState<CutTimeSettings>(DEFAULT_CUT_TIME_SETTINGS);
  // start from the defaults so the server and the first client render match, then load what this browser remembers
  useEffect(() => {
    const saved = readCutTimeSettings();
    queueMicrotask(() => setSettings(saved));
  }, []);
  const update = (next: CutTimeSettings) => {
    setSettings(next);
    writeCutTimeSettings(next);
  };
  const estimate = useMemo(() => estimateCutTime(stones, settings), [stones, settings]);
  const modelled = useMemo(() => estimateCutTime(stones, { ...settings, measuredSecondsPerStone: null }), [stones, settings]);
  if (stones.length === 0) return null;
  return (
    <div className="space-y-3" data-testid="cut-time">
      <dl className="space-y-1.5 rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-3 py-2 text-sm">
        <div className="flex justify-between gap-2 font-semibold text-[var(--studio-ink)]" data-testid="cut-time-total"><dt>{t('Cutting time')}</dt><dd>{describeCutTime(estimate.seconds)}</dd></div>
        <div className="flex justify-between gap-2 text-xs"><dt className="text-[var(--studio-ink-muted)]">{t('Holes to cut')}</dt><dd>{estimate.stones.toLocaleString('en-US')}</dd></div>
        <div className="flex justify-between gap-2 text-xs"><dt className="text-[var(--studio-ink-muted)]">{t('Cut length')}</dt><dd>{(estimate.cutLengthMm / 1000).toFixed(1)} m</dd></div>
        <div className="flex justify-between gap-2 text-xs"><dt className="text-[var(--studio-ink-muted)]">{t('Moves between holes')}</dt><dd>{(estimate.travelMm / 1000).toFixed(1)} m</dd></div>
      </dl>
      <label className="flex flex-col gap-1.5">
        <span className={editorFieldLabelClassName}>{t('Seconds per stone on my cutter')}</span>
        <input
          type="number"
          inputMode="decimal"
          min={0}
          step={0.05}
          value={settings.measuredSecondsPerStone ?? ''}
          placeholder={(modelled.seconds / Math.max(1, modelled.stones)).toFixed(2)}
          onChange={(event) => {
            const v = event.target.valueAsNumber;
            update({ ...settings, measuredSecondsPerStone: Number.isFinite(v) && v > 0 ? v : null });
          }}
          className={editorInputClassName}
          aria-label={t('Seconds per stone on my cutter')}
        />
      </label>
      <p className="text-xs leading-5 text-[var(--studio-ink-muted)]">
        {estimate.basis === 'measured'
          ? t('Based on the seconds per stone you typed.')
          : t('A guess from typical cutter speeds. Time a test patch on your cutter and type the seconds per stone for a real number.')}
      </p>
    </div>
  );
}
