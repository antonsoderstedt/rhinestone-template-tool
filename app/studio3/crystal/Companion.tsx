'use client';
import { useId, useRef, useState, type PointerEvent } from 'react';
import c from './Companion.module.css';

type Mood = 'hello' | 'listening' | 'thinking' | 'ready' | 'check';
const labels: Record<Mood, string> = {
  hello: 'Fråga Crystal',
  listening: 'Skriv till mig',
  thinking: 'Funderar…',
  ready: 'Se förslaget',
  check: 'Kolla förslaget',
};

// Draw the character outside the design SVG. None of it belongs to a project or a cut file.
export function CrystalFigure({ mood = 'hello', size = 48 }: { mood?: Mood; size?: number }) {
  const id = useId();
  return (
    <svg
      className={c.figure}
      data-mood={mood}
      width={size}
      height={size}
      viewBox="0 0 120 120"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id + 'gem'} x1="20%" y1="0" x2="78%" y2="100%">
          <stop stopColor="#ffddfc" />
          <stop offset=".3" stopColor="#d2baff" />
          <stop offset=".66" stopColor="#a698ff" />
          <stop offset="1" stopColor="#6844ef" />
        </linearGradient>
        <linearGradient id={id + 'shine'} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#c4b5ff" />
        </linearGradient>
      </defs>
      <ellipse cx="58" cy="111" rx="30" ry="4.5" fill="#251444" opacity=".22" />
      <g className={c.body} stroke="#302056" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <g fill={`url(#${id}shine)`}>
          <path d="M44 82Q44 93 38 97C26 98 29 107 39 106Q50 106 51 88ZM66 86Q67 105 76 106C88 107 89 98 79 97Q74 97 73 81Z" />
          <path d="M31 63Q18 65 15 78C5 86 17 92 22 82L34 73Z" />
          <g className={c.hand}>
            <path d="M83 72Q101 75 106 54C118 42 99 35 99 49Q97 61 82 60Z" />
            <path d="m107 40-3-11" strokeWidth="4" />
            <path fill="#ffe38e" d="m101 11 4 9 11 2-9 6-3 10-5-10-10-3 9-5Z" strokeWidth="2.6" />
          </g>
        </g>
        <path fill={`url(#${id}gem)`} d="M15 45 32 21 58 15 84 22 99 46 93 69 68 94Q57 104 47 94L21 70Z" />
        <g stroke="none">
          <path fill="#fbf4ff" d="M18 44 33 23 56 17 44 31Z" />
          <path fill="#d592ff" d="m45 31 13-14 25 7-14 7Z" />
          <path fill="#b5ebff" d="m69 31 14-7 14 21Z" />
          <path fill="#f5c1fa" d="m18 45 27-14-12 14-8 25Z" />
          <path fill="#7c61e9" d="M69 31 97 45 92 68 79 45Z" />
          <path fill="#7354dd" d="M24 70 42 79 56 98Z" />
          <path fill="#5535bd" d="M57 98 70 79 92 68 67 93Z" />
          <path fill="#c57aff" d="M24 69 42 79 56 97 37 81Z" />
          <path fill="#fff" d="m36 24 1.8 7 7.2 2-7.2 2-1.8 7-2-7-7-2 7-2Z" />
          <path fill="#fff" opacity=".8" d="m77 74 1.2 5 5 1.2-5 1.2L77 86l-1.2-4.6-5-1.2 5-1.2Z" />
          <g fill="#f576b4">
            <ellipse cx="33" cy="64" rx="7" ry="3.7" />
            <ellipse cx="81" cy="64" rx="7" ry="3.7" />
          </g>
        </g>
        <g className={c.eyes}>
          {mood === 'ready' ? (
            <path d="M34 56q6-11 12 0m22 0q6-11 12 0" fill="none" strokeWidth="4" />
          ) : (
            [41, 73].map((x) => (
              <g key={x} stroke="none">
                <ellipse cx={x} cy="54" rx="6.5" ry="8.7" fill="#231740" />
                <circle cx={x - 1.7} cy="51" r="2.6" fill="white" />
                <circle cx={x + 2} cy="57.8" r="1.5" fill="#82f4ff" />
              </g>
            ))
          )}
        </g>
        {mood === 'thinking' || mood === 'check' ? (
          <circle cx="57" cy="64" r="2.8" fill="#4c2d74" />
        ) : (
          <path d="M51 64Q57 72 63 64" strokeWidth="3.5" fill="none" />
        )}
        <path className={c.spark} d="m14 11 2 8 8 2-8 3-2 8-3-8-8-3 8-2Z" fill="#fff" strokeWidth="2" />
      </g>
    </svg>
  );
}

type Props = {
  open: boolean;
  busy: boolean;
  blocked?: boolean;
  review: boolean;
  compact: boolean;
  activate: () => void;
};
export default function Companion({ open, busy, blocked, review, compact, activate }: Props) {
  const [dock, setDock] = useState({ left: false, y: 1 });
  const drag = useRef<{ x: number; y: number; offset: number; id: number; moved: boolean } | null>(null);
  const mood: Mood = busy
    ? 'thinking'
    : review
      ? blocked
        ? 'check'
        : 'ready'
      : open
        ? 'listening'
        : 'hello';
  function move(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id || (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7)) return;
    d.moved = true;
    const button = e.currentTarget,
      parent = button.parentElement!.getBoundingClientRect();
    const top = parent.top + 80;
    const travel = Math.max(1, parent.height - 150 - button.offsetHeight);
    setDock({
      left: e.clientX < parent.left + parent.width / 2,
      y: Math.max(0, Math.min(1, (e.clientY - d.offset - top) / travel)),
    });
  }
  return (
    <button
      type="button"
      aria-label="Fråga Crystal på arbetsytan"
      aria-controls="studio-tool-panel"
      aria-expanded={open}
      title="Fråga Crystal · ⌘K · Dra mig åt sidan eller använd piltangenterna"
      className={c.friend}
      data-side={dock.left ? 'left' : 'right'}
      data-compact={compact}
      style={{ top: `calc(80px + (100% - 150px) * ${dock.y})`, transform: `translateY(-${dock.y * 100}%)` }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = {
          x: e.clientX,
          y: e.clientY,
          offset: e.clientY - e.currentTarget.getBoundingClientRect().top,
          id: e.pointerId,
          moved: false,
        };
      }}
      onPointerMove={move}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onPointerUp={(e) => {
        move(e);
        if (drag.current?.moved) e.preventDefault();
      }}
      onKeyDown={(e) => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        setDock((d) => ({
          left: e.key === 'ArrowLeft' || (e.key !== 'ArrowRight' && d.left),
          y: Math.max(0, Math.min(1, d.y + (e.key === 'ArrowDown' ? 0.15 : e.key === 'ArrowUp' ? -0.15 : 0))),
        }));
      }}
      onClick={(e) => {
        if (!e.detail || !drag.current?.moved) activate();
        drag.current = null;
      }}
    >
      <span className={c.bubble}>{labels[mood]}</span>
      <CrystalFigure size={100} mood={mood} />
    </button>
  );
}
