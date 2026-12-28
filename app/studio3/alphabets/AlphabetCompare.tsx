'use client';

import { useEffect, useState } from 'react';
import { closest } from '@/src/lib/rhinestone-engine/studio3/dotPattern';
import { Modal } from '../Panels';
import { dotBounds } from '../scene';
import { editLetters, planLetters, wordDots } from './build';
import { sources, sizes, type LetterDesign } from './data';
import { familyDesign } from './families';
import {
  localSources,
  groups,
  categories,
  defaultGroup,
  matchFace,
  querySize,
  withoutSize,
  type Face,
} from './categories';
import { openDiameter } from './openDiameter';
import { WordPreview, mm } from './Preview';
import c from '../Studio.module.css';
import s from './SourcePicker.module.css';

type Draft = {
  word: string;
  ss: string;
  group: string;
  query: string;
  category: string;
  factor: number;
  both: boolean;
};
async function measure(start: LetterDesign, draft: Draft, face: Face, large: boolean) {
  const base = face.localId ? familyDesign(start, face.localId) : start;
  const choice = editLetters(base, {
    source: face.localId ? base.source : face.id,
    word: draft.word,
    ss: draft.ss,
    factor: draft.factor,
    layout: 'word',
    large: large ? true : undefined,
  });
  try {
    const plan = await planLetters(choice);
    if (plan.kind === 'cards' && plan.placementIssue) throw Error(plan.placementIssue);
    const dots = wordDots(plan, choice);
    if (!dots.length) throw Error('Skriv ett ord för att se provet.');
    const channels = new Map<number, number>();
    for (const point of dots) {
      const k = point.channel ?? 0;
      channels.set(k, (channels.get(k) ?? 0) + 1);
    }
    const bounds = dotBounds(dots);
    const gap = dots.length > 1 ? closest(dots) - dots[0].d : undefined;
    return {
      face,
      large,
      dots,
      bounds,
      open: openDiameter(dots, bounds),
      channels,
      gap,
      upper: plan.kind === 'cards' ? plan.uppercase : [],
    };
  } catch (e) {
    return { face, large, error: e instanceof Error ? e.message : 'Kontrollera texten och måtten.' };
  }
}
type Choice = Pick<LetterDesign, 'source' | 'ss' | 'word'> & Partial<Pick<LetterDesign, 'factor' | 'large'>>;
const fabrics = {
  Auto: '',
  Svart: '#101116',
  Ljust: '#ece8de',
  Denim: 'repeating-linear-gradient(120deg,#213c5d,#213c5d 2px,#274467 2px,#274467 4px)',
};

