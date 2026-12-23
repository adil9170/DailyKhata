"""The lettering, one file for each moment it is needed: o.bin the title, h.bin the word that puffs up with the bread, nL.bin / nS.bin the names of the dishes\nfor wide and for upright screens (unit: 10 cm), v.bin the words over the city (metres).   python export_words.py [o|nL|nS|v ...]"""
import sys
from scipy import ndimage
from scipy.spatial import Delaunay
from words import *
from webio import *
FILES = {                                                                    # name, text, em, depth, bevel
    'nL': dict(solid=[('bhature', 'Bhature', 2., .42, .022), ('puri', 'Puri', 2., .42, .022)], flat=[('rice', 'Rice')]),
    'nS': dict(solid=[('bhature', 'भटूरे', 2., .42, .022), ('puri', 'पूरी', 2., .42, .022)], flat=[('rice', 'राइस')]),
    'v': dict(solid=[('vadala', 'वडाळा', 60, 16., 1.1), ('come', 'आ जाओ', 2., .34, .02)], flat=[]),
    'o': dict(solid=[], flat=[('t0', 'Wadala’s'), ('t1', 'other'), ('t2', 'sunrise.')]),
    'h': dict(solid=[], flat=[], puffed=[('phool', 'फूल गया!')])}
def tidy(V, F):
    """triangles in walking order: neighbours in space are neighbours in the file, which packs far better"""
    c = V[F].mean(1); e = np.ptp(V[:, 0]) / 90; k = np.lexsort((c[:, -1], np.round(c[:, 0] / e))); return F[k]
def turn2(a): u, v = a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]; return u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]
def flat(text, **k):
    """only the face of the letters, for paint and for titles"""
    import bpy; g, adv = outline(text, tol=.0006, **k); c = bpy.data.curves.new('w', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'
    for p in (g.geoms if isinstance(g, MultiPolygon) else [g]):
        for r in [p.exterior, *p.interiors]: q = np.array(r.coords)[:-1]; s = c.splines.new('POLY'); s.points.add(len(q) - 1); s.points.foreach_set('co', np.c_[q, np.zeros(len(q)), np.ones(len(q))].ravel()); s.use_cyclic_u = True
    o = bpy.data.objects.new('w', c); bpy.context.collection.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); me.calc_loop_triangles(); V = np.array([v.co[:2] for v in me.vertices]); T = np.array([t.vertices[:] for t in me.loop_triangles]); s = turn2(V[T]); T = T[np.abs(s) > 1e-10]; s = s[np.abs(s) > 1e-10]; T[s < 0] = T[s < 0][:, ::-1]; key, first, inv = np.unique(np.round(V, 6), axis=0, return_index=True, return_inverse=True); return V[first], inv.ravel()[T], adv
