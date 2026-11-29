// Atmosphere for the town: height fog (haze pools low over the river, plain and
// statue base and thins with altitude, plus an aerial-perspective ground mist that
// builds with distance), soft mist banks at the foot of the Adiyogi plinth, and
// HDR glow for the practical bulbs, windows and fires so bloom picks only them.
// Importing this module patches Three's fog chunks, so import it before any
// material compiles.
import * as THREE from 'three';

// metres: haze sits below FOG_BASE at full strength and halves every FOG_FALL*0.69 m above it
const FOG = { base: 1.5, fall: 22.0, top: 0.62, mist: 0.16, mistD: 240.0 };   // thin: distance stays readable
const f = (v) => v.toFixed(3);

THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
  varying float vFogDepth; varying float vFogY;
#endif`;
// world height without a matrix inverse: view = R (p - eye), so p = R^T mv + eye
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogY = (transpose(mat3(viewMatrix)) * mvPosition.xyz).y + cameraPosition.y;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth; varying float vFogY;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  #endif
  float kgLow = exp( - max( vFogY - ${f(FOG.base)}, 0.0 ) / ${f(FOG.fall)} );
  fogFactor *= mix( ${f(FOG.top)}, 1.0, kgLow );
  fogFactor = max( fogFactor, ${f(FOG.mist)} * kgLow * ( 1.0 - exp( - vFogDepth / ${f(FOG.mistD)} ) ) );
  #ifndef KG_FOGCOL
    #define KG_FOGCOL fogColor
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, KG_FOGCOL, fogFactor );
#endif`;

export const HEIGHT_FOG = FOG;

// soft wide mist banks: camera-facing sprites in the fog colour, drifting slowly
function mistTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 40, 4, 64, 40, 62);
  r.addColorStop(0, 'rgba(255,255,255,0.85)'); r.addColorStop(0.5, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// spots: [x, y, z, width_m, opacity]
export function makeMist(scene, spots) {
  const tex = mistTex(), banks = [];
  for (const [x, y, z, w, op] of spots) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: op, fog: false }));
    s.scale.set(w, w * 0.32, 1); s.position.set(x, y, z); s.renderOrder = 3; s.userData = { x, z, op, ph: x * 0.37 + z * 0.11 };
    scene.add(s); banks.push(s);
  }
  const col = new THREE.Color(), warm = new THREE.Color('#ffd9b0');
  return {
    banks,
    update(t, night = 0, fogAmt = 0) {
      if (scene.fog) col.copy(scene.fog.color).lerp(warm, 0.12 * (1 - night));
      for (const s of banks) {
        const u = s.userData;
        s.position.x = u.x + Math.sin(t * 0.03 + u.ph) * 3.0; s.position.z = u.z + Math.cos(t * 0.021 + u.ph) * 1.5;
        s.material.color.copy(col); s.material.opacity = u.op * (0.35 + 0.3 * night) * (1 + 1.2 * fogAmt);   // light by day, thicker at night and in fog
      }
    },
  };
}

// HDR glow: bulbs, lit windows, fairy lights and flames go past 1.0 at night so the
// HDR bloom threshold catches them and nothing else. Static bulbs are found once
// (small unlit warm spheres); window and fairy materials are re-read after each
// setTimeOfDay because it resets their colours.
export function makeGlow(scene, { dynamic = [], extra = [], gain = 1.5 } = {}) {
  const base = new Map();
  const warmBulb = (m) => m.isMeshBasicMaterial && !m.map && m.fog !== false && !m.transparent && Math.max(m.color.r, m.color.g) > 0.85 && m.color.b < 0.85;
  scene.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || !warmBulb(o.material)) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    if (o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) < 0.3) base.set(o.material, o.material.color.clone());
  });
  for (const m of extra) if (m?.color) base.set(m, m.color.clone());
  const dyn = new Set(dynamic.filter((m) => m?.color));
  let k = 1;
  return {
    count: () => base.size + dyn.size,
    // call right after setTimeOfDay: dynamic colours were just reset to their 0..1 values
    capture() { for (const m of dyn) base.set(m, m.color.clone()); this.apply(); },
    update(night, on = 1) { const nk = 1 + (gain - 1) * night * on; if (Math.abs(nk - k) > 0.01) { k = nk; this.apply(); } },
    apply() { for (const [m, c] of base) { const lit = Math.max(c.r, c.g, c.b) > 0.6 ? k : 1; m.color.copy(c).multiplyScalar(lit); } },
  };
}
