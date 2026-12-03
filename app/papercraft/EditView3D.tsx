'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { centreOfVertices, meshOfSolid, moveVerticesSymmetric, nearestEdge, screenPointsInRect, type Solid, type Vec3 } from '@/src/lib/papercraft-engine';
import { isWebglAvailable } from '../htv/webglSupport';
import { useT } from '../lib/i18n';
import { axisParameter, modelToScene, planeMove, rayPlaneHit, viewPlane, type V3 } from './partsDrag';

/** A corner is moved in whole steps of this many millimetres when a handle is dragged (the number fields in the toolbar are finer). */
export const EDIT_GRID_MM = 1;
const AXIS_COLOURS = { x: '#ef4444', y: '#22c55e', z: '#3b82f6' } as const;
const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] } as const satisfies Record<string, V3>;

export interface EditSymmetry {
  axis: 'x';
  at: number;
  tolerance: number;
}

interface Props {
  solid: Solid;
  /** The selected corners, and the selected face if a face was clicked (its corners are the selection). */
  selected: readonly number[];
  face: number | null;
  symmetry: EditSymmetry | null;
  /** A click: the corners and the face now selected. */
  onSelect: (vertices: number[], face: number | null) => void;
  /** A handle was dragged: the selection moves by this much (millimetres, in the model). */
  onMove: (delta: Vec3) => void;
  /** Box select is on: dragging on the picture draws a rectangle and selects the corners inside it (Shift adds to the selection) instead of turning the view. */
  boxMode?: boolean;
}

function boundsOf(solid: Solid): { centre: V3; radius: number } {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const v of solid.vertices) for (let k = 0; k < 3; k++) {
    lo[k] = Math.min(lo[k]!, v[k]!);
    hi[k] = Math.max(hi[k]!, v[k]!);
  }
  if (lo[0]! > hi[0]!) return { centre: [0, 0, 0], radius: 50 };
  return { centre: [(lo[0]! + hi[0]!) / 2, (lo[1]! + hi[1]!) / 2, (lo[2]! + hi[2]!) / 2], radius: Math.max(10, Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) / 2) };
}

