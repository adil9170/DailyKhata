"""The Adda: the shop at the head of the market row, its forecourt and everyone in it. a runs north-east along the row, b north-west across it, z up; metres.
Light is path-traced once and kept per point: what sky and sunlit ground send to it (day), what the shop's own lamps send to it (dusk).
python shop.py look [view]   test picture;   python shop.py bake [samples]   -> bake/city/; then export_city_parts.py"""
import sys, os
from traffic import *
from bl import *
MAT.update(cloth=6, paver=7, tile=8, sign=9, glow=10, wood=11)
HERE_ = os.path.dirname(os.path.abspath(__file__)); TMP_ = os.environ.get('CITY', HERE_ + '/bake/city/'); SIGN = os.environ.get('SIGN', HERE_ + '/maps/sign.png')   # the sheet of painted signs: tools/sign.mjs
G = .19; R_ = np.random.RandomState(5); sys.path.insert(0, HERE_)
ORANGE, CREAM, STEEL = '#ee7a10', '#f1e2c4', '#c3c6c6'
class Set(Poly):
    def __init__(s): super().__init__(); s.U = []
    def tri(s, P, c, m='plain', uv=None): super().tri(P, c, m); s.U.append(np.zeros((len(P), 2)) if uv is None else np.asarray(uv, float))
    def add(s, d, at=(0, 0, 0), R=None, m=None): super().add(d, at, R); s.U.append(np.zeros((len(d['V']), 2))); m is not None and s.M.__setitem__(-1, np.full(len(d['V']), MAT[m]))
    def sign(s, P, rect):
        """a painted board; rect = x0, y0, x1, y1 on the sign sheet, in pixels from its top left"""
        x0, y0, x1, y1 = np.array(rect) / [2048, 1024, 2048, 1024]; s.tri(P, '#ffffff', 'sign', [(x0, y1), (x1, y1), (x1, y0), (x0, y0)])
    def round(s, c, r0, r1, z0, z1, col, m='plain', n=14, top=True, under=False):
        t = np.linspace(0, 2 * math.pi, n + 1); p = lambda q, r, z: (c[0] + r * math.cos(q), c[1] + r * math.sin(q), z)
        for i in range(n): s.tri([p(t[i], r0, z0), p(t[i + 1], r0, z0), p(t[i + 1], r1, z1), p(t[i], r1, z1)], col, m)
        if top: s.tri([p(q, r1, z1) for q in t[:-1]], col, m)
        if under: s.tri([p(q, r0, z0) for q in t[:-1][::-1]], col, m)
    def bar(s, a, b, r, col, m='metal', n=6):
        a, b = np.asarray(a, float), np.asarray(b, float); d = nv(b - a); u = nv(np.cross(d, [0, 0, 1.] if abs(d[2]) < .9 else [1., 0, 0])); v = np.cross(d, u); t = np.linspace(0, 2 * math.pi, n + 1)
        for i in range(n): p = [(u * math.cos(q) + v * math.sin(q)) * r for q in t[i:i + 2]]; s.tri([a + p[0], b + p[0], b + p[1], a + p[1]], col, m)
    def skin(s, rings, col, m='plain'):
        """a round thing, drawn over rings of points from one end to the other"""
        k, n = len(rings), len(rings[0]); V = np.concatenate(rings); j = np.arange(n); F = [f for a in range(k - 1) for q in j for f in ((a * n + (q + 1) % n, (a + 1) * n + (q + 1) % n, (a + 1) * n + q), (a * n + (q + 1) % n, (a + 1) * n + q, a * n + q))]
        s.add(dict(V=V, F=np.array(F), C=np.tile(hexl(col), (len(V), 1)), M=np.full(len(V), MAT[m])))
    def rope(s, pts, r, col, n=8):
        """flowers on a string: one between every two points, thick in the middle; col(i) = colour of the i-th"""
        P = np.asarray(pts, float); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; u = np.cross(d, [1., 0, 0]); u /= np.linalg.norm(u, axis=1)[:, None]; v = np.cross(d, u); t = np.arange(n) * 2 * math.pi / n
        for i in range(len(P) - 1): s.skin([P[i] + (P[i + 1] - P[i]) * f + (u[i] * np.cos(t)[:, None] + v[i] * np.sin(t)[:, None]) * r * k for f, k in ((0, .55), (.24, .95), (.72, 1.), (1, .55))], col(i))
    def bulb(s, c, r, z, h, n=8):
        """a small bulb hanging from z, h long: round glass under a pale brass cap (a dark one makes an eye of it, seen from above)"""
        t = np.arange(n) * 2 * math.pi / n; ring = lambda r, z: np.c_[c[0] + r * np.cos(t), c[1] - r * np.sin(t), np.full(n, z)]; g = z - .034; q = h - .034
        s.skin([ring(.003, z), ring(.011, z - .004), ring(.014, g)], '#d8b27a'); s.skin([ring(r * .5, g), ring(r, g - q * .50), ring(r * .72, g - q * .84), ring(r * .05, g - q)], '#ffdca0', 'glow')
