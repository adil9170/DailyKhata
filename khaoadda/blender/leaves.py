"""Foliage for the trees of Wadala. Three clusters of real leaves and one palm frond, seen from the front.
w_leaf.webp: red, green = which way the leaf faces, blue = how much light reaches it; w_leafa.webp: its outline.   python leaves.py [size] [samples]"""
import sys, os
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
from bl import *
from webio import *
import cv2
S_ = int(sys.argv[1]) if len(sys.argv) > 1 else 512; SPP = int(sys.argv[2]) if len(sys.argv) > 2 else 96
def read(fn):
    i = bpy.data.images.load(fn, check_existing=False); i.colorspace_settings.name = 'Non-Color'; a = np.empty(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(a); a = a.reshape(i.size[1], i.size[0], 4)[::-1].copy(); bpy.data.images.remove(i); return a
def leaf(l, w, fold=.25, bend=.2):
    """a blade along x, seven points, folded along its rib"""
    return np.array([[0, 0, 0], [.32 * l, w * .5, fold * w], [.32 * l, 0, 0], [.32 * l, -w * .5, fold * w], [.72 * l, w * .40, fold * w * .8 - bend * l * .25], [.72 * l, 0, -bend * l * .3], [.72 * l, -w * .40, fold * w * .8 - bend * l * .25], [l, 0, -bend * l]]), np.array([[0, 2, 1], [0, 3, 2], [1, 2, 5], [1, 5, 4], [2, 3, 6], [2, 6, 5], [4, 5, 7], [5, 6, 7]])
def frame(x, n):
    x = x / np.linalg.norm(x); y = np.cross(n, x); y /= np.linalg.norm(y) + 1e-9; return np.stack([x, y, np.cross(x, y)], 1)
def cluster(seed, n, l, w, balls, spread, up=.55, feather=False):
    r = np.random.RandomState(seed); V, F, C, o = [], [], [], 0; cen = []
    while len(cen) < balls:
        p = r.normal(size=3) * [spread, spread, spread * .5]; q = r.uniform(.24, .42)
        if np.hypot(p[0], p[1]) + q < .97: cen.append((*p, q))
    cen = np.array(cen); pr = cen[:, 3] ** 2 / (cen[:, 3] ** 2).sum()
    for _ in range(n):
        c = cen[r.choice(len(cen), p=pr)]; d = r.normal(size=3); d /= np.linalg.norm(d); d[2] = abs(d[2]) if r.uniform() < .8 else d[2]; p = c[:3] + d * c[3] * r.uniform(.55, 1.) ** .5
        nr = d * (1 - up) + np.array([0, 0, up]) + r.normal(size=3) * .34; nr /= np.linalg.norm(nr); a = r.normal(size=3) + d * .8; a -= nr * (a @ nr); k = r.uniform(.75, 1.2); tone = r.uniform(.72, 1.18)
        if not feather: v, f = leaf(l * k, w * k, .22, r.uniform(0, .35)); v = p + v @ frame(a, nr).T; V.append(v); F.append(f + o); C.append(np.full(len(v), tone)); o += len(v)
        else:                                                                  # a compound leaf: pairs of small leaflets along a stalk
            R_ = frame(a, nr); m = 9
            for j in range(m):
                for sg in (-1, 1): v, f = leaf(l * .34 * k * (1 - .5 * abs(j / m - .4)), w * .42 * k, .15, .1); t = np.array([[math.cos(1.1 * sg), math.sin(1.1 * sg), 0], [-math.sin(1.1 * sg), math.cos(1.1 * sg), 0], [0, 0, 1]]); v = p + (v @ t + [l * k * (j + .5) / m, 0, 0]) @ R_.T; V.append(v); F.append(f + o); C.append(np.full(len(v), tone * r.uniform(.92, 1.08))); o += len(v)
    return np.concatenate(V), np.concatenate(F), np.concatenate(C)
def frond(seed=5):
    r = np.random.RandomState(seed); V, F, C, o = [], [], [], 0; n = 58
    for j in range(n):
        s = (j + .5) / n; x = -.96 + 1.86 * s; ln = .42 * math.sin(min(1, s * 1.25 + .12) * math.pi * .62) ** .7 * (1 - .72 * s ** 3)
        for sg in (-1, 1):
            a = (1.05 - .55 * s) * sg + r.normal() * .05; v, f = leaf(ln * r.uniform(.88, 1.08), .030, .5, r.uniform(.1, .5)); ca, sa = math.cos(a), math.sin(a); v = v @ np.array([[ca, sa, 0], [-sa, ca, 0], [0, 0, 1]]) + [x, 0, .02 - abs(s - .5) * .05]; V.append(v); F.append(f + o); C.append(np.full(len(v), r.uniform(.8, 1.15))); o += len(v)
    v = np.array([[-1, -.012, .03], [.92, -.003, .01], [.92, .003, .01], [-1, .012, .03]]); V.append(v); F.append(np.array([[0, 1, 2], [0, 2, 3]]) + o); C.append(np.full(4, 1.25)); return np.concatenate(V), np.concatenate(F), np.concatenate(C)
CELLS = [cluster(3, 3400, .092, .044, 18, .33), cluster(9, 1500, .135, .066, 16, .33), cluster(23, 560, .20, .085, 16, .31, feather=True), frond()]
def shoot(cell, mode):
    V, F, C = cell; s = reset(S_, S_, SPP if mode == 'light' else 32); s.render.film_transparent = True; s.view_settings.view_transform = 'Raw'; s.cycles.use_denoising = mode == 'light'; s.cycles.pixel_filter_type = 'BLACKMAN_HARRIS'
    o = mesh('leaf', V, F, {'tone': C}, smooth=False); m = M('l'); nt = m.nt
    if mode == 'normal':
        g = m.node('ShaderNodeNewGeometry'); k = m.node('ShaderNodeVectorMath', operation='MULTIPLY_ADD'); k.inputs[1].default_value = (.5, .5, .5); k.inputs[2].default_value = (.5, .5, .5); nt.links.new(g.outputs['Normal'], k.inputs[0]); e = m.node('ShaderNodeEmission'); nt.links.new(k.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], m.out.inputs[0])
        s.world.use_nodes = True
    else:
        t = m.node('ShaderNodeVectorMath', operation='SCALE'); t.inputs[0].default_value = (.62, .62, .62); nt.links.new(m.attr('tone', 'Fac'), t.inputs['Scale']); a = m.node('ShaderNodeBsdfDiffuse'); b = m.node('ShaderNodeBsdfTranslucent'); x = m.node('ShaderNodeMixShader'); x.inputs[0].default_value = .32
        for q in (a, b): nt.links.new(t.outputs[0], q.inputs[0])
        nt.links.new(a.outputs[0], x.inputs[1]); nt.links.new(b.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], m.out.inputs[0]); w = s.world; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.
        back = mesh('back', np.array([[-9, -9, -.55], [9, -9, -.55], [9, 9, -.55], [-9, 9, -.55]]), np.array([[0, 1, 2, 3]]), smooth=False); b2 = M('b'); b2.set(Base_Color=(.02, .02, .02), Roughness=1.); back.data.materials.append(b2.m); back.visible_camera = False   # the inside of a tree is dark
    o.data.materials.append(m.m); c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 2.06; co = link(bpy.data.objects.new('c', c)); co.location = (0, 0, 6); s.camera = co
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'; s.render.image_settings.color_mode = 'RGBA'; s.render.filepath = OUT + 'leaf.exr'; bpy.ops.render.render(write_still=True); return read(OUT + 'leaf.exr')
os.makedirs(OUT, exist_ok=True); rgb = np.zeros((S_ * 2, S_ * 2, 3), np.float32); al = np.zeros((S_ * 2, S_ * 2), np.float32)
for i, cell in enumerate(CELLS):
    n = shoot(cell, 'normal'); l = shoot(cell, 'light'); a = np.clip(n[..., 3], 0, 1); nn = n[..., :3] / np.maximum(a, 1e-3)[..., None]; li = l[..., :3].mean(-1) / np.maximum(l[..., 3], 1e-3); hi = np.percentile(li[a > .5], 97); li = np.clip(li / hi, 0, 1)
    out = np.stack([nn[..., 0], nn[..., 1], li], -1); solid = a > .5; ids = cv2.distanceTransformWithLabels((~solid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]; src = np.zeros(ids.max() + 1, int); src[ids[solid]] = np.flatnonzero(solid.ravel()); fill = out.reshape(-1, 3)[src[ids]]; out = np.where(solid[..., None], out, fill)   # colour runs on beyond the outline, so no dark fringe appears
    y, x = divmod(i, 2); rgb[y * S_:(y + 1) * S_, x * S_:(x + 1) * S_] = out[::-1]; al[y * S_:(y + 1) * S_, x * S_:(x + 1) * S_] = a[::-1]; print(i, 'cover', round(float(solid.mean()), 2), flush=True)
img('w_leaf', rgb, 84); img('w_leafa', np.repeat(al[..., None], 3, 2), 80); print({k: v for k, v in sizes.items() if 'leaf' in k})
Image.fromarray((np.concatenate([rgb[::-1], np.repeat(al[::-1, :, None], 3, 2), (al[..., None] * np.array([.35, .45, .12]) * (rgb[..., 2:] * 1.6) ** .9 + (1 - al[..., None]) * .75)[::-1]], 1).clip(0, 1) * 255).astype(np.uint8)).resize((1536, 512), Image.BOX).save(OUT + 'leaf.jpg', quality=90)
