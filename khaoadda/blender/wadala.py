"""plan.py -> what the browser gets: w.bin (outlines, trees, tracks, ground near the shop) and three pictures of the land.
python wadala.py [maps] [pack]"""
import sys
from plan import *
from webio import *
import cv2
T0 = __import__('time').time()
def say(*a): print(f'{__import__("time").time() - T0:5.1f}s', *a, flush=True)
boxes[:] = [b for b in boxes if not (b['d'] > 900 and sea.contains(b['g'].centroid))]
HEAD = dict(near=[105, 150, NEAR + 90], floor=3.1)

# ------------------------------------------------------------------ how much sky every spot sees
def heights(cx, cy, half, res):
    n = int(2 * half / res); H = np.zeros((n, n), np.float32); P = lambda p: np.round((np.asarray(p) - [cx - half, cy - half]) / res * 16).astype(np.int32)
    for h in houses + boxes:
        c = h['g'].centroid
        if abs(c.x - cx) < half + 60 and abs(c.y - cy) < half + 60: cv2.fillPoly(H, [P(h['g'].exterior.coords)], float(h['lv'] * 3.1 + .8), cv2.LINE_8, 4)
    t = trees[(abs(trees[:, 0] - cx) < half) & (abs(trees[:, 1] - cy) < half)]
    for x, y, s, k in t:
        if k == 3: continue
        i, j = int((x - cx + half) / res), int((y - cy + half) / res); r = max(1, int((1.6 + 2.6 * s) / res)); z = 3.2 + 6 * s
        a = H[max(0, j - r):j + r + 1, max(0, i - r):i + r + 1]; np.maximum(a, z * .62, out=a)
    return H