def lump(fn, lo, hi, res, col, m='plain'): return solid({'x': (fn, col, m)}, lo, hi, res)
def small(d, tris):
    """fewer triangles, same shape"""
    o = mesh('q', d['V'], d['F'], {'col': d['C'], 'mat': d.get('M', np.zeros(len(d['V']))).astype(np.float32)}); md = o.modifiers.new('d', 'DECIMATE'); md.ratio = min(1, tris / len(d['F'])); dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); n = len(me.vertices)
    V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', T); c = np.empty(n * 4, np.float32); me.attributes['col'].data.foreach_get('color', c); q = np.empty(n, np.float32); me.attributes['mat'].data.foreach_get('value', q); V, T = V.reshape(-1, 3).copy(), T.reshape(-1, 3).copy()
    k = ((V[:, None] - d['V'][None, ::1]) ** 2).sum(-1).argmin(1) if n * len(d['V']) < 6e7 else None; e.to_mesh_clear(); bpy.data.objects.remove(o); return dict(V=V, F=T, C=d['C'][k] if k is not None else c.reshape(-1, 4)[:, :3], M=d.get('M', np.zeros(len(d['V']), int))[k] if k is not None else np.round(q).astype(int))
BREAD = ['#d98d33', '#c9772a', '#e0a04a']
def bhatura(p, at, r, squash=.55): i = R_.randint(3); p.add(lump(lambda P: egg(P, (0, 0, 0), (r, r * R_.uniform(.86, 1), r * squash)) + noise(P, 26 / r * .1, 3) * r * .05, (-r * 1.2,) * 3, (r * 1.2,) * 3, r / 4.2, BREAD[i]), at)
def plate(p, at, puri=False):
    a, b, z = at; p.round((a, b), .125, .15, z, z + .018, STEEL, 'metal', 20); p.round((a + .055, b + .02), .045, .055, z + .016, z + .05, '#7a3a17', n=14)
    if puri: [bhatura(p, (a - .05 + .05 * math.cos(q), b + .06 * math.sin(q), z + .045), .042) for q in (0, 1.6, 3.2, 4.7)]
    else: bhatura(p, (a - .055, b + .02, z + .055), .082); bhatura(p, (a - .02, b - .062, z + .06), .078)
