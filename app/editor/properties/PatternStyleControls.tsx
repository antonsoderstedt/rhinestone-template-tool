'use client';

import { MOTIFS, getRecommendedHoleDiameter, type AllOverFadeFrom, type AllOverPattern, type AllOverStyle, type MotifFill, type MotifId, type MotifLayout, type StoneSizeId } from '@/src/lib/rhinestone-engine/index';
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
  const chosenMotifs: MotifId[] = style.motifs && style.motifs.length > 0 ? style.motifs : ['heart'];
  const toggleMotif = (id: MotifId) => {
    const next = chosenMotifs.includes(id) ? chosenMotifs.filter((m) => m !== id) : [...chosenMotifs, id];
    // At least one motif stays chosen.
    set({ motifs: next.length > 0 ? next : chosenMotifs });
  };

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

      {pattern === 'motifs' && (
        <div className="space-y-3" role="group" aria-label={t('Motifs')}>
          <div className="space-y-1.5">
            <span className={editorFieldLabelClassName}>{t('Motifs')}</span>
            <div className="flex flex-wrap gap-1.5">
              {MOTIFS.map((motif) => (
                <button
                  key={motif.id}
                  type="button"
                  data-testid={`motif-${motif.id}`}
                  aria-pressed={chosenMotifs.includes(motif.id)}
                  onClick={() => toggleMotif(motif.id)}
                  className="rounded-full border border-[var(--studio-border)] px-2.5 py-1 text-xs text-[var(--studio-ink-secondary)] transition hover:border-violet-400/50 hover:text-[var(--studio-ink)] aria-pressed:border-violet-500 aria-pressed:bg-violet-500/15 aria-pressed:text-[var(--studio-ink)]"
                >
                  {t(motif.label)}
                </button>
              ))}
            </div>
            <p className="text-xs text-ink-muted">{t('Choose one, or several to mix.')}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className={editorFieldLabelClassName}>{t('Layout')}</span>
              <select
                aria-label={t('Layout')}
                value={style.motifLayout ?? 'offset'}
                onChange={(event) => set({ motifLayout: event.target.value as MotifLayout })}
                className={editorSelectClassName}
              >
                <option value="offset">{t('Offset rows')}</option>
                <option value="grid">{t('Grid')}</option>
                <option value="scatter">{t('Scatter')}</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <span className={editorFieldLabelClassName}>{t('Fill')}</span>
              <select
                aria-label={t('Fill')}
                value={style.motifFill ?? 'outline'}
                onChange={(event) => set({ motifFill: event.target.value as MotifFill })}
                className={editorSelectClassName}
              >
                <option value="outline">{t('Outline')}</option>
                <option value="filled">{t('Filled')}</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumericInput label={t('Motif size')} value={style.motifSizeMm ?? 30} unit="mm" min={5} max={300} step={1}
              onChange={(v) => set({ motifSizeMm: number(v) })} />
            <NumericInput label={t('Space between')} value={style.motifGapMm ?? 10} unit="mm" min={0} max={300} step={1}
              onChange={(v) => set({ motifGapMm: number(v) })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumericInput label={t('Random tilt')} value={style.motifTiltDeg ?? 0} unit="°" min={0} max={180} step={5}
              onChange={(v) => set({ motifTiltDeg: number(v) })} />
            <NumericInput label={t('Size variation')} value={Math.round((style.motifSizeJitter ?? 0) * 100)} unit="%" min={0} max={50} step={5}
              onChange={(v) => set({ motifSizeJitter: typeof v === 'number' ? v / 100 : undefined })} />
          </div>
        </div>
      )}

      {pattern !== 'motifs' && (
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
      )}
      <div className="space-y-1.5" role="group" aria-label={t('Keep clear along the sides')} data-testid="keep-clear">
        <span className={editorFieldLabelClassName}>{t('Keep clear along the sides')}</span>
        <div className="grid grid-cols-2 gap-3">
          <NumericInput label={t('Left')} value={style.keepClearLeftMm ?? 0} unit="mm" min={0} max={500} step={1} onChange={(v) => set({ keepClearLeftMm: number(v) })} />
          <NumericInput label={t('Right')} value={style.keepClearRightMm ?? 0} unit="mm" min={0} max={500} step={1} onChange={(v) => set({ keepClearRightMm: number(v) })} />
          <NumericInput label={t('Top')} value={style.keepClearTopMm ?? 0} unit="mm" min={0} max={500} step={1} onChange={(v) => set({ keepClearTopMm: number(v) })} />
          <NumericInput label={t('Bottom')} value={style.keepClearBottomMm ?? 0} unit="mm" min={0} max={500} step={1} onChange={(v) => set({ keepClearBottomMm: number(v) })} />
        </div>
        <p className="text-xs text-ink-muted">{t('No stones this close to the side: a seam, a hem or a strap.')}</p>
      </div>
    </div>
  );
}
