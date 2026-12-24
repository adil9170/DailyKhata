"""Blue hour at the Adda: the landing shot, path-traced and later projected onto the model the browser flies through.
Everything the drone's coarse model only hints at is built properly here: marigolds, canvas, bulbs, wet pavers, people with folds in their clothes.
Same directions as shop.py: a along the row, b across it, z up; metres.
python evening.py site                     the station, the stairs and the neighbours around the shop, once (cached)
python evening.py cast                     the people, once, finely meshed (cached)
python evening.py look NAME W H SPP [a,b,z>a,b,z@fov;...]   test pictures"""
import sys, os, time, math
import numpy as np
T0 = time.time(); TMP = os.environ.get('EV', os.path.dirname(os.path.abspath(__file__)) + '/bake/evening/'); os.makedirs(TMP, exist_ok=True)
say = lambda *a: print(f'{time.time() - T0:6.1f}s', *a, flush=True)
what = sys.argv[1] if __name__ == '__main__' else ''
if what == 'site':
    import landmark as L; from plan import *; from shapely.geometry import Point
    loc = lambda P: np.c_[P[:, 0] * AX[0] + P[:, 1] * AX[1], P[:, 0] * BX[0] + P[:, 1] * BX[1]]
    V, N, C, U, F = L.V, L.N_, L.C, L.U, L.F; c = V[F].mean(1); k = np.hypot(c[:, 0], c[:, 1]) < 120; F = F[k]; u, i = np.unique(F, return_inverse=True); V, C, U = V[u], C[u], U[u]; F = i.reshape(-1, 3); V = np.c_[loc(V[:, :2]), V[:, 2]]
    HV, HF, HK, o = [], [], [], 0
    for j, h in enumerate(houses + boxes):
        if h['g'].centroid.distance(Point(0, 0)) > 170: continue
        q = np.array(h['g'].exterior.coords)[:-1]; q = q if h['g'].exterior.is_ccw else q[::-1]; q = loc(q); n = len(q); z = h['lv'] * 3.1 + 1; HV.append(np.r_[np.c_[q, np.zeros(n)], np.c_[q, np.full(n, z)]])
        from shapely.ops import triangulate
        for a in range(n): b = (a + 1) % n; HF += [(o + a, o + b, o + n + b), (o + a, o + n + b, o + n + a)]; HK += [j, j]
        for t in constrained_delaunay_triangles(Polygon(q)).geoms: t = np.array(t.exterior.coords)[:3]; ids = [int(np.argmin(((q - p) ** 2).sum(1))) for p in t]; e, f = q[ids[1]] - q[ids[0]], q[ids[2]] - q[ids[0]]; w = e[0] * f[1] - e[1] * f[0]; ids = ids if w > 0 else ids[::-1]; HF.append(tuple(o + n + v for v in ids)); HK.append(j)
        o += 2 * n
    lamps = np.array(L.lamps, float); q = loc(lamps[:, :2]); k = np.hypot(*q.T) < 95; ang = lamps[:, 3]; dirs = np.c_[np.cos(ang), np.sin(ang)]; dirs = loc(dirs); lamps = np.c_[q, lamps[:, 2], np.arctan2(dirs[:, 1], dirs[:, 0]), lamps[:, 4]][k]
    np.savez(TMP + 'site.npz', LP=lamps, V=V, F=F, C=C, U=U, HV=np.concatenate(HV), HF=np.array(HF), HK=np.array(HK), pil=np.array([]))
    say('site', len(V), 'points', len(F), 'triangles,', len(HV), 'houses'); sys.exit()
from shop import *
from people import CAST, figure
CROWD = [w for w in WHERE if not w[0].startswith('walk')]
if what == 'cast':
    k = int(sys.argv[2]) if len(sys.argv) > 2 else None; res = float(os.environ.get('RES', .008))
    for n, (name, a, b, t) in enumerate(CROWD):
        if k is not None and n % 4 != k: continue
        d = figure(**{**CAST[name], 'res': res}); np.savez(TMP + f'man_{name}.npz', V=d['V'].astype(np.float32), F=d['F'].astype(np.int32), C=d['C'].astype(np.float32)); say(name, len(d['V']), len(d['F']))
    sys.exit()
def place_view(s):
    P, r = s.split('>'); T, f = r.split('@'); return [float(v) for v in P.split(',')], [float(v) for v in T.split(',')], float(f)
def camera(P, T, fov):
    o = cam(P, T, 50); c = o.data; c.sensor_fit = 'VERTICAL'; c.sensor_height = 24; c.lens = 12 / math.tan(math.radians(fov) / 2); return o
def put(name, d, mats, smooth=False): o = mesh(name, d['V'], d['F'], {'col': d['C']}, smooth=smooth); mats(o); return o
def one(name, **k):
    def f(o): m = M(name); m.set(Base_Color=m.attr('col'), **k); o.data.materials.append(m.m)
    return f
def rough():
    """the coarse model in its own evening light: to find the picture"""
    p = architecture(); kitchen(p); forecourt(p)
    for k, a, b, t in RIDES: p.add(FLEET[k](), (a, b, G), yaw(t))
    for name, a, b, t in CROWD: q = np.load(TMP + f'man_{name}.npz'); p.add(dict(V=q['V'], F=q['F'], C=q['C'], M=np.full(len(q['V']), 12)), (a, b, .32 if name in ('cook', 'server', 'helper') else G), yaw(t))
    d = dict(V=np.concatenate(p.V), F=np.concatenate(p.F), C=np.concatenate(p.C), M=np.concatenate(p.M), U=np.concatenate(p.U)); o = mesh('shop', d['V'], d['F'], {'col': d['C']}, d['U'] * [1, -1] + [0, 1], smooth=False); materials(o, d)
    s = np.load(TMP + 'site.npz'); put('station', dict(V=s['V'], F=s['F'], C=s['C']), one('station', Roughness=.85)); put('houses', dict(V=s['HV'], F=s['HF'], C=np.tile(hexl('#8d7f70'), (len(s['HV']), 1))), one('houses', Roughness=.9))
    g = 120; put('ground', dict(V=np.array([[-g, -g, 0], [g, -g, 0], [g, g, 0], [-g, g, 0.]]), F=np.array([[0, 1, 2], [0, 2, 3]]), C=np.tile(hexl('#4a4744'), (4, 1))), one('ground', Roughness=.8))
if what == 'look':
    name, W, H, spp = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]); views = sys.argv[6].split(';'); s = reset(W, H, spp, 0); s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Punchy'; s.view_settings.exposure = 1.2
    rough(); lights('lamps'); world((.030, .058, .185), (.285, .185, .290), .35); say('scene')
    for i, v in enumerate(views): camera(*place_view(v)); s.render.filepath = TMP + f'{name}_{i}.png'; bpy.ops.render.render(write_still=True); say(v)
# ------------------------------------------------------------------ the fine model
rng = np.random.RandomState(11)
def grid(f, nu, nv_, wrap=False):
    """a surface from f(u, v) -> points; smooth, as quads cut in two"""
    u, v = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv_ + 1), indexing='ij'); V = np.asarray(f(u, v)).reshape(-1, 3); i = np.arange(nu)[:, None] * (nv_ + 1) + np.arange(nv_); i = i.ravel(); F = np.concatenate([np.c_[i, i + nv_ + 1, i + nv_ + 2], np.c_[i, i + nv_ + 2, i + 1]]); return V, F, np.c_[u.ravel(), v.ravel()]
def lathe(prof, n=48, arc=2 * math.pi):
    p = np.asarray(prof, float); k = np.arange(len(p)); f = lambda u, v: (lambda q, r, z: np.stack([np.cos(q) * r, np.sin(q) * r, z], -1))(u * arc, np.interp(v * (len(p) - 1), k, p[:, 0]), np.interp(v * (len(p) - 1), k, p[:, 1])); return grid(f, n, len(p) - 1)[:2]
