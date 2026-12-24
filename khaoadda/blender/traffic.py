"""What moves through Wadala: taxi, cars, a red BEST bus, motorbikes, a hand cart, the local train with its open doors, the monorail.
Metres, driving along +x, standing on z = 0. Every part has a colour and a material: 0 plain, 1 glass, 2 paint, 3 white lamp, 4 red lamp, 5 metal.   python traffic.py  draws them"""
from people import *
from shapely.geometry import box as sbox, Polygon
from shapely import constrained_delaunay_triangles
MAT = dict(plain=0, glass=1, paint=2, lamp=3, tail=4, metal=5)
def solid(E, lo, hi, res):
    """parts -> one surface. E: name -> (function of points, colour, material); 'cut' parts are taken away"""
    lo, hi = np.array(lo, float), np.array(hi, float); n = np.ceil((hi - lo) / res).astype(int) + 1; P = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * res for i in range(3)], indexing='ij'), -1)
    names = list(E); D = np.stack([E[k][0](P) for k in names], -1); near = D.argmin(-1); d = np.take_along_axis(D, near[..., None], -1)[..., 0]
    V, F, N, _ = marching_cubes(d.astype(np.float32), 0., spacing=(res,) * 3); g = np.clip(np.round(V / res).astype(int), 0, n - 1); k = near[g[:, 0], g[:, 1], g[:, 2]]; return dict(V=V + lo, F=F, C=np.array([hexl(E[q][1]) for q in names])[k], M=np.array([MAT[E[q][2]] for q in names])[k])
def wheel(P, x, y, z, r, w): q = np.hypot(P[..., 0] - x, P[..., 2] - z) - r; return np.maximum(q, np.abs(P[..., 1] - y) - w / 2)
def shell(P, L, W, z0, z1, rx, ry, taper=0., nose=0., tail=0., r=.12, x0=0.):
    """a body: rounded box that narrows towards the top"""
    t = np.clip((P[..., 2] - z0) / (z1 - z0), 0, 1); hx0 = -L / 2 + tail * t; hx1 = L / 2 - nose * t; c = (hx0 + hx1) / 2 + x0; h = (hx1 - hx0) / 2; q = np.stack([np.abs(P[..., 0] - c) - h, np.abs(P[..., 1]) - (W / 2 - taper * t), np.abs(P[..., 2] - (z0 + z1) / 2) - (z1 - z0) / 2], -1) + r; return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
def car(body='#e9e6df', roof=None, L=3.75, W=1.58, H=1.48, hood=.62, taxi=False, van=False):
    zb = .88; xw = L * .315; cab = dict(L=L * (.70 if not van else .93), x0=-L * (.105 if not van else .02)); arch = lambda P: np.minimum(np.minimum(wheel(P, xw, .75, .3, .355, 1.2), wheel(P, -xw, .75, .3, .355, 1.2)), np.minimum(wheel(P, xw, -.75, .3, .355, 1.2), wheel(P, -xw, -.75, .3, .355, 1.2)))
    low = lambda P: np.maximum(shell(P, L, W, .22, zb, 0, 0, .03, .07, .05, .13), -arch(P)); top = lambda P: shell(P, cab['L'], W - .06, zb - .12, H, 0, 0, .17, hood * (1 if not van else .5), .28 if not van else .1, .10, cab['x0'])
    def glass(P):
        t = np.clip((P[..., 2] - zb) / (H - zb), 0, 1); x = P[..., 0] - cab['x0']; side = np.abs(P[..., 1]) - (W / 2 - .03 - .17 * t) > -.09; band = np.maximum(zb + .05 - P[..., 2], P[..., 2] - (H - .11)); pil = -np.minimum.reduce([np.abs(x - v) - .035 for v in (cab['L'] * .02, -cab['L'] * .27)]) * 1.; fr = np.abs(P[..., 1]) - (W / 2 - .17 - .10 * t); g = top(P) - .012; return np.maximum(np.maximum(g, band), np.where(side, -(np.minimum.reduce([np.abs(x - v) for v in (cab['L'] * .02, -cab['L'] * .27)]) - .035), fr))
    E = {'low': (low, body, 'paint'), 'top': (top, roof or body, 'paint'), 'glass': (glass, '#1a2226', 'glass')}
    for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1))): E[f'w{i}'] = ((lambda P, sx=sx, sy=sy: wheel(P, sx * xw, sy * (W / 2 - .12), .29, .29, .19)), '#1c1a19', 'plain'); E[f'h{i}'] = ((lambda P, sx=sx, sy=sy: wheel(P, sx * xw, sy * (W / 2 - .10), .29, .16, .20)), '#a9aaa8', 'metal')
    for s_ in (-1, 1): E[f'l{s_}'] = ((lambda P, s_=s_: brick(P, (L / 2 - .05, s_ * (W / 2 - .27), .66), (.06, .15, .075), None, .02)), '#f4efdc', 'lamp'); E[f't{s_}'] = ((lambda P, s_=s_: brick(P, (-L / 2 + .04, s_ * (W / 2 - .2), .72), (.055, .10, .10), None, .02)), '#9c1f16', 'tail')
    E['bf'] = (lambda P: brick(P, (L / 2 - .02, 0, .40), (.07, W / 2 - .12, .09), None, .03), '#2b2b2b' if taxi else body, 'plain'); E['bb'] = (lambda P: brick(P, (-L / 2 + .02, 0, .42), (.07, W / 2 - .12, .09), None, .03), '#2b2b2b' if taxi else body, 'plain')
    if taxi: E['rack'] = (lambda P: np.maximum(brick(P, (-.35, 0, H + .10), (.72, .55, .045), None, .01), -brick(P, (-.35, 0, H + .13), (.66, .49, .06), None, .01)), '#8a8a86', 'metal'); E['sign'] = (lambda P: brick(P, (.34, 0, H + .07), (.05, .17, .07), None, .015), '#f0ead6', 'lamp')
    return solid(E, (-L / 2 - .15, -W / 2 - .1, -.02), (L / 2 + .15, W / 2 + .1, H + .25), .042)
