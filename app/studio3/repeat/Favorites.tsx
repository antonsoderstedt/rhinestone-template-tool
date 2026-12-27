'use client';
import { useState } from 'react';
import { Bookmark, Trash2 } from 'lucide-react';
import { validateRepeat, type RepeatSpec } from './data';
import { modes } from './model';
import c from '../Studio.module.css';
import s from './Repeat.module.css';

const key = 'studio3.repeats.v1';
type Saved = { name: string; spec: RepeatSpec };
function read(): Saved[] {
  const raw = localStorage.getItem(key) ?? '[]';
  if (raw.length > 1200000) throw Error('Samlingen är för stor.');
  const items = JSON.parse(raw);
  if (!Array.isArray(items) || items.length > 24) throw Error('Samlingen kunde inte läsas.');
  for (const entry of items) {
    if (typeof entry?.name !== 'string' || !entry.name.trim() || entry.name.length > 52)
      throw Error('Kontrollera namnet.');
    validateRepeat(entry.spec);
  }
  return items;
}
function load() {
  try {
    return read();
  } catch {
    return [];
  }
}
export default function Favorites({
  spec,
  disabled,
  select,
}: {
  spec: RepeatSpec;
  disabled: boolean;
  select: (spec: RepeatSpec) => void;
}) {
  const [saved, setSaved] = useState<Saved[]>(load);
  const [field, setName] = useState('');
  const [feedback, say] = useState('');
  const name = field.trim() || modes[spec.mode];
  function save(label: string, remove: boolean) {
    try {
      const items = read();
      const current = items.find((s) => s.name === label);
      if (JSON.stringify(current) !== JSON.stringify(saved.find((s) => s.name === label))) {
        setSaved(items);
        say('Samlingen ändrades i en annan flik. Granska innan du försöker igen.');
        return;
      }
      const next = items.filter((s) => s.name !== label);
      if (!remove) next.unshift({ name: label, spec: { ...spec, detached: [] } });
      const json = JSON.stringify(next);
      if (next.length > 24 || json.length > 1200000) {
        say('Samlingen är full. Spara i en projektfil eller ta bort en favorit.');
        return;
      }
      localStorage.setItem(key, json);
      setSaved(next);
      say((remove ? 'Tog bort ' : 'Sparade ') + label + '.');
    } catch {
      say('Kunde inte ändra dina favoriter. Spara projektfilen för att behålla mönstret.');
    }
  }
  return (
    <details>
      <summary>Mina favoriter · {saved.length}</summary>
      <div className={c.stackSm}>
        <p>
          Återanvänd i andra projekt här i webbläsaren. Varje favorit får en egen grundform med alla platser
          länkade.
        </p>
        <label className={c.input}>
          Namn på favorit
          <input
            value={field}
            maxLength={52}
            placeholder={modes[spec.mode]}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button className={c.secondary} disabled={disabled} onClick={() => save(name, false)}>
          <Bookmark size={15} />
          {saved.some((s) => s.name === name) ? 'Uppdatera favorit' : 'Spara favorit'}
        </button>
        {feedback && <p role="status">{feedback}</p>}
        {saved.map((item) => (
          <div className={s.actions} key={item.name}>
            <button
              className={c.secondary}
              onClick={() => {
                setName(item.name);
                select(item.spec);
                say('Öppnade en ny förhandsvisning.');
              }}
            >
              {item.name}
            </button>
            <button className={c.icon} title={'Ta bort ' + item.name} onClick={() => save(item.name, true)}>
              <Trash2 />
            </button>
          </div>
        ))}
      </div>
    </details>
  );
}
