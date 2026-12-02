'use client';

import { STONE_COLOUR_PRESETS } from '../stoneColours';
import { DotsPicture } from './TextStyleGallery';
import type { TextThumbnail } from '../textStyleThumbnails';
import { AlertTriangle, Info } from 'lucide-react';
import { defaultEdgeStoneSize, type InteriorPattern, type StoneSizeId } from '@/src/lib/rhinestone-engine/index';
import { ARTWORK_SETUPS, type ArtworkInfo, type ArtworkSetupId } from '../artworkGeneration';
import NumericInput from './NumericInput';
import EdgeStoneSizeControl from './EdgeStoneSizeControl';
import {
  editorFieldLabelClassName,
  editorSegmentActiveClassName,
  editorSegmentBaseClassName,
  editorSegmentIdleClassName,
} from './controlStyles';

import { useT } from '../../lib/i18n';
const INTERIOR_PATTERN_CHOICES: ReadonlyArray<{ id: InteriorPattern; label: string; help: string }> = [
  { id: 'rows', label: 'Rings', help: 'Rows follow the edge, and the middle is evened out. The default.' },
  { id: 'square', label: 'Square', help: 'Straight rows and columns inside the edge row.' },
  { id: 'hex', label: 'Offset rows', help: 'Every second row shifted by half a stone: the most even cover.' },
  { id: 'diagonal', label: 'Diagonal', help: 'A grid turned 45 degrees inside the edge row.' },
  { id: 'scatter', label: 'Scatter', help: 'Evenly spread, like sparkle dust. The same design always gives the same stones.' },
  { id: 'stripes', label: 'Stripes', help: 'Two rows of stones, then an empty row, over and over.' },
  { id: 'stars', label: 'Snow stars', help: 'Small stars of seven stones with room between them.' },
];

