'use client';
import { useState } from 'react';
import { Focus, Shirt } from 'lucide-react';
import { bounds, nice, type Project } from '../project';
import { dotBounds, type Scene } from '../scene';
import GroundArt from '../preview/GroundArt';
import c from './Pattern.module.css';

type Props = { p: Project; scene: Scene; ids: string[]; count: number };
export default function PatternPreview({ p, scene, ids, count }: Props) {
  const [all, showAll] = useState(false);
  const chosen = new Set(ids);
  const dots = scene.dots.filter((d) => chosen.has(d.owner));
  const foil = scene.vinyl.filter((d) => chosen.has(d.owner));
  const bb = dotBounds(dots);
  const box = all
    ? scene.face
    : bounds([
        ...foil.flatMap((f) => f.rings.flat()),
        ...(dots.length
          ? [
              { x: bb.x - bb.w / 2, y: bb.y - bb.h / 2 },
              { x: bb.x + bb.w / 2, y: bb.y + bb.h / 2 },
            ]
          : []),
      ]);
  const pad = Math.max(2, 0.065 * Math.max(box.w, box.h));
  const view = [box.x - box.w / 2 - pad, box.y - box.h / 2 - pad, box.w + 2 * pad, box.h + 2 * pad].join(' ');
  const title = p.garment.side === 'back' ? 'Bak' : 'Fram';

  // Group by ink for fast display on large garments. Only the production
  // exporter writes cut files, from the scene's original millimetre positions.
  const colors = new Map<string, string[]>();
  for (const d of all ? scene.dots : dots) {
    const r = Math.max(d.d / 2, box.h / 250);
    const a = colors.get(d.color) ?? [];
    a.push(
      'M' +
        (d.x - r) +
        ' ' +
        d.y +
        'a' +
        r +
        ' ' +
        r +
        ' 0 1 0 ' +
        2 * r +
        ' 0a' +
        r +
        ' ' +
        r +
        ' 0 1 0 ' +
        -2 * r +
        ' 0'
    );
    colors.set(d.color, a);
  }
  return (
    <div className={c.preview} data-garment={all}>
      <svg viewBox={view} role="img" aria-label={all ? 'Skiss på plagget' : 'Förhandsvisning av mönster'}>
        {all && <GroundArt garment={p.garment} />}
        {(all ? scene.vinyl : foil).map((item, i) => (
          <path
            key={i}
            d={item.path}
            fill={item.color}
            fillRule="evenodd"
            stroke="#ffffff60"
            strokeWidth={box.h / 260}
          />
        ))}
        {[...colors].map(([fill, arcs]) => (
          <path
            key={fill}
            d={arcs.join('')}
            fill={fill}
            stroke={fill.toLowerCase() === '#262438' ? '#ffffff99' : 'none'}
            strokeWidth={box.h / 320}
          />
        ))}
      </svg>
      <div className={c.line}>
        <span aria-live="polite">
          {count ? nice(count, 0) + ' stenar' : 'Vinyl'} · {title}
        </span>
        <button type="button" onClick={() => showAll(!all)}>
          {all ? (
            <>
              <Focus size={14} />
              Detalj
            </>
          ) : (
            <>
              <Shirt size={14} />
              På plagget
            </>
          )}
        </button>
      </div>
    </div>
  );
}
