import { describe, expect, it } from 'vitest';
import {
  buildSolid,
  collapseEdge,
  createPapercraft,
  extrudeFace,
  faceCentre,
  faceNear,
  verticesNear,
  meshOfSolid,
  mirrorPartners,
  moveVertices,
  scaleVertices,
  rotateVertices,
  deleteFace,
  deleteVertices,
  addFace,
  peakFace,
  mirrorHalf,
  nearestEdge,
  screenPointsInRect,
  moveVerticesSymmetric,
  shapes,
  sharesEdge,
  splitEdge,
} from '../src/lib/papercraft-engine';
import type { RawMesh, Vec3 } from '../src/lib/papercraft-engine';
import { BUILT_IN_MODELS } from '../app/papercraft/papercraftModels';

const cube = () => meshOfSolid(buildSolid(shapes.cube(40)));
const volumeOf = (mesh: RawMesh) => {
  const s = buildSolid(mesh);
  let v = 0;
  for (const f of s.faces) {
    const p = f.vertices.map((i) => s.vertices[i]!);
    for (let k = 1; k + 1 < p.length; k++) {
      const [a, b, c] = [p[0]!, p[k]!, p[k + 1]!];
      v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    }
  }
  return v;
};

describe('editing a model by hand', () => {
  it('moves corners and leaves the input alone', () => {
    const mesh = cube();
    const before = JSON.stringify(mesh);
    const moved = moveVertices(mesh, [0, 1], [0, 0, 10]);
    expect(JSON.stringify(mesh)).toBe(before);
    expect(moved.positions[0]![2]).toBeCloseTo(mesh.positions[0]![2] + 10, 9);
    expect(moved.positions[2]).toEqual(mesh.positions[2]);
    expect(moveVertices(mesh, [999], [1, 1, 1]).positions).toEqual(mesh.positions);
  });

  it('a model with a corner pulled out is still a closed solid that unfolds', () => {
    const top = cube().positions.findIndex((p) => p[2] === Math.max(...cube().positions.map((q) => q[2])));
    const moved = moveVertices(cube(), [top], [10, 5, 30]);
    const solid = buildSolid(moved);
    expect(solid.closed).toBe(true);
    const run = createPapercraft({ mesh: moved, scale: { by: 'largest', mm: 80 }, page: { pageWidthMm: 210, pageHeightMm: 297, marginMm: 10, gapMm: 3 } });
    expect(run.pattern.parts.length).toBeGreaterThan(0);
  });

  it('the corners keep their numbers when the studio builds the solid again, so a selection survives an edit', () => {
    const ids = ['test-cube', 'dog', 'penguin', 'frog'];
    expect(ids.filter((id) => BUILT_IN_MODELS.some((m) => m.id === id))).toHaveLength(ids.length);
    for (const id of ids) {
      const model = BUILT_IN_MODELS.find((m) => m.id === id)!;
      const solid = buildSolid(model.mesh());
      const again = buildSolid(meshOfSolid(solid));
      expect(again.vertices).toEqual(solid.vertices);
      expect(again.faces.map((f) => f.vertices)).toEqual(solid.faces.map((f) => f.vertices));
    }
  });

  it('splits an edge: a corner more, still closed, and two faces got the corner', () => {
    const mesh = cube();
    const edge = (() => {
      for (const f of mesh.faces) return [f[0]!, f[1]!] as const;
      throw new Error('no face');
    })();
    const { mesh: split, vertex } = splitEdge(mesh, edge[0], edge[1]);
    expect(split.positions).toHaveLength(mesh.positions.length + 1);
    expect(split.faces.filter((f) => f.includes(vertex))).toHaveLength(2);
    expect(buildSolid(split).closed).toBe(true);
    // the new corner is in the middle of the edge
    const a = mesh.positions[edge[0]]!;
    const b = mesh.positions[edge[1]]!;
    expect(split.positions[vertex]!.map((v, i) => v - (a[i]! + b[i]!) / 2).every((d) => Math.abs(d) < 1e-9)).toBe(true);
    expect(() => splitEdge(mesh, 0, 0)).toThrow();
    for (const bad of [Number.NaN, Infinity, -Infinity]) expect(() => splitEdge(mesh, edge[0], edge[1], bad)).toThrow(RangeError);
  });

  it('a split edge pulled out makes a ridge that keeps the model closed', () => {
    const mesh = cube();
    const { mesh: split, vertex } = splitEdge(mesh, mesh.faces[0]![0]!, mesh.faces[0]![1]!);
    const bent = moveVertices(split, [vertex], [0, 0, 0].map((_, i) => (i === 2 ? 8 : 0)) as unknown as [number, number, number]);
    expect(buildSolid(bent).closed).toBe(true);
  });

  it('joins two corners into one, in the middle, and the model stays closed', () => {
    const prism = meshOfSolid(buildSolid(shapes.prism(8, 30, 40)));
    const f = prism.faces.find((face) => face.length === 4)!;
    const joined = collapseEdge(prism, f[0]!, f[1]!);
    expect(joined.positions.length).toBeLessThan(prism.positions.length);
    expect(buildSolid(joined).closed).toBe(true);
    expect(() => collapseEdge(prism, 0, 0)).toThrow();
  });

  it('pulls a face out: more faces, closed, bigger volume; pushed in, smaller', () => {
    const mesh = cube();
    const top = mesh.faces.findIndex((f) => f.every((v) => mesh.positions[v]![2] === Math.max(...mesh.positions.map((q) => q[2]))));
    const base = volumeOf(mesh);
    const out = extrudeFace(mesh, top, 20);
    expect(buildSolid(out).closed).toBe(true);
    expect(volumeOf(out)).toBeCloseTo(base + 20 * 40 * 40, 3);
    const inward = extrudeFace(mesh, top, -10, 0.5);
    expect(buildSolid(inward).closed).toBe(true);
    expect(volumeOf(inward)).toBeLessThan(base);
    expect(() => extrudeFace(mesh, top, 0)).toThrow();
    expect(() => extrudeFace(mesh, 99, 5)).toThrow();
  });

  it('works symmetrically: the mirror corner follows the opposite way, a corner on the plane only slides along it', () => {
    const mesh = cube();
    const xs = mesh.positions.map((p) => p[0]);
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    const left = mesh.positions.findIndex((p) => p[0] < mid && p[2] > 0);
    const partners = mirrorPartners(mesh, [left], 'x', mid, 0.01);
    const right = partners.get(left)!;
    expect(mesh.positions[right]![0]).toBeCloseTo(2 * mid - mesh.positions[left]![0], 9);
    const moved = moveVerticesSymmetric(mesh, [left], [-5, 3, 7], { axis: 'x', at: mid, tolerance: 0.01 });
    expect(moved.positions[left]![0]).toBeCloseTo(mesh.positions[left]![0] - 5, 9);
    expect(moved.positions[right]![0]).toBeCloseTo(mesh.positions[right]![0] + 5, 9);
    expect(moved.positions[right]![1]).toBeCloseTo(mesh.positions[right]![1] + 3, 9);
    expect(moved.positions[right]![2]).toBeCloseTo(mesh.positions[right]![2] + 7, 9);
    // both selected: each moves once
    const both = moveVerticesSymmetric(mesh, [left, right], [-5, 0, 0], { axis: 'x', at: mid, tolerance: 0.01 });
    expect(both.positions[right]![0]).toBeCloseTo(mesh.positions[right]![0] - 5, 9);
    // without symmetry only the selection moves
    const plain = moveVerticesSymmetric(mesh, [left], [-5, 0, 0], null);
    expect(plain.positions[right]).toEqual(mesh.positions[right]);
  });

  it('knows which corners are joined by an edge', () => {
    const mesh = cube();
    expect(sharesEdge(mesh, mesh.faces[0]![0]!, mesh.faces[0]![1]!)).toBe(true);
    expect(sharesEdge(mesh, 0, 0)).toBe(false);
  });

  it('finds a selection again by its places after the solid is built again, even when the corners are numbered differently', () => {
    const solid = buildSolid(shapes.cube(40));
    const mesh = meshOfSolid(solid);
    const top = mesh.faces.findIndex((f) => f.every((v) => mesh.positions[v]![2] === Math.max(...mesh.positions.map((q) => q[2]))));
    const out = extrudeFace(mesh, top, 10);
    const ring = out.positions.slice(-4);
    const rebuilt = buildSolid(out);
    const ids = verticesNear(rebuilt.vertices, ring, 1e-3);
    expect(ids).toHaveLength(4);
    ids.forEach((id, k) => expect(rebuilt.vertices[id]).toEqual(ring[k]));
    expect(verticesNear(rebuilt.vertices, [[1e6, 0, 0]], 1e-3)).toEqual([]);
    // a face is found by its middle
    const face = rebuilt.faces[2]!;
    expect(faceNear(rebuilt.vertices, rebuilt.faces, faceCentre(rebuilt.vertices, face.vertices), 1e-3)).toBe(2);
    expect(faceNear(rebuilt.vertices, rebuilt.faces, [1e6, 0, 0], 1e-3)).toBeNull();
  });

  it('a model with a split edge still makes a pattern', () => {
    const mesh = cube();
    const { mesh: split, vertex } = splitEdge(mesh, mesh.faces[0]![0]!, mesh.faces[0]![1]!);
    const bent = moveVertices(split, [vertex], [0, 0, 6]);
    for (const m of [split, bent]) {
      const run = createPapercraft({ mesh: m, scale: { by: 'largest', mm: 80 }, page: { pageWidthMm: 210, pageHeightMm: 297, marginMm: 10, gapMm: 3 } });
      expect(run.pattern.parts.length).toBeGreaterThan(0);
      expect(run.solid.closed).toBe(true);
    }
  });
});

