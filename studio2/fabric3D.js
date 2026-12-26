// Loaded on the first 3D preview only. World units are millimetres. The editor
// passes a snapshot of visible centres. This module has no project write path.
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeJeans3D } from './jeans3D';
import { createClothSimulation } from './clothSimulation';
import { drapePoints } from './fabricSurface';
import { illustration } from './wardrobe';
import { patternSurface } from './patternSurface';

function release(group, retained = new Set()) {
  const materials = new Set(),
    textures = new Set(),
    geometries = new Set();
  group.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry) geometries.add(o.geometry);
    if (o.material) for (const m of [o.material].flat()) materials.add(m);
  });
  for (const geo of geometries) geo.dispose();
  for (const mat of materials) {
    for (const tex of Object.values(mat)) if (tex?.isTexture) textures.add(tex);
    mat.dispose();
  }
  for (const tex of textures) {
    if (retained.has(tex)) continue;
    tex.image?.close?.();
    tex.dispose();
  }
}

// Hang the exact flat pattern, with independent front/back geometry and
// artwork. Sampling the texture has no influence on the stone coordinates.
async function patternMesh(style, width, height, color, signal) {
  const group = new T.Group();
  group.userData.pattern = true;
  try {
    for (const side of [1, -1]) {
      signal.throwIfAborted();
      const svg = illustration(style, side === -1, width, height, color, 'panel');
      const image = new Image();
      const scale = 1536 / Math.max(width, height);
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(scale*width)}" height="${Math.round(scale*height)}" viewBox="${-width/2} 0 ${width} ${height}" preserveAspectRatio="none">${svg}</svg>`
      );
      await image.decode();
      signal.throwIfAborted();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0);
      const { positions, indices, uv } = patternSurface(style, side, width, height);
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 0.9 }));
      mesh.userData.face = side;
      group.add(mesh);
    }
    return group;
  } catch (error) {
    release(group);
    throw error;
  }
}
async function clothMesh({ kind, width, height, color, base, flare, pattern }, signal) {
  if (pattern) return patternMesh(pattern, width, height, color, signal);
  if (kind === 'jeans') return makeJeans3D({ width, height, flare, color });
  const response = await fetch(base + '/models/' + (kind === 'hoodie' ? 'hoodie' : 'tee') + '-real.glb', {
    signal,
    mode: 'same-origin',
    redirect: 'error',
  });
  if (!response.ok) throw Error('Modellfilen saknas.');
  const raw = await response.arrayBuffer();
  signal.throwIfAborted();
  const { scene } = await new GLTFLoader().parseAsync(raw, '');
  if (signal.aborted) {
    release(scene);
    signal.throwIfAborted();
  }
  // The files use different lengths, offsets and camera angles. Straighten
  // the shoulder line and bake mesh transforms before sampling triangles.
  const transform = new T.Matrix4().makeRotationY(((kind === 'tee' ? 28 : 19) * Math.PI) / 180);
  if (kind === 'tee') transform.premultiply(new T.Matrix4().makeRotationZ(-0.046));
  scene.applyMatrix4(transform);
  scene.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(scene, true),
    center = box.getCenter(new T.Vector3()),
    dims = box.getSize(new T.Vector3());
  const scaleX = (width * (kind === 'tee' ? 0.81 : 0.7)) / dims.x,
    scaleY = height / dims.y;
  const bake = new T.Matrix4()
    .makeScale(scaleX, scaleY, Math.min(scaleX, scaleY) * 0.94)
    .multiply(new T.Matrix4().makeTranslation(-center.x, -box.max.y, -center.z));
  const result = new T.Group();
  const retained = new Set();
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone();
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(bake, o.matrixWorld));
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const mat = new T.MeshStandardMaterial({ color, side: T.DoubleSide, roughness: 0.89, metalness: 0 });
    if (o.material.normalMap) {
      // The four hoodie panels share one GLTF material. Keep its texture
      // alive until the last consumer (the fitting scene) is released.
      mat.normalMap = o.material.normalMap;
      mat.normalScale.copy(o.material.normalScale);
      retained.add(mat.normalMap);
    }
    const mesh = new T.Mesh(geo, mat);
    mesh.name = o.name;
    result.add(mesh);
  });
  release(scene, retained);
  return result;
}

