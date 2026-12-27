import { clamp, type Point } from '../project';
import { title, toWorld, type Pen, type Result } from './model';
import type { Scene } from '../scene';

type Props = {
  pen: Pen;
  scene: Scene;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  preview?: Result;
  cursor?: Point;
  held?: string;
};

export function Guides({ pen, scene, x, y, z, w, h, preview, cursor, held }: Props) {
  const { draft } = pen;
  const local = (q: Point) => toWorld(draft?.source, q);
  const screen = (pt: Point) => ({ x: x + pt.x * z, y: y + pt.y * z });
  const via = (pt: Point) => screen(local(pt));
  const axis =
    pen.axis || draft?.source?.drawing?.axis !== undefined
      ? [
          via({ x: (pen.axis ?? 0) + (draft?.source ? 0 : scene.face.x), y: -5000 }),
          via({ x: (pen.axis ?? 0) + (draft?.source ? 0 : scene.face.x), y: 5000 }),
        ]
      : [screen({ x: scene.face.x, y: -5000 }), screen({ x: scene.face.x, y: 5000 })];
  const pointer = cursor && screen(cursor);
  const spot = pen.tool === 'dot' && !pen.erase && pointer && preview?.dots[0];
  const lensScale = Math.min(10, Math.max(4, 3 * z));
  const controls = draft?.points ?? [];
  const handles = controls.length > 3 ? [0, controls.length - 1] : controls.map((_, i) => i);
  const path = preview?.path ?? controls.map(local);
  return (
    <>
      {pen.pair && !pen.erase && (
        <line
          pointerEvents="none"
          x1={axis[0].x}
          x2={axis[1].x}
          y1={axis[0].y}
          y2={axis[1].y}
          stroke="#7859ff"
          strokeWidth="1.5"
          strokeDasharray="7 6"
        />
      )}
      {draft && (
        <>
          <polyline
            pointerEvents="none"
            stroke="#7353ff"
            strokeWidth="1.7"
            strokeDasharray="6 4"
            fill="none"
            points={path
              .map((q) => {
                const v = screen(q);
                return v.x + ',' + v.y;
              })
              .join(' ')}
          />
          {draft.guards.map((g, i) => {
            const q = via(g);
            return (
              <circle
                key={i}
                pointerEvents="none"
                cx={q.x}
                cy={q.y}
                r={g.r * z}
                stroke="#d32457aa"
                fill="#fc408833"
              />
            );
          })}
          {!pen.protect &&
            handles.map((i) => {
              const q = via(controls[i]);
              return (
                <g key={i} transform={`translate(${q.x} ${q.y})`} cursor="grab">
                  <circle data-guide={i} r="10" fill="#fff" stroke="#6844db" strokeWidth="2" />
                  <text
                    pointerEvents="none"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight={700}
                    fill="#442f93"
                    y={4}
                  >
                    {i + 1}
                  </text>
                </g>
              );
            })}
        </>
      )}
      {pointer && (pen.erase || pen.protect || pen.tool === 'scatter') && (
        <circle
          pointerEvents="none"
          cx={pointer.x}
          cy={pointer.y}
          r={z * (pen.protect ? (pen.guardRadius ?? 5) : pen.radius)}
          stroke={pen.erase || pen.protect ? '#d52858' : '#7859ff'}
          strokeDasharray="3 3"
          fill="none"
        />
      )}
      {spot && pointer && pen.loupe !== false && (
        <g
          pointerEvents="none"
          transform={`translate(${clamp(pointer.x + 70, 80, w - 60)} ${clamp(pointer.y - 66, 80, h - 65)})`}
        >
          <circle r="48" fill="#212238" stroke="#fff" strokeWidth="3" />
          {scene.dots
            .filter((q) => Math.hypot(q.x - spot.x, q.y - spot.y) * lensScale + (q.d * lensScale) / 2 <= 45)
            .map((q) => (
              <circle
                key={q.id}
                cx={(q.x - spot.x) * lensScale}
                cy={(q.y - spot.y) * lensScale}
                r={(q.d * lensScale) / 2}
                fill={q.color}
                opacity=".8"
              />
            ))}
          <circle
            r={(spot.d * lensScale) / 2 + 2}
            stroke={preview.shifted ? '#fabe6d' : '#bcabff'}
            strokeWidth="2"
            fill={spot.color}
          />
          <text fill="#fff" textAnchor="middle" fontSize="11" y={36}>
            {preview.shifted ? 'Flyttad' : spot.ss}
          </text>
        </g>
      )}
      {held || draft || preview?.skipped ? (
        <g pointerEvents="none" transform={`translate(${w / 2} ${h - 84})`}>
          <rect x="-86" width="172" y="-13" height="26" rx="9" fill="#22213a" />
          <text textAnchor="middle" y="4" fontSize="12" fill="white">
            {held ||
              (pen.tool === 'seam' && controls.length < 3
                ? 'Punkt ' + (controls.length + 1) + ' av 3'
                : preview?.skipped && !preview.dots.length
                  ? 'Upptagen plats'
                  : title[pen.tool ?? 'free'] + ' · ' + (preview?.dots.length ?? 0) + ' stenar')}
          </text>
        </g>
      ) : null}
    </>
  );
}
