'use client';

import { useState } from 'react';
import { AlignHorizontalJustifyCenter, AlignVerticalJustifyCenter, ChevronDown, ChevronUp, Copy, Eye, FlipHorizontal2, FlipVertical2, Link2, Link2Off, Lock, LockOpen, RotateCw, Trash2 } from 'lucide-react';
import type { EditorAction, EditorState } from './EditorState';
import { boundsOfStones, groupMemberIds, factorForSpan, minScaleFactor, holeSpan, partsStones } from './designParts';
import { suggestName } from './DesignPartsPanel';
import { MM_PER_INCH, formatSize, useUnit } from '../lib/units';
import { getMinimumEdgeSpacingMm } from '@/src/lib/rhinestone-engine/profiles/materialProfiles';
import { useT } from '../lib/i18n';

const button = 'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--studio-ink-secondary)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)] focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40';

/** A number that is applied when Enter is pressed or the field is left, not on every key (typing 25 must not scale by 2, then by 25). */
function CommitField({ label, value, unit, disabled, onCommit }: { label: string; value: string; unit: string; disabled?: boolean; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const parsed = Number(draft?.replace(',', '.'));
    setDraft(null);
    if (draft?.trim() && Number.isFinite(parsed) && parsed !== Number(value)) onCommit(parsed);
  };
  return (
    <label className="inline-flex shrink-0 items-center gap-1 text-xs text-[var(--studio-ink-muted)]">
      {label}
      <input
        type="text"
        inputMode="decimal"
        disabled={disabled}
        aria-label={label}
        value={draft ?? value}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            // The resulting dialog focuses Cancel. Do not let this Enter activate that button too.
            event.preventDefault();
            event.currentTarget.blur();
          }
          if (event.key === 'Escape') setDraft(null);
          event.stopPropagation();
        }}
        className="w-[5.5rem] tabular-nums rounded border border-[var(--studio-border)] bg-[var(--studio-well)] px-1.5 py-0.5 text-xs text-[var(--studio-ink)] disabled:opacity-40"
      />
      {unit}
    </label>
  );
}

function Divider() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-[var(--studio-border)]" />;
}

