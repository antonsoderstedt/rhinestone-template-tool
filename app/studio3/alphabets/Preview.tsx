import type { Point } from '../project';
import type { LetterDesign } from './data';
import type { LetterPlan } from './build';
import { studioColor } from './studioFonts';
import m from './Letters.module.css';

export function Dots({ points, d }: { points: Point[]; d: number }) {
  const r = d / 2;
  const arc = 'a' + r + ' ' + r + ' 0 1 0 ' + d + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -d + ' 0';
  return <path d={points.map((p) => 'M' + (p.x - r).toFixed(3) + ' ' + p.y.toFixed(3) + arc).join('')} />;
}
export const mm = (n: number) => n.toLocaleString('sv-SE', { maximumFractionDigits: 1 });

export function WordPreview({
  points,
  name,
  color,
  frame,
  scale,
  fabric,
}: {
  points: (Point & { d: number; channel?: number })[];
  name: string;
  color: string;
  frame?: LetterDesign;
  scale?: { w: number; h: number };
  fabric?: string;
}) {
  const d = points[0].d;
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const p of points) {
    left = Math.min(left, p.x - d / 2);
    top = Math.min(top, p.y - d / 2);
    right = Math.max(right, p.x + d / 2);
    bottom = Math.max(bottom, p.y + d / 2);
  }
  const width = right - left,
    height = bottom - top;
  const background =
    [1, 3, 5].reduce((sum, i) => sum + parseInt(color.slice(i, i + 2), 16), 0) < 334 ? '#f3f3f8' : '#1a1c35';
  const x = frame ? 0 : left - ((scale?.w ?? width) - width) / 2,
    y = frame ? Math.min(0, frame.upper) : top - ((scale?.h ?? height) - height) / 2;
  const w = frame ? frame.width : (scale?.w ?? width),
    h = frame ? frame.height + Math.max(0, frame.lower) - y : (scale?.h ?? height);
  const padding = Math.max(w, h) * 0.04;
  return (
    <>
      <svg
        className={m.word}
        style={{ background: fabric || background }}
        role="img"
        aria-label={name}
        viewBox={[x - padding, y - padding, w + 2 * padding, h + 2 * padding].join(' ')}
        fill={color}
      >
        {scale && (
          <g fill={color} aria-hidden="true" opacity=".95">
            <path
              stroke={color}
              strokeWidth={padding * 0.16}
              d={Array.from(
                { length: Math.floor(w / 10) + 1 },
                (_, i) =>
                  'M' + (x + i * 10) + ' ' + (y + h + padding * 0.35) + 'v' + padding * (i % 5 ? 0.31 : 0.56),
              ).join(' ')}
            />
          </g>
        )}
        {frame && (
          <g fill="none" stroke={color} opacity=".42" strokeWidth=".75" strokeDasharray="2 2">
            <path
              d={
                'M0 0 Q' +
                w / 2 +
                ' ' +
                2 * frame.upper +
                ' ' +
                w +
                ' 0 M0 ' +
                frame.height +
                ' Q' +
                w / 2 +
                ' ' +
                (frame.height + 2 * frame.lower) +
                ' ' +
                w +
                ' ' +
                frame.height
              }
            />
            {frame.paired && (
              <path
                d={
                  'M0 ' +
                  (frame.height - frame.opening) / 2 +
                  'h' +
                  w +
                  ' M0 ' +
                  (frame.height + frame.opening) / 2 +
                  'h' +
                  w
                }
              />
            )}
          </g>
        )}
        {[0, 1, 2, 3].map((channel) => (
          <g key={channel} fill={studioColor({ channel }, color)}>
            <Dots points={points.filter((p) => (p.channel ?? 0) === channel)} d={d} />
          </g>
        ))}
      </svg>
      <span className={m.info}>
        {mm(width)} × {mm(height)} mm · {points.length} stenar
      </span>
    </>
  );
}

export function SheetPreview({ sheet }: { sheet: Extract<LetterPlan, { kind: 'cards' }>['sheets'][number] }) {
  return (
    <svg
      className={m.sheet}
      viewBox={[-2, -2, sheet.width + 4, sheet.height + 4].join(' ')}
      role="img"
      aria-label={'Klippark med ' + sheet.cards.length + ' kort'}
    >
      {sheet.cards.map((card) => (
        <g transform={'translate(' + card.x + ' ' + card.y + ')'} key={card.index}>
          <rect
            width={card.width}
            height={card.height}
            rx={card.radius}
            fill="white"
            stroke="#706a93"
            strokeWidth=".35"
          />
          <path
            d={'M0 ' + card.baseline + 'h' + card.width}
            stroke="#9778ef"
            strokeDasharray="1.5 1.5"
            strokeWidth=".3"
          />
          <Dots points={card.points} d={card.points[0].d} />
        </g>
      ))}
    </svg>
  );
}
