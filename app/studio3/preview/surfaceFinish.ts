import * as T from 'three';
import { fabrics, type Fabric } from './finishes';
import { weaveSamples } from './drape';

// Normal detail is sampled in the flat rest frame. Rebuild its axes in view
// space so thread highlights follow the light as the camera turns. Fade the
// extra normal at grazing slopes to avoid a singular tangent near seams.
const normalDetail = `
  #include <normal_fragment_maps>
  if (swatchMm.z > 0.0) {
    vec2 nap = texture2D(swatchNormal, clothXY / swatchMm.xy).rg * 2.0 - 1.0;
    vec3 threadNormal = mat3(viewMatrix) * vec3(nap, 0.);
    vec3 crossThread = threadNormal - normal * dot(threadNormal,normal);
    float flatness = abs(dot(normal,viewMatrix[2].xyz));
    normal = normalize(normal + crossThread * swatchMm.z * smoothstep(.08,.52,flatness));
  }
`;

// Twill threads become smaller than a pixel when viewing the whole garment.
// Retain larger changes in dye uptake in the cloth's own millimetre frame.
const dye = `
  float dyeCell(vec2 cell) {
    vec3 p = fract(cell.xyx * vec3(.1031, .1030, .0973));
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float dyeNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f*f*(3.0-2.0*f);
    float bottom = mix(dyeCell(i), dyeCell(i+vec2(1.,0.)), f.x);
    float top = mix(dyeCell(i+vec2(0.,1.)), dyeCell(i+vec2(1.,1.)), f.x);
    return mix(bottom,top,f.y) - .5;
  }
  vec3 washedDenim(vec3 light, vec2 p) {
    float mm = max(fwidth(p.x), fwidth(p.y));
    float grain = dyeNoise(p*vec2(.48,.39)) * (1. - smoothstep(2.,4.8,mm));
    float warp = dyeNoise(p*vec2(.65,.071)) * (1. - smoothstep(1.4,4.2,mm));
    float indigo = dyeNoise(p*vec2(.055,.023)) + .58*dyeNoise(p*vec2(.14,.09));
    float rinse = .35*grain + .28*warp + .23*indigo;
    return light * clamp(.94 + rinse,.5,1.6) + vec3(.30,.24,.20)*max(0.,rinse-.12)*.34;
  }
`;

// Bind only to materials present before mounting crystals and vinyl. The
// renderer releases all textures and material programs with the garment.
export function clothFinish(body: T.Group, simulated = true) {
  const materials = new Set<T.MeshStandardMaterial>();
  body.traverse((o) => {
    if (o instanceof T.Mesh && !o.userData.ignoreStones && o.material instanceof T.MeshStandardMaterial)
      materials.add(o.material);
  });
  const weave = new T.Vector4();
  const uniform = { value: weave };
  const denimWash = { value: false };
  const swatchNormal = { value: null as T.Texture<ImageBitmap> | null };
  const swatchMm = { value: new T.Vector3(1, 1, 0) };
  let loaded: Fabric | undefined;
  let requested: Fabric | undefined;
  let disposed = false;
  let current: Fabric | undefined;
  return {
    async prepare(fabric: Fabric, signal: AbortSignal) {
      requested = fabric;
      if (!simulated || loaded === fabric || disposed) return;
      const sample = weaveSamples[fabric];
      const base = (process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '');
      const response = await fetch(base + '/studio3-fabric/' + sample.id + '.jpg', {
        signal,
        mode: 'same-origin',
        redirect: 'error',
      });
      if (!response.ok) throw Error('Tygprovet saknas.');
      const bitmap = await createImageBitmap(await response.blob(), {
        imageOrientation: 'flipY',
        colorSpaceConversion: 'none',
      });
      if (signal.aborted || disposed || requested !== fabric) {
        bitmap.close();
        return;
      }
      const tex = new T.Texture(bitmap);
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.colorSpace = T.NoColorSpace;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      swatchNormal.value?.image.close();
      swatchNormal.value?.dispose();
      swatchNormal.value = tex;
      loaded = fabric;
      swatchMm.value.set(sample.w, sample.h, current === fabric ? sample.gain : 0);
    },
    dispose() {
      disposed = true;
      swatchNormal.value?.image.close();
      swatchNormal.value?.dispose();
      swatchNormal.value = null;
      swatchMm.value.z = 0;
    },
    bind() {
      for (const mat of materials) {
        // The motion field is installed first. Add fibre light to its shader
        // without replacing the solver or its transformed normals.
        const motion = mat.onBeforeCompile;
        mat.onBeforeCompile = function (shader, renderer) {
          motion.call(this, shader, renderer);
          shader.uniforms.fibre = uniform;
          shader.uniforms.denimWash = denimWash;
          shader.uniforms.swatchNormal = swatchNormal;
          shader.uniforms.swatchMm = swatchMm;
          shader.vertexShader =
            'varying vec2 clothXY;\n' +
            shader.vertexShader.replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\nclothXY = position.xy;'
            );
          shader.fragmentShader =
            dye +
            'uniform sampler2D swatchNormal;\nuniform vec3 swatchMm;\n' +
            'uniform bool denimWash;\nuniform vec4 fibre;\nvarying vec2 clothXY;\n' +
            shader.fragmentShader.replace('#include <normal_fragment_maps>', normalDetail).replace(
              '#include <opaque_fragment>',
              `
            // The yarn follows undeformed coordinates in mm. Remove
            // sub-pixel threads progressively to avoid shimmer at distance.
            float strand = (clothXY.x + fibre.z * clothXY.y) * fibre.w;
            float resolved = 1.0 - smoothstep(1.2,3.0,fwidth(strand));
            float yarn = cos(strand + 0.15*sin(clothXY.y*4.8)) * resolved;
            float grazing = 1.0 - clamp(normal.z,0.,1.);
            vec3 fuzz = mix(diffuseColor.rgb, vec3(1.0), .23);
            outgoingLight *= 1.0 + fibre.y*yarn;
            if (denimWash) outgoingLight = washedDenim(outgoingLight, clothXY);
            outgoingLight += fuzz * fibre.x * grazing * grazing;
            if (!gl_FrontFacing) outgoingLight *= ${body.userData.pattern ? '0.53' : '1.0'};
            #include <opaque_fragment>
            `
            );
        };
      }
    },
    set(fabric: Fabric) {
      if (current === fabric) return;
      current = fabric;
      const profile = fabrics[fabric];
      swatchMm.value.z = loaded === fabric ? weaveSamples[fabric].gain : 0;
      denimWash.value = simulated && fabric === 'denim';
      weave.set(profile.sheen, profile.grain, profile.direction, fabric === 'rib' ? 2.7 : 8.3);
      for (const mat of materials) mat.roughness = profile.roughness;
    },
  };
}