def thing(name, V, F, mat, at=(0, 0, 0), smooth=True, col=None, uv=None, bevel=0.):
    o = mesh(name, np.asarray(V) + np.asarray(at), F, {'col': col} if col is not None else None, uv, smooth=smooth); o.data.materials.append(mat)
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    return o
def copies(src, places, col=None):
    """the same mesh many times: (position, turn about z, tilt x, tilt y, size)"""
    for p, a, tx, ty, s in places: o = bpy.data.objects.new(src.name, src.data); o.location = p; o.rotation_euler = (tx, ty, a); o.scale = (s,) * 3 if np.isscalar(s) else s; link(o)
    bpy.data.objects.remove(src)
def lamp_(at, power, color, size=.03, kind='POINT', to=None, spread=2., blend=.6):
    l = bpy.data.lights.new('l', kind); l.energy = power; l.color = color; l.shadow_soft_size = size
    if kind == 'SPOT': l.spot_size = spread; l.spot_blend = blend
    o = link(bpy.data.objects.new('l', l)); o.location = at
    if to is not None: o.rotation_euler = (mathutils.Vector(to) - mathutils.Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    return o
W1, W2, W3 = (1, .56, .24), (1, .64, .33), (1, .80, .58)                         # filament, warm lamp, tube
class Mats:
    """what things are made of, made once"""
    def __init__(s): s.d = {}
    def __getattr__(s, n):
        if n not in s.d: s.d[n] = getattr(s, '_' + n)()
        return s.d[n]
    def _p(s, name, col, bump=None, **k):
        m = M(name); m.set(Base_Color=hexl(col) if isinstance(col, str) else col, **k); bump and m.bump(*bump); return m.m
    def noise(s, m, scale, lo, hi, detail=5, coord='Object', stretch=None):
        tc = m.node('ShaderNodeTexCoord').outputs[coord]
        if stretch: mp = m.node('ShaderNodeMapping', inp={'Vector': tc}); mp.inputs['Scale'].default_value = stretch; tc = mp.outputs[0]
        n = m.node('ShaderNodeTexNoise', inp={'Vector': tc, 'Scale': scale, 'Detail': detail}); r = m.node('ShaderNodeMapRange', inp={'Value': n.outputs[0], 'From Min': .3, 'From Max': .7, 'To Min': lo, 'To Max': hi}); return r.outputs[0]
    def tint(s, m, a, b, fac): x = m.node('ShaderNodeMix', data_type='RGBA', inp={0: fac}); x.inputs[6].default_value = (*a, 1); x.inputs[7].default_value = (*b, 1); return x.outputs[2]
    def _steel(s): m = M('steel'); m.set(Base_Color=(.62, .61, .59), Metallic=1., Roughness=s.noise(m, 9, .16, .34)); m.bump(60, .04, .002); return m.m
    def _dull(s): m = M('dull'); m.set(Base_Color=(.50, .49, .47), Metallic=1., Roughness=.42); return m.m
    def _iron(s): return s._p('iron', '#1d1815', (30, .3, .004), Metallic=.6, Roughness=.46)
    def _enamel(s): return s._p('enamel', '#d9540a', Roughness=.18)
    def _white(s): return s._p('white', '#f3ead8', Roughness=.3)
    def _petal(s, c='#f08a08', n='petal'):
        m = M(n); m.set(Base_Color=s.tint(m, hexl(c) * .62, hexl(c) * 1.1, m.attr('col', 'Fac')), Roughness=.7, Subsurface_Weight=.25, Subsurface_Scale=.01); m.b.inputs['Subsurface Radius'].default_value = (1, .4, .1); return m.m
    def _yellow(s): return s._petal('#f5b90c', 'yellow')
    def _leaf(s): return s._p('leaf', '#2f5a1c', Roughness=.38)
    def _bread(s):
        m = M('bread'); f = s.noise(m, 34, 0, 1, 6); g = s.noise(m, 9, 0, 1, 3); c = s.tint(m, hexl('#edb55c'), hexl('#c47724'), f); x = m.node('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY', inp={0: .55, 6: c}); m.nt.links.new(s.tint(m, hexl('#fff2d8'), hexl('#d99a50'), g), x.inputs[7]); m.set(Base_Color=x.outputs[2], Roughness=.42, Subsurface_Weight=.15, Subsurface_Scale=.01); m.bump(70, .5, .004); return m.m
    def _chole(s): m = M('chole'); m.set(Base_Color=s.tint(m, hexl('#3c1607'), hexl('#8a4316'), s.noise(m, 60, 0, 1)), Roughness=.16); m.bump(55, .8, .012); return m.m
    def _oil(s): return s._p('oil', '#b5690f', (7, .12, .01), Roughness=.05, Transmission_Weight=.3)
    def _onion(s): return s._p('onion', '#a7476f', Roughness=.35, Subsurface_Weight=.3, Subsurface_Scale=.01)
    def _lemon(s): return s._p('lemon', '#e4cf2c', Roughness=.35)
    def _glass(s): return s._p('glass', (1, 1, 1), Roughness=.03, Transmission_Weight=1., IOR=1.45)
    def _wood(s): m = M('wood'); m.set(Base_Color=s.tint(m, hexl('#4a2c17'), hexl('#7b4c28'), s.noise(m, 6, 0, 1, 6, 'Object', (1, 9, 9))), Roughness=.55); return m.m
    def _tile(s):
        m = M('tile'); tc = m.node('ShaderNodeTexCoord'); b = m.node('ShaderNodeTexBrick', inp={'Vector': m.attr('uv', 'Vector'), 'Scale': 1., 'Mortar Size': .012, 'Brick Width': .2, 'Row Height': .2, 'Mortar Smooth': .1}); b.offset = 0.; b.inputs['Color1'].default_value = (*hexl('#efe6d2'), 1); b.inputs['Color2'].default_value = (*hexl('#e6dac2'), 1); b.inputs['Mortar'].default_value = (*hexl('#8f8370'), 1); m.set(Base_Color=b.outputs[0], Roughness=.14); q = m.node('ShaderNodeBump', inp={'Strength': .5, 'Distance': .004, 'Height': b.outputs[1]}); q.invert = True; m.nt.links.new(q.outputs[0], m.b.inputs['Normal']); return m.m
    def _paint(s): m = M('paint'); m.set(Base_Color=s.tint(m, hexl('#e66a0c'), hexl('#c4500a'), s.noise(m, 2.2, 0, 1)), Roughness=.36); m.bump(14, .12, .006); return m.m
    def _plaster(s): m = M('plaster'); m.set(Base_Color=m.attr('col'), Roughness=.85); m.bump(18, .25, .008); return m.m
    def _concrete(s):
        m = M('concrete'); f = s.noise(m, .9, 0, 1, 8); g = s.noise(m, 3., 0, 1, 6, 'Object', (1, 1, .12)); c = m.attr('col'); x = m.node('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY', inp={0: .55, 6: c}); m.nt.links.new(s.tint(m, (.45, .42, .40), (1, 1, 1), f), x.inputs[7]); y = m.node('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY', inp={0: .5, 6: x.outputs[2]}); m.nt.links.new(s.tint(m, (.50, .47, .44), (1, 1, 1), g), y.inputs[7]); m.set(Base_Color=y.outputs[2], Roughness=.82); m.bump(9, .25, .02); return m.m
    def _canvas(s):
        m = M('canvas'); nt = m.nt; f = s.noise(m, 3.2, 0, 1, 6); c = s.tint(m, hexl('#e96408'), hexl('#d8500a'), f); a = m.node('ShaderNodeBsdfDiffuse'); b = m.node('ShaderNodeBsdfTranslucent'); x = m.node('ShaderNodeMixShader'); x.inputs[0].default_value = .42; [nt.links.new(c, q.inputs[0]) for q in (a, b)]; nt.links.new(a.outputs[0], x.inputs[1]); nt.links.new(b.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], m.out.inputs[0]); return m.m
    def _trim(s):
        m = M('trim'); nt = m.nt; a = m.node('ShaderNodeBsdfDiffuse'); b = m.node('ShaderNodeBsdfTranslucent'); x = m.node('ShaderNodeMixShader'); x.inputs[0].default_value = .45; [nt.links.new(m.attr('col'), q.inputs[0]) for q in (a, b)]; nt.links.new(a.outputs[0], x.inputs[1]); nt.links.new(b.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], m.out.inputs[0]); return m.m
    def _paver(s):
        m = M('paver'); tc = m.node('ShaderNodeTexCoord').outputs['Object']; b = m.node('ShaderNodeTexBrick', inp={'Vector': tc, 'Scale': 1., 'Mortar Size': .007, 'Brick Width': .24, 'Row Height': .12, 'Mortar Smooth': .3}); b.inputs['Color1'].default_value = (.300, .235, .190, 1); b.inputs['Color2'].default_value = (.185, .150, .128, 1); b.inputs['Mortar'].default_value = (.045, .038, .034, 1)
        dirt = s.noise(m, .55, .58, 1.08, 7); x = m.node('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY', inp={0: 1., 6: b.outputs[0]}); cc = m.node('ShaderNodeCombineColor', inp={0: dirt, 1: dirt, 2: dirt}); m.nt.links.new(cc.outputs[0], x.inputs[7])
        n = m.node('ShaderNodeTexNoise', inp={'Vector': tc, 'Scale': .42, 'Detail': 4.}); g = m.node('ShaderNodeSeparateXYZ', inp={0: tc}); near = m.node('ShaderNodeMapRange', inp={'Value': g.outputs[0], 'From Min': -15., 'From Max': -6.5, 'To Min': -.10, 'To Max': .13}); w = m.node('ShaderNodeMath', operation='ADD', inp={0: n.outputs[0], 1: near.outputs[0]}); wet = m.node('ShaderNodeMapRange', inp={'Value': w.outputs[0], 'From Min': .46, 'From Max': .60, 'To Min': 0., 'To Max': 1.})   # they wash the ground in front of the counter
        r = m.node('ShaderNodeMapRange', inp={'Value': wet.outputs[0], 'From Min': 0., 'From Max': 1., 'To Min': .62, 'To Max': .13}); d = m.node('ShaderNodeMapRange', inp={'Value': wet.outputs[0], 'From Min': 0., 'From Max': 1., 'To Min': 1., 'To Max': .55}); y = m.node('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY', inp={0: 1., 6: x.outputs[2]}); dd = m.node('ShaderNodeCombineColor', inp={0: d.outputs[0], 1: d.outputs[0], 2: d.outputs[0]}); m.nt.links.new(dd.outputs[0], y.inputs[7]); m.set(Base_Color=y.outputs[2], Roughness=r.outputs[0])
        h = m.node('ShaderNodeBump', inp={'Strength': .45, 'Distance': .006, 'Height': b.outputs[1]}); h.invert = True; n2 = m.node('ShaderNodeTexNoise', inp={'Vector': tc, 'Scale': 26., 'Detail': 6.}); h2 = m.node('ShaderNodeBump', inp={'Strength': .16, 'Distance': .004, 'Height': n2.outputs[0], 'Normal': h.outputs[0]}); m.nt.links.new(h2.outputs[0], m.b.inputs['Normal']); return m.m
    def _road(s): m = M('road'); m.set(Base_Color=s.tint(m, (.040, .039, .040), (.075, .072, .070), s.noise(m, .7, 0, 1, 7)), Roughness=s.noise(m, .4, .36, .72)); m.bump(40, .3, .006); return m.m
    def _earth(s): m = M('earth'); m.set(Base_Color=s.tint(m, hexl('#5a5148'), hexl('#7d7264'), s.noise(m, .8, 0, 1, 7)), Roughness=.85); m.bump(16, .3, .02); return m.m
    def _slab(s): m = M('slab'); m.set(Base_Color=s.tint(m, hexl('#77716a'), hexl('#9a9288'), s.noise(m, 1.1, 0, 1, 7)), Roughness=.7); m.bump(20, .2, .006); return m.m
    def _mark(s): m = M('mark'); m.set(Base_Color=s.tint(m, hexl('#8b8578'), hexl('#e4dccb'), s.noise(m, 5, 0, 1, 8)), Roughness=.6); return m.m
    def _tube2(s): m = M('tube2'); m.set(Base_Color=(1, 1, 1), Emission_Color=(.78, .90, 1., 1), Emission_Strength=9.); return m.m
    def _bulb(s): m = M('bulb'); m.set(Base_Color=(1, .8, .5), Emission_Color=(*W1, 1), Emission_Strength=42.); return m.m
    def _small(s): m = M('small'); m.set(Base_Color=(1, .8, .5), Emission_Color=(*W1, 1), Emission_Strength=26.); return m.m
    def _tube(s): m = M('tube'); m.set(Base_Color=(1, 1, 1), Emission_Color=(*W3, 1), Emission_Strength=16.); return m.m
    def _flame(s): m = M('flame'); m.set(Base_Color=(0, 0, 0), Emission_Color=(1, .32, .06, 1), Emission_Strength=30.); return m.m
    def _rubber(s): return s._p('rubber', '#15120f', Roughness=.75)
    def _cable(s): return s._p('cable', '#0c0a09', Roughness=.6)
    def _skin(s): m = M('skin'); m.set(Base_Color=m.attr('col'), Roughness=.48, Subsurface_Weight=.12, Subsurface_Scale=.012); return m.m
    def _hair(s):
        m = M('hair'); tc = m.node('ShaderNodeTexCoord').outputs['Object']; mp = m.node('ShaderNodeMapping', inp={'Vector': tc}); mp.inputs['Scale'].default_value = (1, 1, .12); f = m.node('ShaderNodeTexNoise', inp={'Vector': mp.outputs[0], 'Scale': 210., 'Detail': 3.}); b = m.node('ShaderNodeBump', inp={'Strength': .9, 'Distance': .010, 'Height': f.outputs[0]}); m.set(Base_Color=(.010, .007, .006), Roughness=.62, Specular_IOR_Level=.3); m.nt.links.new(b.outputs[0], m.b.inputs['Normal']); return m.m
    def _cloth(s):
        m = M('clothes'); tc = m.node('ShaderNodeTexCoord').outputs['Object']; mp = m.node('ShaderNodeMapping', inp={'Vector': tc}); mp.inputs['Scale'].default_value = (1, 1, .45); f = m.node('ShaderNodeTexNoise', inp={'Vector': mp.outputs[0], 'Scale': 9., 'Detail': 3., 'Distortion': 1.2}); b = m.node('ShaderNodeBump', inp={'Strength': .75, 'Distance': .030, 'Height': f.outputs[0]}); g = m.node('ShaderNodeTexNoise', inp={'Vector': tc, 'Scale': 420., 'Detail': 1.}); b2 = m.node('ShaderNodeBump', inp={'Strength': .18, 'Distance': .001, 'Height': g.outputs[0], 'Normal': b.outputs[0]}); m.set(Base_Color=m.attr('col'), Roughness=.88, Sheen_Weight=.25); m.nt.links.new(b2.outputs[0], m.b.inputs['Normal']); return m.m
