"""The shop with its baked light -> s.bin, w_sign.webp, w_badge.webp; everything that drives -> t.bin; the light of its lamps on the ground -> w_glow.webp.   python export_city_parts.py [shop] [traffic] [glow]"""
import sys, os
from webio import *
HERE = os.path.dirname(os.path.abspath(__file__)); TMP = os.environ.get('CITY', HERE + '/bake/city/'); SIGN = os.environ.get('SIGN', HERE + '/maps/sign.png')
def front(d):
    """which of the two evening pictures a point is painted from (evening.py): 0 = the back one, 1 = the front one (people, tables, canvas, flowers), .5 = neither (strings of bulbs, the far end of the forecourt)"""
    from shop import G, MAT
    V, F, M = d['V'], d['F'], d['M']; c = V[F].mean(1); k = ((c[:, 0] < -3.79) & (c[:, 2] > G + .03) | (M[F[:, 0]] == MAT['cloth'])).astype(float)
    k[(c[:, 2] > 3.0) & (c[:, 0] < -3.79) & ~((c[:, 0] > -4.6) & (c[:, 2] < 4.75) & (c[:, 1] > .4) & (c[:, 1] < 5.9))] = .5; o = np.zeros(len(V)); np.maximum.at(o, F.ravel(), np.repeat(k, 3)); return o
def soft(V, F, bend=36):
    """normals of round things: faces that meet at less than `bend` degrees share one, every real edge stays an edge"""
    from shop import normals
    N = normals(V, F); f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); size = np.zeros_like(V); [np.add.at(size, F[:, i], f) for i in range(3)]
    _, at = np.unique(np.round(V * 2000).astype(np.int64), axis=0, return_inverse=True); at = at.ravel(); o = np.argsort(at, kind='stable'); cut = np.flatnonzero(np.diff(at[o])) + 1; out = N.copy(); k = np.cos(np.radians(bend))
    for g in np.split(o, cut):
        if len(g) > 1: w = (N[g] @ N[g].T) > k; out[g] = w @ size[g]
    return out / (np.linalg.norm(out, axis=1, keepdims=True) + 1e-12)
def shop():
    from shop import MAT, G
    d = dict(np.load(TMP + 'shop.npz')); V, F = d['V'], d['F']; N = soft(V, F); sky, sun, lamp = [np.load(TMP + f'shop_{k}.npy') for k in ('sky', 'sun', 'lamp')]
    # neighbours on one surface even out what is left of the noise
    key = np.round(np.c_[V * 200, N * 6]).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); a, b = inv[E[:, 0]], inv[E[:, 1]]; n = inv.max() + 1
    def even(L, k=2):
        c = np.bincount(inv, minlength=n); g = np.stack([np.bincount(inv, L[:, i], n) for i in range(3)], 1) / c[:, None]
        for _ in range(k): w = np.bincount(a, minlength=n) + np.bincount(b, minlength=n); m = np.stack([np.bincount(a, g[b, i], n) + np.bincount(b, g[a, i], n) for i in range(3)], 1); g = g * .5 + .5 * m / np.maximum(w, 1)[:, None]
        return g[inv]
    # what the street throws up at the canvas is soft: no fold of it may be brighter than its neighbour (the drone starts a hand's breadth above it)
    from scipy.spatial import cKDTree
    day = even(sky) + even(sun)
    for up in (1, -1):
        i = np.where((d['M'] == MAT['cloth']) & (N[:, 2] * up > .5))[0]; W = [(j, np.exp(-((V[i[j]] - V[i[k]]) ** 2).sum(1) / (2 * .30 ** 2))) for k, j in enumerate(cKDTree(V[i]).query_ball_point(V[i], .9))]; day[i] = np.array([(day[i[j]] * w[:, None]).sum(0) / w.sum() for j, w in W])
    lamp = even(lamp, 1); q = lambda x, s: np.sqrt(np.clip(x / s, 0, 1)); warm = lamp.mean(1); print('day', np.percentile(day, 99.5, 0).round(3), 'lamp', np.percentile(warm, [50, 90, 99, 99.8]).round(3))
    p = Pack(); p.mesh('shop', 'mesh', V, F, normal=(N, 'nrm'), color=(np.c_[lin2srgb(np.clip(d['C'], 0, 1)), q(warm, 3.)], 'u8'), day=(np.c_[q(day, 1.2), front(d)], 'u8'), id=(np.c_[d['M'], d['M'] * 0, d['M'] * 0, d['M'] * 0], 'id'), uv=(np.clip(d['U'], 0, 1), 'uv')); p.write('s.bin')
    im = np.asarray(Image.open(SIGN).convert('RGB'), np.float32) / 255; img('w_sign', im, 82)
    b = Image.open(HERE + '/data/badge.webp').convert('RGBA'); a = Image.new('RGBA', b.size, '#ee7a10'); a.alpha_composite(b); img('w_badge', np.asarray(a.convert('RGB').resize((512, 512), Image.LANCZOS), np.float32) / 255, 84); print(sizes)
