'use client';

import { mmToRulerPercent } from '../canvasCoordinates';
import { buildRulerTickValues } from './canvasHelpers';
import { MM_PER_INCH, useUnit } from '../../lib/units';

const RULER_NICE_STEPS_IN = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50];
const RULER_TARGET_LABELS = 14;
const onStep = (value: number, step: number) => Math.abs(Math.round(value / step) * step - value) < step * 1e-6;

interface CanvasRulersProps {
  viewBox: { x: number; y: number; width: number; height: number };
  tickStepMm: number;
  labelStepMm: number;
}

/** The top and left rulers (and their corner) of the canvas; a grid cell each, placed by the parent grid. */
export function CanvasRulers({ viewBox: viewBoxMm, tickStepMm, labelStepMm }: CanvasRulersProps) {
  const unit = useUnit();
  // In inches the whole ruler is worked out in inches (steps of 0.1, 0.25, 0.5, 1 …); the canvas itself stays in millimetres.
  const k = unit === 'in' ? MM_PER_INCH : 1;
  const viewBox = unit === 'in' ? { x: viewBoxMm.x / k, y: viewBoxMm.y / k, width: viewBoxMm.width / k, height: viewBoxMm.height / k } : viewBoxMm;
  const rulerLabelStepMm = unit === 'in' ? RULER_NICE_STEPS_IN.find((step) => step >= viewBox.width / RULER_TARGET_LABELS) ?? 50 : labelStepMm;
  const rulerTickStepMm = unit === 'in' ? rulerLabelStepMm / 5 : tickStepMm;
  const text = (tick: number) => (unit === 'in' ? String(Number(tick.toFixed(2))) : String(Math.round(tick)));
  return (
    <>
            <div className="flex items-center justify-center border-b border-r border-[var(--studio-border)] bg-[var(--studio-well)] text-xs font-semibold leading-none text-[var(--studio-ink-subtle)]" style={{ gridColumn: 1, gridRow: 1 }}>{unit}</div>
            <div
              className="relative overflow-hidden border-b border-[var(--studio-border)] bg-[var(--studio-well)]"
              style={{ gridColumn: 2, gridRow: 1 }}
            >
              {buildRulerTickValues(viewBox.x, viewBox.x + viewBox.width, rulerTickStepMm).map((tick) => (
                <div
                  key={`overlay-top-${tick}`}
                  className="pointer-events-none absolute inset-y-0"
                  style={{ left: mmToRulerPercent(tick, viewBox.x, viewBox.width) }}
                >
                  <div className={`w-px bg-[var(--studio-surface-hover)] ${onStep(tick, rulerLabelStepMm) ? 'h-full' : 'h-2.5'} self-end`} />
                  {onStep(tick, rulerLabelStepMm) && (
                    <span className="absolute left-1 top-1 text-xs font-medium leading-none text-[var(--studio-ink-subtle)]">
                      {text(tick)}
                    </span>
                  )}
                </div>
              ))}
            </div>
            <div
              className="relative overflow-hidden border-r border-[var(--studio-border)] bg-[var(--studio-well)]"
              style={{ gridColumn: 1, gridRow: 2 }}
            >
              {buildRulerTickValues(viewBox.y, viewBox.y + viewBox.height, rulerTickStepMm).map((tick) => (
                <div
                  key={`overlay-left-${tick}`}
                  className="pointer-events-none absolute inset-x-0"
                  style={{ top: mmToRulerPercent(tick, viewBox.y, viewBox.height) }}
                >
                  <div className={`h-px bg-[var(--studio-surface-hover)] ${onStep(tick, rulerLabelStepMm) ? 'w-full' : 'w-2.5'} justify-self-end`} />
                  {onStep(tick, rulerLabelStepMm) && (
                    <span className="absolute left-1 top-1/2 -translate-y-1/2 text-xs font-medium leading-none text-[var(--studio-ink-subtle)]">
                      {text(tick)}
                    </span>
                  )}
                </div>
              ))}
            </div>
    </>
  );
}
