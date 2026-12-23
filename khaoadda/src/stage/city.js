// The last thing on the counter is the neighbourhood itself: the real streets around
// Wadala station (OpenStreetMap), as a plaster model. One shop is orange.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CustomBlending, DstColorFactor, DynamicDrawUsage, Group,
  InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, Vector2, Vector3, Vector4, ZeroFactor,
} from 'three';
import { geometry, pack } from './load.js';
import { measured } from './day.js';
import { FLOOR, PREMULTIPLIED } from './materials.js';

const LIN = 'vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }';

export async function city({ x, y, tex, mats, small }) {
  const head = await pack('c');
  head.times.forEach((h, i) => measured(h, head.base[i]));
  const set = {
    id: 'c', x, times: head.times, base: head.base.map((c) => new Vector3(...c)), group: new Group(),
    uT: { value: 0 }, uLift: { value: new Vector3(1, 1, 1) }, uLamp: { value: 0 }, uNight: { value: 0 },
    shop: new Vector3(x + head.shop.f[0], y + head.shop.f[1], head.shop.h),
  };
  set.group.position.set(x, y, 0);
  const shared = { uT: set.uT, uLift: set.uLift, uLamp: set.uLamp, uNight: set.uNight };
  const [g0, g1, alb, lamp, sign] = await Promise.all([
    tex.get('c_ground_l0', { half: true }), tex.get('c_ground_l1', { half: true }),
    tex.get('c_ground_alb', { half: true, aniso: true }), tex.get('c_lamp'), tex.get('sign'),
  ]);

  // ---------------------------------------------------------------- ground
  const R = head.region;
  const ground = new Mesh(new PlaneGeometry(R, R, 1, 1), mats.make(/* glsl */ `
    in vec2 uv; out vec2 vUv;
    void main() { vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = vec3(0, 0, 1); vUv = uv; gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
    in vec2 vUv; uniform sampler2D tAlb, tG0, tG1, tLamp, tPlaster; uniform vec2 uGS; uniform vec4 uRect; uniform float uT, uLamp, uLampS;
    void main() {
      vec2 e = smoothstep(vec2(.5), vec2(.40), abs(vUv - .5)); float k = e.x * e.y;
      vec3 p2 = texture(tPlaster, vWP.yx * .043 + .37).rgb;
      vec3 a = mix(COUNTER, texture(tAlb, vUv).rgb, k) * (1. + (p2.r - .5) * .075);
      vec3 r = mix(vec3(1.), mix(texture(tG0, vUv).rgb * uGS.x, texture(tG1, vUv).rgb * uGS.y, uT), k);
      vec2 q = (vWP.xy - uRect.xy) / uRect.z; vec2 b = smoothstep(vec2(.5), vec2(.36), abs(q - .5));
      vec3 l = texture(tLamp, q).rgb * uLampS * uLamp * b.x * b.y;
      O = vec4(encode(haze(a * (uTableL * r + l), vWP)), 1.);
    }`, {
    tAlb: { value: alb }, tG0: { value: g0 }, tG1: { value: g1 }, tLamp: { value: lamp }, tPlaster: { value: await tex.plaster },
    uGS: { value: new Vector2(...head.light.c_ground) }, uLampS: { value: head.light.c_lamp },
    uRect: { value: new Vector4(x + head.lampRect[0], y + head.lampRect[1], head.lampRect[2], 0) }, ...shared,
  }, FLOOR));
  ground.renderOrder = -0.5;
  set.group.add(ground);

  // ---------------------------------------------------------------- buildings, bridges, market, trees
  const model = (m) => {
    const facade = m.name === 'blocks' || m.name === 'struct' || m.name === 'market';
    return new Mesh(geometry(m), mats.make(/* glsl */ `
      in vec3 color, l0, l1, lamp; ${facade ? 'in vec3 fuv;' : ''}
      uniform vec2 uLS; uniform float uT, uLamp, uLampS; uniform vec3 uLift; out vec3 vC, vL, vF; flat out float vId; ${LIN}
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = normal; vC = lin(color);
        vL = mix(lin(l0) * uLS.x, lin(l1) * uLS.y, uT) * uLift + lin(lamp) * uLampS * uLamp;
        vF = ${facade ? 'fuv' : 'vec3(0., 0., -1.)'}; vId = vF.z; // flat: a window is on or off, never half
        gl_Position = projectionMatrix * viewMatrix * w;
      }`, /* glsl */ `
      in vec3 vC, vL, vF; flat in float vId; uniform float uNight, uLamp;
      void main() {
        vec3 c = vC * vL;
        ${facade ? /* glsl */ `
        if (vF.z > 1.5) c += vC * uLamp * .30;
        // under a lamp, bright paint turns amber; the tone curve alone would take orange to pink
        vec3 e = c * uExp; float m = max(e.r, max(e.g, e.b)), over = max(m - .7, 0.);
        if (over > 0.) { e *= (.7 + .32 * (1. - exp(-over / .32))) / m; e.g += (e.r - e.g) * .46 * (1. - exp(-over)); c = e / uExp; }
        if (vF.z > .01 && vF.z < 1.) {
          // storeys, sunshades and windows, cut into the plaster
          vec2 s = vec2(3.3, 3.1), f = vF.xy / s, id = floor(f), q = fract(f), w = fwidth(f);
          float keep = 1. - smoothstep(.18, .55, max(w.x, w.y));
          vec2 lo = smoothstep(vec2(.20, .28) - w, vec2(.20, .28) + w, q), hi = 1. - smoothstep(vec2(.80, .78) - w, vec2(.80, .78) + w, q);
          float win = lo.x * lo.y * hi.x * hi.y * keep;
          float shade = smoothstep(.62, .78, q.y);
          c *= 1. - win * (.40 + .28 * shade);
          float ledge = smoothstep(.80 - w.y, .80 + w.y, q.y) * (1. - smoothstep(.87 - w.y, .87 + w.y, q.y)) * keep;
          c *= 1. + ledge * .10;
          c *= 1. - (1. - smoothstep(0., .05 + w.y, q.y)) * .16 * keep;
          float on = step(1. - uNight * .34, hash(id + vId * 57.));
          c += win * on * vec3(1.05, .60, .22) * (.55 + .45 * hash(id * 3.1)) * (1. - .45 * shade) * .85;
        }
        ` : /* glsl */ `
        vec3 V = normalize(cameraPosition - vWP); c += vC * uSunC * .10 * pow(max(dot(-V, uSun), 0.), 3.);`}
        // the last rows of houses melt back into the counter they stand on
        c = mix(c, COUNTER * uTableL, smoothstep(16., 21., length(vWP - cameraPosition)));
        O = vec4(encode(haze(c, vWP)), 1.);
      }`, { uLS: { value: new Vector2(...m.ls) }, uLampS: { value: m.lamp }, ...shared }, facade ? {} : { side: 2 }));
  };
  const paths = [];
  for (const m of head.m) {
    if (m.kind === 'city') { const o = model(m); o.name = m.name; set.group.add(o); }
    if (m.kind === 'path') paths.push(polyline(m.attrs.p.array));
  }

  // ---------------------------------------------------------------- the sign over the orange counter
  const { c, f, out, along, w, h } = head.shop;
  const board = new Mesh(new PlaneGeometry(w * 1.0, 0.0462), mats.make(/* glsl */ `
    in vec2 uv; out vec2 vUv;
    void main() { vec4 q = modelMatrix * vec4(position, 1.); vWP = q.xyz; vN = normal; vUv = uv; gl_Position = projectionMatrix * viewMatrix * q; }`, /* glsl */ `
    in vec2 vUv; uniform sampler2D tSign; uniform float uLamp;
    void main() { vec3 a = texture(tSign, vec2(vUv.x, 1. - vUv.y)).rgb; O = vec4(encode(haze(a * (uTableL * .75 + uLamp * .8), vWP)), 1.); }`, { tSign: { value: sign }, ...shared }));
  board.position.set(f[0] + out[0] * 0.0062, f[1] + out[1] * 0.0062, h + 0.0294);
  board.up.set(0, 0, 1);
  board.lookAt(board.position.x + out[0], board.position.y + out[1], board.position.z);
  set.group.add(board);
  void c; void along;

  // ---------------------------------------------------------------- things that move
  const moving = (geo, count, vertex, fragment, options) => {
    const g = new InstancedBufferGeometry();
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(geo.index);
    const at = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
    g.setAttribute('at', at);
    g.instanceCount = count;
    const mesh = new Mesh(g, mats.make(vertex, fragment, shared, options));
    set.group.add(mesh);
    return at;
  };
  const PLACE = /* glsl */ `
    in vec4 at; out vec3 vO; out vec3 vNo; out float vI;
    void main() {
      vec3 p = position; vO = p; vNo = normal; vI = float(gl_InstanceID);
      p.xy = mat2(at.z, at.w, -at.w, at.z) * p.xy + at.xy;
      vN = normal; vN.xy = mat2(at.z, at.w, -at.w, at.z) * normal.xy;
      vec4 q = modelMatrix * vec4(p, 1.); vWP = q.xyz;
      gl_Position = projectionMatrix * viewMatrix * q;
    }`;
  const LIT = /* glsl */ `
    in vec3 vO; in vec3 vNo; in float vI; uniform float uNight;
    vec3 lit(vec3 N) { return skyAmb(N) * .95 + uTableL * COUNTER * (.5 - .5 * N.z) * .45 + uSunC * .3183 * max(dot(N, uSun), 0.); }`;
  // a Mumbai local, twelve cars, in the old cream and maroon
  const CARS = 12;
  const LEN = 0.505;
  const train = moving(carriage(), CARS * 2, PLACE, /* glsl */ `${LIT}
    void main() {
      vec3 N = normalize(vN); vec3 c = vec3(.86, .77, .63);
      float side = step(.5, abs(vNo.y)), z = vO.z, u = vO.x;
      float band = smoothstep(.045, .047, z) * (1. - smoothstep(.058, .060, z)) * side;
      c = mix(c, vec3(.23, .035, .030), band);
      float a = fwidth(u) + 1e-5, k = fract(u / .042 + .5), win = side * smoothstep(.066, .068, z) * (1. - smoothstep(.092, .094, z)) * smoothstep(.16, .22, k) * (1. - smoothstep(.78, .84, k));
      float door = side * smoothstep(.030, .032, z) * (1. - smoothstep(.092, .094, z)) * step(abs(abs(u) - .125), .018);
      float dark = max(win, door) * (1. - smoothstep(.012, .03, a));
      c = mix(c, vec3(.045, .034, .030), dark);
      c = c * lit(N) * (.62 + .38 * smoothstep(.0, .06, z));
      c += dark * vec3(1., .66, .30) * (.10 + .85 * uNight);
      O = vec4(encode(haze(c, vWP)), 1.);
    }`);
  // kaali-peeli: Mumbai's black and yellow taxis
  const TAXIS = small ? 8 : 12;
  const taxi = moving(cab(), TAXIS, PLACE, /* glsl */ `${LIT}
    void main() {
      vec3 N = normalize(vN); bool top = vO.z > .0232;
      vec3 c = top ? vec3(.78, .50, .045) : vec3(.030, .027, .026);
      if (vO.z > .0236 && vO.z < .0315 && abs(vNo.z) < .5) c = vec3(.06, .065, .07);
      if (mod(vI, 5.) > 3.5) c = top ? vec3(.80, .74, .66) : vec3(.62, .57, .50);
      c = c * lit(N) + uSunC * .10 * pow(max(dot(reflect(normalize(vWP - cameraPosition), N), uSun), 0.), 24.);
      if (vNo.x > .5 && vO.z < .018 && abs(abs(vO.y) - .013) < .005) c += vec3(1., .80, .48) * uNight * 1.6;
      if (vNo.x < -.5 && vO.z < .020 && abs(abs(vO.y) - .013) < .005) c += vec3(1., .06, .03) * uNight * .9;
      O = vec4(encode(haze(c, vWP)), 1.);
    }`);
  // long soft shadows for both, multiplied onto the ground
  const shadowOf = (count, length, width, height) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0]), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
    g.setIndex(new BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
    return moving(g, count, /* glsl */ `
      in vec4 at; uniform vec3 uSun; out vec2 vQ;
      void main() {
        vec2 ax = at.zw, d = -normalize(uSun.xy);
        float len = min(${height.toFixed(3)} / max(uSun.z, .10), .9);
        vec2 p = at.xy + ax * position.x * ${length.toFixed(3)} + mix(-d * ${(width * 0.5).toFixed(3)}, d * (len + ${(width * 0.5).toFixed(3)}), position.y);
        vQ = vec2(position.x + .5, position.y);
        vec4 q = modelMatrix * vec4(p, .0032, 1.); vWP = q.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * q;
      }`, /* glsl */ `
      in vec2 vQ; void main() {
        float k = (1. - smoothstep(.25, 1., vQ.y)) * smoothstep(0., .04, vQ.x) * smoothstep(1., .96, vQ.x) * smoothstep(0., .08, vQ.y);
        O = vec4(vec3(1.) - vec3(.42, .36, .30) * k, 1.);
      }`, { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: DstColorFactor, blendDst: ZeroFactor });
  };
  const trainShadow = shadowOf(CARS * 2, LEN, 0.09, 0.115);
  const taxiShadow = shadowOf(TAXIS, 0.1, 0.042, 0.036);

  const put = (attr, i, path, s, offset = 0) => {
    const p = path.at(s);
    attr.array[i * 4] = p[0] - p[3] * offset; attr.array[i * 4 + 1] = p[1] + p[2] * offset;
    attr.array[i * 4 + 2] = p[2]; attr.array[i * 4 + 3] = p[3];
  };
  // arrive, wait at the platform, leave: one natural speed curve per train
  const run = (t, path, stop) => {
    const T = 30;
    t = ((t % T) + T) % T;
    const travel = 13.5;
    if (t < 11) return stop - travel * Math.pow(1 - t / 11, 2.1);
    if (t < 16) return stop;
    return stop + travel * Math.pow(Math.min(1, (t - 16) / 11), 2.1);
  };
  const stops = [paths[0].near(1.35, 3.55) + (CARS * LEN) / 2, paths[1].near(0.95, 3.4) + (CARS * LEN) / 2];
  set.update = (time) => {
    for (let k = 0; k < 2; k++) {
      const s = run(time + k * 15 + 6, paths[k], stops[k]);
      for (let i = 0; i < CARS; i++) put(train, k * CARS + i, paths[k], s - (i + 0.5) * LEN);
    }
    for (let i = 0; i < TAXIS; i++) {
      const road = paths[2 + (i % 2)];
      const s = (i * 5.17 + time * (0.42 + 0.05 * ((i * 7) % 5))) % road.length;
      put(taxi, i, road, s, i % 2 ? -0.075 : -0.075);
    }
    trainShadow.array.set(train.array); taxiShadow.array.set(taxi.array);
    train.needsUpdate = taxi.needsUpdate = trainShadow.needsUpdate = taxiShadow.needsUpdate = true;
  };

  set.group.traverse((o) => { o.frustumCulled = false; if (o !== set.group) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  return set;
}

function polyline(xy) {
  const n = xy.length / 2;
  const s = new Float32Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(xy[i * 2] - xy[i * 2 - 2], xy[i * 2 + 1] - xy[i * 2 - 1]);
  const out = [0, 0, 1, 0];
  const step = s[n - 1] / (n - 1);
  return {
    length: s[n - 1],
    at(d) {
      let i = Math.min(n - 2, Math.max(0, Math.floor(d / step)));
      while (i > 0 && s[i] > d) i--;
      while (i < n - 2 && s[i + 1] < d) i++;
      const t = (d - s[i]) / (s[i + 1] - s[i]);
      const j = i * 2;
      const dx = xy[j + 2] - xy[j];
      const dy = xy[j + 3] - xy[j + 1];
      const l = Math.hypot(dx, dy);
      out[0] = xy[j] + dx * t; out[1] = xy[j + 1] + dy * t; out[2] = dx / l; out[3] = dy / l;
      return out;
    },
    near(x, y) {
      let best = 0; let m = Infinity;
      for (let i = 0; i < n; i++) { const d = (xy[i * 2] - x) ** 2 + (xy[i * 2 + 1] - y) ** 2; if (d < m) { m = d; best = i; } }
      return s[best];
    },
  };
}

/** Train car: rounded-roof section swept along x. */
function carriage() {
  const half = 0.0455;
  const prof = [[-half, 0.012], [-half, 0.098], [-half * 0.82, 0.110], [-half * 0.4, 0.1165], [half * 0.4, 0.1165], [half * 0.82, 0.110], [half, 0.098], [half, 0.012]];
  const L = 0.2475;
  const P = []; const N = []; const I = [];
  for (let i = 0; i < prof.length - 1; i++) {
    const [a, b] = [prof[i], prof[i + 1]];
    const ny = -(b[1] - a[1]); const nz = b[0] - a[0]; const l = Math.hypot(ny, nz); const k = P.length / 3;
    P.push(-L, a[0], a[1], L, a[0], a[1], L, b[0], b[1], -L, b[0], b[1]);
    for (let j = 0; j < 4; j++) N.push(0, ny / l, nz / l);
    I.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  for (const sx of [-1, 1]) {
    const k = P.length / 3;
    for (const p of prof) { P.push(L * sx, p[0], p[1]); N.push(sx, 0, 0); }
    for (let i = 1; i < prof.length - 1; i++) I.push(k, sx > 0 ? k + i + 1 : k + i, sx > 0 ? k + i : k + i + 1);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3));
  g.setIndex(I);
  return g;
}

function cab() {
  const body = new BoxGeometry(0.1, 0.042, 0.018).translate(0, 0, 0.0145);
  const roof = new BoxGeometry(0.052, 0.036, 0.0125).translate(-0.006, 0, 0.0295);
  const g = new BufferGeometry();
  for (const k of ['position', 'normal']) {
    const a = new Float32Array(body.attributes[k].array.length + roof.attributes[k].array.length);
    a.set(body.attributes[k].array); a.set(roof.attributes[k].array, body.attributes[k].array.length);
    g.setAttribute(k, new BufferAttribute(a, 3));
  }
  // lean the glass in
  const p = g.attributes.position.array;
  for (let i = body.attributes.position.count; i < p.length / 3; i++) if (p[i * 3 + 2] > 0.034) { p[i * 3] = p[i * 3] * 0.72 - 0.002; p[i * 3 + 1] *= 0.84; }
  const n = body.attributes.position.count;
  g.setIndex([...body.index.array, ...[...roof.index.array].map((i) => i + n)]);
  return g;
}

/** Far towers in the haze: only ever a silhouette. */
export function skyline({ mats, at, count, seed: s0 = 11 }) {
  const box = new BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
  const g = new InstancedBufferGeometry();
  for (const k of ['position', 'normal']) g.setAttribute(k, box.attributes[k]);
  g.setIndex(box.index);
  let r = s0;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  rnd(); rnd();
  const a = new Float32Array(count * 4); const b = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const q = at(rnd, i);
    a.set([q.x, q.y, q.w, q.d], i * 4); b.set([q.h, q.yaw, q.f], i * 3);
  }
  g.setAttribute('ia', new InstancedBufferAttribute(a, 4)); g.setAttribute('ib', new InstancedBufferAttribute(b, 3));
  g.instanceCount = count;
  const mesh = new Mesh(g, mats.make(/* glsl */ `
    in vec4 ia; in vec3 ib; out float vFade, vH;
    void main() {
      float c = cos(ib.y), s = sin(ib.y); vec2 p = mat2(c, s, -s, c) * (position.xy * ia.zw) + ia.xy;
      vec4 w = vec4(p, position.z * ib.x, 1.); vWP = w.xyz; vN = vec3(mat2(c, s, -s, c) * normal.xy, normal.z); vFade = ib.z; vH = position.z * ib.x;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`, /* glsl */ `
    in float vFade, vH;
    void main() {
      vec3 d = normalize(vWP - cameraPosition), h = hazeCol(d);
      vec3 N = normalize(vN);
      vec3 lit = COUNTER * (uTableL * .55 + uSunC * .16 * max(dot(N, uSun), 0.));
      float k = vFade * smoothstep(0., 1.5, vH);   // nothing at the foot: a tower rises out of the haze, it never stands on it
      O = vec4(encode(mix(h, lit, .5) * .86) * k, k);
    }`, {}, PREMULTIPLIED));
  mesh.renderOrder = 1;
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  return mesh;
}