def bus(L=11.2, W=2.55, H=3.15):
    xs = np.arange(-L / 2 + .75, L / 2 - 1.2, 1.32); xw = (L / 2 - 2.1, -L / 2 + 3.0)
    E = {'body': (lambda P: np.maximum(shell(P, L, W, .30, H, 0, 0, .05, .12, .04, .16), -np.minimum.reduce([wheel(P, x, s * 1.2, .5, .60, .9) for x in xw for s in (-1, 1)])), '#b3201b', 'paint'), 'band': (lambda P: np.maximum(shell(P, L + .02, W + .02, .30, H, 0, 0, .05, .12, .04, .16), np.abs(P[..., 2] - 1.12) - .055), '#e9ddc0', 'paint'),
         'roof': (lambda P: np.maximum(shell(P, L + .02, W + .02, .30, H + .01, 0, 0, .05, .12, .04, .16), H - .17 - P[..., 2]), '#d8d0bf', 'plain'), 'ac': (lambda P: brick(P, (-.6, 0, H + .08), (1.5, .8, .12), None, .05), '#cfc9bb', 'plain')}
    def glass(P): k = np.abs(((P[..., 0] - xs[0] + .66) % 1.32) - .66) - .56; side = np.abs(P[..., 1]) > W / 2 - .22; f = np.where(side, np.maximum(k, np.abs(P[..., 0] + .35) - (L / 2 - .75)), np.abs(P[..., 1]) - (W / 2 - .2)); z = np.where(side, np.maximum(1.42 - P[..., 2], P[..., 2] - 2.42), np.maximum(1.18 - P[..., 2], P[..., 2] - 2.62)); return np.maximum(np.maximum(shell(P, L + .03, W + .03, .30, H, 0, 0, .05, .12, .04, .16), z), f)
    E['glass'] = (glass, '#182024', 'glass'); E['board'] = (lambda P: brick(P, (L / 2 - .10, 0, H - .32), (.10, .85, .13), None, .02), '#f2a52a', 'lamp')
    for i, (x, s) in enumerate([(x, s) for x in xw for s in (-1, 1)]): E[f'w{i}'] = ((lambda P, x=x, s=s: wheel(P, x, s * (W / 2 - .17), .48, .48, .28)), '#1b1918', 'plain'); E[f'h{i}'] = ((lambda P, x=x, s=s: wheel(P, x, s * (W / 2 - .15), .48, .24, .30)), '#8c8c88', 'metal')
    for s in (-1, 1): E[f'l{s}'] = ((lambda P, s=s: brick(P, (L / 2 - .02, s * .95, .72), (.06, .16, .10), None, .02)), '#f4efdc', 'lamp'); E[f't{s}'] = ((lambda P, s=s: brick(P, (-L / 2 + .0, s * 1.05, .9), (.06, .09, .2), None, .02)), '#9c1f16', 'tail')
    E['door'] = (lambda P: brick(P, (L / 2 - 1.15, -W / 2 + .02, 1.42), (.42, .05, 1.0), None, .02), '#20282b', 'glass'); E['door2'] = (lambda P: brick(P, (-.9, -W / 2 + .02, 1.42), (.55, .05, 1.0), None, .02), '#20282b', 'glass')
    return solid(E, (-L / 2 - .15, -W / 2 - .15, -.02), (L / 2 + .15, W / 2 + .15, H + .3), .066)
