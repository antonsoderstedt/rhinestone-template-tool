'use client';

import { getCalibrationSeries, type StoneSizeId } from '@/src/lib/rhinestone-engine/index';
import { useT } from '../lib/i18n';

const MATERIAL = 'magic-flock-cricut-maker';

/**
 * The holes of the calibration sheet for one stone size, as circles drawn at their true size in millimetres: put a stone next to the screen (or the printed
 * sheet) and pick the circle that matches the hole that seated it, instead of typing a number. The chosen value goes into the same box as before.
 */
export default function HoleSeriesPicker({ stoneSize, value, onPick }: { stoneSize: StoneSizeId; value: string; onPick: (diameterMm: string) => void }) {
  const t = useT();
  const series = getCalibrationSeries(stoneSize, MATERIAL);
  const chosen = Number.parseFloat(value);
  return (
    <div role="group" aria-label={t('Holes on the test sheet for {size}', { size: stoneSize })} className="mt-1 flex flex-wrap gap-1.5" data-testid={`hole-series-${stoneSize}`}>
      {series.map((diameter) => {
        const selected = Number.isFinite(chosen) && Math.abs(chosen - diameter) < 0.0005;
        return (
          <button
            key={diameter}
            type="button"
            aria-pressed={selected}
            title={t('Pick the {mm} mm hole', { mm: diameter })}
            onClick={() => onPick(String(diameter))}
            className={`flex flex-col items-center gap-0.5 rounded border px-1.5 py-1 text-xs ${selected ? 'border-accent-500 bg-accent-50 text-ink' : 'border-border bg-surface text-ink-secondary hover:bg-surface-raised'}`}
          >
            {/* the circle is drawn in millimetres: on a normal screen 1 mm is about 3.8 px */}
            <svg width={`${diameter}mm`} height={`${diameter}mm`} viewBox={`0 0 ${diameter} ${diameter}`} aria-hidden="true" className="shrink-0">
              <circle cx={diameter / 2} cy={diameter / 2} r={diameter / 2 - 0.05} fill="none" stroke="currentColor" strokeWidth="0.1" />
            </svg>
            <span>{diameter}</span>
          </button>
        );
      })}
    </div>
  );
}
