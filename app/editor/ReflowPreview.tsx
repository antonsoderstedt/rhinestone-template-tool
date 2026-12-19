'use client';

import { useT } from '../lib/i18n';
import { formatSize, useUnit } from '../lib/units';
import Modal from './ui/Modal';
import { editorReducer, type EditorAction, type EditorState } from './EditorState';
import { boundsOfStones, groupMemberIds, partsStones } from './designParts';

export function previewReflow(state: EditorState, action: EditorAction) {
  if (action.type !== 'TRANSFORM_OBJECT' && action.type !== 'TRANSFORM_PART' &&
      action.type !== 'TURN_PART_BY' && action.type !== 'SPREAD_PART') return null;
  const members = new Set(groupMemberIds(state.parts, action.id));
  const selected = state.parts.filter(part => members.has(part.id));
  if (!selected.some(part => part.outline)) return null;
  const next = editorReducer(state, action);
  if (next.parts === state.parts) return null;
  return { action, before: partsStones(selected), after: partsStones(next.parts.filter(part => members.has(part.id))) };
}

export type Reflow = NonNullable<ReturnType<typeof previewReflow>>;

function Drawing({ stones }: { stones: Reflow['after'] }) {
  const unit = useUnit();
  const t = useT();
  const box = boundsOfStones(stones);
  if (!box) return null;
  const width = box.maxX - box.minX;
  const height = box.maxY - box.minY;
  return (
    <figure className="min-w-0 flex-1">
      <svg aria-hidden="true" className="h-[min(26vh,15rem)] w-full rounded-md bg-zinc-950 p-2" viewBox={[box.minX, box.minY, width, height].join(' ')}>
        {stones.map(stone => <circle key={stone.id} fill="white" cx={stone.center.x} cy={stone.center.y} r={stone.holeDiameterMm / 2} />)}
      </svg>
      <figcaption className="my-2 text-sm tabular-nums">
        {formatSize(width, height, unit)} · {t('{n} stones', { n: stones.length })}
      </figcaption>
    </figure>
  );
}

export function ReflowPreview({ change, cancel, apply }: { change: Reflow; cancel: () => void; apply: () => void }) {
  const t = useT();
  return (
    <Modal open onClose={cancel} titleId="reflow-title">
      <section className="max-h-[90dvh] w-[min(38rem,95vw)] overflow-auto rounded-lg bg-[var(--studio-surface)] p-4 text-[var(--studio-ink)]">
        <h2 id="reflow-title" className="mb-3 text-sm font-medium">{t('Rotating or resizing this outline replaces its fill. Undo restores the previous version.')}</h2>
        <div className="flex items-center gap-2">
          <Drawing stones={change.before} />
          <span aria-hidden="true">→</span>
          <Drawing stones={change.after} />
        </div>
        <div className="mt-2 flex justify-end gap-3">
          <button type="button" className="rounded px-3 py-2" onClick={cancel}>{t('Cancel')}</button>
          <button type="button" className="rounded bg-violet-600 px-3 py-2 text-white" onClick={apply}>{t('Apply')}</button>
        </div>
      </section>
    </Modal>
  );
}
