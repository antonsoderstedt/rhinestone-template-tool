import type { RawMesh, Solid, Vec3 } from '../types';
import { newell } from './build';
import { extrudeFaces } from './limbs';

/**
 * Editing a model by hand (the Pepakura-style editor): move corners, split and join edges, pull a face out, work symmetrically. Every function takes a mesh and
 * returns a new one (the input is never changed), is pure and deterministic, and keeps the mesh a valid input for the pattern engine: the studio builds the
 * solid again from the result.
 */

export type Axis = 'x' | 'y' | 'z';
const AXIS_INDEX: Record<Axis, 0 | 1 | 2> = { x: 0, y: 1, z: 2 };

/** The solid's corners and faces as a mesh again (ids of corners and faces are the same), so an edit can start from what the studio shows. */
export function meshOfSolid(solid: Pick<Solid, 'vertices' | 'faces'>): RawMesh {
  return { positions: solid.vertices.map((v) => [v[0], v[1], v[2]] as Vec3), faces: solid.faces.map((f) => f.vertices.slice()) };
}

const clonePositions = (mesh: RawMesh): Vec3[] => mesh.positions.map((p) => [p[0], p[1], p[2]] as Vec3);

/** The unit normal of a face of the mesh (outward when the face runs counter-clockwise seen from outside, as the solid's faces do). */
export function faceNormalOf(mesh: RawMesh, face: number): Vec3 {
  const n = newell(mesh.positions, mesh.faces[face]!);
  const l = Math.hypot(n[0], n[1], n[2]);
  return l > 0 ? [n[0] / l, n[1] / l, n[2] / l] : [0, 0, 1];
}

/** The middle of some corners. */
export function centreOfVertices(mesh: RawMesh, ids: readonly number[]): Vec3 {
  if (ids.length === 0) return [0, 0, 0];
  let x = 0;
  let y = 0;
  let z = 0;
  for (const id of ids) {
    x += mesh.positions[id]![0];
    y += mesh.positions[id]![1];
    z += mesh.positions[id]![2];
  }
  return [x / ids.length, y / ids.length, z / ids.length];
}

/** The corners moved by `delta`. Ids that do not exist are ignored. */
export function moveVertices(mesh: RawMesh, ids: Iterable<number>, delta: Vec3): RawMesh {
  const positions = clonePositions(mesh);
  for (const id of new Set(ids)) {
    const p = positions[id];
    if (p) positions[id] = [p[0] + delta[0], p[1] + delta[1], p[2] + delta[2]];
  }
  return { positions, faces: mesh.faces.map((f) => f.slice()) };
}

/**
 * The corner that mirrors each given corner across the plane `axis = at`: the corner at the mirrored place (within `tolerance`), or the corner itself when it lies on
 * the plane. A corner with no partner is left out of the map.
 */
export function mirrorPartners(mesh: RawMesh, ids: Iterable<number>, axis: Axis, at: number, tolerance: number): Map<number, number> {
  const k = AXIS_INDEX[axis];
  const partners = new Map<number, number>();
  for (const id of new Set(ids)) {
    const p = mesh.positions[id];
    if (!p) continue;
    if (Math.abs(p[k] - at) <= tolerance) {
      partners.set(id, id);
      continue;
    }
    const target = [p[0], p[1], p[2]];
    target[k] = 2 * at - p[k];
    let best = -1;
    let bestDistance = tolerance;
    mesh.positions.forEach((q, j) => {
      const d = Math.hypot(q[0] - target[0]!, q[1] - target[1]!, q[2] - target[2]!);
      if (d <= bestDistance) {
        bestDistance = d;
        best = j;
      }
    });
    if (best >= 0) partners.set(id, best);
  }
  return partners;
}

/**
 * The corners scaled by `factor` (0.05 to 20) about their own middle: the selection gets bigger or smaller where it is. In symmetric mode the mirror partners are
 * scaled too and the middle is taken over all of them, so it stays on the plane and the model stays symmetric. A non-number factor throws a RangeError.
 */
