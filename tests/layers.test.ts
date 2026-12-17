import { describe, expect, it } from 'vitest';
import { DEFAULT_EDITOR_STATE, editorReducer, type EditorAction, type EditorState } from '../app/editor/EditorState';
import { composeDesign, type DesignPart } from '../app/editor/designParts';
import { layersOf } from '../app/editor/LayersPanel';

const part = (id: string, x = 0): DesignPart => ({
  id,
  name: id,
  offsetX: x,
  offsetY: 0,
  stones: [{ id: `${id}-s`, center: { x: 5, y: 5 }, holeDiameterMm: 3, stoneSize: 'SS10' } as never],
});

function run(...actions: EditorAction[]): EditorState {
  return actions.reduce((state, action) => editorReducer(state, action), structuredClone(DEFAULT_EDITOR_STATE) as EditorState);
}

const three = (): EditorAction[] => [
  { type: 'ADD_PART', part: part('a', 0) },
  { type: 'ADD_PART', part: part('b', 20) },
  { type: 'ADD_PART', part: part('c', 40) },
];

describe('layers', () => {
  it('a hidden part is left out of the design that is exported, and comes back when shown', () => {
    let state = run(...three(), { type: 'UPDATE_PART', id: 'b', updates: { hidden: true } });
    expect(composeDesign(null, state.parts, 'x')!.stones).toHaveLength(2);
    state = editorReducer(state, { type: 'UPDATE_PART', id: 'b', updates: { hidden: false } });
    expect(composeDesign(null, state.parts, 'x')!.stones).toHaveLength(3);
  });

  it('hiding is one undo step', () => {
    let state = run(...three(), { type: 'UPDATE_PART', id: 'b', updates: { hidden: true } });
    state = editorReducer(state, { type: 'UNDO_ANY' });
    expect(state.parts.find((p) => p.id === 'b')!.hidden).toBeFalsy();
  });

  it('grouped parts move, lock and are removed together', () => {
    let state = run(...three(), { type: 'GROUP_PARTS', ids: ['a', 'c'], name: 'Pair' });
    const members = state.parts.filter((p) => p.groupId);
    expect(members.map((p) => p.id).sort()).toEqual(['a', 'c']);
    expect(members.every((p) => p.groupName === 'Pair')).toBe(true);
    // The members sit next to each other in the list.
    expect(state.parts.map((p) => p.id)).toEqual(['b', 'a', 'c']);

    state = editorReducer(state, { type: 'UPDATE_PART', id: 'a', updates: { offsetX: 10 } });
    expect(state.parts.find((p) => p.id === 'a')!.offsetX).toBe(10);
    expect(state.parts.find((p) => p.id === 'c')!.offsetX).toBe(50);
    expect(state.parts.find((p) => p.id === 'b')!.offsetX).toBe(20);

    state = editorReducer(state, { type: 'UPDATE_PART', id: 'c', updates: { locked: true } });
    expect(state.parts.find((p) => p.id === 'a')!.locked).toBe(true);
    const locked = editorReducer(state, { type: 'UPDATE_PART', id: 'a', updates: { offsetX: 99 } });
    expect(locked.parts.find((p) => p.id === 'a')!.offsetX).toBe(10);
    expect(editorReducer(state, { type: 'REMOVE_PART', id: 'a' }).parts).toHaveLength(3);

    state = editorReducer(state, { type: 'UPDATE_PART', id: 'c', updates: { locked: false } });
    state = editorReducer(state, { type: 'REMOVE_PART', id: 'a' });
    expect(state.parts.map((p) => p.id)).toEqual(['b']);
  });

  it('renaming a group renames it for every member, and Ungroup splits it', () => {
    let state = run(...three(), { type: 'GROUP_PARTS', ids: ['a', 'b'], name: 'Pair' }, { type: 'UPDATE_PART', id: 'a', updates: { groupName: 'Logo' } });
    expect(state.parts.filter((p) => p.groupName === 'Logo')).toHaveLength(2);
    state = editorReducer(state, { type: 'UNGROUP_PARTS', id: 'b' });
    expect(state.parts.every((p) => !p.groupId)).toBe(true);
  });

  it('a layer moves up or down past its neighbour, a group as one', () => {
    let state = run(...three(), { type: 'GROUP_PARTS', ids: ['a', 'b'], name: 'Pair' });
    expect(layersOf(state.parts).map((l) => l.members.map((p) => p.id))).toEqual([['c'], ['a', 'b']]);
    state = editorReducer(state, { type: 'MOVE_LAYER', id: 'a', direction: 'up' });
    expect(state.parts.map((p) => p.id)).toEqual(['c', 'a', 'b']);
    // Already on top: nothing happens.
    expect(editorReducer(state, { type: 'MOVE_LAYER', id: 'a', direction: 'up' })).toBe(state);
  });

  it('picking a part that is grouped is forgotten when the group is removed', () => {
    const state = run(...three(), { type: 'GROUP_PARTS', ids: ['a', 'b'], name: 'Pair' }, { type: 'SET_SELECTED_OBJECT', id: 'b' }, { type: 'REMOVE_PART', id: 'a' });
    expect(state.selectedObjectId).toBeNull();
  });
});
