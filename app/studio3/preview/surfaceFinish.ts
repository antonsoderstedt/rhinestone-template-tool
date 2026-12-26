import * as T from 'three';
import { fabrics, type Fabric } from './finishes';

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
  let current: Fabric | undefined;
  return {
    bind() {
      for (const mat of materials) {
        // The motion field is installed first. Add fibre light to its shader
        // without replacing the solver or its transformed normals.
        const motion = mat.onBeforeCompile;
        mat.onBeforeCompile = function (shader, renderer) {
          motion.call(this, shader, renderer);
          shader.uniforms.fibre = uniform;
          shader.uniforms.denimWash = denimWash;
          shader.vertexShader =
            'varying vec2 clothXY;\n' +
            shader.vertexShader.replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\nclothXY = position.xy;'
            );
          shader.fragmentShader =
            dye +
            'uniform bool denimWash;\nuniform vec4 fibre;\nvarying vec2 clothXY;\n' +
            shader.fragmentShader.replace(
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
      denimWash.value = simulated && fabric === 'denim';
      weave.set(profile.sheen, profile.grain, profile.direction, fabric === 'rib' ? 2.7 : 8.3);
      for (const mat of materials) mat.roughness = profile.roughness;
    },
  };
}
