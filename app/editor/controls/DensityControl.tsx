/**
 * Reusable density preset + custom spacing control
 */

import { useId } from 'react';
import { getDensitySpacing, getRecommendedHoleDiameter, minimumCentreDistance, type DensityPreset, type StoneSizeId } from '@/src/lib/rhinestone-engine/index';
import NumericInput from './NumericInput';
import { editorSelectClassName } from './controlStyles';
import { GLOSSARY } from '../editorUi';
import FieldHeader from './FieldHeader';

import { useT } from '../../lib/i18n';
interface DensityControlProps {
  /** The stone decides the smallest distance and what each preset means in mm. */
  stoneSize: StoneSizeId;
  densityPreset: DensityPreset;
  customSpacingMm: number | '';
  onDensityChange: (preset: DensityPreset) => void;
  onCustomSpacingChange: (value: number | '') => void;
}

const DENSITY_OPTIONS: { value: DensityPreset; label: string }[] = [
  { value: 'airy', label: 'Airy' },
  { value: 'loose', label: 'Loose' },
  { value: 'safe', label: 'Safe' },
  { value: 'standard', label: 'Standard' },
  { value: 'dense', label: 'Dense' },
  { value: 'custom', label: 'Custom' },
];

export default function DensityControl({
  stoneSize,
  densityPreset,
  customSpacingMm,
  onDensityChange,
  onCustomSpacingChange,
}: DensityControlProps) {
  const t = useT();
  const selectId = useId();
  // What is shown and typed is the gap between two stones, edge to edge; what is kept is the centre distance.
  const hole = getRecommendedHoleDiameter(stoneSize);
  const toGap = (centreMm: number) => Math.round((centreMm - hole) * 1000) / 1000;
  const minimum = minimumCentreDistance(stoneSize);
  const smallestGap = toGap(minimum);
  // What the chosen preset means; in Custom, what has been typed.
  const shown = densityPreset !== 'custom'
    ? Math.round(toGap(getDensitySpacing({ stoneSize, preset: densityPreset }).spacingMm) * 100) / 100
    : typeof customSpacingMm === 'number' ? toGap(customSpacingMm) : '';
  const tooSmall = densityPreset === 'custom' && typeof customSpacingMm === 'number' && customSpacingMm < minimum - 1e-9;
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-1.5">
        <FieldHeader
          label={t('Spacing')}
          htmlFor={selectId}
          help={`${GLOSSARY.spacing} Safe and Loose leave more room, Dense packs stones tighter, Custom lets you type a distance.`}
        />
        <select
          id={selectId}
          value={densityPreset}
          onChange={(e) => onDensityChange(e.target.value as DensityPreset)}
          className={editorSelectClassName}
        >
          {DENSITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <NumericInput
        label={t('Gap between stones (edge to edge)')}
        value={shown}
        onChange={(value) => {
          if (densityPreset !== 'custom') onDensityChange('custom');
          onCustomSpacingChange(typeof value === 'number' ? Math.round((value + hole) * 1000) / 1000 : value);
        }}
        unit="mm"
        min={smallestGap}
        max={60}
        step={0.1}
      />
      <span className={`-mt-2 block text-xs ${tooSmall ? 'text-warning-600' : 'text-ink-muted'}`} role={tooSmall ? 'alert' : undefined}>
        {t('Smallest for this stone: {mm} mm', { mm: Math.round(smallestGap * 100) / 100 })}
      </span>
    </div>
  );
}
