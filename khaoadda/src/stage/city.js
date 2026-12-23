// The last thing on the counter is the neighbourhood itself: the real streets around
// Wadala station (OpenStreetMap), as a round slab of plaster. One shop is orange.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CustomBlending, DstColorFactor, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, Sphere, Vector2, Vector3, Vector4, ZeroFactor,
} from 'three';
import { geometry, pack } from './load.js';
import { counterLight } from './day.js';
import { PREMULTIPLIED } from './materials.js';
import { clamp } from './track.js';

const LIN = 'vec3 lin(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }';

/** What the baked light of three hours has in common: how much of each, and the way to this very minute. */
const BLEND = 'uniform vec3 uW, uLift, uLS; uniform float uLamp, uLampS;';

// Under a lamp bright paint turns amber; the tone curve alone would take orange to pink.
const AMBER = /* glsl */ `
  vec3 amber(vec3 c) {
    vec3 e = c * uExp; float m = max(e.r, max(e.g, e.b)), over = max(m - .7, 0.);
    if (over > 0.) { e *= (.7 + .32 * (1. - exp(-over / .32))) / m; e.g += (e.r - e.g) * .46 * (1. - exp(-over)); c = e / uExp; }
    return c;
  }`;

/**
 * Windows are not drawn on, they are cut in. For every point of a wall we follow the line of sight through
 * the opening until it meets a side, the sill or the wall behind, and look back from there towards the sun.
 */
const FACADE = /* glsl */ `
  uniform float uNight;
  struct Cut { float mask, back; vec3 light; };
  Cut cut(vec2 q, vec4 box, float depth, vec3 v, vec3 s, vec3 A, vec3 S, vec2 w) {
    Cut o;
    vec2 a = smoothstep(box.xy - w, box.xy + w, q) * (1. - smoothstep(box.zw - w, box.zw + w, q));
    o.mask = a.x * a.y;
    q = clamp(q, box.xy + .001, box.zw - .001);
    vec2 side = mix(box.xy, box.zw, step(vec2(0.), v.xy)), t2 = (side - q) / (v.xy + sign(v.xy + 1e-6) * 1e-4);
    float t = depth / v.z, ts = min(t2.x, t2.y), d = min(t, ts) * v.z;
    vec2 hit = q + v.xy * min(t, ts);
    o.back = step(t, ts);
    vec3 n = o.back > .5 ? vec3(0, 0, 1) : t2.x < t2.y ? vec3(-sign(v.x), 0, 0) : vec3(0, -sign(v.y), 0);
    // back out through the opening, towards the sun
    vec2 e = hit + s.xy * (d / max(s.z, .02)), p = vec2(.02 + d * .10);
    vec2 b = smoothstep(box.xy - p, box.xy + p, e) * (1. - smoothstep(box.zw - p, box.zw + p, e));
    float deep = d / depth;
    o.light = A * mix(.92, .50, deep) * (n.y < -.5 ? .80 : n.y > .5 ? 1.12 : 1.) + S * (max(dot(n, s), 0.) / max(s.z, .05)) * b.x * b.y * step(.0, s.z);
    return o;
  }
  // c: colour of the wall, L: its light
  vec3 facade(vec3 c, vec3 L, vec3 N, vec2 uv, vec4 id) {
    float n = id.x, lv = id.y, seed = id.z / 255., bay = id.w / 25.;
    vec2 cell = floor(uv), q = fract(uv) * vec2(bay, 3.1), w = fwidth(uv) * vec2(bay, 3.1) * .75;
    float keep = 1. - smoothstep(.35, 1.25, max(w.x, w.y));
    if (cell.x < 0. || cell.x >= n || cell.y >= lv) return c * L;
    vec3 T = vec3(-N.y, N.x, 0.), d = normalize(vWP - cameraPosition);
    vec3 v = vec3(dot(d, T), d.z, max(-dot(d, N), .04)), s = vec3(dot(uSun, T), uSun.z, dot(uSun, N));
    vec3 S = uSunC * .3183 * max(s.z, 0.); S *= smoothstep(.75, 1.15, L.r / max(S.r, 1e-3)); vec3 A = max(L - S, L * .3);
    float r = hash(vec2(cell.x + seed * 91., floor(seed * 37.))), kind = seed;
    vec4 box = vec4(bay * .5 - .78, .95, bay * .5 + .78, 2.35); float depth = .34; bool loggia = false;
    if (seed > .99) { box = vec4(.16, .50, bay - .16, 2.70); depth = .5; }                                   // the station: one long band of glass
    else if (cell.y < .5) { box = vec4(.35, .0, bay - .35, 2.45); depth = 1.3; loggia = true; }              // shops at street level
    else if (r < .30 + kind * .28) { box = vec4(.30, .95, bay - .30, 2.72); depth = 1.15; loggia = true; }   // a balcony on every storey of this bay
    else if (r > .86) { box = vec4(bay * .5 - .42, 1.5, bay * .5 + .42, 2.35); depth = .28; }                // stairs and bathrooms
    Cut k = cut(q, box, depth, v, s, A, S, w);
    vec3 inside = c * k.light;
    if (k.back > .5 && !loggia) inside *= vec3(.74, .70, .68);                                                // glass and dark rooms
    float on = step(1. - uNight * .42, hash(cell + seed * 57.));
    inside += on * k.back * vec3(1.15, .66, .24) * (.50 + .50 * hash(cell * 3.1 + seed)) * (loggia ? .55 : 1.) * uNight;
    vec3 wall = c * L * (1. - (1. - smoothstep(0., .22 + w.y, q.y)) * .05);
    // from far away the openings only make the wall a little darker
    vec3 near = mix(wall, inside, k.mask), dim = c * L * .86 + uNight * .10 * on * vec3(1., .58, .22);
    return mix(dim, near, keep);
  }`;

