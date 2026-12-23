// Backdrop: one triangle behind everything. Haze at the horizon is the same function the
// counter fades into, so there is never a seam between ground and sky.
import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Vector2, Vector4 } from 'three';

export function sky({ mats }) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(9), 3));
  const uniforms = { uUnproject: { value: new Matrix4() }, uDisc: { value: new Vector2(0, 0.05) }, uHalo: { value: new Vector4(0, 1, 0, 0) } };
  const mesh = new Mesh(g, mats.make(/* glsl */ `
    uniform mat4 uUnproject;
    void main() { vec4 p = uUnproject * vec4(position.xy, 1., 1.); vWP = p.xyz / p.w; vN = normal; gl_Position = vec4(position.xy, 1., 1.); }`, /* glsl */ `
    uniform vec2 uDisc; uniform vec4 uHalo;
    void main() {
      vec3 d = normalize(vWP - cameraPosition);
      float h = max(d.z, 0.);
      vec3 c = mix(hazeCol(d), uMid, smoothstep(.0, .30, h));
      c = mix(c, uTop, smoothstep(.12, .78, h));
      float s = dot(d, uSun);
      c = mix(c, uHazeB * 1.06, .55 * pow(max(s, 0.), 26.));
      // sunrise: the air behind the loaf is the brightest thing in the picture, so its edge reads
      if (uHalo.w > 0.) {
        float a = acos(clamp(dot(d, uHalo.xyz), -1., 1.));
        c = mix(c, vec3(1.16, 1.02, .66) / uExp, uHalo.w * exp(-a * a * 6.2));
      }
      // the setting sun: flattened a little by the haze it sinks into
      if (uDisc.x > 0.) {
        vec3 q = d - uSun * s; q.z *= 1.12; float r = length(q) / uDisc.y;
        float disc = step(0., s) * (1. - smoothstep(.94, 1.03, r));
        vec3 hot = mix(vec3(1.15, .50, .085), vec3(1.55, 1.10, .46), smoothstep(-1.1, .7, (d.z - uSun.z) / uDisc.y)) / uExp;
        c = mix(c, hot, disc * uDisc.x);
        c += vec3(1., .42, .12) / uExp * exp(-max(r - 1., 0.) * 1.5) * .26 * uDisc.x * step(0., s);
      }
      O = vec4(encode(c), 1.);
    }`, uniforms, { depthWrite: false }));
  mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.matrixAutoUpdate = false;
  return { mesh, uniforms, update: (camera) => uniforms.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse) };
}