def bike(paint='#a8231d'):
    wh = lambda P, x: np.hypot(np.hypot(P[..., 0] - x, P[..., 2] - .30) - .255, P[..., 1]) - .048; c = lambda a, b, r, r2=None: (lambda P: cone(P, a, b, r, r2 or r))
    E = {'w1': (lambda P: wh(P, .64), '#1b1918', 'plain'), 'w2': (lambda P: wh(P, -.62), '#1b1918', 'plain'), 'tank': (lambda P: egg(P, (.13, 0, .83), (.30, .145, .135)), paint, 'paint'), 'seat': (lambda P: brick(P, (-.33, 0, .80), (.36, .13, .055), pitch(.05), .045), '#1f1c1a', 'plain'), 'tail_': (lambda P: egg(P, (-.62, 0, .74), (.26, .09, .09)), paint, 'paint'), 'eng': (lambda P: brick(P, (.08, 0, .44), (.20, .15, .18), None, .05), '#6b6a66', 'metal'), 'fork': (lambda P: np.minimum(cone(P, (.64, .08, .30), (.44, .08, .92), .026, .026), cone(P, (.64, -.08, .30), (.44, -.08, .92), .026, .026)), '#8d8d8a', 'metal'),
         'bar': (lambda P: np.minimum(cone(P, (.42, 0, .98), (.28, .34, 1.04), .02, .02), cone(P, (.42, 0, .98), (.28, -.34, 1.04), .02, .02)), '#2a2826', 'plain'), 'lamp': (lambda P: egg(P, (.56, 0, .86), (.09, .10, .10)), '#efe9d8', 'lamp'), 'exh': (c((.0, -.14, .32), (-.66, -.17, .40), .035, .05), '#9a9a97', 'metal'), 'frame': (lambda P: np.minimum(cone(P, (.36, 0, .80), (.05, 0, .30), .035, .035), cone(P, (-.05, 0, .50), (-.62, 0, .30), .035, .03)), '#26231f', 'plain'), 'mud': (lambda P: np.maximum(np.abs(np.hypot(P[..., 0] + .62, P[..., 2] - .30) - .33) - .02, np.maximum(np.abs(P[..., 1]) - .07, .40 - P[..., 2])), paint, 'paint'), 'stand': (c((-.05, .10, .30), (-.12, .26, .02), .018), '#333', 'plain'), 'mir': (lambda P: np.minimum(egg(P, (.26, .33, 1.18), (.02, .06, .045)), egg(P, (.26, -.33, 1.18), (.02, .06, .045))), '#7f8a8c', 'glass')}
    E = {k: (v[0], v[1] if len(v[1]) == 7 else '#333333', v[2]) for k, v in E.items()}; return solid(E, (-1.02, -.45, -.01), (1.02, .45, 1.28), .021)
