'use client';

import type { LetterDesign } from './data';
import { localSources } from './categories';
import { familyDesign, familyId } from './families';
import { Sample } from './Sample';
import s from './SourcePicker.module.css';

type Props = { design: LetterDesign; onPick: (d: LetterDesign) => void };

export function FamilyPicker({ design, onPick }: Props) {
  if (!localSources.length) return null;
  const current = familyId(design);
  const sport = current && current !== 'queen';
  const sports = localSources.filter((f) => f.localId !== 'queen');
  const choose = (face: (typeof localSources)[number]) => {
    if (current === face.localId) return;
    const word = design.word.trim() ? design.word : face.sample;
    onPick(familyDesign({ ...design, word }, face.localId));
  };
  return (
    <div className={s.families}>
      <div role="group" aria-label="Strasstypsnitt för SS10" className={s.choices}>
        {[localSources[0], sports.find((f) => f.localId === current) ?? sports[0]].map((face) => (
          <button
            type="button"
            key={face.label}
            className={s.face}
            aria-label={face.label}
            aria-pressed={current === face.localId}
            onClick={() => choose(face)}
          >
            <Sample key={face.id} face={face} ss="SS10" word={face.sample} large={false} />
            <strong>{face.label}</strong>
            <span>{face.localId === 'queen' ? 'Skrivstil' : '4 varianter'} · SS10</span>
          </button>
        ))}
      </div>
      {sport && (
        <div role="group" aria-label="Variant av Simple Sport Narrow" className={s.choices}>
          {sports.map((face) => (
            <button
              type="button"
              key={face.id}
              className={s.face}
              aria-label={face.style}
              aria-pressed={current === face.localId}
              onClick={() => choose(face)}
            >
              <Sample face={face} ss="SS10" word="A" large={false} />
              <strong>{face.style}</strong>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default FamilyPicker;
