"""The one with a spoon: it lies across the border of rice and chole, the first bite already on it.
spoon.py pixels-per-unit samples [tag]  ->  out/spoon{tag}_{with,without,cover}.exr and .npz (heights). Seen from straight above, turned so that the spoon lies level.
export_spoon.py makes one card of it: colour, coverage, shadow, height. In the browser the heights lift it into a relief, so it holds when the camera comes from the side"""
import sys, time, os; t0 = time.time(); ALONE = __name__ == '__main__'
if ALONE: PX, spp, tag = int(sys.argv[1]), int(sys.argv[2]), (sys.argv[3] if len(sys.argv) > 3 else ''); sys.argv = ['x']
from counter import *
from mathutils.bvhtree import BVHTree
L, UC, TURN = 1.86, .275, -21.; AT = (.035, -.13); BOX = (-.30, 2.02, -.42, .36)                # length, middle of its bowl, how it lies (degrees), where on the plate; the card, in the spoon's own frame
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
def tail(u): return np.sqrt(np.clip(1 - np.clip((u - (L - .082)) / .082, 0, 1) ** 2, 1e-4, 1))       # a round end
def width(u):
    t = np.clip(u / .60, 0, 1) ** .84; b = .198 * np.clip(1 - np.abs(2 * t - 1) ** 2.35, 0, 1) ** .56; h = np.interp(u, [.50, .66, 1.0, 1.5, 1.72, 2.], [.030, .034, .046, .074, .080, .080]); h = h * tail(u); return np.where(u < .66, np.maximum(b, np.where(u > .30, h, 0) * sm(.40, .60, u)), h)
def rim(u): return np.interp(u, np.linspace(0, L, 40), np.interp(np.linspace(0, L, 40), [0, .30, .46, .60, .74, .92, 1.25, 1.55, L], [.012, 0, .004, .038, .086, .098, .066, .034, .040]))
def deep(u): return .112 * np.sin(np.pi * np.clip(u / .625, 0, 1) ** .88) ** .72
def middle(u, v): k = sm(.52, .70, u); return rim(u) - deep(u) * np.clip(1 - v * v, 0, 1) ** .90 * (1 - k) + .026 * (1 - v * v) * k * tail(u) ** 2
def spoon(mt):
    m = 112; u = np.r_[.10 * np.linspace(0, 1, 40)[:-1] ** 2, np.linspace(.10, L - .082, 200)[:-1], L - .082 * (1 - np.sin(np.linspace(0, np.pi / 2, 40)))]; n = len(u); f = np.linspace(0, 2 * np.pi, m); U, F = np.meshgrid(u, f, indexing='ij'); v = np.cos(F); w = width(U)
    th = .5 * np.interp(U, [0, .5, .7, L], [.017, .020, .034, .026]); z = middle(U, v) + np.sign(np.sin(F)) * th * np.sqrt(np.clip(1 - np.abs(v) ** 7, 0, 1)); o = mesh('spoon', np.stack([U, w * v, z], -1), tube_faces(n, m)); o.data.materials.append(mt); return o
def heap(u, v):                                                                                    # the bite: rice as high as a spoon will carry
    q = np.stack([np.asarray(u, float) * 9, np.asarray(v, float) * 9, 0 * np.asarray(u, float) + 3.], -1); r2 = ((u - .255) / .238) ** 2 + (v / .172) ** 2; return -.052 + .205 * np.clip(1 - r2, 0, 1) ** .62 * (1 + .16 * fbm(q, 2))
def grains(n, seed=4):
    rs = np.random.RandomState(seed); u = rs.uniform(.0, .52, 9 * n); v = rs.uniform(-.19, .19, 9 * n); e = .006; h = heap(u, v); hu = (heap(u + e, v) - heap(u - e, v)) / (2 * e); hv = (heap(u, v + e) - heap(u, v - e)) / (2 * e); ok = (h > -.045) & (np.abs(v) < width(u) * 1.02) & (rs.uniform(size=9 * n) < np.sqrt(1 + hu * hu + hv * hv) / 2.6)
    u, v, h, hu, hv = [a[ok][:n] for a in (u, v, h, hu, hv)]; m = len(u); hu, hv = np.clip(hu, -1.3, 1.3), np.clip(hv, -1.3, 1.3); N = unit(np.stack([-hu, -hv, np.ones(m)], 1)); y = rs.uniform(0, 2 * np.pi, m); T = np.stack([np.cos(y), np.sin(y), 0 * y], 1); T = unit(T - N * (T * N).sum(1, keepdims=True)); a = rs.normal(size=m) * .24 + (rs.uniform(size=m) < .14) * rs.uniform(-.6, .6, m); A = T * np.cos(a)[:, None] + N * np.sin(a)[:, None]; B_ = unit(np.cross(N, A)); return np.stack([u, v, h + rs.uniform(-.008, .020, m)], 1), np.stack([A, B_, np.cross(A, B_)], 2), rs.uniform(.80, 1.04, m), rs.uniform(size=m)