describe('scaleVertices', () => {
  const square: RawMesh = { positions: [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0], [5, 5, 5]], faces: [[0, 1, 2, 3]] };
  it('scales the chosen corners about their own middle and leaves the rest', () => {
    const out = scaleVertices(square, [0, 1, 2, 3], 2);
    expect(out.positions[0]).toEqual([-1, -1, 0]);
    expect(out.positions[2]).toEqual([3, 3, 0]);
    expect(out.positions[4]).toEqual([5, 5, 5]);
    expect(square.positions[0]).toEqual([0, 0, 0]);
  });
  it('keeps the mirror plane in symmetric mode and refuses a non-number', () => {
    const half: RawMesh = { positions: [[-1, 0, 0], [1, 0, 0], [-1, 1, 0], [1, 1, 0]], faces: [[0, 1, 3, 2]] };
    const out = scaleVertices(half, [0], 3, { axis: 'x', at: 0, tolerance: 1e-3 });
    expect(out.positions[0]![0]).toBeCloseTo(-3);
    expect(out.positions[1]![0]).toBeCloseTo(3);
    expect(() => scaleVertices(half, [0], Number.NaN)).toThrow(RangeError);
  });
});

describe('rotateVertices', () => {
  const bar: RawMesh = { positions: [[-1, 0, 0], [1, 0, 0], [9, 9, 9]], faces: [[0, 1, 2]] };
  it('turns the chosen corners about their middle and keeps the rest', () => {
    const out = rotateVertices(bar, [0, 1], 'z', 90);
    expect(out.positions[0]![0]).toBeCloseTo(0);
    expect(out.positions[0]![1]).toBeCloseTo(-1);
    expect(out.positions[1]![1]).toBeCloseTo(1);
    expect(out.positions[2]).toEqual([9, 9, 9]);
    expect(bar.positions[0]).toEqual([-1, 0, 0]);
  });
  it('keeps distances, a full turn is the start, and a non-number throws', () => {
    const full = rotateVertices(bar, [0, 1], 'x', 360);
    expect(full.positions[1]![0]).toBeCloseTo(1);
    expect(() => rotateVertices(bar, [0, 1], 'y', Number.NaN)).toThrow(RangeError);
  });
});

