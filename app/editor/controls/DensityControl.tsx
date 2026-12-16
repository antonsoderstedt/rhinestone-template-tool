/**
 * Reusable density preset + custom spacing control
 */

import { useId } from 'react';
import { getDensitySpacing, minimumCentreDistance, type DensityPreset, type StoneSizeId } from '@/src/lib/rhinestone-engine/index';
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
  const minimum = minimumCentreDistance(stoneSize);
  // What the chosen preset means in mm; in Custom, what has been typed.
  const shown = densityPreset === 'custom' ? customSpacingMm : Math.round(getDensitySpacing({ stoneSize, preset: densityPreset }).spacingMm * 100) / 100;
  const tooSmall = densityPreset === 'custom' && typeof customSpacingMm === 'number' && customSpacingMm < minimum;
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
        label={t('Distance between stone centres')}
        value={shown}
        onChange={(value) => {
          if (densityPreset !== 'custom') onDensityChange('custom');
          onCustomSpacingChange(value);
        }}
        unit="mm"
        min={minimum}
        max={60}
        step={0.1}
      />
      <span className={`-mt-2 block text-xs ${tooSmall ? 'text-warning-600' : 'text-ink-muted'}`} role={tooSmall ? 'alert' : undefined}>
        {t('Smallest for this stone: {mm} mm', { mm: Math.round(minimum * 100) / 100 })}
      </span>
    </div>
  );
}
