import { useSyncExternalStore } from 'react';
import { Modal } from '../Panels';
import { nice } from '../project';
import type { SnapGuide } from './snap';
import styles from './ViewAids.module.css';

// Keep display preferences when the canvas remounts on a side or size change.
// They belong to this tab, never to the saved project or its undo history.
const defaults = { grid: false, ruler: true, magnet: true };
let options = defaults;
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useCanvasOptions() {
  const current = useSyncExternalStore(
    subscribe,
    () => options,
    () => defaults
  );
  function toggle(key: keyof typeof defaults) {
    options = { ...options, [key]: !options[key] };
    listeners.forEach((fn) => fn());
  }
  return { ...current, toggle };
}

export function Shortcuts({ close, crystal }: { close: () => void; crystal: boolean }) {
  const rows = [
    ['G', 'Visa eller dölj rutnätet'],
    ['L', 'Visa eller dölj linjalerna'],
    ['M', 'Slå på eller av magnetiska stödlinjer'],
    ['Alt + dra', 'Flytta fritt med magneten på'],
    ['Piltangent', 'Flytta markerat motiv 1 mm'],
    ['Skift + pil', 'Flytta markerat motiv 10 mm'],
    ['Skift + rotera', 'Rotera i steg om 15°'],
    ['⌘ / Ctrl + D', 'Duplicera markerat motiv'],
    ['⌘ / Ctrl + Z', 'Ångra'],
    ['⌘ / Ctrl + Skift + Z', 'Gör om'],
    ...(crystal ? [['⌘ / Ctrl + K', 'Fråga Crystal']] : []),
    ['?', 'Visa kortkommandon'],
  ];
  return (
    <Modal title="Kortkommandon" close={close}>
      <p>Klicka på arbetsytan eller välj den med Tab. På Mac heter Alt-tangenten ⌥ Option.</p>
      <dl className={styles.shortcuts}>
        {rows.map(([keys, action]) => (
          <div key={keys}>
            <dt>
              <kbd>{keys}</kbd>
            </dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
      <p>
        Magneten hjälper dig att placera motiv i linje med varandra. Rutnätet visar mått och följer linjalerna
        när du zoomar.
      </p>
    </Modal>
  );
}

export function Alignment({ guides, dx, dy, z }: { guides: SnapGuide[]; dx: number; dy: number; z: number }) {
  return (
    <g pointerEvents="none" aria-hidden>
      {guides.map((g) => {
        const horizontal = g.axis === 'x';
        const offset = horizontal ? dx : dy;
        if ('value' in g) {
          const pos = offset + z * g.value;
          const line = horizontal ? { x1: pos, x2: pos, y2: '100%' } : { y1: pos, y2: pos, x2: '100%' };
          return (
            <g key={g.axis} data-alignment={g.axis}>
              <line {...line} stroke="#ffffffab" strokeWidth="2.5" />
              <line {...line} stroke="#b91f76" strokeDasharray="6 3" strokeWidth="1.25" />
            </g>
          );
        }
        return (
          <g key={g.axis} data-alignment={g.axis}>
            {g.spans.map(([a, b]) => {
              const center = offset + ((a + b) * z) / 2;
              const at = (horizontal ? dy : dx) + g.at * z;
              const t = ((b - a) * z) / 2;
              return (
                <g
                  key={a}
                  transform={
                    horizontal
                      ? 'translate(' + center + ' ' + at + ')'
                      : 'translate(' + at + ' ' + center + ') rotate(-90)'
                  }
                >
                  <path d={'M' + -t + ' -4v8m0 -4H' + t + 'm0 -4v8'} stroke="#bc277d" strokeWidth="1.6" />
                  {t > 25 && (
                    <>
                      <rect x="-25" y="-23" width="50" height="18" rx="4" fill="#93205f" />
                      <text textAnchor="middle" y="-10" fill="white" fontSize="10">
                        {nice(g.gap, 1)} mm
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}