A_ = lambda u, v: (-3.78 - 2.45 * v, -.25 + (6.75 + 1.62 * v) * u, 2.90 - .56 * v); B_ = lambda u, v: (1.0 - (4.78 + 2.45 * v) * u, 6.5 + 1.62 * v, 2.90 - .56 * v)
def flower(n=5):
    """a marigold: rings of ruffled petals round a ball"""
    V, F, C, o = [], [], [], 0
    for r in range(n):
        el = math.radians(-38 + 118 * r / (n - 1)); k = [13, 14, 12, 8, 4][r]; L = .020 - .0015 * r
        for i in range(k):
            a = 2 * math.pi * (i + .5 * (r % 2)) / k + rng.uniform(-.12, .12); e = el + rng.uniform(-.12, .12); d = np.array([math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)]); t = np.array([-math.sin(a), math.cos(a), 0.]); u = np.cross(t, d); w = .0125 * (1 + .2 * rng.uniform(-1, 1)); q = lambda f, s, h: d * (.008 + L * f) + t * s * w + u * h
            pts = [q(0, -.35, 0), q(0, .35, 0), q(.55, -.62, .002), q(.55, .62, .002), q(1., -.60, .0065 + rng.uniform(-.002, .002)), q(1.10, 0, .0045), q(1., .60, .0065 + rng.uniform(-.002, .002))]; V += pts; C += [0, 0, .45, .45, 1, .8, 1]; F += [(o, o + 1, o + 3), (o, o + 3, o + 2), (o + 2, o + 3, o + 5), (o + 2, o + 5, o + 4), (o + 3, o + 6, o + 5)]; o += 7
    return np.array(V), np.array(F), np.array(C)