CARS = []                                                                       # who stands on the forecourt: motorbikes, the fruit cart
def architecture():
    p = Set(); L = .32
    p.box(-3.4, 2.4, 0, 6.2, 0, L, '#8f8779'); p.box(-3.52, -3.4, -.05, 6.3, 0, L - .02, '#6d655b')
    # walls: back, south-east side, the closed rear of the street side
    p.box(2.25, 2.4, 0, 6.2, L, 3.6, CREAM, skip='a'); p.panel(sbox(0, L, 6.2, 1.75), lambda u, v: (2.25, 6.2 - u, v), '#efe7d6', 'tile'); p.panel(sbox(0, 1.75, 6.2, 3.55), lambda u, v: (2.25, 6.2 - u, v), '#eebf7a')
    p.box(-3.25, 2.4, 0, .14, L, 3.6, '#e9a24e', skip='l'); p.panel(sbox(-3.25, L, 2.25, 1.75), lambda u, v: (-u - 1., .14, v) if 0 else (2.25 - (u + 3.25), .14, v), '#efe7d6', 'tile'); p.panel(sbox(0, 1.75, 5.5, 3.55), lambda u, v: (2.25 - u, .14, v), '#eebf7a'); p.box(-3.26, 2.41, -.012, 0, L, 1.35, '#b4481b')
    p.box(1.05, 2.4, 6.06, 6.2, L, 3.6, '#e9a24e'); p.box(1.35, 2.15, 6.2, 6.24, L, 2.45, '#5a3a24', 'wood'); p.box(1.05, 2.4, 6.2, 6.212, L, 1.0, '#b4481b')
    for a, b in ((-3.32, .13), (-3.32, 6.07)): p.box(a - .12, a + .12, b - .12, b + .12, L, 3.6, '#a83c14')
    p.box(-3.4, 2.4, 0, 6.2, 3.42, 3.6, '#d9cdb6'); p.box(-3.5, 2.5, -.1, 6.3, 3.6, 3.74, '#a79c8b')
    # roof: parapet, water tank, a few pots, crates, the flag pole
    for q in ((2.38, 2.5, -.1, 6.3), (-3.5, 2.5, -.1, .02), (-3.5, 2.5, 6.18, 6.3), (-3.5, -3.38, -.1, 6.3)): p.box(*q, 3.74, 4.18, '#c9a77a')
    p.panel(sbox(-3.4, 0, 2.4, 6.2), lambda u, v: (u, v, 3.752), '#8a4a34', 'plain'); p.round((1.2, 4.7), .62, .62, 3.95, 4.95, '#26272a', 'plain', 16); p.round((1.2, 4.7), .62, .30, 4.95, 5.12, '#26272a', 'plain', 16); p.box(.6, 1.8, 4.1, 5.3, 3.75, 3.95, '#9a8f80'); p.bar((1.2, 4.05, 4.1), (1.2, 3.2, 3.8), .025, '#b7b3a8')
    for i in range(6): a, b = 1.9, .5 + i * .36; p.round((a, b), .10, .13, 3.75, 3.98, '#9b5a38', n=8); [p.add(lump(lambda P: egg(P, (0, 0, 0), (.10, .10, .09)) + noise(P, 60, i) * .02, (-.16,) * 3, (.16,) * 3, .05, '#4d7030'), (a + R_.normal() * .05, b + R_.normal() * .05, 4.08 + .1 * j)) for j in range(2)]
    p.bar((-3.3, 6.1, 3.7), (-3.3, 6.1, 7.4), .028, '#8c8c88')
    # the sign: the brand's own banner, front and street side, in a dark frame
    z0, z1 = 2.92, 4.34; F_, S_ = -3.78, 6.46; p.box(F_ + .02, -3.5, -.16, S_ - .02, z0, z1, '#3a2114'); p.box(-3.5, 1.02, 6.3, S_ - .02, z0 + .28, z1 - .02, '#3a2114')
    p.sign([(F_, S_, z0 + .04), (F_, -.14, z0 + .04), (F_, -.14, z1 - .04), (F_, S_, z1 - .04)], (0, 0, 2048, 464)); p.sign([(1.0, S_, z0 + .32), (F_, S_, z0 + .32), (F_, S_, z1 - .06), (1.0, S_, z1 - .06)], (0, 464, 1536, 744))
    for b in np.linspace(.6, 5.7, 5): p.bar((F_, b, z1), (F_ - .55, b, z1 + .22), .014, '#2b211c'); [p.round((F_ - .58, b), r0, r1, z1 + h0, z1 + h1, '#241a16', 'paint', 20, h1 > .23) for r0, h0, r1, h1 in ((.105, .095, .096, .135), (.096, .135, .066, .180), (.066, .180, .030, .212), (.030, .212, .026, .245))]; p.round((F_ - .58, b), .035, .035, z1 + .07, z1 + .11, '#ffe2b0', 'glow', 8)      # enamel shades: the drone lifts off right past them
    # counter: orange, lettered, steel on top; it wraps the corner
    p.box(-3.42, -2.82, .30, 6.22, L, 1.24, ORANGE, 'paint', skip='a'); p.sign([(-3.421, 6.22, .48), (-3.421, .30, .48), (-3.421, .30, 1.22), (-3.421, 6.22, 1.22)], (0, 744, 2048, 1000)); p.box(-3.43, -3.42, .30, 6.22, .19, .48, '#7c1d08'); p.box(-3.50, -2.78, .22, 6.30, 1.24, 1.285, STEEL, 'metal')
    p.box(-2.82, .95, 5.62, 6.22, L, 1.24, ORANGE, 'paint', skip='l'); p.sign([(.95, 6.221, .48), (-3.42, 6.221, .48), (-3.42, 6.221, 1.22), (.95, 6.221, 1.22)], (0, 744, 1512, 1000)); p.box(-3.42, .95, 6.22, 6.23, .19, .48, '#7c1d08'); p.box(-2.78, .98, 5.58, 6.30, 1.24, 1.285, STEEL, 'metal')
    # awning: orange canvas over a light frame, both sides meet at the corner
    A = lambda u, v: np.array([-3.78 - 2.45 * v, -.25 + (6.75 + 1.62 * v) * u, 2.90 - .56 * v - .035 * math.sin(math.pi * v) * (1 - .7 * abs(math.cos(math.pi * 6 * u)))]); B = lambda u, v: np.array([1.0 - (4.78 + 2.45 * v) * u, 6.5 + 1.62 * v, 2.90 - .56 * v - .035 * math.sin(math.pi * v) * (1 - .7 * abs(math.cos(math.pi * 4 * u)))]); nu, nv_ = 24, 5
    for f, n in ((A, nu), (B, 18)):
        for i in range(n):
            for j in range(nv_):
                q = [f((i + a) / n, (j + b) / nv_) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]; q = q if np.cross(q[1] - q[0], q[3] - q[0])[2] > 0 else q[::-1]; uv = [((i + .5) / n, (j + .5) / nv_)] * 4; p.tri(q, ORANGE, 'cloth'); p.tri([w - [0, 0, .012] for w in q[::-1]], ORANGE, 'cloth')
            e0, e1 = f(i / n, 1.), f((i + 1) / n, 1.)                             # the scalloped edge
            for k in range(4):
                a, b = e0 + (e1 - e0) * k / 4, e0 + (e1 - e0) * (k + 1) / 4; h = lambda t: .15 + .07 * abs(math.sin(math.pi * 2 * t)); ha, hb = h((i * 4 + k) / 4 / 2), h((i * 4 + k + 1) / 4 / 2); q = [a - [0, 0, ha], b - [0, 0, hb], b, a]; o = np.cross(q[1] - q[0], q[3] - q[0]); d = np.array([-1., 0, 0]) if f is A else np.array([0, 1., 0]); q = q if o @ d > 0 else q[::-1]; p.tri(q, CREAM, 'cloth'); p.tri([w - d * .02 for w in q[::-1]], CREAM, 'cloth')
    p.box(-3.83, -3.74, -.26, 6.52, 2.875, 2.945, '#5a2410', 'paint'); p.box(-3.74, 1.0, 6.43, 6.54, 2.875, 2.945, '#5a2410', 'paint')
    for u in np.linspace(0, 1, 7): p.bar(A(u, 0) - [0, 0, .03], A(u, 1) - [0, 0, .03], .016, '#5d5751')
    for u in np.linspace(0, 1, 5): p.bar(B(u, 0) - [0, 0, .03], B(u, 1) - [0, 0, .03], .016, '#5d5751')
    p.bar(A(0, 1) - [0, 0, .03], A(1, 1) - [0, 0, .03], .018, '#5d5751'); p.bar(B(0, 1) - [0, 0, .03], B(1, 1) - [0, 0, .03], .018, '#5d5751')
    for c in (A(0, .96), A(.5, .96), A(1, .97), B(0, .97)): p.bar((c[0], c[1], G), (c[0], c[1], c[2] - .035), .026, '#5d5751')
    # marigolds along the front edge of the canvas, mango leaves between them
    e0, e1 = A(0, 1.), A(1, 1.); n = 8; W_ = e1[1] - e0[1]; a_ = e0[0] - .07; zt = e0[2] - .03
    MG = lambda i: ('#f08c14', '#f6b41e', '#ea7d10', '#f08c14')[i % 4]
    for i in range(n + 1):
        b0 = e0[1] + W_ * i / n; p.rope([(a_, b0, zt - .005 - .43 * k / 5) for k in range(6)], .050, MG); [p.tri([(a_ - .02, b0 + k * .010, zt - .43), (a_ - .02, b0 + k * .010 + .045, zt - .53), (a_ - .02, b0 + k * .035, zt - .65), (a_ - .02, b0 + k * .010 - .045, zt - .53)], '#4f7a2c') for k in (-1, 1)]
        if i == n: break
        p.rope([(a_, b0 + W_ / n * t, zt - .22 * (1 - (2 * t - 1) ** 2)) for t in np.linspace(0, 1, 13)], .050, MG)
        for t in (.18, .5, .82): b1 = b0 + W_ / n * t; z = zt - .22 * (1 - (2 * t - 1) ** 2); p.tri([(a_ - .055, b1, z - .01), (a_ - .055, b1 + .05, z - .09), (a_ - .055, b1, z - .21), (a_ - .055, b1 - .05, z - .09)], '#4f7a2c')
    for f, k, o in ((A, 17, (-.15, 0)), (B, 11, (0, .10))):                     # small bulbs just outside the flowers
        for u in (np.arange(k) + .5) / k: q = f(u, 1.); p.bulb((q[0] + o[0], q[1] + o[1]), .028, q[2] - .066, .096)
    # inside: board, shelf with tins, work table, gas, a fan, lamps
    p.sign([(2.23, 4.55, 2.0), (2.23, 1.75, 2.0), (2.23, 1.75, 3.3), (2.23, 4.55, 3.3)], (1536, 464, 2048, 744)); p.box(1.85, 2.24, .4, 5.8, 1.80, 1.84, '#7a4d2c', 'wood')
    for i in range(15): b = .6 + i * .36; h = R_.uniform(.18, .32); 1.75 < b + 9 and p.round((2.05, b), .11, .11, 1.84, 1.84 + h * (.55 if 1.6 < b < 4.7 else 1), [STEEL, '#c9502c', '#d9a33c', '#4f7f86', STEEL][R_.randint(5)], 'metal' if i % 2 else 'plain', 9)
    p.box(.2, 1.0, 1.2, 4.4, L, 1.16, '#a9aba9', 'metal'); p.box(.14, 1.06, 1.14, 4.46, 1.16, 1.2, STEEL, 'metal'); p.box(1.6, 2.2, 4.9, 5.7, L, 2.15, '#dcdad2', 'paint')
    for i in range(9): bhatura(p, (.45 + .25 * (i % 2), 1.5 + i * .16, 1.23), .05, .8)
    for b in (.95, 2.55, 4.15, 5.65): p.bar((-2.75, b, 3.42), (-2.75, b, 2.72), .008, '#1f1a16'); p.round((-2.75, b), .20, .05, 2.50, 2.72, ORANGE, 'paint', 14, True); p.round((-2.75, b), .055, .055, 2.47, 2.55, '#ffe2b0', 'glow', 8, True, True)
    p.box(1.2, 1.24, 2.6, 3.8, 3.34, 3.38, '#fff4dc', 'glow'); return p