// A displacement field shared by garment, seams, settings and faceted stones.
// The physics solver stays small regardless of the resolution of the meshes.
/** @param {((u:number,v:number)=>number)|undefined} [fold] */
function clothField(width, height, kind, fold) {
  const sim = createClothSimulation({ width, height, kind });
  const cols = 64,
    rows = 67;
  const data = new Uint16Array(cols * rows * 4);
  const map = new T.DataTexture(data, cols, rows, T.RGBAFormat, T.HalfFloatType);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const size = new T.Vector2(width, height);
  const lightPanel = new T.Vector3();
  const vec = new Float32Array(3);
  const half = T.DataUtils.toHalfFloat;
  const rest = fold && Float32Array.from({ length: cols * rows }, (_, n) =>
    fold(((n % cols) + 0.5) / cols - 0.5, (Math.floor(n / cols) + 0.5) / rows)
  );
  let drape = 0;
  function step(dt, wind, stiffness) {
    sim.step(dt, wind, stiffness);
    updateOffsets();
  }
  function updateOffsets() {
    for (let i = 0, n = 0; i < rows; i++)
      for (let j = 0; j < cols; j++, n += 4) {
        const x = width * ((j + 0.5) / cols - 0.5),
          y = (height * (i + 0.5)) / rows;
        sim.sample(x, y, 1, vec);
        data[n] = half(vec[0]);
        data[n + 1] = half(-vec[1]);
        const z = rest ? rest[n / 4] * drape : 0;
        data[n + 2] = half(vec[2] + z);
        sim.sample(x, y, -1, vec);
        data[n + 3] = half(vec[2] + z);
      }
    map.needsUpdate = true;
  }
  function bind(mat) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.weaveSize = { value: size };
      shader.uniforms.woven = { value: map };
      if (mat.userData.crystal) {
        // Reflect two studio softboxes in the actual crown facets. Orthographic
        // view rays are parallel. Rotating the garment moves each highlight.
        shader.uniforms.lightPanel = { value: lightPanel };
        shader.fragmentShader =
          'uniform vec3 lightPanel;\n' +
          shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            `
          vec3 ray = reflect(vec3(0.,0.,-1.),normal);
          float plane = dot(ray.xy,lightPanel.xy);
          float across = dot(ray.xy,vec2(lightPanel.y,-lightPanel.x));
          float pane = 1. - smoothstep(.10,.19,abs(plane-.73));
          float rim = 1. - smoothstep(.03,.10,abs(plane+.88));
          float spec = pow(max(0.,dot(ray,vec3(lightPanel.xy*.86,.51))),90.);
          float gleam = pane*(1.-smoothstep(.42,.58,abs(across))) + .5*rim;
          outgoingLight = outgoingLight*(.44 + .55*max(0.,ray.z)) +
             (.24+diffuseColor.rgb*.76) * lightPanel.z * (1.45*gleam+spec*6.);
          #include <opaque_fragment>
        `
          );
      }
      shader.vertexShader =
        `
        uniform sampler2D woven;
        uniform vec2 weaveSize;
        vec3 clothOffset(vec3 p){
          vec4 d=texture2D(woven,vec2(.5,0.)+vec2(p.x,-p.y)/weaveSize);
          return vec3(d.xy,mix(d.w,d.z,smoothstep(-48.,48.,p.z)));
        }
        #ifdef USE_INSTANCING
          // The rasterizer interpolates the displaced textile triangle.
          // Follow that exact plane, including folds and moving sides.
          attribute vec4 clothA, clothB, clothC;
          vec3 mountOnCloth(vec3 vertex) {
            vec3 a = clothA.xyz + clothOffset(clothA.xyz);
            vec3 b = clothB.xyz + clothOffset(clothB.xyz);
            vec3 c = clothC.xyz + clothOffset(clothC.xyz);
            vec3 base = clothA.w*clothA.xyz + clothB.w*clothB.xyz + clothC.w*clothC.xyz;
            vec3 anchor = clothA.w*a + clothB.w*b + clothC.w*c;
            // Rotate the entire rigid crystal, including its lift above
            // the surface. Facet normals are derived from these positions.
            vec3 n = normalize(instanceMatrix[2].xyz);
            vec3 t = cross(b-a,c-a);
            float len2 = dot(t,t);
            if (len2 < 1e-14) return anchor + (vertex - base);
            t *= inversesqrt(len2);
            if (dot(n,t) < 0.) t = -t;
            vec3 axis = cross(n,t);
            vec3 offset = vertex - base;
            vec3 tilt = cross(axis,offset);
            return anchor + offset + tilt + cross(axis,tilt)/(1.+dot(n,t));
          }
        #endif
        ` +
        shader.vertexShader
          .replace(
            '#include <beginnormal_vertex>',
            `
          #include <beginnormal_vertex>
          #ifndef USE_INSTANCING
            vec3 diff=clothOffset(position);
            vec3 dx=(clothOffset(position+vec3(3.,0.,0.))-diff)/3.;
            vec3 dy=(clothOffset(position+vec3(0.,3.,0.))-diff)/3.;
            objectNormal=normalize(objectNormal-vec3(dot(dx,objectNormal),dot(dy,objectNormal),0.));
          #endif
        `
          )
          .replace(
            '#include <project_vertex>',
            `
          vec4 mvPosition=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            mvPosition=instanceMatrix*mvPosition;
            mvPosition.xyz=mountOnCloth(mvPosition.xyz);
          #else
            mvPosition.xyz+=clothOffset(mvPosition.xyz);
          #endif
          mvPosition=modelViewMatrix*mvPosition;
          gl_Position=projectionMatrix*mvPosition;
        `
          );
    };
  }
  return {
    step,
    bind,
    lightPanel,
    setDrape(amount) {
      if (!rest || amount === drape) return;
      drape = amount;
      updateOffsets();
    },
    reset() {
      sim.reset();
      if (drape) updateOffsets();
      else {
        data.fill(0);
        map.needsUpdate = true;
      }
    },
    dispose() {
      map.dispose();
    },
  };
}

