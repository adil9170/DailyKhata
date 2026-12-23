"""Words as solid things: real type (Eczar, shaped by HarfBuzz so the Devanagari joins as it should) with thickness and a softly rounded edge.
word(text, height, depth, bevel) -> dict(V, F, N, part)   x along the word, y into the depth (front at y = 0 looks along -y), z up, baseline at z = 0"""
import io, os, math, numpy as np, uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.merge import Merger
from shapely.geometry import Polygon, MultiPolygon
from shapely.ops import unary_union
FONTS = os.environ.get('FONTS', os.path.dirname(os.path.abspath(__file__)) + '/../node_modules/@fontsource'); _f = {}
def font(family, weight, deva):
    k = (family, weight, deva)
    if k not in _f:
        t = TTFont(f"{FONTS}/{family}/files/{family}-{'devanagari' if deva else 'latin'}-{weight}-normal.woff2"); t.flavor = None; b = io.BytesIO(); t.save(b); face = hb.Face(b.getvalue()); _f[k] = (hb.Font(face), face.upem)
    return _f[k]
def outline(text, family='eczar', weight=800, track=0., tol=.0016):
    """polygons with holes, one em = 1"""
    # the Devanagari file has no punctuation of its own: that comes from the Latin file of the same family
    runs = []; x = 0; rings = []
    for c in text: d = '\u0900' <= c <= '\u097f' or (c == ' ' and bool(runs) and runs[-1][0]); runs = runs[:-1] + [(d, runs[-1][1] + c)] if runs and runs[-1][0] == d else runs + [(d, c)]
    shaped = []
    for i, (deva, part) in enumerate(runs): f, em = font(family, weight, deva); b = hb.Buffer(); b.add_str(part); b.guess_segment_properties(); hb.shape(f, b, {'kern': True, 'liga': True}); shaped += [(f, em, g, p, .075 * (i > 0 and j == 0)) for j, (g, p) in enumerate(zip(b.glyph_infos, b.glyph_positions))]
    for f, em, g, p, air in shaped:
        x += air
        path = []; fn = hb.DrawFuncs(); cur = [None]
        def mv(X, Y, d): path.append([(X, Y)]); cur[0] = (X, Y)
        def ln(X, Y, d): path[-1].append((X, Y)); cur[0] = (X, Y)
        def curve(P, n):
            P = np.array(P, float); L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); k = max(3, min(18, int(L / em / .028) + 2))
            for t in np.linspace(0, 1, k + 1)[1:]: q = P.copy(); [q.__setitem__(slice(0, len(q) - 1 - j), q[:len(q) - 1 - j] * (1 - t) + q[1:len(q) - j] * t) for j in range(n)]; path[-1].append(tuple(q[0]))
            cur[0] = tuple(P[-1])
        fn.set_move_to_func(mv); fn.set_line_to_func(ln); fn.set_quadratic_to_func(lambda a, b_, X, Y, d: curve([cur[0], (a, b_), (X, Y)], 2)); fn.set_cubic_to_func(lambda a, b_, c, e, X, Y, d: curve([cur[0], (a, b_), (c, e), (X, Y)], 3)); fn.set_close_path_func(lambda d: None)
        f.draw_glyph(g.codepoint, fn, None); ox, oy = x * em + p.x_offset, p.y_offset
        for r in path:
            r = np.array(r, float); r = r[np.r_[True, np.linalg.norm(np.diff(r, axis=0), axis=1) > 1e-6]]
            if len(r) > 3: rings.append((r + [ox, oy]) / em)
        x += p.x_advance / em + track
    area = lambda r: .5 * np.sum(r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1]); sgn = np.sign(area(max(rings, key=lambda r: abs(area(r))))); poly = [Polygon(r).buffer(0) for r in rings]; solid = [q for q, r in zip(poly, rings) if np.sign(area(r)) == sgn]
    for h in [q for q, r in zip(poly, rings) if np.sign(area(r)) != sgn]:         # a counter cuts only the smallest stroke that holds it
        k = [i for i, o in enumerate(solid) if o.buffer(.002).contains(h)]
        if k: j = min(k, key=lambda i: solid[i].area); solid[j] = solid[j].difference(h)
    g = unary_union(solid).buffer(.0012, join_style=1).buffer(-.0012, join_style=1).simplify(tol * .35); return g, x - track
def word(text, height=1., depth=.2, bevel=.02, family='eczar', weight=800, track=0., rounds=3, back=False):
    """height = one em in scene units"""
    import bpy; g, adv = outline(text, family, weight, track); c = bpy.data.curves.new('w', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = max(depth / 2 - bevel, 0) ; c.bevel_depth = bevel; c.bevel_resolution = rounds - 1; c.offset = -bevel
    for p in (g.geoms if isinstance(g, MultiPolygon) else [g]):
        for r in [p.exterior, *p.interiors]: q = np.array(r.coords)[:-1] * height; s = c.splines.new('POLY'); s.points.add(len(q) - 1); s.points.foreach_set('co', np.c_[q, np.zeros(len(q)), np.ones(len(q))].ravel()); s.use_cyclic_u = True
    o = bpy.data.objects.new('w', c); bpy.context.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); me.calc_loop_triangles(); n = len(me.vertices)
    V = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3)
    # weld, then give every corner a normal: smooth round the bevel, hard where the outline turns a corner
    key = np.round(V / height * 20000).astype(np.int64); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); V = V[first]; T = inv.ravel()[T]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 2] != T[:, 0])]
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]).astype(float); ar = np.linalg.norm(fn, axis=1); ok = ar > 1e-12; T, fn, ar = T[ok], fn[ok], ar[ok]; un = fn / ar[:, None]
    from collections import defaultdict
    at = defaultdict(list); [at[int(i)].append(k) for k, t in enumerate(T) for i in t]; Vo, No, idx, seen = [], [], np.empty_like(T), {}
    for k, t in enumerate(T):
        for j, i in enumerate(t):
            m = np.zeros(3); [m.__iadd__(un[q] * min(ar[q], .02 * height * height) * (1. if un[q] @ un[k] > .62 else 0.)) for q in at[int(i)]]; m /= np.linalg.norm(m) + 1e-12; s = (int(i), *np.round(m * 24).astype(int))
            if s not in seen: seen[s] = len(Vo); Vo.append(V[i]); No.append(m)
            idx[k, j] = seen[s]
    V, N = np.array(Vo), np.array(No); turn = lambda A: np.c_[A[:, 0], -A[:, 2], A[:, 1]]; V, N = turn(V), turn(N); V[:, 1] += depth / 2; front = N[:, 1] < -.999
    if not back: f3 = (N[idx][:, :, 1] > .99).all(1); idx = idx[~f3]; use = np.unique(idx); m = np.full(len(V), -1); m[use] = np.arange(len(use)); V, N, front, idx = V[use], N[use], front[use], m[idx]
    n3 = np.cross(V[idx[:, 1]] - V[idx[:, 0]], V[idx[:, 2]] - V[idx[:, 0]]); flip = np.einsum('ij,ij->i', n3, N[idx[:, 0]]) < 0; idx[flip] = idx[flip][:, ::-1]; return dict(V=V, F=idx, N=N, front=front, adv=adv * height, shape=g)
if __name__ == '__main__':
    import sys
    for t in sys.argv[1:]: w = word(t); print(t, len(w['V']), 'points', len(w['F']), 'triangles', 'advance', round(w['adv'], 3), 'box', w['V'].min(0).round(3), w['V'].max(0).round(3))