export default function AlphabetCompare({
  design,
  copies = 1,
  initial,
  choose,
  close,
}: {
  design: LetterDesign;
  copies?: number;
  initial: { group: string; category: string; query: string; size: string };
  choose: (choice: Choice) => void;
  close: () => void;
}) {
  const [start] = useState(design);
  const [draft, set] = useState<Draft>({
    word: design.word,
    ss: initial.size || design.ss,
    group: initial.group,
    category: initial.category,
    query: initial.query,
    factor: design.factor,
    both: !!design.large,
  });
  const [result, show] = useState<{ d: Draft; variants: Awaited<ReturnType<typeof measure>>[] }>();
  const [width, setWidth] = useState(''),
    [height, setHeight] = useState(''),
    [colors, setColors] = useState('');
  const [detail, zoom] = useState(false),
    [fabric, background] = useState<keyof typeof fabrics>('Auto');
  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(async () => {
      const variants: Awaited<ReturnType<typeof measure>>[] = [];
      const faces: Face[] = [...localSources, ...sources].filter(
        (face) =>
          (!draft.group || defaultGroup(face.id) === draft.group) &&
          matchFace(face, draft.query, draft.category, draft.ss),
      );
      for (let i = 0; i < faces.length && live; i += 6) {
        variants.push(
          ...(await Promise.all(
            faces
              .slice(i, i + 6)
              .flatMap((face) =>
                draft.both && face.id.startsWith('original:')
                  ? [measure(start, draft, face, false), measure(start, draft, face, true)]
                  : [measure(start, draft, face, false)],
              ),
          )),
        );
        if (i + 6 < faces.length) await new Promise((r) => window.setTimeout(r, 0));
      }
      if (live) show({ d: draft, variants });
    }, 150);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [start, draft]);
  const ready = result?.d === draft;
  const variants = result?.variants ?? [];
  const visible = variants.filter(
    (v) => !colors || (colors === '1' ? v.channels?.size === 1 : (v.channels?.size ?? 0) > 1),
  );
  const shared =
    ready && visible.length && visible.every((v) => v.error === visible[0].error)
      ? visible[0].error
      : undefined;
  const roundUp = (n: number) => Math.max(10, Math.ceil(n / 10) * 10);
  const scale = detail
    ? undefined
    : {
        w: roundUp(Math.max(0, ...visible.map((v) => v.bounds?.w ?? 0))),
        h: roundUp(Math.max(0, ...visible.map((v) => v.bounds?.h ?? 0))),
      };
  const color = fabric === 'Ljust' ? '#29273b' : fabric === 'Auto' ? start.color : '#f7f7ff';
  return (
    <Modal wide title="Jämför strasstypsnitt" close={close}>
      <div className={s.controls}>
        <label className={c.input}>
          Din jämförelsetext
          <textarea
            rows={1}
            maxLength={64}
            value={draft.word}
            onChange={(e) => set({ ...draft, word: e.target.value })}
          />
        </label>
        <div className={c.segments} role="group" aria-label="Jämför stenstorlek">
          {sizes.map((ss) => (
            <button
              key={ss}
              aria-pressed={ss === draft.ss}
              onClick={() => set({ ...draft, ss, query: withoutSize(draft.query) })}
            >
              {ss}
            </button>
          ))}
        </div>
      </div>
      <div className={s.filters}>
        <label className={c.input}>
          Källa
          <select value={draft.group} onChange={(e) => set({ ...draft, group: e.target.value })}>
            <option value="">Alla källor</option>
            {Object.entries(groups).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className={c.input}>
          Sök alfabet
          <input
            type="search"
            placeholder="Small Line"
            value={draft.query}
            onChange={(e) =>
              set({ ...draft, query: e.target.value, ss: querySize(e.target.value) || draft.ss })
            }
          />
        </label>
        <label className={c.input}>
          Stil
          <select value={draft.category} onChange={(e) => set({ ...draft, category: e.target.value })}>
            <option value="">Alla stilar</option>
            {categories.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className={c.input}>
          Färglager
          <select value={colors} onChange={(e) => setColors(e.target.value)}>
            <option value="">Alla</option>
            <option value="1">En färg</option>
            <option value="2">Flera färger</option>
          </select>
        </label>
        <label className={c.input}>
          Maxbredd (mm)
          <input
            type="number"
            min="1"
            placeholder="Fritt"
            value={width}
            onChange={(e) => setWidth(e.target.value)}
          />
        </label>
        <label className={c.input}>
          Maxhöjd (mm)
          <input
            type="number"
            min="1"
            placeholder="Fritt"
            value={height}
            onChange={(e) => setHeight(e.target.value)}
          />
        </label>
        <label className={c.input}>
          Stenavstånd
          <select value={draft.factor} onChange={(e) => set({ ...draft, factor: Number(e.target.value) })}>
            {[...new Set([1, 1.15, 1.3, start.factor])]
              .sort((a, b) => a - b)
              .map((f) => (
                <option key={f} value={f}>
                  {f.toLocaleString('sv-SE')}×
                </option>
              ))}
          </select>
        </label>
        <label className={c.input}>
          Provbakgrund
          <select value={fabric} onChange={(e) => background(e.target.value as keyof typeof fabrics)}>
            {Object.keys(fabrics).map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </label>
      </div>
      <label className={c.check}>
        <input
          type="checkbox"
          checked={draft.both}
          onChange={(e) => set({ ...draft, both: e.target.checked })}
        />
        Jämför två bokstavshöjder i Studio 3 · Stor lägger till stenar med samma håldiameter
      </label>
      <div className={c.between}>
        <p className={s.note}>
          {detail ? 'Varje ord är förstorat för sig.' : 'Gemensam skala · 10 mm mellan strecken.'}{' '}
          {start.budget ? 'Högst ' + start.budget + ' stenar. ' : ''}Välj ett ord för att använda
          inställningarna.
        </p>
        <button className={c.secondary} aria-pressed={detail} onClick={() => zoom(!detail)}>
          {detail ? 'Gemensam skala' : 'Förstora varje ord'}
        </button>
      </div>
      {ready && !visible.length && (
        <div role="status">Inga träffar. Prova en annan storlek eller välj alla källor och färger.</div>
      )}
      {ready && visible.length > 0 && !shared && visible.every((v) => v.error) && (
        <div role="status" className={c.warn}>
          Ingen av stilarna fungerar med hela texten. Kontrollera tecknen och måtten i rutorna.
        </div>
      )}
      {shared ? (
        <div role="status" className={c.warn}>
          {shared}
        </div>
      ) : (
        <div className={s.compare} aria-busy={!ready}>
          {visible.map(({ face, large, dots, bounds, open, error, channels, gap, upper }) => {
            const total = (dots?.length ?? 0) * copies;
            const over = start.budget > 0 && total > start.budget;
            const wide = bounds && Number(width) > 0 && bounds.w > Number(width) + 1e-6;
            const tall = bounds && Number(height) > 0 && bounds.h > Number(height) + 1e-6;
            return (
              <button
                key={face.id + String(large)}
                className={s.face}
                disabled={!ready || !dots || over || wide || tall}
                aria-pressed={face.id === start.source && !!start.large === large && draft.ss === start.ss}
                onClick={() =>
                  choose(
                    face.localId
                      ? {
                          ...familyDesign({ ...start, word: draft.word }, face.localId),
                          factor: draft.factor,
                        }
                      : {
                          source: face.id,
                          large: large ? true : undefined,
                          word: draft.word,
                          ss: draft.ss,
                          ...(draft.factor !== start.factor ? { factor: draft.factor } : {}),
                        },
                  )
                }
              >
                <strong>
                  {face.label} · {face.style}
                  {draft.both && face.id.startsWith('original:') ? (large ? ' · Stor' : ' · Normal') : ''}
                </strong>
                <span>
                  {groups[defaultGroup(face.id)]} · {draft.ss}
                </span>
                {dots ? (
                  <>
                    <WordPreview
                      points={dots}
                      color={color}
                      name={draft.word + ' i ' + face.label + (face.localId ? ' · ' + face.style : '')}
                      scale={scale}
                      fabric={fabrics[fabric]}
                    />
                    <span>
                      Hål Ø {dots[0].d.toLocaleString('sv-SE')} mm
                      {gap !== undefined
                        ? ' · Minsta mellanrum ' +
                          gap.toLocaleString('sv-SE', { maximumFractionDigits: 2 }) +
                          ' mm'
                        : ''}
                    </span>
                    <span>Största fria cirkel i textrutan · ca Ø {mm(open)} mm</span>
                    {copies > 1 && (
                      <span>
                        Par · 2 × {dots.length} = {total} stenar
                      </span>
                    )}
                    {channels.size > 1 && (
                      <span>
                        Stenar per färglager ·{' '}
                        {[...channels.entries()]
                          .sort(([a], [b]) => a - b)
                          .map(([, n]) => n * copies)
                          .join(' / ')}
                      </span>
                    )}
                    {!!upper.length && <span>Visas som versaler · {upper.join(' ')}</span>}
                    {over && (
                      <span className={s.blocked}>
                        {total - start.budget} över budget. Ändra ordet eller höj budgeten i textpanelen.
                      </span>
                    )}
                    {(wide || tall) && (
                      <span className={s.blocked}>
                        Ryms inte på ytan. Prova mindre stenar eller tätare avstånd.
                      </span>
                    )}
                  </>
                ) : (
                  <span>{error}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
      {!ready && <span role="status">Mäter din text…</span>}
    </Modal>
  );
}
