"""What hangs at the front edge of the stall, between you and the counter: marigolds on a string with mango leaves, and one lemon with seven chillies against the evil eye.
hang.py phool|mirch|look  pixels-per-unit samples  ->  out/hang_phool.exr, out/hang_mirch.exr. Then export_near.py hang"""
import sys, time, os; t0 = time.time(); w, PX, spp = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); sys.argv = ['x']
from counter import *
R3 = lambda e: np.array(mathutils.Euler(e).to_matrix())
def frame_(d, up=(0, 0, 1.)):
    d = np.asarray(d, float); d /= np.linalg.norm(d); a = np.cross(up, d); a = a / np.linalg.norm(a) if np.linalg.norm(a) > 1e-6 else np.array([1., 0, 0]); return a, np.cross(d, a), d
def thin(name, trans=.45, rough=.45, coat=0., bright=1.25):
    """petals and leaves let the light through: half of what they do is glow"""
    m = M(name); c = m.attr('col'); m.set(Base_Color=c, Roughness=rough, Specular_IOR_Level=.35, Coat_Weight=coat, Coat_Roughness=.25)
    t = m.node('ShaderNodeBsdfTranslucent'); g = m.node('ShaderNodeVectorMath', operation='SCALE', inp={0: c}); g.inputs['Scale'].default_value = bright; m.nt.links.new(g.outputs[0], t.inputs[0])
    x = m.node('ShaderNodeMixShader', inp={0: trans, 1: m.b.outputs[0], 2: t.outputs[0]}); m.nt.links.new(x.outputs[0], m.out.inputs[0]); return m
def grids(P, n, k): f = np.array([[i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1] for i in range(n - 1) for j in range(k - 1)]); return f
# ---------------------------------------------------------------- a marigold: some three hundred ruffled petals round a ball, the inner ones shorter and darker
def genda(seed, gold):
    rs = np.random.RandomState(seed); N = 330; V, C, F = [], [], []; nu, nv = 7, 7; u = np.linspace(-1, 1, nu); v = np.linspace(0, 1, nv); f0 = grids(None, nv, nu); o = 0
    deep, body, tip = [hexl(c) for c in (('#d98200', '#ffc814', '#ffe36a') if gold else ('#b93a00', '#ff7a00', '#ffa62b'))]
    for i in range(N):
        z = 1 - 2 * (i + .5) / N; ph = i * 2.39996 + rs.normal(0, .16); s = math.sqrt(1 - z * z); d = np.array([math.cos(ph) * s, math.sin(ph) * s, z]) + rs.normal(0, .06, 3); a, b, d = frame_(d, (0, 0, 1.) if abs(z) < .95 else (1., 0, 0))
        t = rs.uniform(0, 6.28); a, b = a * math.cos(t) + b * math.sin(t), b * math.cos(t) - a * math.sin(t); r1 = rs.uniform(.86, 1.06); wd = rs.uniform(.21, .30); curl = rs.uniform(.10, .30); q = rs.uniform(0, 6.28); lean = rs.normal(0, .10)
        U, W = np.meshgrid(u, v); rr = .30 + (r1 - .30) * W - curl * .55 * np.clip(W - .55, 0, 1) ** 2 * 2; wide = wd * (.30 + .85 * np.sin(np.clip(W, 0, 1) * 1.9)); ruff = .060 * np.sin(U * 5.2 + q) * W ** 2 + .035 * np.sin(U * 11 + q * 2) * W ** 3
        P = d[None, None] * (rr - .05 * (1 - np.abs(U)) * W ** 3)[..., None] + a[None, None] * (U * wide)[..., None] + b[None, None] * (curl * np.clip(W - .40, 0, 1) ** 1.6 * 1.5 + ruff + .10 * U * U * W + lean * W)[..., None]
        P[..., 2] *= .80; k = np.clip(W ** 1.5, 0, 1); c = np.where(k[..., None] < .6, mix(deep, body, (k / .6)[..., None]), mix(body, tip, ((k - .6) / .4)[..., None])) * rs.uniform(.86, 1.10)
        V.append(P.reshape(-1, 3)); C.append(c.reshape(-1, 3)); F.append(f0 + o); o += nu * nv
    return np.concatenate(V), np.concatenate(F), np.concatenate(C)