def traffic():
    from shop import small, normals
    from traffic import FLEET, MAT
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    AIM = dict(taxi=1300, white=1000, silver=1000, red=1000, van=1000, bus=1500, bike=900, bike2=0, cart=0, coach=9e9, cab=9e9, pod=1300, nose=1500); p = Pack(); k = np.arange(48) + .5; ph = k * 2.39996; D = np.stack([np.cos(ph) * np.sqrt(k / 48), np.sin(ph) * np.sqrt(k / 48), np.sqrt(1 - k / 48)], 1)
    for name, fn in FLEET.items():
        if not AIM[name]: continue
        d = fn(); d = small(d, AIM[name]) if len(d['F']) > AIM[name] else d; V, F = d['V'], d['F']; N = normals(V, F); z = min(0, V[:, 2].min()) - (0 if name not in ('pod', 'nose') else 9); g = [(-60, -60, z), (60, -60, z), (60, 60, z), (-60, 60, z)]; n = len(V)
        T = BVHTree.FromPolygons([tuple(v) for v in V] + g, [tuple(int(i) for i in f) for f in F] + [(n, n + 1, n + 2, n + 3)]); mid = np.zeros_like(V); cnt = np.zeros(n); c = V[F].mean(1)
        for i in range(3): np.add.at(mid, F[:, i], c); np.add.at(cnt, F[:, i], 1)
        P = V + (mid / np.maximum(cnt, 1)[:, None] - V) * .15 + N * .03; o = np.zeros(n)
        for i in range(n):
            nn = N[i]; t = np.cross(nn, [0, 0, 1.] if abs(nn[2]) < .9 else [1., 0, 0]); t /= np.linalg.norm(t) + 1e-9; W = D[:, :1] * t + D[:, 1:2] * np.cross(nn, t) + D[:, 2:] * nn; o[i] = np.mean([1. if T.ray_cast(Vector(P[i]), Vector(w), 30.)[0] is None else 0. for w in W])
        o = np.clip(o / np.maximum(.5 + .5 * N[:, 2], .35), 0, 1); p.mesh(name, 'mesh', V, F, normal=(np.c_[N, o], 'nrm'), color=(np.c_[lin2srgb(np.clip(d['C'], 0, 1)), d['M'] / 16.], 'u8')); print(name, len(V), len(F), o.mean().round(2), flush=True)
    p.write('t.bin')
def glow():
    """the light of all lamps on the ground (evening.py glow), north up, square root of a half"""
    a = np.load(os.environ.get('EV', HERE + '/bake/evening/') + 'glow.npy')[::-1]; import cv2; a = cv2.GaussianBlur(np.maximum(a, 0), (0, 0), .8); img('w_glow', np.sqrt(np.clip(a / 2., 0, 1)), 84, False); print({k: v for k, v in sizes.items()})
if __name__ == '__main__':
    if 'glow' in sys.argv: glow()
    if 'shop' in sys.argv: shop()
    if 'traffic' in sys.argv: traffic()
