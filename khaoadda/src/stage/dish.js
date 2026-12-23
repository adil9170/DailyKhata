// Builds one dish from its Blender export: geometry pack + baked light.
import {
  Group, InstancedBufferAttribute, InstancedBufferGeometry, LatheGeometry, Matrix3, Matrix4, Mesh, Quaternion,
  Vector2, Vector3,
} from 'three';
import { geometry, pack } from './load.js';
import { measured } from './day.js';

const BRONZE = { rough: 0.4, low: new Vector3(0.147, 0.053, 0.023), high: new Vector3(0.485, 0.254, 0.112) };
const STEEL = { rough: 0.22, low: new Vector3(0.74, 0.72, 0.69), high: new Vector3(0.74, 0.72, 0.69) };

export async function dish({ id, x, eye, letters, tex, mats, shared, small, narrow, extra = {} }) {
  const set = {
    id, x, group: new Group(), breads: [],
    uT: { value: 0 },
    uLift: { value: new Vector3(1, 1, 1) },
    uFall: { value: 1 },
    uEye: { value: new Vector3(x + eye[0], eye[1], eye[2]) },
    uOrigin: { value: new Vector3(x, 0, 0) },
    uNp: { value: 0 },
  };
  set.group.position.x = x;
  const L = narrow ? 'S' : 'L'; // the lettering comes in two sizes, each in its own file
  const [head, word] = await Promise.all([pack(id), pack(id + L)]);
  set.times = head.times;
  set.base = head.base.map((c) => new Vector3(...c));
  head.times.forEach((h, i) => measured(h, head.base[i]));
  const scale = head.light;
  const pair = async (name, half) => {
    const [l0, l1] = await Promise.all([
      tex.get(`${id}_${name}_l0`, { half }), tex.get(`${id}_${name}_l1`, { half }),
    ]);
    return { l0, l1, ls: scale[`${id}_${name}`], set };
  };
  const add = (m, material) => {
    const mesh = new Mesh(geometry(m), material);
    mesh.name = m.name;
    if (m.matrix) {
      mesh.matrix.fromArray(m.matrix);
      mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    }
    set.group.add(mesh);
    return mesh;
  };
  const jobs = [...head.m, ...word.m].map(async (m) => {
    switch (m.kind) {
      case 'metal': {
        const look = m.name === 'plate' ? BRONZE : STEEL;
        const np = m.name === 'plate' && extra.empty ? await tex.get(`${id}_plate_np`) : null;
        return add(m, mats.metal({ ...(await pair(m.name)), ...look, np, uNp: np ? set.uNp : undefined }));
      }
      case 'bread': {
        const [light, look] = await Promise.all([pair(m.name, true), shared.bread(m.map)]);
        const rot = new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(new Quaternion(m.pose[4], m.pose[5], m.pose[6], m.pose[3])));
        const mesh = add(m, mats.bread({ ...light, ...look, rot }));
        mesh.userData.pose = m.pose;
        set.breads.push(mesh);
        return mesh;
      }
      case 'gravy': {
        const [light, look] = await Promise.all([pair('gravy', true), shared.gravy(m.map)]);
        return add(m, mats.gravy({ ...light, ...look }));
      }
      case 'chick': return add(m, mats.chick({ ...(await shared.chick()), ls: m.ls, set }));
      case 'leaf': set.leaves = add(m, mats.leaf({ ls: m.ls, set })); return set.leaves;
      case 'vert': return add(m, mats.vertex({ ls: m.ls, set, rough: m.mat === 'onion' ? 0.2 : 0.5, spec: m.mat === 'onion' ? 1.1 : 0.4 }));
      case 'lemon': return add(m, mats.lemon({ ...(await pair('lemon')), alb: await shared.lemon() }));
      case 'grain': if (!set.grain || m.name === (small ? 'grainS' : 'grain')) set.grain = geometry(m); return null;
      case 'rice': set.rice = m; return null;
      case 'letters': {
        const mesh = add(m, mats.letters(await pair(`let${L}`)));
        // two slim posts carry the word
        const h = letters.h * (narrow ? 0.68 : 1) * 0.74;
        const post = new LatheGeometry([[0.058, 0], [0.057, 0.009], [0.017, 0.011], [0.017, h]].map(([r, z]) => new Vector2(r, z)), 20).rotateX(Math.PI / 2);
        for (const k of [-0.36, 0.33]) {
          const p = new Mesh(post, mats.post());
          p.position.set(k * m.width, letters.y + 0.1, 0);
          set.group.add(p);
        }
        return mesh;
      }
      case 'anim': set.frames = m.attrs.pose.array; set.frameCount = m.count / m.objects; return null;
      default: return null;
    }
  });
  const [s0, s1, n0] = await Promise.all([
    tex.get(`${id}_table${L}_l0`), tex.get(`${id}_table${L}_l1`),
    extra.empty ? tex.get(`${id}_table${L}_np`) : null, ...jobs,
  ]);
  set.shadow = { a: s0, b: s1, n: n0, scale: scale[`${id}_table${L}`] };

  if (set.rice) {
    const g = new InstancedBufferGeometry();
    for (const k in set.grain.attributes) g.setAttribute(k, set.grain.attributes[k]);
    g.setIndex(set.grain.index);
    for (const k in set.rice.attrs) {
      const { array, size, norm } = set.rice.attrs[k];
      g.setAttribute(k, new InstancedBufferAttribute(array, size, norm));
    }
    g.instanceCount = set.rice.count;
    const mesh = new Mesh(g, mats.rice({ ls: set.rice.ls, set }));
    mesh.name = 'rice';
    set.group.add(mesh);
  }
  set.group.traverse((o) => { o.frustumCulled = false; o.matrixAutoUpdate = o === set.group || set.breads.includes(o); if (!o.matrixAutoUpdate) o.updateMatrix(); });
  return set;
}
