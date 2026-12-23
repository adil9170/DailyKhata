"""What makes it Wadala: the monorail and its station, the flyover, footbridges, platforms with their roofs, the freeway, masts and wires.
Metres. python landmark.py -> l.bin (one mesh with baked openness, and lists of masts, wires, lamps)"""
from plan import *
from webio import *
from shapely import affinity
import sys
CON = hexl('#b5a996'); CON2 = hexl('#9d9384'); WHITE = hexl('#ddd7c9'); STEEL_ = hexl('#7f8689'); RED = hexl('#8d3a2a'); TIN = hexl('#a7a7a2'); BLUE = hexl('#3b6f8f'); YEL = hexl('#d9b03a'); DARK = hexl('#3a3632'); CREAM = hexl('#d9c9a6'); GLASS = hexl('#39474c')
class Mesh_:
    def __init__(s): s.P = []; s.N = []; s.C = []; s.U = []; s.F = []; s.n = 0
    def add(s, P, N, C, U, F): s.P.append(P); s.N.append(N); s.C.append(np.broadcast_to(C, (len(P), 3)).copy()); s.U.append(U); s.F.append(np.asarray(F) + s.n); s.n += len(P)
    def quad(s, a, b, c, d, col, det=0.):
        """counter-clockwise from the side you see. det: 0 plain, 1 sheet metal (ribs along v), 2 glass"""
        P = np.array([a, b, c, d], float); n = np.cross(P[1] - P[0], P[3] - P[0]); L = np.linalg.norm(n)
        if L < 1e-9: return
        w, h = np.linalg.norm(P[1] - P[0]), np.linalg.norm(P[3] - P[0]); s.add(P, np.tile(n / L, (4, 1)), col, np.array([[0, det], [w, det], [w, det], [0, det]], float), [[0, 1, 2], [0, 2, 3]])
    def prism(s, g, z0, z1, col, top=None, bottom=True, det=0.):
        for p in parts(g):
            for r, sg in [(p.exterior, 1)] + [(q, -1) for q in p.interiors]:
                c = np.array(r.coords); c = c if r.is_ccw == (sg > 0) else c[::-1]
                for a, b in zip(c[:-1], c[1:]):
                    if np.hypot(*(b - a)) > .02: s.quad((*a, z0), (*b, z0), (*b, z1), (*a, z1), col, det)
            for t in constrained_delaunay_triangles(p).geoms:
                q = np.array(t.exterior.coords)[:3]; w = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[1, 1] - q[0, 1]) * (q[2, 0] - q[0, 0]); q = q if w > 0 else q[::-1]
                s.add(np.c_[q, np.full(3, z1)], np.tile([0, 0, 1.], (3, 1)), col if top is None else top, np.zeros((3, 2)), [[0, 1, 2]])
                if bottom: s.add(np.c_[q[::-1], np.full(3, z0)], np.tile([0, 0, -1.], (3, 1)), col, np.zeros((3, 2)), [[0, 1, 2]])
    def box(s, c, l, w, yaw, z0, z1, col, **k): s.prism(affinity.translate(affinity.rotate(sbox(-l / 2, -w / 2, l / 2, w / 2), yaw, use_radians=True, origin=(0, 0)), *c), z0, z1, col, **k)
    def sweep(s, line, w, z0, z1, col, off=0., ends=True, det=0.):
        """a beam along a line; w across, z0..z1 may be functions of the distance along it"""
        p = np.asarray(line, float); d = np.gradient(p, axis=0); d /= np.hypot(*d.T)[:, None] + 1e-9; n = np.stack([-d[:, 1], d[:, 0]], 1); sl = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        f = lambda z: z(sl) if callable(z) else np.full(len(p), float(z)); a, b = f(z0), f(z1); L = p + n * (off + w / 2); R_ = p + n * (off - w / 2)
        for i in range(len(p) - 1):
            j = i + 1; q = lambda s_, k, z: (*s_[k], z[k])
            s.quad(q(R_, i, a), q(R_, j, a), q(R_, j, b), q(R_, i, b), col, det); s.quad(q(L, j, a), q(L, i, a), q(L, i, b), q(L, j, b), col, det); s.quad(q(R_, i, b), q(R_, j, b), q(L, j, b), q(L, i, b), col, det); s.quad(q(L, i, a), q(L, j, a), q(R_, j, a), q(R_, i, a), col, det)
        if ends:
            i, j = 0, len(p) - 1; s.quad((*L[i], a[i]), (*R_[i], a[i]), (*R_[i], b[i]), (*L[i], b[i]), col); s.quad((*R_[j], a[j]), (*L[j], a[j]), (*L[j], b[j]), (*R_[j], b[j]), col)
    def column(s, c, r, z0, z1, col, n=8): s.prism(affinity.translate(affinity.scale(Point(0, 0).buffer(1, quad_segs=n // 4), r, r), *c), z0, z1, col, bottom=False)
    def arrays(s): return [np.concatenate(a) for a in (s.P, s.N, s.C, s.U)] + [np.concatenate([np.asarray(f) for f in s.F])]
M = Mesh_(); lamps = []; masts = []; wires = []
def near_line(p, r=1500): L = LineString(p).intersection(Point(0, 0).buffer(r, quad_segs=24)); L = max(parts(L, 'LineString') or [LineString([(0, 0), (1, 0)])], key=lambda q: q.length); return L
def along(L, s): q = L.interpolate(s); a = L.interpolate(max(0, s - .5)); b = L.interpolate(min(L.length, s + .5)); return np.array([q.x, q.y]), math.atan2(b.y - a.y, b.x - a.x)
# ------------------------------------------------------------------ monorail
A, B = [near_line(soft(W[i][1], 7., .5), 1650) for i in (441260839, 441260840)]
for L in (A, B): M.sweep(np.asarray(L.coords), .8, 9.4, 11.5, WHITE * .96)
sr = np.array(station.exterior.coords)[:4]; u = (sr[2] - sr[1]) / np.hypot(*(sr[2] - sr[1])); n_ = np.array([-u[1], u[0]]); sc = sr.mean(0); sl, sw = np.hypot(*(sr[2] - sr[1])), np.hypot(*(sr[1] - sr[0])); yaw = math.atan2(u[1], u[0])
MID = LineString([((a.x + b.x) / 2, (a.y + b.y) / 2) for a, b in ((A.interpolate(t, normalized=True), B.interpolate(B.project(A.interpolate(t, normalized=True)))) for t in np.linspace(0, 1, 500))])
for s in np.arange(9, MID.length, 26.):
    c, a = along(MID, s)
    if station.buffer(3).contains(Point(c)): continue
    M.column(c, .95, 0, 8.2, CON, 8); M.box(c, 1.5, 6.4, a, 8.1, 9.4, CON)
# the station over the road: concourse, glass, platforms, a long curved roof
at = lambda a, b: sc + u * a + n_ * b
def slab(l, w, z0, z1, col, da=0., db=0., **k): M.box(at(da, db), l, w, yaw, z0, z1, col, **k)
slab(sl, sw - 1, 6.0, 6.7, CON); slab(sl - 2, sw - 2.6, 6.7, 8.8, GLASS, det=2.); slab(sl, sw - .6, 8.8, 9.4, WHITE)
for sg in (-1, 1):
    slab(sl + 2, 4.6, 11.7, 12.3, CON, 0, sg * (sw / 2 - 2.0)); slab(sl + 2, .14, 12.3, 13.4, GLASS * 1.4, 0, sg * (sw / 2 + .2), det=2.); slab(sl + 2, .5, 9.4, 11.7, BLUE, 0, sg * (sw / 2 + .1))
VW = sw / 2 + 2.2; rz = lambda q: 14.7 + 3.6 * (math.cos(q * 1.15) - math.cos(1.15)) / (1 - math.cos(1.15)); VT = np.linspace(-1, 1, 15); half = sl / 2 + 2.4; TS = np.linspace(-half, half, 11)
for a0, a1 in zip(TS[:-1], TS[1:]):
    for q0, q1 in zip(VT[:-1], VT[1:]):
        f = lambda a, q, d=0.: (*at(a, VW * q), rz(q) + d); M.quad(f(a0, q0), f(a1, q0), f(a1, q1), f(a0, q1), WHITE * .92, 1.); M.quad(f(a1, q0, -.25), f(a0, q0, -.25), f(a0, q1, -.25), f(a1, q1, -.25), CREAM * .8)
    for q in (-1, 1): e = lambda a, d: (*at(a, VW * q), rz(1) + d); (M.quad(e(a0, -.4), e(a1, -.4), e(a1, 0), e(a0, 0), BLUE) if q < 0 else M.quad(e(a1, -.4), e(a0, -.4), e(a0, 0), e(a1, 0), BLUE))
for a, sg in ((-half, -1), (half, 1)):
    for q0, q1 in zip(VT[:-1], VT[1:]): g = lambda q, d: (*at(a, VW * q), rz(q) + d); (M.quad(g(q1, -.5), g(q0, -.5), g(q0, 0), g(q1, 0), BLUE) if sg < 0 else M.quad(g(q0, -.5), g(q1, -.5), g(q1, 0), g(q0, 0), BLUE))
for a in np.linspace(-.46, .46, 9) * sl:
    for sg in (-1, 1): M.box(at(a, sg * (sw / 2 - .4)), .34, .34, yaw, 12.3, rz(.86) - .2, WHITE)
for a in np.linspace(-.42, .42, 5) * sl:
    for sg in (-.30, .30): M.column(at(a, sg * sw), .8, 0, 6.0, CON, 8)
def stairs(a, b, w, z0, z1, col, k=14):
    a, b = np.asarray(a, float), np.asarray(b, float); d = (b - a) / np.hypot(*(b - a)); y = math.atan2(d[1], d[0]); L = np.hypot(*(b - a)) / k
    for j in range(k): M.box(a + d * L * (j + .5), L * 1.02, w, y, max(0, z0 + (z1 - z0) * (j + 1) / k - .7), z0 + (z1 - z0) * (j + 1) / k, col)
    for sg in (-1, 1): e = np.array([-d[1], d[0]]) * sg * w / 2; M.sweep([a + e, b + e], .1, lambda s: z0 + (z1 - z0) * s / (L * k) + .1, lambda s: z0 + (z1 - z0) * s / (L * k) + 1.1, col * .92)
stairs(at(-sl / 2 - 1, -sw / 2 + 1.6) - u * 11, at(-sl / 2 - 1, -sw / 2 + 1.6), 2.6, 0, 6.6, CON)
# ------------------------------------------------------------------ flyover over the yard
def chain(ids): p = [list(map(tuple, W[i][1])) for i in ids]; o = p[0]; [o.extend(q[1:]) for q in p[1:]]; return soft(o, 6.)
FLY = [chain((22847929, 22847564)), chain((668730723, 668730722))]
def ramp(L, rise, top): return lambda s: .25 + top * np.clip(np.minimum(s, L - s) / rise, 0, 1) ** 1.0 * (1 - .12 * np.clip(np.minimum(s, L - s) / rise, 0, 1))
for p in FLY:
    L = LineString(p).length; z = ramp(L, 112, 8.6); M.sweep(p, 10.2, lambda s: np.maximum(z(s) - 1.1, 0.), z, CON); M.sweep(p, 9.2, z, lambda s: z(s) + .03, hexl('#6a6561'), ends=False)
    for sg in (-1, 1): M.sweep(p, .28, z, lambda s: z(s) + .95, WHITE * .9, off=sg * 4.95)
    g = LineString(p)
    for s in np.arange(14, L, 14.):
        c, a = along(g, s); h = float(z(np.array([s]))[0])
        if h > 5.2 and not rail_u.buffer(-.8).contains(Point(c)): M.box(c, 1.3, 7, a, h - 2, h - 1.05, CON); M.box(c, 1.2, 2.6, a, 0, h - 2, CON)
        elif h <= 5.2: M.box(c, 14.2, 9.6, a, 0, h - .9, CON2, bottom=False)
    for s in np.arange(10, L, 28.): c, a = along(g, s); lamps.append((*c, float(z(np.array([s]))[0]) + .9, a + math.pi / 2, 8.))
# ------------------------------------------------------------------ freeway and the sea link: long ribbons on piers, seen from far away
seen = set()
for r in roads:
    if not r['bridge'] or r['k'] not in ('motorway', 'trunk', 'primary', 'motorway_link', 'trunk_link') or 'Phadnavis' in r['name'] or r['w'] < 6: continue
    g = LineString(r['p']).simplify(.7)
    if g.length < 40: continue
    top = 11. if r['k'].startswith('motorway') else 8.; far_ = np.hypot(*np.mean(r['p'], 0)) > 1500; p = np.asarray(g.segmentize(60).coords); M.sweep(p, r['w'] + 1, top - 1.6, top, CON * 1.02, ends=False); M.sweep(p, .3, top, top + .9, WHITE * .9, off=r['w'] / 2 + .4, ends=False); M.sweep(p, .3, top, top + .9, WHITE * .9, off=-r['w'] / 2 - .4, ends=False)
    for s in np.arange(20, g.length, 48 if far_ else 36): c, a = along(g, s); M.box(c, 1.8, 3.4, a, 0, top - 1.6, CON, bottom=False)
# ------------------------------------------------------------------ footbridges
FB = []
for i, (t, p) in W.items():
    if t.get('bridge') and t.get('highway') in ('footway', 'steps') and len(p) > 1 and min(math.hypot(*q) for q in p) < 480: FB.append((t['highway'], np.asarray(p, float), i))
deck = unary_union([LineString(p).buffer(1.7, cap_style=2, join_style=2) for k, p, i in FB if k == 'footway']); M.prism(deck, 6.3, 6.7, CON); lid = unary_union([LineString(p).buffer(2.1, cap_style=2, join_style=2) for k, p, i in FB if k == 'footway']); M.prism(lid, 9.5, 9.62, TIN, det=1.); M.prism(deck.buffer(.02).difference(deck.buffer(-.1)), 6.7, 7.9, CREAM); M.prism(deck.buffer(.04).difference(deck.buffer(-.04)), 9.0, 9.5, RED)
for k, p, i in FB:
    g = LineString(p)
    if k == 'footway':
        for s in np.arange(1.5, g.length, 4.): c, a = along(g, s); [M.box(c + np.array([-math.sin(a), math.cos(a)]) * o, .12, .12, a, 6.7, 9.5, RED) for o in (-1.6, 1.6)]
        for s in np.arange(5, g.length, 15.):
            c, a = along(g, s)
            if not rail_u.buffer(-1.3).contains(Point(c)): M.box(c, .5, 3., a, 0, 6.3, CON)
    else:
        a, b = p[0], p[-1]; da, db = deck.distance(Point(a)), deck.distance(Point(b)); a, b = (a, b) if da > db else (b, a); base = 1.05 if any(q.buffer(2).contains(Point(a)) for q in plats) else .16; stairs(a, b, 2.6, base, 6.6, CON)
        d = b - a; M.sweep([a + d * .12, b], 3.1, lambda s: base + 3 + (9.5 - base - 3) * s / s.max(), lambda s: base + 3.1 + (9.5 - base - 3) * s / s.max(), TIN, det=1.)
# ------------------------------------------------------------------ platforms: edge, yellow line, roofs on slim columns
for g in plats:
    if g.distance(Point(0, 0)) > 620: continue
    M.prism(g, 0, 1.05, CON2, top=hexl('#a99f90'), bottom=False); inner_ = g.buffer(-.55); M.prism(inner_.difference(inner_.buffer(-.22)), 1.05, 1.062, YEL, bottom=False)
    e = np.array(g.minimum_rotated_rectangle.exterior.coords); a, b = e[1] - e[0], e[2] - e[1]; d = a if np.hypot(*a) > np.hypot(*b) else b; L = np.hypot(*d); d = d / L; m = np.array([-d[1], d[0]]); c0 = np.array(g.centroid.coords[0]); y = math.atan2(d[1], d[0]); wide = g.area / L; hw = min(max(wide * .5 - .2, 1.6), 5.2)
    for s in np.arange(-L * .36, L * .36, 8.):
        c = c0 + d * (s + 4)
        if not g.buffer(-.4).contains(Point(c)): continue
        A_, B_ = c - d * 4.02, c + d * 4.02; z = 4.9
        for sg in (-1, 1):
            o = m * hw * sg; P0, P1 = (A_, B_) if sg > 0 else (B_, A_); M.quad((*P0, z + .75), (*P1, z + .75), (*(P1 + o), z), (*(P0 + o), z), TIN * [1., .97, .9], 1.); M.quad((*P1, z + .67), (*P0, z + .67), (*(P0 + o), z - .08), (*(P1 + o), z - .08), CREAM * .7); M.quad((*(P0 + o), z - .22), (*(P1 + o), z - .22), (*(P1 + o), z), (*(P0 + o), z), RED)
        M.box(c - d * 2, .22, .22, y, 1.05, z + .5, RED); M.box(c + d * 2, .22, .22, y, 1.05, z + .5, RED); M.box(c - d * 2, .14, hw * 1.7, y, z - .02, z + .16, RED); M.box(c + d * 2, .14, hw * 1.7, y, z - .02, z + .16, RED)
        if int(round(s / 8)) % 2: M.box(c, 1.9, .5, y, 1.05, 1.5, hexl('#6f7f86'))
# ------------------------------------------------------------------ the railway's boundary wall
fence = yard.buffer(1.2).simplify(.8)
for q in parts(fence):
    for l in parts(q.exterior.intersection(Point(60, 90).buffer(380)), 'LineString') + (parts(q.exterior.intersection(Point(60, 90).buffer(380)).geoms[0], 'LineString') if 0 else []):
        for s in np.arange(0, l.length - 3, 6.):
            a, b = [np.array(l.interpolate(v).coords[0]) for v in (s, min(s + 5.9, l.length))]; c = (a + b) / 2
            if car.buffer(.3).intersects(LineString([a, b])) or foot_u.buffer(.5).intersects(LineString([a, b])) or any(p.buffer(2).intersects(LineString([a, b])) for p in plats) or deck.buffer(1).contains(Point(c)): continue
            r = rnd(int(abs(c[0] * 31 + c[1] * 17))); M.box(c, np.hypot(*(b - a)), .22, math.atan2(*(b - a)[::-1]), 0, 1.9, [CREAM * .8, CON2, hexl('#b98f62'), hexl('#8fa39b'), CREAM * .8][r.randint(5)], bottom=False)
# ------------------------------------------------------------------ masts and wires over every track near the shop
RT = [LineString(soft(p, 6., 0.)) for i, t, p in rails]; RT = [g for g in RT if g.distance(Point(80, 110)) < 560]
spine = [g for i, t, p in rails for g in [LineString(soft(p, 6., 0.))] if 'Harbour' in t.get('name', '') and g.distance(Point(0, -60)) < 160]
from shapely.ops import linemerge
sp = linemerge(RT); sp = max(parts(sp, 'LineString'), key=lambda g: g.length if g.distance(Point(-10, -110)) < 60 else 0); used = []
def place(p): return all(np.hypot(*(p - q)) > 4 for q in used)
block_ = unary_union([rail_u.buffer(-1.2)] + [g.buffer(-.5) for g in plats])
for g in sorted(RT, key=lambda g: -g.length):
    for s in np.arange(12, g.length, 52.):
        c, a = along(g, s)
        if Z.contains(Point(c)) and all(np.hypot(*(c - q)) > 26 for q in used):
            m = np.array([-math.sin(a), math.cos(a)]); hit = [0.]                 # who else runs next to this track?
            cut = LineString([c - m * 34, c + m * 34]); X = [c + 0]
            off = sorted(float((np.array(q.coords[0]) - c) @ m) for t in RT for q in getattr(t.intersection(cut), 'geoms', [t.intersection(cut)]) if q.geom_type == 'Point')
            grp = [0.]
            for v in [v for v in off if v > .5]:
                if v - grp[-1] < 7.5: grp.append(v)
                else: break
            for v in [v for v in off if v < -.5][::-1]:
                if grp[0] - v < 7.5: grp.insert(0, v)
                else: break
            lo, hi = grp[0] - 2.6, grp[-1] + 2.6; p0, p1 = c + m * lo, c + m * hi; mid = (p0 + p1) / 2; used += [c + m * v for v in grp]
            if len(grp) == 1: masts.append((*p0, a + math.pi / 2, 0.)); M.box(p0, .28, .28, a, 0, 8.2, STEEL_); M.box((p0 + c) / 2 + m * .2, .09, 3.1, a, 6.7, 6.8, STEEL_)
            else: M.box(p0, .34, .34, a, 0, 8.6, STEEL_); M.box(p1, .34, .34, a, 0, 8.6, STEEL_); M.box(mid, .12, hi - lo, a, 8.05, 8.2, STEEL_); M.box(mid, .12, hi - lo, a, 7.4, 7.52, STEEL_); [M.box(c + m * v, .08, .08, a, 7.3 if j % 2 else 7.45, 8.1, STEEL_) for j, v in enumerate(np.arange(lo + .8, hi - .4, 1.5))]
WR = []
for g in RT:
    p = np.asarray(g.intersection(Z).segmentize(26).coords) if g.intersection(Z).geom_type == 'LineString' else None
    if p is None or len(p) < 2: continue
    for z, sag in ((5.75, 0.), (7.1, .55)): q = np.asarray(LineString(p).segmentize(13).coords); s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; WR.append(np.c_[q, z - sag * np.sin(np.pi * ((s / 52) % 1)) ** 2 + sag])
# ------------------------------------------------------------------ street lamps on both sides of the big roads
for r in ground_roads:
    if r['k'] in ('primary', 'secondary') and r['d'] < NEAR:
        for o in parts(LineString(r['p']).parallel_offset(r['w'] / 2 + .9, 'left'), 'LineString'):
            for s in np.arange(8, o.length, 27.):
                c, a = along(o, s)
                if Z.contains(Point(c)) and not car.contains(Point(c)) and not COURT.buffer(1.5).contains(Point(c)) and not station.buffer(2).contains(Point(c)) and not foot_u.contains(Point(c)): lamps.append((*c, .16, a - math.pi / 2, 9.))
for a, b in [(v, 25.1) for v in (-54, -31, -8, 15, 38, 61)] + [(v, -13.7) for v in (-52, -30, -8.5)]:                      # and by hand round the shop, on the far pavements of R.A.K. Road and of the station lane
    c = spot(a, b); w = BX * (-1 if b > 0 else 1); lamps.append((*c, .16, math.atan2(w[1], w[0]), 9. if b > 0 else 7.))
V, N_, C, U, F = M.arrays(); print('landmarks', len(V), 'points', len(F), 'triangles', 'lamps', len(lamps), 'wires', len(WR), sum(map(len, WR)))
if __name__ == '__main__':
    import bpy
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    # openness of every corner: 40 rays into its own half of the world, houses included
    HV, HF, o = [], [], 0
    for h in houses + boxes:
        if h['d'] > 700: continue
        q = np.array(h['g'].exterior.coords)[:-1]; n = len(q); z = h['lv'] * 3.1 + 1; HV.append(np.r_[np.c_[q, np.zeros(n)], np.c_[q, np.full(n, z)]]); HF += [(o + i, o + (i + 1) % n, o + n + (i + 1) % n, o + n + i) for i in range(n)] + [tuple(o + n + i for i in range(n))]; o += 2 * n
    HV.append(np.array([[-3e3, -3e3, 0], [3e3, -3e3, 0], [3e3, 3e3, 0], [-3e3, 3e3, 0]])); HF.append((o, o + 1, o + 2, o + 3)); o += 4
    tree_ = BVHTree.FromPolygons([tuple(v) for v in np.concatenate(HV)] + [tuple(v) for v in V], HF + [tuple(int(i) + o for i in f) for f in F]); r = np.random.RandomState(1)
    k = np.arange(40) + .5; ph = k * 2.39996; ct = np.sqrt(1 - k / 40); st = np.sqrt(k / 40); D_ = np.stack([np.cos(ph) * st, np.sin(ph) * st, ct], 1); mid = np.zeros_like(V); cen = V[F].mean(1); cnt = np.zeros(len(V)); np.add.at(mid, F.ravel(), np.repeat(cen, 3, 0)); np.add.at(cnt, F.ravel(), 1); Pn = V + (mid / cnt[:, None] - V) * .06 + N_ * .05
    key = np.round(np.c_[Pn * 4, N_ * 3]).astype(int); _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); Q = np.zeros(len(idx))
    for j, i in enumerate(idx):
        if np.hypot(*V[i, :2]) > 900: Q[j] = .5 + .5 * max(N_[i, 2], 0); continue
        n = N_[i]; t = np.cross(n, [0, 0, 1.] if abs(n[2]) < .9 else [1., 0, 0]); t /= np.linalg.norm(t); b = np.cross(n, t); W_ = D_[:, :1] * t + D_[:, 1:2] * b + D_[:, 2:] * n; p = Vector(Pn[i]); s = 0.
        for w in W_: s += (tree_.ray_cast(p, Vector(w), 60.)[0] is None) * 1.
        Q[j] = s / 40
    open_ = Q[inv.ravel()]; p = Pack(); idx = np.r_[0:len(V)]
    p.mesh('landmark', 'mesh', V, F, normal=(np.c_[N_, open_ * 2 - 1], 'nrm'), color=(lin2srgb(np.clip(C, 0, 1)), 'u8'), uv=(U.astype(np.float32), 'f32'))
    p.inst('lamp', 'list', len(lamps), at=(np.array([(x, y, z) for x, y, z, a, h in lamps]), 'pos'), turn=(np.array([[(a % (2 * math.pi)) / (2 * math.pi), h / 20] for x, y, z, a, h in lamps]), 'u8'))
    wr = np.concatenate(WR); p.inst('wire', 'list', len(wr), at=(wr, 'pos')); p.write('l.bin', wires=[len(w) for w in WR], station=dict(c=[round(float(v), 2) for v in sc], u=[round(float(v), 4) for v in u], l=round(float(sl), 2), w=round(float(sw), 2)), mono=[[[round(float(v), 1) for v in q] for q in np.asarray(L.simplify(.15).coords)] for L in (A, B)], fly=[[[round(float(v), 1) for v in q] for q in np.asarray(LineString(p_).simplify(.1).coords)] for p_ in FLY]); print('open', open_.mean().round(3))