def puffed(text, res=230, step=.022):
    """letters like fried bread: d = distance from the outline (0 at the edge), z = how far the dough stands up there"""
    g, adv = outline(text, 'modak', 400, tol=.0008); x0, y0, x1, y1 = g.bounds; x0 -= .06; y0 -= .06; w, h = int((x1 - x0 + .06) * res), int((y1 - y0 + .06) * res)
    from PIL import Image, ImageDraw; k = 4; im = Image.new('L', (w * k, h * k)); d = ImageDraw.Draw(im)
    for p in (g.geoms if isinstance(g, MultiPolygon) else [g]):
        for i, r in enumerate([p.exterior, *p.interiors]): d.polygon([((x - x0) * res * k, (y - y0) * res * k) for x, y in r.coords], fill=0 if i else 255)
    D = ndimage.distance_transform_edt(np.asarray(im) > 127)[::k, ::k] / k / res
    # the dough is under pressure: a skin stretched over the outline (Poisson), not a cone
    m = D > 0; H = np.sqrt(D); 
    for it, s in ((400, 8), (400, 4), (500, 2), (500, 1)):
        a = H[::s, ::s].copy(); b = m[::s, ::s]; src = .5 * (s / res) ** 2 * 34
        for _ in range(it): a = np.where(b, .25 * (np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) + src * .5, 0)
        H = np.where(m, ndimage.zoom(a, (H.shape[0] / a.shape[0], H.shape[1] / a.shape[1]), order=1)[:H.shape[0], :H.shape[1]], 0)
    H = np.sqrt(np.maximum(H, 0)); H *= .17 / np.percentile(H[m], 99); at = lambda A, p: ndimage.map_coordinates(A, [(p[:, 1] - y0) * res, (p[:, 0] - x0) * res], order=1)
    V = []; F = []; c = 0; rs = np.random.RandomState(3); import shapely
    for p in (g.geoms if isinstance(g, MultiPolygon) else [g]):
        rim = []
        for off in (0, .006, .016, .032):                                                            # rows that follow the outline, then a loose field inside
            q = p.buffer(-off) if off else p
            for u in (q.geoms if isinstance(q, MultiPolygon) else [q]):
                for r in ([u.exterior, *u.interiors] if not u.is_empty else []): n = max(6, int(r.length / (.012 if off < .02 else step))); rim.append(np.array([r.interpolate(t, normalized=True).coords[0] for t in np.arange(n) / n]))
        bx = p.bounds; X, Y = np.meshgrid(np.arange(bx[0], bx[2], step), np.arange(bx[1], bx[3], step * .866)); X[1::2] += step / 2; f = np.c_[X.ravel(), Y.ravel()] + rs.uniform(-.1, .1, (X.size, 2)) * step; f = f[shapely.contains_xy(p.buffer(-.045), f[:, 0], f[:, 1])]; pts = np.unique(np.round(np.concatenate([*rim, f]), 5), axis=0); t = Delaunay(pts).simplices; ce = pts[t].mean(1); t = t[shapely.contains_xy(p.buffer(1e-4), ce[:, 0], ce[:, 1])]
        s = turn2(pts[t]); t = t[np.abs(s) > 1e-9]; s = s[np.abs(s) > 1e-9]; t[s < 0] = t[s < 0][:, ::-1]; V.append(pts); F.append(t + c); c += len(pts)
    V = np.concatenate(V); F = np.concatenate(F); P = shapely.points(V); far = shapely.distance(P, g.boundary); foot = shapely.get_coordinates(shapely.shortest_line(P, g.boundary))[1::2]
    # close to the outline the picture of heights is too coarse: there the skin follows its own law, the square root of the distance, up to where the picture can be trusted
    IN = .045; d = np.maximum(far, 1e-6); inner = np.where((far < IN)[:, None] & (far > 1e-5)[:, None], foot + (V - foot) / d[:, None] * IN, V); z = np.where(far < IN, at(H, inner) * np.sqrt(np.clip(far / IN, 0, 1)), at(H, V)); z[far <= 1e-5] = 0
    W = np.c_[V, z]; fn = np.cross(W[F[:, 1]] - W[F[:, 0]], W[F[:, 2]] - W[F[:, 0]]); N = np.zeros_like(W); [np.add.at(N, F[:, i], fn) for i in range(3)]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12); return V, F, N, z, far, adv
def shade(name, text, margin=.45, res=150):
    """the shadow such a word casts, flat on the table: red close to it, green further away. The picture reaches `margin` (em) beyond the word on every side"""
    from PIL import Image, ImageDraw; g, adv = outline(text, 'modak', 400, tol=.002); x0, y0, x1, y1 = g.bounds; x0 -= margin; y0 -= margin; w, h = int((x1 - x0 + margin) * res), int((y1 - y0 + margin) * res); k = 3; im = Image.new('L', (w * k, h * k)); d = ImageDraw.Draw(im)
    for p in (g.geoms if isinstance(g, MultiPolygon) else [g]):
        for i, r in enumerate([p.exterior, *p.interiors]): d.polygon([((x - x0) * res * k, (y - y0) * res * k) for x, y in r.coords], fill=0 if i else 255)
    a = np.asarray(im, float)[::k, ::k] / 255; img(name, np.dstack([ndimage.gaussian_filter(a, .03 * res), ndimage.gaussian_filter(a, .13 * res), a * 0]), 58); return [round(float(v), 4) for v in (x0, y0, x0 + w / res, y0 + h / res)]
if __name__ == '__main__':
    for fn in sys.argv[1:] or FILES:
        p = Pack(); H = {}; box = lambda adv, V: [round(float(x), 4) for x in (adv, *V.min(0), *V.max(0))]
        for name, text, em, depth, bevel in FILES[fn]['solid']: w = word(text, em, depth, bevel, rounds=2); p.mesh(name, 'mesh', w['V'], tidy(w['V'], w['F']), normal=(np.c_[w['N'], np.ones(len(w['V']))], 'nrm')); H[name] = [em, *box(w['adv'], w['V'])]; print(name, text, len(w['V']), len(w['F']), H[name], flush=True)
        for name, text in FILES[fn]['flat']: V, F, adv = flat(text); V = np.c_[V, np.zeros(len(V))]; p.mesh(name, 'mesh', V, tidy(V, F)); H[name] = [1, *box(adv, V)]; print(name, text, len(V), len(F), H[name], flush=True)
        for name, text in FILES[fn].get('puffed', []): V, F, N, z, d, adv = puffed(text, step=.03); V = np.c_[V, z]; p.mesh(name, 'mesh', V, tidy(V, F), normal=(np.c_[N, np.clip(d / .14, 0, 1)], 'nrm')); H[name] = [1, *box(adv, V)]; print(name, len(V), len(F), H[name], 'widest stroke', round(float(d.max()) * 2, 3))
        more = dict(shade=shade('h_shade', FILES[fn]['puffed'][0][1])) if fn == 'h' else {}
        p.write(fn + '.bin', words=H, **more)
