// Read-only optical view. The two flat print planes stay in project millimetres.
import * as T from 'three';
import { clothMesh, clothField, mountStones, release } from '../../../studio2/fabric3D';
import { makeJeans3D } from '../../../studio2/jeans3D';
import { tailoredPanel } from './tailoring';
import { clothFinish } from './surfaceFinish';
import { drapeFor } from './drape';
import { lighting } from './finishes';
import { drapePoints, type TriangleSurface } from '../../../studio2/fabricSurface';
import { models, photographic } from '../../../studio2/wardrobe';
import { photoFor } from './ground';
import { fitFor, fromModel, mapPrint, textile, viewSide } from './fit';
import type { Frame, View } from './framing';
import type { Materials, Renderer } from './materials';
import { lostDots } from './inspection';

function texture(source: HTMLCanvasElement) {
  const tex = new T.CanvasTexture(source);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const sleeveNames = new Set(['Object_18', 'Object_20', 'Male_Hoodie_body_shape_03_001']);
function project(geo: T.BufferGeometry, fit: ReturnType<typeof fitFor>, frame: Frame, sleeve = false) {
  const p = geo.getAttribute('position');
  const uv = new T.BufferAttribute(new Float32Array(p.count * 2), 2);
  for (let i = 0; i < p.count; i++) {
    const { x, y } = fromModel({ x: p.getX(i), y: p.getY(i), sleeve }, fit);
    uv.setXY(i, 0.5 + (x - frame.x) / frame.w, 0.5 - (y - frame.y) / frame.h);
  }
  return geo.setAttribute('uv', uv);
}

// Registered XY positions remain fixed while the cut determines the drape.
function sewn(m: Materials) {
  const g = m.print.garment;
  const { w, h, side } = fitFor(g);
  const panel = tailoredPanel(models[g.model][7], side, w, h);
  const p = panel.positions;
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setIndex(panel.indices);
  geo.computeVertexNormals();
  return project(geo, fitFor(g), m.box);
}

// A measured photo has no scan. Preserve its registered XY mask and show
// it as a shallow relief, without presenting it as a fitted garment.
function relief(m: Materials) {
  const { box } = m,
    fit = fitFor(m.print.garment);
  const geo = new T.PlaneGeometry(box.w, box.h, 116, 124);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i);
    const z =
      Math.min(box.w, box.h) *
      (0.015 +
        0.065 * Math.sqrt(Math.max(0, 1 - 4 * (x / box.w) ** 2)) +
        0.005 * Math.sin((x * 58 + y * 3) / box.w));
    pos.setXYZ(i, (box.x + x) * fit.side, y - box.y, fit.side * z);
  }
  geo.computeVertexNormals();
  return project(geo, { ...fit, real: undefined, origin: 0 }, box);
}

// Millimetre-scale woven variation. UVs stay attached to the sewn panels
// when the cloth solver moves them. Mipmaps keep distant views free of moiré.
function weave(body: T.Group, brushed: boolean) {
  const size = 512;
  const bytes = new Uint8Array(size * size * 4);
  let seed = 7745;
  function sample() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296 - 0.5;
  }
  const warp = Array.from({ length: size }, () => sample());
  for (let y = 0; y < size; y++) {
    const weft = sample();
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4;
      const thread = Math.cos((Math.PI * x) / 2 + Math.sin((y * Math.PI) / 4));
      const value = Math.min(
        255,
        226 + (brushed ? 52 : 34) * sample() + 15 * weft + 17 * warp[x] + (brushed ? 7 : 14) * thread
      );
      bytes[k] = bytes[k + 1] = bytes[k + 2] = value;
      bytes[k + 3] = 255;
    }
  }
  const swatch = new T.DataTexture(bytes, size, size);
  swatch.wrapS = swatch.wrapT = T.RepeatWrapping;
  swatch.magFilter = T.LinearFilter;
  swatch.minFilter = T.LinearMipmapLinearFilter;
  swatch.generateMipmaps = true;
  swatch.anisotropy = 4;
  swatch.repeat.setScalar(brushed ? 5 : 4);
  swatch.needsUpdate = true;
  body.traverse((o) => {
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return;
    const m = o.material;
    m.map = swatch;
    if (m.normalMap) {
      // The hoodie shares one normal map across four panels. Regenerate
      // its tangent basis after sizing the mesh and read normals as vectors.
      m.normalMap.colorSpace = T.NoColorSpace;
      const geo = o.geometry;
      if (geo.index && geo.hasAttribute('uv') && geo.hasAttribute('normal') && !geo.hasAttribute('tangent'))
        geo.computeTangents();
    } else {
      m.bumpMap = swatch;
      m.bumpScale = 0.16;
    }
    if (brushed && /shape_0[12]_/.test(o.name)) m.color.multiplyScalar(0.94);
    m.needsUpdate = true;
  });
}

