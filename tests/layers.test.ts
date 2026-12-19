import { describe, expect, it } from 'vitest';
import { DEFAULT_EDITOR_STATE, editorReducer, type EditorAction, type EditorState } from '../app/editor/EditorState';
import { composeDesign, type DesignPart } from '../app/editor/designParts';
import { layersOf } from '../app/editor/LayersPanel';
import { getMinimumEdgeSpacingMm } from '../src/lib/rhinestone-engine/profiles/materialProfiles';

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

  it('a layer dropped on another takes its place, a group as one', () => {
    let state = run(...three(), { type: 'GROUP_PARTS', ids: ['a', 'b'], name: 'Pair' });
    // List top to bottom: c, [a b]. Drop the group on c: it ends on top.
    state = editorReducer(state, { type: 'MOVE_LAYER_TO', id: 'a', targetId: 'c' });
    expect(state.parts.map((p) => p.id)).toEqual(['c', 'a', 'b']);
    expect(editorReducer(state, { type: 'MOVE_LAYER_TO', id: 'a', targetId: 'b' })).toBe(state);
    expect(editorReducer(state, { type: 'MOVE_LAYER_TO', id: 'nope', targetId: 'c' })).toBe(state);
  });

  it('picking a part that is grouped is forgotten when the group is removed', () => {
    const state = run(...three(), { type: 'GROUP_PARTS', ids: ['a', 'b'], name: 'Pair' }, { type: 'SET_SELECTED_OBJECT', id: 'b' }, { type: 'REMOVE_PART', id: 'a' });
    expect(state.selectedObjectId).toBeNull();
  });
});

describe('scale and turn an object', () => {
  const grid = (id: string, x0: number): DesignPart => ({
    id,
    name: id,
    offsetX: 0,
    offsetY: 0,
    stones: [0, 1, 2].flatMap((c) => [0, 1].map((r) => ({ id: `${id}-${c}${r}`, center: { x: x0 + c * 6, y: r * 6 }, holeDiameterMm: 3, stoneSize: 'SS10' }) as never)),
  });
  const width = (state: EditorState, id: string) => {
    const xs = state.parts.find((p) => p.id === id)!.stones.map((s) => s.center.x);
    return Math.max(...xs) - Math.min(...xs);
  };

  it('scales up about the middle and keeps the stone size', () => {
    let state = run({ type: 'ADD_PART', part: grid('a', 0) });
    state = editorReducer(state, { type: 'TRANSFORM_OBJECT', id: 'a', scale: 2 });
    expect(width(state, 'a')).toBe(24);
    expect(state.parts[0]!.stones.every((s) => s.holeDiameterMm === 3)).toBe(true);
  });

  it('will not shrink below the minimum gap between holes', () => {
    let state = run({ type: 'ADD_PART', part: grid('a', 0) });
    state = editorReducer(state, { type: 'TRANSFORM_OBJECT', id: 'a', scale: 0.3 });
    // Stones are 6 mm apart with 3 mm holes: the gap is 3 mm, the material needs less, so it may shrink, but never to overlap.
    const stones = state.parts[0]!.stones;
    for (const a of stones) for (const b of stones) if (a !== b) expect(Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y)).toBeGreaterThanOrEqual((a.holeDiameterMm + b.holeDiameterMm) / 2 + getMinimumEdgeSpacingMm() - 1e-6);
  });

  it('turns by degrees, and a group turns about its common middle', () => {
    let state = run({ type: 'ADD_PART', part: grid('a', 0) }, { type: 'ADD_PART', part: grid('b', 40) }, { type: 'GROUP_PARTS', ids: ['a', 'b'], name: 'G' });
    const before = state.parts.map((p) => p.stones.map((s) => ({ ...s.center })));
    state = editorReducer(state, { type: 'TRANSFORM_OBJECT', id: 'a', degrees: 90 });
    const after = state.parts.map((p) => p.stones.map((s) => s.center));
    expect(after).not.toEqual(before);
    // Both parts moved: the group turned as one.
    expect(after[1]![0]).not.toEqual(before[1]![0]);
    // A turn and a turn back is where it started.
    state = editorReducer(state, { type: 'TRANSFORM_OBJECT', id: 'a', degrees: -90 });
    expect(state.parts[0]!.stones[0]!.center.x).toBeCloseTo(before[0]![0]!.x, 3);
  });

  it('is refused when it would put the object too close to another part', () => {
    const state = run({ type: 'ADD_PART', part: grid('a', 0) }, { type: 'ADD_PART', part: grid('b', 18) });
    // Scaling a to 2x about its middle puts its right-hand stones (x = 18) on b's.
    expect(editorReducer(state, { type: 'TRANSFORM_OBJECT', id: 'a', scale: 2 })).toBe(state);
  });

  it('a locked object does not change', () => {
    const state = run({ type: 'ADD_PART', part: grid('a', 0) }, { type: 'UPDATE_PART', id: 'a', updates: { locked: true } });
    expect(editorReducer(state, { type: 'TRANSFORM_OBJECT', id: 'a', scale: 2 })).toBe(state);
  });
});

