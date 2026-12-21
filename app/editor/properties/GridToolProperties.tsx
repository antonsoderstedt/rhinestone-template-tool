'use client';

import StoneProfileControl from '../controls/StoneProfileControl';
import DensityControl from '../controls/DensityControl';
import NumericInput from '../controls/NumericInput';
import { editorFieldLabelClassName, editorSegmentActiveClassName, editorSegmentBaseClassName, editorSegmentIdleClassName, editorSelectClassName } from '../controls/controlStyles';
import { ALL_OVER_PATTERNS, AREA_SHAPES, getRecommendedHoleDiameter, isSeamlessPattern, resolveAllOverSpacing, seamlessTile, type AllOverPattern, type AreaShape, type StoneSizeId } from '@/src/lib/rhinestone-engine/index';
import { useT } from '../../lib/i18n';
import { ToolPropertiesProps } from './shared';
import { findPrint, GARMENT_PRINTS } from '@/src/lib/rhinestone-engine/allOver/garmentPrints';
import { GarmentGallery, choosePrint } from './GarmentGallery';
import { PatternLibrary } from './PatternLibrary';
import { PatternStyleControls, cleanAllOverStyle } from './PatternStyleControls';

/** Sizes people cover with stones all over. Millimetres; the user can type any size. */
export const ALL_OVER_PRESETS: ReadonlyArray<{ label: string; widthMm: number; heightMm: number; shape: AreaShape }> = [
  { label: 'Back pocket', widthMm: 130, heightMm: 140, shape: 'back-pocket' },
  { label: 'Front pocket', widthMm: 110, heightMm: 130, shape: 'front-pocket' },
  { label: 'Jeans leg', widthMm: 250, heightMm: 1000, shape: 'tapered' },
  { label: 'Sleeve', widthMm: 100, heightMm: 450, shape: 'tapered' },
  { label: 'Tote bag', widthMm: 300, heightMm: 350, shape: 'rectangle' },
  { label: 'A4 sheet', widthMm: 210, heightMm: 297, shape: 'rectangle' },
];

/**
 * A ready-made pattern: 12 rows of 11 and 10 stones in turn (126 stones), as sold as a full-size "diamond dots" sheet.
 * With SS10 the stones are 28.84 mm apart and the area is 10 spacings wide and 11 high plus one hole (11.49 x 12.63 in).
 * Other sizes are the same picture scaled by the size of the hole, so the stones sit in the same proportion to the gaps.
 */
export const DIAMOND_DOTS_SPACING_MM = 28.84;
export const DIAMOND_DOTS_SIZES: readonly StoneSizeId[] = ['SS10', 'SS6'];

export function diamondDotsPreset(stoneSize: StoneSizeId) {
  const hole = getRecommendedHoleDiameter(stoneSize);
  const spacingMm = Math.round(DIAMOND_DOTS_SPACING_MM * (hole / getRecommendedHoleDiameter('SS10')) * 100) / 100;
  return {
    stoneSize,
    widthMm: Math.round((10 * spacingMm + hole) * 100) / 100,
    heightMm: Math.round((11 * spacingMm + hole) * 100) / 100,
    spacingMm,
  };
}

