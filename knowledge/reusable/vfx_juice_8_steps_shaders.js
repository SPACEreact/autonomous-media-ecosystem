/**
 * Reusable 8-Step VFX Juice & GLSL Shader Kit
 * Extracted cleanly for Three.js / WebGL channels (`03_bhakti_spiritual`, `04_finance_wealth`, `02_ai_storytelling`).
 */

export const VFX_JUICE_8_STEPS = [
  { step: 0, name: 'Basic Motion', rule: 'Functional base trajectory before polish.' },
  { step: 1, name: 'Charge Up', rule: 'Anticipation phase: inward-spiraling glow particles + scaling energy core + point light ramp.' },
  { step: 2, name: 'Sequential Wave', rule: 'Replace single static object with rapid staggered wave of elements.' },
  { step: 3, name: 'Grow & Overshoot', rule: 'Scale progressively across distance with elastic easeOutBack overshoot.' },
  { step: 4, name: 'Fan Out', rule: 'Add flanking side elements angled outward along perpendicular right vector.' },
  { step: 5, name: 'Ground Interaction', rule: 'Branching ground crack/ripple geometry + kicked-up surface chunks on impact.' },
  { step: 6, name: 'Big Finish', rule: 'Hero burst cluster + additive flash sphere + expanding shockwave ring + damped camera shake + target recoil.' },
  { step: 7, name: 'Top-Down Melt & Shatter', rule: 'Custom GLSL dissolve uniform (uMelt) + gravity-driven bouncing shards.' },
  { step: 8, name: 'Atmospheric Lingering', rule: 'Swirling air sparkles + rising translucent mist sprites + radial fwidth() fading grid floor.' },
];

export function easeOutBack(t) {
  const c1 = 2.1;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/**
 * Custom GLSL Fresnel + Top-Down Dissolve Shader config for THREE.ShaderMaterial.
 * Swap uDeepColor / uCyanColor / uTipColor per channel palette (e.g., emerald for Finance, gold/amber for Bhakti).
 */
export function createCrystalMeltShaderParams(THREE, palette = {}) {
  return {
    transparent: true,
    uniforms: {
      uDeepColor: { value: new THREE.Color(palette.deep ?? 0x0284c7) },
      uCyanColor: { value: new THREE.Color(palette.mid ?? 0x38bdf8) },
      uTipColor: { value: new THREE.Color(palette.tip ?? 0xe0f2fe) },
      uMelt: { value: 0.0 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vHeight;
      void main() {
        vHeight = position.y;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uDeepColor;
      uniform vec3 uCyanColor;
      uniform vec3 uTipColor;
      uniform float uMelt;
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vHeight;
      void main() {
        float cutoff = 1.02 - uMelt * 1.15;
        if (vHeight > cutoff) discard;
        float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float fresnel = pow(max(0.0, 1.0 - ndotv), 2.2);
        vec3 baseCol = mix(uDeepColor, uCyanColor, smoothstep(0.0, 0.75, vHeight));
        vec3 col = mix(baseCol, uTipColor, smoothstep(0.55, 1.0, vHeight) * 0.65 + fresnel * 0.55);
        float meltEdge = smoothstep(cutoff - 0.12, cutoff, vHeight) * step(0.01, uMelt);
        col += uTipColor * meltEdge * 1.1;
        gl_FragColor = vec4(clamp(col, vec3(0.0), vec3(2.2)), uOpacity * 0.94);
      }
    `,
  };
}

/**
 * Anti-aliased fwidth() radial-fading stage floor grid for THREE.ShaderMaterial.
 */
export function createFadingGridShaderParams(THREE, palette = {}) {
  return {
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color(palette.line ?? 0x3b6fa0) },
      uGlowColor: { value: new THREE.Color(palette.center ?? 0x38bdf8) },
      uGridSize: { value: palette.gridSize ?? 1.2 },
      uFadeRadius: { value: palette.fadeRadius ?? 14.5 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uGlowColor;
      uniform float uGridSize;
      uniform float uFadeRadius;
      varying vec3 vWorldPos;
      void main() {
        vec2 coord = vWorldPos.xz / uGridSize;
        vec2 fw = max(fwidth(coord), vec2(1e-4));
        vec2 grid = abs(fract(coord - 0.5) - 0.5) / fw;
        float line = min(grid.x, grid.y);
        float alpha = 1.0 - min(line, 1.0);
        float dist = length(vWorldPos.xz);
        float fade = smoothstep(uFadeRadius, 0.25, dist);
        float centerBoost = smoothstep(1.2, 0.0, dist) * 0.45;
        vec3 col = mix(uColor, uGlowColor, centerBoost);
        gl_FragColor = vec4(col, alpha * fade * 0.62);
      }
    `,
  };
}
