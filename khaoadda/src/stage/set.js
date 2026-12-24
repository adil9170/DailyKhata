// What stands around the food: painted walls with the street between them, the dish's name in letters as tall as
// the bread, and the red table for the rice. Each layer has its own distance from the lens, so each one travels at its own speed.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, DepthTexture, Group, LessEqualCompare, LinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera,
  PlaneGeometry, UnsignedIntType, Vector3, WebGLRenderTarget,
} from 'three';
import { geometry, pack } from './load.js';
import { PLACE } from './timeline.js';

/** How far behind the middle of the plate things stand, in units of 10 cm. */
export const LETTERS = 4.1;
export const WALL = 9.6;
/** Where the counter ends: right behind the letters, so that they stand against the wall and not against the counter. */
export const BACK = 5.1;
const STREET = 130;

/** Colour of each stretch of wall and of the letters in front of it, exactly as the eye should see them. */
export const PAINT = {
  b: { wall: '#f5dcae', ink: '#c5300c', x: [PLACE.b - 22, PLACE.b + 5.8] },
  p: { wall: '#f08a14', ink: '#fff0d6', x: [PLACE.p - 8.3, PLACE.p + 5.9] },
  r: { wall: '#7d1a0e', ink: '#ffe2b0', x: [PLACE.r - 8.2, PLACE.r + 20] },
};
/** Where the walls end by themselves, before a window asks for more (lay() in stage.js). */
export const ENDS = { b: [...PAINT.b.x], p: [...PAINT.p.x] };
/** The painted table top the rice stands on: x from and to, y from and to. */
export const TABLE = [PLACE.r - 10.6, PLACE.r + 14, -9, 6.4];

/** The ground: black stone all round the kadhai; or the counter as far as BACK, and the table a little further. */
export function ground(kitchen) {
  const g = new BufferGeometry(); const at = []; const index = [];
  for (const [x0, x1, y0, y1] of kitchen ? [[-190, -30, -120, 120]] : [[-30, TABLE[0], -120, BACK], [TABLE[0], TABLE[1], -120, TABLE[3]], [TABLE[1], 190, -120, BACK]]) {
    const i = at.length / 3; at.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0); index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(at.map((_, i) => +(i % 3 === 2))), 3));
  g.setIndex(index);
  return g;
}

function shadowMap(w, h) {
  const t = new WebGLRenderTarget(w, h, { depthTexture: new DepthTexture(w, h, UnsignedIntType), minFilter: NearestFilter, magFilter: NearestFilter });
  Object.assign(t.depthTexture, { compareFunction: LessEqualCompare, minFilter: LinearFilter, magFilter: LinearFilter });
  return t;
}