def kitchen(p):
    z = 1.285; K = np.array([-3.06, 5.62]); p.box(K[0] - .36, K[0] + .36, K[1] - .36, K[1] + .36, z, z + .10, '#2a2622'); wok = lambda P: np.maximum(np.abs(np.linalg.norm(P - [0, 0, .30], axis=-1) - .44) - .010, P[..., 2] - .10); p.add(lump(wok, (-.5, -.5, -.2), (.5, .5, .16), .03, '#3a332e', 'metal'), (K[0], K[1], z + .24)); p.round(K, .38, .38, z + .245, z + .25, '#a5641a', 'metal', 18); [p.bar((K[0], K[1] + s * .40, z + .33), (K[0], K[1] + s * .54, z + .36), .016, '#3a332e') for s in (-1, 1)]; bhatura(p, (K[0] - .05, K[1] + .05, z + .29), .125, .7); bhatura(p, (K[0] + .16, K[1] - .15, z + .27), .10, .5)
    c = np.array([-3.08, 2.02]); p.round(c, .27, .30, z, z + .34, STEEL, 'metal', 20, False); p.round(c, .295, .295, z + .30, z + .305, '#6e2f12', 'plain', 20); p.bar((c[0] - .05, c[1], z + .32), (c[0] + .28, c[1] + .22, z + .68), .012, STEEL)
    c = np.array([-3.1, 1.25]); p.round(c, .20, .22, z, z + .24, STEEL, 'metal', 16, False); p.round(c, .215, .215, z + .21, z + .215, '#efe9da', 'plain', 16)
    for i in range(3): p.round((-3.12, .55 + i * .0), .15, .16, z + i * .11, z + (i + 1) * .11, STEEL, 'metal', 14)
    p.box(-3.38, -2.98, 3.75, 4.75, z, z + .03, '#8c8c88', 'metal'); [bhatura(p, (-3.2 + .19 * (i % 2) - .02, 3.86 + .105 * i, z + .095 + .05 * (i % 3 == 1)), .095) for i in range(8)]
    plate(p, (-3.22, 2.75, z)); plate(p, (-3.25, 3.22, z), True); p.box(-3.36, -3.2, .86, .98, z, z + .12, '#f4efe2')
    for i in range(16): p.box(*(lambda a, b: (a - .035, a + .035, b - .035, b + .035))(-3.0 + R_.uniform(-.12, .12), .92 + R_.uniform(-.1, .1)), z, z + .06, ['#e8d13c', '#8b2f56', '#e8d13c'][i % 3])
