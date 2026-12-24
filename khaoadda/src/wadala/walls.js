// What the houses are made of. Every bay of every storey is one of 24 pieces of real Mumbai wall (blender/facade.py):
// windows with box grilles, air conditioners, laundry, shop fronts. Each comes with its own sunlight from five directions,
// so grilles, balconies and sunshades throw the shadow this very wall would have at this hour.
import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, SRGBColorSpace, NoColorSpace, UnsignedByteType, DoubleSide } from 'three';

/** Cuts a sheet of tiles into the layers of one texture, so neighbours never bleed into each other in the distance. */
export async function layers(image, cols, rows, rest, { srgb = false, aniso = 1 } = {}) {
  const w = image.width / cols; const h = image.height / rows;
  const c = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }); const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0); const out = new Uint32Array(w * h * cols * rows); let o = 0;
  for (let y = 0; y < rows; y++) {
    await rest(); const src = new Uint32Array(g.getImageData(0, y * h, image.width, h).data.buffer);
    for (let x = 0; x < cols; x++) for (let j = 0; j < h; j++) { const a = j * image.width + x * w; out.set(src.subarray(a, a + w), o); o += w; }
  }
  const t = new DataArrayTexture(new Uint8Array(out.buffer), w, h, cols * rows);
  Object.assign(t, { format: RGBAFormat, type: UnsignedByteType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, generateMipmaps: true, anisotropy: aniso, colorSpace: srgb ? SRGBColorSpace : NoColorSpace });
  t.needsUpdate = true; image.close?.(); return t;
}