def mango(L, wd, seed):
    rs = np.random.RandomState(seed); n, k = 34, 13; t = np.linspace(0, 1, n); u = np.linspace(-1, 1, k); T, U = np.meshgrid(t, u, indexing='ij'); half = wd * np.sin(np.pi * np.clip(T, 0, 1) ** .82) ** .80 * (1 - .15 * T) + .004
    P = np.stack([U * half, .10 * L * np.sin(T * 2.2 + .2) - .22 * half * (1 - np.abs(U)) + .030 * np.sin(T * 17 + rs.uniform(0, 6)) * np.abs(U) * (T * (1 - T) * 4), -T * L], -1); vein = np.exp(-(U / .05) ** 2) + .35 * np.clip(np.sin((T * 1.0 + np.abs(U) * .10) * 78), 0, 1) ** 6 * (np.abs(U) > .06)
    c = mix(mix(hexl('#1f4a12'), hexl('#4a7a1f'), T[..., None] * .7), hexl('#8fae4a'), np.clip(vein, 0, 1)[..., None] * .55); return P.reshape(-1, 3), grids(None, n, k), c.reshape(-1, 3)
def cord(P, r, mat, name='cord'):
    P = np.asarray(P, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); V = []; n = 12
    for i, (p, t) in enumerate(zip(P, T)): a, b, _ = frame_(t, (0, 1., 0)); q = np.linspace(0, 2 * np.pi, n) + i * .5; V.append(p + (np.cos(q)[:, None] * a + np.sin(q)[:, None] * b) * r * (1 + .12 * np.cos(3 * np.linspace(0, 2 * np.pi, n)))[:, None])
    V = np.array(V); m = mesh(name, V, tube_faces(len(P), n)); m.data.materials.append(mat.m); return m
