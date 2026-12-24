"""The people at the counter. Each figure is a skeleton in a pose, dressed: skin, hair, shirt, trousers, shoes, bag, all as smooth solids with folds,
turned into one light mesh with a colour per point. Metres; a figure looks along +x and stands on z = 0.   python people.py  draws them all"""
import numpy as np, math
from foodlib import hexl
from skimage.measure import marching_cubes
def nv(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-9)
def noise(P, f, seed):
    r = np.random.RandomState(seed); K = nv_rows(r.normal(size=(9, 3))) * r.uniform(.7, 1.5, (9, 1)); ph = r.uniform(0, 6.28, 9); return np.sin((P * f) @ K.T + ph).sum(-1) / 4.5
def nv_rows(a): return a / np.linalg.norm(a, axis=1, keepdims=True)
def cone(P, a, b, ra, rb, sq=None, axis=None):
    """distance to a limb: two balls and what is stretched between them. sq flattens it along an axis"""
    a, b = np.asarray(a, float), np.asarray(b, float)
    if sq: ax = nv(axis); k = 1 / sq - 1; P = P + ((P - a) @ ax)[..., None] * ax * k; b = b + ((b - a) @ ax) * ax * k
    d = b - a; t = np.clip(((P - a) @ d) / (d @ d + 1e-9), 0, 1); return (np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)) * (1. if not sq else sq ** .5)
def egg(P, c, r, R=None):
    q = P - np.asarray(c, float); q = q @ R if R is not None else q; r = np.asarray(r, float); k = np.linalg.norm(q / r, axis=-1); return (k - 1) * r.min() * np.clip(k, .6, 1.4) ** 0
def brick(P, c, h, R=None, r=.02):
    q = P - np.asarray(c, float); q = q @ R if R is not None else q; q = np.abs(q) - (np.asarray(h, float) - r); return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
def join(*d, k=.03):
    o = d[0]
    for x in d[1:]: h = np.clip(.5 + .5 * (o - x) / k, 0, 1); o = x * h + o * (1 - h) - k * h * (1 - h)
    return o
def bend(root, tip, l1, l2, hint):
    """where the elbow or the knee goes"""
    root, tip = np.asarray(root, float), np.asarray(tip, float); d = tip - root; L = min(np.linalg.norm(d), (l1 + l2) * .998); d = nv(d); tip = root + d * L; a = (l1 * l1 - l2 * l2 + L * L) / (2 * L); h = math.sqrt(max(l1 * l1 - a * a, 0)); n = np.asarray(hint, float); n = nv(n - d * (n @ d)); return root + d * a + n * h, tip