STRINGS = [((-3.6, .2, 4.5), (-15.4, -.5, 5.2), .9, 13), ((-15.4, -.5, 5.2), (-22.7, -3.3, 4.9), .6, 8), ((-3.6, 6.2, 4.5), (-13.3, 10.45, 7.3), .75, 11)]   # to a pole, on to the tree everybody sits under, and to the pillar of the monorail
SHADE = (-23.1, -1.72, 2.50)                                                    # one lamp hangs in the tree, over the low wall
BULB = (-24.43, 6.78, 2.08)                                                     # and one on the fruit cart
TABLES = [(-7.55, 1.75), (-8.25, 4.55), (-10.7, 2.7)]
def forecourt(p):
    p.panel(sbox(-34, -2.2, -3.4, 8.3), lambda u, v: (u, v, G), '#a89a89', 'paver'); p.panel(sbox(-3.4, 6.2, 2.6, 8.3), lambda u, v: (u, v, G), '#a89a89', 'paver'); p.panel(sbox(-3.4, -2.2, 2.6, 0), lambda u, v: (u, v, G), '#a89a89', 'paver')
    for i in range(74): a = -34 + i * .5; c = '#d8b23a' if i % 4 < 2 else '#2d2926'; p.box(a, a + .5, 8.3, 8.46, .02, G + .02, c, skip='r'); p.box(a, a + .5, -2.36, -2.2, .02, G + .02, c, skip='l')
    for i, (a, b) in enumerate(TABLES): p.round((a, b), .22, .20, G, G + .04, '#4b4743', 'metal', 12); p.bar((a, b, G), (a, b, 1.2), .035, '#8b8d8c', n=8); p.round((a, b), .37, .37, 1.20, 1.235, STEEL, 'metal', 40, True, True); [plate(p, (a + .19 * math.cos(q), b + .19 * math.sin(q), 1.236), i == 2) for q in ((.8, 3.9) if i != 1 else (2.2, 5.3))]
    # the katta: a low wall to sit on, in the shade of the tree behind it (plan.py KATTA)
    p.box(-25.4, -20.7, -1.98, -1.52, G, .60, '#b84c1c', skip='ut'); p.box(-25.45, -20.65, -2.03, -1.47, .60, .68, '#d9cdb6'); plate(p, (-22.62, -1.74, .68)); plate(p, (-24.93, -1.70, .68), True)
    k = np.array([-23, -3.6]); [p.box(k[0] + x0, k[0] + x1, k[1] + y0, k[1] + y1, 0, .30, '#b9ab98') for x0, x1, y0, y1 in ((-.75, .75, -.75, -.57), (-.75, .75, .57, .75), (-.75, -.57, -.57, .57), (.57, .75, -.57, .57))]; p.tri([(k[0] - .57, k[1] - .57, .22), (k[0] + .57, k[1] - .57, .22), (k[0] + .57, k[1] + .57, .22), (k[0] - .57, k[1] + .57, .22)], '#5a4330')
    [p.round(k + [.01, 0], .30 - .034 * z0, .30 - .034 * z1, z0, z1, c, 'plain', 14, False) for z0, z1, c in ((.22, 1.0, '#9c4a2a'), (1.0, 1.2, '#ece5d6'))]   # ochre and lime, as the city paints its street trees
    p.round((-15.4, -.5), .25, .25, G, .78, '#c9502c', 'plain', 14); p.round((-15.4, -.5), .22, .22, .78, .80, '#6d665c', 'plain', 14); p.bar((-15.4, -.5, .7), (-15.4, -.5, 5.32), .040, '#a98a54', 'plain', 8)   # bamboo in a drum of sand
    a, b, z = SHADE; p.bar((a, b, z + 2.1), (a, b, z + .22), .008, '#1f1a16'); p.round((a, b), .20, .05, z, z + .22, ORANGE, 'paint', 14, True); p.round((a, b), .055, .055, z - .03, z + .05, '#ffe2b0', 'glow', 8, True, True)
    p.round((-4.3, -.75), .28, .28, G, 1.0, '#c9502c', 'plain', 14); p.round((-4.3, -.75), .29, .29, 1.0, 1.05, '#8b2f18', 'plain', 14); p.box(-2.9, -2.0, -.75, -.2, G, .6, '#6b4a2c', 'wood'); p.box(-1.9, -1.1, -.75, -.2, G, .55, '#7a5836', 'wood'); p.box(-2.8, -2.05, -.7, -.22, .6, .95, '#6b4a2c', 'wood')
    for i in range(3): p.add(lump(lambda P: brick(P, (0, 0, .28), (.24, .32, .28), None, .13) + noise(P, 12, i) * .02, (-.4, -.45, -.05), (.4, .45, .7), .075, '#d9cfb8'), (-.55 + i * .62, -.62 + .06 * i, G))
    n = 0                                                                      # strings of bulbs
    for P0, P1, sag, m in STRINGS:
        P0, P1 = np.array(P0), np.array(P1); w = [P0 + (P1 - P0) * t - [0, 0, sag * 4 * t * (1 - t)] for t in np.linspace(0, 1, m * 2 + 1)]; [p.bar(a, b, .008, '#1f1a16', n=3) for a, b in zip(w[:-1], w[1:])]; [p.bulb(q[:2], .046, q[2], .13) for q in w[1::2]]