def phool():
    pm = thin('petal', .42, .55); lm = thin('leaf_', .34, .34, .25); st = M('thread'); st.set(Base_Color=tuple(hexl('#e9dcc0')), Roughness=.9)
    kinds = [genda(s, g) for s, g in ((1, 0), (2, 0), (3, 0), (4, 1), (5, 1))]; me = []
    for i, (V, F, C) in enumerate(kinds): o = mesh(f'g{i}', V, F, {'col': C}); o.data.materials.append(pm.m); me.append(o.data); bpy.data.objects.remove(o)
    rs = np.random.RandomState(12); k = 0
    def put(p, axis, r, gold):
        nonlocal k; o = bpy.data.objects.new(f'f{k}', me[(3 + k % 2) if gold else k % 3]); k += 1; link(o); a, b, d = frame_(axis, (0, 1., 0)); m = np.stack([a, b, d], 1) @ R3((0, 0, rs.uniform(0, 6.28))); o.rotation_euler = mathutils.Matrix(m.tolist()).to_euler(); o.location = p; o.scale = (r, r, r)
    SW, SAG, R = 4.6, 1.15, .285; ends = [(-SW, 0.), (0., 0.), (SW, 0.)]
    for j in (0, 1):
        x0 = ends[j][0]; t = np.linspace(0, 1, 400); Q = np.stack([x0 + SW * t, .10 * np.sin(np.pi * t) * (1 if j else -1) + 0 * t, -SAG * 4 * t * (1 - t)], 1); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]; n = int(round((s[-1] - .20) / .375)); cord(Q[::8], .012, st)
        for i in range(n + 1):
            f = .10 + (s[-1] - .20) * i / n; p = np.array([np.interp(f, s, Q[:, c]) for c in range(3)]); q = np.array([np.interp(min(f + .02, s[-1]), s, Q[:, c]) for c in range(3)]); put(p + rs.normal(0, .012, 3), q - p + 1e-6, R * rs.uniform(.90, 1.08), (i // 2 + j) % 3 == 2)
    for x, _ in ends:                                                                                   # where two swags meet: a short string straight down, mango leaves behind it, and the cord it all hangs from
        cord([(x, 0, 3.2), (x, 0, 1.), (x, 0, 0.), (x, 0, -.8), (x, 0, -1.55)], .014, st)
        for i in range(4): put(np.array([x + rs.normal(0, .012), -.02, -.20 - i * .372]), (0, 0, 1.), R * (1.06 - .05 * i), i == 3)
        for i, (yaw, tilt, L) in enumerate(((-.55, .34, 1.95), (.50, -.31, 1.80), (.06, .03, 2.25))):
            V, F, C = mango(L, .25, 5 * i + int(x * 3) % 7 + 20); V = V @ R3((0, 0, yaw)).T @ R3((.05, tilt, 0)).T + [x + tilt * .25, .16 + .05 * i, -.12]; grid_obj('leaf', V, F, lm, col=C)
    return (-SW - 1.05, SW + 1.05, -2.6, .95)
def mirch():
    rs = np.random.RandomState(5); th = M('thread'); th.set(Base_Color=(.012, .010, .010), Roughness=.85); gm = M('chilli'); gm.set(Base_Color=gm.attr('col'), Roughness=.20, Specular_IOR_Level=.55, Coat_Weight=.35, Coat_Roughness=.10, Subsurface_Weight=.10, Subsurface_Scale=.05)
    lm = M('lemon_'); lm.set(Base_Color=lm.attr('col'), Roughness=.34, Specular_IOR_Level=.5, Coat_Weight=.18, Coat_Roughness=.22, Subsurface_Weight=.30, Subsurface_Scale=.08); lm.b.inputs['Subsurface Radius'].default_value = (1., .8, .25); lm.bump(34, .16, .012, 3)
    cord(np.c_[.010 * np.sin(np.linspace(0, 9, 90)), np.zeros(90), np.linspace(-1.66, 5.2, 90)], .017, th); bpy.ops.mesh.primitive_uv_sphere_add(radius=.045, location=(0, 0, -1.68))   # knotted right under the last chilli; bpy.context.object.data.materials.append(th.m)
    # the lemon: a ball with a neck at one end and a small nose at the other
    n, k = 90, 120; a = np.linspace(0, np.pi, n); r = np.sin(a) ** .96; z = np.cos(a); nose = np.exp(-(a / .20) ** 2) * .16 + np.exp(-((np.pi - a) / .17) ** 2) * .10; q = np.linspace(0, 2 * np.pi, k); P = np.stack([np.cos(q)[None] * r[:, None] * .47, np.sin(q)[None] * r[:, None] * .47, np.broadcast_to(((z * .53) + np.sign(z) * nose)[:, None], (n, k))], -1); d = P / np.linalg.norm(P, axis=-1, keepdims=True); P = P * (1 + .020 * perlin(d.reshape(-1, 3) * 2.3).reshape(n, k)[..., None])
    c = mix(hexl('#f7c60f'), hexl('#ffdb35'), np.clip(.5 + perlin(d.reshape(-1, 3) * 1.7 + 5).reshape(n, k), 0, 1)[..., None]); c = mix(c, hexl('#a9b02a'), (np.exp(-(a / .30) ** 2) * .55)[:, None, None]); grid_obj('lemon', (P.reshape(-1, 3) @ R3((.10, .16, 0)).T), tube_faces(n, k), lm, col=c.reshape(-1, 3))
    Z = [-.74, -1.10, -1.44, .80, 1.12, 1.45, 1.80]; side = [1, -1, 1, -1, 1, -1, 1]
    for i, (z0, s) in enumerate(zip(Z, side)):
        L = rs.uniform(1.55, 1.95); fall = rs.uniform(.50, .95); dy = rs.uniform(-.55, .15); d0 = np.array([s * math.cos(fall), dy * .6, -math.sin(fall)]); d0 /= np.linalg.norm(d0); bend = np.array([-s * .10, rs.uniform(-.1, .1), -.42]) * rs.uniform(.5, 1.1); t = np.linspace(0, 1, 60); S = np.array([0, 0, z0]) + (t[:, None] - .13) * L * d0 + (t[:, None] ** 2) * L * bend + np.stack([0 * t, 0 * t, .03 * np.sin(t * 9 + i)], 1)
        R = rs.uniform(.115, .135) * np.clip(1 - np.exp(-(t + .035) / .05), 0, 1) * (1 - t ** 3.2) ** .62 * (1 - .22 * t); R = np.maximum(R, .004); T = np.gradient(S, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); q = np.linspace(0, 2 * np.pi, 40); V = []
        for j in range(60): a_, b_, _ = frame_(T[j], (0, 1., 0)); lump = 1 + .035 * np.sin(q * 3 + i) * np.sin(t[j] * 14 + i * 2); V.append(S[j] + (np.cos(q)[:, None] * a_ + np.sin(q)[:, None] * b_) * R[j] * lump[:, None])
        col = mix(hexl('#1f6a12'), hexl('#4c9320'), (t ** 1.3)[:, None, None] * np.ones((60, 40, 1)) * .8 + .12 * i / 6); grid_obj('ch', np.array(V).reshape(-1, 3), tube_faces(60, 40), gm, col=col.reshape(-1, 3))
        a_, b_, d_ = frame_(-T[0], (0, 1., 0)); st = [S[0] + d_ * v * .52 + np.array([0, 0, .16]) * v * v * (1 if i % 2 else .4) for v in np.linspace(-.06, 1, 20)]; rad = np.interp(np.linspace(0, 1, 20), [0, .08, .22, .34, .9, 1], [.120, .105, .050, .034, .030, .040]); V = []
        for j in range(20): x_, y_, _ = frame_(np.gradient(np.array(st), axis=0)[j], (0, 1., 0)); q2 = np.linspace(0, 2 * np.pi, 20); V.append(st[j] + (np.cos(q2)[:, None] * x_ + np.sin(q2)[:, None] * y_) * rad[j] * (1 + (.10 * np.cos(5 * q2) if j < 5 else 0 * q2))[:, None])
        grid_obj('stem', np.array(V).reshape(-1, 3), tube_faces(20, 20), gm, col=np.tile(hexl('#6fa33a'), (400, 1)))
    return (-1.95, 1.95, -3.05, 4.3)
reset(64, 64, spp, exposure=0); bounces(8); s = bpy.context.scene; s.render.film_transparent = True; s.cycles.transparent_max_bounces = 16
x0, x1, z0, z1 = (phool if w == 'phool' else mirch)(); s.render.resolution_x = int((x1 - x0) * PX); s.render.resolution_y = int((z1 - z0) * PX); D = rig(10.2); area(((x0 + x1) / 2 - 3, -12, 3), ((x0 + x1) / 2, 0, (z0 + z1) / 2), 9, 900, (1., .93, .82))                  # the bright street behind you
c = cam(((x0 + x1) / 2, -30, (z0 + z1) / 2), ((x0 + x1) / 2, 0, (z0 + z1) / 2)); c.data.type = 'ORTHO'; c.data.ortho_scale = max(x1 - x0, z1 - z0)
s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_mode = 'RGBA'; print(w, 'built', s.render.resolution_x, s.render.resolution_y, round(time.time() - t0, 1), flush=True); render('hang_' + w); print(w, 'done', round(time.time() - t0, 1), flush=True)
