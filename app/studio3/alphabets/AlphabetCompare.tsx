'use client';

import { useEffect, useState } from 'react';
import { originalFaces, originalSizes } from '@/src/lib/rhinestone-engine/studio3/originals/catalog';
import { Modal } from '../Panels';
import { editLetters, planLetters, wordDots } from './build';
import type { LetterDesign } from './data';
import { WordPreview } from './Preview';
import c from '../Studio.module.css';
import s from './SourcePicker.module.css';

type Draft = { word: string; ss: string };
function compare(start: LetterDesign, draft: Draft) {
  return Promise.all(
    originalFaces.map(async (face) => {
      const choice = editLetters(start, { ...draft, source: face.id, layout: 'word' });
      try {
        const plan = await planLetters(choice);
        return { face, dots: wordDots(plan, choice) };
      } catch (e) {
        return { face, error: e instanceof Error ? e.message : 'Kontrollera texten och måtten.' };
      }
    }),
  );
}

type Choice = Pick<LetterDesign, 'source' | 'ss' | 'word'>;

export default function AlphabetCompare({
  design,
  choose,
  close,
}: {
  design: LetterDesign;
  choose: (choice: Choice) => void;
  close: () => void;
}) {
  const [start] = useState(design);
  const [draft, set] = useState<Draft>({
    word: design.word,
    ss: originalSizes.find((ss) => ss === design.ss) ?? 'SS6',
  });
  const [result, show] = useState<{ d: Draft; variants: Awaited<ReturnType<typeof compare>> }>();
  useEffect(() => {
    let live = true;
    const timer = window.setTimeout(async () => {
      const variants = await compare(start, draft);
      if (live) show({ d: draft, variants });
    }, 90);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [start, draft]);
  const ready = result?.d === draft;
  const sharedError =
    ready && result.variants.every((v) => v.error === result.variants[0].error)
      ? result.variants[0].error
      : undefined;
  return (
    <Modal wide title="Jämför sex strasstypsnitt" close={close}>
      <div className={s.controls}>
        <label className={c.input}>
          Din jämförelsetext
          <textarea
            rows={2}
            maxLength={64}
            value={draft.word}
            onChange={(e) => set({ ...draft, word: e.target.value })}
          />
        </label>
        <div className={c.segments} role="group" aria-label="Jämför stenstorlek">
          {originalSizes.map((ss) => (
            <button key={ss} aria-pressed={ss === draft.ss} onClick={() => set({ ...draft, ss })}>
              {ss}
            </button>
          ))}
        </div>
      </div>
      <p className={s.note}>
        Bilderna anpassas till rutorna. Måtten gäller hela ordet. Välj en ruta för att använda text, stil och
        storlek.
      </p>
      {ready && !sharedError && result.variants.every((v) => v.error) && (
        <div role="status" className={c.warn}>
          Ingen av de sex stilarna fungerar med hela texten. Kontrollera tecknen och måtten i rutorna.
        </div>
      )}
      {sharedError ? (
        <div role="status" className={c.warn}>
          {sharedError}
        </div>
      ) : (
        <div className={s.compare} aria-busy={!ready}>
          {result?.variants.map(({ face, dots, error }) => (
            <button
              key={face.id}
              className={s.face}
              disabled={!ready || !dots}
              aria-pressed={face.id === start.source}
              onClick={() => choose({ source: face.id, word: draft.word, ss: draft.ss })}
            >
              <strong>
                {face.label} · {face.style}
              </strong>
              {dots ? (
                <WordPreview points={dots} color={start.color} name={result.d.word + ' i ' + face.label} />
              ) : (
                <span>{error}</span>
              )}
            </button>
          ))}
        </div>
      )}
      {!ready && <span role="status">Mäter din text…</span>}
    </Modal>
  );
}
