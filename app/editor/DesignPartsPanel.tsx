'use client';

import { useState } from 'react';
import { AlignHorizontalJustifyCenter, AlignHorizontalJustifyEnd, AlignHorizontalJustifyStart, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart, Copy, Lock, LockOpen, FlipHorizontal2, FlipVertical2, Plus, Redo2, RotateCw, Trash2, Undo2 } from 'lucide-react';
import type { Stone } from '@/src/lib/rhinestone-engine/index';
import type { EditorAction, EditorState } from './EditorState';
import { boundsOfStones, nextPartId, offsetBelow, partsStones, translateStones } from './designParts';
import NumericInput from './controls/NumericInput';

import { useT } from '../lib/i18n';
/** Turn by any angle, spread out, and take back to edit: the less common things to do with a part. */
function PartExtras({ partId, partName, canEdit, locked, dispatch }: { partId: string; partName: string; canEdit: boolean; locked: boolean; dispatch: React.Dispatch<EditorAction> }) {
  const t = useT();
  const [degrees, setDegrees] = useState<number | ''>(15);
  const [percent, setPercent] = useState<number | ''>(120);
  const turn = !locked && typeof degrees === 'number' && Number.isFinite(degrees) && degrees % 360 !== 0;
  const spread = !locked && typeof percent === 'number' && percent > 100;
  return (
    <div className="space-y-2 rounded-md border border-dashed border-[var(--studio-border)] p-2">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <NumericInput label={t('Rotate by')} value={degrees} unit="°" step={1} min={-360} max={360} onChange={setDegrees} />
        </div>
        <button type="button" disabled={!turn} aria-label={`Rotate ${partName} by this angle`} onClick={() => typeof degrees === 'number' && dispatch({ type: 'TURN_PART_BY', id: partId, degrees })} className="rounded-md border border-[var(--studio-border)] px-2.5 py-2 text-xs font-medium hover:bg-[var(--studio-hover-overlay)] focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40">{t('Rotate')}</button>
      </div>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <NumericInput label={t('Spread out to')} value={percent} unit="%" step={5} min={100} max={500} onChange={setPercent} />
        </div>
        <button type="button" disabled={!spread} aria-label={`Spread out ${partName}`} onClick={() => typeof percent === 'number' && dispatch({ type: 'SPREAD_PART', id: partId, factor: percent / 100 })} className="rounded-md border border-[var(--studio-border)] px-2.5 py-2 text-xs font-medium hover:bg-[var(--studio-hover-overlay)] focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40">{t('Spread')}</button>
      </div>
      <p className="text-xs text-[var(--studio-ink-muted)]">{t('Spreading moves the stones apart; they keep their size. It never brings them closer.')}</p>
      <button
        type="button"
        disabled={!canEdit}
        onClick={() => dispatch({ type: 'EDIT_PART', id: partId })}
        title={canEdit ? 'Take this part back to edit its stones one by one' : 'Add the piece you are working on to the design first'}
        className="w-full rounded-md border border-[var(--studio-border)] px-2.5 py-2 text-xs font-medium hover:bg-[var(--studio-hover-overlay)] focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Edit the stones of {partName}
      </button>
      {!canEdit && <p className="text-xs text-[var(--studio-ink-muted)]">{t('Add the piece you are working on to the design first, then you can take this one back.')}</p>}
    </div>
  );
}

export function suggestName(state: EditorState): string {
  const firstLine = (text: string) => text.split('\n')[0]!.trim().slice(0, 24);
  switch (state.activeTool) {
    case 'text': return firstLine(state.textTool.text) || 'Text';
    case 'svg': return (state.svgTool.assetKind === 'image' ? state.svgTool.imageFileName : state.svgTool.svgFileName)?.replace(/\.[a-z0-9]+$/i, '') || 'Artwork';
    case 'rhinestone-font': return firstLine(state.rhinestoneFontTool.text) || 'Stone font';
    case 'svg-alphabet': return firstLine(state.svgAlphabetTool.text) || 'Alphabet';
    case 'letter-stencil': return firstLine(state.letterStencilTool.text) || 'Stencil';
    case 'grid': return 'Grid';
    default: return 'Part';
  }
}

/** The piece being worked on as stones: the editable ones when it has been made editable, else what the tool generated. */
function workingStones(state: EditorState): Stone[] {
  return state.editableTemplate.isEditable ? (state.editableTemplate.stones as Stone[]) : state.template?.stones ?? [];
}