def sky(H, res, dist, dirs=16):
    n = H.shape[0]; V = np.zeros_like(H)
    for k in range(dirs):
        a = (k + .5) / dirs * 2 * math.pi; top = np.zeros_like(H)
        for d in dist:
            M = np.float32([[1, 0, -math.cos(a) * d / res], [0, 1, -math.sin(a) * d / res]]); S = cv2.warpAffine(H, M, (n, n), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            np.maximum(top, (S - H.clip(0, 0)) / d, out=top)
        V += 1 / (1 + top * top)                                                # cos^2 of the horizon: what a level surface receives
    return V / dirs
NX, NY, NH = 105, 150, 512
Hn = heights(NX, NY, NH, 1.); Sn = sky(Hn, 1., [1, 2, 3, 4.5, 6.5, 9, 12, 16, 21, 28, 37, 50])
FX, FY, FH = (X0 + X1) / 2, (Y0 + Y1) / 2, 2600
Hf = heights(FX, FY, FH, 3.); Sf = sky(Hf, 3., [3, 6, 10, 15, 22, 32, 45], 12)
def seen(p, S=None):
    """sky over a few points: the fine map near the shop, the coarse one elsewhere"""
    p = np.atleast_2d(p); a = cv2.remap(Sn, ((p[:, 0] - NX + NH) / 1. - .5).astype(np.float32), ((p[:, 1] - NY + NH) / 1. - .5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).ravel()
    b = cv2.remap(Sf, ((p[:, 0] - FX + FH) / 3. - .5).astype(np.float32), ((p[:, 1] - FY + FH) / 3. - .5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).ravel()
    return np.where((abs(p[:, 0] - NX) < NH - 6) & (abs(p[:, 1] - NY) < NH - 6), a, b)
say('sky maps', round(float(Sn.mean()), 3), round(float(Sf.mean()), 3))

# ------------------------------------------------------------------ the land as seen from above: one picture, finest at the shop
K, R = 1400., 9000.; HEAD['far'] = [K, R]
warp = lambda p: .5 + .5 * (p / (np.abs(p) + K)) * (1 + K / R)
def unwarp(u): w = (u - .5) * 2 / (1 + K / R); return K * w / (1 - np.abs(w))
def fbm(n, seed, beta=1.9):
    r = np.random.RandomState(seed); f = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.rfftfreq(n)[None] ** 2; f[0, 0] = 1; a = np.fft.irfft2((r.normal(size=(n, n // 2 + 1)) + 1j * r.normal(size=(n, n // 2 + 1))) * f ** (-beta / 2), (n, n)); a -= a.mean(); return a / a.std()
def maps():
    from PIL import Image, ImageDraw
    N, SS = 2048, 2; S = N * SS; C = {k: hexl(v) for k, v in dict(base='#a2937f', asphalt='#67635f', pave='#a49a8b', green='#66733c', ballast='#766353', works='#a69a86', mangrove='#465732', marsh='#6d6840', salt='#8b9a97', sea='#6d7f7c', dirt='#b08c62', house='#6b6156', pan='#c9c3b4').items()}
    im = Image.new('RGB', (S, S)); wet = Image.new('L', (S, S)); d = ImageDraw.Draw(im); dw = ImageDraw.Draw(wet); q8 = lambda c: tuple(int(v) for v in np.round(lin2srgb(np.asarray(c)) * 255))
    def P(p, step=30):
        p = np.atleast_2d(np.asarray(p, float)); p = np.asarray(LineString(p).segmentize(step).coords) if len(p) > 1 else p; return [tuple(v) for v in warp(p) * S]
    size = lambda x, y, w: max(1, int(round(w * S * .5 * (1 + K / R) * .5 * (K / (abs(x) + K) ** 2 + K / (abs(y) + K) ** 2))))
    d.rectangle((0, 0, S, S), fill=q8(C['base'])); rs = np.random.RandomState(3)
    for k, g in land:                                                          # sea first, then what lies on it
        for q in parts(g):
            t = {'salt': 'salt', 'sea': 'sea'}.get(k, k); c = C.get(t, C['base'])
            if k == 'salt': c = c * rs.uniform(.8, 1.15) * np.array([1 + rs.uniform(-.05, .22), 1, 1 + rs.uniform(-.08, .1)])
            if k == 'works': c = c * rs.uniform(.82, 1.08)
            pts = P(q.exterior.coords); d.polygon(pts, fill=q8(c)); dw.polygon(pts, fill=255 if k in ('salt', 'sea') else 0)
            for r_ in q.interiors: d.polygon(P(r_.coords), fill=q8(C['base'])); dw.polygon(P(r_.coords), fill=0)
            if k == 'salt': d.line(pts + pts[:1], fill=q8(C['pan']), width=2)
    x0, y0, x1, y1 = CAMPUS[0], CAMPUS[1], CAMPUS[2], CAMPUS[3]; d.polygon(P([(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]), fill=q8(C['green']))
    d.polygon(P([(-190, 205), (-65, 190), (-65, 385), (-190, 400), (-190, 205)]), fill=q8(C['dirt']))      # the maidan
    for i, t, p in rails: a, b = p[len(p) // 2]; d.line(P(p), fill=q8(C['ballast']), width=size(a, b, 4.6))
    for r_ in sorted(roads, key=lambda r_: r_['w']):
        p = r_['p']
        for a, b in zip(p[:-1], p[1:]): d.line(P([a, b]), fill=q8(C['asphalt'] * (1.35 if r_['bridge'] else 1)), width=size(*((a + b) / 2), r_['w'])); (x, y), = P([b]); e = size(*b, r_['w']) / 2; e > 1 and d.ellipse((x - e, y - e, x + e, y + e), fill=q8(C['asphalt']))
    for h in houses + boxes: d.polygon(P(h['g'].exterior.coords, 60), fill=q8(C['house']))
    a = srgb2lin(np.asarray(im, np.float32) / 255); a = cv2.resize(a, (N, N), interpolation=cv2.INTER_AREA); w = cv2.resize(np.asarray(wet, np.float32) / 255, (N, N), interpolation=cv2.INTER_AREA)
    u = (np.arange(N) + .5) / N; X = unwarp(u); XX, YY = np.meshgrid(X, X)
    inside = (abs(XX - FX) < FH) & (abs(YY - FY) < FH * 1.0); s = cv2.remap(Sf, ((XX - FX + FH) / 3 - .5).astype(np.float32), ((YY - FY + FH) / 3 - .5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); s = np.where(inside, s, .80)
    out = np.clip(np.maximum(abs(XX - FX) - (X1 - X0) / 2, abs(YY - FY) - (Y1 - Y0) / 2) / 500, 0, 1)[..., None]
    n1, n2, n3 = [fbm(1024, i, b) for i, b in ((1, 2.1), (2, 1.5), (4, 1.0))]; noise = lambda n, k: cv2.remap(n.astype(np.float32), ((XX / k) % 1024).astype(np.float32), ((YY / k) % 1024).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    big, mid, fine = noise(n1, 3.1), noise(n2, 1.3), noise(n3, .9); dry = 1 - w[..., None]
    town = C['base'] * (1 + .12 * mid[..., None]) * np.where(noise(n2, 9.)[..., None] > .3, hexl('#7f8a5c') / C['base'] * .9, 1); a = a * (1 - out * dry) + town * out * dry
    a = a * (1 + dry * (.09 * big + .07 * mid + .06 * fine)[..., None]) * (1 + w[..., None] * .05 * big[..., None]); g = (a[..., 1] > a[..., 0] * 1.02)[..., None] * dry; a = a * (1 + g * .22 * fine[..., None])
    a = np.clip(a * (.30 + .70 * s[..., None] ** 1.1 * dry + .70 * (1 - dry)), 0, 1)
    img('w_far', lin2srgb(a), 80); say('w_far', sizes['w_far.webp'], sizes['w_far.m.webp'])
    n = 1024; near = Sn; water = cv2.GaussianBlur(cv2.resize(w, (n, n), interpolation=cv2.INTER_AREA), (0, 0), .6)
    pic = np.stack([near, water, np.zeros_like(near)], -1); pic[..., 2] = near; pic = np.stack([near, water, near], -1); img('w_sky', pic, 82); say('w_sky', sizes['w_sky.webp'])
    img('w_check', np.concatenate([np.repeat(Sn[::-1, :, None], 3, 2), lin2srgb(cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA))[::-1]], 1), 85, mobile=False)

# ------------------------------------------------------------------ outlines, tracks, trees, ground
def pack():
    p = Pack(); q = lambda g: np.array(g.exterior.coords)[:-1] if g.exterior.is_ccw else np.array(g.exterior.coords)[:0:-1]
    P, A, I = [], [], []
    for h in houses:
        c = q(h['g']); n = len(c); e = np.roll(c, -1, 0) - c; e /= np.hypot(*e.T)[:, None] + 1e-9; nr = np.stack([e[:, 1], -e[:, 0]], 1); nr = nr + np.roll(nr, 1, 0); nr /= np.hypot(*nr.T)[:, None] + 1e-6
        P.append(c); A.append(seen(c + nr * 4.5)); I.append([n, min(h['lv'], 60), h['works'] * 1 + h['colony'] * 2 + (h['d'] < NEAR) * 4 + (h['d'] < 1300) * 8, h['seed']])
    p.inst('outline', 'list', sum(map(len, P)), xy=(np.concatenate(P), 'pos'), sky=(np.concatenate(A), 'u8')); p.inst('house', 'list', len(houses), id=(np.array(I), 'id'))
    b = np.array([h['box'] for h in boxes]); D = np.array([h['d'] for h in boxes]); s = seen(b[:, :2] + 0) if 0 else np.minimum(seen(b[:, :2] + (b[:, 2:3] / 2 + 3) * np.c_[np.cos(b[:, 4]), np.sin(b[:, 4])]), seen(b[:, :2] - (b[:, 3:4] / 2 + 3) * np.c_[-np.sin(b[:, 4]), np.cos(b[:, 4])]))
    p.inst('box', 'list', len(boxes), xy=(b[:, :2], 'pos'), size=(np.clip(b[:, 2:4] / 64, 0, 1), 'uv'), turn=((b[:, 4:5] % math.pi) / math.pi, 'u8'), id=(np.array([[h['lv'], h['hut'] * 1 + h['works'] * 2 + bool(h.get('market')) * 16 + (h['d'] < NEAR) * 4 + (h['d'] < 1300) * 8, h['seed'], int(v * 255)] for h, v in zip(boxes, s)]), 'id'))
    t = trees[np.argsort([corridor([v[:2]]) for v in trees])]; dt = np.array([corridor([v[:2]]) for v in t]); st = seen(t[:, :2])
    p.inst('tree', 'list', len(t), xy=(t[:, :2], 'pos'), id=(np.c_[t[:, 2] * 255, t[:, 3], np.clip(dt / 12, 0, 255), st * 255].astype(int), 'id'))
    # tracks
    TR = []
    for i, tg, g in rails:
        g = soft(g, 9., 0.); d = corridor(g)
        if len(g) < 2 or not ((g[:, 0] > X0) & (g[:, 0] < X1) & (g[:, 1] > Y0) & (g[:, 1] < Y1)).any(): continue
        TR.append(g if d < 1500 else np.asarray(LineString(g).simplify(.5).coords))
    p.inst('rail', 'list', sum(map(len, TR)), xy=(np.concatenate(TR), 'pos')); HEAD['rails'] = [len(g) for g in TR]
    # ground: cut along a chessboard, so that only the squares in view are drawn; the further from the shop, the fewer corners a kerb needs
    def tiles(g, a=160.):
        x0, y0, x1, y1 = g.bounds
        for i in range(int(x0 // a), int(x1 // a) + 1):
            for j in range(int(y0 // a), int(y1 // a) + 1):
                c = sbox(i * a, j * a, i * a + a, j * a + a)
                for q in parts(g.intersection(c)): yield from parts(q.simplify(float(np.clip((c.distance(Point(0, 0)) - 20) / 1500, .008, .16))))
    V, F, CL, o = [], [], [], 0
    for c, z, g in close:
        for g1 in tiles(g):
            for tri in constrained_delaunay_triangles(g1).geoms:
                c3 = np.array(tri.exterior.coords)[:3]; w = (c3[1, 0] - c3[0, 0]) * (c3[2, 1] - c3[0, 1]) - (c3[1, 1] - c3[0, 1]) * (c3[2, 0] - c3[0, 0]); V.append(np.c_[c3 if w > 0 else c3[::-1], np.full(3, z)]); CL.append(np.full(3, CLASS[c])); F.append(np.arange(3) + o); o += 3
    M = []                                                                     # paint on the road
    def bar(a, b, w):
        d = (b - a) / (np.hypot(*(b - a)) + 1e-9); n = np.array([-d[1], d[0]]) * w / 2; M.append(np.array([a - n, b - n, b + n, a + n]))
    big = [(r['k'], LineString(r['p']), r['w'], r['one']) for r in ground_roads if r['k'] in BIG and r['d'] < NEAR]; stop = [Point(q[1]) for q in N.values() if q[0].get('highway') == 'traffic_signals']
    for k, g, w, one in big:
        for s in np.arange(2, g.length - 4, 6.):
            a, b = [np.array(g.interpolate(v).coords[0]) for v in (s, s + 2.8)]
            if all(e.distance(Point(a)) > 13 for e in stop) and Z.buffer(-5).contains(Point(a)): bar(a, b, .16)
        for sd in ('left', 'right'):
            for l in parts(g.parallel_offset(w / 2 - .45, sd), 'LineString'):
                l = np.asarray(l.simplify(.05).coords)
                for a, b in zip(l[:-1], l[1:]):
                    if all(e.distance(Point((a + b) / 2)) > 13 for e in stop) and Z.buffer(-5).contains(Point(a)): bar(a, b, .12)
        for e in stop:                                                         # zebra crossings before every light
            if e.distance(g) < 5 and Z.contains(e):
                s0 = g.project(e)
                for s in (s0 - 11, s0 + 11):
                    if 1 < s < g.length - 1:
                        c = np.array(g.interpolate(s).coords[0]); d = np.array(g.interpolate(s + .5).coords[0]) - np.array(g.interpolate(s - .5).coords[0]); d /= np.hypot(*d); n = np.array([-d[1], d[0]])
                        for v in np.arange(-w / 2 + .6, w / 2 - .3, .95): bar(c + n * v - d * 1.6, c + n * v + d * 1.6, .5)
    M = np.array(M); m = len(M); V.append(np.c_[M.reshape(-1, 2), np.full(m * 4, .035)]); CL.append(np.full(m * 4, CLASS['line'])); i = np.arange(m)[:, None] * 4 + o; F += [r for r in np.concatenate([i + [0, 1, 2], i + [0, 2, 3]])]
    V, F, CL = np.concatenate(V), np.array(F), np.concatenate(CL)
    key = np.round(np.c_[V, CL] * [20, 20, 100, 1]).astype(np.int64); _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); V, CL, F = V[idx], CL[idx], inv.ravel()[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    p.mesh('ground', 'mesh', V, F, id=(np.c_[CL, CL * 0, CL * 0, CL * 0], 'id')); say('ground', len(V), 'points', len(F), 'triangles', m, 'marks')
    # lanes for traffic, and for the camera
    lanes = [r for r in roads if r['k'] in ('primary', 'secondary', 'trunk', 'motorway', 'tertiary') and r['d'] < 900 and LineString(r['p']).length > 60]
    p.inst('lane', 'list', sum(len(r['p']) for r in lanes), xy=(np.concatenate([r['p'] for r in lanes]), 'pos')); HEAD['lanes'] = [[len(r['p']), r['w'], int(r['bridge']), int(r['one']), r['name']] for r in lanes]
    # the ways things take, end to end, with their height
    from landmark import A as MA, B as MB, FLY, ramp
    RT, HD = [], []; RW = {i: g for i, t, g in rails}; HW = {r['id']: r['p'] for r in roads}
    from landmark import MID, along
    POSTS = [Point(along(MID, s)[0]) for s in np.arange(9, MID.length, 26.) if not station.buffer(3).contains(Point(along(MID, s)[0]))]
    def lanes_of(g, w):
        """where cars can drive on this road without meeting a pillar of the monorail: metres to the right of its middle"""
        L = LineString(g); near = [(L.project(q), q) for q in POSTS if L.distance(q) < w / 2 + 3]; off = []
        for s, q in near: a, b = L.interpolate(max(0, s - 1)), L.interpolate(min(L.length, s + 1)); d = np.array([b.x - a.x, b.y - a.y]); d /= np.hypot(*d); c = L.interpolate(s); off.append((q.x - c.x) * d[1] - (q.y - c.y) * d[0])
        ok = [o for o in np.arange(-w / 2 + 1.1, w / 2 - 1., .25) if all(abs(o - q) > 2.15 for q in off)]; best = max(((b - a, a, b) for a in ok for b in ok if 3. <= b - a <= 4.2), default=None)
        if best: return [round(float(v), 2) for v in best[1:]]
        room = [(min([abs(o - q) for q in off], default=9.), o) for o in np.arange(-w / 2 + 1.1, w / 2 - 1., .25)]; hit = [(sum(abs(o - q) < 2.0 for q in off), -r, o) for r, o in room]; say('tight', w, len(off), [(h[0], round(-h[1], 1), round(h[2], 1)) for h in sorted(hit)[:4]]); return [round(float(min(hit)[2]), 2)]
    def way(g, z, kind, w=0.): g = np.asarray(g, float); s = np.r_[0, np.cumsum(np.hypot(*np.diff(g, axis=0).T))]; RT.append(np.c_[g, z(s) if callable(z) else np.full(len(g), z)]); HD.append([len(g), kind, w, lanes_of(g, w) if kind == 'road' else []])
    clip = lambda g, r: near_way(g, r)
    def near_way(g, r): q = LineString(g).intersection(Point(60, 40).buffer(r, quad_segs=24)); q = max(parts(q, 'LineString'), key=lambda l: l.length); return np.asarray(q.coords)
    for i in (1317052386, 1317052385): way(near_way(route(i, RW, 2600), 1500), .16, 'rail')
    yard_ = sorted(((LineString(g).length, i) for i, t, g in rails if t.get('service') == 'yard' and LineString(g).length > 270 and 60 < LineString(g).centroid.distance(Point(0, 0)) < 420), reverse=True); used = []
    for L, i in yard_:
        g = LineString(RW[i])
        if all(g.hausdorff_distance(u) > 14 for u in used) and len(used) < 4: used.append(g); way(np.asarray(g.segmentize(9).coords), .16, 'park')
    for g in (MA, MB): way(np.asarray(g.segmentize(9).coords), 11.5, 'mono')
    for g in FLY: way(np.asarray(LineString(g).segmentize(9).coords), (lambda L: lambda s: ramp(L, 112, 8.6)(s) + .04)(LineString(g).length), 'road', 9.2)
    BR = {i: r for i, r in ((r['id'], r) for r in roads) if not r['bridge']}; GW = {i: r['p'] for i, r in BR.items() if r['k'] in BIG}
    FORE = patch(-36, 3, -2.6, 8.9); done = []
    for i in (1139162906, 788781169, 788767154, 1139181304):
        g = LineString(near_way(route(i, GW, 1800), 900)); g = max(parts(g.difference(FORE), 'LineString'), key=lambda l: l.length); same = [q for q in done if g.intersection(q.buffer(3)).length > .5 * g.length]; say('road', i, round(g.length), 'to the forecourt', round(g.distance(FORE), 1), 'driven already' if same else '')
        if not same: done.append(g); way(np.asarray(g.coords), .03, 'road', BR[i]['w'])
    for r in sorted((r for r in roads if r['name'].startswith(('Dr Babasaheb Ambedkar', 'Eastern Freeway')) and LineString(r['p']).length > 260), key=lambda r: -LineString(r['p']).length)[:6]: way(r['p'], 11.04 if r['bridge'] else .03, 'road', r['w'])
    p.inst('route', 'list', sum(map(len, RT)), at=(np.concatenate(RT), 'pos')); HEAD['routes'] = HD; say('routes', [(h[1], h[0], h[3], round(float(np.hypot(*np.diff(r[:, :2], axis=0).T).sum()))) for h, r in zip(HD, RT)])
    p.write('w.bin', **HEAD); say('lanes', len(lanes))
if __name__ == '__main__':
    if 'maps' in sys.argv: maps()
    if 'pack' in sys.argv: pack()
