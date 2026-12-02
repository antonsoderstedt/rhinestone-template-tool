/** A locked part is left exactly as it is (plan 3.1): no move, turn, flip, align, spread, edit or removal until it is unlocked. Locking is undoable. */
import { describe, expect, it } from 'vitest';
import { DEFAULT_EDITOR_STATE, editorReducer, type EditorState } from '../app/editor/EditorState';
import type { DesignPart } from '../app/editor/designParts';

const part: DesignPart = {
  id: 'part-1',
  name: 'Name',
  offsetX: 5,
  offsetY: 6,
  stones: [
    { id: 'a', center: { x: 0, y: 0 }, holeDiameterMm: 3, stoneSize: 'SS10' },
    { id: 'b', center: { x: 4, y: 0 }, holeDiameterMm: 3, stoneSize: 'SS10' },
  ] as DesignPart['stones'],
};

const withPart = (): EditorState => editorReducer(structuredClone(DEFAULT_EDITOR_STATE), { type: 'ADD_PART', part });
const locked = (): EditorState => editorReducer(withPart(), { type: 'UPDATE_PART', id: 'part-1', updates: { locked: true } });

describe('locked parts', () => {
  it('can be locked and unlocked, and the lock is one undo step', () => {
    const l = locked();
    expect(l.parts[0]!.locked).toBe(true);
    const undone = editorReducer(l, { type: 'UNDO_PARTS' });
    expect(undone.parts[0]!.locked).not.toBe(true);
    expect(editorReducer(l, { type: 'UPDATE_PART', id: 'part-1', updates: { locked: false } }).parts[0]!.locked).toBe(false);
  });

  it('refuses every change to the stones or the place', () => {
    const l = locked();
    const actions = [
      { type: 'UPDATE_PART', id: 'part-1', updates: { offsetX: 50 } },
      { type: 'TRANSFORM_PART', id: 'part-1', op: 'flip-horizontal' },
      { type: 'TRANSFORM_PART', id: 'part-1', op: 'rotate-cw' },
      { type: 'TURN_PART_BY', id: 'part-1', degrees: 15 },
      { type: 'SPREAD_PART', id: 'part-1', factor: 1.5 },
      { type: 'ALIGN_PART', id: 'part-1', align: 'left' },
      { type: 'EDIT_PART', id: 'part-1' },
      { type: 'REMOVE_PART', id: 'part-1' },
    ] as const;
    for (const action of actions) expect(editorReducer(l, action), action.type).toBe(l);
  });

  it('still lets the name change, and the same actions work once unlocked', () => {
    const l = locked();
    expect(editorReducer(l, { type: 'UPDATE_PART', id: 'part-1', updates: { name: 'Renamed' } }).parts[0]!.name).toBe('Renamed');
    const open = editorReducer(l, { type: 'UPDATE_PART', id: 'part-1', updates: { locked: false } });
    expect(editorReducer(open, { type: 'UPDATE_PART', id: 'part-1', updates: { offsetX: 50 } }).parts[0]!.offsetX).toBe(50);
    expect(editorReducer(open, { type: 'REMOVE_PART', id: 'part-1' }).parts).toHaveLength(0);
  });

  it('a copy of a locked part is not locked', () => {
    const copy = editorReducer(locked(), { type: 'DUPLICATE_PART', id: 'part-1' });
    expect(copy.parts).toHaveLength(2);
    expect(copy.parts[1]!.locked).toBe(false);
  });
});
