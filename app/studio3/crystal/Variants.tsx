import { useEffect, useState } from 'react';
import { Preview } from '../ideas/Preview';
import { nice } from '../project';
import { propose, Unchanged, type Context } from './propose';
import { parseCommand } from './commands';
import { dotBounds, type Entry } from '../scene';
import c from './Crystal.module.css';

type Choice = { label: string; entry?: Entry; note: string; isOriginal?: boolean };
async function thumbnail(ctx: Context, label: string): Promise<Choice> {
  const original = ctx.scene.entries.find((e) => e.layer.id === ctx.id);
  const action = parseCommand(label);
  if (action.kind !== 'edit') return { label, note: '' };
  try {
    const q = await propose(ctx, action.edit);
    const entry = q.scene.entries.find((e) => e.layer.id === q.id);
    return {
      label,
      entry,
      note: q.blocked
        ? 'Behöver justeras'
        : entry?.vinyl.length
          ? 'Vinyl'
          : nice(entry?.dots.length ?? 0, 0) + ' stenar',
    };
  } catch (error) {
    if (error instanceof Unchanged)
      return {
        label,
        entry: original,
        note: 'Original · ' + nice(original?.dots.length ?? 0, 0) + ' st',
        isOriginal: true,
      };
    return { label, note: 'Visa orsak' };
  }
}

// The preview expects the top-left corner at zero. Scene dots are already
// rotated and flipped on the garment. Show one copy of a linked pair.
function picture(entry: Entry, name: string) {
  const dots = entry.dots.slice(0, entry.local.length);
  const b = dotBounds(dots);
  return {
    name,
    width: b.w,
    height: b.h,
    dots: dots.map((d) => ({ ...d, x: d.x - b.x + b.w / 2, y: d.y - b.y + b.h / 2 })),
  };
}

type Props = Context & {
  labels: string[];
  selected: string;
  busy: boolean;
  pick: (s: string, original?: boolean) => void;
};
export default function Variants({ p, id, scene, labels, selected, busy, pick }: Props) {
  const [list, save] = useState<{ p: Context['p']; labels: string[]; cards: Choice[] }>();
  // Derive only on explicit request. Large scenes stay on demand instead of
  // calculating five 80k-stone layouts before the user can choose one.
  const heavy = scene.dots.length > 8000 || p.layers.some((l) => l.kind === 'fabric');
  useEffect(() => {
    if (heavy) return;
    let active = true;
    async function render() {
      const cards: Choice[] = [];
      for (const label of labels) {
        await new Promise((done) => setTimeout(done, 0));
        if (!active) return;
        cards.push(await thumbnail({ p, id, scene }, label));
        if (active) save({ p, labels, cards: [...cards] });
      }
    }
    void render();
    return () => {
      active = false;
    };
  }, [p, id, labels, scene, heavy]);
  const cards = list?.p === p && list.labels === labels ? list.cards : [];
  return (
    <div className={c.variants} role="group" aria-label="Jämför förslag">
      {labels.map((label, i) => {
        const item = cards[i],
          e = item?.entry;
        return (
          <button
            key={label}
            disabled={busy}
            aria-label={label}
            aria-pressed={selected === label}
            onClick={() => pick(label, item?.isOriginal)}
          >
            {e?.local.length ? <Preview small item={picture(e, label)} /> : null}
            <strong>{label}</strong>
            <small>{item?.note ?? (heavy ? 'Visa på plagget' : 'Beräknar…')}</small>
          </button>
        );
      })}
    </div>
  );
}