const GROUND = /* glsl */ `
  uniform sampler2D tG0, tG1, tG2, tG0c, tG1c, tG2c, tLamp; uniform vec4 uRect; uniform vec3 uGS; uniform float uR; ${BLEND}
  vec3 groundLight(vec2 p) {
    vec2 q = p / uR + .5;
    vec3 r = lit(tG0, tG0c, q) * uGS.x * uW.x + lit(tG1, tG1c, q) * uGS.y * uW.y + lit(tG2, tG2c, q) * uGS.z * uW.z;
    vec2 l = (p - uRect.xy) / uRect.z, b = smoothstep(vec2(.5), vec2(.36), abs(l - .5));
    return uTableL * r + texture(tLamp, l).rgb * uLampS * uLamp * b.x * b.y;
  }`;

export async function city({ x, y, tex, mats, small }) {
  const head = await pack('c', small);
  const set = {
    id: 'c', x, times: [head.times[0], head.times[2]], base: head.times.map((h) => counterLight(h, new Vector3())), group: new Group(),
    uT: { value: 0 }, uLift: { value: new Vector3(1, 1, 1) }, uW: { value: new Vector3(1, 0, 0) }, uLamp: { value: 0 }, uNight: { value: 0 },
    top: head.slab,
  };
  // seen from the street: so far back, so far to the right, so high
  const [ox, oy] = head.shop.out;
  const spot = ([px, py], back, right, z) => new Vector3(x + px - ox * back - oy * right, y + py - oy * back + ox * right, head.slab + z);
  set.roof = spot(head.shop.f, 0.105, 0.012, head.shop.h);          // where the flag stands, clear of the sign
  set.steam = spot(head.kadhai, -0.012, 0.034, head.kadhai[2] + 0.012); // it drifts out past the awning
  set.group.position.set(x, y, head.slab);
  const shared = { uW: set.uW, uLift: set.uLift, uLamp: set.uLamp, uNight: set.uNight };
  const [g0, g1, g2, lamp, sign, floor, plaster] = await Promise.all([
    ...[0, 1, 2].map((i) => tex.get(`c_ground_l${i}`, { light: true, half: true })),
    tex.get('c_lamp'), tex.get('sign'), tex.get('c_floor', { light: true, half: true, mips: false }), tex.plaster,
  ]);
  // the shadow of the slab and of its houses on the counter around it
  const [ax, ay, aw] = head.apron;
  set.floor = { map: floor, corner: [x + ax, y + ay, 1 / aw, 1 / aw], steps: head.times, tiles: 3, scale: head.light.c_floor[0] };
  /** How much of each baked hour makes up this minute. */
  set.follow = (L, h) => {
    const [a, b, c] = head.times; const w = set.uW.value;
    if (h < b) { const t = clamp((h - a) / (b - a)); w.set(1 - t, t, 0); } else { const t = clamp((h - b) / (c - b)); w.set(0, 1 - t, t); }
    const m = (k) => set.base[0][k] * w.x + set.base[1][k] * w.y + set.base[2][k] * w.z;
    set.uLift.value.set(L.x / m('x'), L.y / m('y'), L.z / m('z'));
  };

  const ground = {
    tG0: { value: g0 }, tG1: { value: g1 }, tG2: { value: g2 }, tG0c: { value: g0.tint }, tG1c: { value: g1.tint }, tG2c: { value: g2.tint }, tLamp: { value: lamp }, uR: { value: head.region },
    uGS: { value: new Vector3(...head.light.c_ground) }, uLampS: { value: head.light.c_lamp }, uRect: { value: new Vector4(...head.lampRect, 0) },
  };
  const LOCAL = 'vP = position;';
  const builders = {
    // ---------------------------------------------------------------- roads, plots, the rail yard
    land: (m) => new Mesh(geometry(m), mats.make(/* glsl */ `
      in vec3 color; out vec3 vC, vP; ${LIN}
      void main() { vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = normal; vC = lin(color); ${LOCAL} gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
      in vec3 vC, vP; uniform sampler2D tPlaster; ${GROUND}
      void main() {
        vec3 p = texture(tPlaster, vWP.xy * .31).rgb, p2 = texture(tPlaster, vWP.yx * .083 + .37).rgb;
        vec3 c = vC * (1. + (p2.r - .5) * .06 + ((p.b - .5) + (p2.b - .5) * .6) * .10);
        O = done(c * groundLight(vP.xy) * (vN.z < .5 ? .72 : 1.));
      }`, { ...ground, tPlaster: { value: plaster }, ...shared })),
    // ---------------------------------------------------------------- tracks: sleepers in plaster, rails in steel
    tracks: (m) => {
      const mesh = new Mesh(geometry(m), mats.make(/* glsl */ `
        in vec2 uv; out vec2 vUv; out vec3 vP;
        void main() { vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = normal; vUv = uv; ${LOCAL} gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
        in vec2 vUv; in vec3 vP; ${GROUND}
        void main() {
          vec2 w = fwidth(vUv) * .7; float v = abs(vUv.y);
          float sl = fract(vUv.x / .84), a = w.x / .84;
          float sleeper = smoothstep(.0, a * 2., sl) * (1. - smoothstep(.36, .36 + a * 2., sl)); sleeper = mix(sleeper, .38, smoothstep(.12, .45, a)) * (1. - smoothstep(.90 - w.y, .90 + w.y, v));
          float rail = 1. - smoothstep(.045, .045 + w.y * 1.6, abs(v - .59)); rail *= min(1., .09 / max(w.y * 2., .09) + .25);
          vec3 L = groundLight(vP.xy), T = normalize(dFdx(vWP) * dFdy(vUv.x) - dFdy(vWP) * dFdx(vUv.x) + 1e-9), V = normalize(cameraPosition - vWP), H = normalize(V + uSun);
          float g = pow(max(1. - dot(H, T) * dot(H, T), 0.), 60.);
          vec3 steel = vec3(.42, .36, .31) * L + uSunC * g * .85 * smoothstep(.25, .8, lum(L) / lum(uTableL));
          vec3 c = mix(vec3(.545, .420, .290) * L, steel, rail); float k = max(sleeper * .52, rail * .92);
          vec3 q = encode(haze(c, vWP)); O = vec4(q * k, k);
        }`, { ...ground, ...shared }, PREMULTIPLIED));
      mesh.renderOrder = 1;
      return mesh;
    },
    // ---------------------------------------------------------------- houses, bridges, the market, people, the sawn edge
    city: (m) => {
      const wall = !!m.attrs.fid; const lamp = !!m.attrs.lamp;
      return new Mesh(geometry(m), mats.make(/* glsl */ `
        in vec3 l0, l1, l2; ${lamp ? 'in vec3 lamp;' : ''} ${wall ? 'in vec3 color; in vec2 fuv; in vec4 fid;' : ''}
        ${BLEND} out vec3 vC, vL; out vec2 vF; flat out vec4 vId; ${LIN}
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = normal; vC = ${wall ? 'lin(color)' : 'vec3(.880, .807, .701) * 1.04'};
          vL = (lin(l0) * uLS.x * uW.x + lin(l1) * uLS.y * uW.y + lin(l2) * uLS.z * uW.z) * uLift ${lamp ? '+ lin(lamp) * uLampS * uLamp' : ''};
          vF = ${wall ? 'fuv' : 'vec2(0.)'}; vId = ${wall ? 'fid' : 'vec4(0.)'};
          gl_Position = projectionMatrix * viewMatrix * w;
        }`, /* glsl */ `
        in vec3 vC, vL; in vec2 vF; flat in vec4 vId; uniform float uLamp; ${wall ? FACADE + AMBER : ''}
        void main() {
          vec3 c = vC * vL;
          ${wall ? `if (vId.y > 200.) c = amber(c + vC * uLamp * .30);
          else if (vId.x > 0.) c = facade(vC, vL, normalize(vN), vF, vId);
          else c = amber(c);` : ''}
          O = done(c);
        }`, { uLS: { value: new Vector3(...m.ls) }, uLampS: { value: m.lamp ?? 0 }, ...shared }));
    },
    // ---------------------------------------------------------------- trees are sprigs of coriander
    tree: (m) => {
      const base = geometry(m); const g = new InstancedBufferGeometry();
      for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
      g.setIndex(base.index);
      g.setAttribute('at', new InstancedBufferAttribute(new Float32Array(m.at.flat()), 4));
      g.setAttribute('sun', new InstancedBufferAttribute(new Float32Array(m.sun.flat()), 4));
      g.instanceCount = m.at.length;
      return new Mesh(g, mats.make(/* glsl */ `
        in vec3 color; in vec4 at, sun; uniform vec3 uW; uniform float uTime; out vec3 vC; out vec2 vS; ${LIN}
        void main() {
          float a = at.w, bend = position.z * position.z; vec2 cs = vec2(cos(a), sin(a));
          vec3 p = position; p.xy = mat2(cs.x, cs.y, -cs.y, cs.x) * p.xy;
          p.xy += vec2(sin(uTime * .9 + at.x * 3.), cos(uTime * .7 + at.y * 2.3)) * bend * .10;   // the evening breeze
          vec4 w = modelMatrix * vec4(p * at.z + vec3(at.xy, .006), 1.); vWP = w.xyz;
          vN = vec3(mat2(cs.x, cs.y, -cs.y, cs.x) * normal.xy, normal.z); vC = lin(color);
          vS = vec2(dot(sun.xyz, uW), sun.w * mix(.42, 1., smoothstep(.02, .12, position.z)));
          gl_Position = projectionMatrix * viewMatrix * w;
        }`, /* glsl */ `
        in vec3 vC; in vec2 vS;
        void main() {
          vec3 N = normalize(vN), V = normalize(cameraPosition - vWP); if (dot(N, V) < 0.) N = -N;
          float s = dot(N, uSun);
          vec3 through = vC * vec3(1.25, 1.15, .45);
          vec3 c = vC * (skyAmb(N, .6) * vS.y + uTableL * STONE * (.5 - .5 * N.z) * .30 + uSunC * .3183 * max(s, 0.) * vS.x) + through * uSunC * .3183 * max(-s, 0.) * vS.x * .75;
          vec3 R = reflect(-V, N); float F = fresnel(max(dot(N, V), 0.), .04, .4);
          c += F * (skyAmb(R, .5) * vS.y * .7 + uSunC * vS.x * .30 * pow(max(dot(R, uSun), 0.), 14.));
          O = done(c);
        }`, { ...shared }, { side: 2 }));
    },
  };
  const paths = [];
  for (const m of head.m) {
    if (m.kind === 'path') { paths.push(polyline(m.attrs.p.array)); continue; }
    const o = builders[m.kind](m); o.name = m.name; set.group.add(o);
  }

  // ---------------------------------------------------------------- the sign over the orange counter
  const { f, out, w, h } = head.shop;
  const board = new Mesh(new PlaneGeometry(w, 0.0462), mats.make(/* glsl */ `
    in vec2 uv; out vec2 vUv;
    void main() { vec4 q = modelMatrix * vec4(position, 1.); vWP = q.xyz; vN = normal; vUv = uv; gl_Position = projectionMatrix * viewMatrix * q; }`, /* glsl */ `
    in vec2 vUv; uniform sampler2D tSign; uniform float uLamp;
    void main() { vec3 a = texture(tSign, vec2(vUv.x, 1. - vUv.y)).rgb; O = done(a * (uTableL * .75 + uLamp * .8)); }`, { tSign: { value: sign }, ...shared }));
  board.position.set(f[0] + out[0] * 0.0062, f[1] + out[1] * 0.0062, h + 0.0306);
  board.up.set(0, 0, 1);
  board.lookAt(board.position.x + out[0], board.position.y + out[1], board.position.z);
  set.group.add(board);

  // ---------------------------------------------------------------- things that move
  const moving = (geo, count, vertex, fragment, options) => {
    const g = new InstancedBufferGeometry();
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    g.setIndex(geo.index);
    const at = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
    g.setAttribute('at', at);
    g.instanceCount = count;
    const mesh = new Mesh(g, mats.make(vertex, fragment, { uCut: { value: head.rad - 0.003 }, ...shared }, options));
    set.group.add(mesh);
    return at;
  };
  // whatever drives off the slab is sawn at its edge, like everything else
  const PUT = /* glsl */ `
    in vec4 at; out vec3 vO, vNo; out vec2 vAt; out float vI;
    void main() {
      vec3 p = position; vO = p; vNo = normal; vI = float(gl_InstanceID);
      p.xy = mat2(at.z, at.w, -at.w, at.z) * p.xy + at.xy; vAt = p.xy;
      vN = normal; vN.xy = mat2(at.z, at.w, -at.w, at.z) * normal.xy;
      vec4 q = modelMatrix * vec4(p, 1.); vWP = q.xyz;
      gl_Position = projectionMatrix * viewMatrix * q;
    }`;
  const LIT = /* glsl */ `
    in vec3 vO, vNo; in vec2 vAt; in float vI; uniform float uNight, uCut;
    vec3 lit(vec3 N) { return skyAmb(N, .6) * .95 + uTableL * STONE * (.5 - .5 * N.z) * .45 + uSunC * .3183 * max(dot(N, uSun), 0.); }`;
  const CARS = 12;
  const LEN = 0.505;
  // a Mumbai local, twelve cars, turned from the same plaster, with one dark line along it
  const train = moving(carriage(), CARS * 2, PUT, /* glsl */ `${LIT}
    void main() {
      if (dot(vAt, vAt) > uCut * uCut) discard;
      if (!gl_FrontFacing) { O = done(vec3(.10, .06, .04) * uTableL); return; }
      vec3 N = normalize(vN), c = vec3(.90, .82, .70); float side = step(.5, abs(vNo.y)), z = vO.z, u = vO.x, wz = fwidth(z) + 1e-5, wu = fwidth(u) + 1e-5;
      float line = side * smoothstep(.0445 - wz, .0445 + wz, z) * (1. - smoothstep(.0535 - wz, .0535 + wz, z));
      c = mix(c, vec3(.155, .045, .026), line);
      float k = abs(fract(u / .042 + .5) - .5) * .042, win = side * smoothstep(.0645 - wz, .0645 + wz, z) * (1. - smoothstep(.0905 - wz, .0905 + wz, z)) * (1. - smoothstep(.0135 - wu, .0135 + wu, k));
      float door = side * smoothstep(.024 - wz, .024 + wz, z) * (1. - smoothstep(.0935 - wz, .0935 + wz, z)) * (1. - smoothstep(.0165 - wu, .0165 + wu, abs(abs(u) - .125)));
      float dark = max(win, door), top = smoothstep(.5, .9, N.z);
      c *= 1. - top * .10 * smoothstep(.45, .5, abs(fract(u / .099) - .5) * 2.);
      c = mix(c, vec3(.075, .052, .040), dark * .94) * lit(N) * (.45 + .55 * smoothstep(.010, .050, z));
      c += dark * vec3(1., .66, .30) * (.06 + .95 * uNight);
      O = done(c);
    }`, { side: 2 });
  // kaali-peeli: Mumbai's black and yellow taxis
  const TAXIS = small ? 8 : 12;
  const taxi = moving(cab(), TAXIS, PUT, /* glsl */ `${LIT}
    void main() {
      if (dot(vAt, vAt) > uCut * uCut) discard;
      vec3 N = normalize(vN); bool top = vO.z > .0232;
      vec3 c = top ? vec3(.78, .50, .045) : vec3(.030, .027, .026);
      if (vO.z > .0236 && vO.z < .0315 && abs(vNo.z) < .5) c = vec3(.06, .065, .07);
      if (mod(vI, 5.) > 3.5) c = top ? vec3(.80, .74, .66) : vec3(.62, .57, .50);
      c = c * lit(N) + uSunC * .10 * pow(max(dot(reflect(normalize(vWP - cameraPosition), N), uSun), 0.), 24.);
      if (vNo.x > .5 && vO.z < .018 && abs(abs(vO.y) - .013) < .005) c += vec3(1., .80, .48) * uNight * 1.6;
      if (vNo.x < -.5 && vO.z < .020 && abs(abs(vO.y) - .013) < .005) c += vec3(1., .06, .03) * uNight * .9;
      O = done(c);
    }`);
  // long soft shadows for both, multiplied onto the ground
  const shadowOf = (count, length, width, height) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0]), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
    g.setIndex(new BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
    return moving(g, count, /* glsl */ `
      in vec4 at; uniform vec3 uSun; out vec2 vQ, vAt;
      void main() {
        vec2 ax = at.zw, d = -normalize(uSun.xy);
        float len = min(${height.toFixed(3)} / max(uSun.z, .10), .9);
        vec2 p = at.xy + ax * position.x * ${length.toFixed(3)} + mix(-d * ${(width * 0.5).toFixed(3)}, d * (len + ${(width * 0.5).toFixed(3)}), position.y);
        vQ = vec2(position.x + .5, position.y); vAt = p;
        vec4 q = modelMatrix * vec4(p, .0024, 1.); vWP = q.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * q;
      }`, /* glsl */ `
      in vec2 vQ, vAt; uniform float uCut; void main() {
        if (dot(vAt, vAt) > uCut * uCut) discard;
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
  const run = (t, stop) => {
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
      const s = run(time + k * 15 + 6, stops[k]);
      for (let i = 0; i < CARS; i++) put(train, k * CARS + i, paths[k], s - (i + 0.5) * LEN);
    }
    for (let i = 0; i < TAXIS; i++) {
      const road = paths[2 + (i % 2)];
      const s = (i * 5.17 + time * (0.42 + 0.05 * ((i * 7) % 5))) % road.length;
      put(taxi, i, road, s, -0.075);
    }
    trainShadow.array.set(train.array); taxiShadow.array.set(taxi.array);
    train.needsUpdate = taxi.needsUpdate = trainShadow.needsUpdate = taxiShadow.needsUpdate = true;
  };

  set.group.traverse((o) => { o.frustumCulled = false; if (o !== set.group) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  set.bounds = new Sphere(new Vector3(0, 0.4, 0.3), 8.2); // the model is in the picture or it is not: it goes as one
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
/** Flat pieces with one normal each, wound so that they always face outwards. */
function shell() {
  const P = []; const N = []; const I = [];
  return {
    face(points, n) {
      const k = P.length / 3;
      const [a, b, c] = points;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const out = g[0] * n[0] + g[1] * n[1] + g[2] * n[2] > 0;
      const l = Math.hypot(...n);
      for (const p of points) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); }
      for (let i = 1; i < points.length - 1; i++) I.push(k, k + (out ? i : i + 1), k + (out ? i + 1 : i));
    },
    geometry() {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3));
      g.setAttribute('normal', new BufferAttribute(new Float32Array(N), 3));
      g.setIndex(I);
      return g;
    },
  };
}

/** Train car: a rounded roof over straight sides, with its running gear underneath. */
function carriage() {
  const half = 0.0455; const L = 0.2475; const s = shell();
  const prof = [[-half, 0.014], [-half, 0.096], [-half * 0.93, 0.104], [-half * 0.72, 0.1105], [-half * 0.38, 0.1145], [half * 0.38, 0.1145], [half * 0.72, 0.1105], [half * 0.93, 0.104], [half, 0.096], [half, 0.014]];
  for (let i = 0; i < prof.length - 1; i++) {
    const [a, b] = [prof[i], prof[i + 1]];
    s.face([[-L, ...a], [L, ...a], [L, ...b], [-L, ...b]], [0, -(b[1] - a[1]), b[0] - a[0]]);
  }
  for (const x of [-1, 1]) s.face(prof.map((p) => [L * x, ...p]), [x, 0, 0]);
  for (const c of [-0.165, 0.165]) for (const y of [-1, 1]) s.face([[c - 0.045, y * 0.034, 0.002], [c + 0.045, y * 0.034, 0.002], [c + 0.045, y * 0.034, 0.016], [c - 0.045, y * 0.034, 0.016]], [0, y, 0]);
  for (const c of [-0.12, 0, 0.12]) { // the ventilators on the roof
    const [w, d, z0, z1] = [0.016, 0.011, 0.1135, 0.1185];
    s.face([[c - w, -d, z1], [c + w, -d, z1], [c + w, d, z1], [c - w, d, z1]], [0, 0, 1]);
    for (const y of [-1, 1]) s.face([[c - w, y * d, z0], [c + w, y * d, z0], [c + w, y * d, z1], [c - w, y * d, z1]], [0, y, 0]);
    for (const x of [-1, 1]) s.face([[c + x * w, -d, z0], [c + x * w, d, z0], [c + x * w, d, z1], [c + x * w, -d, z1]], [x, 0, 0]);
  }
  return s.geometry();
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


/**
 * The island city beyond the model, for the last picture: three rows of towers, each a clean silhouette,
 * each paler than the one before it. Nothing overlaps within a row, so there is never a box behind a box.
 */
export function skyline({ mats, x, y, small }) {
  let r = 7;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 5; i++) rnd();
  const P = []; const A = []; const I = [];
  const middle = 0.34;
  const quad = (R, a0, a1, z, h, row) => {
    const k = P.length / 3;
    for (const [a, b] of [[a0, z], [a1, z], [a1, h], [a0, h]]) { P.push(x + Math.cos(a) * R, y + Math.sin(a) * R, b); A.push(row, h); }
    I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  [[13, 1.0, 0], [18.5, 1.35, 1], [26, 1.8, 2]].forEach(([R, scale, row]) => {
    let a = middle - 1.25;
    while (a < middle + 1.25) {
      const w = ((0.34 + rnd() * 0.62) * scale) / R; const tall = rnd();
      // towers gather into clusters; between them the city stays low
      const crowd = 0.5 + 0.5 * Math.sin(a * 7.3 + row * 2.1) * Math.cos(a * 3.1 + row);
      let h = scale * (0.42 + rnd() * 0.35 + (tall < 0.25 + crowd * 0.5 ? (0.5 + crowd * 1.5) * Math.pow(rnd(), 0.8) : 0));
      // leave the middle of the picture to the sun
      h *= 1 - 0.30 * Math.exp(-(((a - middle) / 0.22) ** 2));
      const high = h > scale * 1.05; const type = rnd();
      quad(R, a, a + w, 0, h, row);
      if (high && type < 0.34) { quad(R, a + w * 0.16, a + w * 0.84, h, h * 1.09, row); quad(R, a + w * 0.34, a + w * 0.66, h * 1.09, h * 1.15, row); }
      else if (high && type < 0.6) quad(R, a, a + w * 0.55, h, h * 1.13, row);
      else if (high && type < 0.75) { quad(R, a + w * 0.2, a + w * 0.8, h, h * 1.05, row); if (!small) quad(R, a + w * 0.485, a + w * 0.515, h * 1.05, h * 1.24, row); }
      else { const c = 0.18 + rnd() * 0.45; quad(R, a + w * c, a + w * (c + 0.2), h, h + 0.07 * scale, row); if (type > 0.9) quad(R, a + w * (c + 0.26), a + w * (c + 0.34), h, h + 0.045 * scale, row); }
      a += w * (rnd() < 0.72 ? 1 : 1.12 + rnd() * 0.5);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(P), 3));
  g.setAttribute('a', new BufferAttribute(new Float32Array(A), 2));
  g.setIndex(I);
  const mesh = new Mesh(g, mats.make(/* glsl */ `
    in vec2 a; out vec2 vA;
    void main() { vec4 w = modelMatrix * vec4(position, 1.); vWP = w.xyz; vN = vec3(0, 0, 1); vA = vec2(a.x, position.z); gl_Position = projectionMatrix * viewMatrix * w; }`, /* glsl */ `
    in vec2 vA; uniform float uShow;
    void main() {
      vec3 d = normalize(vWP - cameraPosition), h = hazeCol(d);
      // a tower rises out of the haze; it never stands on it
      float k = uShow * smoothstep(.05, 1.5 + vA.x * .5, vA.y) * (.62 - vA.x * .17);
      vec3 c = mix(h, uMid, .15) * vec3(.80, .70, .70);
      O = vec4(encode(c) * k, k);
    }`, { uShow: { value: 0 } }, { ...PREMULTIPLIED, side: 2 }));
  mesh.renderOrder = 1;
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  return mesh;
}