describe('shapes and Combine', () => {
  const shapes = (): EditorAction[] => [
    { type: 'ADD_SHAPE', shape: 'rectangle', widthMm: 40, heightMm: 40, stoneSize: 'SS10', name: 'A' },
    { type: 'ADD_SHAPE', shape: 'circle', widthMm: 40, heightMm: 40, stoneSize: 'SS10', name: 'B' },
  ];

  it('adds shapes as parts with an outline and stones, picks the new one, and places them apart', () => {
    const state = run(...shapes());
    expect(state.parts).toHaveLength(2);
    expect(state.parts.every((p) => p.outline && p.stones.length > 10)).toBe(true);
    expect(state.selectedObjectId).toBe(state.parts[1]!.id);
    expect(state.parts[1]!.offsetY).toBeGreaterThan(state.parts[0]!.offsetY);
  });

  it('Unite makes one part from two overlapping shapes, Undo gives them back', () => {
    let state = run(...shapes());
    state = editorReducer(state, { type: 'UPDATE_PART', id: state.parts[1]!.id, updates: { offsetX: 20, offsetY: state.parts[0]!.offsetY + 20 } });
    const [a, b] = state.parts.map((p) => p.id);
    const separate = state.parts[0]!.stones.length + state.parts[1]!.stones.length;
    state = editorReducer(state, { type: 'COMBINE_PARTS', ids: [a!, b!], operation: 'unite', name: 'Combined' });
    expect(state.parts).toHaveLength(1);
    expect(state.parts[0]!.name).toBe('Combined');
    expect(state.parts[0]!.outline!.length).toBe(1);
    // The overlap is filled once, so there are fewer stones than the two shapes had together.
    expect(state.parts[0]!.stones.length).toBeLessThan(separate);
    state = editorReducer(state, { type: 'UNDO_ANY' });
    expect(state.parts).toHaveLength(2);
  });

  it('Subtract leaves a hole with no stones in it', () => {
    let state = run({ type: 'ADD_SHAPE', shape: 'rectangle', widthMm: 60, heightMm: 60, stoneSize: 'SS10', name: 'A' }, { type: 'ADD_SHAPE', shape: 'circle', widthMm: 20, heightMm: 20, stoneSize: 'SS10', name: 'B' });
    const [a, b] = state.parts;
    state = editorReducer(state, { type: 'UPDATE_PART', id: b!.id, updates: { offsetX: a!.offsetX + 20, offsetY: a!.offsetY + 20 } });
    state = editorReducer(state, { type: 'COMBINE_PARTS', ids: [a!.id, b!.id], operation: 'subtract', name: 'Ring' });
    const part = state.parts[0]!;
    expect(part.outline!.length).toBe(2);
    const cx = a!.offsetX + 30;
    const cy = a!.offsetY + 30;
    expect(part.stones.some((s) => Math.hypot(s.center.x + part.offsetX - cx, s.center.y + part.offsetY - cy) < 8)).toBe(false);
  });

  it('Intersect of shapes that do not touch changes nothing', () => {
    const state = run(...shapes());
    expect(editorReducer(state, { type: 'COMBINE_PARTS', ids: state.parts.map((p) => p.id), operation: 'intersect', name: 'X' })).toBe(state);
  });

  it('only shapes can be combined, and a resized shape is filled again at its new size', () => {
    let state = run(...shapes(), { type: 'ADD_PART', part: part('c', 100) });
    expect(editorReducer(state, { type: 'COMBINE_PARTS', ids: ['c', state.parts[0]!.id], operation: 'unite', name: 'X' })).toBe(state);
    // Growing it into its neighbour is refused; on its own it grows.
    expect(editorReducer(state, { type: 'TRANSFORM_OBJECT', id: state.parts[0]!.id, scale: 1.5 })).toBe(state);
    state = run(shapes()[0]!);
    const before = state.parts[0]!.stones.length;
    state = editorReducer(state, { type: 'TRANSFORM_OBJECT', id: state.parts[0]!.id, scale: 1.5 });
    expect(state.parts[0]!.stones.length).toBeGreaterThan(before * 1.5);
    const box = state.parts[0]!.outline!.flat();
    expect(Math.max(...box.map((p) => p.x)) - Math.min(...box.map((p) => p.x))).toBeCloseTo(60, 1);
  });

  describe('a group of shapes keeps the gap between its own members', () => {
    const grouped = (overlapMm: number) => {
      let state = run({ type: 'ADD_SHAPE', shape: 'rectangle', widthMm: 30, heightMm: 30, stoneSize: 'SS10', name: 'A' }, { type: 'ADD_SHAPE', shape: 'rectangle', widthMm: 30, heightMm: 30, stoneSize: 'SS10', name: 'B' });
      const [a, b] = state.parts;
      state = editorReducer(state, { type: 'UPDATE_PART', id: b!.id, updates: { offsetX: a!.offsetX + 30 - overlapMm, offsetY: a!.offsetY } });
      return { state: editorReducer(state, { type: 'GROUP_PARTS', ids: [a!.id, b!.id], name: 'G' }), id: a!.id };
    };
    const gap = (state: EditorState) => {
      const [a, b] = state.parts.filter((p) => p.groupId);
      let worst = Infinity;
      for (const p of a!.stones) for (const q of b!.stones) worst = Math.min(worst, Math.hypot(p.center.x + a!.offsetX - q.center.x - b!.offsetX, p.center.y + a!.offsetY - q.center.y - b!.offsetY) - (p.holeDiameterMm + q.holeDiameterMm) / 2);
      return worst;
    };

    it('refuses a transform that brings members closer than the material allows', () => {
      // The outlines overlap by 0.9 mm; the stones are inset from the edges, so they are just legally apart.
      const { state, id } = grouped(0.9);
      expect(gap(state)).toBeGreaterThanOrEqual(getMinimumEdgeSpacingMm());
      // Doubling the size doubles the overlap, which puts stones closer than the material allows.
      expect(editorReducer(state, { type: 'TRANSFORM_OBJECT', id, scale: 2 })).toBe(state);
      // Shrinking it makes the overlap smaller: allowed.
      expect(editorReducer(state, { type: 'TRANSFORM_OBJECT', id, scale: 0.5 })).not.toBe(state);
    });

    it('lets an existing violation be improved but not made worse', () => {
      const { state, id } = grouped(1.2);
      expect(gap(state)).toBeLessThan(getMinimumEdgeSpacingMm());
      expect(editorReducer(state, { type: 'TRANSFORM_OBJECT', id, scale: 2 })).toBe(state);
      const better = editorReducer(state, { type: 'TRANSFORM_OBJECT', id, scale: 0.5 });
      expect(better).not.toBe(state);
      expect(gap(better)).toBeGreaterThan(gap(state));
    });
  });
});