def garland(X):
    """marigolds along the front edge of the canvas, mango leaves between them; the same places as in the coarse model"""
    e0, e1 = np.array(A_(0, 1.)), np.array(A_(1, 1.)); n = 8; W_ = e1[1] - e0[1]; a_ = e0[0] - .07; zt = e0[2] - .03; O, Y, L = [], [], []; turn = lambda: (rng.uniform(0, 6.28), rng.uniform(-1.2, 1.2), rng.uniform(-1.2, 1.2))
    for i in range(n + 1):
        b0 = e0[1] + W_ * i / n
        for k in range(8): z = zt - .035 - k * .052; (Y if k % 3 == 1 else O).append(((a_ + rng.normal() * .004, b0 + rng.normal() * .004, z), *turn(), rng.uniform(.98, 1.2)))
        L += [((a_ - .012, b0 + s * .016, zt - .46), 1.57 + s * .25, math.pi, s * .25, .9) for s in (-1, 1)]
        if i == n: break
        for k in range(25):
            t = (k + .5) / 25; b1 = b0 + W_ / n * t; z = zt - .22 * (1 - (2 * t - 1) ** 2); (Y if k % 4 == 1 else O).append(((a_ + rng.normal() * .005, b1, z + rng.normal() * .004), *turn(), rng.uniform(.95, 1.18)))
            if k % 8 == 4: L.append(((a_ - .012, b1, z - .025), 1.57 + rng.normal() * .1, math.pi + rng.normal() * .08, rng.normal() * .1, 1.))
    V, F, C = flower(); copies(thing('marigold', V, F, X.petal, col=C), O); V, F, C = flower(); copies(thing('marigold2', V, F, X.yellow, col=C), Y)
    f = lambda u, v: np.stack([(v - .5) * .052 * np.sin(np.pi * np.clip(u, .02, .98)) ** .75, .012 * np.abs(v - .5) * 2 + .02 * u ** 2, u * .17], -1); V, F, _ = grid(f, 10, 4); o = thing('leaf', V, F, X.leaf); copies(o, L)
def awning(X):
    N_ = lambda u, v, k: np.sin(u * 41 + 3 * v + k) * .5 + np.sin(u * 17.3 - 6 * v + 2.1 * k) * .5
    for f, ribs, k in ((A_, 6, 0.), (B_, 4, 2.)):
        def s(u, v): a, b, z = f(u, v); sag = .045 * np.sin(np.pi * v) * np.abs(np.sin(np.pi * ribs * u)) ** .7; return np.stack([np.broadcast_to(a, u.shape), np.broadcast_to(b, u.shape), z - sag + .006 * N_(u, v, k) * np.sin(np.pi * v)], -1)
        V, F, uv = grid(s, 160, 40); thing('canvas', V, F, X.canvas, uv=uv)
        def hem(u, v): a, b, z = f(u, 1.); h = .15 + .07 * np.abs(np.sin(np.pi * (36 if f is A_ else 18) * u * (.5 if 0 else .5))); d = .016 * np.sin(u * 230 + 2 * np.sin(u * 31)) * v; o = np.stack([a - (d if f is A_ else 0), b + (d if f is B_ else 0), z - h * v], -1); return o
        V, F, uv = grid(hem, 900, 8); c = np.where((uv[:, 1:] > .86), hexl('#e2600a'), hexl('#f3e6cc')); thing('hem', V, F, X.trim, col=c)
    P = Set(); [P.bar(np.array(A_(u, 0)) - [0, 0, .03], np.array(A_(u, 1)) - [0, 0, .03], .016, '#3a3430', n=10) for u in np.linspace(0, 1, 7)]; [P.bar(np.array(B_(u, 0)) - [0, 0, .03], np.array(B_(u, 1)) - [0, 0, .03], .016, '#3a3430', n=10) for u in np.linspace(0, 1, 5)]
    P.bar(np.array(A_(0, 1)) - [0, 0, .03], np.array(A_(1, 1)) - [0, 0, .03], .018, '#3a3430', n=10); P.bar(np.array(B_(0, 1)) - [0, 0, .03], np.array(B_(1, 1)) - [0, 0, .03], .018, '#3a3430', n=10)
    for c in (A_(0, .96), A_(.5, .96), A_(1, .97), B_(0, .97)): P.bar((c[0], c[1], G), (c[0], c[1], c[2]), .026, '#3a3430', n=12)
    d = P.done(); thing('frame', d['V'], d['F'], X.dull, smooth=False)
def part(name, p, sel, mat, uv=None, bevel=0.):
    """the faces of the coarse model that sel(centre, colour, material) picks, in one of the fine materials"""
    V, F, C, M_, U = p; f = sel & p_live; p_live[f] = False
    if not f.any(): return None
    F = F[f]; u, i = np.unique(F, return_inverse=True); V = V[u]; w = U[u] if uv is None else uv(V); return thing(name, V, i.reshape(-1, 3), mat, smooth=False, col=C[u], uv=w, bevel=bevel)
near = lambda c, h, t=.004: np.abs(c - hexl(h)).max(1) < t
def loaf(r, seed, squash=.58):
    f = lambda u, v: (lambda q, e: np.stack([np.cos(q) * np.cos(e), np.sin(q) * np.cos(e), np.sin(e) * squash * np.where(e < 0, .62, 1.)], -1))(u * 2 * math.pi, (v - .5) * math.pi); V, F, _ = grid(f, 44, 24); return V * r * (1 + .10 * noise(V * 1., 2.6, seed) + .045 * noise(V, 8., seed + 3) + .012 * noise(V, 30., seed + 5))[:, None], F
