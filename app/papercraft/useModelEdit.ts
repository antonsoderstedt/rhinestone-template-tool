'use client';

import { useCallback, useEffect, useMemo, useState, type Dispatch } from 'react';
import { addFace, peakFace, collapseEdge, deleteFace, deleteVertices, mirrorHalf, extrudeFace, faceCentre, faceNear, longestSide, meshOfSolid, moveVerticesSymmetric, rotateVertices, scaleVertices, sharesEdge, splitEdge, verticesNear, type RawMesh, type Solid, type Vec3 } from '@/src/lib/papercraft-engine';
import type { ModelSource, PapercraftAction, PapercraftState } from './papercraftState';
import type { EditSymmetry } from './EditView3D';

/** More corners than this are not edited by hand: every corner is a clickable dot, and a model this detailed is better made smaller first. */
export const MAX_EDIT_VERTICES = 1500;
/** How many steps back the Edit view remembers. */
const HISTORY_LIMIT = 50;

interface Snapshot {
  source: ModelSource;
  size: PapercraftState['size'];
}

/** What is selected, as the corners that are shown (numbers) and the face that was clicked, if any. */
export interface EditSelection {
  vertices: number[];
  face: number | null;
}

/**
 * What is kept between edits: the places of the selected corners and the middle of the selected face. The studio builds the solid again after every edit and may
 * number its corners differently, so the numbers are found again from the places.
 */
interface Chosen {
  places: Vec3[];
  facePlace: Vec3 | null;
}

const NOTHING: Chosen = { places: [], facePlace: null };
const NO_SELECTION: EditSelection = { vertices: [], face: null };

/**
 * Everything the Edit view does to the model: what is selected, symmetric work, the steps back and forward, and each edit (move, split, join, pull out). An edit
 * makes a new mesh from the solid that is shown and hands it to the studio (`EDIT_MESH`), which builds the pattern from it again.
 */
