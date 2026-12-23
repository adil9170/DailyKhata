// The birds that own the evening here: black kites turning in the warm air beside the drone, and crows on their way home over the roofs.
// Kites are the nearest thing in these pictures and the city the furthest, so they show how high up we are.
import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Vector2 } from 'three';

/** Half a wingspan is 1, x points ahead. Per corner: place, how much of the arm and of the hand it belongs to (they beat one after the other), how light its feathers are. */
function bird() {
  const p = []; const c = []; const idx = []; const put = (x, y, z, arm, hand, light) => { p.push(x, y, z); c.push(arm, hand, light, 0); return p.length / 3 - 1; };
  const rings = [[0.44, 0.004, 0.004, 0.3], [0.385, 0.022, 0.024, 0.5], [0.30, 0.044, 0.046, 0.55], [0.12, 0.074, 0.066, 0.2], [-0.08, 0.066, 0.054, 0.15], [-0.26, 0.034, 0.026, 0.2], [-0.33, 0.020, 0.008, 0.2]]; const K = 6;
  rings.forEach(([x, ry, rz, light], i) => { for (let k = 0; k < K; k++) { const a = (k / K) * Math.PI * 2; put(x, Math.cos(a) * ry, Math.sin(a) * rz - 0.012, 0, 0, light); } if (i) for (let k = 0; k < K; k++) { const a = (i - 1) * K + k; const b = (i - 1) * K + ((k + 1) % K); idx.push(a, b, a + K, b, b + K, a + K); } });
  const t = [put(-0.27, 0.030, 0, 0, 0, 0.3), put(-0.27, -0.030, 0, 0, 0, 0.3), put(-0.545, 0, 0, 0, 0, 0.35), put(-0.62, 0.155, 0, -1, 0, 0.45), put(-0.62, -0.155, 0, -1, 0, 0.45)]; idx.push(t[0], t[1], t[2], t[0], t[2], t[3], t[1], t[4], t[2]);   // a forked tail: the way to tell a kite from everything else up there
  for (const s of [1, -1]) {
    const w = (x, y, light, z = 0) => put(x, y * s, z, Math.min(1, Math.max(0, (y - 0.05) / 0.35)), Math.max(0, (y - 0.40) / 0.6), light); const tri = (...q) => idx.push(...(s > 0 ? q : [q[0], q[2], q[1]]));
    const [a, b, e, f, g, h] = [w(0.19, 0.04, 0.2, 0.02), w(-0.16, 0.04, 0.2, 0.01), w(0.295, 0.40, 0.35), w(-0.205, 0.22, 0.12), w(-0.155, 0.40, 0.12), w(0.235, 0.70, 0.3)]; const k = w(-0.065, 0.68, 0.9); tri(a, f, e); tri(a, b, f); tri(e, f, g); tri(e, g, h); tri(h, g, k);
    [[0.175, 0.965], [0.105, 1.02], [0.025, 1.0], [-0.055, 0.93], [-0.115, 0.83]].forEach(([x, y], i) => { const q = (j) => w(0.235 - 0.30 * j, 0.70 - 0.02 * j, 0.95); tri(q(i / 5), q((i + 1) / 5), w(x, y, 0.05)); });   // five fingers
  }
  return { p, c, idx };
}