class Food:
    def __init__(s, X):
        s.X = X; s.n = 0; s.kinds = [thing(f'loaf{i}', *loaf(1., 20 + i), X.bread, at=(0, 0, -50)) for i in range(5)]
        s.pea = thing('pea', *lathe([(0, -1), (.62, -.78), (.96, -.2), (.92, .35), (.55, .85), (0, 1)], 12), X.chole, at=(0, 0, -50)); s.dish = thing('dish', *lathe([(0, 0), (.118, 0), (.128, .003), (.139, .021), (.150, .022), (.151, .019), (.141, .017), (.130, -.002), (0, -.003)], 56), X.steel, at=(0, 0, -50)); s.bowl = thing('bowl', *lathe([(0, .002), (.034, .002), (.050, .020), (.055, .044), (.058, .044), (.053, .018), (.036, -.002), (0, -.002)], 40), X.steel, at=(0, 0, -50)); s.ring = thing('ring', *lathe([(.016, 0), (.0185, .003), (.021, 0), (.0185, -.003), (.016, 0)], 26), X.onion, at=(0, 0, -50))
        for o in (*s.kinds, s.pea, s.dish, s.bowl, s.ring): o.data.transform(mathutils.Matrix.Translation((0, 0, 50)))
        s.all = [*s.kinds, s.pea, s.dish, s.bowl, s.ring]
    def put(s, o, p, a=0., tx=0., ty=0., k=1.): c = bpy.data.objects.new(o.name, o.data); c.location = p; c.rotation_euler = (tx, ty, a); c.scale = (k,) * 3 if np.isscalar(k) else k; return link(c)
    def bread(s, p, r, tilt=.35): s.n += 1; return s.put(s.kinds[s.n % 5], p, rng.uniform(0, 6.28), rng.uniform(-tilt, tilt), rng.uniform(-tilt, tilt), (r, r * rng.uniform(.88, 1.), r * rng.uniform(.9, 1.1)))
    def stew(s, c, r, z, n):
        s.X.d.setdefault('gravy', s.X._p('gravy', '#3f1706', (40, .4, .006), Roughness=.1)); q = np.linspace(0, 6.283, 33)[:-1]; V = np.r_[[[c[0], c[1], z]], np.c_[c[0] + r * np.cos(q), c[1] + r * np.sin(q), np.full(32, z)]]; thing('gravy', V, np.array([[0, i + 1, (i + 1) % 32 + 1] for i in range(32)]), s.X.gravy)
        for i in range(n): a, q = rng.uniform(0, 6.283), r * .93 * math.sqrt(rng.uniform()); s.put(s.pea, (c[0] + q * math.cos(a), c[1] + q * math.sin(a), z + .001), *rng.uniform(0, 3, 3), .0085 * rng.uniform(.85, 1.15))
    def plate(s, p, turn=0., puri=False):
        a, b, z = p; R = lambda x, y: (a + x * math.cos(turn) - y * math.sin(turn), b + x * math.sin(turn) + y * math.cos(turn)); s.put(s.dish, (a, b, z + .004)); x, y = R(.062, .03); s.put(s.bowl, (x, y, z + .006)); s.stew((x, y), .050, z + .040, 34)
        if puri: [s.bread((*R(-.035 + .052 * math.cos(q), -.01 + .055 * math.sin(q)), z + .030 + .010 * i), .046, .5) for i, q in enumerate((.6, 1.9, 3.1, 4.4, 5.6))]
        else: s.bread((*R(-.052, .034), z + .052), .083, .25); s.bread((*R(-.022, -.056), z + .058), .080, .3)
        for i in range(4): x, y = R(.070 + .012 * i, -.045 - .010 * (i % 2)); s.put(s.ring, (x, y, z + .010 + .002 * i), 0, rng.uniform(-.2, .2), rng.uniform(-.2, .2), rng.uniform(.8, 1.15))
        x, y = R(.095, -.022); o = thing('lemon', *lathe([(0, -.5), (.6, -.2), (.9, .2), (.8, .6), (0, .62)], 16), s.X.lemon); o.location = (x, y, z + .016); o.scale = (.018, .014, .017)
    def done(s): [bpy.data.objects.remove(o) for o in s.all]
def pot(X, c, r, h, z, fill=None):
    V, F = lathe([(0, .004), (r * .86, .004), (r * .97, .03), (r, h * .5), (r * .985, h), (r * 1.09, h + .008), (r * 1.10, h + .002), (r * 1.01, h - .008), (r * 1.02, h * .5), (r * .99, .024), (r * .88, -.004), (0, -.004)], 72); thing('pot', V, F, X.steel, at=(*c, z))
def kitchen_(X, fd):
    z = 1.285; K = np.array([-3.06, 5.62]); S = Set(); S.box(K[0] - .36, K[0] + .36, K[1] - .36, K[1] + .36, z, z + .10, '#2a2622'); [S.bar((K[0] + .30 * math.cos(q), K[1] + .30 * math.sin(q), z + .1), (K[0] + .30 * math.cos(q), K[1] + .30 * math.sin(q), z + .17), .018, '#222222', n=8) for q in (.8, 2.4, 3.9, 5.5)]; d = S.done(); thing('stove', d['V'], d['F'], X.iron, smooth=False)
    r = .44; prof = [(r * math.sin(t), .30 - r * math.cos(t)) for t in np.linspace(0, 1.13, 16)]; prof += [(prof[-1][0] + .024, prof[-1][1] + .006), (prof[-1][0] + .022, prof[-1][1] - .008)] + [((r + .012) * math.sin(t), .30 - (r + .012) * math.cos(t)) for t in np.linspace(1.10, 0, 16)]; thing('kadhai', *lathe(prof, 96), X.iron, at=(*K, z + .27))
    for sg in (-1, 1):
        q = np.linspace(0, math.pi, 15); c = np.c_[K[0] + .085 * np.cos(q), K[1] + sg * (.402 + .075 * np.sin(q)), np.full(15, z + .39) + .03 * np.sin(q)]; S = Set(); [S.bar(a, b, .011, '#222222', n=10) for a, b in zip(c[:-1], c[1:])]; d = S.done(); thing('ear', d['V'], d['F'], X.iron)
    q = np.linspace(0, 6.283, 49)[:-1]; R = .352; thing('oil', np.r_[[[*K, z + .325]], np.c_[K[0] + R * np.cos(q), K[1] + R * np.sin(q), np.full(48, z + .325)]], np.array([[0, i + 1, (i + 1) % 48 + 1] for i in range(48)]), X.oil)
    for a, b, r_ in ((-.10, .09, .115), (.12, -.05, .105), (-.06, -.16, .10)): fd.bread((K[0] + a, K[1] + b, z + .345), r_, .12)
    for i in range(18): t = 2 * math.pi * i / 18; h = rng.uniform(.05, .09); thing('flame', *lathe([(.0, 0), (.010, .012), (.007, h * .5), (0, h)], 8), X.flame, at=(K[0] + .13 * math.cos(t), K[1] + .13 * math.sin(t), z + .12))
    lamp_((K[0], K[1], z + .20), 9, (1, .40, .10), .12)
    # the big pot of chole, the rice, plates in a pile, onions and lemons, a jug
    pot(X, (-3.08, 2.02), .285, .36, z); fd.stew((-3.08, 2.02), .282, z + .318, 420); S = Set(); S.bar((-3.13, 2.02, z + .31), (-2.80, 2.24, z + .72), .010, STEEL, n=10); d = S.done(); thing('ladle', d['V'], d['F'], X.steel)
    pot(X, (-3.1, 1.25), .21, .25, z); V, F, _ = grid(lambda u, v: np.stack([np.cos(u * 6.283) * v * .206, np.sin(u * 6.283) * v * .206, .235 + .05 * (1 - v ** 2) + .010 * noise(np.stack([np.cos(u * 6.283) * v, np.sin(u * 6.283) * v, v * 0], -1), 22, 3)], -1), 60, 26); thing('rice', V, F, X._p('rice', '#f1e9d6', (120, .9, .006), Roughness=.6), at=(-3.1, 1.25, z))
    for i in range(16): thing('thali', *lathe([(0, 0), (.120, 0), (.142, .020), (.153, .021), (.153, .018), (.143, .016), (.121, -.003), (0, -.003)], 48), X.steel, at=(-3.12 + rng.normal() * .003, .55 + rng.normal() * .003, z + .006 + i * .0125))
    for r0, c0, m in (((-3.0, .92), .0, 'onion'),):
        thing('tray', *lathe([(0, 0), (.17, 0), (.19, .045), (.197, .046), (.176, -.004), (0, -.004)], 40), X.steel, at=(*r0, z)); [fd.put(fd.ring, (r0[0] - .06 + rng.normal() * .035, r0[1] + rng.normal() * .055, z + .012 + .035 * rng.uniform()), 0, *rng.uniform(-1, 1, 2), rng.uniform(.9, 1.7)) for _ in range(70)]
        L = thing('lem', *lathe([(0, -1), (.7, -.72), (1, 0), (.7, .72), (0, 1.05)], 18), X.lemon, at=(0, 0, 0)); copies(L, [((r0[0] + .075 + rng.uniform(-.045, .045), r0[1] + rng.uniform(-.09, .09), z + .03 + .02 * (i % 3)), *rng.uniform(0, 3, 3), .024) for i in range(16)])
    S = Set(); S.box(-3.40, -2.94, 3.66, 4.82, z, z + .02, '#8c8c88'); d = S.done(); thing('sheet', d['V'], d['F'], X.steel, smooth=False, bevel=.006)
    n = 0
    for lay, (na, nb) in enumerate(((3, 6), (2, 6), (2, 4), (1, 3))):
        for i in range(na):
            for j in range(nb): fd.bread((-3.17 + (i - (na - 1) / 2) * .165 + rng.normal() * .015, 4.24 + (j - (nb - 1) / 2) * .185 + rng.normal() * .016, z + .080 + lay * .092 + rng.normal() * .008), rng.uniform(.104, .122), .55)
    fd.plate((-3.22, 2.72, z), 1.2); fd.plate((-3.23, 3.18, z), .3, True)
    # inside: shelf with tins, work table
    for i in range(17): b = .55 + i * .315; h = rng.uniform(.17, .30); k = rng.randint(5); r = rng.uniform(.085, .12); V, F = lathe([(0, 0), (r, 0), (r, h * .86), (r * 1.03, h * .87), (r * 1.03, h * .97), (r * .3, h), (0, h * 1.03)], 40); thing('tin', V, F, [X.steel, X.dull, X.steel, X.enamel, X.white][k], at=(2.05, b, 1.84))
    for i in range(14): fd.bread((.42 + .22 * (i % 3), 1.5 + i * .17, 1.24), .055, .3)