export function useModelEdit({
  state,
  dispatch,
  solid,
  busy,
  active,
  notify,
}: {
  state: Pick<PapercraftState, 'source' | 'size'>;
  dispatch: Dispatch<PapercraftAction>;
  solid: Solid | null;
  /** The pattern is still being made from the last edit: another edit would start from an old picture. */
  busy: boolean;
  /** The Edit view is the one shown (the keyboard shortcuts only work then). */
  active: boolean;
  notify: (message: string) => void;
}) {
  const [chosen, setChosen] = useState<Chosen>(NOTHING);
  const [symmetric, setSymmetric] = useState(false);
  const [boxMode, setBoxMode] = useState(false);
  const [history, setHistory] = useState<{ past: Snapshot[]; future: Snapshot[] }>({ past: [], future: [] });

  const mesh = useMemo(() => (solid ? meshOfSolid(solid) : null), [solid]);
  // The corners and the face that are at the places chosen (a place with no corner any more is dropped).
  const selection = useMemo<EditSelection>(() => {
    if (!solid || chosen.places.length === 0) return NO_SELECTION;
    let diag = 0;
    for (const v of solid.vertices) diag = Math.max(diag, Math.hypot(v[0], v[1], v[2]));
    const tolerance = Math.max(1e-3, diag * 1e-4);
    return {
      vertices: verticesNear(solid.vertices, chosen.places, tolerance),
      face: chosen.facePlace ? faceNear(solid.vertices, solid.faces, chosen.facePlace, tolerance) : null,
    };
  }, [chosen, solid]);

  const symmetry = useMemo<EditSymmetry | null>(() => {
    if (!symmetric || !mesh || mesh.positions.length === 0) return null;
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of mesh.positions) {
      lo = Math.min(lo, p[0]);
      hi = Math.max(hi, p[0]);
    }
    return { axis: 'x', at: (lo + hi) / 2, tolerance: Math.max(0.01, (hi - lo) * 1e-3) };
  }, [symmetric, mesh]);

  const commit = useCallback(
    (next: RawMesh, nextChosen: Chosen) => {
      setHistory((h) => ({ past: [...h.past, { source: state.source, size: state.size }].slice(-HISTORY_LIMIT), future: [] }));
      dispatch({ type: 'EDIT_MESH', mesh: next, sizeMm: longestSide(next) });
      setChosen(nextChosen);
    },
    [dispatch, state.size, state.source],
  );

  const select = useCallback(
    (vertices: number[], face: number | null) => {
      if (!solid) return;
      setChosen({
        places: vertices.map((i) => solid.vertices[i]).filter((v): v is Vec3 => v !== undefined),
        facePlace: face !== null && solid.faces[face] ? faceCentre(solid.vertices, solid.faces[face]!.vertices) : null,
      });
    },
    [solid],
  );

  const move = useCallback(
    (delta: Vec3) => {
      if (!mesh || busy || selection.vertices.length === 0) return;
      const next = moveVerticesSymmetric(mesh, selection.vertices, delta, symmetry);
      commit(next, {
        places: selection.vertices.map((i) => next.positions[i]!),
        facePlace: selection.face !== null && solid ? faceCentre(next.positions, solid.faces[selection.face]!.vertices) : null,
      });
    },
    [busy, commit, mesh, selection, solid, symmetry],
  );

  const nudge = useCallback(
    (axis: 'x' | 'y' | 'z', amount: number) => {
      if (!(Math.abs(amount) > 0)) return;
      move([axis === 'x' ? amount : 0, axis === 'y' ? amount : 0, axis === 'z' ? amount : 0]);
    },
    [move],
  );

  /** The selected corners made bigger or smaller (factor 1 = as is) about their own middle. */
  const scale = useCallback(
    (factor: number) => {
      if (!mesh || busy || selection.vertices.length < 2 || !(factor > 0) || factor === 1) return;
      const next = scaleVertices(mesh, selection.vertices, factor, symmetry);
      commit(next, {
        places: selection.vertices.map((i) => next.positions[i]!),
        facePlace: selection.face !== null && solid ? faceCentre(next.positions, solid.faces[selection.face]!.vertices) : null,
      });
    },
    [busy, commit, mesh, selection, solid, symmetry],
  );

  /** The selected corners turned about an axis through their middle. Not in symmetric mode (a turn would break the symmetry). */
  const rotate = useCallback(
    (axis: 'x' | 'y' | 'z', degrees: number) => {
      if (!mesh || busy || symmetric || selection.vertices.length < 2 || !Number.isFinite(degrees) || degrees === 0) return;
      const next = rotateVertices(mesh, selection.vertices, axis, degrees);
      commit(next, {
        places: selection.vertices.map((i) => next.positions[i]!),
        facePlace: selection.face !== null && solid ? faceCentre(next.positions, solid.faces[selection.face]!.vertices) : null,
      });
    },
    [busy, commit, mesh, selection, solid, symmetric],
  );

  /** The two selected corners when they are the ends of an edge. */
  const edge = useMemo<[number, number] | null>(() => {
    if (!mesh || selection.vertices.length !== 2) return null;
    const [a, b] = selection.vertices as [number, number];
    return sharesEdge(mesh, a, b) ? [a, b] : null;
  }, [mesh, selection.vertices]);

  const split = useCallback(() => {
    if (!mesh || busy || !edge) return;
    const result = splitEdge(mesh, edge[0], edge[1]);
    commit(result.mesh, { places: [result.mesh.positions[result.vertex]!], facePlace: null });
  }, [busy, commit, edge, mesh]);

  const join = useCallback(() => {
    if (!mesh || busy || !edge) return;
    const [a, b] = edge;
    try {
      // The two corners become one in the middle between them: that is the place to select afterwards.
      const pa = mesh.positions[a]!;
      const pb = mesh.positions[b]!;
      commit(collapseEdge(mesh, a, b), { places: [[(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2]], facePlace: null });
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error));
    }
  }, [busy, commit, edge, mesh, notify]);

  const pullOut = useCallback(
    (distanceMm: number, scale: number) => {
      if (!mesh || busy || selection.face === null || !solid) return;
      const faceLength = solid.faces[selection.face]?.vertices.length ?? 0;
      try {
        const next = extrudeFace(mesh, selection.face, distanceMm, scale);
        // The new top face has the last corners: select them, so the next drag moves the whole top.
        const first = next.positions.length - faceLength;
        commit(next, { places: Array.from({ length: faceLength }, (_, k) => next.positions[first + k]!), facePlace: null });
      } catch (error) {
        notify(error instanceof Error ? error.message : String(error));
      }
    },
    [busy, commit, mesh, notify, selection.face, solid],
  );

  const removeFace = useCallback(() => {
    if (!mesh || busy || selection.face === null) return;
    try {
      commit(deleteFace(mesh, selection.face), NOTHING);
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error));
    }
  }, [busy, commit, mesh, notify, selection.face]);

  /** The selected face split into triangles around a new corner, pulled out by `heightMm` (negative: pushed in). The new corner is selected, ready to be moved. */
  const peak = useCallback(
    (heightMm: number) => {
      if (!mesh || busy || selection.face === null) return;
      try {
        const next = peakFace(mesh, selection.face, heightMm);
        commit(next, { places: [next.positions[next.positions.length - 1]!], facePlace: null });
      } catch (error) {
        notify(error instanceof Error ? error.message : String(error));
      }
    },
    [busy, commit, mesh, notify, selection.face],
  );

  const makeFace = useCallback(() => {
    if (!mesh || busy || selection.vertices.length < 3) return;
    try {
      const next = addFace(mesh, selection.vertices);
      commit(next, { places: selection.vertices.map((i) => next.positions[i]!), facePlace: null });
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error));
    }
  }, [busy, commit, mesh, notify, selection.vertices]);

  const removeCorners = useCallback(() => {
    if (!mesh || busy || selection.vertices.length === 0) return;
    try {
      commit(deleteVertices(mesh, selection.vertices), NOTHING);
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error));
    }
  }, [busy, commit, mesh, notify, selection.vertices]);

  /** Makes a whole model of a half one: mirrored across the side of the model (left or right) that has the most corners on one plane. */
  const mirrorToWhole = useCallback(() => {
    if (!mesh || busy || mesh.positions.length === 0) return;
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of mesh.positions) {
      lo = Math.min(lo, p[0]);
      hi = Math.max(hi, p[0]);
    }
    const tolerance = Math.max(0.01, (hi - lo) * 1e-3);
    const onLo = mesh.positions.filter((p) => Math.abs(p[0] - lo) <= tolerance).length;
    const onHi = mesh.positions.filter((p) => Math.abs(p[0] - hi) <= tolerance).length;
    try {
      commit(mirrorHalf(mesh, 'x', onLo > onHi ? lo : hi, tolerance), NOTHING);
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error));
    }
  }, [busy, commit, mesh, notify]);

  const undo = useCallback(() => {
    const last = history.past[history.past.length - 1];
    if (busy || !last) return;
    dispatch({ type: 'RESTORE_SOURCE', source: last.source, size: last.size });
    setHistory({ past: history.past.slice(0, -1), future: [{ source: state.source, size: state.size }, ...history.future] });
    setChosen(NOTHING);
  }, [busy, dispatch, history, state.size, state.source]);

  const redo = useCallback(() => {
    const next = history.future[0];
    if (busy || !next) return;
    dispatch({ type: 'RESTORE_SOURCE', source: next.source, size: next.size });
    setHistory({ past: [...history.past, { source: state.source, size: state.size }].slice(-HISTORY_LIMIT), future: history.future.slice(1) });
    setChosen(NOTHING);
  }, [busy, dispatch, history, state.size, state.source]);

  // Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or Y) in the Edit view, unless a number is being typed.
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, redo, undo]);

  return {
    selection,
    select,
    symmetric,
    setSymmetric,
    boxMode,
    setBoxMode,
    symmetry,
    canSplit: edge !== null,
    canJoin: edge !== null,
    canScale: selection.vertices.length >= 2,
    canRotate: selection.vertices.length >= 2 && !symmetric,
    canPullOut: selection.face !== null,
    canPeak: selection.face !== null,
    canMakeFace: selection.vertices.length >= 3,
    canRemoveCorners: selection.vertices.length > 0,
    canRemoveFace: selection.face !== null && (mesh?.faces.length ?? 0) >= 2,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    move,
    nudge,
    scale,
    rotate,
    split,
    join,
    pullOut,
    removeFace,
    removeCorners,
    makeFace,
    peak,
    mirrorToWhole,
    undo,
    redo,
  };
}
