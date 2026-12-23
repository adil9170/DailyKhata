// Builds one dish from its Blender export: geometry, colour, and the light of two hours of the day.
import { Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix3, Matrix4, Mesh, Quaternion, Sphere, Vector3, Vector4 } from 'three';
import { geometry, pack } from './load.js';
import { counterLight } from './day.js';
import { BRONZE, STEEL } from './materials.js';
import { turned } from './shapes.js';

export async function dish({ id, x, tex, mats, shared, small, narrow }) {
  const set = {
    id, x, group: new Group(), breads: [],
    uT: { value: 0 },
    uLift: { value: new Vector3(1, 1, 1) },
    uFall: { value: 1 },
    uNp: { value: 0 },
    uBall: { value: [0, 1, 2, 3, 4].map(() => new Vector3(0, 0, 99)) },
    uEye: { value: new Vector3() },
  };
  if (id === 'r') { set.uSpot = { value: Array.from({ length: 9 }, () => new Vector4(0, 0, 1, 0)) }; set.uBare = { value: 0 }; }
  set.group.position.x = x;
  const L = narrow ? 'S' : 'L'; // the name comes in two sizes, each in its own files
  const [head, word] = await Promise.all([pack(id, small), pack(id + L, small)]);
  set.times = head.times;
  set.base = head.times.map((h) => counterLight(h, new Vector3()));
  set.uEye.value.set(x + head.eye[0], head.eye[1], head.eye[2]);
  const around = small ? 96 : 176;
  const pair = async (name, half, light = true) => {
    const [l0, l1] = await Promise.all([0, 1].map((i) => tex.get(`${id}_${name}_l${i}`, { light, half })));
    return { l0, l1, ls: head.light[`${id}_${name}`], set };
  };
  const add = (m, material, g = geometry(m)) => {
    const mesh = new Mesh(g, material);
    mesh.name = m.name;
    if (m.matrix) {
      mesh.matrix.fromArray(m.matrix);
      mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    }
    set.group.add(mesh);
    return mesh;
  };

  const grains = {};
  const kinds = {
    async metal(m) {
      const plate = m.name === 'plate';
      const np = plate && id === 'p' ? await tex.get('p_plate_np') : null; // the bare plate, before the puri land
      const origin = new Vector3(x + m.matrix[12], m.matrix[13], m.matrix[14]);
      return add(m, mats.metal({ ...(await pair(m.name, false, false)), ...(plate ? BRONZE : STEEL), origin, np }), turned(m.rows, around));
    },
    /** The bowls at the front of the counter are only passed by: one hour of light is enough for them. */
    async props(m) {
      const { base, eye, scale } = head.props;
      const l = await tex.get(`${id}_props`, { half: true });
      const own = { uT: { value: 0 }, uLift: { value: new Vector3() }, uEye: { value: new Vector3(x + eye[0], eye[1], eye[2]) } };
      set.follow = (open) => own.uLift.value.set(open.x / base[0], open.y / base[1], open.z / base[2]);
      m.at.forEach((at, i) => {
        const mesh = add({ name: `${m.name}${i}` }, mats.metal({ l0: l, l1: l, ls: scale, set: own, ...STEEL, origin: new Vector3(x + at[0], at[1], at[2]) }), turned(m.rows, small ? 48 : 80, i, m.at.length));
        mesh.position.set(...at);
      });
    },
    async bread(m) {
      const [light, look] = await Promise.all([pair(m.name, true), shared.bread(m.map)]);
      const q = new Quaternion(m.pose[4], m.pose[5], m.pose[6], m.pose[3]); // Blender puts w first
      const mesh = add(m, mats.bread({ ...light, ...look, rot: new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(q)) }));
      mesh.userData.rest = { at: mesh.position.clone(), turn: mesh.quaternion.clone() };
      set.breads[+m.name.slice(5)] = mesh;
    },
    async gravy(m) { const [light, look] = await Promise.all([pair('gravy', true), shared.gravy(m.map)]); add(m, mats.gravy({ ...light, ...look, pool: id === 'r' })); },
    async garnish(m) { const [light, alb] = await Promise.all([pair('garnish', true), shared.garnish()]); add(m, mats.garnish({ ...light, alb })); },
    async chick(m) { add(m, mats.chick({ ...(await shared.chick()), ls: m.ls, set })); },
    leaf(m) { set.leaves = add(m, mats.leaf({ ls: m.ls, set })); if (set.uSpot) landings(set); },
    vert(m) { add(m, mats.vertex({ ls: m.ls, set })); },
    grain(m) { grains[m.name] = geometry(m); },
    rice(m) { set.rice = m; },
    anim(m) { set.fall = m; },
    async name(m) { set.name = add(m, mats.name(await pair(`name${L}`))); set.width = m.width; },
  };
  const [floor, ledge] = await Promise.all([
    tex.get(`${id}_floor${L}`, { light: true, half: true, mips: false }), tex.get(`${id}_ledge${L}`, { light: true, mips: false }),
    ...[...head.m, ...word.m].map((m) => kinds[m.kind]?.(m)),
  ]);

  // the shadows this dish leaves on the counter, for several hours, one above the other in a single picture
  const [scale, tiles] = head.light[`${id}_floor${L}`];
  const [x0, y0, x1, y1] = head.region;
  set.floor = { map: floor, steps: head.steps, scale, tiles, corner: [x + x0, y0, 1 / (x1 - x0), 1 / (y1 - y0)] };
  set.ledge = { map: ledge, corner: [x + head.ledge.x[0], 1 / (head.ledge.x[1] - head.ledge.x[0])] };
  set.profile = head.ledge;

  if (set.rice) {
    // one grain, thousands of times over. While the plate is still on its way in or out, a simpler grain does
    const each = {};
    for (const k in set.rice.attrs) {
      const { array, size, norm } = set.rice.attrs[k];
      each[k] = new InstancedBufferAttribute(array, size, norm);
    }
    const heap = (grain) => {
      const g = new InstancedBufferGeometry();
      for (const k in grain.attributes) g.setAttribute(k, grain.attributes[k]);
      g.setIndex(grain.index);
      for (const k in each) g.setAttribute(k, each[k]);
      g.instanceCount = set.rice.count;
      g.boundingSphere = new Sphere(new Vector3(-0.5, 0, 0.15), 1.4);
      return g;
    };
    const far = heap(grains.grainS); const close = small ? far : heap(grains.grain);
    const mesh = add({ name: 'rice' }, mats.rice({ ls: set.rice.ls, span: set.rice.span, half: head.grain, set }), close);
    set.detail = (yes) => { mesh.geometry = yes ? close : far; };
  }
  const moving = id === 'p' ? set.breads : [];
  set.group.traverse((o) => { o.frustumCulled = false; o.matrixAutoUpdate = o === set.group || moving.includes(o); if (!o.matrixAutoUpdate) o.updateMatrix(); });
  return set;
}

/** Where each spray of coriander comes to lie and when, so that its shadow can wait for it. */
function landings(set) {
  const { position: p, pid } = set.leaves.geometry.attributes;
  const box = [];
  for (let i = 0; i < p.count; i++) {
    const b = (box[pid.getX(i)] ??= [9, 9, -9, -9]); const x = p.getX(i); const y = p.getY(i);
    b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y);
  }
  /** fall: 0..1 as in the leaf's own shader. sun: towards the sun; the shadow lies on the other side. */
  set.land = (fall, sun) => {
    set.uBare.value = +(fall < 1);
    box.forEach(([x0, y0, x1, y1], i) => {
      const t = Math.min(1, Math.max(0, fall * 1.9 - ((i * 0.618) % 1) * 0.9)); const near = Math.min(1, Math.max(0, (t - 0.5) / 0.44));
      set.uSpot.value[i].set(set.x + (x0 + x1) / 2 - (sun.x / sun.z) * 0.05, (y0 + y1) / 2 - (sun.y / sun.z) * 0.05, Math.hypot(x1 - x0, y1 - y0) / 2 + 0.13, 1 - near * near * (3 - 2 * near));
    });
  };
}