PEAS = np.array([(.352, .034, .073), (.318, -.088, .066), (.432, -.046, .061), (.440, .078, .055)])
def bite(mt):
    p = np.array([(u, v, float(heap(u, v)) + r * .46) for u, v, r in PEAS]); r = PEAS[:, 2]; c = .0022; X, Y = np.meshgrid(np.arange(.10, .56, c), np.arange(-.20, .19, c)); H = heap(X, Y)
    d = np.min([np.hypot(X - a, Y - b) - q for a, b, q in PEAS], 0); q = np.stack([X * 13, Y * 13, 0 * X + 8.], -1); edge = .052 + .034 * fbm(q, 2) - d; g = F2.gravy(X, Y, p, r, H + .022, 11, n=c); k = np.sqrt(np.clip(1 - (1 - np.clip(edge / .032, 0, 1)) ** 2, 0, 1)); z = H - .010 + (g['P'][..., 2] - H + .010) * k; F = grid_faces(*X.shape); F = F[(edge > -.002).ravel()[F].all(1)]; O = [grid_obj('gravy', np.stack([X, Y, z], -1), F, mt['gravy'], col=g['col'], rough=g['rough'])]
    O.append(chickpeas(p, r, np.array([float(heap(a, b)) + .020 for a, b, _ in PEAS]), 21, mt, np.zeros(3), 44)); pos, R, sc, rnd = grains(760); near = np.min([np.hypot(pos[:, 0] - a, pos[:, 1] - b) - q for a, b, q in PEAS], 0); soak = sm(.085, -.01, near + np.random.RandomState(3).normal(size=len(pos)) * .016); G = F2.grain(12, 8).reshape(-1, 3); V = np.einsum('nij,kj->nki', R, G) * sc[:, None, None] + pos[:, None]; f = tube_faces(12, 8); O.append(grid_obj('bite', V.reshape(-1, 3), (f[None] + np.arange(len(pos))[:, None, None] * len(G)).reshape(-1, 4), mt['rice'], col=np.repeat(F2.rice_colour(rnd, soak)[:, None], len(G), 1)))
    X, Y = np.meshgrid(np.linspace(-.01, .52, 120), np.linspace(-.19, .19, 90)); Z = heap(X, Y) - .010; f = grid_faces(90, 120); f = f[(np.abs(Y) < width(X) * .97).ravel()[f].all(1)]; O.append(grid_obj('under', np.stack([X, Y, Z], -1), f, mt['rice'], col=np.tile(hexl('#fffaf0'), (X.size, 1))))
    for P, col in F2.coriander(31, .062, 2): O.append(grid_obj('sprig', P @ R_z(.9).T + [.205, .058, float(heap(.205, .058)) + .014], polar_faces(*P.shape[:2]), mt['leaf'], col=col))
    return O
