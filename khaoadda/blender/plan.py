"""The real Wadala, from OpenStreetMap to a plan the browser can build from: footprints with heights, roads, rails,
land, water, trees. Metres, shop at 0,0, x east, y north. The browser raises the houses itself (src/wadala/raise.js),
so the whole neighbourhood travels as a few hundred kilobytes.   python plan.py [check.png]"""
import json, gzip, math, os, sys, struct
import numpy as np
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box as sbox
from shapely.ops import unary_union
from shapely.prepared import prep
from shapely.strtree import STRtree
from shapely import constrained_delaunay_triangles
from scipy.interpolate import splprep, splev
HERE = os.path.dirname(os.path.abspath(__file__))
D = json.load(gzip.open(HERE + '/data/wadala.json.gz')); W = {int(i): v for i, v in D['W'].items()}; N = D['N']
X0, X1, Y0, Y1 = -2100, 3000, -2150, 2050                                    # what the camera can ever see of it
NEAR = 520                                                                    # full detail round the shop
rnd = lambda i: np.random.RandomState(int(i) % 99991)
def parts(g, kind='Polygon'): return [q for q in getattr(g, 'geoms', [g]) if not q.is_empty and q.geom_type == kind]
def soft(p, step=4., s=0.):
    """a surveyed polyline as the smooth curve it is in the street"""
    p = np.asarray(p, float); p = p[np.r_[True, np.hypot(*np.diff(p, axis=0).T) > .05]]
    if len(p) < 4: return p
    L = np.hypot(*np.diff(p, axis=0).T).sum(); tck, _ = splprep(p.T, s=s, k=3)
    return np.stack(splev(np.linspace(0, 1, max(4, int(L / step))), tck), 1)
def corridor(p):
    """how far from what the camera flies past: the shop, and the tracks to the north-east of it"""
    p = np.atleast_2d(p); a = np.array([0., 0.]); b = np.array([210., 300.]); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1)
    return np.hypot(*(p - a - t[:, None] * d).T).min()

# ------------------------------------------------------------------ the shop's own place: the south-west head of the market row, on the strip between R.A.K. Road and the station lane
AX = np.array([.6428, .7660]); BX = np.array([-.7660, .6428])                 # along the row to the north-east; across it, towards R.A.K. Road
def spot(a, b): return AX * a + BX * b
def patch(a0, a1, b0, b1): return Polygon([spot(a0, b0), spot(a1, b0), spot(a1, b1), spot(a0, b1)])
SHOP = (-3.4, 2.4, 0., 6.2)                                                   # a0, a1, b0, b1
COURT = patch(-52, 3, -5.5, 9.6)                                              # open ground in front of it: no trees, no huts
KATTA = spot(-23, -3.6)                                                       # one tree at its kerb, in whose shade everybody sits
ROW = [(a, a + w) for a, w in ((2.6, 3.3), (6.0, 6.6), (12.7, 3.3), (16.1, 3.3), (19.5, 6.6), (26.2, 3.3), (29.6, 6.6), (36.3, 3.3), (39.7, 6.6), (46.4, 3.3))]
# ------------------------------------------------------------------ houses
STATION = 369464204                                                          # monorail station "Wadala Bridge", built by hand (landmark.py)
COLONY = [Polygon(p) for t, p in W.values() if t.get('name') in ('Dadar Parsi Colony', 'Dadar Hindu Colony') and len(p) > 3]
rails = [(i, t, p) for i, (t, p) in W.items() if t.get('railway') == 'rail' and len(p) > 1]
rail_u = unary_union([LineString(p).buffer(3.0) for i, t, p in rails])
plats = [Polygon(p).buffer(0) for i, (t, p) in W.items() if t.get('railway') == 'platform' and len(p) > 3]
houses = []
for i, (t, p) in W.items():
    if 'building' not in t or len(p) < 4 or i == STATION or t['building'] in ('storage_tank', 'roof', 'train_station') or t.get('man_made') == 'storage_tank': continue
    g = Polygon(p).buffer(0); g = max(parts(g) or [Polygon()], key=lambda q: q.area)
    c = g.centroid
    if g.is_empty or not (X0 < c.x < X1 and Y0 < c.y < Y1): continue
    dist = corridor([(c.x, c.y)]); a = g.area
    if a < (24 if dist < NEAR else 55 if dist < 1300 else 90): continue
    g = g.simplify(.35 if dist < NEAR else .9 if dist < 1300 else 1.8); g = max(parts(g.buffer(0)) or [Polygon()], key=lambda q: q.area)
    if g.is_empty: continue
    r = rnd(i); kind = t['building']; lv = t.get('building:levels', ''); lv = int(lv) if lv.isdigit() else 0
    colony = any(q.contains(c) for q in COLONY)
    works = kind in ('industrial', 'warehouse', 'commercial', 'retail') and a > 900 or 'Workshop' in str(t.get('name')) or (a > 2600 and not lv)
    if not lv:
        if works: lv = 2
        elif colony: lv = int(r.choice([3, 3, 4, 4, 5, 7], p=[.26, .24, .26, .12, .08, .04]))
        elif a < 80: lv = int(r.choice([1, 2, 2, 3]))
        elif a < 1300: lv = int(r.choice([3, 4, 4, 5, 5, 6, 7, 9, 13], p=[.14, .20, .20, .17, .11, .07, .06, .03, .02]))
        else: lv = int(r.choice([3, 4, 5]))
    if rail_u.distance(c) < 11 or math.hypot(c.x, c.y) < 34: lv = min(lv, 2)     # booking offices and sheds along the tracks
    if math.hypot(c.x - 17.5, c.y - 1) < 9: lv = 1
    houses.append(dict(g=g, lv=lv, works=bool(works), colony=colony, d=dist, seed=int(r.randint(256)), a=a, id=i))
