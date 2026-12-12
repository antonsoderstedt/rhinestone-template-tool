'use client';

import { getRecommendedHoleDiameter, type AllOverFadeFrom, type AllOverPattern, type AllOverStyle, type StoneSizeId } from '@/src/lib/rhinestone-engine/index';
import { useT } from '../../lib/i18n';
import NumericInput from '../controls/NumericInput';
import { editorFieldLabelClassName, editorSelectClassName } from '../controls/controlStyles';

const ACCENT_CHOICES: readonly StoneSizeId[] = ['SS6', 'SS8', 'SS10', 'SS12', 'SS16', 'SS20'];
const LINE_DIRECTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0, label: 'Across' },
  { value: 90, label: 'Down' },
  { value: 45, label: 'Diagonal' },
  { value: 135, label: 'Diagonal, the other way' },
];
const FADE_SIDES: ReadonlyArray<{ value: AllOverFadeFrom; label: string }> = [
  { value: 'top', label: 'The top' },
  { value: 'bottom', label: 'The bottom' },
  { value: 'left', label: 'The left' },
  { value: 'right', label: 'The right' },
];

/** The style without the keys that were cleared, so an empty choice is not saved. */
export function cleanAllOverStyle(style: AllOverStyle): AllOverStyle {
  return Object.fromEntries(Object.entries(style).filter(([, v]) => v !== undefined && v !== '')) as AllOverStyle;
}

interface PatternStyleControlsProps {
  pattern: AllOverPattern;
  stoneSize: StoneSizeId;
  style: AllOverStyle;
  onChange: (style: AllOverStyle) => void;
}

/** The choices that belong to the chosen pattern (the direction of lines, the rows of a border, the side of a fade) and the accent stones. */
export function PatternStyleControls({ pattern, stoneSize, style, onChange }: PatternStyleControlsProps) {
  const t = useT();
  const set = (patch: Partial<AllOverStyle>) => onChange(cleanAllOverStyle({ ...style, ...patch }));
  const number = (value: number | '') => (typeof value === 'number' ? value : undefined);
  const lines = pattern === 'lines' || pattern === 'waves';
  const spreads = pattern === 'fade' || pattern === 'radial';

  return (
    <div className="space-y-3" role="group" aria-label={t('Pattern options')} data-testid="pattern-style">
      {lines && (
        <>
          <div className="space-y-1.5">
            <span className={editorFieldLabelClassName}>{t('Direction')}</span>
            <select
              aria-label={t('Direction')}
              value={style.lineAngleDeg ?? 0}
              onChange={(event) => set({ lineAngleDeg: Number(event.target.value) })}
              className={editorSelectClassName}
            >
              {LINE_DIRECTIONS.map((d) => <option key={d.value} value={d.value}>{t(d.label)}</option>)}
            </select>
          </div>
          <NumericInput label={t('Distance between lines')} value={style.lineGapMm ?? ''} unit="mm" min={1} max={200} step={0.5} placeholder={t('Automatic')}
            onChange={(v) => set({ lineGapMm: number(v) })} />
        </>
      )}
      {pattern === 'waves' && (
        <div className="grid grid-cols-2 gap-3">
          <NumericInput label={t('Swing')} value={style.waveAmplitudeMm ?? 6} unit="mm" min={0} max={60} step={0.5}
            onChange={(v) => set({ waveAmplitudeMm: number(v) })} />
          <NumericInput label={t('Wave length')} value={style.waveLengthMm ?? 40} unit="mm" min={5} max={500} step={1}
            onChange={(v) => set({ waveLengthMm: number(v) })} />
        </div>
      )}
      {pattern === 'border' && (
        <NumericInput label={t('Rows')} value={style.borderRows ?? 2} min={1} max={8} step={1}
          onChange={(v) => set({ borderRows: number(v) })} />
      )}
      {pattern === 'fade' && (
        <div className="space-y-1.5">
          <span className={editorFieldLabelClassName}>{t('Closest together at')}</span>
          <select
            aria-label={t('Closest together at')}
            value={style.fadeFrom ?? 'top'}
            onChange={(event) => set({ fadeFrom: event.target.value as AllOverFadeFrom })}
            className={editorSelectClassName}
          >
            {FADE_SIDES.map((side) => <option key={side.value} value={side.value}>{t(side.label)}</option>)}
          </select>
        </div>
      )}
      {pattern === 'radial' && (
        <div className="space-y-1.5">
          <span className={editorFieldLabelClassName}>{t('Closest together at')}</span>
          <select
            aria-label={t('Closest together at')}
            value={style.radialFrom ?? 'center'}
            onChange={(event) => set({ radialFrom: event.target.value as 'center' | 'edge' })}
            className={editorSelectClassName}
          >
            <option value="center">{t('The middle')}</option>
            <option value="edge">{t('The edge')}</option>
          </select>
        </div>
      )}
      {spreads && (
        <NumericInput label={t('How much it thins out')} value={style.fadeRatio ?? 2} unit="×" min={1} max={8} step={0.1}
          onChange={(v) => set({ fadeRatio: number(v) })} />
      )}

      <div className="space-y-1.5">
        <span className={editorFieldLabelClassName}>{t('Accent stones')}</span>
        <select
          aria-label={t('Accent stones')}
          value={style.accentSize ?? ''}
          onChange={(event) => set({ accentSize: event.target.value === '' ? undefined : (event.target.value as StoneSizeId), accentShare: event.target.value === '' ? undefined : style.accentShare })}
          className={editorSelectClassName}
        >
          <option value="">{t('None')}</option>
          {ACCENT_CHOICES.filter((size) => size !== stoneSize).map((size) => (
            <option key={size} value={size}>{size} · {getRecommendedHoleDiameter(size).toFixed(2)} mm</option>
          ))}
        </select>
        {style.accentSize && (
          <NumericInput label={t('Share of the stones')} value={Math.round((style.accentShare ?? 0.08) * 100)} unit="%" min={1} max={30} step={1}
            onChange={(v) => set({ accentShare: typeof v === 'number' ? v / 100 : undefined })} />
        )}
      </div>
    </div>
  );
}