export function birds({ make, add, small }) {
  const dice = ((a) => () => { a = (a * 16807) % 2147483647; return a / 2147483647; })(4242); const at = []; const ways = [];
  // two columns of warm air, each beside the way of the drone: centre and phase; radius, turn, half a span, kind
  for (const [x, y, z, r, n] of [[140, 192, 119, 11, 3], [-222, -212, 51, 11, 3]]) for (let i = 0; i < n; i++) { at.push(x + dice() * 8 - 4, y + dice() * 8 - 4, z + i * 4.5 - 4, (i / n) * 6.283 + dice() * 0.8); ways.push(r * (0.75 + 0.5 * dice()), (i === 1 ? -1 : 1) * (0.42 + dice() * 0.12), 0.74 + dice() * 0.08, 0); }
  // and one long loose line of crows, always some of them in the picture
  const n = small ? 22 : 36; for (let i = 0; i < n; i++) { at.push(-150 + (dice() - 0.5) * 6, -64 + (dice() - 0.5) * 26, 50 + dice() * 17, ((i + dice() * 0.9) / n) * 460); ways.push(8.2, 13 + dice() * 3, 0.43 + dice() * 0.05, 1); }
  const { p, c, idx } = bird(); const g = new InstancedBufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array((p.length / 3) * 4), 4)); g.setAttribute('c', new BufferAttribute(new Float32Array(c), 4)); g.setIndex(idx);
  g.setAttribute('at', new InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute('ways', new InstancedBufferAttribute(new Float32Array(ways), 4)); g.instanceCount = at.length / 4;
  const uSky = { value: new Vector2(0, 0) }; // how much higher the kites turn, how many crows have come
  add(g, make(/* glsl */ `
    in vec4 c, at, ways; uniform float uTime; uniform vec2 uSky; out vec3 vP; out float vL; flat out float vK;
    void main() {
      vec3 o = at.xyz, d, u = vec3(0., 0., 1.); float arm, hand, tail = 0., t = uTime, id = at.w * 7.13;
      if (ways.w < .5) { o.z += uSky.x;                                                       // it leans into the turn, holds its wings still, steers with the tail and only now and then beats twice
        float a = at.w + t * ways.y, s = sign(ways.y); o += vec3(cos(a), sin(a), 0.) * ways.x * (1. + .16 * sin(t * .13 + id)); o.z += sin(t * .21 + id) * 1.8; d = vec3(-sin(a), cos(a), 0.) * s; u = normalize(u + vec3(-cos(a), -sin(a), 0.) * (.42 + .10 * sin(t * .5 + id)));
        float beat = smoothstep(.72, .92, sin(t * .43 + id * 1.7)) * sin(t * 9.5 + id); arm = .17 + .34 * beat; hand = -.24 + .30 * smoothstep(.72, .92, sin(t * .43 + id * 1.7)) * sin(t * 9.5 + id - .9); tail = .38 * sin(t * .9 + id) + .16 * sin(t * 2.3 + id);
      } else { d = normalize(vec3(-.93, -.36, 0.)); float s = mod(at.w + t * ways.x, 460.) - 230., w = t * ways.y + id; o += d * s + vec3(.36, -.93, 0.) * sin(t * .5 + id) * 2.6; o.z += sin(t * .7 + id * 2.) * 1.1 - .05 * sin(w); arm = .16 + .50 * sin(w); hand = -.10 + .46 * sin(w - 1.0); }
      vec3 r = normalize(cross(d, u)), q = position; float side = sign(q.y), y = abs(q.y); if (ways.w > .5) { y *= .94; q.x *= 1.06; }
      vec3 k; if (c.x < 0.) { k = vec3(q.x, q.y * cos(tail) * side * side, q.y * sin(tail)); } else { float in_ = min(y, .40), out_ = max(y - .40, 0.) * step(.001, c.x), e = arm * step(.001, c.x), f = e + hand; k = vec3(q.x, side * (in_ * cos(e) + out_ * cos(f)), q.z + in_ * sin(e) + out_ * sin(f)); }
      vP = o + (d * k.x + r * k.y + u * k.z) * ways.z * (ways.w > .5 ? uSky.y : 1.); vL = c.z; vK = ways.w; gl_Position = ways.w > .5 && uSky.y < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(vP, 1.);
    }`, /* glsl */ `
    in vec3 vP; in float vL; flat in float vK;
    void main() {
      vec3 n = normalize(cross(dFdx(vP), dFdy(vP))), V = normalize(cameraPosition - vP); if (dot(n, V) < 0.) n = -n; float nl = dot(n, uSunDir);
      vec3 c = vK > .5 ? mix(vec3(.011, .011, .013), vec3(.042, .040, .042), smoothstep(.40, .55, vL) * step(vL, .6)) : mix(vec3(.050, .031, .018), vec3(.20, .135, .078), vL * vL);
      O = done(c * (ambient(n, 1.) + uSunCol * (max(nl, 0.) + .22 * max(-nl, 0.) * step(vK, .5))) * .3183, vP);
    }`, { uSky }, { side: DoubleSide }), null);
  return uSky.value;
}
