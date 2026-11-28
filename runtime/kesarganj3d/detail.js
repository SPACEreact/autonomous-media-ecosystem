// Surface life without new textures: patches the town's toon materials so tiled
// textures stop reading as tiles. In world space it adds
//   - large soft tint drift (sun-faded patches, damp patches) that never repeats,
//   - grime that gathers near the ground and at wall bases,
//   - rain streaks running down vertical walls,
//   - a faint fine grain so flat colour reads as plaster, stone or cloth.
// One shared shader variant, a few ALU per pixel, zero texture fetches.
import * as THREE from 'three';

const NOISE = `
  float kgH(vec3 p){ p=fract(p*0.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float kgN(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
    return mix(mix(mix(kgH(i),kgH(i+vec3(1,0,0)),f.x),mix(kgH(i+vec3(0,1,0)),kgH(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(kgH(i+vec3(0,0,1)),kgH(i+vec3(1,0,1)),f.x),mix(kgH(i+vec3(0,1,1)),kgH(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

export const detailUniforms = { kgAmt: { value: 1 }, kgWet: { value: 0 } };

export function patchDetail(root, skip = () => false) {
  const seen = new Set();
  root.traverse((m) => {
    if (!m.isMesh || skip(m)) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (!mat || seen.has(mat) || mat.vertexColors || mat.fog === false) continue;
      if (!(mat.isMeshToonMaterial || mat.isMeshLambertMaterial || mat.isMeshStandardMaterial)) continue;
      seen.add(mat);
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, detailUniforms);
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 kgW; varying vec3 kgNrm;')
          .replace('#include <fog_vertex>', `#include <fog_vertex>
            vec4 kgP = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              kgP = instanceMatrix * kgP;
            #endif
            kgW = (modelMatrix * kgP).xyz; kgNrm = normalize(mat3(modelMatrix) * objectNormal);`);
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>\nvarying vec3 kgW; varying vec3 kgNrm; uniform float kgAmt, kgWet;${NOISE}`)
          .replace('#include <map_fragment>', `#include <map_fragment>
            {
              float big = kgN(kgW * 0.18) * 0.65 + kgN(kgW * 0.55 + 7.3) * 0.35;      // metre-scale drift
              float fine = kgN(kgW * 9.0) - 0.5;                                       // plaster / cloth grain
              float up = abs(kgNrm.y);
              float wall = 1.0 - up;
              // grime: darker and browner near the ground and at the foot of walls
              float base = (1.0 - smoothstep(0.0, 0.9, kgW.y)) * (0.35 + 0.65 * wall);
              // streaks: vertical runs below ledges, only on walls
              float streak = smoothstep(0.55, 0.85, kgN(vec3(kgW.x * 3.1 + kgW.z * 3.1, kgW.y * 0.35, 0.0))) * wall;
              vec3 tint = mix(vec3(1.0), vec3(1.05, 1.0, 0.93), smoothstep(0.55, 0.8, big));   // sun-faded
              tint *= 1.0 - 0.13 * smoothstep(0.35, 0.1, big);                              // damp patch
              tint *= 1.0 - 0.16 * base;
              tint *= 1.0 - 0.10 * streak;
              tint *= 1.0 + fine * 0.07;
              tint *= 1.0 - kgWet * 0.18 * up;                                              // puddled floors read darker
              diffuseColor.rgb *= mix(vec3(1.0), tint, kgAmt);
            }`);
      };
      mat.customProgramCacheKey = () => 'kgDetail';
      mat.needsUpdate = true;
    }
  });
  return seen.size;
}