class Poly:
    """flat panels, for things that are made of flat panels"""
    def __init__(s): s.V, s.F, s.C, s.M, s.n = [], [], [], [], 0
    def tri(s, P, c, m='plain'): P = np.asarray(P, float); s.V.append(P); s.F.append(np.array([[0, i, i + 1] for i in range(1, len(P) - 1)]) + s.n); s.C.append(np.tile(hexl(c) if isinstance(c, str) else c, (len(P), 1))); s.M.append(np.full(len(P), MAT[m])); s.n += len(P)
    def box(s, x0, x1, y0, y1, z0, z1, c, m='plain', skip=''):
        q = lambda *k: s.tri([(((x0, x1)[a]), ((y0, y1)[b]), ((z0, z1)[d])) for a, b, d in k], c, m)
        'a' in skip or q((0, 1, 0), (0, 0, 0), (0, 0, 1), (0, 1, 1)); 'b' in skip or q((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)); 'r' in skip or q((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)); 'l' in skip or q((1, 1, 0), (0, 1, 0), (0, 1, 1), (1, 1, 1)); 't' in skip or q((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)); 'u' in skip or q((0, 1, 0), (1, 1, 0), (1, 0, 0), (0, 0, 0))
    def panel(s, g, f, c, m='plain'):
        """a flat shape with holes, laid into space by f(u, v)"""
        for p in getattr(g, 'geoms', [g]):
            for t in constrained_delaunay_triangles(p).geoms: q = np.array(t.exterior.coords)[:3]; w = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[1, 1] - q[0, 1]) * (q[2, 0] - q[0, 0]); q = q if w > 0 else q[::-1]; s.tri([f(*v) for v in q], c, m)
    def done(s): return dict(V=np.concatenate(s.V), F=np.concatenate(s.F), C=np.concatenate(s.C), M=np.concatenate(s.M))
    def add(s, d, at=(0, 0, 0), R=None): s.V.append((d['V'] @ R.T if R is not None else d['V']) + at); s.F.append(d['F'] + s.n); s.C.append(d['C']); s.M.append(d.get('M', np.zeros(len(d['V']), int))); s.n += len(d['V'])
