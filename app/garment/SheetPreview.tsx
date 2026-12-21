'use client';

import { useId } from 'react';
import { getRecommendedHoleDiameter, type RepeatableSheet } from '@/src/lib/rhinestone-engine/index';
import { WorkspaceSurface } from '../components/workspace/WorkspaceChrome';
import { useT } from '../lib/i18n';
import { stonesPath } from './garmentView';

/** The sheet pressed three times across and three down, edge to edge, so the joins can be judged before anything is cut. */
export default function SheetPreview({ sheet, turnAlternate }: { sheet: RepeatableSheet; turnAlternate: boolean }) {
  const t = useT();
  const pathId = useId();
  const radius = (sheet.template.stones[0]?.holeDiameterMm ?? getRecommendedHoleDiameter(sheet.stoneSize, sheet.materialProfileId)) / 2;
  const width = sheet.widthMm * 3;
  const height = sheet.heightMm * 3;
  const lines: number[] = [1, 2];
  return (
    <WorkspaceSurface className="p-5">
      <h2 className="text-base font-semibold text-ink">{t('The sheet 3 × 3')}</h2>
      <p className="mt-1 text-sm text-ink-secondary">{t('Nine sheets edge to edge. The dashed lines are the joins: look for a line that shows.')}</p>
      <div className="mt-3 flex justify-center rounded-2xl bg-surface p-3">
        <svg role="img" aria-label={t('The sheet pressed three times across and three down')} viewBox={`0 0 ${width} ${height}`} className="max-h-[60vh] w-full" data-testid="sheet-preview">
          <rect x={0} y={0} width={width} height={height} fill="#f4f1ec" />
          <defs><path id={pathId} d={stonesPath(sheet.points, radius)} fill="#b46835" /></defs>
          {Array.from({ length: 9 }, (_, i) => {
            const col = i % 3;
            const row = Math.floor(i / 3);
            const rotate = turnAlternate && (col + row) % 2 === 1;
            const turn = rotate ? ` rotate(180 ${sheet.widthMm / 2} ${sheet.heightMm / 2})` : '';
            return <use key={i} href={`#${pathId}`} transform={`translate(${col * sheet.widthMm} ${row * sheet.heightMm})${turn}`} />;
          })}
          {lines.map((i) => (
            <g key={i} stroke="#241f17" strokeOpacity={0.5} strokeWidth={width / 500} strokeDasharray={`${width / 70} ${width / 110}`}>
              <line x1={i * sheet.widthMm} y1={0} x2={i * sheet.widthMm} y2={height} />
              <line x1={0} y1={i * sheet.heightMm} x2={width} y2={i * sheet.heightMm} />
            </g>
          ))}
        </svg>
      </div>
    </WorkspaceSurface>
  );
}
