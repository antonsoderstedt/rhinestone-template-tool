// Loaded only for the interactive relief. Vertices and stone mounts are in mm.
// The texture carries a single face. Orbit is limited to its visible hemisphere.
import * as T from 'three';
import { makeJeans3D } from '../../../studio2/jeans3D';
import { patternSurface } from '../../../studio2/patternSurface';
import { drapePoints, type TriangleSurface } from '../../../studio2/fabricSurface';
import { models, photographic } from '../../../studio2/wardrobe';
import { ground, photoFor } from './ground';
import type { Dot, Frame, View } from './framing';
import type { Materials, Renderer } from './materials';

function texture(source: HTMLCanvasElement) {
  const tex = new T.CanvasTexture(source);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Both materials read their UVs from the same flat coordinates. Reverse only
// the world X on the back. Flipping the texture as well would mirror lettering.
function project(geo: T.BufferGeometry, side: number, frame: Frame) {
  const p = geo.getAttribute('position');
  const uv = new T.BufferAttribute(new Float32Array(p.count * 2), 2);
  for (let i = 0; i < p.count; i++) {
    uv.setXY(i, 0.5 + (p.getX(i) * side - frame.x) / frame.w, 0.5 + (p.getY(i) + frame.y) / frame.h);
  }
  return geo.setAttribute('uv', uv);
}

// The photographed tops include cuffs and a folded hood outside the printable
// face. Use their alpha silhouette on a rounded torso with independent sleeve
// folds. The narrower printable face remains unchanged for the production check.
function photographedTop(box: Frame, side: number, hood: boolean) {
  const geo = new T.PlaneGeometry(box.w, box.h, 110, 100);
  const pos = geo.getAttribute('position');
  const bell = (x: number) => Math.exp(-x * x);
  const scale = Math.min(box.w, box.h);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / box.w, y = 0.5 - pos.getY(i) / box.h;
    const body = 0.115 * Math.sqrt(Math.max(0, 1 - (x / 0.255) ** 2));
    const arm = 0.07 * bell((Math.abs(x) - (hood ? 0.22 + y * 0.12 : 0.17 + y * 0.41)) / 0.083);
    const fold = 0.007 * Math.sin(73 * x - 4 * y) + 0.005 * Math.sin(53 * x + 8 * y);
    const collar = hood ? 0.092 * bell(x / 0.165) * bell((y - 0.17) / 0.095) : 0;
    pos.setXYZ(i, (pos.getX(i) + box.x) * side, pos.getY(i) - box.y, side * scale * (body + arm + fold + collar));
  }
  geo.computeVertexNormals();
  return geo;
}

function form({ cloth, box, print }: Materials, side: 1 | -1) {
  const g = print.garment;
  const [, kind, , , , , , style] = models[g.model];
  const { w, h } = ground(g);
  const sheet = photographic(g.model) && !photoFor(g);
  if (sheet && kind === 'jeans') return makeJeans3D({ width: w, height: h, flare: style === 'flare', color: g.tone });
  let geom: T.BufferGeometry;
  if (sheet || (g.photos?.[g.side]?.points.length ?? 0) > 2) geom = photographedTop(box, side, kind === 'hoodie');
  else {
    const panel = patternSurface(style, side, w, h);
    geom = new T.BufferGeometry();
    geom.setAttribute('position', new T.Float32BufferAttribute(panel.positions, 3));
    geom.setIndex(panel.indices);
    geom.computeVertexNormals();
  }
  const layer = new T.MeshStandardMaterial({
    map: texture(cloth), roughness: 0.86, side: T.DoubleSide, alphaTest: 0.1,
  });
  return new T.Group().add(new T.Mesh(project(geom, side, box), layer));
}