DOORS = (-6.9, 0., 6.9)
def coach(front=False, L=20.4, W=3.5, z0=1.1, z1=3.62):
    """one coach of a Mumbai local: three wide doorways a side that stay open, barred windows, ventilators on the roof"""
    p = Poly(); CR, VI, YE = '#e6e0d2', '#5a4391', '#d8a52f'; h = L / 2; D = 1.25
    holes = [sbox(x - D / 2, 1.18, x + D / 2, 3.12) for x in DOORS]; wins = []
    for a, b in ((-h + .9, DOORS[0] - 1.1), (DOORS[0] + 1.1, DOORS[1] - 1.1), (DOORS[1] + 1.1, DOORS[2] - 1.1), (DOORS[2] + 1.1, h - .9)):
        n = max(1, int((b - a) / 1.12)); st = (b - a) / n; wins += [(a + st * (i + .5) - .42, a + st * (i + .5) + .42) for i in range(n)]
    W_ = [sbox(a, 2.02, b, 2.86) for a, b in wins]
    for sg in (-1, 1):
        y = sg * W / 2; f = (lambda u, v, sg=sg, y=y: (-u * sg * -1 if sg < 0 else -u, y, v)); g = sbox(-h, z0, h, z1)
        for q in holes + W_: g = g.difference(q)
        for lo, hi, c in ((z0, 1.32, YE), (1.32, 1.86, CR), (1.86, 1.98, VI), (1.98, 2.92, CR), (2.92, 3.24, VI), (3.24, z1, CR)): p.panel(g.intersection(sbox(-h, lo, h, hi)), f, c, 'paint')
        for a, b in wins:                                                       # glass behind bars
            p.panel(sbox(a, 2.02, b, 2.86), lambda u, v: (f(u, v)[0], y - sg * .05, v), '#2b3336', 'glass')
            for v in (2.23, 2.44, 2.65): p.panel(sbox(a, v - .014, b, v + .014), lambda u, v_: (f(u, v_)[0], y - sg * .015, v_), '#b9b6ac', 'metal')
        for x in DOORS: [p.box(x + e - .03, x + e + .03, min(y - sg * .12, y), max(y - sg * .12, y), 1.18, 3.12, '#cfc9ba') for e in (-D / 2, D / 2)]; p.box(x - .025, x + .025, min(y - sg * .30, y - sg * .25), max(y - sg * .30, y - sg * .25), 1.18, 3.3, '#c9c9c4', 'metal')
    p.box(-h, h, -W / 2, W / 2, z0 - .12, z0, '#3a3733', skip='t'); p.box(-h + .05, h - .05, -W / 2 + .05, W / 2 - .05, 1.17, 1.18, '#4a443d', skip='u'); p.box(-h + .02, h - .02, -W / 2 + .02, W / 2 - .02, 3.40, 3.42, '#b8b2a4', skip='tablr')
    k = 9; t = np.linspace(-1, 1, k + 1); yy = t * W / 2 * 1.005; zz = z1 + .36 * (1 - t ** 2) ** .75
    for i in range(k): p.tri([(-h, yy[i], zz[i]), (h, yy[i], zz[i]), (h, yy[i + 1], zz[i + 1]), (-h, yy[i + 1], zz[i + 1])], '#a9a59b' if i in (0, k - 1) else '#8f8c85', 'plain')
    for sx in (-1, 1):
        end = Polygon([(-W / 2, z0), (W / 2, z0)] + [(a, b) for a, b in zip(yy[::-1], zz[::-1])]); ff = lambda u, v, sx=sx: (sx * h, u * sx, v); nose = front and sx > 0; sh = sbox(-1.35, 2.15, 1.35, 3.2) if nose else sbox(-.45, 1.2, .45, 3.1); p.panel(end.difference(sh), ff, YE if nose else '#55504a', 'paint'); p.panel(sh, lambda u, v: (sx * (h - (.04 if nose else .5)), u * sx, v), '#1d2528' if nose else '#191715', 'glass' if nose else 'plain')
        if nose: p.box(h, h + .05, -.9, .9, 3.28, 3.5, '#f2a52a', 'lamp'); [p.box(h, h + .06, y - .16, y + .16, 1.45, 1.68, '#fff3d6', 'lamp') for y in (-1.15, 1.15)]; p.box(h, h + .35, -1.2, 1.2, .55, .95, '#2a2724')
    for x in np.arange(-h + 1.6, h - 1, 1.75): [p.box(x - .17, x + .17, y - .17, y + .17, z1 + .22, z1 + .52, '#9d9a91') for y in (-.85, .85)]
    for sx in (-1, 1):                                                         # bogies and what hangs under the floor
        p.box(sx * 7.2 - 1.6, sx * 7.2 + 1.6, -1.25, 1.25, .35, .85, '#2b2724')
        for dx in (-1.2, 1.2):
            for y in (-.84, .84): a = np.linspace(0, 6.2832, 11); c = (sx * 7.2 + dx, y); [p.tri([(c[0], y + e, .46), (c[0] + .46 * math.cos(a[i]), y + e, .46 + .46 * math.sin(a[i])), (c[0] + .46 * math.cos(a[i + 1]), y + e, .46 + .46 * math.sin(a[i + 1]))][::1 if e < 0 else -1], '#5f5a54', 'metal') for i in range(10) for e in (-.07, .07)]
    p.box(-3.2, 3.2, -1.2, 1.2, .45, .98, '#35312d')
    if not front: p.box(-1.1, 1.1, -.55, .55, z1 + .36, z1 + .44, '#57534d'); [p.tri([(-.9, y, z1 + .44), (-.82, y, z1 + .44), (.32, y, z1 + 1.12), (.24, y, z1 + 1.12)], '#4a4642') for y in (-.5, .5)]; [p.tri([(.24, y, z1 + 1.12), (.32, y, z1 + 1.12), (-.52, y, z1 + 1.78), (-.6, y, z1 + 1.78)], '#4a4642') for y in (-.4, .4)]; p.box(-.62, -.5, -.85, .85, z1 + 1.76, z1 + 1.82, '#4a4642')
    return p.done()
def pod(front=True, L=10.6, W=3.05, col='#c2417c'):
    """a car of the monorail, sitting astride its beam; z = 0 is the top of the beam"""
    nose = lambda P: np.clip((P[..., 0] - L / 2 + 2.2) / 2.2, 0, 1) if front else 0.
    def body(P): n = nose(P); q = P.copy(); q[..., 2] = P[..., 2] + n * n * .15; return np.maximum(shell(q, L, W, -1.25, 2.75, 0, 0, .16, 1.15 if front else 0, 0, .34) + n * n * .22, -brick(P, (0, 0, -.8), (L, .48, .86), None, .03))
    def glass(P): t = P[..., 2]; k = np.abs(((P[..., 0] + 3.6) % 1.8) - .9) - .80; s = np.abs(P[..., 1]) > W / 2 - .42; f = (P[..., 0] > L / 2 - 1.75) if front else np.zeros(P.shape[:-1], bool); return np.maximum(np.maximum(body(P) - .012, np.maximum(1.0 - t, t - (2.05 if not front else 2.2))), np.where(f, np.abs(P[..., 1]) - 1.24, np.where(s, np.maximum(k, np.abs(P[..., 0] + .3) - (L / 2 - .7)), 1.)))
    E = {'body': (body, '#ece8df', 'paint'), 'skirt': (lambda P: np.maximum(body(P) - .010, P[..., 2] - .42), col, 'paint'), 'stripe': (lambda P: np.maximum(body(P) - .010, np.abs(P[..., 2] - .70) - .06), col, 'paint'), 'roof': (lambda P: np.maximum(body(P) - .008, 2.5 - P[..., 2]), '#bdb9b0', 'plain'), 'glass': (glass, '#141b1f', 'glass'), 'ac': (lambda P: brick(P, (-1.2, 0, 2.86), (1.7, .85, .13), None, .05), '#b1ada4', 'plain')}
    if front: E['lamp'] = (lambda P: np.minimum(brick(P, (L / 2 - .32, .95, .42), (.16, .16, .10), None, .04), brick(P, (L / 2 - .32, -.95, .42), (.16, .16, .10), None, .04)), '#fff3d6', 'lamp')
    return solid(E, (-L / 2 - .12, -W / 2 - .12, -1.4), (L / 2 + .12, W / 2 + .12, 3.1), .078)
