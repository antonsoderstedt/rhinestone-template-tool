'use client';

import { useMemo, useState } from 'react';
import {
  PATTERN_CATEGORIES,
  PATTERN_DENSITIES,
  PATTERN_PRESETS,
  PATTERN_SHEETS,
  createAllOverTemplate,
  resolvePatternPreset,
  type PatternDensity,
  type PatternPreset,
  type StoneSizeId,
} from '@/src/lib/rhinestone-engine/index';
import { useT } from '../../lib/i18n';
import { editorFieldLabelClassName, editorSegmentActiveClassName, editorSegmentBaseClassName, editorSegmentIdleClassName } from '../controls/controlStyles';
import type { GridToolState } from '../editorState/types';

/** The patch the library makes to the Grid tool when an entry (and maybe a sheet size) is chosen. */
export function patternLibraryUpdates(
  preset: PatternPreset,
  stoneSize: StoneSizeId,
  density: PatternDensity,
  sheetId: string | null,
): Partial<GridToolState> {
  const resolved = resolvePatternPreset(preset, stoneSize, density);
  const sheet = sheetId ? PATTERN_SHEETS.find((s) => s.id === sheetId) : undefined;
  return {
    mode: 'area',
    areaPattern: resolved.pattern,
    areaStyle: resolved.style,
    areaPreset: { id: preset.id, density },
    densityPreset: 'custom',
    customSpacingMm: resolved.customSpacingMm,
    ...(sheet ? { areaWidthMm: sheet.widthMm, areaHeightMm: sheet.heightMm, areaShape: 'rectangle' as const } : {}),
  };
}

// Keep the useful manual presets and their size packs. Legacy ids still load,
// but the garment gallery supersedes the generated mixtures and animal approximations.
export const MANUAL_PRESETS = PATTERN_PRESETS.filter(p => [
  'grid', 'offset', 'diagonal', 'diamond', 'stripes-across', 'stripes-down', 'stripes-diagonal', 'waves',
  'border-1', 'border-2', 'border-3', 'fade-up', 'fade-right', 'rings-out', 'vignette', 'scatter',
].includes(p.id));
const THUMB_MM = 70;
/** Motifs are bigger than a few stones, so their picture covers more of the sheet. */
const MOTIF_THUMB_MM = 170;

/** A small picture of what an entry looks like: the engine's own stones in a square of the chosen size and density. */
function PatternThumb({ preset, stoneSize, density }: { preset: PatternPreset; stoneSize: StoneSizeId; density: PatternDensity }) {
  const thumb = preset.category === 'motifs' || preset.category === 'animal' ? MOTIF_THUMB_MM : THUMB_MM;
  const picture = useMemo(() => {
    const resolved = resolvePatternPreset(preset, stoneSize, density);
    const template = createAllOverTemplate({
      id: 'thumb',
      name: 'thumb',
      widthMm: thumb,
      heightMm: thumb,
      stoneSize,
      pattern: resolved.pattern,
      style: resolved.style,
      densityPreset: 'custom',
      customSpacingMm: resolved.customSpacingMm,
      seed: 1,
      marginMm: 1.5,
    });
    return template.stones.map((s) => ({ id: s.id, x: s.center.x - 10, y: s.center.y - 10, r: s.holeDiameterMm / 2 }));
  }, [preset, stoneSize, density, thumb]);

  return (
    <svg viewBox={`0 0 ${thumb} ${thumb}`} className="h-24 w-full rounded bg-[var(--studio-well)]" aria-hidden="true" focusable="false">
      {picture.map((c) => (
        <circle key={c.id} cx={c.x} cy={c.y} r={c.r} fill="var(--studio-ink-secondary)" />
      ))}
    </svg>
  );
}

interface PatternLibraryProps {
  stoneSize: StoneSizeId;
  onChoose: (updates: Partial<GridToolState>) => void;
}

/** A browser of ready-made patterns: pick a density and, if wanted, a sheet size, then click a picture. */
export function PatternLibrary({ stoneSize, onChoose }: PatternLibraryProps) {
  const t = useT();
  const [density, setDensity] = useState<PatternDensity>('standard');
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [chosenId, setChosenId] = useState<string | null>(null);

  return (
    <div className="space-y-3" role="group" aria-label={t('Pattern library')} data-testid="pattern-library">
      <span className={editorFieldLabelClassName}>{t('Pattern library')}</span>

      <div className="space-y-1.5" role="group" aria-label={t('Density')}>
        <span className="text-xs text-ink-muted">{t('Density')}</span>
        <div className="grid grid-cols-3 gap-1.5">
          {PATTERN_DENSITIES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              data-testid={`pattern-density-${entry.id}`}
              aria-pressed={density === entry.id}
              onClick={() => setDensity(entry.id)}
              className={`${editorSegmentBaseClassName} text-center text-xs ${density === entry.id ? editorSegmentActiveClassName : editorSegmentIdleClassName}`}
            >
              {t(entry.label)}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5" role="group" aria-label={t('Sheet size')}>
        <span className="text-xs text-ink-muted">{t('Sheet size')}</span>
        <div className="flex flex-wrap gap-1.5">
          {[{ id: null, label: 'Keep the size' }, ...PATTERN_SHEETS].map((sheet) => (
            <button
              key={sheet.id ?? 'keep'}
              type="button"
              data-testid={`pattern-sheet-${sheet.id ?? 'keep'}`}
              aria-pressed={sheetId === sheet.id}
              onClick={() => setSheetId(sheet.id)}
              className="rounded-full border border-[var(--studio-border)] px-2.5 py-1 text-xs text-[var(--studio-ink-secondary)] transition hover:border-violet-400/50 hover:text-[var(--studio-ink)] aria-pressed:border-violet-500 aria-pressed:text-[var(--studio-ink)]"
            >
              {t(sheet.label)}
            </button>
          ))}
        </div>
      </div>

      {PATTERN_CATEGORIES.filter(c => MANUAL_PRESETS.some(p=>p.category===c.id)).map((category) => (
        <div key={category.id} className="space-y-1.5" role="group" aria-label={t(category.label)}>
          <span className="text-xs font-medium text-[var(--studio-ink-secondary)]">{t(category.label)}</span>
          <div className="grid grid-cols-3 gap-2">
            {MANUAL_PRESETS.filter((preset) => preset.category === category.id).map((preset) => (
              <button
                key={preset.id}
                type="button"
                data-testid={`pattern-${preset.id}`}
                aria-pressed={chosenId === preset.id}
                title={t(preset.label)}
                onClick={() => {
                  setChosenId(preset.id);
                  onChoose(patternLibraryUpdates(preset, stoneSize, density, sheetId));
                }}
                className="space-y-1 rounded-md border border-[var(--studio-border)] p-1 text-left transition hover:border-violet-400/50 aria-pressed:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-400"
              >
                <PatternThumb preset={preset} stoneSize={stoneSize} density={density} />
                <span className="block truncate text-xs leading-tight text-[var(--studio-ink-secondary)]">{t(preset.label)}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
