"""foreground cards of what hangs at the front of the stall (hang.py): colour (square root, linear light) on top, carried on past the outline; coverage below.
Blurred here, by as much as the lens would: they pass much closer than what the picture is about."""
import bpy, numpy as np, cv2, json, os
W = '../public/a/'; J = '../src/stage/near.json'; meta = json.load(open(J))
def exr(n): im = bpy.data.images.load(os.path.abspath(n)); w, h = im.size; b = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(b); return b.reshape(h, w, 4)[::-1].copy()
def disc(r): k = int(np.ceil(r)) + 1; y, x = np.mgrid[-k:k + 1, -k:k + 1]; d = np.clip(r + .5 - np.hypot(x, y), 0, 1); return (d / d.sum()).astype(np.float32)
def fill(c, a):
    P = [(c, a[..., None])]
    while min(P[-1][0].shape[:2]) > 2: x, y = P[-1]; q = cv2.resize(y, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA); P.append((cv2.resize(x, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), q.reshape(*q.shape[:2], 1)))
    out = P[-1][0] / np.maximum(P[-1][1], 1e-4)
    for x, y in P[-2::-1]: up = cv2.resize(out, (x.shape[1], x.shape[0]), interpolation=cv2.INTER_LINEAR); k = np.clip(y / .35, 0, 1); out = x / np.maximum(y, 1e-4) * k + up * (1 - k)
    return out
def card(name, size, blur, wide, gain, q):
    """size: of the card in units; blur: radius of the disc in units; wide: pixels across"""
    j = exr(f'out/hang_{name}.exr'); h, w = j.shape[:2]; j[..., 3] = np.clip(j[..., 3], 0, 1); j[..., :3] = np.minimum(j[..., :3], 6.) * gain
    pad = int(np.ceil(blur * w / size[0])) + 2; j = cv2.copyMakeBorder(j, 0, pad, pad, pad, cv2.BORDER_CONSTANT, value=(0, 0, 0, 0)); j = np.concatenate([np.repeat(j[:1], pad, 0), j]); u = w / size[0]; size = (j.shape[1] / u, j.shape[0] / u)   # the strings go on past the top edge
    j = cv2.filter2D(j, -1, disc(blur * u), borderType=cv2.BORDER_REPLICATE); hh = int(round(wide * size[1] / size[0] / 4)) * 4; j = cv2.resize(j, (wide, hh), interpolation=cv2.INTER_AREA); a = j[..., 3]; c = fill(j[..., :3], a)
    s = float(np.ceil(np.percentile(c[a > .5], 99.8) * 20) / 20); t = np.sqrt(np.clip(c / s, 0, 1)); im = np.vstack([t, np.repeat(a[..., None], 3, -1)]); im = (np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)[..., ::-1]
    for m, k in (('', 1), ('.m', 2)): cv2.imwrite(f'{W}near_{name}{m}.webp', im if k == 1 else cv2.resize(im, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, q])
    print(name, im.shape, 'scale', s, 'size', [round(v, 3) for v in size], round(os.path.getsize(f'{W}near_{name}.webp') / 1024, 1), 'KB', round(os.path.getsize(f'{W}near_{name}.m.webp') / 1024, 1), 'KB')
    meta.setdefault(name, {}).update(size=[round(v, 4) for v in size], scale=s)
card('phool', (11.3, 3.55), .050, 1200, 1.12, 82); card('mirch', (3.9, 7.35), .065, 360, 1.15, 84); json.dump(meta, open(J, 'w')); print(meta)