describe('outlines from tools as parts', () => {
  it('ADD_OUTLINE adds a filled part at the origin of its own place, picks it, and keeps the spacing', () => {
    const ring = [{ x: 50, y: 50 }, { x: 90, y: 50 }, { x: 90, y: 80 }, { x: 50, y: 80 }];
    const state = run({ type: 'ADD_OUTLINE', outline: [ring], name: 'Logo', stoneSize: 'SS10', spacingMm: 5 });
    const part = state.parts[0]!;
    expect(part.name).toBe('Logo');
    expect(part.outline![0]![0]).toEqual({ x: 0, y: 0 });
    expect(part.fill).toEqual({ stoneSize: 'SS10', spacingMm: 5 });
    expect(part.stones.length).toBeGreaterThan(10);
    expect(state.selectedObjectId).toBe(part.id);
    // An empty outline adds nothing.
    expect(editorReducer(state, { type: 'ADD_OUTLINE', outline: [], name: 'x', stoneSize: 'SS10' })).toBe(state);
  });
});

describe('editing a text shape again', () => {
  const ring = [{ x: 50, y: 50 }, { x: 90, y: 50 }, { x: 90, y: 80 }, { x: 50, y: 80 }];
  const withSource = () =>
    run({ type: 'ADD_OUTLINE', outline: [ring], name: 'Hi', stoneSize: 'SS10', source: { tool: 'text', settings: { text: 'HI', fontSizeMm: 30 }, origin: { x: 50, y: 50 } } });

  it('takes the shape back to the Text tool with its settings, in the same place, and Undo puts it back', () => {
    let state = withSource();
    const part = state.parts[0]!;
    state = editorReducer(state, { type: 'EDIT_PART_SOURCE', id: part.id });
    expect(state.parts).toHaveLength(0);
    expect(state.activeTool).toBe('text');
    expect(state.textTool.text).toBe('HI');
    expect(state.textTool.fontSizeMm).toBe(30);
    expect(state.workingOffset).toEqual({ x: part.offsetX - 50, y: part.offsetY - 50 });
    expect(state.selectedObjectId).toBe('working');
    state = editorReducer(state, { type: 'UNDO_PARTS' });
    expect(state.parts).toHaveLength(1);
  });

  it('takes an artwork shape back to the Artwork tool with its SVG', () => {
    const state = run({ type: 'ADD_OUTLINE', outline: [ring], name: 'Star', stoneSize: 'SS10', source: { tool: 'svg', settings: { uploadedSvgText: '<svg/>', svgFileName: 'star.svg', assetKind: 'svg', stoneSize: 'SS10', targetWidthMm: 40 }, origin: { x: 10, y: 20 } } });
    const part = state.parts[0]!;
    const back = editorReducer(state, { type: 'EDIT_PART_SOURCE', id: part.id });
    expect(back.parts).toHaveLength(0);
    expect(back.activeTool).toBe('svg');
    expect(back.svgTool.uploadedSvgText).toBe('<svg/>');
    expect(back.svgTool.targetWidthMm).toBe(40);
    expect(back.workingOffset).toEqual({ x: part.offsetX - 10, y: part.offsetY - 20 });
  });

  it('is not offered for a shape that was resized, nor for a locked one', () => {
    const state = withSource();
    const id = state.parts[0]!.id;
    expect(editorReducer(editorReducer(state, { type: 'UPDATE_PART', id, updates: { locked: true } }), { type: 'EDIT_PART_SOURCE', id }).parts).toHaveLength(1);
    const resized = editorReducer(state, { type: 'TRANSFORM_OBJECT', id, scale: 1.5 });
    expect(resized.parts[0]!.source).toBeUndefined();
    expect(resized.parts[0]!.originalSource).toEqual(state.parts[0]!.source);
    expect(editorReducer(resized, { type: 'EDIT_PART_SOURCE', id, confirmed: true }).textTool.text).toBe('HI');
    expect(editorReducer(resized, { type: 'EDIT_PART_SOURCE', id })).toBe(resized);
  });

  it('turning or spreading a shape keeps its outline and stones in step and drops the source', () => {
    const state = withSource();
    const id = state.parts[0]!.id;
    const turned = editorReducer(state, { type: 'TURN_PART_BY', id, degrees: 90 });
    expect(turned.parts[0]!.source).toBeUndefined();
    const box = (outline: { x: number; y: number }[][]) => ({ w: Math.max(...outline.flat().map((p) => p.x)) - Math.min(...outline.flat().map((p) => p.x)), h: Math.max(...outline.flat().map((p) => p.y)) - Math.min(...outline.flat().map((p) => p.y)) });
    expect(box(turned.parts[0]!.outline!).w).toBeCloseTo(box(state.parts[0]!.outline!).h, 1);
    const spread = editorReducer(state, { type: 'SPREAD_PART', id, factor: 1.5 });
    expect(spread.parts[0]!.source).toBeUndefined();
    expect(box(spread.parts[0]!.outline!).w).toBeCloseTo(box(state.parts[0]!.outline!).w * 1.5, 1);
  });
});