WHERE = [('cook', -2.28, 5.02, 2.45), ('server', -2.35, 2.62, 3.14), ('helper', -.15, 2.9, .1), ('office', -4.05, 2.32, .06), ('student', -4.1, 3.55, -.15), ('kurta', -4.15, 1.15, .32), ('eat1', -8.15, 1.70, .05), ('eat2', -6.95, 1.92, 3.3), ('eat3', -8.20, 5.18, -1.5), ('eat4', -8.45, 3.92, 1.3), ('sit1', -24.35, -1.53, 1.42), ('sit2', -23.55, -1.53, 1.86), ('sit3', -21.95, -1.53, 1.62), ('vendor', -25.45, 6.38, .12)]
RIDES = [('bike', -5.9, 7.35, -1.35), ('bike2', -7.0, 7.45, -1.42), ('bike', -11.9, -1.35, 1.5), ('cart', -23.6, 6.6, .12)]
def everything(people=True):
    p = architecture(); kitchen(p); forecourt(p); N = [('shop', len(p.V))]
    for k, a, b, t in RIDES: d = FLEET[k](); d = small(d, 1900) if len(d['F']) > 4000 and k != 'cart' else d; p.add(d, (a, b, G), yaw(t))
    if people:
        for k, a, b, t in WHERE:
            d = small(figure(**CAST[k]), 1700); p.add(dict(d, M=np.full(len(d['V']), MAT['cloth'] * 0 + 12)), (a, b, .32 if k in ('cook', 'server', 'helper') else G), yaw(t))
            if k in ('eat1', 'eat3', 'kurta', 'office', 'eat2') and k != 'office': pass
    return dict(V=np.concatenate(p.V), F=np.concatenate(p.F), C=np.concatenate(p.C), M=np.concatenate(p.M), U=np.concatenate(p.U))
AX = np.array([.6428, .7660]); BX = np.array([-.7660, .6428]); loc = lambda x, y: (x * AX[0] + y * AX[1], x * BX[0] + y * BX[1])
D_ = math.pi / 180; SD = np.array([math.sin(243 * D_) * math.cos(17 * D_), math.cos(243 * D_) * math.cos(17 * D_), math.sin(17 * D_)]); SUN = np.array([*loc(SD[0], SD[1]), SD[2]])
def materials(o, d, flat=False):
    names = {v: k for k, v in MAT.items()}; names[12] = 'person'; im = bpy.data.images.load(SIGN); used = np.unique(d['M']); idx = np.zeros(len(d['F']), np.int32)
    for i, k in enumerate(used):
        n = names[k]; m = M(n); idx[d['M'][d['F'][:, 0]] == k] = i
        if n == 'sign': t = m.node('ShaderNodeTexImage', image=im, inp={'Vector': m.attr('uv', 'Vector')}); m.set(Base_Color=t.outputs[0], Roughness=.5)
        elif n == 'glow': m.set(Base_Color=(.9, .7, .4), Emission_Color=(1, .55, .2), Emission_Strength=0.)
        elif n == 'cloth':
            nt = m.nt; a = m.node('ShaderNodeBsdfDiffuse'); b = m.node('ShaderNodeBsdfTranslucent'); x = m.node('ShaderNodeMixShader'); x.inputs[0].default_value = .38; [nt.links.new(m.attr('col'), q.inputs[0]) for q in (a, b)]; nt.links.new(a.outputs[0], x.inputs[1]); nt.links.new(b.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], m.out.inputs[0])
        else: m.set(Base_Color=m.attr('col'), Roughness={'metal': .28, 'paint': .35, 'glass': .1}.get(n, .85), Metallic=.9 if n == 'metal' and not flat else 0.)
        o.data.materials.append(m.m)
    o.data.polygons.foreach_set('material_index', idx)