export async function stand({ renderer, tex, mats, upright, small, counter }) {
  const [head, street, gobo, plaster] = await Promise.all([pack(upright ? 'nS' : 'nL', small), tex.get('street', { mips: false }), tex.get('gobo', { srgb: false }), tex.plaster]);
  const part = Object.fromEntries(head.m.map((m) => [m.name, m]));
  const group = new Group();
  const still = (o) => { o.matrixAutoUpdate = false; o.updateMatrix(); return o; };

  // ---- the street, seen through the gaps: one long picture, unrolled to both sides like a frieze
  const street_ = new Mesh(new PlaneGeometry(1, 1).rotateX(Math.PI / 2), mats.street({ map: street, from: (PAINT.b.x[1] + PAINT.p.x[0]) / 2 }));
  street_.scale.set(520, 1, 90); street_.position.set(20, STREET, -8); street_.renderOrder = -9; street_.frustumCulled = false;
  group.add(still(street_));

  // ---- the walls
  const walls = {};
  for (const id in PAINT) {
    const [a, b] = PAINT[id].x;
    const m = new Mesh(new BoxGeometry(b - a, 1.1, 44), mats.paint({ plaster, gobo }));
    m.position.set((a + b) / 2, WALL + 0.55, 8); m.renderOrder = -2;
    group.add(still(m)); walls[id] = m;
  }

  // ---- the names
  const words = {};
  for (const [name, id] of [['bhature', 'b'], ['puri', 'p']]) {
    const g = geometry(part[name]); const m = new Mesh(g, mats.letters()); m.frustumCulled = false; m.matrixAutoUpdate = false;
    group.add(m); const [em, adv, x0, , z0, x1, , z1] = head.words[name]; words[id] = { m, em, adv, x0, x1, z0, z1, k: 1 };
  }
  // painted on the table: the counter's own light, another colour
  const paint = new Mesh(geometry(part.rice), counter.material.clone()); paint.matrixAutoUpdate = false; paint.frustumCulled = false; paint.renderOrder = -0.9;
  for (const k in counter.material.uniforms) paint.material.uniforms[k] = counter.material.uniforms[k];
  paint.material.uniforms.uPaint = { value: 1 };
  group.add(paint); { const [, adv, x0, y0, , x1, y1] = head.words.rice; words.r = { m: paint, em: 1, adv, x0, x1, z0: y0, z1: y1, k: 1 }; }

  // ---- their shadow, drawn again whenever the sun or the camera's side of the counter has moved on
  const map = shadowMap(small ? 768 : 1280, small ? 320 : 512);
  const eye = new OrthographicCamera(); const c = new Vector3(); const last = { id: '', x: 9, y: 9 };
  const u = counter.material.uniforms; const dark = mats.dark(); const M = new Matrix4();
  function cast(id, sun) {
    const w = words[id]; const on = id === 'b' || id === 'p';
    u.uStand.value.z = +on;
    if (!on || (last.id === id && Math.abs(last.x - sun.x) + Math.abs(last.y - sun.y) < 0.002)) return;
    Object.assign(last, { id, x: sun.x, y: sun.y });
    const e = w.m.matrix.elements; const half = ((w.x1 - w.x0) * w.k) / 2 + 0.3; const tall = (w.z1 - w.z0) * w.k;
    c.set(e[12] + ((w.x0 + w.x1) / 2) * w.k, e[13], (w.z1 * w.k) / 2);
    const h = tall * 0.62 + 0.4;
    Object.assign(eye, { left: -half, right: half, top: h, bottom: -h, near: 0.1, far: 30 });
    eye.up.set(0, 0, 1); eye.position.copy(c).addScaledVector(sun, 15); eye.lookAt(c); eye.updateMatrixWorld(); eye.updateProjectionMatrix();
    M.makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5); u.uCast.value.copy(M).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    u.uStand.value.set(e[13], 0.036, 1, 0); u.uCastSize.value.set(half * 2, h * 2);
    const own = w.m.material; const keep = renderer.getRenderTarget(); const seen = w.m.visible; u.tCast.value = null;
    w.m.material = dark; w.m.visible = true; renderer.setRenderTarget(map); renderer.clear(); renderer.render(w.m, eye); renderer.setRenderTarget(keep);
    w.m.material = own; w.m.visible = seen; u.tCast.value = map.depthTexture;
  }
  for (const id of ['b', 'p']) for (const k of ['tCast', 'uCast', 'uStand', 'uCastSize']) words[id].m.material.uniforms[k] = u[k];

  return {
    group, words, walls,
    /** Moves one end of a wall, 0 its left one, 1 its right one. */
    stretch(id, end, x) {
      const r = PAINT[id].x; const m = walls[id]; if (Math.abs(r[end] - x) < 0.01) return;
      r[end] = x; m.scale.x = (r[1] - r[0]) / m.geometry.parameters.width; m.position.x = (r[1] + r[0]) / 2; still(m); m.updateMatrixWorld();
    },
    /** Puts a word in its place: left end of its first letter at x, one em = k units of its own size. */
    put(id, x, y, k) {
      const w = words[id]; w.k = k;
      if (id === 'r') w.m.matrix.makeScale(k, k, 1).setPosition(x - w.x0 * k, y, 0); else w.m.matrix.makeScale(k, k, k).setPosition(x - w.x0 * k, y, 0);
      w.m.matrixWorldNeedsUpdate = true; last.id = '';
    },
    cast,
  };
}
