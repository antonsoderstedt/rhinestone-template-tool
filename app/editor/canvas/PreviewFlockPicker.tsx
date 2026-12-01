'use client';

import { useT } from '../../lib/i18n';
import { FLOCK_COLOURS } from './previewLayers';

/** The colour of the flock in the preview: a few swatches beside the canvas buttons. */
export function PreviewFlockPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const t = useT();
  return (
    <div role="group" aria-label={t('Flock colour')} className="absolute bottom-14 right-4 z-10 flex items-center gap-1.5 rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)]/90 px-2 py-1.5 shadow-md backdrop-blur-sm lg:bottom-16" data-testid="flock-picker">
      <span className="text-xs text-[var(--studio-ink-muted)]">{t('Flock')}</span>
      {FLOCK_COLOURS.map((colour) => (
        <button
          key={colour.id}
          type="button"
          title={t(colour.label)}
          aria-label={t(colour.label)}
          aria-pressed={value.toLowerCase() === colour.hex}
          onClick={() => onChange(colour.hex)}
          className={`h-5 w-5 rounded-full border-2 ${value.toLowerCase() === colour.hex ? 'border-[var(--studio-accent,#7c4dff)] ring-2 ring-violet-400/50' : 'border-[var(--studio-border-strong)]'}`}
          style={{ backgroundColor: colour.hex }}
        />
      ))}
    </div>
  );
}