export function scaleVertices(mesh: RawMesh, ids: Iterable<number>, factor: number, symmetry: { axis: Axis; at: number; tolerance: number } | null = null): RawMesh {
  if (!Number.isFinite(factor)) throw new RangeError('The scale factor must be a finite number.');
  const f = Math.min(20, Math.max(0.05, factor));
  const set = new Set([...ids].filter((id) => mesh.positions[id] !== undefined));
  if (symmetry) for (const partner of mirrorPartners(mesh, set, symmetry.axis, symmetry.at, symmetry.tolerance).values()) set.add(partner);
  const middle = centreOfVertices(mesh, [...set]);
  const positions = clonePositions(mesh);
  for (const id of set) {
    const p = positions[id]!;
    positions[id] = [middle[0] + (p[0] - middle[0]) * f, middle[1] + (p[1] - middle[1]) * f, middle[2] + (p[2] - middle[2]) * f];
  }
  return { positions, faces: mesh.faces.map((face) => face.slice()) };
}

/**
 * The corners turned `degrees` about the axis through their own middle (counter-clockwise seen from the positive end of the axis). Ids that do not exist are
 * ignored. A non-number angle throws a RangeError.
 */
export function rotateVertices(mesh: RawMesh, ids: Iterable<number>, axis: Axis, degrees: number): RawMesh {
  if (!Number.isFinite(degrees)) throw new RangeError('The angle must be a finite number.');
  const set = [...new Set(ids)].filter((id) => mesh.positions[id] !== undefined);
  const middle = centreOfVertices(mesh, set);
  const a = (degrees * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const k = AXIS_INDEX[axis];
  const i = ((k + 1) % 3) as 0 | 1 | 2;
  const j = ((k + 2) % 3) as 0 | 1 | 2;
  const positions = clonePositions(mesh);
  for (const id of set) {
    const p = positions[id]!;
    const u = p[i] - middle[i];
    const v = p[j] - middle[j];
    const q: [number, number, number] = [p[0], p[1], p[2]];
    q[i] = middle[i] + u * c - v * s;
    q[j] = middle[j] + u * s + v * c;
    positions[id] = q;
  }
  return { positions, faces: mesh.faces.map((face) => face.slice()) };
}

/**
 * Moves corners and, in symmetric mode, their mirror partners the opposite way: what is done on one side is done on the other. A corner on the plane only slides
 * along it (it cannot leave the plane, so the model stays symmetric).
 */
export function moveVerticesSymmetric(mesh: RawMesh, ids: Iterable<number>, delta: Vec3, symmetry: { axis: Axis; at: number; tolerance: number } | null): RawMesh {
  if (!symmetry) return moveVertices(mesh, ids, delta);
  const k = AXIS_INDEX[symmetry.axis];
  const selected = new Set(ids);
  const partners = mirrorPartners(mesh, selected, symmetry.axis, symmetry.at, symmetry.tolerance);
  const positions = clonePositions(mesh);
  const apply = (id: number, d: Vec3) => {
    const p = positions[id];
    if (p) positions[id] = [p[0] + d[0], p[1] + d[1], p[2] + d[2]];
  };
  const mirroredParts = [delta[0], delta[1], delta[2]];
  mirroredParts[k] = -delta[k];
  const mirrored = mirroredParts as unknown as Vec3;
  const flatParts = [delta[0], delta[1], delta[2]];
  flatParts[k] = 0;
  const flat = flatParts as unknown as Vec3;
  const moved = new Set<number>();
  for (const id of selected) {
    const partner = partners.get(id);
    if (partner === id) {
      apply(id, flat);
      moved.add(id);
      continue;
    }
    apply(id, delta);
    moved.add(id);
    if (partner !== undefined && !selected.has(partner) && !moved.has(partner)) {
      apply(partner, mirrored);
      moved.add(partner);
    }
  }
  return { positions, faces: mesh.faces.map((f) => f.slice()) };
}

/** Whether two corners are the ends of an edge of some face. */
export function sharesEdge(mesh: RawMesh, a: number, b: number): boolean {
  return mesh.faces.some((f) => f.some((v, k) => (v === a && f[(k + 1) % f.length] === b) || (v === b && f[(k + 1) % f.length] === a)));
}

/**
 * A new corner on the edge between `a` and `b` (at `t` of the way from a to b, half by default). Every face along the edge gets the corner in its outline, so the
 * model stays closed: a cube's edge becomes two edges and the two squares next to it get five corners. Move the new corner to make a bend.
 */
export function splitEdge(mesh: RawMesh, a: number, b: number, t = 0.5): { mesh: RawMesh; vertex: number } {
  if (!sharesEdge(mesh, a, b)) throw new RangeError(`Corners ${a} and ${b} are not joined by an edge.`);
  if (!Number.isFinite(t)) throw new RangeError('The place on the edge must be a finite number.');
  const pa = mesh.positions[a]!;
  const pb = mesh.positions[b]!;
  const at = Math.min(0.95, Math.max(0.05, t));
  const vertex = mesh.positions.length;
  const positions = clonePositions(mesh);
  positions.push([pa[0] + (pb[0] - pa[0]) * at, pa[1] + (pb[1] - pa[1]) * at, pa[2] + (pb[2] - pa[2]) * at]);
  const faces = mesh.faces.map((f) => {
    const out: number[] = [];
    f.forEach((v, k) => {
      out.push(v);
      const w = f[(k + 1) % f.length]!;
      if (v === a && w === b) out.push(vertex);
      else if (v === b && w === a) out.push(vertex);
    });
    return out;
  });
  return { mesh: { positions, faces }, vertex };
}

/**
 * Joins two corners that share an edge into one, in the middle between them. The faces that had both corners lose one (a triangle on the edge disappears), the
 * rest follow the new corner. This is how detail is taken away by hand.
 */
export function collapseEdge(mesh: RawMesh, a: number, b: number): RawMesh {
  if (a === b || !sharesEdge(mesh, a, b)) throw new RangeError(`Corners ${a} and ${b} are not joined by an edge.`);
  const pa = mesh.positions[a]!;
  const pb = mesh.positions[b]!;
  const positions = clonePositions(mesh);
  positions[a] = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2];
  const faces: number[][] = [];
  for (const f of mesh.faces) {
    const mapped: number[] = [];
    for (const v of f) {
      const m = v === b ? a : v;
      if (mapped.length === 0 || mapped[mapped.length - 1] !== m) mapped.push(m);
    }
    while (mapped.length > 1 && mapped[0] === mapped[mapped.length - 1]) mapped.pop();
    if (new Set(mapped).size >= 3) faces.push(mapped);
  }
  return dropUnusedVertices({ positions, faces });
}