def cart():
    """a thela: planks on four spoked wheels, oranges and sweet limes in heaps on a blue sheet, a bulb on a stick"""
    p = Poly(); r = np.random.RandomState(4); V3 = lambda *q: np.array(q, float)
    def bar(a, b, w, c, n=4):
        a, b = V3(*a), V3(*b); d = b - a; d /= np.linalg.norm(d); u = np.cross(d, [0, 0, 1.] if abs(d[2]) < .9 else [1., 0, 0]); u /= np.linalg.norm(u); v = np.cross(d, u); t = np.linspace(0, 2 * math.pi, n + 1) + math.pi / 4
        for i in range(n): k = [(u * math.cos(q) + v * math.sin(q)) * w for q in t[i:i + 2]]; p.tri([a + k[0], b + k[0], b + k[1], a + k[1]], c)
    for i in range(7): y = -.55 + i * .1571; p.box(-.98, .98, y + .004, y + .153, .80, .835 + .004 * (i % 2), hexl('#7a5230') * (.82 + .3 * r.rand()))
    for y in (-.565, .565): p.box(-1.0, 1.0, y - .018, y + .018, .78, .93, '#8a5d36')
    for x in (-.985, .985): p.box(x - .018, x + .018, -.55, .55, .78, .93, '#8a5d36')
    for y in (-.36, .36): bar((-1.62, y, .885), (.95, y, .765), .026, '#6b4627')
    for x in (-.60, .60):
        bar((x, -.52, .34), (x, .52, .34), .017, '#3b3835', 5); [p.box(x - .03, x + .03, y - .03, y + .03, .34, .80, '#5a3d24') for y in (-.40, .40)]
        for y in (-.52, .52):
            t = np.linspace(0, 2 * math.pi, 19); q = lambda R, i, e: (x + R * math.cos(t[i]), y + e, .34 + R * math.sin(t[i]))
            for i in range(18): p.tri([q(.34, i, -.02), q(.34, i + 1, -.02), q(.34, i + 1, .02), q(.34, i, .02)][::-1], '#1d1b1a'); p.tri([q(.29, i, -.02), q(.29, i + 1, -.02), q(.29, i + 1, .02), q(.29, i, .02)], '#8d8f90'); [p.tri([q(.29, i, e), q(.34, i, e), q(.34, i + 1, e), q(.29, i + 1, e)][::1 if e < 0 else -1], '#26231f') for e in (-.02, .02)]
            for a in range(9): z = a * math.pi * 2 / 9; bar((x, y, .34), (x + .29 * math.cos(z), y, .34 + .29 * math.sin(z)), .006, '#a9abab', 3)
            bar((x, y - .035, .34), (x, y + .035, .34), .035, '#55524e', 6)
    p.tri([(-.95, -.53, .848), (.95, -.53, .848), (.95, .53, .848), (-.95, .53, .848)], '#28507e')
    # fruit, stacked the way it is sold: only what can be seen
    n = 8; w = np.linspace(0, 2 * math.pi, n + 1)[:-1]; ring = lambda k, o: np.c_[np.sin(k) * np.cos(w + o), np.sin(k) * np.sin(w + o), np.full(n, np.cos(k))]; D = np.r_[[[0, 0, 1.]], ring(.62, 0), ring(1.25, .39), ring(1.95, 0)]
    T = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + [q for k in (1, 1 + n) for i in range(n) for q in ((k + i, k + n + i, k + n + (i + 1) % n), (k + i, k + n + (i + 1) % n, k + (i + 1) % n))]; T = np.array(T)
    def heap(x0, y0, nx, ny, R, cols, high=9):
        for l in range(min(nx, ny, high)):
            a, b = nx - l, ny - l; last = l == min(nx, ny, high) - 1
            for i in range(a):
                for j in range(b):
                    if not last and 0 < i < a - 1 and 0 < j < b - 1: continue
                    c = V3(x0 + (i - (a - 1) / 2) * R * 1.96, y0 + (j - (b - 1) / 2) * R * 1.96, .85 + R + l * R * 1.42) + r.normal(0, R * .035, 3); p.add(dict(V=D * R, F=T, C=np.tile(hexl(cols[r.randint(len(cols))]) * r.uniform(.88, 1.12), (len(D), 1))), c, yaw_(r.uniform(0, 6.28)))
    heap(-.44, 0, 9, 9, .053, ('#f07c0c', '#ee8415', '#e86f0a'), 6); heap(.36, -.23, 6, 5, .050, ('#c8bd3e', '#b4b63f', '#d6c648')); heap(.36, .27, 6, 5, .050, ('#f07c0c', '#f2901c')); heap(.80, -.02, 3, 8, .046, ('#7f9f35', '#93ab3c'))
    bar((-.94, .51, .80), (-.94, .51, 2.02), .014, '#a98a54', 5); bar((-.94, .51, 2.02), (-.80, .28, 2.05), .010, '#a98a54', 5); bar((-.80, .28, 2.05), (-.80, .28, 1.95), .004, '#1f1a16', 3)
    if 'glow' in MAT: [p.add(dict(V=D * [.034, .034, k], F=T if k > 0 else T[:, ::-1], C=np.tile(hexl('#ffe2b0'), (len(D), 1)), M=np.full(len(D), MAT['glow'])), (-.80, .28, 1.91)) for k in (.036, -.048)]
    p.box(-.813, -.787, .267, .293, 1.935, 1.975, '#1f1a16')
    return p.done()
