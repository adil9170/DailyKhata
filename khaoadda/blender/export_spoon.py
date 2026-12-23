"""the spoon as one picture with four on top of each other: colour (square root, linear light, carried on past the outline), coverage, the shadow under it, height. export_spoon.py [tag] [gain]"""
import bpy, numpy as np, cv2, json, os, sys
tag = sys.argv[1] if len(sys.argv) > 1 else ''; gain = float(sys.argv[2]) if len(sys.argv) > 2 else 1.; W = '../public/a/'; Q = 88
def exr(n): im = bpy.data.images.load(os.path.abspath(n)); w, h = im.size; b = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(b); return b.reshape(h, w, 4)[::-1].copy()
def fill(c, a, e=.35):
    P = [(c * a[..., None], a[..., None])]
    while min(P[-1][0].shape[:2]) > 2: x, y = P[-1]; q = cv2.resize(y, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA); r = cv2.resize(x, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA); P.append((r.reshape(*q.shape[:2], -1), q.reshape(*q.shape[:2], 1)))
    out = P[-1][0] / np.maximum(P[-1][1], 1e-4)
    for x, y in P[-2::-1]: up = cv2.resize(out, (x.shape[1], x.shape[0]), interpolation=cv2.INTER_LINEAR).reshape(x.shape); k = np.clip(y / e, 0, 1); out = x / np.maximum(y, 1e-4) * k + up * (1 - k)
    return out
A, B, a = np.minimum(exr(f'out/spoon{tag}_with.exr')[..., :3], 3.4 / gain), exr(f'out/spoon{tag}_without.exr')[..., :3], np.clip(exr(f'out/spoon{tag}_cover.exr')[..., 3], 0, 1); Z = np.load(f'out/spoon{tag}.npz'); h, w = a.shape; w4, h4 = w // 4 * 4, h // 4 * 4; lum = lambda c: c @ np.array([.2126, .7152, .0722], np.float32)
full = (cv2.erode(a, np.ones((3, 3))) > .97).astype(np.float32); c = fill(A * gain, full); s = float(np.ceil(np.percentile(c[full > 0], 99.7) * 20) / 20)
free = (cv2.dilate(a, np.ones((7, 7))) < .01).astype(np.float32); r = cv2.GaussianBlur(lum(A), (0, 0), 2.) / np.maximum(cv2.GaussianBlur(lum(B), (0, 0), 2.), 1e-4); r = fill(np.minimum(r, 1.)[..., None], free)[..., 0]; r = cv2.GaussianBlur(r, (0, 0), w / 700)
y, x = np.mgrid[0:h, 0:w]; e = np.clip(np.minimum.reduce([x, w - 1 - x, y, h - 1 - y]) / (w * .035), 0, 1); r = 1 - (1 - r) * (e * e * (3 - 2 * e)); r = np.clip(np.where(r > .985, 1, r), .05, 1) ** (1 / 2.3)
z = Z['h']; ok = (z > -5).astype(np.float32); z = fill(np.where(ok > 0, z, 0)[..., None].astype(np.float32), ok, .9)[..., 0]; lo, hi = float(z[ok > 0].min()), float(z[ok > 0].max()); z = cv2.resize(cv2.GaussianBlur(z, (0, 0), .8), (w, h), interpolation=cv2.INTER_CUBIC); g = lambda v: np.repeat(np.clip(v, 0, 1)[..., None], 3, -1)
im = np.vstack([cv2.resize(p.astype(np.float32), (w4, h4), interpolation=cv2.INTER_AREA) for p in (np.sqrt(np.clip(c / s, 0, 1)), g(a), g(r), g((z - lo) / (hi - lo)))]); im = (np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)[..., ::-1]
for m, k in (('', 1), ('.m', 2)): cv2.imwrite(f'{W}r_spoon{m}.webp', im if k == 1 else cv2.resize(im, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, Q])
json.dump(dict(size=[round(float(v), 4) for v in Z['size']], mid=[round(float(v), 4) for v in Z['mid']], turn=round(float(Z['turn']), 5), scale=s, z=[round(lo, 4), round(hi, 4)]), open('../src/stage/spoon.json', 'w')); print(im.shape, open('../src/stage/spoon.json').read(), [round(os.path.getsize(f'{W}r_spoon{m}.webp') / 1024, 1) for m in ('', '.m')], 'KB'); cv2.imwrite('out/spoon_card.png', im)