/** The same mesh without the corners no face uses (the other corners are numbered again, in the same order). */
export function dropUnusedVertices(mesh: RawMesh): RawMesh {
  const used = new Set<number>();
  for (const f of mesh.faces) for (const v of f) used.add(v);
  const map = new Map<number, number>();
  const positions: Vec3[] = [];
  mesh.positions.forEach((p, i) => {
    if (used.has(i)) {
      map.set(i, positions.length);
      positions.push([p[0], p[1], p[2]]);
    }
  });
  return { positions, faces: mesh.faces.map((f) => f.map((v) => map.get(v)!)) };
}

/**
 * Pulls a face out along its normal by `distance` millimetres (a negative distance pushes it in, like a dent). The face is replaced by a ring of walls and a
 * new face on top, which can be smaller or bigger: `scale` is the size of the top compared with the face.
 */
export function extrudeFace(mesh: RawMesh, face: number, distance: number, scale = 1): RawMesh {
  if (!Number.isInteger(face) || face < 0 || face >= mesh.faces.length) throw new RangeError(`Face ${face} does not exist.`);
  if (!(Math.abs(distance) > 1e-9)) throw new RangeError('The distance must not be 0.');
  const n = faceNormalOf(mesh, face);
  return extrudeFaces(mesh, [{ face, steps: [{ by: [n[0] * distance, n[1] * distance, n[2] * distance], scale }] }]);
}