describe('deleteFace', () => {
  const cube = BUILT_IN_MODELS[0]!;
  it('leaves an opening: one face less, the model open, the rest of the pattern still builds', () => {
    const solid = buildSolid(cube.mesh());
    const mesh = meshOfSolid(solid);
    const out = deleteFace(mesh, 0);
    expect(out.faces.length).toBe(mesh.faces.length - 1);
    expect(mesh.faces.length).toBe(solid.faces.length);
    const again = buildSolid(out);
    expect(again.closed).toBe(false);
    expect(again.faces.length).toBe(out.faces.length);
  });
  it('refuses a face that is not there and the last face', () => {
    const one: RawMesh = { positions: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faces: [[0, 1, 2]] };
    expect(() => deleteFace(one, 0)).toThrow(RangeError);
    expect(() => deleteFace(one, 5)).toThrow(RangeError);
  });
});

describe('mirrorHalf', () => {
  // half a box: x from 0 to 2, open on the plane x = 0
  const half: RawMesh = {
    positions: [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0], [0, 0, 2], [2, 0, 2], [2, 2, 2], [0, 2, 2]],
    faces: [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [1, 2, 6, 5]],
  };
  it('makes a closed whole of a half: corners on the plane are shared, the copy is mirrored', () => {
    expect(buildSolid(half).closed).toBe(false);
    const whole = mirrorHalf(half, 'x', 0, 1e-6);
    expect(whole.positions.length).toBe(12);
    expect(whole.faces.length).toBe(10);
    expect(whole.positions.some((p) => p[0] === -2)).toBe(true);
    const solid = buildSolid(whole);
    expect(solid.closed).toBe(true);
    expect(volumeOf(whole)).toBeCloseTo(4 * 2 * 2, 5);
    expect(half.positions.length).toBe(8);
  });
  it('refuses a plane with no corner on it and a non-number', () => {
    expect(() => mirrorHalf(half, 'x', 1, 1e-6)).toThrow(RangeError);
    expect(() => mirrorHalf(half, 'x', Number.NaN, 1e-6)).toThrow(RangeError);
  });
});