# where the map has no house yet: rectangles from Google's open footprints (blender/data/open.json.gz)
def rect(x, y, w, h, a): c, s = math.cos(a), math.sin(a); return [(x + c * u - s * v, y + s * u + c * v) for u, v in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]
CAMPUS = (-60, 180, 205, 400)                                                 # the hospital grounds: old trees, low buildings
boxes = []; station = Polygon([np.array(W[STATION][1][i]) + AX * (21. if i < 2 else 0.) for i in range(4)]); keep_off = unary_union([rail_u.buffer(1.5), station.buffer(7), *plats])
for i, (x, y, w, h, a) in enumerate(json.load(gzip.open(HERE + '/data/open.json.gz'))):
    if not (X0 < x < X1 and Y0 < y < Y1): continue
    d = corridor([(x, y)]); A = w * h
    if A < (16 if d < 700 else 26 if d < 1400 else 44) or COURT.contains(Point(x, y)): continue
    if d < 700 and keep_off.intersects(Polygon(rect(x, y, w, h, a))): continue
    r = rnd(i * 7 + 3); hut = A < 62 and r.uniform() < .86
    lv = int(r.choice([1, 2, 2, 3])) if A < 62 else int(r.choice([2, 3, 3, 4])) if A < 130 else int(r.choice([3, 4, 5, 5, 6, 7])) if A < 700 else int(r.choice([2, 4, 5]))
    if CAMPUS[0] < x < CAMPUS[2] and CAMPUS[1] < y < CAMPUS[3]: lv = min(lv, 2)
    if rail_u.distance(Point(x, y)) < 12: lv = min(lv, 2)
    h_ = dict(g=Polygon(rect(x, y, w, h, a)), lv=lv, works=A > 1500, colony=False, hut=hut, d=d, seed=int(r.randint(256)), a=A, id=-i - 1, box=(x, y, w, h, a))
    (houses if d < NEAR and A >= 62 else boxes).append(h_)
for i, (a0, a1) in enumerate(ROW):                                            # the market itself: one storey, every shop under its own roof
    c = spot((a0 + a1) / 2, 3.1); boxes.append(dict(g=patch(a0, a1, .0, 6.2), lv=1, works=False, colony=False, hut=True, market=True, d=0., seed=int(rnd(i * 5 + 1).randint(256)), a=(a1 - a0) * 6.2, id=-90000 - i, box=(*c, a1 - a0, 6.2, math.atan2(AX[1], AX[0]))))
houses.sort(key=lambda h: h['d']); boxes.sort(key=lambda h: h['d'])