export default function ObjectBar({ state, dispatch: send }: { state: EditorState; dispatch: React.Dispatch<EditorAction> }) {
  const t = useT();
  const unit = useUnit();
  const k = unit === 'in' ? MM_PER_INCH : 1;
  const show = (mm: number) => String(Number((mm / k).toFixed(unit === 'mm' ? 3 : 4)));
  const dispatch = (action: EditorAction) => send({ ...action, feedback: true });
  const [sizeError, setSizeError] = useState<string | null>(null);
  const [lockRatio, setLockRatio] = useState(true);
  const id = state.selectedObjectId;
  if (!id) return null;

  const working = id === 'working';
  const part = working ? null : state.parts.find((candidate) => candidate.id === id) ?? null;
  if (!working && !part) return null;
  const source = part?.source ?? part?.originalSource;
  const members = part ? groupMemberIds(state.parts, part.id) : [];
  const grouped = members.length > 1;
  const locked = part ? state.parts.filter((candidate) => members.includes(candidate.id)).some((candidate) => candidate.locked) : false;
  const pieces = state.parts.filter(candidate => members.includes(candidate.id));
  const live = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
  const stones = working ? live : partsStones(pieces);
  const bounds = boundsOfStones(stones);
  const name = working ? t('Current piece') : grouped ? part!.groupName ?? t('Group') : part!.name;
  const width = bounds ? bounds.maxX - bounds.minX : 0;
  const height = bounds ? bounds.maxY - bounds.minY : 0;
  const size = bounds ? formatSize(width, height, unit) : '';
  const single = part !== null && !grouped && !locked;
  const refill = pieces.some(piece => piece.outline);
  const minScale = refill ? 0 : minScaleFactor(stones, getMinimumEdgeSpacingMm());
  const minWidth = Math.ceil(holeSpan(stones, 'x', minScale) / k * 1000) / 1000;
  const move = (dx: number, dy: number) => dispatch(working
    ? { type: 'MOVE_WORKING', x: state.workingOffset.x + dx, y: state.workingOffset.y + dy }
    : { type: 'MOVE_PARTS', ids: members, dx, dy });
  const transform = (params: { scale?: number; scaleX?: number; scaleY?: number; degrees?: number; flip?: 'horizontal' | 'vertical' }) => {
    setSizeError(null);
    const change: EditorAction = working
      ? { type: 'KEEP_WORKING', name: suggestName(state), ...params }
      : { type: 'TRANSFORM_OBJECT', id, ...params };
    dispatch(change);
  };
  const resize = (axis: 'x' | 'y', target: number) => {
    const factor = factorForSpan(stones, axis, target * k);
    if (!factor || (lockRatio && factor < minScale - 1e-8)) {
      setSizeError(id);
      return;
    }
    transform(lockRatio ? { scale: factor } : axis === 'x' ? { scaleX: factor } : { scaleY: factor });
  };
  const remove = () => dispatch(part ? { type: 'REMOVE_PART', id } : { type: 'DELETE_WORKING' });
  return (
    <div key={id + unit} role="toolbar" aria-label={t('Selected object')} data-testid="object-bar" className="flex max-h-[20dvh] flex-wrap shrink-0 items-center overflow-y-auto gap-1 border-b border-[var(--studio-border)] bg-[var(--studio-surface)] px-2 py-1">
      {locked && <span className="text-xs">{t('Locked: it cannot be moved or changed. Click to unlock.')}</span>}
      {sizeError === id && <span role="alert" className="text-xs font-semibold">{t('Invalid size')}</span>}
      <span className="mr-1 max-w-[10rem] shrink-0 truncate text-xs font-semibold text-[var(--studio-ink)]" title={name}>{name}</span>
      {!locked && bounds ? (
        <>
          <CommitField label={t('W')} unit={unit} value={show(width)} onCommit={next => resize('x', next)} />
          <button type="button" className={button} aria-pressed={lockRatio} title={lockRatio ? t('Width and height change together (click to change them one at a time)') : t('Width and height change one at a time (click to keep the proportions)')} aria-label={t('Keep proportions')} onClick={() => setLockRatio(!lockRatio)}>
            {lockRatio ? <Link2 className="h-4 w-4" aria-hidden="true" /> : <Link2Off className="h-4 w-4" aria-hidden="true" />}
          </button>
          <CommitField label={t('H')} unit={unit} value={show(height)} onCommit={next => resize('y', next)} />
          <CommitField label="X" unit={unit} value={show(bounds.minX)} onCommit={next => move(next * k - bounds.minX, 0)} />
          <CommitField label="Y" unit={unit} value={show(bounds.minY)} onCommit={next => move(0, next * k - bounds.minY)} />
          <CommitField label={t('Rotate')} unit="°" value="0" onCommit={degrees => transform({ degrees })} />
          {!refill && lockRatio && <span className="text-xs text-[var(--studio-ink-muted)]">{t('Minimum width')} {minWidth} {unit}</span>}
          <span className="sr-only" data-testid="object-bar-size">{size}</span>
        </>
      ) : (
        <span className="mr-1 shrink-0 text-xs text-[var(--studio-ink-muted)]" data-testid="object-bar-size">{size}</span>
      )}
      <Divider />
          <button type="button" className={button} disabled={locked} title={t('Rotate a quarter turn')} aria-label={t('Rotate a quarter turn')} onClick={() => transform({ degrees: 90 })}>
            <RotateCw className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={button} disabled={locked} title={t('Flip left to right')} aria-label={t('Flip left to right')} onClick={() => transform({ flip: 'horizontal' })}>
            <FlipHorizontal2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={button} disabled={locked} title={t('Flip top to bottom')} aria-label={t('Flip top to bottom')} onClick={() => transform({ flip: 'vertical' })}>
            <FlipVertical2 className="h-4 w-4" aria-hidden="true" />
          </button>
      {working ? (
        <>
          <button type="button" className={button} title={t('Centre this piece')} aria-label={t('Centre this piece')} onClick={() => dispatch({ type: 'ALIGN_WORKING', align: 'center' })}>
            <AlignHorizontalJustifyCenter className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={button} title={t('Centre this piece vertically')} aria-label={t('Centre this piece vertically')} onClick={() => dispatch({ type: 'ALIGN_WORKING', align: 'middle' })}>
            <AlignVerticalJustifyCenter className="h-4 w-4" aria-hidden="true" />
          </button>
        </>
      ) : (
        <>
          <button type="button" className={button} disabled={!single} title={t('Centre horizontally')} aria-label={t('Centre horizontally')} onClick={() => dispatch({ type: 'ALIGN_PART', id: part!.id, align: 'center' })}>
            <AlignHorizontalJustifyCenter className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={button} disabled={!single} title={t('Centre vertically')} aria-label={t('Centre vertically')} onClick={() => dispatch({ type: 'ALIGN_PART', id: part!.id, align: 'middle' })}>
            <AlignVerticalJustifyCenter className="h-4 w-4" aria-hidden="true" />
          </button>
          <Divider />
          <button type="button" className={button} title={t('Bring forward')} aria-label={t('Bring forward')} onClick={() => dispatch({ type: 'MOVE_LAYER', id: part!.id, direction: 'up' })}>
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={button} title={t('Send backward')} aria-label={t('Send backward')} onClick={() => dispatch({ type: 'MOVE_LAYER', id: part!.id, direction: 'down' })}>
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={button} title={t('Duplicate')} aria-label={t('Duplicate')} onClick={() => dispatch({ type: 'DUPLICATE_PART', id: part!.id })}>
            <Copy className="h-4 w-4" aria-hidden="true" />
          </button>
          {source && (
            <button type="button" className={button} disabled={locked || state.editableTemplate.isEditable || live.length > 0} title={state.editableTemplate.isEditable ? t('Finish or discard the stone edits first.') : (source.tool === 'svg' ? t('Take this shape back to the Artwork tool to change the artwork.') : t('Take this shape back to the Text tool to change the text.'))} onClick={() => { if (window.confirm(t('Editing the original replaces transformed or manually edited stones. Continue?'))) dispatch({ type: 'EDIT_PART_SOURCE', id, confirmed: true }); }}>
              {source.tool === 'svg' ? t('Edit artwork') : t('Edit text')}
            </button>
          )}
          <Divider />
          <button type="button" className={button} aria-pressed={locked} title={locked ? t('Locked: it cannot be moved or changed. Click to unlock.') : t('Lock this layer so it cannot be moved or changed by mistake.')} aria-label={locked ? t('Unlock') : t('Lock')} onClick={() => dispatch({ type: 'UPDATE_PART', id: part!.id, updates: { locked: !locked } })}>
            {locked ? <Lock className="h-4 w-4" aria-hidden="true" /> : <LockOpen className="h-4 w-4" aria-hidden="true" />}
          </button>
          <button type="button" className={button} title={t('Hide: leaves it out of the canvas and the export without deleting it.')} aria-label={t('Hide')} onClick={() => { dispatch({ type: 'UPDATE_PART', id: part!.id, updates: { hidden: true } }); dispatch({ type: 'SET_SELECTED_OBJECT', id: null }); }}>
            <Eye className="h-4 w-4" aria-hidden="true" />
          </button>
        </>
      )}
      <Divider />
      <button type="button" className={button} disabled={locked} title={t('Delete (Undo brings it back)')} aria-label={t('Delete')} onClick={remove}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