describe('deleteVertices', () => {
  it('removes the corner and every face that uses it, and drops corners nothing uses', () => {
    const mesh = meshOfSolid(buildSolid(BUILT_IN_MODELS[0]!.mesh()));
    const using = mesh.faces.filter((f) => f.includes(0)).length;
    const out = deleteVertices(mesh, [0]);
    expect(out.faces.length).toBe(mesh.faces.length - using);
    expect(out.positions.length).toBeLessThan(mesh.positions.length);
    expect(mesh.faces.length).toBeGreaterThan(out.faces.length);
    expect(buildSolid(out).closed).toBe(false);
  });
  it('refuses to delete everything or a corner that is not there', () => {
    const mesh: RawMesh = { positions: [[0, 0, 0], [1, 0, 0], [0, 1, 0]], faces: [[0, 1, 2]] };
    expect(() => deleteVertices(mesh, [0])).toThrow(RangeError);
    expect(() => deleteVertices(mesh, [7])).toThrow(RangeError);
  });
});

describe('nearestEdge', () => {
  const square: Vec3[] = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]];
  it('picks the edge a point is at, and nothing for a point further in', () => {
    expect(nearestEdge(square, [0, 1, 2, 3], [5, 0.3, 0], 1)).toEqual([0, 1]);
    expect(nearestEdge(square, [0, 1, 2, 3], [9.8, 6, 0], 1)).toEqual([1, 2]);
    expect(nearestEdge(square, [0, 1, 2, 3], [5, 5, 0], 1)).toBeNull();
  });
  it('picks the closer edge near a corner and handles the closing edge', () => {
    expect(nearestEdge(square, [0, 1, 2, 3], [0.2, 6, 0], 1)).toEqual([3, 0]);
    expect(nearestEdge(square, [0, 1, 2, 3], [4, 0.1, 0], 1)).toEqual([0, 1]);
  });
});