def surroundings():
    """rough neighbours: they block the sky and send light back"""
    from plan import houses, boxes, station; P_ = Poly(); c = lambda g: [loc(*q) for q in np.array(g.exterior.coords)[:-1]]
    for h in houses + boxes:
        g = h['g']
        if g.centroid.distance(Point(0, 0)) < 95 and not (h.get('market') and 0): q = c(g); q = q if Polygon(q).exterior.is_ccw else q[::-1]; z = h['lv'] * 3.1 + 1; [P_.tri([(*q[i], 0), (*q[(i + 1) % len(q)], 0), (*q[(i + 1) % len(q)], z), (*q[i], z)], '#c2ab8a') for i in range(len(q))]; P_.panel(Polygon(q), lambda u, v: (u, v, z), '#94897a')
    q = c(station); q = q if Polygon(q).exterior.is_ccw else q[::-1]; [P_.tri([(*q[i], 6), (*q[(i + 1) % 4], 6), (*q[(i + 1) % 4], 14), (*q[i], 14)], '#b5a996') for i in range(4)]; P_.panel(Polygon(q), lambda u, v: (u, v, 6.) , '#b5a996'); P_.box(-90, 90, -90, 90, -.02, 0, '#6e655c', skip='ablru'); return P_.done()
from shapely.geometry import Point
def lights(kind):
    if kind == 'sun': sun(SUN, 1., (7.4, 4.5, 2.1), .8)
    if kind == 'lamps':                                                            # the same lamps as in evening.py
        def lamp(at, power, color, size, to=None, spread=2., blend=.6): l = bpy.data.lights.new('l', 'SPOT' if to is not None else 'POINT'); l.energy = power; l.color = color; l.shadow_soft_size = size; o = link(bpy.data.objects.new('l', l)); o.location = at; to is not None and (setattr(l, 'spot_size', spread), setattr(l, 'spot_blend', blend), setattr(o, 'rotation_euler', (mathutils.Vector(to) - mathutils.Vector(at)).to_track_quat('-Z', 'Y').to_euler()))
        W1, W2 = (1, .56, .24), (1, .64, .33); A = lambda u, v: np.array([-3.78 - 2.45 * v, -.25 + (6.75 + 1.62 * v) * u, 2.90 - .56 * v]); B = lambda u, v: np.array([1.0 - (4.78 + 2.45 * v) * u, 6.5 + 1.62 * v, 2.90 - .56 * v])
        for b in (.95, 2.55, 4.15, 5.65): lamp((-2.75, b, 2.46), 27, W2, .05)
        lamp((SHADE[0], SHADE[1], SHADE[2] - .04), 110, W2, .05); lamp((BULB[0], BULB[1], BULB[2] - .03), 42, W2, .04)
        for b in np.linspace(.6, 5.7, 5): lamp((-4.30, b, 4.38), 26, W2, .04, (-3.76, b, 3.35), 2.35, .7)
        for a in (-2.7, -.3): lamp((a, 7.15, 4.5), 20, W2, .04, (a, 6.46, 3.5), 2.2, .8)
        for f, n, o in ((A, 17, (-.15, 0)), (B, 11, (0, .10))):
            for u in (np.arange(n) + .5) / n: lamp(f(u, 1.) + [*o, -.19], 3.6, W1, .03)
            for u in np.linspace(.06, .94, 8 if f is A else 5): lamp(f(u, .62) - [0, 0, .16], 4.2, W1, .05)
        for at, to, e in (((-4.6, 4.5, 2.62), (-3.17, 4.24, 1.45), 34), ((-4.5, 2.2, 2.60), (-3.08, 2.02, 1.6), 16), ((-4.4, 5.9, 2.60), (-3.06, 5.62, 1.6), 16), ((-6.1, 1.9, 2.28), (-7.55, 1.75, 1.25), 12), ((-6.6, 3.9, 2.28), (-8.25, 4.55, 1.25), 12)): lamp(at, e, W2, .10, to, .75, .9)
        lamp((-3.06, 5.62, 1.49), 9, (1, .40, .10), .12); area((1.18, 3.15, 3.30), (0.2, 3.0, 0), .08, 34, (1, .80, .58), 1.5)
        for P0, P1, sag, m in STRINGS:
            P0, P1 = np.array(P0), np.array(P1)
            for t in np.linspace(0, 1, m * 2 + 1)[1::2]: lamp(P0 + (P1 - P0) * t - [0, 0, sag * 4 * t * (1 - t) + .12], 8.5, W1, .035)
def sky_(s=1.): world(tuple(np.array([.20, .29, .52]) / math.pi * 1.5 * s), tuple(np.array([.40, .32, .30]) / math.pi * 1.5 * s), 1.)
if __name__ == '__main__' and sys.argv[1] == 'look':
    view = sys.argv[2] if len(sys.argv) > 2 else 'front'; s = reset(1280, 720, int(os.environ.get('SPP', 40)), VIEW and 0); s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Punchy'
    d = everything(); print(len(d['V']), 'points', len(d['F']), 'triangles'); o = mesh('shop', d['V'], d['F'], {'col': d['C']}, d['U'] * [1, 1] * [1, -1] + [0, 1], smooth=False); materials(o, d); e = surroundings(); q = mesh('env', e['V'], e['F'], {'col': e['C']}, smooth=False); m = M('env'); m.set(Base_Color=m.attr('col'), Roughness=.9); q.data.materials.append(m.m)
    dusk = view.endswith('dusk'); lights('lamps' if dusk else 'sun'); sky_(.16 if dusk else 1.); s.view_settings.exposure = .8 if dusk else -.6
    V_ = dict(front=((-31, 11, 5.2), (-3.5, 2.6, 2.0), 62), top=((-7, 3, 34), (-7.01, 3, 0), 48), close=((-15.5, 7.5, 2.6), (-3.2, 3.2, 1.9), 40), katta=((-31, 5.5, 4.2), (-21.5, -2.4, 1.3), 48), thela=((-28.4, 8.7, 3.6), (-23.6, 6.4, .9), 40), side=((-9, 24, 5), (-3, 4, 1.8), 40)); a, b, l = V_[view.replace('dusk', '')]; cam(a, b, l); render(f'shop_{view}.png')

