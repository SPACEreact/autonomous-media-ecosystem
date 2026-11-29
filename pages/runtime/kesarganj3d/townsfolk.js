// Procedural voxel townsfolk for Kesarganj: the silent background cast (shirt
// and trousers, sari, kurta pyjama, school uniform, saffron sadhu). Produces the
// same document as tools/stack_character.py, so VoxelPuppet rigs and walks them.
function rng(seed) { return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); }

const SKIN = ['#8a5a3c', '#a06a46', '#b47a52', '#7a4a32', '#c48a60'];
const HAIR = ['#1f1a1a', '#2a2220', '#3a2e28', '#8f9496'];
const SHIRT = ['#e9e2cf', '#7fa6c9', '#c9473a', '#d9a441', '#5d6b4a', '#f1e4c8', '#3f5d6e', '#b07a9a'];
const PANTS = ['#4a4038', '#2f3a4a', '#6b5a48', '#e9e2cf', '#3a3a3a'];
const SARI = [['#c9302a', '#e8b41a'], ['#2f8a7a', '#f2c01a'], ['#7a4fa0', '#e88a1a'], ['#d44a8a', '#f1e4c8'], ['#e88a1a', '#8a2a24'], ['#3f6fb0', '#e8d7bb']];

export const KINDS = ['man', 'woman', 'elder', 'kid', 'sadhu'];