def lights_(X):
    Z = 2.50
    for b in (.95, 2.55, 4.15, 5.65):
        S = Set(); S.bar((-2.75, b, 3.42), (-2.75, b, Z + .22), .006, '#111111', n=8); d = S.done(); thing('cord', d['V'], d['F'], X.cable); thing('shade', *lathe([(.03, .24), (.045, .22), (.05, .17), (.11, .12), (.185, .035), (.200, 0), (.203, .002), (.188, .040), (.113, .126), (.054, .176), (.049, .226), (.03, .246)], 56), X.enamel, at=(-2.75, b, Z)); thing('inner', *lathe([(.05, .165), (.108, .115), (.182, .033), (.196, .0005)], 56), X.white, at=(-2.75, b, Z - .001))
        o = thing('bulb', *lathe([(0, -.05), (.030, -.040), (.042, -.012), (.036, .02), (.018, .05), (0, .06)], 24), X.bulb, at=(-2.75, b, Z + .03)); o.visible_diffuse = False; o.visible_shadow = False; lamp_((-2.75, b, Z + .02), 27, W2, .04)
    for b in np.linspace(.6, 5.7, 5):                                          # swan-neck lamps over the sign
        F_ = -3.78; z1 = 4.34; q = np.linspace(0, 1, 13); c = np.c_[F_ - .02 - .56 * np.sin(q * 1.5), np.full(13, b), z1 - .06 + .36 * np.sin(q * 2.35)]; S = Set(); [S.bar(m, n, .012, '#111111', n=10) for m, n in zip(c[:-1], c[1:])]; d = S.done(); thing('neck', d['V'], d['F'], X.iron); e = c[-1]
        V, F = lathe([(.02, .10), (.035, .09), (.06, .05), (.105, 0), (.108, .002), (.062, .056), (.037, .098), (.02, .106)], 40); T = mathutils.Euler((0, .55, 0)).to_matrix(); V = V @ np.array(T).T; thing('hood', V, F, X.enamel, at=e - [0, 0, .06]); o = thing('bulb', *lathe([(0, -.03), (.022, -.02), (.028, 0), (.02, .02), (0, .03)], 18), X.small, at=e - [.01, 0, .035]); o.visible_diffuse = False; o.visible_shadow = False
        lamp_((e[0] + .02, b, e[2] - .08), 26, W2, .03, 'SPOT', (F_ + .02, b, 3.35), 2.35, .7)
    for a in (-2.7, -.3): lamp_((a, 7.15, 4.5), 20, W2, .04, 'SPOT', (a, 6.46, 3.5), 2.2, .8)
    # a row of small bulbs along the front edge of the canvas, just outside the flowers, so that these glow too
    for f, n, o_ in ((A_, 17, (-.15, 0)), (B_, 11, (0, .10))):
        S = Set(); w = [np.array(f(u, 1.)) + [*o_, -.02 - .05 * math.sin(math.pi * ((u * n) % 1))] for u in np.linspace(0, 1, n * 6 + 1)]; [S.bar(m, k, .004, '#111111', n=6) for m, k in zip(w[:-1], w[1:])]; d = S.done(); thing('wire', d['V'], d['F'], X.cable)
        for i in range(n): p = np.array(f((i + .5) / n, 1.)) + [*o_, -.125]; o = thing('small', *lathe([(0, -.036), (.022, -.028), (.031, -.006), (.026, .016), (.012, .032), (.012, .05), (0, .05)], 20), X.small, at=p); o.visible_diffuse = False; o.visible_shadow = False; lamp_(p - [0, 0, .01], 3.6, W1, .03)
        for u in np.linspace(.06, .94, 8 if f is A_ else 5): lamp_(np.array(f(u, .62)) - [0, 0, .16], 4.2, W1, .05)   # and what the lamps under the canvas throw back from it
    for at_, to, e in (((-4.6, 4.5, 2.62), (-3.17, 4.24, 1.45), 34), ((-4.5, 2.2, 2.60), (-3.08, 2.02, 1.6), 16), ((-4.4, 5.9, 2.60), (-3.06, 5.62, 1.6), 16), ((-6.1, 1.9, 2.28), (-7.55, 1.75, 1.25), 12), ((-6.6, 3.9, 2.28), (-8.25, 4.55, 1.25), 12)): o = lamp_(at_, e, W2, .10, 'SPOT', to, .75, .9); o.visible_glossy = False
    S = Set(); S.box(1.2, 1.24, 2.4, 3.9, 3.30, 3.34, '#ffffff'); d = S.done(); o = thing('tube', d['V'], d['F'], X.tube, smooth=False); o.visible_diffuse = False; area((1.18, 3.15, 3.30), (0.2, 3.0, 0), .08, 34, W3, 1.5)