export const WALL_VERTEX = /* glsl */ `
  in vec2 uv; in vec4 id; out vec3 vP; out vec4 vN; out vec2 vUv; flat out ivec4 vId;
  void main() { vP = position; vN = normal; vUv = uv; vId = ivec4(id + .5); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;

export const WALL_FRAGMENT = /* glsl */ `
  in vec3 vP; in vec4 vN; in vec2 vUv; flat in ivec4 vId;
  uniform vec3 uPaint[16]; uniform sampler2DArray tWallA, tWallM, tWallO, tWallB; uniform sampler2D tDirt;
  // which piece of wall: every column of windows keeps to its kind from floor to floor, the way houses are built
  int piece(int kind, float lv, vec2 cell, float seed) {
    float col = hash(vec2(cell.x * 1.7 + seed * 3.1, seed)), one = hash(cell * vec2(3.3, 7.1) + seed), way = hash(vec2(seed, 5.));
    if (kind == 2) return 13;
    if (kind == 8) return one < .42 ? 14 : one < .56 ? 15 : 16;
    if (kind == 3) return cell.y < .5 ? (col < .62 ? 23 : 19) : (one < .4 ? 0 : one < .7 ? 20 : 6);
    if (cell.y < .5) {
      if (way < .46) return one < .34 ? 14 : one < .62 ? 15 : one < .86 ? 16 : 17;                 // shops along the street
      return col < .20 ? 17 : col < (lv > 4. ? .72 : .35) ? 18 : 19;
    }
    if (kind == 1) return col < .38 ? 8 : col < .72 ? 9 : col < .86 ? (one < .5 ? 0 : 2) : 5;       // the Parsi colonies: Art Deco
    if (lv > 11.5) return way < .5 ? (col < .55 ? 10 : 11) : (col < .3 ? 12 : col < .7 ? 11 : 3);
    if (way > .93) return 12;
    if (col < .22) return one < .6 ? 3 : 21;
    if (col < .40) return one < .62 ? 4 : one < .85 ? 21 : 3;
    if (col < .52) return 5;
    if (col < .60) return 6;
    return one < .24 ? 0 : one < .46 ? 1 : one < .64 ? 2 : one < .78 ? 7 : one < .90 ? 22 : 20;
  }
  void main() {
    vec3 n = normalize(vN.xyz), V = normalize(cameraPosition - vP); float open = clamp(vN.w, 0., 1.); int kind = vId.w; float seed = float(vId.z);
    vec3 paint = uPaint[int(mod(seed, 16.))]; paint *= .80 + .34 * hash(vec2(seed, 3.)); if (kind == 1) paint = mix(paint, vec3(.72, .60, .40), .5); if (kind == 0 && vId.y > 11) paint = mix(paint, vec3(.66, .62, .55), .65);
    float s = sunlit(vP, n), nl = max(dot(n, uSunDir), 0.); vec2 q = abs(n.z) > .5 ? vP.xy : vec2(dot(vP.xy, vec2(-n.y, n.x)), vP.z);
    vec3 dirt = texture(tDirt, q * vec2(.047, .031) + seed * .37).rgb, dust = texture(tDirt, q * .21 + seed * .11).rgb; vec3 c, o;
    if (kind == 5 || kind == 6 || kind == 7) {
      dirt = texture(tDirt, vP.xy * .035 + seed * .37).rgb; dust = texture(tDirt, vP.xy * .16).rgb;
      if (kind == 6) {                                                                              // sheet metal, cement sheet, tarpaulin
        float t = hash(vec2(seed, 9.)), along = floor(hash(vec2(seed, 2.)) * 2.); vec2 a = vP.xy; float th = hash(vec2(seed, 4.)) * .4; a = mat2(cos(th), sin(th), -sin(th), cos(th)) * a; float r = along > .5 ? a.x : a.y;
        c = t < .46 ? vec3(.40, .385, .36) : t < .66 ? mix(vec3(.38, .34, .30), vec3(.30, .13, .065), smoothstep(.35, .65, dirt.r)) : t < .80 ? vec3(.055, .15, .30) : t < .88 ? vec3(.11, .21, .14) : t < .95 ? vec3(.045, .19, .42) : vec3(.40, .10, .055);
        float w = fwidth(r) * 5.; c *= (.62 + .5 * dust.g + .22 * dirt.b) * (1. + sin(r * 5. * 6.283) * .16 * clamp(1.1 - w * 2., 0., 1.));
      } else {                                                                                      // terraces: cement, waterproofing, white china mosaic, all of it weathered
        float t = hash(vec2(seed, 7.)); c = t < .5 ? vec3(.36, .33, .29) : t < .74 ? vec3(.47, .44, .39) : t < .88 ? vec3(.30, .18, .125) : vec3(.23, .235, .22);
        c *= .46 + .52 * dirt.r + .34 * dust.g; c = mix(c, c * vec3(.42, .43, .42), smoothstep(.56, .80, dirt.g) * .75);
      }
      vec3 L = ambient(n, open) + uSunCol * nl * s; o = c * L * .3183;
    } else {
      float drip = texture(tDirt, vec2(q.x * .11 + seed * .3, q.y * .012)).g, age = .35 + .65 * hash(vec2(seed, 13.));      // rain runs down and leaves its mark
      vec3 worn = paint * (1. - age * (.34 * smoothstep(.42, .85, drip) + .22 * smoothstep(.5, .9, dirt.g))) * (.86 + .24 * dust.r); worn = mix(worn, vec3(.17, .155, .13), age * .30 * smoothstep(.62, .92, dirt.b));
      vec2 cell = floor(vUv); bool bay = vId.x > 0 && cell.x >= 0. && cell.x < float(vId.x) && cell.y < float(vId.y);
      if (bay) {
        int k = piece(kind, float(vId.y), cell, seed); vec2 f = fract(vUv), gx = dFdx(vUv), gy = dFdy(vUv); if (hash(cell * 5.7 + seed) > .5 && k != 14 && k != 15 && k != 16) { f.x = 1. - f.x; gx.x = -gx.x; gy.x = -gy.x; }
        bool turned = f.x != fract(vUv.x); vec3 at = vec3(f, float(k)); vec3 A = textureGrad(tWallA, at, gx, gy).rgb, M = textureGrad(tWallM, at, gx, gy).rgb, O1 = textureGrad(tWallO, at, gx, gy).rgb, O2 = textureGrad(tWallB, at, gx, gy).rgb;
        vec3 T = vec3(-n.y, n.x, 0.); float phi = atan(dot(uSunDir, T), max(dot(uSunDir, n), 1e-3)) * 57.29578; if (turned) phi = -phi;     // the sun, as this wall sees it
        float p = clamp((phi + 68.) / 34., 0., 3.999), i = floor(p), u = p - i; float S5[5] = float[5](O1.g, O1.b, O2.r, O2.g, O2.b); float a = S5[int(i)], b = S5[int(i) + 1]; float S = mix(a * a, b * b, u) * 1.6;
        float sky = O1.r * O1.r * 1.25; c = mix(A, A * worn * 1.75, M.r); if (M.r < .3) c *= .74 + .3 * dust.g;
        o = c * (ambient(n, open) * sky + uSunCol * nl * S * s) * .3183 + c * .3183 * lamplight(vP, n);
        // glass: a little sky, a lot when seen from the side
        vec3 r = reflect(-V, normalize(n + vec3((hash3(cell + seed).xy - .5) * .05, 0.))); float fr = .05 + .95 * pow(1. - max(dot(V, n), 0.), 5.); vec3 m = r.z > -.02 ? mix(hazeAt(r), uHigh, 1. - exp(-max(r.z, 0.) * 3.1)) : uBounce * .3;
        o += M.g * (m * fr * (.3 + .7 * open) + uSunCol * 1.6 * pow(max(dot(r, uDisc), 0.), 220.) * s);
        // when it gets dark, somebody is home
        float home = step(hash(cell * 2.3 + seed * .7), .52); vec3 lamp = mix(vec3(1., .55, .20), vec3(.72, .80, .86), step(.78, hash(cell + seed * 1.3)));
        o += M.b * home * lamp * uDusk * (k >= 14 && k <= 16 ? 1.1 : .55) * (.35 + .65 * (1. - f.y));
      } else o = worn * (ambient(n, open) + uSunCol * nl * s) * .3183 + worn * .3183 * lamplight(vP, n);
    }
    O = done(o, vP);
  }`;
export { DoubleSide };