def yaw_(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]])
FLEET = dict(taxi=lambda: car('#1b1917', '#e2a81c', taxi=True), white=lambda: car('#e6e3dc', L=3.9, H=1.50), silver=lambda: car('#9da2a4', L=4.2, W=1.66, H=1.46, hood=.70), red=lambda: car('#8f1d1a', L=3.7, H=1.52), van=lambda: car('#d9d6cc', L=3.6, W=1.5, H=1.80, hood=.45, van=True), bus=bus, bike=bike, bike2=lambda: bike('#23344f'), cart=cart, coach=coach, cab=lambda: coach(True), pod=lambda: pod(False), nose=pod)
if __name__ == '__main__':
    from bl import *
    s = reset(1500, 900, 40); world((.30, .38, .60), (.42, .34, .28), 1.); sun((.55, -.7, .36), 5.5, (1, .66, .36), 1.); f = mesh('floor', np.array([[-90, -90, 0], [90, -90, 0], [90, 90, 0], [-90, 90, 0]]), np.array([[0, 1, 2, 3]])); m = M('f'); m.set(Base_Color=(.32, .29, .25), Roughness=.9); f.data.materials.append(m.m); mm = M('p'); mm.set(Base_Color=mm.attr('col'), Roughness=.45)
    at = dict(taxi=(-7.5, -2), white=(-2.8, -2), silver=(2.2, -2), red=(7.2, -2), van=(-7, 2.6), bus=(2.2, 3.4), bike=(-9.6, -5), bike2=(-7.2, -5), cart=(-4.4, -5), coach=(-3, 9.5), cab=(-3, 15), pod=(-10, 21), nose=(1.5, 21)); T = {}
    for k, fn in FLEET.items(): d = fn(); T[k] = len(d['F']); o = mesh(k, d['V'] @ yaw(-.12).T + [*at[k], 1.6 if k in ('pod', 'nose') else 0], d['F'], {'col': d['C']}, smooth=k not in ('coach', 'cab', 'cart')); o.data.materials.append(mm.m)
    print(T); cam((1, -30, 13), (-1.2, 6, .6), 50); render('traffic.png')