function Scene({ solid, selected, face, symmetry, onSelect, onMove, onDragEnd, boxMode = false, onBoxRect }: Props & { onDragEnd: () => void; onBoxRect: (rect: { x0: number; y0: number; x1: number; y1: number } | null) => void }) {
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  const orbit = useCallback((on: boolean) => {
    const c = get().controls as { enabled: boolean } | null;
    if (c) c.enabled = on;
  }, [get]);
  // The view starts where the model is and stays put when the model is changed.
  const [initial] = useState(() => boundsOf(solid));
  const [preview, setPreview] = useState<Vec3 | null>(null);

  const base = useMemo(() => meshOfSolid(solid), [solid]);
  const shown = useMemo(() => (preview ? moveVerticesSymmetric(base, selected, preview, symmetry) : base), [base, preview, selected, symmetry]);

  const built = useMemo(() => {
    const faces = shown.faces.map((f) => {
      const tri: number[] = [];
      for (let k = 1; k + 1 < f.length; k++) tri.push(...shown.positions[f[0]!]!, ...shown.positions[f[k]!]!, ...shown.positions[f[k + 1]!]!);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
      g.computeVertexNormals();
      return g;
    });
    const lines: number[] = [];
    for (const f of shown.faces) f.forEach((v, k) => lines.push(...shown.positions[v]!, ...shown.positions[f[(k + 1) % f.length]!]!));
    const edges = new THREE.BufferGeometry();
    edges.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    return { faces, edges };
  }, [shown]);
  useEffect(() => () => { built.faces.forEach((g) => g.dispose()); built.edges.dispose(); }, [built]);
  useEffect(() => invalidate(), [built, selected, face, invalidate]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const centre = useMemo(() => centreOfVertices(shown, selected), [shown, selected]);

  /** Dragging an arrow: the selected corners follow the pointer along that axis. */
  const beginAxis = (event: ThreeEvent<PointerEvent>, axis: 'x' | 'y' | 'z') => {
    event.stopPropagation();
    if (selected.length === 0) return;
    const origin = centreOfVertices(base, selected);
    const point = modelToScene(origin);
    const direction = modelToScene(AXES[axis]);
    const o = event.ray.origin;
    const d = event.ray.direction;
    const start = axisParameter([o.x, o.y, o.z], [d.x, d.y, d.z], point, direction);
    if (start === null) return;
    orbit(false);

    const raycaster = new THREE.Raycaster();
    const move = (e: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), camera);
      const r = raycaster.ray;
      const now = axisParameter([r.origin.x, r.origin.y, r.origin.z], [r.direction.x, r.direction.y, r.direction.z], point, direction);
      if (now === null) return;
      const amount = Math.round((now - start) / EDIT_GRID_MM) * EDIT_GRID_MM;
      setPreview(amount === 0 ? null : (AXES[axis].map((c) => c * amount) as unknown as Vec3));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setPreview((p) => {
        // A click that did not move is nothing.
        if (p) onMove(p);
        return null;
      });
      onDragEnd();
      orbit(true);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  // Dragging the white square at the middle of the selection moves it in any direction the picture shows (the plane facing the camera), in whole millimetres.
  const beginPlane = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    if (selected.length === 0) return;
    const middle = centreOfVertices(base, selected);
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    const plane = viewPlane(modelToScene([middle[0] - initial.centre[0], middle[1] - initial.centre[1], middle[2] - initial.centre[2]]), [direction.x, direction.y, direction.z]);
    if (!plane) return;
    const o = event.ray.origin;
    const d = event.ray.direction;
    const start = rayPlaneHit([o.x, o.y, o.z], [d.x, d.y, d.z], plane);
    if (!start) return;
    orbit(false);

    const raycaster = new THREE.Raycaster();
    const move = (e: PointerEvent) => {
      const rect = gl.domElement.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1), camera);
      const r = raycaster.ray;
      const now = rayPlaneHit([r.origin.x, r.origin.y, r.origin.z], [r.direction.x, r.direction.y, r.direction.z], plane);
      if (!now) return;
      const amount = planeMove(start, now, EDIT_GRID_MM);
      setPreview(amount[0] === 0 && amount[1] === 0 && amount[2] === 0 ? null : amount);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      setPreview((p) => {
        if (p) onMove(p);
        return null;
      });
      onDragEnd();
      orbit(true);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  // Box select: while it is on the view does not turn; a drag draws a rectangle and the corners inside it (as they appear on the screen) become the selection.
  useEffect(() => {
    if (!boxMode) return;
    orbit(false);
    const el = gl.domElement;
    // The listeners of a drag that is going on, so they are removed too if the mode is switched off or the view goes away in the middle of it.
    let endDrag: (() => void) | null = null;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      endDrag?.();
      const box = el.getBoundingClientRect();
      const x0 = e.clientX - box.left;
      const y0 = e.clientY - box.top;
      const add = e.shiftKey;
      const move = (m: PointerEvent) => onBoxRect({ x0, y0, x1: m.clientX - box.left, y1: m.clientY - box.top });
      const stop = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', stop);
        endDrag = null;
        onBoxRect(null);
      };
      endDrag = stop;
      const up = (m: PointerEvent) => {
        stop();
        const x1 = m.clientX - box.left;
        const y1 = m.clientY - box.top;
        if (Math.hypot(x1 - x0, y1 - y0) < 4) return; // a click: the ordinary picking handles it
        camera.updateMatrixWorld();
        const c = initial.centre;
        const points = solid.vertices.map((v) => {
          const [sx, sy, sz] = modelToScene([v[0] - c[0], v[1] - c[1], v[2] - c[2]]);
          const p = new THREE.Vector3(sx, sy, sz).project(camera);
          return [((p.x + 1) / 2) * box.width, ((1 - p.y) / 2) * box.height] as const;
        });
        const inside = screenPointsInRect(points, [x0, y0], [x1, y1]);
        onSelect(add ? [...new Set([...selected, ...inside])] : inside, null);
        onDragEnd();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', stop);
    };
    el.addEventListener('pointerdown', down);
    return () => {
      el.removeEventListener('pointerdown', down);
      endDrag?.();
      orbit(true);
    };
  }, [boxMode, camera, gl, initial.centre, onBoxRect, onDragEnd, onSelect, orbit, selected, solid.vertices]);

  const distance = initial.radius * 4.2;
  const dot = Math.max(0.6, initial.radius * 0.022);
  const arm = initial.radius * 0.45;
  return (
    <>
      <PerspectiveCamera makeDefault fov={40} near={initial.radius / 50} far={initial.radius * 80} position={[distance * 0.7, distance * 0.55, distance * 0.8]} />
      <ambientLight intensity={0.75} />
      <directionalLight position={[initial.radius * 2, initial.radius * 3, initial.radius * 2]} intensity={1.6} />
      <directionalLight position={[-initial.radius * 2, -initial.radius, -initial.radius * 2]} intensity={0.5} />
      {/* The model is z-up; three.js is y-up. */}
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <group position={[-initial.centre[0], -initial.centre[1], -initial.centre[2]]}>
          {built.faces.map((g, i) => {
            const picked = face === i;
            return (
              <mesh
                key={i}
                geometry={g}
                onClick={(e) => {
                  e.stopPropagation();
                  const face = solid.faces[i]!.vertices;
                  // A click at the edge of a face picks that edge (its two corners); a click further in picks the face.
                  const local = e.object.worldToLocal(e.point.clone());
                  const edge = nearestEdge(solid.vertices, face, [local.x, local.y, local.z], dot * 1.2);
                  if (edge) onSelect([edge[0], edge[1]], null);
                  else onSelect(face.slice(), i);
                }}
              >
                <meshStandardMaterial color={picked ? '#f2e2a0' : '#d9d3c4'} emissive={picked ? '#553300' : '#000000'} side={THREE.DoubleSide} flatShading polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
              </mesh>
            );
          })}
          <lineSegments geometry={built.edges}>
            <lineBasicMaterial color="#333333" />
          </lineSegments>
          {shown.positions.map((p, i) => {
            const on = selectedSet.has(i);
            return (
              <mesh
                key={`v${i}`}
                position={[p[0], p[1], p[2]]}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.shiftKey) onSelect(on ? selected.filter((v) => v !== i) : [...selected, i], null);
                  else onSelect([i], null);
                }}
              >
                <sphereGeometry args={[on ? dot * 1.5 : dot, 10, 8]} />
                <meshBasicMaterial color={on ? '#7c3aed' : '#1f2937'} />
              </mesh>
            );
          })}
          {selected.length > 0 && (
            <mesh position={[centre[0], centre[1], centre[2]]} onPointerDown={beginPlane} onClick={(e) => e.stopPropagation()}>
              <boxGeometry args={[dot * 2.6, dot * 2.6, dot * 2.6]} />
              <meshBasicMaterial color="#ffffff" depthTest={false} />
            </mesh>
          )}
          {selected.length > 0 && (['x', 'y', 'z'] as const).map((axis) => {
            const v = AXES[axis];
            const end: [number, number, number] = [centre[0] + v[0] * arm, centre[1] + v[1] * arm, centre[2] + v[2] * arm];
            const line = new Float32Array([centre[0], centre[1], centre[2], ...end]);
            return (
              <group key={`axis-${axis}`}>
                <lineSegments raycast={() => null}>
                  <bufferGeometry>
                    <bufferAttribute attach="attributes-position" args={[line, 3]} />
                  </bufferGeometry>
                  <lineBasicMaterial color={AXIS_COLOURS[axis]} depthTest={false} />
                </lineSegments>
                <mesh position={end} onPointerDown={(e) => beginAxis(e, axis)} onClick={(e) => e.stopPropagation()}>
                  <boxGeometry args={[dot * 3, dot * 3, dot * 3]} />
                  <meshBasicMaterial color={AXIS_COLOURS[axis]} depthTest={false} />
                </mesh>
              </group>
            );
          })}
        </group>
      </group>
      <OrbitControls makeDefault enableDamping={false} />
    </>
  );
}