describe('layers marked together', () => {
  it('a marked set moves and is removed as one Undo step each, and a locked layer keeps the lot still', () => {
    let state = run(...three(), { type: 'SET_MARKED_LAYERS', keys: ['a', 'c'] });
    expect(state.markedLayers).toEqual(['a', 'c']);
    state = editorReducer(state, { type: 'MOVE_PARTS', ids: ['a', 'c'], dx: 3, dy: 2 });
    expect(state.parts.map((p) => [p.id, p.offsetX, p.offsetY])).toEqual([['a', 3, 2], ['b', 20, 0], ['c', 43, 2]]);
    state = editorReducer(state, { type: 'UNDO_ANY' });
    expect(state.parts.map((p) => p.offsetX)).toEqual([0, 20, 40]);

    const locked = editorReducer(editorReducer(state, { type: 'UPDATE_PART', id: 'c', updates: { locked: true } }), { type: 'MOVE_PARTS', ids: ['a', 'c'], dx: 5, dy: 0 });
    expect(locked.parts.map((p) => p.offsetX)).toEqual([0, 20, 40]);
    expect(editorReducer(locked, { type: 'REMOVE_PARTS', ids: ['a', 'c'] }).parts).toHaveLength(3);

    const removed = editorReducer(state, { type: 'REMOVE_PARTS', ids: ['a', 'c'] });
    expect(removed.parts.map((p) => p.id)).toEqual(['b']);
    expect(removed.markedLayers).toEqual([]);
    expect(editorReducer(removed, { type: 'UNDO_ANY' }).parts).toHaveLength(3);
  });

  it('picking one object lets go of the marks, and a mark on a layer that is gone is dropped', () => {
    let state = run(...three(), { type: 'SET_MARKED_LAYERS', keys: ['a', 'b'] });
    state = editorReducer(state, { type: 'REMOVE_PART', id: 'b' });
    expect(state.markedLayers).toEqual(['a']);
    state = editorReducer(state, { type: 'SET_SELECTED_OBJECT', id: 'c' });
    expect(state.markedLayers).toEqual([]);
  });
});

