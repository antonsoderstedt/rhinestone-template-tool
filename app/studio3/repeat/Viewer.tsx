'use client';
import type { MouseEvent } from 'react';
import type { Point, Stone } from '../project';
import { dotBounds } from '../scene';
import s from './Repeat.module.css';
type Viewer = {
  dots: Stone[];
  active?: number;
  outline?: Point[];
  bad?: number[];
  choose?: (k: number) => void;
  box?: ReturnType<typeof dotBounds>;
};
export default function Viewer({ dots, active, outline, bad, choose, box = dotBounds(dots) }: Viewer) {
  const pad = Math.max(3, Math.max(box.w, box.h) * 0.075);
  const frame = [box.x - box.w / 2 - pad, box.y - box.h / 2 - pad, box.w + 2 * pad, box.h + 2 * pad].join(
    ' ',
  );
  const marked = new Set(bad);
  const strokes = new Map<string, string[]>();
  dots.forEach((v, i) => {
    const key = marked.has(i) ? '#ff9857' : v.color;
    const radius = v.d / 2;
    const parts = strokes.get(key) ?? [];
    parts.push(
      'M' +
        (v.x - radius) +
        ' ' +
        v.y +
        'a' +
        radius +
        ' ' +
        radius +
        ' 0 1 0 ' +
        v.d +
        ' 0a' +
        radius +
        ' ' +
        radius +
        ' 0 1 0 ' +
        -v.d +
        ' 0',
    );
    strokes.set(key, parts);
  });
  function pick(e: MouseEvent<SVGSVGElement>) {
    const svg = e.currentTarget,
      matrix = svg.getScreenCTM();
    if (!matrix || !choose) return;
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
    let best = Infinity,
      index = 0;
    dots.forEach((v, i) => {
      const d = Math.hypot(v.x - x, v.y - y);
      if (d < best) {
        best = d;
        index = i;
      }
    });
    choose(index);
  }
  const target = active === undefined ? undefined : dots[active];
  return (
    <svg
      className={s.viewer}
      data-pick={!!choose}
      role="img"
      viewBox={frame}
      aria-label="Detaljvy av stenar och bana"
      onClick={choose ? pick : undefined}
    >
      {outline && (
        <polyline
          points={outline.map((p) => p.x + ',' + p.y).join(' ')}
          fill="none"
          stroke="#cfc7ff99"
          strokeWidth="1.2"
          strokeDasharray="4 3"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {[...strokes].map(([fill, arcs]) => (
        <path
          key={fill}
          d={arcs.join('')}
          fill={fill}
          stroke="#ffffff77"
          strokeWidth=".45"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {target && (
        <circle
          cx={target.x}
          cy={target.y}
          r={target.d / 2 + 0.7}
          stroke="#ffcb75"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
          fill="none"
        />
      )}
    </svg>
  );
}
