// Shapes simple enough to be worked out here instead of being sent: everything turned on a lathe, and the low wall.
import { BufferAttribute, BufferGeometry } from 'three';

const build = (position, normal, uv, index) => {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(normal), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(new BufferAttribute(new Uint16Array(index), 1));
  return g;
};
const cells = (across, down) => {
  const index = [];
  for (let i = 0; i < across - 1; i++) for (let j = 0; j < down - 1; j++) {
    const a = i * down + j; const b = a + down;
    index.push(a, b, b + 1, a, b + 1, a + 1);
  }
  return index;
};

/** rows: [radius, height, place in the light map, normal outwards, normal upwards]. tile: which band of a shared light map. */
export function turned(rows, around, tile = 0, tiles = 1) {
  const position = []; const normal = []; const uv = [];
  for (let i = 0; i <= around; i++) {
    const a = (i / around) * Math.PI * 2; const c = Math.cos(a); const s = Math.sin(a);
    for (const [r, z, v, nr, nz] of rows) {
      position.push(r * c, r * s, z); normal.push(nr * c, nr * s, nz);
      uv.push(i / around, (tile + Math.min(0.996, Math.max(0.004, v))) / tiles);
    }
  }
  return build(position, normal, uv, cells(around + 1, rows.length));
}

/** The low wall behind the dishes: a long straight run with a half-round end. profile: [y, z] from its foot to the middle of its top. */
export function wall(profile, s, from, to, turn = 28) {
  const n = profile.length;
  const mid = profile[n - 1][0];
  const lean = profile.map((_, i) => {
    const a = profile[Math.max(0, i - 1)]; const b = profile[Math.min(n - 1, i + 1)];
    const y = -(b[1] - a[1]); const z = b[0] - a[0]; const l = Math.hypot(y, z);
    return [y / l, z / l];
  });
  const frames = [[from, 0, -1], [to, 0, -1]];
  for (let i = 1; i <= turn; i++) { const a = (i / turn) * Math.PI; frames.push([to, Math.sin(a), -Math.cos(a)]); }
  const position = []; const normal = []; const uv = [];
  for (const [x, nx, ny] of frames) for (let j = 0; j < n; j++) {
    const off = mid - profile[j][0];
    position.push(x + nx * off, mid + ny * off, profile[j][1]);
    normal.push(nx * -lean[j][0], ny * -lean[j][0], lean[j][1]);
    uv.push(0, s[j]);
  }
  return build(position, normal, uv, cells(frames.length, n));
}