describe('moving the piece being made', () => {
  it('a move of the working piece is one Undo step, and Redo puts it back', () => {
    let state = run({ type: 'MOVE_WORKING', x: 5, y: 1, key: 'm' }, { type: 'MOVE_WORKING', x: 9, y: 2, key: 'm' });
    expect(state.workingOffset).toEqual({ x: 9, y: 2 });
    state = editorReducer(state, { type: 'UNDO_ANY' });
    expect(state.workingOffset).toEqual({ x: 0, y: 0 });
    state = editorReducer(state, { type: 'REDO_ANY' });
    expect(state.workingOffset).toEqual({ x: 9, y: 2 });
  });

  it('undoing a kept part also puts the piece being made back where it stood', () => {
    let state = run({ type: 'ADD_PART', part: part('a') }, { type: 'SET_WORKING_OFFSET', x: 0, y: 30 });
    state = editorReducer(state, { type: 'UNDO_ANY' });
    expect(state.parts).toHaveLength(0);
    expect(state.workingOffset).toEqual({ x: 0, y: 0 });
  });
});

describe('keeping the piece being made when it is resized or turned', () => {
  const withWorking = (): EditorState => {
    const stones = [0, 1, 2].map((i) => ({ id: `w${i}`, center: { x: i * 6, y: 0 }, holeDiameterMm: 3, stoneSize: 'SS10' }));
    return { ...(structuredClone(DEFAULT_EDITOR_STATE) as EditorState), template: { stones } as never, selectedObjectId: 'working' };
  };

  it('becomes a part, spread out by the scale, and one Undo takes it away again', () => {
    let state = editorReducer(withWorking(), { type: 'KEEP_WORKING', name: 'Text', scale: 2 });
    expect(state.parts).toHaveLength(1);
    expect(state.selectedObjectId).toBe(state.parts[0]!.id);
    const xs = state.parts[0]!.stones.map((stone) => stone.center.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(24, 3);
    state = editorReducer(state, { type: 'UNDO_ANY' });
    expect(state.parts).toHaveLength(0);
  });

  it('turned by 90 degrees the row stands up', () => {
    const state = editorReducer(withWorking(), { type: 'KEEP_WORKING', name: 'Text', degrees: 90 });
    const stones = state.parts[0]!.stones;
    expect(Math.max(...stones.map((s) => s.center.y)) - Math.min(...stones.map((s) => s.center.y))).toBeCloseTo(12, 3);
  });

  it('does nothing when there is no piece', () => {
    const empty = structuredClone(DEFAULT_EDITOR_STATE) as EditorState;
    expect(editorReducer(empty, { type: 'KEEP_WORKING', name: 'x', scale: 2 })).toBe(empty);
  });
});

describe('width and height one at a time', () => {
  const row = (): EditorState => run({ type: 'ADD_PART', part: { ...part('r'), stones: [0, 1, 2].map((i) => ({ id: `r${i}`, center: { x: i * 6, y: 0 }, holeDiameterMm: 3, stoneSize: 'SS10' })) as never } });

  it('scaleX stretches the width only', () => {
    const state = editorReducer(row(), { type: 'TRANSFORM_OBJECT', id: 'r', scaleX: 2 });
    const stones = state.parts[0]!.stones;
    expect(Math.max(...stones.map((s) => s.center.x)) - Math.min(...stones.map((s) => s.center.x))).toBeCloseTo(24, 3);
    expect(new Set(stones.map((s) => s.center.y)).size).toBe(1);
  });

  it('stretches from a fixed side when asked', () => {
    const state = editorReducer(row(), { type: 'TRANSFORM_OBJECT', id: 'r', scaleX: 2, about: { x: 0, y: 0 } });
    expect(state.parts[0]!.stones.map((s) => s.center.x)).toEqual([0, 12, 24]);
  });

  it('refuses to squeeze one direction so far that stones touch', () => {
    const state = row();
    expect(editorReducer(state, { type: 'TRANSFORM_OBJECT', id: 'r', scaleX: 0.5 })).toBe(state);
  });
});

describe('a group of groups', () => {
  const grouped = () => {
    let state = run(...three(), { type: 'ADD_PART', part: part('d', 60) }, { type: 'GROUP_PARTS', ids: ['a', 'b'], name: 'Inner' });
    state = editorReducer(state, { type: 'GROUP_PARTS', ids: ['a', 'c'], name: 'Outer' });
    return state;
  };

  it('keeps the inner group, and Ungroup takes one level off at a time', () => {
    let state = grouped();
    expect(new Set(state.parts.filter((p) => p.id !== 'd').map((p) => p.groupName))).toEqual(new Set(['Outer']));
    expect(layersOf(state.parts)).toHaveLength(2); // the whole group and d
    state = editorReducer(state, { type: 'UNGROUP_PARTS', id: 'a' });
    const byId = Object.fromEntries(state.parts.map((p) => [p.id, p.groupName]));
    expect(byId).toEqual({ a: 'Inner', b: 'Inner', c: undefined, d: undefined });
    state = editorReducer(state, { type: 'UNGROUP_PARTS', id: 'a' });
    expect(state.parts.every((p) => p.groupId === undefined)).toBe(true);
  });

  it('a new group never reuses the id of an inner one, and Undo puts the nesting back', () => {
    let state = grouped();
    const used = new Set(state.parts.flatMap((p) => [p.groupId, ...(p.innerGroups ?? []).map((g) => g.id)]));
    state = editorReducer(state, { type: 'GROUP_PARTS', ids: ['a', 'd'], name: 'Top' });
    const top = state.parts.find((p) => p.id === 'd')!.groupId!;
    expect(used.has(top)).toBe(false);
    state = editorReducer(state, { type: 'UNDO_ANY' });
    expect(state.parts.find((p) => p.id === 'd')!.groupId).toBeUndefined();
    expect(state.parts.find((p) => p.id === 'a')!.innerGroups).toHaveLength(1);
  });
});