function gemGeometry() {
  const p = [];
  const point = (i, r, z) => [Math.cos((i * Math.PI) / 6) * r, Math.sin((i * Math.PI) / 6) * r, z];
  for (let i = 0; i < 12; i++) {
    const a = point(i, 0.5, 0),
      b = point(i + 1, 0.5, 0),
      c = point(i + 0.5, 0.4, 0.18),
      f = point(i - 0.5, 0.4, 0.18);
    const d = point(i, 0.22, 0.29),
      e = point(i + 1, 0.22, 0.29);
    p.push(...a, ...b, ...c, ...a, ...c, ...f, ...f, ...c, ...d, ...d, ...c, ...e, ...d, ...e, 0, 0, 0.29);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.computeVertexNormals();
  return geo;
}

// XYZ is a rest vertex of the supporting triangle. W is its weight at the
// stone centre. All instances on the same stone share the three buffers.
function clothAnchors(meshes, anchors, surfaces) {
  for (const key of ['a', 'b', 'c']) {
    const attr = new T.InstancedBufferAttribute(new Float32Array(4 * anchors.length), 4);
    anchors.forEach(({ triangle, surface }, i) => {
      const p = surfaces[surface].positions;
      const j = triangle[key];
      const { u, v } = triangle;
      attr.setXYZW(i, p[j], p[j + 1], p[j + 2], key === 'a' ? 1 - u - v : key === 'b' ? u : v);
    });
    for (const mesh of meshes) mesh.geometry.setAttribute('cloth' + key.toUpperCase(), attr);
  }
}

function mountStones(group, sections) {
  const surfaces = [];
  group.traverse((mesh) => {
    if (!mesh.isMesh || mesh.userData.ignoreStones) return;
    // Both hoodie sleeves are one mesh. The tee has separate shells for
    // the front and back, so a ray through the neck can hit the far side.
    const sleeve = ['Object_18', 'Object_20', 'Male_Hoodie_body_shape_03_001'].includes(mesh.name);
    const face = /^Object_(8|10|11|12)$/.test(mesh.name) ? 1 : /^Object_(6|14|15|16)$/.test(mesh.name) ? -1 : undefined;
    surfaces.push({
      positions: mesh.geometry.attributes.position.array,
      indices: mesh.geometry.index?.array,
      panel: sleeve ? 'sleeve' : 'body',
      face: mesh.userData.face ?? face,
    });
  });
  const misses = sections.map(() => []);
  let depth = 0,
    count = 0;
  const anchors = [];
  for (const [section, { stones, side }] of sections.entries()) {
    const pts = stones.map((p) => ({
      x: p.x * side,
      y: -p.y,
      panel: !group.userData.pattern && /^arm[LR]$/.test(p.zone) ? 'sleeve' : 'body',
    }));
    const hits = drapePoints(pts, surfaces, side, true);
    for (let i = 0; i < pts.length; i++) {
      const hit = hits[i], stone = stones[i];
      if (!hit || (stone.zone === 'armL' && stone.x >= 0) || (stone.zone === 'armR' && stone.x <= 0)) {
        misses[section].push(i);
        continue;
      }
      if (!section) {
        depth += hit.z;
        count++;
      }
      anchors.push({ ...stones[i], ...pts[i], ...hit });
    }
  }
  const info = { missed: misses[0]?.length ?? 0, misses, pivot: count ? depth / count : 0 };
  if (!anchors.length) return info;
  const gem = new T.InstancedMesh(
    gemGeometry(),
    new T.MeshStandardMaterial({
      roughness: 0.115,
      metalness: 0.48,
      flatShading: true,
      side: T.DoubleSide,
    }),
    anchors.length
  );
  gem.material.userData.crystal = true;
  const rim = new T.InstancedMesh(
    new T.CircleGeometry(0.55, 12),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      color: 0x100d17,
      side: T.DoubleSide,
    }),
    anchors.length
  );
  const up = new T.Vector3(0, 0, 1),
    obj = new T.Object3D();
  const col = new T.Color();
  clothAnchors([gem, rim], anchors, surfaces);
  const flagged = anchors.filter((p) => p.outside);
  if (flagged.length) {
    info.rings = new T.InstancedMesh(
      new T.RingGeometry(0.5, 0.79, 24),
      new T.MeshBasicMaterial({ color: 0xff5b00, side: T.DoubleSide, toneMapped: false }),
      flagged.length
    );
    clothAnchors([info.rings], flagged, surfaces);
    group.add(info.rings);
  }
  let ringIndex = 0;
  anchors.forEach(({ x, y, z, nx, ny, nz, d, color, outside, holeD }, i) => {
    const normal = new T.Vector3(nx, ny, nz);
    obj.quaternion.setFromUnitVectors(up, normal);
    obj.rotateZ(i * 2.39996);
    obj.scale.setScalar(d);
    obj.position.set(x, y, z).addScaledVector(normal, 0.075 * d);
    obj.updateMatrix();
    rim.setMatrixAt(i, obj.matrix);
    obj.position.addScaledVector(normal, 0.048 * d);
    obj.updateMatrix();
    gem.setMatrixAt(i, obj.matrix);
    gem.setColorAt(i, col.set(color));
    if (outside) {
      obj.scale.setScalar(holeD);
      obj.updateMatrix();
      info.rings.setMatrixAt(ringIndex++, obj.matrix);
    }
  });
  group.add(rim, gem);
  return info;
}

