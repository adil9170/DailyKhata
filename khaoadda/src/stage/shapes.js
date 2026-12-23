// Shapes simple enough to be worked out here instead of being sent: everything turned on a lathe.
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