def yaw(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]])
def pitch(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
SKIN = ['#8a5a3b', '#a06a46', '#6f452c', '#94623f', '#b17a53']
def figure(seed=0, sex='m', h=1.72, lean=0., turn=0., head=(0., 0.), hips=None, feet=((.0, .11), (.0, -.11)), toes=(0.12, -.12), hands=None, shirt='#d9d4c8', legs='#3a4150', shoes='#2d2724', sleeve=.55, tuck=False, kurta=0., hair='#17120f', style='short', bag=None, bagc='#33415a', apron=None, cap=None, scarf=None, build=1., res=.017, sit=None, knees=None, lift=(0., 0.)):
    """head: turn, nod. feet: where the ankles stand. hands: two targets (or None: hanging). sit: height of the seat."""
    r = np.random.RandomState(seed); s = h / 1.72; f = sex == 'f'; skin = hexl(SKIN[seed % 5]); E = {}
    pel = np.array([0, 0, .945 if sit is None else sit + .10]) if hips is None else np.array(hips, float); T = pitch(lean) @ yaw(turn); Tt = T
    up = lambda x, y, z: pel + Tt @ np.array([x, y, z]); sw = (.148 if f else .172) * build; hw = .092 if f else .085
    waist, chest, neck = up(0, 0, .16), up(.012, 0, .36), up(-.005, 0, .515); Hh = Tt @ yaw(head[0]) @ pitch(head[1]); hc = neck + Tt @ np.array([.012, 0, .02]) + Hh @ np.array([.028, 0, .125])
    sh = [up(-.005, sw, .455), up(-.005, -sw, .455)]; hp = [pel + yaw(turn * .4) @ np.array([0, hw, -.02]), pel + yaw(turn * .4) @ np.array([0, -hw, -.02])]
    an = [np.array([feet[i][0], feet[i][1], .085 + lift[i]]) for i in (0, 1)]; kn = []
    for i in (0, 1): k, t = bend(hp[i], an[i], .43, .435, (1, .12 * (1 - 2 * i), .15) if knees is None else knees[i]); kn.append(k); an[i] = t
    hd, el = [], []
    for i in (0, 1):
        sg = 1 - 2 * i; tg = (sh[i] + np.array([.05 + r.uniform(-.03, .05), .055 * sg, -.52])) if hands is None or hands[i] is None else np.array(hands[i], float); e, t = bend(sh[i], tg, .275, .255, (-.75, .55 * sg, -.25)); el.append(e); hd.append(t)
    pts = np.array([hc, *an, *hd, *kn, pel, *sh]); lo, hi = pts.min(0) - .27, pts.max(0) + .22; lo[2] = -.02; hi[2] = hc[2] + .19
    n = np.ceil((hi - lo) / res).astype(int) + 1; ax = [lo[i] + np.arange(n[i]) * res for i in range(3)]; P = np.stack(np.meshgrid(*ax, indexing='ij'), -1); Fd = Tt @ np.array([1., 0, 0]); Sd = Tt @ np.array([0, 1., 0])
    fold = noise(P * [1, 1, .38], 34, seed) * .0045 + noise(P * [1, 1, .6], 15, seed + 9) * .005
    # ---- skin
    fw = Hh @ np.array([1., 0, 0]); hu = Hh @ np.array([0, 0, 1.])
    face = join(egg(P, hc, (.094, .074, .108), Hh), egg(P, hc + Hh @ np.array([.030, 0, -.058]), (.060, .052, .060), Hh), egg(P, hc + Hh @ np.array([.098, 0, -.012]), (.018, .013, .024), Hh), k=.03); d = join(face, cone(P, neck - Tt @ np.array([0, 0, .03]), hc - hu * .06, .056 if not f else .047, .050 if not f else .043), k=.02)
    for i in (0, 1):
        w = hd[i]; e = el[i]; dr = nv(w - e); arm = join(cone(P, e, w, .041 * build, .029 * build), egg(P, w + dr * .055, (.048, .040, .040)), cone(P, w + dr * .03, w + dr * .11, .026, .016), k=.02); arm = join(arm, cone(P, sh[i], e, .050 * build, .042 * build), k=.02) if sleeve < 1 else arm; d = np.minimum(d, arm)
    for i in (0, 1): d = np.minimum(d, cone(P, kn[i] * .25 + an[i] * .75, an[i], .046, .040))
    E['skin'] = (d, skin)
    # ---- hair
    hr = egg(P, hc + Hh @ np.array([-.016, 0, .020]), (.103, .083, .108), Hh); q = P - hc; cut = q @ (Hh @ nv([.78, 0, -.62])) - .030; hr = np.maximum(hr + noise(P, 60, seed) * .004, cut)
    if style == 'bun': hr = join(hr, egg(P, hc + Hh @ np.array([-.115, 0, .0]), (.045, .05, .045), Hh), k=.02)
    if style == 'long': hr = join(hr, np.maximum(cone(P, hc + Hh @ np.array([-.055, 0, .0]), neck + Tt @ np.array([-.085, 0, -.17]), .078, .062, .6, Fd), -(cone(P, neck, hc, .05, .05))), k=.03) + noise(P * [1, 1, .3], 70, seed) * .004
    if style == 'pony': hr = join(hr, cone(P, hc + Hh @ np.array([-.10, 0, .02]), neck + Tt @ np.array([-.13, 0, -.12]), .034, .020), k=.02)
    if style != 'bald': E['hair'] = (hr, hexl(hair))
    # ---- shirt
    b = build; tor = join(cone(P, chest + Tt @ np.array([0, .055, 0]), chest + Tt @ np.array([0, -.055, 0]), (.132 if not f else .118) * b, (.132 if not f else .118) * b, .74, Fd), cone(P, waist, pel, (.125 if not f else .102) * b, (.135 if not f else .135) * b, .78, Fd), cone(P, sh[0] - Sd * .015, sh[1] + Sd * .015, .050 if not f else .042, .050 if not f else .042), cone(P, chest, neck - Tt @ np.array([0, 0, .015]), .10, .058), k=.06)
    if f: tor = join(tor, egg(P, chest + Tt @ np.array([.085, 0, .02]), (.06, .11, .06), Tt), k=.05)
    hem = pel + np.array([0, 0, -.10 if not tuck else -.0]); body = np.maximum(tor, hem[2] - P[..., 2]) if not kurta else tor
    if not tuck and not kurta: body = join(body, np.maximum(cone(P, pel + np.array([0, .03, -.10]), pel + np.array([0, -.03, .04]), .142 * b, .136 * b, .80, Fd), hem[2] - P[..., 2]), k=.03)
    if kurta:
        kz = kurta; mid = (kn[0] + kn[1]) / 2; bot = pel * (1 - kz) + np.array([mid[0], mid[1], kn[0][2] * .5 + kn[1][2] * .5]) * kz; sp = np.linalg.norm(kn[0] - kn[1]) * .5; skirt = cone(P, pel, bot, .135, .125 + sp * .55, .84, Fd); nrm = nv(pel - bot); body = join(tor, np.maximum(skirt, -((P - bot) @ nrm)), k=.05)
    for i in (0, 1): m = sh[i] + (el[i] - sh[i]) * min(sleeve, 1); a_ = cone(P, sh[i], m, (.055 if not f else .045) * b, (.055 if not f else .046) * b); a_ = np.maximum(a_, (P - m) @ nv(el[i] - sh[i])) if sleeve < 1 else join(a_, cone(P, el[i], el[i] + (hd[i] - el[i]) * .88, .050 * b, .038 * b), k=.02); body = join(body, a_, k=.022)
    # ---- trousers, shoes
    t = cone(P, hp[0] + np.array([0, -.012, .05]), hp[1] + np.array([0, .012, .05]), (.104 if not f else .116) * b, (.104 if not f else .116) * b, .86, (1, 0, 0))
    for i in (0, 1): end = kn[i] + (an[i] - kn[i]) * .93; t = join(t, cone(P, hp[i], kn[i], .092 * b, .066 * b), cone(P, kn[i], end, .064 * b, .054 * b), k=.035)
    # each layer lies over what is under it: nothing pokes through
    if tuck: t = np.minimum(t, np.maximum(body - .008, P[..., 2] - (pel[2] + .03))); body = np.maximum(body, pel[2] + .015 - P[..., 2])
    elif kurta: body = np.minimum(body, np.maximum(t - .012, -((P - bot) @ nrm)))
    else: body = np.minimum(body, np.maximum(t - .013, hem[2] - P[..., 2]))
    E['legs'] = (t + fold - .002, hexl(legs)); E['shirt'] = (body + fold * 1.1 - .004, hexl(shirt)); clad = np.minimum(E['legs'][0], E['shirt'][0]); q = (P - pel) @ Tt
    for i in (0, 1): g = np.array([math.cos(toes[i]), math.sin(toes[i]), 0]); a0 = an[i] + np.array([0, 0, -.045]); sd = join(cone(P, a0 - g * .055, a0 + g * .135, .046, .042, .8, (0, 0, 1)), cone(P, a0, an[i] + np.array([0, 0, .01]), .044, .044), k=.03); E[f'shoe{i}'] = (np.maximum(sd, .0 + lift[i] - P[..., 2]), hexl(shoes))
    # ---- what they wear and carry
    if apron: E['apron'] = (np.maximum(clad - .013, np.maximum(.02 - q[..., 0], np.maximum(np.abs(q[..., 1]) - np.where(q[..., 2] > .08, .105, .165), np.maximum(q[..., 2] - .40, (pel[2] - .44) - P[..., 2])))), hexl(apron))
    if cap: E['cap'] = (np.maximum(egg(P, hc + Hh @ np.array([-.010, 0, .030]), (.112, .090, .104), Hh), -((P - hc) @ hu - .035)), hexl(cap)); E['brim'] = (np.maximum(egg(P, hc + Hh @ np.array([.085, 0, .045]), (.075, .062, .010), Hh), -((P - hc) @ fw)), hexl(cap))
    if bag == 'back': E['bag'] = (brick(P, up(-.205 * b, 0, .27), (.075, .145, .215), Tt, .05) + noise(P, 22, seed) * .003, hexl(bagc)); E['strap'] = (np.minimum(*[cone(P, up(.10, sg * .105, .34), up(-.02, sg * .10, .50), .017, .017) for sg in (-1, 1)]), hexl(bagc) * .8)
    if bag == 'side': E['bag'] = (brick(P, pel + np.array([-.02, -.235, -.12]), (.13, .045, .11), None, .03), hexl(bagc)); E['strap'] = (cone(P, sh[0] + np.array([0, -.02, .05]), pel + np.array([0, -.21, -.02]), .013, .013), hexl(bagc) * .7)
    if bag == 'tote': w = hd[1]; E['bag'] = (brick(P, w + np.array([0, 0, -.30]), (.14, .05, .15), None, .03), hexl(bagc)); E['strap'] = (cone(P, w, w + np.array([.05, 0, -.18]), .008, .008), hexl(bagc))
    if scarf: line = np.abs((q - [0, .115, .45]) @ nv([0, .50, -.40]) ) - .042; E['scarf'] = (np.maximum(clad - .016, np.maximum(line, np.maximum(.10 - q[..., 2], q[..., 2] - .52))) + fold * .5, hexl(scarf))
    names = list(E); D = np.stack([E[k][0] for k in names], -1); near = D.argmin(-1); d = np.take_along_axis(D, near[..., None], -1)[..., 0]
    V, F, N, _ = marching_cubes(d.astype(np.float32), 0., spacing=(res,) * 3); V = V + lo; g = np.clip(np.round((V - lo) / res).astype(int), 0, n - 1); C = np.array([E[k][1] for k in names])[near[g[:, 0], g[:, 1], g[:, 2]]]
    return dict(V=V * [s, s, s], F=F, C=C, hands=[(hd[i] + nv(hd[i] - el[i]) * .06) * s for i in (0, 1)], head=hc * s)
W = lambda a, b: dict(feet=((a, .10), (b, -.10)))                                # a stride
CAST = {
    'cook': dict(seed=3, h=1.70, shirt='#f3efe6', legs='#2f3136', apron='#e8730c', cap='#e8730c', lean=.16, head=(.1, .42), hands=((.42, .20, 1.12), (.46, -.12, 1.16)), sleeve=.5),
    'server': dict(seed=6, h=1.66, shirt='#e8730c', legs='#33383f', lean=.10, head=(-.2, .18), hands=((.40, .12, 1.16), (.50, -.10, 1.18)), sleeve=.5, cap='#e8730c'),
    'helper': dict(seed=12, h=1.62, shirt='#e8730c', legs='#4a4238', apron='#efe6d4', lean=.22, head=(0, .45), hands=((.36, .13, 1.0), (.38, -.13, 1.0)), sleeve=.45),
    'office': dict(seed=1, h=1.74, shirt='#b9cbdc', legs='#2f3440', tuck=True, sleeve=1., bag='back', bagc='#2c3038', lean=.09, head=(.15, .32), hands=((.30, .10, 1.20), (.32, -.12, 1.14))),
    'student': dict(seed=4, h=1.70, shirt='#c8432f', legs='#46618a', bag='back', bagc='#d59a2a', lean=.06, head=(-.35, .12), hands=((.28, .12, 1.10), None), shoes='#e8e4da'),
    'kurta': dict(seed=9, sex='f', h=1.60, shirt='#2f7f86', legs='#e6d7bd', kurta=.86, sleeve=.8, style='long', scarf='#f0c25a', bag='side', bagc='#7d3b2c', head=(.3, .22), lean=.05, hands=((.27, .10, 1.12), (.30, -.08, 1.10))),
    'eat1': dict(seed=2, h=1.71, shirt='#e9dcc0', legs='#5a4a3c', lean=.14, head=(0, .40), hands=((.33, .13, 1.12), (.17, -.07, 1.36)), sleeve=.5),
    'eat2': dict(seed=7, h=1.76, shirt='#39536f', legs='#c9b898', lean=.10, head=(.2, .22), hands=((.33, .13, 1.14), (.36, -.10, 1.16)), sleeve=1., build=1.08),
    'eat3': dict(seed=5, sex='f', h=1.58, shirt='#d7567a', legs='#2b2c33', kurta=.62, sleeve=.62, style='pony', lean=.10, head=(-.15, .30), hands=((.30, .12, 1.06), (.16, -.06, 1.30)), bag='side', bagc='#3a2c28'),
    'eat4': dict(seed=8, h=1.69, shirt='#7d9c5a', legs='#2f3d55', lean=.05, head=(.35, .02), hands=((.31, .12, 1.10), (.28, -.26, 1.22)), sleeve=.5, build=1.05),
    'vendor': dict(seed=17, h=1.67, shirt='#d8d3c4', legs='#6a5847', lean=.13, head=(-.25, .10), hands=((.36, .30, .90), (.36, -.30, .90)), sleeve=.55, scarf='#b8432c', feet=((.10, .12), (-.12, -.12))),
    'walk1': dict(seed=10, sex='f', h=1.59, shirt='#f1b53c', legs='#7a2f3f', kurta=.80, sleeve=.75, style='bun', scarf='#c03f4d', bag='tote', bagc='#e6dfcf', head=(.4, .0), lean=.05, lift=(0., .05), **W(.30, -.27)),
    'walk2': dict(seed=11, h=1.73, shirt='#f0ece2', legs='#41454f', tuck=True, sleeve=1., bag='side', bagc='#2a2320', lean=.06, head=(-.2, .05), lift=(.05, 0.), hands=((-.10, .24, .86), (.24, -.23, .92)), **W(-.28, .31)),
    'walk3': dict(seed=13, h=1.70, shirt='#3c7a56', legs='#b8a582', sleeve=.5, lean=.05, head=(.1, .34), hands=((.30, .06, 1.20), (-.06, -.24, .85)), lift=(0., .04), **W(.27, -.26)),
    'sit1': dict(seed=14, h=1.70, sit=.47, shirt='#efe3c6', legs='#4b5a6b', lean=.22, head=(.2, .35), feet=((.44, .13), (.40, -.12)), hands=((.40, .12, .80), (.24, -.08, .98)), sleeve=.5),
    'sit2': dict(seed=15, h=1.66, sit=.47, shirt='#a8483a', legs='#33363d', lean=-.05, head=(-.5, .0), feet=((.50, .16), (.36, -.14)), hands=((.30, .20, .66), (.22, -.22, .62)), sleeve=.5),
    'sit3': dict(seed=16, sex='f', h=1.56, sit=.47, shirt='#6b5aa0', legs='#e9e2d4', kurta=.9, style='long', lean=.12, head=(.45, .15), feet=((.40, .10), (.42, -.10)), hands=((.36, .10, .78), (.30, -.06, .84)), sleeve=.7, scarf='#e6a6b8'),
}
if __name__ == '__main__':
    import sys
    from bl import *
    s = reset(1500, 620, 40); world((.30, .38, .60), (.42, .34, .28), 1.); sun((-.75, -.5, .36), 5.5, (1, .66, .36), 1.); f = mesh('floor', np.array([[-30, -30, 0], [30, -30, 0], [30, 30, 0], [-30, 30, 0]]), np.array([[0, 1, 2, 3]])); m = M('f'); m.set(Base_Color=(.32, .29, .25), Roughness=.9); f.data.materials.append(m.m); m = M('p'); m.set(Base_Color=m.attr('col'), Roughness=.8); T = 0
    for i, (k, a) in enumerate(CAST.items()):
        p = figure(**a); R = yaw([-2.2, -1.2, -.4, -2.8][i % 4]); y, x = divmod(i, 8); o = mesh(k, p['V'] @ R.T + [(x - 3.5) * .92, y * 1.5, 0], p['F'], {'col': p['C']}); o.data.materials.append(m.m); T += len(p['F'])
    print(T, 'triangles'); cam((0, -14, 2.6), (0, .6, .95), 62); render('people.png')