/**
 * The corners at the given places. The studio builds the solid again after every edit, and that can number the corners differently (it merges flat faces and
 * drops corners that no face uses), so a selection is kept as places, not numbers, and found again here: for each place the nearest corner within `tolerance`.
 * A place with no corner near it is left out, and a corner is only named once.
 */
export function verticesNear(vertices: readonly Vec3[], places: readonly Vec3[], tolerance: number): number[] {
  const found: number[] = [];
  for (const place of places) {
    let best = -1;
    let bestDistance = tolerance;
    vertices.forEach((v, i) => {
      const d = Math.hypot(v[0] - place[0], v[1] - place[1], v[2] - place[2]);
      if (d <= bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    if (best >= 0 && !found.includes(best)) found.push(best);
  }
  return found;
}

/** The middle of the corners of a face. */
export function faceCentre(vertices: readonly Vec3[], face: readonly number[]): Vec3 {
  return centreOfVertices({ positions: vertices as Vec3[], faces: [] }, face);
}

/** The face whose middle is at `place` (within `tolerance`), or null. */
export function faceNear(vertices: readonly Vec3[], faces: readonly { vertices: readonly number[] }[], place: Vec3, tolerance: number): number | null {
  let best: number | null = null;
  let bestDistance = tolerance;
  faces.forEach((f, i) => {
    const c = faceCentre(vertices, f.vertices);
    const d = Math.hypot(c[0] - place[0], c[1] - place[1], c[2] - place[2]);
    if (d <= bestDistance) {
      bestDistance = d;
      best = i;
    }
  });
  return best;
}

/**
 * The mesh without one face: the model gets an opening where the face was (the pattern then shows an open model). Corners no face uses any more are dropped. The
 * last face of a model cannot be removed. A face that does not exist throws a RangeError.
 */
export function deleteFace(mesh: RawMesh, face: number): RawMesh {
  if (!Number.isInteger(face) || face < 0 || face >= mesh.faces.length) throw new RangeError(`Face ${face} does not exist.`);
  if (mesh.faces.length < 2) throw new RangeError('The last face of a model cannot be deleted.');
  return dropUnusedVertices({ positions: mesh.positions, faces: mesh.faces.filter((_, i) => i !== face).map((f) => f.slice()) });
}

/**
 * Turns a half model into a whole one: a mirrored copy of every face is added across the plane `axis = at`, with the corners on the plane (within `tolerance`) shared
 * between the two halves and set exactly on the plane. The copy's faces run the other way round, so the outside stays outside. Throws a RangeError when no corner
 * lies on the plane (there would be nothing to join the halves with) or when a non-number is given.
 */
export function mirrorHalf(mesh: RawMesh, axis: Axis, at: number, tolerance: number): RawMesh {
  if (!Number.isFinite(at) || !Number.isFinite(tolerance)) throw new RangeError('The mirror plane must be given as numbers.');
  const k = AXIS_INDEX[axis];
  const positions = clonePositions(mesh);
  const mirrorOf = new Map<number, number>();
  let onPlane = 0;
  positions.forEach((p, i) => {
    if (Math.abs(p[k] - at) <= tolerance) {
      const flat: [number, number, number] = [p[0], p[1], p[2]];
      flat[k] = at;
      positions[i] = flat;
      mirrorOf.set(i, i);
      onPlane += 1;
    }
  });
  if (onPlane === 0) throw new RangeError('No corner lies on the mirror plane, so the two halves would not be joined.');
  const count = positions.length;
  for (let i = 0; i < count; i += 1) {
    if (mirrorOf.has(i)) continue;
    const p = positions[i]!;
    const q: [number, number, number] = [p[0], p[1], p[2]];
    q[k] = 2 * at - p[k];
    mirrorOf.set(i, positions.length);
    positions.push(q);
  }
  const faces = mesh.faces.map((f) => f.slice());
  for (const f of mesh.faces) faces.push(f.map((v) => mirrorOf.get(v)!).reverse());
  return { positions, faces };
}

/**
 * The mesh without some corners and without every face that uses one of them (the model gets an opening there). Corners no face uses any more are dropped. Ids that do
 * not exist are ignored as long as at least one given id does exist. Throws a RangeError when none of the given ids exists, or when nothing would be left of the
 * model.
 */
export function deleteVertices(mesh: RawMesh, ids: Iterable<number>): RawMesh {
  const gone = new Set([...ids].filter((id) => Number.isInteger(id) && id >= 0 && id < mesh.positions.length));
  if (gone.size === 0) throw new RangeError('No such corner to delete.');
  const faces = mesh.faces.filter((f) => !f.some((v) => gone.has(v))).map((f) => f.slice());
  if (faces.length === 0) throw new RangeError('That would delete the whole model.');
  return dropUnusedVertices({ positions: mesh.positions, faces });
}

/**
 * The edge of a face that a point on the face is nearest to, as its two corners, when the point is within `tolerance` of the edge; otherwise null. This is how a click
 * on the edge of a face picks that edge: the studio never draws edges as things to click, it asks which edge of the clicked face the click was at.
 */
export function nearestEdge(vertices: readonly Vec3[], face: readonly number[], point: Vec3, tolerance: number): [number, number] | null {
  let best: [number, number] | null = null;
  let bestDistance = tolerance;
  face.forEach((a, k) => {
    const b = face[(k + 1) % face.length]!;
    const p = vertices[a];
    const q = vertices[b];
    if (!p || !q) return;
    const d: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const len2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((point[0] - p[0]) * d[0] + (point[1] - p[1]) * d[1] + (point[2] - p[2]) * d[2]) / len2)) : 0;
    const distance = Math.hypot(p[0] + d[0] * t - point[0], p[1] + d[1] * t - point[1], p[2] + d[2] * t - point[2]);
    if (distance <= bestDistance) {
      bestDistance = distance;
      best = [a, b];
    }
  });
  return best;
}

/** The numbers of the points that lie inside the rectangle between two corners (given in any order), edges included. Used for box select on the screen's points. */
export function screenPointsInRect(points: readonly (readonly [number, number])[], a: readonly [number, number], b: readonly [number, number]): number[] {
  const x0 = Math.min(a[0], b[0]);
  const x1 = Math.max(a[0], b[0]);
  const y0 = Math.min(a[1], b[1]);
  const y1 = Math.max(a[1], b[1]);
  const found: number[] = [];
  points.forEach((p, i) => {
    if (Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1) found.push(i);
  });
  return found;
}

/**
 * A new face between three or more corners (for example to close an opening made by deleting a face). The corners are put in order around their middle, and the face
 * is turned the way that fits the faces it meets: an edge that already belongs to a face is walked the other way, as the studio expects of two faces sharing an edge.
 * With no such edge the face is counter-clockwise seen along the normal found from the corners. Throws a RangeError for fewer than three different existing corners,
 * for corners on a line, and for a face that already exists.
 */
export function addFace(mesh: RawMesh, ids: Iterable<number>): RawMesh {
  const unique = [...new Set(ids)];
  if (unique.some((id) => !Number.isInteger(id) || id < 0 || id >= mesh.positions.length)) throw new RangeError('One of the corners does not exist.');
  if (unique.length < 3) throw new RangeError('A face needs at least three different corners.');
  const P = unique.map((id) => mesh.positions[id]!);
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
  // The plane: from the first corner, the corner farthest from it, and then the corner farthest from the line between them.
  const a = P[0]!;
  let bi = 1;
  for (let i = 1; i < P.length; i += 1) if (len(sub(P[i]!, a)) > len(sub(P[bi]!, a))) bi = i;
  const ab = sub(P[bi]!, a);
  let normal: Vec3 = [0, 0, 0];
  for (const q of P) {
    const n = cross(ab, sub(q, a));
    if (len(n) > len(normal)) normal = n;
  }
  const nl = len(normal);
  if (!(nl > 1e-9 * Math.max(1, len(ab) * len(ab)))) throw new RangeError('The corners lie on a line, so they cannot make a face.');
  const n: Vec3 = [normal[0] / nl, normal[1] / nl, normal[2] / nl];
  const u = ((): Vec3 => {
    const l = len(ab);
    return [ab[0] / l, ab[1] / l, ab[2] / l];
  })();
  const w = cross(n, u);
  const middle = centreOfVertices(mesh, unique);
  const ordered = unique
    .map((id, i) => {
      const d = sub(P[i]!, middle);
      return { id, angle: Math.atan2(d[0] * w[0] + d[1] * w[1] + d[2] * w[2], d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) };
    })
    .sort((x, y) => x.angle - y.angle || x.id - y.id)
    .map((o) => o.id);
  const key = (f: readonly number[]) => [...f].sort((x, y) => x - y).join(',');
  const wanted = key(ordered);
  if (mesh.faces.some((f) => key(f) === wanted)) throw new RangeError('A face already exists between these corners.');
  // Edges the faces already have, as "from,to"; ours must use the opposite direction.
  const directed = new Set<string>();
  for (const f of mesh.faces) f.forEach((v, k) => directed.add(`${v},${f[(k + 1) % f.length]!}`));
  let same = 0;
  let opposite = 0;
  ordered.forEach((v, k) => {
    const next = ordered[(k + 1) % ordered.length]!;
    if (directed.has(`${v},${next}`)) same += 1;
    if (directed.has(`${next},${v}`)) opposite += 1;
  });
  const face = same > opposite ? ordered.slice().reverse() : ordered;
  return { positions: clonePositions(mesh), faces: [...mesh.faces.map((f) => f.slice()), face] };
}

/**
 * Splits a face into triangles around a new corner in its middle and moves that corner `height` millimetres along the face's normal (negative: into the model), so the
 * face becomes a peak or a dent. The new corner is the last one. The height must not be 0: the studio merges flat faces, so a split that stays flat would be undone.
 * Throws a RangeError for a face that does not exist, a height that is 0 or not a number, and a face that is not convex (a fan from the middle would then overlap
 * itself).
 */
export function peakFace(mesh: RawMesh, face: number, height: number): RawMesh {
  if (!Number.isInteger(face) || face < 0 || face >= mesh.faces.length) throw new RangeError(`Face ${face} does not exist.`);
  if (!Number.isFinite(height) || !(Math.abs(height) > 1e-9)) throw new RangeError('The height must be a number other than 0.');
  const corners = mesh.faces[face]!;
  const middle = centreOfVertices(mesh, corners);
  const n = faceNormalOf(mesh, face);
  // Convex: every turn along the outline goes the same way as the face's normal (a corner that turns the other way makes a dent the fan would cross).
  const convex = corners.every((v, k) => {
    const a = mesh.positions[corners[(k + corners.length - 1) % corners.length]!]!;
    const b = mesh.positions[v]!;
    const c = mesh.positions[corners[(k + 1) % corners.length]!]!;
    const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const bc: Vec3 = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
    const turn = ab[1] * bc[2] - ab[2] * bc[1];
    const turnY = ab[2] * bc[0] - ab[0] * bc[2];
    const turnZ = ab[0] * bc[1] - ab[1] * bc[0];
    return turn * n[0] + turnY * n[1] + turnZ * n[2] >= -1e-9;
  });
  if (!convex) throw new RangeError('This face is not convex, so it cannot be raised to a peak. Split it into convex faces first.');
  const positions = clonePositions(mesh);
  const top = positions.length;
  positions.push([middle[0] + n[0] * height, middle[1] + n[1] * height, middle[2] + n[2] * height]);
  const faces = mesh.faces.filter((_, i) => i !== face).map((f) => f.slice());
  corners.forEach((v, k) => faces.push([v, corners[(k + 1) % corners.length]!, top]));
  return { positions, faces };
}