def outside(X, fd, p):
    V, F, C, M_, U = p; c = V[F].mean(1); m = M_[F[:, 0]]; col = C[F[:, 0]]; d = lambda q, r: np.hypot(c[:, 0] - q[0], c[:, 1] - q[1]) < r
    p_live[np.any([d(t, .55) for t in TABLES], 0) & (c[:, 2] > G + .001)] = False; p_live[c[:, 2] > 3.2] = False
    part('pavers', p, m == MAT['paver'], X.paver); part('kerb', p, c[:, 2] < G + .03, X.plaster); part('stuff', p, c[:, 2] > -9, X.plaster)
    for i, (a, b) in enumerate(TABLES):
        thing('foot', *lathe([(0, .035), (.05, .035), (.09, .022), (.20, .012), (.22, 0), (.22, -.01)], 48), X.dull, at=(a, b, G)); thing('leg', *lathe([(.033, 0), (.033, 1.0), (.05, 1.02)], 24), X.steel, at=(a, b, G)); thing('top', *lathe([(0, 0), (.36, 0), (.368, .004), (.372, .012), (.372, .024), (.366, .032), (.355, .034), (0, .034)], 80), X.steel, at=(a, b, 1.20))
        for q in ((.8, 3.9) if i != 1 else (2.2, 5.3)): fd.plate((a + .19 * math.cos(q), b + .19 * math.sin(q), 1.235), q, i == 2)
    for P0, P1, sag, n in STRINGS:
        P0, P1 = np.array(P0), np.array(P1); w = [P0 + (P1 - P0) * t - [0, 0, sag * 4 * t * (1 - t)] for t in np.linspace(0, 1, n * 6 + 1)]
        for k in range(n): q = P0 + (P1 - P0) * ((2 * k + 1) / (2 * n)); t = (2 * k + 1) / (2 * n); q = q - [0, 0, sag * 4 * t * (1 - t) + .12]; lamp_(q, 8.5, W1, .035)
    lamp_((SHADE[0], SHADE[1], SHADE[2] - .04), 110, W2, .05); lamp_((BULB[0], BULB[1], BULB[2] - .03), 42, W2, .04)
def crowd(X):
    skins = np.array([hexl(c) for c in SKIN]); hair = hexl('#17120f')
    for name, a, b, t in CROWD:
        q = np.load(TMP + f'man_{name}.npz'); V, F, C = q['V'].astype(float), q['F'], q['C']; V = V @ yaw(t).T + [a, b, .32 if name in ('cook', 'server', 'helper') else G]; c = C[F[:, 0]]; h = np.abs(c - hair).max(1) < .003; s = (np.abs(c[:, None] - skins[None]).max(2) < .003).any(1); o = mesh(name, V, F, {'col': C}, smooth=True)
        for m in (X.cloth, X.hair, X.skin): o.data.materials.append(m)
        o.data.polygons.foreach_set('material_index', np.where(h, 1, np.where(s, 2, 0)).astype(np.int32)); o['front'] = 1
from people import SKIN
def fleet(X):
    names = {v: k for k, v in MAT.items()}
    for i, (k, a, b, t) in enumerate(RIDES):
        d = FLEET[k](); V = d['V'] @ yaw(t).T + [a, b, G]; o = mesh(k, V, d['F'], {'col': d['C']}, smooth=True); m = M('lack' + str(i)); m.set(Base_Color=m.attr('col'), Roughness=.16, Coat_Weight=.6); pl = X._plaster()
        kinds = {'paint': m.m, 'metal': X.steel, 'plain': pl, 'glass': X.dull, 'lamp': X.white, 'tail': X.enamel}; order = list(kinds); [o.data.materials.append(kinds[q]) for q in order]; o.data.polygons.foreach_set('material_index', np.array([order.index(names[v]) if names[v] in order else 2 for v in d['M'][d['F'][:, 0]]], np.int32)); o['front'] = 1
