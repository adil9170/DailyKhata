"""The two evening pictures (evening.py layers) -> what the browser lays over its model: n_wide / n_tall, the back and the front, in the browser's own film.
python matte.py NAME [preview]"""
import sys, os
import numpy as np, cv2
from PIL import Image
TMP = os.environ.get('EV', os.path.dirname(os.path.abspath(__file__)) + '/bake/evening/'); EXPOSURE = float(os.environ.get('EXPO', 2.1))
def film(c, k=EXPOSURE):
    """AgX as in src/wadala/air.js, so that the picture and the model beside it look like one photograph"""
    A = np.array([[.842479, .0423282, .0423757], [.0784336, .8784686, .0784336], [.0792237, .0791661, .879143]]); B = np.array([[1.196879, -.0528969, -.0529716], [-.0980209, 1.151903, -.0980435], [-.0990297, -.0989612, 1.151074]])
    c = np.maximum(c * k, 0) @ A; c = (np.clip(np.log2(np.maximum(c, 1e-10)), -12.47393, 4.026069) + 12.47393) / 16.5; a = c * c; b = a * a
    c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + .4298 * a + .1191 * c - .00232; c = np.maximum(c, 0) ** 1.34 * 1.06; l = (c @ [.2126, .7152, .0722])[..., None]; c = np.maximum(l + (c - l) * (1.50 - .28 * l), 0); t = np.clip(l / .42, 0, 1); c = c + np.array([-.012, -.002, .020]) * (1 - t * t * (3 - 2 * t))
    return np.clip(c @ B, 0, 1)
def bloom(c, k, small=1.):
    """light that spreads in the lens: a little, over a wide area. The small halos of the bulbs belong to the bulbs and are drawn by the browser."""
    c = np.minimum(c, 14.).astype(np.float32); o = np.zeros_like(c)
    for s, w in ((3, .040 * small), (10, .026 * small), (34, .016), (110, .010)):
        s = s * k; f = max(1, int(s / 4)); q = cv2.resize(c, (max(8, c.shape[1] // f), max(8, c.shape[0] // f)), interpolation=cv2.INTER_AREA); q = cv2.GaussianBlur(q, (0, 0), s / f); o += w * cv2.resize(q, (c.shape[1], c.shape[0]), interpolation=cv2.INTER_CUBIC)
    return np.maximum(o, 0)
def grow(c, a):
    """colour carried outwards past the edges of what is there"""
    P = [(c * a[..., None], a)]
    while min(P[-1][1].shape) > 4: x, w = P[-1]; h, v = (w.shape[0] + 1) // 2, (w.shape[1] + 1) // 2; P.append((cv2.resize(x, (v, h), interpolation=cv2.INTER_AREA), cv2.resize(w, (v, h), interpolation=cv2.INTER_AREA)))
    y = P[-1][0] / np.maximum(P[-1][1], 1e-6)[..., None]
    for x, w in P[-2::-1]: u = cv2.resize(y, (w.shape[1], w.shape[0]), interpolation=cv2.INTER_LINEAR); t = np.clip(w * 4, 0, 1)[..., None]; y = u * (1 - t) + x / np.maximum(w, 1e-6)[..., None] * t
    return y
def layers(name, tag=''):
    b, f = [np.load(TMP + f'{name}_{k}{tag}.npy').astype(np.float32) for k in ('back', 'front')]; a = np.clip(f[..., 3], 0, 1); f = f[..., :3]; b = b[..., :3]; comp = f + b * (1 - a[..., None]); k = b.shape[0] / 1704; g = bloom(comp, k, 0.); h = bloom(b, k) - bloom(b, k, 0.); return b + g + h, grow(f / np.maximum(a, .02)[..., None], np.where(a > .02, a, 0)) + g, a, comp + g
if __name__ == '__main__':
    name = sys.argv[1]; tag = os.environ.get('TAG', ''); b, f, a, c = layers(name, tag); to8 = lambda x: np.round(np.clip(x, 0, 1) * 255).astype(np.uint8)
    if 'preview' in sys.argv: Image.fromarray(to8(film(c))).save(TMP + f'{name}{tag}.png'); Image.fromarray(to8(film(b))).save(TMP + f'{name}{tag}_b.png'); Image.fromarray(np.dstack([to8(film(f)), to8(a)])).save(TMP + f'{name}{tag}_f.png'); sys.exit()
    W = os.environ.get('WEB', '../public/a/'); Image.fromarray(to8(film(b))).save(W + f'n_{name}_b.webp', quality=82, method=6); Image.fromarray(np.dstack([to8(film(f)), to8(a)])).save(W + f'n_{name}_f.webp', quality=80, method=6, alpha_quality=88)
    for k in 'bf': im = Image.open(W + f'n_{name}_{k}.webp'); im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(W + f'n_{name}_{k}.m.webp', quality=80, method=6); print(name, k, im.size, os.path.getsize(W + f'n_{name}_{k}.webp') // 1024, 'KB', os.path.getsize(W + f'n_{name}_{k}.m.webp') // 1024, 'KB')