def split(d, limit):
    """long edges are halved until every point can carry its own light"""
    V, F, A = d['V'], d['F'], np.c_[d['C'], d['M'], d['U']]
    for _ in range(8):
        e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel(); L = np.linalg.norm(V[u[:, 0]] - V[u[:, 1]], axis=1); m = d['M'][0] * 0 + limit(V[u].mean(1)); cut = L > m
        if not cut.any(): break
        new = np.full(len(u), -1); new[cut] = len(V) + np.arange(cut.sum()); V = np.r_[V, V[u[cut]].mean(1)]; A = np.r_[A, A[u[cut]].mean(1)]; n = len(F); a, b, c = [new[inv[i * n:(i + 1) * n]] for i in range(3)]; O = []
        for t, x, y, z in zip(F, a, b, c):
            k = (x >= 0) * 1 + (y >= 0) * 2 + (z >= 0) * 4; p, q, r = t
            if k == 0: O.append((p, q, r))
            elif k == 7: O += [(p, x, z), (x, q, y), (z, y, r), (x, y, z)]
            elif k == 1: O += [(p, x, r), (x, q, r)]
            elif k == 2: O += [(p, q, y), (p, y, r)]
            elif k == 4: O += [(p, q, z), (z, q, r)]
            elif k == 3: O += [(x, q, y), (p, x, y), (p, y, r)]
            elif k == 6: O += [(z, y, r), (p, q, y), (p, y, z)]
            else: O += [(p, x, z), (x, q, r), (x, r, z)]
        F = np.array(O)
    return dict(V=V, F=F, C=A[:, :3], M=np.round(A[:, 3]).astype(int), U=A[:, 4:])
def normals(V, F): n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); o = np.zeros_like(V); [np.add.at(o, F[:, i], n) for i in range(3)]; return o / (np.linalg.norm(o, axis=1, keepdims=True) + 1e-12)
if __name__ == '__main__' and sys.argv[1] == 'bake':
    from bakelib import bake_vert, select
    from webio import *
    import time; T0 = time.time(); spp = int(sys.argv[2]) if len(sys.argv) > 2 else 64; which = sys.argv[3] if len(sys.argv) > 3 else 'all'; tmp = TMP_; os.makedirs(tmp, exist_ok=True)
    s = reset(64, 64, spp); s.cycles.max_bounces = 5; s.cycles.diffuse_bounces = 4
    fn = tmp + 'shop.npz'
    if which == 'model': d = split(everything(), lambda P: np.where((np.abs(P[:, 2] - G) < .02) & (P[:, 0] < -3.4), 1.1, np.where(P[:, 0] < -3.6, .8, .75))); np.savez(fn, **d); print(len(d['V']), 'points', len(d['F']), 'triangles'); sys.exit()
    d = dict(np.load(fn)); V, F = d['V'], d['F']; N = normals(V, F); mid = np.zeros_like(V); cnt = np.zeros(len(V)); c = V[F].mean(1)
    for i in range(3): np.add.at(mid, F[:, i], c); np.add.at(cnt, F[:, i], 1)
    Pp = V + (mid / np.maximum(cnt, 1)[:, None] - V) * .14 + N * .012; o = mesh('shop', V, F, {'col': d['C']}, d['U'] * [1, -1] + [0, 1], smooth=False); materials(o, d, True); e = surroundings(); q = mesh('env', e['V'], e['F'], {'col': e['C']}, smooth=False); m = M('env'); m.set(Base_Color=m.attr('col'), Roughness=.9); q.data.materials.append(m.m)
    pr = mesh('probe', Pp, F, smooth=True); m = M('w'); m.set(Base_Color=(1, 1, 1), Roughness=1., Specular_IOR_Level=0.); pr.data.materials.append(m.m)
    for k in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'): setattr(pr, 'visible_' + k, False)
    def go(kind):
        for l in [x for x in bpy.data.objects if x.type == 'LIGHT']: bpy.data.objects.remove(l)
        if kind != 'sky': world((0, 0, 0), (0, 0, 0), 0.); lights({'sun': 'sun', 'lamp': 'lamps'}[kind])
        else: sky_()
        if kind == 'sun':
            me = pr.data; at = me.color_attributes.get('bake') or me.color_attributes.new('bake', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = at; select([pr]); s.cycles.samples = spp; s.cycles.use_denoising = False; s.cycles.use_adaptive_sampling = False; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'INDIRECT'}, target='VERTEX_COLORS'); a = np.empty(len(me.vertices) * 4, np.float32); me.color_attributes['bake'].data.foreach_get('color', a); return np.nan_to_num(a.reshape(-1, 4)[:, :3].copy())
        return bake_vert([pr], spp)[0]
    L = go(which); np.save(tmp + f'shop_{which}.npy', L); print(which, L.mean(0).round(4), np.percentile(L, 99).round(3), f'{time.time() - T0:.0f}s')