export function makeTownsfolk(seed = 1, kind = 'man') {
  const R = rng(seed * 7919 + 13);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const scale = kind === 'kid' ? 0.72 : kind === 'woman' ? 0.95 : 1;
  const H = Math.round(72 * scale), W = 26, D = 16, cx = 13, cz = 8;
  const y = (f) => Math.round(f * H);
  const palette = [], pidx = new Map();
  const col = (hex) => { if (!pidx.has(hex)) { pidx.set(hex, palette.length); const n = parseInt(hex.slice(1), 16); palette.push([n >> 16, (n >> 8) & 255, n & 255]); } return pidx.get(hex); };
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * k)))); return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join(''); };
  const skin = pick(SKIN), hair = kind === 'elder' || kind === 'sadhu' ? (R() < 0.5 ? '#c9c9c4' : '#8f9496') : pick(HAIR);
  let shirt = pick(SHIRT), pants = pick(PANTS);
  const [sari, border] = pick(SARI);
  if (kind === 'kid') { shirt = '#efe8da'; pants = '#3f5d6e'; }
  if (kind === 'sadhu') { shirt = '#e8701a'; pants = '#e8701a'; }
  if (kind === 'elder') { shirt = '#efe8da'; pants = '#efe8da'; }

  const parts = { head: [], torso: [], upper_arm_r: [], upper_arm_l: [], forearm_r: [], forearm_l: [], leg_r: [], leg_l: [] };
  const seen = new Set();
  const put = (p, x, yy, z, c) => { const k = `${x},${yy},${z}`; if (seen.has(k) || x < 0 || x >= W || z < 0 || z >= D || yy < 0) return; seen.add(k); parts[p].push([x, yy, z, col(c)]); };
  const hipY = y(0.5), neckY = y(0.82), shY = y(0.79), elY = y(0.64), handY = y(0.5), kneeY = y(0.26);

  // head: ellipsoid, hair cap (and a braid for women), eyes, a moustache on some men
  const hc = [cx, y(0.9), cz], hr = [3.6, 4.6, 3.9];
  for (let xx = 0; xx < W; xx++) for (let yy = neckY - 1; yy < H + 2; yy++) for (let z = 0; z < D; z++) {
    const e = ((xx + 0.5 - hc[0]) / hr[0]) ** 2 + ((yy + 0.5 - hc[1]) / hr[1]) ** 2 + ((z + 0.5 - hc[2]) / hr[2]) ** 2;
    if (e > 1) continue;
    const hairy = yy > hc[1] + 1.2 || (z < hc[2] - 1 && yy > hc[1] - 3) || (kind === 'woman' && z < hc[2] && yy > hc[1] - 4);
    put('head', xx, yy, z, hairy ? hair : skin);
  }
  for (const ex of [-1.6, 1.6]) put('head', Math.round(cx + ex - 0.5), Math.round(hc[1]), Math.ceil(hc[2] + hr[2] - 0.6), '#231a16');
  if (kind === 'man' && R() < 0.6 || kind === 'elder') for (let k = -2; k <= 1; k++) put('head', cx + k, Math.round(hc[1] - 2), Math.ceil(hc[2] + hr[2] - 1), kind === 'elder' ? '#c9c9c4' : '#231a16');
  if (kind === 'woman') { for (let yy = y(0.62); yy < hc[1]; yy++) put('torso', cx, yy, Math.round(cz - 4), hair); put('head', cx, Math.round(hc[1] + 1), Math.ceil(hc[2] + hr[2] - 0.6), '#c9302a'); }
  if (kind === 'sadhu') for (let k = -1; k <= 1; k++) put('head', cx + k, Math.round(hc[1] + 1.5), Math.ceil(hc[2] + hr[2] - 0.8), '#c9302a');

  // torso: rounded box, shirt colour, slight shade at the sides
  for (let yy = hipY; yy < neckY; yy++) {
    const wx = yy > shY - 2 ? 5.2 : 4.6, dz = 2.9;
    for (let xx = 0; xx < W; xx++) for (let z = 0; z < D; z++) {
      const e = ((xx + 0.5 - cx) / wx) ** 4 + ((z + 0.5 - cz) / dz) ** 2;
      if (e <= 1) put('torso', xx, yy, z, Math.abs(xx + 0.5 - cx) > wx - 1 ? shade(shirt, 0.86) : shirt);
    }
  }
  // sari: pleated skirt to the ankle with a border, pallu across the chest
  if (kind === 'woman') {
    for (let yy = 1; yy < hipY + 2; yy++) {
      const r = 4.4 + (1 - yy / hipY) * 1.8;
      for (let xx = 0; xx < W; xx++) for (let z = 0; z < D; z++) {
        const d = Math.hypot((xx + 0.5 - cx) / r, (z + 0.5 - cz) / (r * 0.75));
        if (d <= 1 && d > 0.72) put('torso', xx, yy, z, yy < 3 ? border : (xx % 3 === 0 ? shade(sari, 0.88) : sari));
      }
    }
    for (let yy = hipY; yy < neckY; yy++) {
      const xx = Math.round(cx + 4 - (yy - hipY) / (neckY - hipY) * 8);
      for (let k = -1; k <= 1; k++) { put('torso', xx + k, yy, Math.ceil(cz + 3), sari); put('torso', xx + k, yy, Math.ceil(cz + 3) - 1, sari); }
    }
  }
  // kurta / sadhu robe: long hem over the thighs
  if (kind === 'elder' || kind === 'sadhu') {
    for (let yy = kneeY + 3; yy < hipY; yy++) for (let xx = 0; xx < W; xx++) for (let z = 0; z < D; z++) {
      const r = 4.8 + (hipY - yy) * 0.06;
      if (Math.hypot((xx + 0.5 - cx) / r, (z + 0.5 - cz) / 3.2) <= 1) put('torso', xx, yy, z, shirt);
    }
  }
  // limbs: cylinders
  const limb = (p, x0, y0, y1, r, cTop, cBot, split) => {
    for (let yy = y0; yy < y1; yy++) for (let xx = Math.floor(x0 - r); xx <= Math.ceil(x0 + r); xx++) for (let z = Math.floor(cz - r); z <= Math.ceil(cz + r); z++) {
      if (Math.hypot(xx + 0.5 - x0, z + 0.5 - cz) <= r) put(p, xx, yy, z, yy < split ? cBot : cTop);
    }
  };
  const sleeve = kind === 'woman' ? sari : shirt;
  for (const [s, ax] of [['r', cx - 6.4], ['l', cx + 6.4]]) {
    limb('upper_arm_' + s, ax, elY, shY + 1, 1.5, sleeve, kind === 'man' && R() < 0.5 ? sleeve : skin, elY + 4);
    limb('forearm_' + s, ax, handY, elY, 1.4, kind === 'sadhu' || kind === 'elder' ? shirt : skin, skin, handY + 3);
  }
  for (const [s, lx] of [['r', cx - 2.2], ['l', cx + 2.2]]) {
    limb('leg_' + s, lx, 2, hipY, 1.9, kind === 'kid' ? (R() < 0.5 ? pants : '#3f5d6e') : pants, kind === 'kid' ? skin : pants, kind === 'kid' ? kneeY : 0);
    for (let xx = Math.round(lx - 1.5); xx <= Math.round(lx + 1.5); xx++) for (let z = cz - 2; z <= cz + 3; z++) { put('leg_' + s, xx, 0, z, '#3a2a20'); put('leg_' + s, xx, 1, z, z > cz + 1 ? skin : '#3a2a20'); }
  }
  // keep only surface voxels (anything with an empty neighbour)
  for (const p in parts) parts[p] = parts[p].filter(([x, yy, z]) =>
    [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].some(([a, b, c]) => !seen.has(`${x + a},${yy + b},${z + c}`)));
  const J = (x, yy) => [x, yy, cz];
  return {
    name: `${kind}_${seed}`, voxel_m: (kind === 'kid' ? 1.15 : kind === 'woman' ? 1.55 : 1.66) / H, size: [W, H, D], palette,
    joints: {
      torso: { parent: null, at: J(cx, hipY) }, head: { parent: 'torso', at: J(cx, neckY) },
      upper_arm_r: { parent: 'torso', at: J(cx - 6.4, shY) }, upper_arm_l: { parent: 'torso', at: J(cx + 6.4, shY) },
      forearm_r: { parent: 'upper_arm_r', at: J(cx - 6.4, elY) }, forearm_l: { parent: 'upper_arm_l', at: J(cx + 6.4, elY) },
      leg_r: { parent: 'torso', at: J(cx - 2.2, hipY), knee: kneeY }, leg_l: { parent: 'torso', at: J(cx + 2.2, hipY), knee: kneeY },
    },
    parts,
  };
}
