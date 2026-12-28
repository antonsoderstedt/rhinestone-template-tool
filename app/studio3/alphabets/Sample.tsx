'use client';

import { useEffect, useState } from 'react';
import { holes, bounds } from '../project';
import { initialDesign } from './data';
import { editLetters, planLetters } from './build';
import { familyDesign } from './families';
import { studioColor } from './studioFonts';
import type { Face } from './categories';
import s from './SourcePicker.module.css';

type Example = { box: string; layers: [number, string][]; d: number };
async function example(face: Face, ss: string, text: string, large: boolean): Promise<Example> {
  const d = holes[ss];
  const result = await planLetters(
    face.localId
      ? familyDesign({ ...initialDesign, word: text }, face.localId)
      : editLetters(initialDesign, { source: face.id, word: text, ss, large: large ? true : undefined })
  );
  if (result.kind !== 'cards') throw Error('Välj ett alfabet.');
  const dots = result.dots;
  const b = dots.length ? bounds(dots) : { x: 0, y: 0, w: 1, h: 1 };
  const box = [b.x - b.w / 2 - d, b.y - b.h / 2 - d, b.w + 2 * d, b.h + 2 * d].join(' ');
  const layers = new Map<number, string[]>();
  for (const pt of dots) {
    const channel = pt.channel ?? 0;
    const paths = layers.get(channel) ?? [];
    paths.push('M' + pt.x.toFixed(2) + ' ' + pt.y.toFixed(2) + 'h.001');
    layers.set(channel, paths);
  }
  return {
    box,
    layers: Array.from(layers, ([channel, paths]) => [channel, paths.join('')]),
    d,
  };
}
const samples = new Map<string, Promise<Example>>();
export function Sample({ face, ss, word, large }: { face: Face; ss: string; word: string; large: boolean }) {
  const [data, setData] = useState<Example | string>();
  useEffect(() => {
    let live = true;
    const key = face.id + ' ' + ss + ' ' + word + (large ? ' large' : '');
    const fixed = word === face.sample || (!!face.localId && word === 'A');
    const load = window.setTimeout(
      () => {
        const pending = (fixed ? samples.get(key) : undefined) ?? example(face, ss, word, large);
        if (fixed) samples.set(key, pending);
        pending.then(
          (result) => {
            if (fixed && !result.layers.length) samples.delete(key);
            if (live) setData(result);
          },
          (error: unknown) => {
            samples.delete(key);
            const missing =
              error instanceof Error && error.message.match(/^Alfabetet saknar (.+?)\. (?:Prova|Byt|Lägg)/u);
            if (live) setData(missing ? 'Saknar ' + missing[1] : 'Ej tillgängligt');
          }
        );
      },
      fixed || face.id.startsWith('original:') ? 10 : 350
    );
    return () => {
      live = false;
      window.clearTimeout(load);
    };
  }, [face, ss, word, large]);
  if (!data || typeof data === 'string') return <span className={s.dots}>{data ?? '…'}</span>;
  if (!data.layers.length) return <span className={s.dots}>Inga tecken</span>;
  return (
    <>
      <svg className={s.dots} role="img" aria-label={word + ' i ' + face.label} viewBox={data.box}>
        {data.layers.map(([channel, path]) => (
          <path
            key={channel}
            d={path}
            stroke={studioColor({ channel }, '#ffffff')}
            strokeLinecap="round"
            strokeWidth={data.d}
            fill="none"
          />
        ))}
      </svg>
      {data.layers.length > 1 && <span>{data.layers.length} färglager</span>}
    </>
  );
}