/**
 * The model as it is, to change by hand: click a corner to select it (Shift adds more), click a face to select all its corners, and drag a coloured arrow to move
 * the selection along x, y or z. The toolbar next to it splits edges, joins corners, pulls faces out and works symmetrically.
 */
export default function EditView3D(props: Props) {
  const t = useT();
  // When a handle drag ended: a click that follows it on the background must not clear the selection.
  const dragEnded = useRef(0);
  const [boxRect, setBoxRect] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const markDragEnd = useCallback(() => { dragEnded.current = Date.now(); }, []);
  const webgl = useMemo(() => (typeof document === 'undefined' ? true : isWebglAvailable()), []);
  if (!webgl) {
    return <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[var(--studio-ink-secondary)]">{t('This browser cannot show 3D here. The pattern and the pages work as usual.')}</div>;
  }
  return (
    <div className="relative h-full w-full" aria-label={t('The model to edit, in 3D. Click a corner or a face to select it, drag a coloured arrow to move the selection along one axis or the white square to move it any way, drag the background to turn the view.')} role="img">
      <Canvas frameloop="demand" onPointerMissed={() => { if (Date.now() - dragEnded.current > 300) props.onSelect([], null); }} dpr={[1, 2]}>
        <Scene {...props} onDragEnd={markDragEnd} onBoxRect={setBoxRect} />
      </Canvas>
      {boxRect && <div className="pointer-events-none absolute border border-violet-400 bg-violet-400/15" style={{ left: Math.min(boxRect.x0, boxRect.x1), top: Math.min(boxRect.y0, boxRect.y1), width: Math.abs(boxRect.x1 - boxRect.x0), height: Math.abs(boxRect.y1 - boxRect.y0) }} />}
      <p className="pointer-events-none absolute left-2 top-2 max-w-[24rem] rounded-md bg-[var(--studio-surface)]/90 px-2 py-1 text-xs text-[var(--studio-ink-secondary)]">
        {t('Click a corner or a face to select it. Hold Shift to select more corners. Drag a coloured arrow to move the selection along one axis, or the white square to move it in any direction. Drag the background to turn the view.')}
      </p>
    </div>
  );
}