def dusk_sky():
    """radiance of the evening sky, the same light the browser uses: blue above, violet at the horizon, a last warm band where the sun went down"""
    w = bpy.context.scene.world; w.use_nodes = True; nt = w.node_tree; nt.nodes.clear(); N = lambda t, **k: nt.nodes.new(t); L = nt.links.new; out = N('ShaderNodeOutputWorld'); bg = N('ShaderNodeBackground'); tc = N('ShaderNodeTexCoord'); sx = N('ShaderNodeSeparateXYZ'); L(tc.outputs['Generated'], sx.inputs[0]); r = N('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = .0; e[0].color = (.112, .112, .215, 1); e[1].position = .62; e[1].color = (.040, .092, .265, 1); L(sx.outputs[2], r.inputs[0])
    d = N('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'; L(tc.outputs['Generated'], d.inputs[0]); s = np.array([SUN[0], SUN[1], .02]); d.inputs[1].default_value = s / np.linalg.norm(s); m = N('ShaderNodeMapRange'); L(d.outputs['Value'], m.inputs[0]); m.inputs[1].default_value = .35; m.inputs[2].default_value = 1.; m.interpolation_type = 'SMOOTHSTEP'; x = N('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'ADD'; L(m.outputs[0], x.inputs[0]); L(r.outputs[0], x.inputs[6]); x.inputs[7].default_value = (.40, .165, .085, 1); L(x.outputs[2], bg.inputs[0]); L(bg.outputs[0], out.inputs[0])
def sign_mat():
    m = M('sign'); im = bpy.data.images.load(SIGN); t = m.node('ShaderNodeTexImage', image=im, inp={'Vector': m.attr('uv', 'Vector')}); m.set(Base_Color=t.outputs[0], Roughness=.5, Specular_IOR_Level=.25); m.bump(3, .06, .02, 3); return m.m
def street(X):
    """the ground of the browser's model, class by class, so that lane marks and kerbs lie in the same place in both"""
    import json; r = json.load(open(TMP + 'ground.json')); V = np.array(r['V'], float).reshape(-1, 3); K = np.array(r['K']); from plan import AX, BX
    P = np.c_[V[:, 0] * AX[0] + V[:, 1] * AX[1], V[:, 0] * BX[0] + V[:, 1] * BX[1], V[:, 2]]; F = np.arange(len(P)).reshape(-1, 3); g = 140
    for k, mat, up in ((1, X.road, .004), (0, X.earth, 0.), (2, X.slab, .012), (4, X.earth, .002), (10, X.slab, .02), (11, X.mark, .010)):
        f = F[K == k]
        if len(f): u, i = np.unique(f, return_inverse=True); thing(f'ground{k}', P[u] + [0, 0, up], i.reshape(-1, 3), mat, smooth=False)
    thing('land', [[-g, -g, -.02], [g, -g, -.02], [g, g, -.02], [-g, g, -.02]], [[0, 1, 2], [0, 2, 3]], X.earth, smooth=False)
TUBES = [(a, b, z) for z, bs in ((5.52, (.6, 7., 13.4)), (8.35, (1.2, 12.8)), (11.2, (0., 14.))) for b in bs for a in np.arange(8.4, 52., 6.3 if z < 6 else 8.4)]
def station_lights(X, s):
    """cool tubes hanging under every floor of the station, warm street lamps down the road: everything is lit a little, the counter most"""
    for a, b, z in TUBES: S = Set(); S.box(a - .62, a + .62, b - .03, b + .03, z, z + .05, '#ffffff'); S.box(a - .66, a + .66, b - .05, b + .05, z + .05, z + .10, '#c9c9c4'); d = S.done(); o = thing('tube2', d['V'], d['F'], X.tube2, smooth=False); o.visible_diffuse = False; o.visible_shadow = False; lamp_((a, b, z - .05), 34 if z < 6 else 22, (.70, .86, 1.), .25)
    for a, b, z, t, h in s['LP']:
        c, q = math.cos(t), math.sin(t); f = lambda x, y, u: (a + x * c - y * q, b + x * q + y * c, z + u); S = Set(); S.bar(f(0, 0, 0), f(0, 0, h), .075, '#4b504f', n=12); S.bar(f(0, 0, h - .05), f(1.7, 0, h * 1.03), .035, '#4b504f', n=10); d = S.done(); thing('post', d['V'], d['F'], X.dull, smooth=False)
        S = Set(); S.tri([f(1.35, .14, h * 1.035), f(2.25, .14, h * 1.05), f(2.25, -.14, h * 1.05), f(1.35, -.14, h * 1.035)], '#ffffff'); d = S.done(); o = thing('head', d['V'], d['F'], X.small, smooth=False); o.visible_diffuse = False; lamp_(f(1.8, 0, h * 1.02), 520, (1, .62, .30), .15, 'SPOT', f(2.6, 0, 0), 2.5, .7)
def fine():
    global p_live
    X = Mats(); fd = Food(X); a = architecture(); p = [np.concatenate(q) for q in (a.V, a.F, a.C, a.M, a.U)]; V, F, C, M_, U = p; p_live = np.ones(len(F), bool); c = V[F].mean(1); m = M_[F[:, 0]]; col = C[F[:, 0]]; n = lambda k: m == MAT[k]
    p_live[n('cloth') | n('glow') | near(col, '#5d5751') | (c[:, 0] < -6.15) | (n('paint') & (np.abs(c[:, 0] + 2.75) < .25) & (c[:, 2] > 2.4)) | near(col, '#1f1a16')] = False                     # canvas, lamps, frame, garlands: built anew
    p_live[(c[:, 0] > 1.9) & (c[:, 2] > 1.845) & (c[:, 2] < 2.3) & ~n('sign') & (c[:, 0] < 2.2) & (c[:, 1] > .4) & (c[:, 1] < 5.9)] = False; p_live[(np.abs(c[:, 0] - .6) < .4) & (c[:, 2] > 1.2) & (c[:, 2] < 1.4)] = False; p_live[(c[:, 2] > 4.34) & (c[:, 0] < -3.7)] = False
    part('signs', p, n('sign'), sign_mat(), uv=lambda v: None or U[np.unique(F[n('sign') & True])] * [1, -1] + [0, 1])
    t = part('tiles', p, n('tile'), X.tile, uv=lambda v: np.c_[np.where(np.abs(v[:, 0] - 2.25) < .01, v[:, 1], v[:, 0]), v[:, 2]]); part('steelwork', p, n('metal'), X.steel, bevel=.004); part('woodwork', p, n('wood'), X.wood, bevel=.004); part('painted', p, n('paint'), X.paint, bevel=.006); part('walls', p, np.ones(len(F), bool), X.plaster)
    q = Set(); forecourt(q); p = [np.concatenate(k) for k in (q.V, q.F, q.C, q.M, q.U)]; p_live = np.ones(len(p[1]), bool); outside(X, fd, p)
    awning(X); garland(X); kitchen_(X, fd); lights_(X); crowd(X); fleet(X); fd.done()
    s = np.load(TMP + 'site.npz'); thing('station', s['V'], s['F'], X.concrete, smooth=False, col=s['C']); thing('houses', s['HV'], s['HF'], X.plaster, smooth=False, col=np.tile(hexl('#5d5350'), (len(s['HV']), 1)))
    street(X); station_lights(X, s); dusk_sky(); say('scene', len(bpy.data.objects), 'objects'); return X
if what == 'fine':
    name, W, H, spp = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]); views = sys.argv[6].split(';'); s = reset(W, H, spp, 0); s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Punchy'; s.view_settings.exposure = float(os.environ.get('EXPO', 1.))
    s.cycles.sample_clamp_indirect = 3; s.cycles.use_light_tree = True; fine()
    if os.environ.get('CROP'): x0, y0, x1, y1 = [float(v) for v in os.environ['CROP'].split(',')]; r = s.render; r.use_border = r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = x0, x1, 1 - y1, 1 - y0
    for i, v in enumerate(views): camera(*place_view(v)); s.render.filepath = TMP + f'{name}_{i}.png'; bpy.ops.render.render(write_still=True); say(v)
# ------------------------------------------------------------------ the light of all lamps on the ground, seen from above: the browser lays it under everything it draws itself
GLOW = (-4., 6., 104.)                                                                    # middle and width of the square, metres in the shop's directions
if what == 'glow':
    n, spp = int(sys.argv[2]), int(sys.argv[3]); s = reset(n, n, spp, 0); s.cycles.sample_clamp_indirect = 3; s.cycles.use_light_tree = True; fine(); w = s.world.node_tree.nodes; [setattr(q.inputs[1], 'default_value', 0.) for q in w if q.type == 'BACKGROUND']
    m = M('screen'); m.set(Base_Color=(.5, .5, .5), Roughness=1., Specular_IOR_Level=0.)
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        k = o.name.split('.')[0]; g = k in ('pavers', 'land') or k.startswith('ground'); o.visible_camera = g
        if g: o.data.materials.clear(); o.data.materials.append(m.m)
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = GLOW[2]; c.clip_end = 200; o = link(bpy.data.objects.new('c', c)); o.location = (GLOW[0], GLOW[1], 90); s.camera = o
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.filepath = TMP + 'glow.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(TMP + 'glow.exr'); im.colorspace_settings.name = 'Non-Color'; a = np.empty(n * n * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(n, n, 4)[..., :3] * math.pi / .5; np.save(TMP + 'glow.npy', a.astype(np.float32)); say('glow', a.mean((0, 1)).round(3), np.percentile(a, [50, 90, 99, 99.9]).round(3)); sys.exit()
# ------------------------------------------------------------------ what the browser gets: two pictures, one behind the other
VIEWS = dict(wide=("-18.7,9.4,2.2>-3.4,6.9,2.35@56", 3136, 1704), tall=("-22.0,6.2,2.42>-3.4,3.0,-.6@66", 1176, 1816))
def front(o):
    """what stands in front of the counter and can be walked round: people, tables, motorbikes, the canvas with its flowers. The same rule sorts the browser's points."""
    if o.name.split('.')[0] in ('pavers', 'kerb', 'station', 'houses', 'land', 'tube2', 'post', 'head', 'tube') or o.name.startswith('ground'): return False
    if o.name.split('.')[0] in ('canvas', 'hem', 'frame', 'wire', 'small', 'marigold', 'marigold2', 'leaf'): return True
    c = sum((o.matrix_world @ mathutils.Vector(q) for q in o.bound_box), mathutils.Vector()) / 8; return c.x < -3.79 and c.z > G + .02
def pixels(path):
    im = bpy.data.images.load(path); im.colorspace_settings.name = 'Non-Color'; a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4)[::-1]; bpy.data.images.remove(im); return a
if what == 'layers':
    name, k, spp = sys.argv[2], float(sys.argv[3]), int(sys.argv[4]); view, W, H = VIEWS[name]; W, H = round(W * k), round(H * k); s = reset(W, H, spp, 0); s.cycles.sample_clamp_indirect = 3; s.cycles.use_light_tree = True; fine(); camera(*place_view(view)); bpy.context.view_layer.update()
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.image_settings.color_mode = 'RGBA'; F_ = {o.name: front(o) for o in bpy.data.objects if o.type == 'MESH'}
    for lay in (sys.argv[5].split(',') if len(sys.argv) > 5 else ('back', 'front')):
        for o in bpy.data.objects:
            if o.type == 'MESH': o.visible_camera = F_[o.name] == (lay == 'front')
        s.render.film_transparent = lay == 'front'; f = TMP + f'{name}_{lay}{os.environ.get("TAG", "")}.exr'; s.render.filepath = f; bpy.ops.render.render(write_still=True); a = pixels(f); np.save(f[:-4] + '.npy', a.astype(np.float16)); say(name, lay, a.shape, a.max(), a[..., 3].mean())
