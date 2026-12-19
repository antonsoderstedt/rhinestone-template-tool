'use client';
import {useT} from '../../lib/i18n';
import type {Probe} from './protectedPlan';

export function ProtectedChoice({data}:{data:string}) {
  const t=useT();
  const info:Probe=JSON.parse(data);
  const mask=info.mask?JSON.parse(info.mask):undefined;
  const text=info.rows?.repairs.length?t('Adjusted the spacing along the line.'):
    info.rim&&info.rim.after.method!=='original'?t('Fill adjusted. Edge stones kept in place.'):
    info.colourPlan?t('Colour layers aligned. Compare the available layouts.'):
    info.decision==='ink'?t('Interior lines restored. The outer row is unchanged.'):
    info.decision==='pair'?t('Matched details on both sides.'):
    info.decision==='dots'?t('One stone per source dot.'):
    info.decision==='filled'?t('Wide solid areas detected. Fill selected.'):
    info.reason==='stroke'?t('Following the lines and preserving openings.'):
    info.reason==='registration'?t('The two readings do not align. The original placement was kept.'):
    info.reason==='mixed'||info.reason==='ambiguous'?t('Mixed lines and areas. Compare the outline and fill.'):
    t('A full replacement was unavailable. The combined placement was kept.');
  const mm=(x:number)=>Number(x.toFixed(1));
  return <div data-testid="protected-result" className="space-y-1 text-xs text-ink-secondary" aria-live="polite">
    <p>{text}</p>
    {info.extraInk && <p>{t('Compare placements to try a dark outline with one extra colour.')}</p>}
    {info.missingPaint && <p>{t('Fewer distinct colours were detected. Check the layers.')}</p>}
    {info.recovered && <p>{t('Recovered the shape from transparency. Check the openings.')}</p>}
    {info.visible && <details>
      <summary className="cursor-pointer">{t('Visible artwork')} {mm(info.visible.width)} × {mm(info.visible.height)} mm</summary>
      <p>{t('Source frame')} {mm(info.frame.width)} × {mm(info.frame.height)} mm</p>
      {mask && <svg viewBox={mask.box} role="img" aria-label={t('Detected shape')} className="mx-auto h-16 w-full text-ink-secondary">
        <path d={mask.path} fill="currentColor"/>
      </svg>}
    </details>}
  </div>;
}