export function GridToolProperties({ state, dispatch }: ToolPropertiesProps) {
  const t = useT();
  const { gridTool } = state;
  const area = gridTool.mode === 'area';
  const design = area ? findPrint(gridTool.areaStyle?.printId) : undefined;
  const pattern = ALL_OVER_PATTERNS.find((entry) => entry.id === gridTool.areaPattern);
  // A seamless repeat: only lattice patterns in a rectangle, and the offset ones need a spacing of two stone widths or more.
  const seamlessPossible = area && gridTool.areaShape === 'rectangle' && isSeamlessPattern(gridTool.areaPattern);
  const seamlessOn = seamlessPossible && gridTool.areaStyle?.seamless === true;
  const seamlessSheet = seamlessPossible
    ? (() => {
        try {
          const { hole, pitch } = resolveAllOverSpacing(gridTool.stoneSize, gridTool.densityPreset, typeof gridTool.customSpacingMm === 'number' ? gridTool.customSpacingMm : undefined);
          return typeof gridTool.areaWidthMm === 'number' && typeof gridTool.areaHeightMm === 'number'
            ? seamlessTile(gridTool.areaPattern as Parameters<typeof seamlessTile>[0], pitch, hole, gridTool.areaWidthMm, gridTool.areaHeightMm)
            : null;
        } catch {
          return null;
        }
      })()
    : null;

  function switchMode(mode: 'area' | 'rows') {
    if (mode === 'rows') return dispatch({ type:'UPDATE_GRID_TOOL', updates: { mode } });
    if (gridTool.areaStyle?.printId) {
      dispatch({ type:'UPDATE_GRID_TOOL', updates: { mode, areaStyle:{}, areaPattern:'hex', densityPreset:'airy' } });
      return;
    }
    const densityPreset = gridTool.mode === 'rows' && gridTool.densityPreset === 'standard' ? 'airy' : gridTool.densityPreset;
    dispatch({ type:'UPDATE_GRID_TOOL', updates: { mode, densityPreset } });
  }

  return (
    <div className="space-y-4">
      <div role="group" aria-label={t('What to make')} className="grid grid-cols-2 gap-1.5">
        <button type="button" className={`${editorSegmentBaseClassName} col-span-2 ${design ? editorSegmentActiveClassName : editorSegmentIdleClassName}`}
          aria-pressed={!!design} data-testid="garment-prints"
          onClick={() => {
            if (!design) dispatch({ type:'UPDATE_GRID_TOOL', updates: gridTool.areaStyle?.printId ? {mode:'area'} : choosePrint(GARMENT_PRINTS[0],gridTool.stoneSize) });
          }}>
          <span className="block text-sm font-medium">{t('Garment patterns')}</span>
          <span className="block text-xs text-ink-muted">{t('Seamless sheets, borders and pockets')}</span>
        </button>
        {([
          { mode: 'rows', label: 'Rows and columns', note: 'A block of stones' },
          { mode: 'area', label: 'Cover an area', note: 'Jeans, a pocket, a whole garment' },
        ] as const).map((option) => (
          <button
            key={option.mode}
            type="button"
            aria-pressed={!design && gridTool.mode === option.mode}
            onClick={() => switchMode(option.mode)}
            className={`${editorSegmentBaseClassName} text-left ${!design && gridTool.mode === option.mode ? editorSegmentActiveClassName : editorSegmentIdleClassName}`}
          >
            <span className="block text-sm font-medium">{t(option.label)}</span>
            {!design && <span className="block text-xs text-ink-muted">{t(option.note)}</span>}
          </button>
        ))}
      </div>

      {!area && (
        <div className="grid grid-cols-2 gap-3">
          <NumericInput
            label={t('Columns')}
            value={gridTool.columns}
            onChange={(val) => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { columns: typeof val === 'number' ? val : 1 } })}
            min={1}
            max={100}
          />

          <NumericInput
            label={t('Rows')}
            value={gridTool.rows}
            onChange={(val) => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { rows: typeof val === 'number' ? val : 1 } })}
            min={1}
            max={100}
          />
        </div>
      )}

      {design && <GarmentGallery key={design.group} grid={gridTool} design={design} template={state.template}
        update={updates => dispatch({type:'UPDATE_GRID_TOOL', updates})} />}
      {area && !design && (
        <>
          <div className="space-y-1.5" role="group" aria-label={t('Common sizes')}>
            <span className={editorFieldLabelClassName}>{t('Common sizes')}</span>
            <div className="flex flex-wrap gap-1.5">
              {ALL_OVER_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { areaWidthMm: preset.widthMm, areaHeightMm: preset.heightMm, areaShape: preset.shape } })}
                  aria-pressed={gridTool.areaWidthMm === preset.widthMm && gridTool.areaHeightMm === preset.heightMm && gridTool.areaShape === preset.shape}
                  className="rounded-full border border-[var(--studio-border)] px-2.5 py-1 text-xs text-[var(--studio-ink-secondary)] transition hover:border-violet-400/50 hover:text-[var(--studio-ink)] aria-pressed:border-violet-500 aria-pressed:text-[var(--studio-ink)]"
                >
                  {t(preset.label)} · {preset.widthMm} × {preset.heightMm}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5" role="group" aria-label={t('Ready-made patterns')}>
            <span className={editorFieldLabelClassName}>{t('Ready-made patterns')}</span>
            <div className="flex flex-wrap gap-1.5">
              {DIAMOND_DOTS_SIZES.map((size) => {
                const preset = diamondDotsPreset(size);
                return (
                  <button
                    key={size}
                    type="button"
                    data-testid={`preset-diamond-dots-${size.toLowerCase()}`}
                    onClick={() => dispatch({
                      type: 'UPDATE_GRID_TOOL',
                      updates: {
                        areaWidthMm: preset.widthMm,
                        areaHeightMm: preset.heightMm,
                        areaShape: 'rectangle',
                        areaPattern: 'diamond',
                        stoneSize: size,
                        densityPreset: 'custom',
                        customSpacingMm: preset.spacingMm,
                      },
                    })}
                    aria-pressed={gridTool.areaPattern === 'diamond' && gridTool.stoneSize === size && gridTool.areaWidthMm === preset.widthMm && gridTool.areaHeightMm === preset.heightMm && gridTool.areaShape === 'rectangle' && gridTool.densityPreset === 'custom' && gridTool.customSpacingMm === preset.spacingMm}
                    className="rounded-full border border-[var(--studio-border)] px-2.5 py-1 text-xs text-[var(--studio-ink-secondary)] transition hover:border-violet-400/50 hover:text-[var(--studio-ink)] aria-pressed:border-violet-500 aria-pressed:text-[var(--studio-ink)]"
                  >
                    {t('Diamond dots')} · {size} · {t('126 stones')}
                  </button>
                );
              })}
            </div>
          </div>
          <PatternLibrary stoneSize={gridTool.stoneSize} onChoose={(updates) => dispatch({ type: 'UPDATE_GRID_TOOL', updates })} />
          <div className="space-y-1.5" role="group" aria-label={t('Shape')}>
            <span className={editorFieldLabelClassName}>{t('Shape')}</span>
            <div className="flex flex-wrap gap-1.5">
              {AREA_SHAPES.map((shape) => (
                <button
                  key={shape.id}
                  type="button"
                  onClick={() => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { areaShape: shape.id } })}
                  aria-pressed={gridTool.areaShape === shape.id}
                  className="rounded-full border border-[var(--studio-border)] px-2.5 py-1 text-xs text-[var(--studio-ink-secondary)] transition hover:border-violet-400/50 hover:text-[var(--studio-ink)] aria-pressed:border-violet-500 aria-pressed:text-[var(--studio-ink)]"
                >
                  {t(shape.label)}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumericInput label={t('Width')} value={gridTool.areaWidthMm} unit="mm" min={10} max={2000} step={5}
              onChange={(val) => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { areaWidthMm: val } })} />
            <NumericInput label={t('Height')} value={gridTool.areaHeightMm} unit="mm" min={10} max={2000} step={5}
              onChange={(val) => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { areaHeightMm: val } })} />
          </div>
          <div className="space-y-1.5">
            <span className={editorFieldLabelClassName}>{t('Pattern')}</span>
            <select
              aria-label={t('Pattern')}
              value={gridTool.areaPattern}
              onChange={(event) => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { areaPattern: event.target.value as AllOverPattern } })}
              className={editorSelectClassName}
            >
              {ALL_OVER_PATTERNS.map((entry) => (
                <option key={entry.id} value={entry.id}>{t(entry.label)}</option>
              ))}
            </select>
            {pattern && <p className="text-xs text-ink-muted">{t(pattern.description)}</p>}
          </div>
          <PatternStyleControls
            pattern={gridTool.areaPattern}
            stoneSize={gridTool.stoneSize}
            style={gridTool.areaStyle ?? {}}
            onChange={(areaStyle) => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { areaStyle } })}
          />
          {seamlessPossible && (
            <div className="space-y-1.5" data-testid="seamless-repeat">
              <label className="flex items-center gap-2 text-xs font-medium text-ink-secondary cursor-pointer">
                <input
                  type="checkbox"
                  checked={seamlessOn}
                  onChange={(event) => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { areaStyle: cleanAllOverStyle({ ...(gridTool.areaStyle ?? {}), seamless: event.target.checked ? true : undefined }) } })}
                  className="rounded border-border bg-surface-sunken text-accent-600 focus:ring-accent-500 focus:ring-offset-0"
                />
                {t('Seamless repeat')}
              </label>
              <p className="text-xs text-ink-muted">
                {seamlessOn && seamlessSheet
                  ? `${t('Sheet')}: ${seamlessSheet.widthMm.toFixed(1)} × ${seamlessSheet.heightMm.toFixed(1)} mm. ${t('Lay copies side by side or above each other and the pattern carries on across the seam.')}`
                  : seamlessSheet
                    ? t('Make sheets you can lay next to each other with the pattern carrying on across the seam.')
                    : t('Needs a bigger area, or (for offset patterns) a spacing of at least two stone widths.')}
              </p>
              {seamlessOn && seamlessSheet && (seamlessSheet.widthMm !== gridTool.areaWidthMm || seamlessSheet.heightMm !== gridTool.areaHeightMm) && (
                <button
                  type="button"
                  data-testid="seamless-fit"
                  onClick={() => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { areaWidthMm: seamlessSheet.widthMm, areaHeightMm: seamlessSheet.heightMm } })}
                  className="rounded-md border border-[var(--studio-border)] px-3 py-2 text-xs font-medium text-[var(--studio-ink-secondary)] hover:border-violet-400/50 focus:outline-none focus:ring-2 focus:ring-accent-400"
                >
                  {t('Fit the area to the sheet')}
                </button>
              )}
            </div>
          )}
          {(gridTool.areaPattern === 'scatter' || gridTool.areaPattern === 'motifs') && (
            <button
              type="button"
              onClick={() => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { areaSeed: gridTool.areaSeed + 1 } })}
              className="rounded-md border border-[var(--studio-border)] px-3 py-2 text-xs font-medium text-[var(--studio-ink-secondary)] hover:border-violet-400/50 focus:outline-none focus:ring-2 focus:ring-accent-400"
            >
              {t('Shuffle')}
            </button>
          )}
          <p className="text-xs text-ink-muted">{t('A design bigger than a mat is cut in parts: choose Cut in parts when you export.')}</p>
        </>
      )}

      {!design && <>
      <StoneProfileControl
        value={gridTool.stoneSize}
        onChange={(size) => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { stoneSize: size } })}
      />

      <DensityControl
        stoneSize={gridTool.stoneSize}
        densityPreset={gridTool.densityPreset}
        customSpacingMm={gridTool.customSpacingMm}
        onDensityChange={(preset) => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { densityPreset: preset } })}
        onCustomSpacingChange={(val) => dispatch({ type: 'UPDATE_GRID_TOOL', updates: { customSpacingMm: val } })}
      />
      </>}
    </div>
  );
}