def R_z(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]])
W_, H_ = BOX[1] - BOX[0], BOX[3] - BOX[2]; turn = math.radians(TURN)
def laid(mt, darks=(((3.4, 1.6, 6.), (3.2, 7.), '#241008'), ((-2.6, -4.6, 6.), (5., 2.2), '#30140a'))):
    """spoon and bite where they lie: on the food at one end, on the plate's rim at the other. darks: polished steel is what it mirrors, here the awning's edge and the dark inside of the stall"""
    steel = M('steel'); steel.set(Base_Color=tuple(hexl('#d8d3cc')), Metallic=1., Roughness=.17); steel.bump(60, .05, .002, 3); parts = [spoon(steel.m)] + bite(mt)
    for (x, y, z), (w_, h_), c in darks:
        k = mesh('dark', [(x - w_ / 2, y - h_ / 2, z), (x + w_ / 2, y - h_ / 2, z), (x + w_ / 2, y + h_ / 2, z), (x - w_ / 2, y + h_ / 2, z)], [(0, 1, 2, 3)], smooth=False); d_ = M('dark'); d_.set(Base_Color=tuple(hexl(c)), Roughness=1., Specular_IOR_Level=0.); k.data.materials.append(d_.m); k.visible_camera = k.visible_diffuse = k.visible_shadow = k.visible_transmission = False
    zr, rr = max((p[1], p[0]) for p in PLTR)[0], max(p[0] for p in PLTR); far = np.array([AT[0] + (1.72 - UC) * math.cos(turn), AT[1] + (1.72 - UC) * math.sin(turn)]); X, Y = np.meshgrid(np.linspace(.05, .5, 30), np.linspace(-.15, .15, 20)); pl = np.stack([X - UC, Y, 0 * X], -1) @ R_z(turn).T + [*AT, 0]; food = np.percentile(F2.rice_h(pl[..., 0], pl[..., 1]), 75)
    ub = UC + (rr * .985 - np.hypot(*AT)) / 1.; z0 = food + .108 - .035; pitch = math.asin((zr + .016 - float(rim(ub)) - z0) / (ub - UC)); print('plate rim', round(zr, 3), rr, 'food under it', round(float(food), 3), 'bowl at', round(z0, 3), 'pitch', round(math.degrees(pitch), 1))
    T = mathutils.Matrix.Translation((AT[0], AT[1], z0)) @ mathutils.Matrix.Rotation(turn, 4, 'Z') @ mathutils.Matrix.Rotation(-pitch, 4, 'Y') @ mathutils.Matrix.Translation((-UC, 0, 0))
    for o in parts: o.matrix_world = T
    return parts
if ALONE:
    reset(int(round(W_ * PX)), int(round(H_ * PX)), spp, exposure=0); bounces(14); mt = mats2(); s = bpy.context.scene; a = turn
    g = mesh('table', [(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [(0, 1, 2, 3)], smooth=False); red = M('table'); red.set(Base_Color=tuple(hexl('#a31c06')), Roughness=.62, Specular_IOR_Level=.3); g.data.materials.append(red.m); rice(mt, 11000, 640); rig(13.3); parts = laid(mt)
    bpy.context.view_layer.update(); mid = np.array([*(R_z(a) @ np.array([(BOX[0] + BOX[1]) / 2 - UC, (BOX[2] + BOX[3]) / 2, 0]))[:2]]) + AT; cd = bpy.data.cameras.new('above'); cd.type = 'ORTHO'; cd.ortho_scale = W_; co = bpy.data.objects.new('above', cd); link(co); co.location = (*mid, 12); co.rotation_euler = (0, 0, a); s.camera = co; cd.clip_end = 40
    # heights, straight down
    nx, ny = int(W_ * 110), int(H_ * 110); hz = np.full((ny, nx), -9.)
    for o in parts:
        me = o.data; V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = (np.c_[V.reshape(-1, 3), np.ones(len(me.vertices))] @ np.array(o.matrix_world).T)[:, :3]; b = BVHTree.FromPolygons(V.tolist(), [tuple(p.vertices) for p in me.polygons])
        for j in range(ny):
            for i in range(nx):
                q = R_z(a) @ np.array([BOX[0] + (i + .5) / nx * W_ - UC, BOX[3] - (j + .5) / ny * H_, 0]); hit = b.ray_cast((q[0] + AT[0], q[1] + AT[1], 5.), (0, 0, -1.))
                if hit[0] is not None: hz[j, i] = max(hz[j, i], hit[0].z)
    np.savez(f'out/spoon{tag}.npz', h=hz, mid=mid, turn=a, size=(W_, H_)); print('built', round(time.time() - t0, 1), 'heights', round(float(hz[hz > -5].min()), 3), round(float(hz.max()), 3), flush=True)
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_mode = 'RGBA'; render(f'spoon{tag}_with'); print('with', round(time.time() - t0, 1), flush=True)
    if os.environ.get('ONLY'): sys.exit()
    for o in parts: o.hide_render = True
    render(f'spoon{tag}_without'); print('without', round(time.time() - t0, 1), flush=True)
    for o in parts: o.hide_render = False
    for o in s.objects:
        if o.type == 'MESH' and o not in parts: o.is_holdout = True                                      # only what is not buried in the rice
    s.render.film_transparent = True; s.cycles.samples = 24; render(f'spoon{tag}_cover'); print('cover', round(time.time() - t0, 1), flush=True)