async function hang(faces: Materials[], signal: AbortSignal) {
  const g = faces[0].print.garment;
  const fit = fitFor(g);
  const custom = faces.some((m) => photoFor(m.print.garment));
  if (!custom && fit.real) {
    const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
    const body = await clothMesh(
      {
        kind: fit.real,
        width: fit.w,
        height: fit.height,
        color: g.tone,
        base,
        flare: false,
        pattern: undefined,
      },
      signal
    );
    weave(body, fit.real === 'hoodie');
    return { body: body as T.Group, relief: false };
  }
  if (!custom && photographic(g.model))
    return {
      body: makeJeans3D({
        width: fit.w,
        height: fit.h,
        flare: models[g.model][7] === 'flare',
        color: g.tone,
      }),
      relief: false,
    };
  const body = new T.Group();
  body.userData.pattern = true;
  for (const m of faces) {
    const geo = custom ? relief(m) : sewn(m);
    const map = texture(m.cloth);
    const mesh = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        map,
        roughness: 0.92,
        side: T.DoubleSide,
        alphaTest: 0.21,
        bumpMap: map,
        bumpScale: 0.32,
      })
    );
    mesh.userData.face = fitFor(m.print.garment).side;
    body.add(mesh);
  }
  return { body, relief: custom };
}