# ------------------------------------------------------------------ roads
WIDE = dict(motorway=13, trunk=12.5, primary=9.5, secondary=9, tertiary=8, unclassified=7, residential=6.6, living_street=5, service=4.2, motorway_link=7, trunk_link=7, primary_link=6.5, secondary_link=6.5, tertiary_link=6, footway=2.4, steps=2.4, path=1.8, track=3)
BIG = ('motorway', 'trunk', 'primary', 'secondary', 'tertiary')
roads = []
for i, (t, p) in W.items():
    k = t.get('highway')
    if k not in WIDE or len(p) < 2 or t.get('tunnel'): continue
    if not any(X0 - 200 < q[0] < X1 + 200 and Y0 - 200 < q[1] < Y1 + 200 for q in p): continue
    d = corridor(p); small = k in ('footway', 'steps', 'path', 'track', 'service')
    if small and d > NEAR: continue
    roads.append(dict(k=k, w=WIDE[k], p=soft(p, 5 if d < NEAR else 14) if not small else np.asarray(p, float), bridge=bool(t.get('bridge')), name=t.get('name', ''), d=d, id=i, one=t.get('oneway') == 'yes'))
ground_roads = [r for r in roads if not r['bridge']]

# ------------------------------------------------------------------ land
CLASS = dict(plot=0, asphalt=1, pave=2, green=3, ballast=4, works=5, mangrove=6, marsh=7, salt=8, sea=9, platform=10, line=11, dirt=12, salt_edge=13)
land = []
def ring(p): return Polygon(p).buffer(0)
for i, (t, p) in W.items():
    if len(p) < 4: continue
    k = None
    if t.get('landuse') == 'salt_pond': k = 'salt'
    elif t.get('natural') == 'water' or t.get('landuse') == 'basin': k = 'salt'
    elif t.get('wetland') == 'mangrove': k = 'mangrove'
    elif t.get('natural') == 'wetland': k = 'marsh'
    elif t.get('leisure') in ('park', 'garden', 'pitch', 'playground', 'recreation_ground') or t.get('landuse') in ('recreation_ground', 'grass', 'forest', 'cemetery') or t.get('natural') in ('wood', 'scrub'): k = 'green'
    elif t.get('landuse') == 'railway': k = 'ballast'
    elif t.get('landuse') in ('industrial', 'commercial', 'construction', 'port'): k = 'works'
    if not k: continue
    g = ring(p).intersection(sbox(X0 - 600, Y0 - 600, X1 + 600, Y1 + 600))
    for q in parts(g):
        if q.area > 120: land.append((k, q))
# the harbour: everything seaward of the coastline
co = {i: p for i, (t, p) in W.items() if t.get('natural') == 'coastline'}
chain = [co.pop(206817499)]
while True:
    e = chain[-1][-1]; n = [i for i, p in co.items() if math.hypot(p[0][0] - e[0], p[0][1] - e[1]) < 3]
    if not n: break
    chain.append(co.pop(n[0]))
coast = np.concatenate([np.asarray(c) for c in chain])
sea = Polygon(np.r_[coast, [[coast[-1][0] + 200, -5200], [coast[0][0], -5200]]]).buffer(0)
land.insert(0, ('sea', sea))

# ---- close to the shop every kerb is real: plots, pavement and road are cut from each other
Z = Point(105, 150).buffer(NEAR + 90, quad_segs=24)
car = unary_union([LineString(r['p']).buffer(r['w'] / 2, cap_style=1) for r in ground_roads if r['d'] < NEAR + 60 and r['k'] not in ('footway', 'steps', 'path')]).buffer(1.2).buffer(-1.2)
foot_u = unary_union([h['g'] for h in houses if h['d'] < NEAR + 60])
yard = unary_union([rail_u.intersection(Z).buffer(2.2).buffer(-.2)] + [q.intersection(Z) for k, q in land if k == 'ballast']).buffer(0)
plots = Z.difference(car).difference(yard.difference(car)); plots = unary_union([q for q in parts(plots) if q.area > 9]).simplify(.12)
inner = plots.buffer(-1.9).buffer(.5)
green = unary_union([q for k, q in land if k == 'green']).intersection(inner)
green = unary_union([green, sbox(CAMPUS[0], CAMPUS[1], CAMPUS[2], CAMPUS[3]).intersection(inner)]).buffer(0)
close = []                                                                    # (class, z, polygon)
close.append(('asphalt', .0, Z.intersection(car.buffer(3))))
close.append(('ballast', .02, yard.intersection(Z)))
close.append(('pave', .16, plots)); close.append(('plot', .18, inner.difference(green))); close.append(('green', .20, green))
for g in plats:
    if g.distance(Point(0, 0)) < NEAR: close.append(('platform', 1.05, g))