/** How the stones are laid out: one of the setups, each shown with what it does. The one the tool recommends for this artwork is marked. */
export function ArtworkLookControl({
  setup,
  recommended = null,
  rowCount,
  onSetupChange,
  onRowCountChange,
  exactSpacing = false,
  onExactSpacingChange,
  interiorPattern = 'rows',
  onInteriorPatternChange,
  stoneSize,
  edgeStoneSize = null,
  onEdgeStoneSizeChange,
  thumbnails,
}: {
  /** The artwork in each look, as stones. */
  thumbnails?: Partial<Record<ArtworkSetupId, TextThumbnail>>;
  setup: ArtworkSetupId;
  /** The setup the tool chose for this artwork when it was uploaded. */
  recommended?: ArtworkSetupId | null;
  rowCount: number;
  onSetupChange: (setup: ArtworkSetupId) => void;
  onRowCountChange: (rows: number) => void;
  /** Solid look only: keep to the chosen spacing. */
  exactSpacing?: boolean;
  onExactSpacingChange?: (exact: boolean) => void;
  /** Solid look, one stone size: how the inside is filled after the edge row. */
  interiorPattern?: InteriorPattern;
  onInteriorPatternChange?: (pattern: InteriorPattern) => void;
  /** The chosen stone size: with two sizes it fills the inside. */
  stoneSize?: StoneSizeId;
  /** Solid look with two sizes: the smaller stone along the edge; null = one size. */
  edgeStoneSize?: StoneSizeId | null;
  onEdgeStoneSizeChange?: (size: StoneSizeId | null) => void;
}) {
  const t = useT();
  const look = setup === 'two-sizes' ? 'solid' : setup;
  // "two sizes" is only offered when a smaller stone exists
  const options = ARTWORK_SETUPS.filter((option) => option.id !== 'two-sizes' || (stoneSize !== undefined && defaultEdgeStoneSize(stoneSize) !== null));
  const current = options.find((option) => option.id === setup) ?? options[0]!;
  return (
    <div className="space-y-2">
      <div className={editorFieldLabelClassName}>{t('Look')}</div>
      <div role="group" aria-label={t('Look')} className="grid grid-cols-2 gap-1.5">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onSetupChange(option.id)}
            aria-pressed={setup === option.id}
            className={`${editorSegmentBaseClassName} text-center ${setup === option.id ? editorSegmentActiveClassName : editorSegmentIdleClassName}`}
          >
            {thumbnails?.[option.id] && (
              <span className="mb-1 block text-center">
                <DotsPicture thumbnail={thumbnails[option.id]!} />
              </span>
            )}
            <span className="text-sm font-medium">{t(option.label)}</span>
            {recommended === option.id && <span className="mt-0.5 block text-xs font-semibold uppercase tracking-wide text-accent-600" data-testid="recommended-setup">{t('Recommended')}</span>}
          </button>
        ))}
      </div>
      <p className="text-xs text-ink-muted">{t(current.help)}</p>
      {look === 'solid' && stoneSize && onEdgeStoneSizeChange && <EdgeStoneSizeControl stoneSize={stoneSize} edgeStoneSize={edgeStoneSize} onChange={onEdgeStoneSizeChange} />}
      {look === 'solid' && setup !== 'two-sizes' && onInteriorPatternChange && (
        <div className="space-y-1">
          <div className={editorFieldLabelClassName}>{t('Fill pattern')}</div>
          <div role="group" aria-label={t('Fill pattern')} data-testid="interior-pattern" className="grid grid-cols-3 gap-1.5">
            {INTERIOR_PATTERN_CHOICES.map((choice) => (
              <button
                key={choice.id}
                type="button"
                onClick={() => onInteriorPatternChange(choice.id)}
                aria-pressed={interiorPattern === choice.id}
                title={t(choice.help)}
                className={`${editorSegmentBaseClassName} text-center ${interiorPattern === choice.id ? editorSegmentActiveClassName : editorSegmentIdleClassName}`}
              >
                <span className="text-sm font-medium">{t(choice.label)}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-muted">{t(INTERIOR_PATTERN_CHOICES.find((choice) => choice.id === interiorPattern)?.help ?? INTERIOR_PATTERN_CHOICES[0]!.help)}</p>
        </div>
      )}
      {look === 'solid' && onExactSpacingChange && (
        <label className="flex items-start gap-2 text-sm text-ink-secondary">
          <input type="checkbox" checked={exactSpacing} onChange={(event) => onExactSpacingChange(event.target.checked)} className="mt-0.5 h-3.5 w-3.5 rounded" />
          <span>
            {t('Keep the exact spacing')}
            <span className="block text-xs text-ink-muted">{t('Off: the stones are spread up to 10 % further apart where there is room, for an even fill.')}</span>
          </span>
        </label>
      )}
      {look === 'rows' && (
        <NumericInput
          label={t('Rows')}
          value={rowCount}
          onChange={(value) => onRowCountChange(typeof value === 'number' ? Math.max(1, Math.min(20, Math.round(value))) : 3)}
          min={1}
          max={20}
          step={1}
        />
      )}
    </div>
  );
}

/** The colours found in the artwork. A colour can be left out (a white background is by default). */
export function ArtworkLayersList({
  layers,
  stoneColours = {},
  onToggle,
  onStoneColour,
}: {
  layers: ArtworkInfo['layers'];
  /** The stone colour chosen for each artwork colour. */
  stoneColours?: Record<string, string>;
  onToggle: (colour: string, role: 'stones' | 'ignore') => void;
  /** `null` = the artwork's own colour. */
  onStoneColour?: (colour: string, hex: string | null) => void;
}) {
  const t = useT();
  if (layers.length < 2) return null;
  return (
    <div className="space-y-2">
      <div className={editorFieldLabelClassName}>{t('Colours in the artwork')}</div>
      <ul className="space-y-1.5">
        {layers.map((layer) => (
          <li key={layer.colour}>
            <label className="flex items-center gap-2 text-sm text-ink-secondary">
              <input
                type="checkbox"
                checked={layer.role === 'stones'}
                onChange={(event) => onToggle(layer.colour, event.target.checked ? 'stones' : 'ignore')}
                className="h-3.5 w-3.5 rounded"
              />
              <span
                aria-hidden="true"
                className="h-4 w-4 shrink-0 rounded border border-[var(--studio-border-strong)]"
                style={{ backgroundColor: layer.colour }}
              />
              <span className="min-w-0 flex-1 truncate">
                {layer.colour}
                <span className="ml-1.5 text-xs text-ink-muted">{layer.role === 'stones' ? `${layer.stones} stones` : 'left out'}</span>
              </span>
            </label>
            {onStoneColour && layer.role === 'stones' && (
              <label className="ml-9 mt-1 flex items-center gap-2 text-xs text-ink-muted">
                {t('Stones are')}
                <select
                  aria-label={`Stone colour for ${layer.colour}`}
                  value={stoneColours[layer.colour] ?? ''}
                  onChange={(event) => onStoneColour(layer.colour, event.target.value === '' ? null : event.target.value)}
                  className="rounded-md border border-[var(--studio-border-strong)] bg-[var(--studio-well)] px-2 py-1 text-xs text-[var(--studio-ink)]"
                >
                  <option value="">the same colour</option>
                  {STONE_COLOUR_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.hex}>{preset.label}</option>
                  ))}
                </select>
              </label>
            )}
            {layer.reason && layer.role === 'ignore' && <p className="ml-9 mt-0.5 text-xs text-ink-muted">{layer.reason}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

const SIZE_ORDER: StoneSizeId[] = ['SS6', 'SS10', 'SS16'];

/** Whether the artwork is fine enough for the chosen stone at this size, and what to do about it. */
export function ArtworkAdvice({
  info,
  stoneSize,
  onSetWidth,
  onSetStoneSize,
}: {
  info: ArtworkInfo;
  stoneSize: StoneSizeId;
  onSetWidth: (widthMm: number) => void;
  onSetStoneSize: (size: StoneSizeId) => void;
}) {
  const t = useT();
  const report = info.feasibility;
  const current = report?.perSize.find((entry) => entry.stoneSize === stoneSize);
  if (!report || !current) return null;
  const lines: string[] = [];
  if (current.lostShapes > 0) {
    lines.push(t('{lost} of {total} shapes are thinner than one {size} stone and get none.', { lost: current.lostShapes, total: current.totalShapes, size: stoneSize }));
  }
  if (current.verdict === 'good' && current.lostShapes === 0) {
    return (
      <p className="flex items-start gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200" data-testid="artwork-advice">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {t('The detail in this artwork fits {size} stones at {width} mm wide.', { size: stoneSize, width: Math.round(report.widthMm) })}
      </p>
    );
  }
  const share = Math.round(current.thinAreaShare * 100);
  if (current.verdict !== 'good') {
    lines.unshift(
      current.verdict === 'too-small'
        ? t('Too fine for {size} at {width} mm: {share}% of the artwork is thinner than a stone.', { size: stoneSize, width: Math.round(report.widthMm), share })
        : t('{share}% of the artwork is thinner than a {size} stone and will be simplified.', { share, size: stoneSize }),
    );
  }
  const suggestion = current.suggestedWidthMm !== null ? Math.ceil(current.suggestedWidthMm / 10) * 10 : null;
  const smaller = SIZE_ORDER.slice(0, SIZE_ORDER.indexOf(stoneSize)).reverse().find((size) => report.perSize.find((e) => e.stoneSize === size)?.verdict === 'good');
  return (
    <div className="space-y-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-100" data-testid="artwork-advice">
      <p className="flex items-start gap-1.5">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{lines.join(' ')}</span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {suggestion !== null && suggestion > report.widthMm && (
          <button
            type="button"
            onClick={() => onSetWidth(suggestion)}
            className="rounded-md border border-amber-400/40 px-2 py-1 font-medium hover:bg-amber-500/20 focus:outline-none focus:ring-2 focus:ring-amber-400"
          >
            {t('Make it {width} mm wide', { width: suggestion })}
          </button>
        )}
        {smaller && (
          <button
            type="button"
            onClick={() => onSetStoneSize(smaller)}
            className="rounded-md border border-amber-400/40 px-2 py-1 font-medium hover:bg-amber-500/20 focus:outline-none focus:ring-2 focus:ring-amber-400"
          >
            {t('Use {size} stones', { size: smaller })}
          </button>
        )}
      </div>
    </div>
  );
}