// Orthographic projection keeps the size constant while turning a garment.
// Only advance the solver during playback, never during a paused export.
export async function fittingScene(canvas, source, signal, failed) {
  const { kind, width, height, sections, side } = source;
  const garment = await clothMesh(source, signal);
  let frame = 0,
    renderer,
    disposed = false,
    last = 0;
  let settings;
  const legs = ['wide', 'cargo', 'jogger', 'sweat', 'slim', 'shorts'].includes(source.pattern);
  const field = clothField(kind === 'jeans' && !source.pattern ? width * 0.435 : width, height, legs ? 'jeans' : kind);
  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    field.dispose();
    release(garment);
    renderer?.dispose();
    if (renderer && !renderer.getContext().isContextLost()) renderer.forceContextLoss();
  }
  signal.addEventListener('abort', dispose, { once: true });
  try {
    signal.throwIfAborted();
    const { missed, misses, pivot, rings } = mountStones(garment, sections);
    const scene = new T.Scene();
    scene.add(garment);
    garment.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false;
      for (const m of [o.material].flat()) field.bind(m);
    });
    const cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 9000);
    renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    canvas.addEventListener(
      'webglcontextlost',
      () => {
        if (!disposed) {
          dispose();
          failed();
        }
      },
      { signal, once: true }
    );
    renderer.setClearColor(0xecebef, 0);
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    let shaderError = false;
    renderer.debug.onShaderError = () => {
      shaderError = true;
    };
    const key = new T.DirectionalLight(0xfff6ee);
    const fill = new T.DirectionalLight(0xd1e4ff, 1.15);
    const edge = new T.DirectionalLight(0xfff9ff, 1.9);
    const flash = new T.DirectionalLight(0xffffff, 2);
    scene.add(new T.HemisphereLight(0xfffcfa, 0xbab5d2, 1.42), key, fill, edge, flash);
    const v = new T.Vector3(),
      eye = new T.Vector3(),
      cameraRight = new T.Vector3(),
      cameraUp = new T.Vector3();
    const size = new T.Box3().setFromObject(garment, true).getSize(new T.Vector3());
    function paint() {
      const { zoom, angle, power, yaw, pitch, centerX, centerY, panX = 0, panY = 0 } = settings;
      if (rings) rings.visible = !settings.hideWarnings;
      const aspect = canvas.width / canvas.height;
      const span = Math.max(height * 1.14, (size.x * 1.14) / aspect) / zoom;
      cam.top = span / 2;
      cam.bottom = -cam.top;
      cam.right = (span * aspect) / 2;
      cam.left = -cam.right;
      cam.updateProjectionMatrix();
      const rot = (side === 1 ? 0 : Math.PI) + (yaw * Math.PI) / 180;
      const tilt = (pitch * Math.PI) / 180;
      const horizontal = Math.sin(rot),
        depth = Math.cos(rot);
      // The orbit target is in garment mm. Panning is a fraction of the
      // viewport in the camera basis, including zoom, framing and tilt.
      v.set(centerX * side, -centerY, pivot * Math.min(1, zoom - 1));
      eye.set(horizontal * Math.cos(tilt), Math.sin(tilt), depth * Math.cos(tilt));
      cameraRight.set(depth, 0, -horizontal);
      cameraUp.crossVectors(eye, cameraRight);
      v.addScaledVector(cameraRight, -panX * span * aspect).addScaledVector(cameraUp, panY * span);
      cam.position.copy(v).addScaledVector(eye, 3500);
      cam.lookAt(v);
      const sun = (angle * Math.PI) / 180;
      const right = Math.cos(sun),
        up = -Math.sin(sun);
      field.lightPanel.set(right, up, power);
      key.position.set(horizontal * 0.82 + depth * right, up, depth * 0.82 - horizontal * right);
      key.intensity = power * 4.6;
      fill.position.set(depth, 0.18, -horizontal);
      edge.position.set(-horizontal, 0.42, -depth);
      flash.position.set(horizontal - 0.27 * depth, -0.24, depth + 0.27 * horizontal);
      flash.intensity = power * 1.02;
      renderer.render(scene, cam);
      if (shaderError || renderer.getContext().isContextLost()) throw Error('3D-visningen avbröts.');
    }
    function tick(time) {
      frame = 0;
      if (disposed || !settings.play) return;
      try {
        const dt = last ? Math.min(0.066, (time - last) / 1000) : 0.018;
        last = time;
        field.step(dt, settings.wind, settings.stiffness);
        paint();
        frame = requestAnimationFrame(tick);
      } catch {
        dispose();
        failed();
      }
    }
    function draw(next, reset = false) {
      if (disposed) return;
      settings = next;
      if (reset) {
        field.reset();
        last = 0;
      }
      if (!next.play) {
        cancelAnimationFrame(frame);
        frame = 0;
        last = 0;
      }
      if (canvas.width !== next.w || canvas.height !== next.h) renderer.setSize(next.w, next.h, false);
      paint();
      if (next.play && !frame) frame = requestAnimationFrame(tick);
    }
    return { draw, missed, misses, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

// Studio 3 shares the same scanned models, projection and fabric solver.
export { clothMesh, clothField, mountStones, release };