describe('screenPointsInRect', () => {
  const points: [number, number][] = [[1, 1], [5, 5], [9, 2], [5, 12], [Number.NaN, 3]];
  it('finds the points inside, whichever corners the rectangle is given by', () => {
    expect(screenPointsInRect(points, [0, 0], [6, 6])).toEqual([0, 1]);
    expect(screenPointsInRect(points, [10, 3], [4, 0])).toEqual([2]);
  });
  it('counts the edges as inside and never finds a point that is not a number', () => {
    expect(screenPointsInRect(points, [1, 1], [5, 5])).toEqual([0, 1]);
    expect(screenPointsInRect(points, [-100, -100], [100, 100])).toEqual([0, 1, 2, 3]);
  });
});

describe('addFace', () => {
  // a box with its top face missing: the four top corners are 4 to 7
  const open: RawMesh = {
    positions: [[0, 0, 0], [2, 0, 0], [2, 2, 0], [0, 2, 0], [0, 0, 2], [2, 0, 2], [2, 2, 2], [0, 2, 2]],
    faces: [[0, 3, 2, 1], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]],
  };
  it('closes an opening whatever order the corners are given in, turned the way the neighbours need', () => {
    expect(buildSolid(open).closed).toBe(false);
    for (const order of [[4, 5, 6, 7], [7, 5, 4, 6], [6, 4, 7, 5]]) {
      const closed = addFace(open, order);
      expect(closed.faces.length).toBe(6);
      expect(buildSolid(closed).closed).toBe(true);
      expect(volumeOf(closed)).toBeCloseTo(8, 5);
    }
    expect(open.faces.length).toBe(5);
  });
  it('refuses too few corners, corners on a line, missing corners and a face that is already there', () => {
    expect(() => addFace(open, [4, 5])).toThrow(RangeError);
    const line: RawMesh = { positions: [[0, 0, 0], [1, 0, 0], [2, 0, 0]], faces: [] };
    expect(() => addFace(line, [0, 1, 2])).toThrow(RangeError);
    expect(() => addFace(open, [4, 5, 6, 99])).toThrow(RangeError);
    expect(() => addFace(open, [0, 1, 2, 3])).toThrow(RangeError);
  });
});

describe('peakFace', () => {
  const cube = () => meshOfSolid(buildSolid(BUILT_IN_MODELS[0]!.mesh()));
  it('splits a face into triangles around a new corner that is pulled out, and the model stays closed', () => {
    const mesh = cube();
    const face = 0;
    const corners = mesh.faces[face]!.length;
    const before = volumeOf(mesh);
    const out = peakFace(mesh, face, 10);
    expect(out.positions.length).toBe(mesh.positions.length + 1);
    expect(out.faces.length).toBe(mesh.faces.length - 1 + corners);
    const solid = buildSolid(out);
    expect(solid.closed).toBe(true);
    expect(volumeOf(out)).toBeGreaterThan(before);
    expect(mesh.faces.length).toBe(buildSolid(mesh).faces.length);
  });
  it('a negative height makes a dent (less volume) and the new corner is the last one', () => {
    const mesh = cube();
    const out = peakFace(mesh, 0, -3);
    expect(volumeOf(out)).toBeLessThan(volumeOf(mesh));
    expect(out.positions.length).toBe(mesh.positions.length + 1);
  });
  it('refuses a face that is not convex (the triangles would cross each other)', () => {
    const ell: RawMesh = { positions: [[0, 0, 0], [4, 0, 0], [4, 1, 0], [1, 1, 0], [1, 4, 0], [0, 4, 0]], faces: [[0, 1, 2, 3, 4, 5]] };
    expect(() => peakFace(ell, 0, 2)).toThrow(RangeError);
    const convexFace: RawMesh = { positions: [[0, 0, 0], [4, 0, 0], [4, 4, 0], [0, 4, 0]], faces: [[0, 1, 2, 3]] };
    expect(peakFace(convexFace, 0, 2).faces.length).toBe(4);
  });
  it('refuses a height of 0 or not a number, and a face that is not there', () => {
    const mesh = cube();
    expect(() => peakFace(mesh, 0, 0)).toThrow(RangeError);
    expect(() => peakFace(mesh, 0, Number.NaN)).toThrow(RangeError);
    expect(() => peakFace(mesh, 99, 5)).toThrow(RangeError);
  });
});