# ------------------------------------------------------------------ trees
block = [h['g'].buffer(1.0) for h in houses + boxes] + [LineString(r['p']).buffer(r['w'] / 2 + .4) for r in roads if r['k'] not in ('footway', 'path')] + [station.buffer(9), rail_u.buffer(3.4)] + [g.buffer(1) for g in plats] + [q for k, q in land if k in ('salt', 'sea', 'marsh', 'ballast')] + [COURT]
BT = STRtree(block)
def free(x, y):
    q = Point(x, y); return not any(block[j].contains(q) for j in BT.query(q))
trees = []; cell = {}
def plant(x, y, size, kind, gap):
    """size 0..1; kind 0 broad, 1 round, 2 slim, 3 coconut palm"""
    if not (X0 < x < X1 and Y0 < y < Y1): return False
    k = (int(x // 8), int(y // 8))
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for q in cell.get((k[0] + a, k[1] + b), ()):
                if math.hypot(q[0] - x, q[1] - y) < gap: return False
    if not free(x, y): return False
    cell.setdefault(k, []).append((x, y)); trees.append((x, y, size, kind)); return True
r = np.random.RandomState(7)
def kind(x, y, wet=.12):
    q = r.uniform()
    return 3 if q < wet else 0 if q < .42 else 1 if q < .78 else 2
colony_p = [prep(q.buffer(30)) for q in COLONY]
for i, t in ((i, v) for i, v in N.items() if v[0].get('natural') == 'tree'): plant(*t[1], r.uniform(.4, .9), kind(*t[1]), 2.5)
for q in sorted(ground_roads, key=lambda q: q['d']):
    if q['k'] in ('footway', 'path', 'steps', 'track', 'motorway', 'motorway_link'): continue
    for side in ('left', 'right'):
        for o in parts(LineString(q['p']).parallel_offset(q['w'] / 2 + 1.9, side), 'LineString'):
            s = r.uniform(2, 9)
            while s < o.length:
                c = o.interpolate(s); lush = any(P.contains(c) for P in colony_p); far = corridor([(c.x, c.y)])
                if far < 1700 and r.uniform() < (.88 if lush else .58) * (1 if far < 900 else .62): plant(c.x + r.normal() * .5, c.y + r.normal() * .5, r.uniform(.5, 1.) if lush else r.uniform(.25, .85), kind(c.x, c.y, .07 if lush else .16), 5.4 if lush else 5.8)
                s += r.uniform(6.5, 12.5)
for k, g in land:                                                             # parks: big old trees round the edge, a few inside
    if k != 'green': continue
    x0, y0, x1, y1 = g.bounds
    for _ in range(int(min(g.area, 40000) / 46)):
        c = Point(r.uniform(x0, x1), r.uniform(y0, y1)); e = g.boundary.distance(c)
        if g.contains(c) and r.uniform() < (.95 if e < 9 else .16): plant(c.x, c.y, r.uniform(.55, 1.), kind(c.x, c.y, .08), 6.4)
for h in houses + [b for b in boxes if b['a'] > 90]:                             # courtyards
    if h['d'] > 1500: continue
    c = h['g'].centroid; n = 3 if h['d'] < NEAR else 2
    R = math.sqrt(h['a']) * .5
    for _ in range(n):
        a = r.uniform(0, 6.28); q = R + r.uniform(4, 11)
        if r.uniform() < (.8 if h['colony'] else .5): plant(c.x + math.cos(a) * q, c.y + math.sin(a) * q, r.uniform(.3, .85), kind(c.x, c.y, .22), 5.2)
for _ in range(900):                                                          # the hospital grounds
    c = (r.uniform(CAMPUS[0], CAMPUS[2]), r.uniform(CAMPUS[1], CAMPUS[3])); plant(*c, r.uniform(.45, 1.), kind(*c, .12), 7.2)
for k, g in land:                                                             # mangroves: a low closed canopy
    if k != 'mangrove': continue
    x0, y0, x1, y1 = g.bounds
    for _ in range(int(g.area / 520)):
        c = Point(r.uniform(x0, x1), r.uniform(y0, y1))
        if g.contains(c): plant(c.x, c.y, r.uniform(.05, .3), 1, 12)
edge = rail_u.buffer(9).difference(rail_u.buffer(5.5))                         # scrub along the tracks
for q in parts(edge.intersection(Z)):
    for s in np.arange(0, q.exterior.length, 7.5):
        c = q.exterior.interpolate(s)
        if r.uniform() < .42: plant(c.x, c.y, r.uniform(.0, .35), 1 if r.uniform() < .8 else 2, 4.6)
# ------------------------------------------------------------------ the ways things take: long runs of road and track, joined end to end
def route(start, ways, reach):
    """follows a way in both directions, always straight on, for as long as it goes"""
    ends = {}; key = lambda q: (round(q[0]), round(q[1]))
    for i, p in ways.items(): ends.setdefault(key(p[0]), []).append((i, 1)); ends.setdefault(key(p[-1]), []).append((i, -1))
    line = [tuple(q) for q in ways[start]]; used = {start}
    for flip in (0, 1):
        while True:
            a, b = np.array(line[-2]), np.array(line[-1]); d = (b - a) / (np.hypot(*(b - a)) + 1e-9); best = None
            for i, sg in ends.get(key(b), []):
                if i in used: continue
                q = ways[i][::sg]; e = np.array(q[1]) - np.array(q[0]); c = d @ e / (np.hypot(*e) + 1e-9)
                if c > .72 and (best is None or c > best[0]): best = (c, i, sg)
            if not best or LineString(line).length > reach: break
            used.add(best[1]); line += [tuple(q) for q in ways[best[1]][::best[2]][1:]]
        line = line[::-1]
    return soft(line, 9., .4)
def pick(name, ways, tags): c = [(LineString(p).distance(Point(0, -40)), i) for i, p in ways.items() if name in str(tags[i].get('name', ''))]; return min(c)[1] if c else None
trees.insert(0, (*KATTA, .46, 1)); trees = np.array(trees)
print(len(houses), 'houses', len(boxes), 'boxes', len(roads), 'roads', len(rails), 'rails', len(land), 'land', len(trees), 'trees', 'near houses', sum(h['d'] < NEAR for h in houses), 'near trees', sum(1 for t in trees if corridor([t[:2]]) < NEAR))
if __name__ == '__main__' and len(sys.argv) > 1:
    from PIL import Image, ImageDraw
    def view(R, S, cx, cy):
        im = Image.new('RGB', (S, S), (205, 192, 172)); d = ImageDraw.Draw(im); k = S / 2 / R; P = lambda p: [((x - cx + R) * k, (R - y + cy) * k) for x, y in p]
        C = dict(plot='#cbbda6', asphalt='#8d8781', pave='#b8ae9f', green='#9fae6c', ballast='#a18f7a', works='#bcae98', mangrove='#5d7348', marsh='#8a8a63', salt='#9fc0cc', sea='#7fa8bb', platform='#d8d0c2')
        for c, g in land: [d.polygon(P(q.exterior.coords), fill=C[c]) for q in parts(g)]
        for q in ground_roads: d.line(P(q['p']), fill=C['asphalt'], width=max(1, round(q['w'] * k)))
        for c, z, g in close:
            for q in parts(g):
                d.polygon(P(q.exterior.coords), fill=C[c])
                if c in ('asphalt',): continue
        for h in houses: v = min(255, 150 + h['lv'] * 9); d.polygon(P(h['g'].exterior.coords), fill=(v, int(v * .72), int(v * .5)))
        for h in boxes: v = 175 + h['lv'] * 14; d.polygon(P(h['g'].exterior.coords), fill=(v - 40, v - 45, v - 40) if h['hut'] else (v, int(v * .76), int(v * .58)))
        for q in roads:
            if q['bridge']: d.line(P(q['p']), fill='#fff', width=max(1, round(q['w'] * k)))
        for i, t, p in rails: d.line(P(p), fill='#333')
        for x, y, s, q in trees: (a, b), = P([(x, y)]); e = (2 + 4.5 * s) * k; d.ellipse((a - e, b - e, a + e, b + e), fill='#4f7a3a' if q < 3 else '#7ba04a')
        (a, b), = P([(0, 0)]); d.ellipse((a - 6, b - 6, a + 6, b + 6), fill='#fd8701', outline='black'); return im
    a, b = view(2150, 1150, 400, -50), view(430, 1150, 60, 80); o = Image.new('RGB', (2310, 1150)); o.paste(a, (0, 0)); o.paste(b, (1160, 0)); o.save(sys.argv[1], quality=88)