// Clip foil to the first visible fabric triangles on each side of a scan.
// A front decal must not also appear on the rear panel or inside a sleeve.
function foilMeshes(body: T.Group, m: Materials, custom: boolean) {
  const group = new T.Group();
  if (!m.foil) return group;
  const fit = fitFor(m.print.garment);
  if (custom) {
    fit.real = undefined;
    fit.origin = 0;
  }
  const surfaces: TriangleSurface[] = [];
  const cloth: T.Mesh[] = [];
  body.traverse((o) => {
    if (
      !(o instanceof T.Mesh) ||
      o.userData.ignoreStones ||
      (o.userData.face && o.userData.face !== fit.side)
    )
      return;
    surfaces.push({ positions: o.geometry.attributes.position.array, indices: o.geometry.index?.array });
    cloth.push(o);
  });
  const mat = new T.MeshStandardMaterial({
    map: texture(m.foil),
    roughness: 0.31,
    metalness: 0.22,
    alphaTest: 0.35,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  cloth.forEach((mesh, i) => {
    const geo = project(mesh.geometry.clone(), fit, m.box, !!fit.real && sleeveNames.has(mesh.name));
    if (!mesh.userData.face) {
      const { positions: p, indices } = surfaces[i];
      const count = indices?.length ?? p.length / 3;
      const keep: number[] = [];
      const pts: { x: number; y: number; z: number }[] = [];
      const index = (j: number) => (indices ? indices[j] : j);
      for (let n = 0; n < count; n += 3) {
        const a = 3 * index(n),
          b = 3 * index(n + 1),
          c = 3 * index(n + 2);
        const mean = (k: number) => (p[a + k] + p[b + k] + p[c + k]) / 3;
        pts.push({ x: mean(0), y: mean(1), z: mean(2) });
      }
      drapePoints(pts, surfaces, fit.side).forEach((hit, j) => {
        if (hit && hit.surface === i && Math.abs(hit.z - pts[j].z) < 0.1)
          keep.push(index(3 * j), index(3 * j + 1), index(3 * j + 2));
      });
      geo.setIndex(keep);
    }
    group.add(new T.Mesh(geo, mat));
  });
  return group;
}

export async function spatialView(
  m: Materials,
  reverse: Materials,
  failed: () => void,
  signal: AbortSignal
): Promise<Renderer> {
  const faces = [m, reverse],
    g = m.print.garment;
  const { body, relief: custom } = await hang(faces, signal);
  const fit = fitFor(g);
  const { side } = fit;
  const denim = models[g.model][1] === 'jeans' || ['jogger', 'sweat', 'cargo'].includes(models[g.model][7]);
  const fold = custom ? undefined : drapeFor(g);
  const field = clothField(
    denim && photographic(g.model) ? fit.w * 0.435 : fit.w,
    fit.height,
    denim ? 'jeans' : (fit.real ?? 'tee'),
    fold
  );
  const finish = clothFinish(body, !custom);
  let output: T.WebGLRenderer | undefined;
  let fault = false,
    disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    field.dispose();
    finish.dispose();
    release(body);
    if (output) {
      output.domElement.removeEventListener('webglcontextlost', failed);
      output.dispose();
      if (!output.getContext().isContextLost()) output.forceContextLoss();
    }
  }
  try {
    signal.throwIfAborted();
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    output = renderer;
    renderer.domElement.addEventListener('webglcontextlost', failed);
    renderer.debug.onShaderError = () => {
      fault = true;
    };
    const canvas = renderer.domElement;
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 12000);
    const extents = new T.Box3().setFromObject(body, true);
    const box = extents.getSize(new T.Vector3()),
      pivot = extents.getCenter(new T.Vector3());
    const decals = faces.map((f) => foilMeshes(body, f, custom));
    const sections = faces.map((f) => {
      const layout = fitFor(f.print.garment);
      if (custom) {
        layout.real = undefined;
        layout.origin = 0;
      }
      const misses = new Set(f.flat.misses);
      const indices: number[] = [];
      const stones = f.print.dots.flatMap((p, i) => {
        if (misses.has(i)) return [];
        indices.push(i);
        const pos = mapPrint(p, layout);
        const x = pos.x * layout.side;
        return [{ ...p, x, y: -pos.y, zone: pos.sleeve ? (x < 0 ? 'armL' : 'armR') : undefined }];
      });
      return { side: layout.side, stones, indices };
    });
    // The outlines of two measured photos can differ. A rear photo and its
    // decorations must never extend through the outline of the facing photo.
    const reliefs: T.Group[] = [];
    const panels = [...body.children];
    const misses = custom
      ? sections.map((section, i) => {
          const panel = new T.Group();
          panel.userData.pattern = true;
          panel.userData.face = section.side;
          body.add(panel);
          panel.add(panels[i]);
          const projection = mountStones(panel, [section]);
          panel.add(decals[i]);
          reliefs.push(panel);
          return projection.misses[0];
        })
      : mountStones(body, sections).misses;
    const lost = faces.map((f, i) => lostDots(f.print.dots, f.flat.misses, sections[i].indices, misses[i]));
    const missingBySide = Object.fromEntries(
      faces.map((f, i) => [f.print.garment.side, lost[i].indices.length])
    );
    const missingRegion = Object.fromEntries(faces.map((f, i) => [f.print.garment.side, lost[i].region]));
    const missing = missingBySide.front + missingBySide.back;
    if (!custom) body.add(...decals);
    body.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      o.frustumCulled = false;
      for (const material of [o.material].flat()) field.bind(material);
    });
    finish.bind();
    scene.add(body);
    const key = new T.DirectionalLight(0xfff8f2);
    const rim = new T.DirectionalLight(0xd5e0ff, 0.76);
    const edge = new T.DirectionalLight(0xfff2df, 1.36);
    const glint = new T.DirectionalLight(0xffffff, 0.9);
    const sky = new T.HemisphereLight(0xfffcfa, 0xb7b6c8);
    scene.add(key, rim, edge, glint, sky);
    function draw(target: HTMLCanvasElement, view: View) {
      finish.set(view.fabric ?? textile(g));
      field.setDrape(view.drape ?? 0.35);
      const lights = lighting[view.lighting ?? 'studio'];
      key.color.setHex(lights.key);
      rim.color.setHex(lights.rim);
      edge.color.setHex(lights.rim);
      sky.intensity = lights.fill;
      edge.intensity = lights.back;
      const visibleSide = viewSide(g.side, view.yaw) === 'front' ? 1 : -1;
      for (const panel of reliefs) panel.visible = panel.userData.face === visibleSide;
      const { width, height } = target;
      const aspect = width / height;
      const span = Math.max(box.y * 1.14, (box.x * 1.12) / aspect, (box.z * 1.12) / aspect) / view.zoom;
      const yaw = T.MathUtils.degToRad(view.yaw) + (side === 1 ? 0 : Math.PI);
      const pitch = T.MathUtils.degToRad(view.pitch);
      const right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const eye = new T.Vector3(
        Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        Math.cos(yaw) * Math.cos(pitch)
      );
      const top = new T.Vector3().crossVectors(eye, right);
      const center = pivot
        .clone()
        .addScaledVector(right, -view.panX * span * aspect)
        .addScaledVector(top, view.panY * span);
      camera.position.copy(center).addScaledVector(eye, 6000);
      camera.lookAt(center);
      camera.top = span / 2;
      camera.bottom = -camera.top;
      camera.right = camera.top * aspect;
      camera.left = -camera.right;
      camera.updateProjectionMatrix();
      const a = T.MathUtils.degToRad(view.angle);
      key.position.copy(eye).addScaledVector(right, Math.cos(a)).addScaledVector(top, -Math.sin(a));
      key.intensity = 0.44 + view.power * 2.85;
      rim.position.copy(right).negate().addScaledVector(top, 0.4);
      edge.position.copy(eye).negate().addScaledVector(top, 0.63);
      glint.position.copy(eye).addScaledVector(right, -0.36).addScaledVector(top, -0.28);
      glint.intensity = 0.13 + 0.67 * view.power;
      field.lightPanel.set(Math.cos(a), -Math.sin(a), view.power);
      if (canvas.width !== width || canvas.height !== height) renderer.setSize(width, height, false);
      renderer.render(scene, camera);
      if (fault || renderer.getContext().isContextLost()) throw Error('3D-visningen avbröts.');
      const ctx = target.getContext('2d')!;
      const bg = ctx.createRadialGradient(
        width * 0.47,
        height * 0.37,
        0,
        width / 2,
        height / 2,
        Math.hypot(width, height) * 0.64
      );
      bg.addColorStop(0, lights.centre);
      bg.addColorStop(1, lights.edge);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);
      ctx.save();
      ctx.translate(width * (0.5 + view.panX), height * (0.5 + view.panY + (box.y / span) * 0.535));
      ctx.scale(((Math.min(box.x, box.y) * height) / span) * 0.65, height * 0.033 * view.zoom);
      const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      shade.addColorStop(0, '#17152c27');
      shade.addColorStop(1, '#17152c00');
      ctx.fillStyle = shade;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
      ctx.drawImage(canvas, 0, 0);
    }
    const focusBox: Frame = {
      x: pivot.x * side + (custom ? 0 : fit.origin),
      y: -pivot.y,
      w: Math.max(box.x, box.z) * 1.12,
      h: box.y * 1.14,
    };
    const reverseBox = {
      ...focusBox,
      x: -pivot.x * side + (custom ? 0 : fitFor(reverse.print.garment).origin),
    };
    return {
      draw,
      dispose,
      missing,
      missingBySide,
      missingRegion,
      canDrape: !!fold,
      prepareFabric: custom ? undefined : finish.prepare,
      focusBox,
      reverseBox,
      step: (dt, wind, stiffness) => field.step(dt, wind, stiffness),
      reset: () => field.reset(),
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