function IconButton({ label, onClick, disabled = false, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="rounded-md p-1.5 text-[var(--studio-ink-muted)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)] focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/**
 * Keeping several pieces in one design: "Add to design" freezes what is on the canvas as a part and the tool carries on with
 * the next piece, placed below. Each part can be renamed, moved by its offset and removed.
 */
export default function DesignPartsPanel({ state, dispatch }: { state: EditorState; dispatch: React.Dispatch<EditorAction> }) {
  const t = useT();
  const working = workingStones(state);
  const canAdd = working.length > 0 && state.activeTool !== 'select';

  const addPart = () => {
    const stones = working;
    // Frozen at the origin of its own coordinates so that moving it later is just an offset.
    const part = {
      id: nextPartId(state.parts),
      name: suggestName(state),
      offsetX: 0,
      offsetY: 0,
      stones: translateStones(stones, 0, 0).map((stone, i) => ({ ...stone, id: stones[i]!.id, metadata: undefined })),
    };
    dispatch({ type: 'ADD_PART', part });
    if (state.editableTemplate.isEditable) dispatch({ type: 'DISCARD_EDITABLE_CHANGES' });
    // The next piece starts below everything kept so far, left edges aligned.
    const kept = [...partsStones(state.parts), ...translateStones(stones, 0, 0)];
    const natural = boundsOfStones(translateStones(stones, -state.workingOffset.x, -state.workingOffset.y));
    const next = offsetBelow(kept, natural?.minY ?? 0, natural?.minX ?? 0);
    dispatch({ type: 'SET_WORKING_OFFSET', x: next.x, y: next.y });
  };

  // One set of controls, for the object that is picked (as in Cricut), not one per layer: the list of layers is the Layers panel.
  const pickedParts = state.parts.filter((part) => part.id === state.selectedObjectId);

  return (
    <div className="flex flex-col gap-3" data-testid="design-parts">
      {state.parts.length > 0 && (
        <section aria-label={t('Selected object')} className="rounded-md border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">{t('Selected object')}</h3>
            <div className="flex gap-1">
              <IconButton label={t('Undo change to parts')} disabled={state.partsHistory.past.length === 0} onClick={() => dispatch({ type: 'UNDO_PARTS' })}>
                <Undo2 className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={t('Redo change to parts')} disabled={state.partsHistory.future.length === 0} onClick={() => dispatch({ type: 'REDO_PARTS' })}>
                <Redo2 className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </div>
          </div>
          {pickedParts.length === 0 && <p className="text-xs text-[var(--studio-ink-muted)]">{t('Pick an object on the canvas or in Layers to change it.')}</p>}
          <ul className="flex flex-col gap-3">
            {pickedParts.map((part) => (
              <li key={part.id} className="flex flex-col gap-1.5 border-b border-[var(--studio-border)] pb-3 last:border-0 last:pb-0">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={part.name}
                    aria-label={`Name of ${part.name}`}
                    onChange={(event) => dispatch({ type: 'UPDATE_PART', id: part.id, updates: { name: event.target.value } })}
                    className="min-w-0 flex-1 rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-2 py-1 text-sm text-[var(--studio-ink)]"
                  />
                  <button
                    type="button"
                    onClick={() => dispatch({ type: 'UPDATE_PART', id: part.id, updates: { locked: !part.locked } })}
                    aria-label={part.locked ? `Unlock ${part.name}` : `Lock ${part.name}`}
                    aria-pressed={part.locked === true}
                    title={part.locked ? t('Locked: it cannot be moved or changed. Click to unlock.') : t('Lock this part so it cannot be moved or changed by mistake.')}
                    className="rounded-md p-1.5 text-[var(--studio-ink-muted)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)] focus:outline-none focus:ring-2 focus:ring-violet-400"
                  >
                    {part.locked ? <Lock className="h-4 w-4" aria-hidden="true" /> : <LockOpen className="h-4 w-4" aria-hidden="true" />}
                  </button>
                  <button
                    type="button"
                    disabled={part.locked === true}
                    onClick={() => dispatch({ type: 'REMOVE_PART', id: part.id })}
                    aria-label={`Remove ${part.name}`}
                    className="rounded-md p-1.5 text-[var(--studio-ink-muted)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)] focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <p className="mr-auto text-xs text-[var(--studio-ink-muted)]">{part.stones.length} stones</p>
                  <IconButton disabled={part.locked === true} label={`Align ${part.name} to the left edge`} onClick={() => dispatch({ type: 'ALIGN_PART', id: part.id, align: 'left' })}>
                    <AlignHorizontalJustifyStart className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton disabled={part.locked === true} label={`Centre ${part.name}`} onClick={() => dispatch({ type: 'ALIGN_PART', id: part.id, align: 'center' })}>
                    <AlignHorizontalJustifyCenter className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton disabled={part.locked === true} label={`Align ${part.name} to the right edge`} onClick={() => dispatch({ type: 'ALIGN_PART', id: part.id, align: 'right' })}>
                    <AlignHorizontalJustifyEnd className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton disabled={part.locked === true} label={`Align ${part.name} to the top edge`} onClick={() => dispatch({ type: 'ALIGN_PART', id: part.id, align: 'top' })}>
                    <AlignVerticalJustifyStart className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton disabled={part.locked === true} label={`Centre ${part.name} vertically`} onClick={() => dispatch({ type: 'ALIGN_PART', id: part.id, align: 'middle' })}>
                    <AlignVerticalJustifyCenter className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton disabled={part.locked === true} label={`Align ${part.name} to the bottom edge`} onClick={() => dispatch({ type: 'ALIGN_PART', id: part.id, align: 'bottom' })}>
                    <AlignVerticalJustifyEnd className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton disabled={part.locked === true} label={`Rotate ${part.name} a quarter turn`} onClick={() => dispatch({ type: 'TRANSFORM_PART', id: part.id, op: 'rotate-cw' })}>
                    <RotateCw className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton disabled={part.locked === true} label={`Flip ${part.name} left to right`} onClick={() => dispatch({ type: 'TRANSFORM_PART', id: part.id, op: 'flip-horizontal' })}>
                    <FlipHorizontal2 className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton disabled={part.locked === true} label={`Flip ${part.name} top to bottom`} onClick={() => dispatch({ type: 'TRANSFORM_PART', id: part.id, op: 'flip-vertical' })}>
                    <FlipVertical2 className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton label={`Duplicate ${part.name}`} onClick={() => dispatch({ type: 'DUPLICATE_PART', id: part.id })}>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                </div>
                {part.locked && <p className="text-xs text-[var(--studio-ink-muted)]">{t('Locked: it cannot be moved or changed. Click the lock to unlock.')}</p>}
                <div className="grid grid-cols-2 gap-2">
                  <NumericInput disabled={part.locked === true} label={t('Move right')} value={part.offsetX} unit="mm" step={0.5} onChange={(value) => typeof value === 'number' && dispatch({ type: 'UPDATE_PART', id: part.id, updates: { offsetX: value } })} />
                  <NumericInput disabled={part.locked === true} label={t('Move down')} value={part.offsetY} unit="mm" step={0.5} onChange={(value) => typeof value === 'number' && dispatch({ type: 'UPDATE_PART', id: part.id, updates: { offsetY: value } })} />
                </div>
                <PartExtras partId={part.id} partName={part.name} canEdit={working.length === 0 && part.locked !== true} locked={part.locked === true} dispatch={dispatch} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {state.parts.length > 0 && working.length > 0 && (
        <section aria-label={t('Position of this piece')} className="rounded-md border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">{t('Position of this piece')}</h3>
            <div className="flex gap-1">
              <IconButton label={t('Align this piece to the left edge')} onClick={() => dispatch({ type: 'ALIGN_WORKING', align: 'left' })}>
                <AlignHorizontalJustifyStart className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={t('Centre this piece')} onClick={() => dispatch({ type: 'ALIGN_WORKING', align: 'center' })}>
                <AlignHorizontalJustifyCenter className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={t('Align this piece to the top edge')} onClick={() => dispatch({ type: 'ALIGN_WORKING', align: 'top' })}>
                <AlignVerticalJustifyStart className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={t('Centre this piece vertically')} onClick={() => dispatch({ type: 'ALIGN_WORKING', align: 'middle' })}>
                <AlignVerticalJustifyCenter className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={t('Align this piece to the bottom edge')} onClick={() => dispatch({ type: 'ALIGN_WORKING', align: 'bottom' })}>
                <AlignVerticalJustifyEnd className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={t('Align this piece to the right edge')} onClick={() => dispatch({ type: 'ALIGN_WORKING', align: 'right' })}>
                <AlignHorizontalJustifyEnd className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <NumericInput label={t('Move right')} value={state.workingOffset.x} unit="mm" step={0.5} onChange={(value) => typeof value === 'number' && dispatch({ type: 'MOVE_WORKING', x: value, y: state.workingOffset.y, key: 'working-pos' })} />
            <NumericInput label={t('Move down')} value={state.workingOffset.y} unit="mm" step={0.5} onChange={(value) => typeof value === 'number' && dispatch({ type: 'MOVE_WORKING', x: state.workingOffset.x, y: value, key: 'working-pos' })} />
          </div>
        </section>
      )}

      {canAdd && (
        <button
          type="button"
          onClick={addPart}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-violet-400/50 bg-violet-500/15 px-3 py-2 text-sm font-medium text-[var(--studio-ink)] hover:bg-violet-500/25 focus:outline-none focus:ring-2 focus:ring-violet-400"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t('Add to canvas')}
        </button>
      )}
      {canAdd && state.parts.length === 0 && (
        <p className="-mt-1 text-xs text-[var(--studio-ink-muted)]">{t('Keeps this piece and starts the next one below it: a name and a number, or text and a logo.')}</p>
      )}
    </div>
  );
}
