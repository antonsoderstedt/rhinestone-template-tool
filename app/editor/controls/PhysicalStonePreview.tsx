'use client';

import { useState } from 'react';
import { getStoneSizeProfile } from '@/src/lib/rhinestone-engine/profiles/stoneSizes';
import type { Stone } from '@/src/lib/rhinestone-engine/types/index';
import { useT } from '../../lib/i18n';

export default function PhysicalStonePreview({ stones }: { stones: readonly Stone[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(100);
  if (!stones.length) return null;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  if (open) for (const { center: p, holeDiameterMm } of stones) {
    const r = holeDiameterMm / 2;
    left = Math.min(left, p.x - r);
    right = Math.max(right, p.x + r);
    top = Math.min(top, p.y - r);
    bottom = Math.max(bottom, p.y + r);
  }
  const w = right - left, h = bottom - top;
  const mm = (value: number) => value * scale / 100 + 'mm';
  return <>
    <button type="button" className="w-full rounded-lg border border-border p-2 text-sm" onClick={() => setOpen(true)}>
      {t('Preview at actual size')}
    </button>
    {open && <dialog aria-label={t('Preview at actual size')} onCancel={() => setOpen(false)}
      ref={el => { if (el && !el.open) el.showModal(); }}
      className="m-auto w-[90vw] max-w-5xl rounded-2xl bg-surface p-5 text-ink backdrop:bg-black/70">
      <div className="flex items-center justify-between gap-2">
        <h2>{t('Preview at actual size')}</h2>
        <button type="button" className="rounded-lg border border-border px-3 py-1" onClick={() => setOpen(false)}>{t('Close')}</button>
      </div>
      <p className="my-3 text-sm">{t('Adjust the line to 50 mm with a ruler. Check again after zooming or switching screens. This only changes the preview.')}</p>
      <div className="overflow-auto">
        <div data-testid="screen-ruler" className="relative my-2 h-3 border-x border-current" style={{ width: mm(50) }}>
          <div className="absolute inset-x-0 top-1/2 border-t border-current" />
        </div>
      </div>
      <label className="flex items-center gap-3 text-sm">{t('Screen scale')}
        <input type="range" min="40" max="250" step="0.5" value={scale} onChange={event => setScale(Number(event.target.value))} />
        {scale}%
      </label>
      <p className="my-2 text-xs">{t('Visible stones · hole envelope')} {w.toFixed(1)} × {h.toFixed(1)} mm</p>
      <div className="max-h-[55vh] overflow-auto rounded-lg bg-[#121420] p-3">
        <svg data-testid="physical-stones" className="mx-auto" style={{ width: mm(w), height: mm(h), maxWidth: 'none' }}
          viewBox={[left, top, w, h].join(' ')} fill="white">
          {stones.map(s => <circle key={s.id} cx={s.center.x} cy={s.center.y} r={getStoneSizeProfile(s.stoneSize).stoneDiameterMm / 2} />)}
        </svg>
      </div>
    </dialog>}
  </>;
}