function facetedStone() {
  const vertices: number[] = [];
  function p(i: number, r: number, z: number) {
    return [Math.cos(i * Math.PI / 5) * r, Math.sin(i * Math.PI / 5) * r, z];
  }
  for (let i = 0; i < 10; i++) {
    const a = p(i, 0.5, 0), b = p(i + 1, 0.5, 0);
    const c = p(i + 0.5, 0.411, 0.15), d = p(i - 0.5, 0.411, 0.15);
    const e = p(i, 0.21, 0.27), f = p(i + 1, 0.21, 0.27);
    vertices.push(...a, ...b, ...c, ...d, ...a, ...c, ...d, ...c, ...e, ...e, ...c, ...f, ...e, ...f, 0, 0, 0.27);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

function crystals(group: T.Group, dots: Dot[], side: 1 | -1, panels: TriangleSurface[], misses: Set<number>) {
  if (!dots.length) return { missing: 0, depth: 0 };
  const hits = drapePoints(dots.map((p) => ({ x: p.x * side, y: -p.y })), panels, side);
  const facets = new T.InstancedMesh(facetedStone(), new T.MeshPhongMaterial({
    flatShading: true, specular: 0xffffff, shininess: 28, side: T.DoubleSide,
  }), dots.length);
  const rim = new T.InstancedMesh(new T.CircleGeometry(0.57, 12), new T.MeshBasicMaterial({
    color: '#1b1320', transparent: true, opacity: 0.45, depthWrite: false, side: T.DoubleSide,
  }), dots.length);
  const anchor = new T.Object3D(), up = new T.Vector3(0, 0, 1), normal = new T.Vector3();
  let count = 0, depth = 0;
  dots.forEach((p, i) => {
    const hit = hits[i];
    if (!hit || misses.has(i)) return;
    depth += hit.z;
    normal.set(hit.nx, hit.ny, hit.nz);
    anchor.position.set(p.x * side, -p.y, hit.z).addScaledVector(normal, p.d * 0.063);
    anchor.scale.setScalar(p.d);
    anchor.quaternion.setFromUnitVectors(up, normal);
    anchor.rotateZ(i * 2.39996);
    anchor.updateMatrix();
    rim.setMatrixAt(count, anchor.matrix);
    anchor.position.addScaledVector(normal, p.d * 0.046);
    anchor.updateMatrix();
    facets.setMatrixAt(count, anchor.matrix);
    facets.setColorAt(count++, new T.Color(p.color));
  });
  facets.count = rim.count = count;
  group.add(facets, rim);
  return { missing: dots.length - count, depth: depth / (count || 1) };
}

export function spatialView(m: Materials, failed: () => void): Renderer {
  const { box, print, foil } = m;
  const side = print.garment.side === 'front' ? 1 : -1;
  const output = new T.WebGLRenderer({ antialias: true, alpha: true });
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 12000);
  const canvas = output.domElement;
  canvas.addEventListener('webglcontextlost', failed);
  let fault = false;
  output.debug.onShaderError = () => { fault = true; };
  function dispose() {
    canvas.removeEventListener('webglcontextlost', failed);
    const released = new Set<T.Material>();
    scene.traverse((node) => {
      if (!(node instanceof T.Mesh)) return;
      node.geometry.dispose();
      if (node instanceof T.InstancedMesh) node.dispose();
      for (const material of [node.material].flat()) {
        if (released.has(material)) continue;
        released.add(material);
        for (const val of Object.values(material)) if (val instanceof T.Texture) val.dispose();
        material.dispose();
      }
    });
    output.dispose();
    if (!output.getContext().isContextLost()) output.forceContextLoss();
  }
  try {
    const body = form(m, side);
    scene.add(body);
    const panels: TriangleSurface[] = [];
    const vinyl = foil && new T.MeshStandardMaterial({
      map: texture(foil), roughness: 0.24, metalness: 0.26, alphaTest: 0.34, side: T.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    body.traverse((node) => {
      if (!(node instanceof T.Mesh) || node.userData.ignoreStones) return;
      panels.push({ positions: node.geometry.attributes.position.array, indices: node.geometry.index?.array });
      if (vinyl) scene.add(new T.Mesh(project(node.geometry.clone(), side, box), vinyl));
    });
    const { missing, depth } = crystals(body, print.dots, side, panels, new Set(m.flat.misses));
    const key = new T.DirectionalLight(0xfff4e9);
    const rim = new T.DirectionalLight(0xd5e0ff, 1.1);
    const glint = new T.DirectionalLight(0xffffff, 0.9);
    scene.add(key, rim, glint, new T.HemisphereLight(0xfffafa, 0xa5b3d3, 1.45));
    function draw(target: HTMLCanvasElement, view: View) {
      const { width, height } = target;
      const aspect = width / height;
      const span = Math.max(box.h, box.w / aspect) / view.zoom;
      const yaw = T.MathUtils.degToRad(view.yaw) + (side === 1 ? 0 : Math.PI);
      const pitch = T.MathUtils.degToRad(view.pitch);
      const right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const eye = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      const top = new T.Vector3().crossVectors(eye, right);
      const center = new T.Vector3(box.x * side, -box.y, depth)
        .addScaledVector(right, -view.panX * span * aspect).addScaledVector(top, view.panY * span);
      camera.position.copy(center).addScaledVector(eye, 6000);
      camera.lookAt(center);
      camera.top = span / 2;
      camera.bottom = -camera.top;
      camera.right = camera.top * aspect;
      camera.left = -camera.right;
      camera.updateProjectionMatrix();
      const a = T.MathUtils.degToRad(view.angle);
      key.position.copy(eye).addScaledVector(right, Math.cos(a)).addScaledVector(top, -Math.sin(a));
      key.intensity = 0.5 + 3.15 * view.power;
      rim.position.copy(right).negate().addScaledVector(top, 0.35);
      glint.position.copy(eye).addScaledVector(right, -0.36).addScaledVector(top, -0.28);
      glint.intensity = 0.2 + 0.78 * view.power;
      if (canvas.width !== width || canvas.height !== height) output.setSize(width, height, false);
      output.render(scene, camera);
      if (fault || output.getContext().isContextLost()) throw Error('3D-visningen avbröts.');
      const ctx = target.getContext('2d')!;
      const bg = ctx.createRadialGradient(width * 0.43, height * 0.37, 0, width / 2, height / 2, Math.hypot(width, height) * 0.62);
      bg.addColorStop(0, '#fcfbf8');
      bg.addColorStop(1, '#dbd8d5');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(canvas, 0, 0);
    }
    return { draw, dispose, missing };
  } catch (error) {
    dispose();
    throw error;
  }
}
