"""Twenty-four pieces of Mumbai wall, one bay wide (3.3 m) and one storey high (3.1 m), modelled and lit in Cycles.
For each: its colours, how open it is to the sky, and the sunlight on it from five directions at the evening sun's height, so balconies, grilles and
sunshades throw true shadows in real time.   python facade.py part of [size] [samples];  python facade.py join"""
import sys, os
from bl import *
from shapely.geometry import box as sbox
from shapely import constrained_delaunay_triangles
W_, H_ = 3.3, 3.1; EL = 17.; PHI = (-68, -34, 0, 34, 68)
C = dict(wall='#cfcac0', wall2='#b9b3a8', frame='#c9cbc9', white='#e6e4de', dark='#2b2724', room='#1b1714', glass='#20282b', iron='#4a4541', rust='#7a4a30', conc='#a39b8d', pvc='#b4b2aa', ac='#dcdad2', wood='#6d452a', green='#3f5f3c', teal='#2f6d6a', blue='#2f5f94', tarp='#2a6fb5', red='#a8322a', yellow='#dba52c', orange='#d9772a', pink='#c95f7c', cloth1='#d8d2c4', cloth2='#b5463c', cloth3='#3d5f8d', cloth4='#dcae4a', cloth5='#5f8f7a', leaf='#476b2c', pot='#9b5a38', shut='#8d979b', shut2='#5f7f8f', skin='#8a5a3c', curtain='#c9b48e', tin='#9a9a96', barrel='#1f58a0', fan='#3c3c3a', steel='#b9bcbc')
class Mod:
    def __init__(s, seed): s.q = []; s.r = np.random.RandomState(seed)
    def quad(s, a, b, c, d, m): s.q.append((np.array([a, b, c, d], float), m))
    def box(s, x0, x1, z0, z1, y0, y1, m):
        """y runs into the house; negative is out in the street"""
        p = lambda x, y, z: (x, y, z); s.quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), m); s.quad(p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1), m); s.quad(p(x0, y1, z0), p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), m); s.quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), m); s.quad(p(x0, y1, z0), p(x1, y1, z0), p(x1, y0, z0), p(x0, y0, z0), m)
    def wall(s, holes=(), m='wall'):
        """the wall itself; every hole: x0, x1, z0, z1, depth, what is at its back"""
        g = sbox(0, 0, W_, H_)
        for h in holes: g = g.difference(sbox(h[0], h[2], h[1], h[3]))
        for t in constrained_delaunay_triangles(g).geoms: q = np.array(t.exterior.coords)[:3]; w = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[1, 1] - q[0, 1]) * (q[2, 0] - q[0, 0]); q = q if w > 0 else q[::-1]; s.q.append((np.c_[q[:, 0], np.zeros(3), q[:, 1]], m))
        for x0, x1, z0, z1, d, b in holes:
            s.quad((x0, 0, z0), (x0, 0, z1), (x0, d, z1), (x0, d, z0), m); s.quad((x1, 0, z1), (x1, 0, z0), (x1, d, z0), (x1, d, z1), m); s.quad((x0, 0, z1), (x1, 0, z1), (x1, d, z1), (x0, d, z1), m); s.quad((x1, 0, z0), (x0, 0, z0), (x0, d, z0), (x1, d, z0), m); s.quad((x0, d, z0), (x1, d, z0), (x1, d, z1), (x0, d, z1), b)
    def bars(s, x0, x1, z0, z1, y, step, t, m, hor=()):
        for x in np.arange(x0, x1 + 1e-6, step): s.box(x - t / 2, x + t / 2, z0, z1, y - t / 2, y + t / 2, m)
        for z in hor: s.box(x0, x1, z - t * .7, z + t * .7, y - t * .7, y + t * .7, m)
    def sash(s, x0, x1, z0, z1, y, n, m='frame', t=.055, curtain=True):
        """sliding window: n panes in frames, a curtain behind some of them"""
        s.quad((x0, y + .05, z0), (x1, y + .05, z0), (x1, y + .05, z1), (x0, y + .05, z1), 'glass'); s.box(x0, x1, z0, z0 + t, y, y + .04, m); s.box(x0, x1, z1 - t, z1, y, y + .04, m); w = (x1 - x0) / n
        for i in range(n + 1): x = x0 + w * i; s.box(max(x0, x - t / 2), min(x1, x + t / 2), z0, z1, y - .012 * (i % 2), y + .04, m)
        if curtain:
            for i in range(n):
                if s.r.uniform() < .34: a = x0 + w * i + t / 2; s.quad((a, y + .045, z0 + t), (a + w - t, y + .045, z0 + t), (a + w - t, y + .045, z1 - t), (a, y + .045, z1 - t), ['curtain', 'cloth1', 'cloth5'][s.r.randint(3)])
    def shade(s, x0, x1, z, out=.5, m='wall2', t=.08): s.box(x0, x1, z, z + t, -out, 0, m)
    def cloth(s, x0, x1, z, y, n):
        s.box(x0 - .1, x1 + .1, z - .01, z + .01, y - .008, y + .008, 'iron'); x = x0
        while x < x1 - .15:
            w = s.r.uniform(.22, .5); w = min(w, x1 - x); d = s.r.uniform(.45, .95); k = 5; m = 'cloth%d' % s.r.randint(1, 6)
            for i in range(k): a, b = x + w * i / k, x + w * (i + 1) / k; ya, yb = y + .035 * math.sin(i * 2.1), y + .035 * math.sin((i + 1) * 2.1); s.quad((a, ya, z - d), (b, yb, z - d), (b, yb * .3 + y * .7, z), (a, ya * .3 + y * .7, z), m); s.quad((b, yb, z - d), (a, ya, z - d), (a, ya * .3 + y * .7, z), (b, yb * .3 + y * .7, z), m)
            x += w + s.r.uniform(.02, .12)
    def ball(s, c, r, m, n=6, squash=1.):
        t = np.linspace(0, math.pi, n + 1); p = np.linspace(0, 2 * math.pi, n * 2 + 1); f = lambda a, b: np.array(c) + r * np.array([math.sin(a) * math.cos(b), math.sin(a) * math.sin(b), math.cos(a) * squash])
        for i in range(n):
            for j in range(2 * n): s.quad(f(t[i + 1], p[j]), f(t[i + 1], p[j + 1]), f(t[i], p[j + 1]), f(t[i], p[j]), m)
    def tube(s, x, y, z0, z1, r, m, n=8):
        a = np.linspace(0, 2 * math.pi, n + 1)
        for i in range(n): p, q = (x + r * math.cos(a[i]), y + r * math.sin(a[i])), (x + r * math.cos(a[i + 1]), y + r * math.sin(a[i + 1])); s.quad((*p, z0), (*q, z0), (*q, z1), (*p, z1), m)
    def disc(s, x, z, y, r, m, n=16):
        a = np.linspace(0, 2 * math.pi, n + 1)
        for i in range(n): s.q.append((np.array([(x, y, z), (x + r * math.cos(a[i]), y, z + r * math.sin(a[i])), (x + r * math.cos(a[i + 1]), y, z + r * math.sin(a[i + 1]))]), m))
    def plants(s, x0, x1, z, y, n):
        for i in range(n):
            x = x0 + (x1 - x0) * (i + .5) / n + s.r.normal() * .03; s.tube(x, y, z, z + .16, .085, 'pot', 7)
            for _ in range(5): s.ball((x + s.r.normal() * .07, y + s.r.normal() * .05, z + .22 + s.r.uniform(0, .22)), s.r.uniform(.06, .12), 'leaf', 3)
    def unit(s, x, z, y=-.36):
        s.box(x, x + .78, z, z + .54, y, y + .29, 'ac'); s.disc(x + .29, z + .27, y - .006, .215, 'fan'); s.disc(x + .29, z + .27, y - .010, .06, 'ac'); [s.box(x + .56, x + .74, z + .08 + i * .07, z + .11 + i * .07, y - .004, y, 'fan') for i in range(6)]; s.box(x + .06, x + .11, z - .05, z, y, 0, 'iron'); s.box(x + .66, x + .71, z - .05, z, y, 0, 'iron'); s.box(x + .80, x + .83, 0, z + .2, -.05, -.01, 'pvc')
def window(m, x0=.75, x1=2.55, z0=.95, z1=2.35, n=3, frame='frame', extra=(), out=.48): m.wall([(x0, x1, z0, z1, .20, 'room'), *extra]); m.sash(x0, x1, z0, z1, .11, n, frame); m.box(x0 - .06, x1 + .06, z0 - .06, z0, -.07, .02, 'wall2'); out and m.shade(x0 - .18, x1 + .18, z1 + .13, out)
def goods(m, x0, x1, d):
    m.box(x0, x1, 0, .95, .25, .6, ['wood', 'white', 'shut2'][m.r.randint(3)]); m.box(x0, x1, .95, 1.0, .2, .65, 'steel')
    for z in np.arange(.35, 2.2, .37):
        m.box(x0, x1, z, z + .03, d - .4, d - .02, 'white'); x = x0 + .03
        while x < x1 - .12: w = m.r.uniform(.08, .26); h = m.r.uniform(.14, .31); m.box(x, x + w - .015, z + .03, z + .03 + h, d - .36, d - .06, ['red', 'yellow', 'orange', 'blue', 'white', 'cloth5', 'cloth2', 'curtain', 'pink'][m.r.randint(9)]); x += w
def board(m, x0, x1, z0, z1, col, ink, y=-.10):
    m.box(x0, x1, z0, z1, y, 0, col); x = x0 + .22; h = z1 - z0
    while x < x1 - .4: w = m.r.uniform(.10, .19); a, b = z0 + h * .27, z0 + h * .73; m.box(x, x + w * .25, a, b, y - .012, y, ink); m.box(x, x + w, b - .035, b, y - .012, y, ink); m.r.uniform() < .6 and m.box(x + w * .7, x + w, a, b, y - .012, y, ink); m.r.uniform() < .5 and m.box(x, x + w, a, a + .035, y - .012, y, ink); x += w + (.05 if m.r.uniform() < .8 else .2)
def build(i):
    m = Mod(100 + i)
    if i == 0: window(m)
    elif i == 1:
        window(m, out=0); m.bars(.62, 2.68, .82, 2.45, -.42, .115, .016, 'iron', (.82, 1.25, 1.65, 2.05, 2.45)); [m.bars(0, 0, 0, 0, 0, 1, .01, 'iron') for _ in ()]
        for x in (.62, 2.68):
            for y in np.arange(-.42, 0, .105): m.box(x - .008, x + .008, .82, 2.45, y - .008, y + .008, 'iron')
        m.box(.60, 2.70, .79, .82, -.44, 0, 'tin'); m.box(.56, 2.74, 2.46, 2.49, -.52, 0, 'tin'); m.plants(.75, 2.55, .82, -.26, 6)
    elif i == 2: window(m, .42, 1.72, n=2); m.unit(2.12, .86); m.shade(2.0, 3.0, 1.62, .42)
    elif i == 3:
        m.wall([(.2, 3.1, .15, 2.7, .35, 'room')]); m.box(.10, 3.20, 0, .95, -1.0, 0, 'wall'); m.box(.10, 3.20, 2.55, 2.85, -1.0, 0, 'wall'); m.box(.04, 3.26, -.02, .10, -1.08, 0, 'wall2'); m.sash(.14, 3.16, .95, 2.55, -.96, 5, 'white'); [m.box(x, x + .05, .95, 2.55, -.98, 0, 'white') for x in (.12, 3.13)]; [m.quad((x, 0, .95), (x, -.95, .95), (x, -.95, 2.55), (x, 0, 2.55), 'glass') for x in (.13,)]; m.quad((3.17, -.95, .95), (3.17, 0, .95), (3.17, 0, 2.55), (3.17, -.95, 2.55), 'glass')
    elif i == 4:
        m.wall([(.22, 3.08, .10, 2.72, 1.35, 'wall2')]); m.box(.5, 1.35, .12, 2.15, 1.27, 1.34, 'wood'); m.box(1.75, 2.8, .95, 2.05, 1.27, 1.34, 'glass'); m.bars(.24, 3.06, .10, 1.02, .02, .11, .018, 'iron', (.2, 1.02)); m.box(.2, 3.1, 1.0, 1.05, -.03, .06, 'wood'); m.cloth(.45, 2.7, 2.05, .35, 5); m.plants(2.45, 3.0, .12, .2, 2)
    elif i == 5:
        m.wall([(.45, .95, 1.55, 2.2, .16, 'room'), (2.25, 2.75, 1.55, 2.2, .16, 'room')])
        for x in (.45, 2.25):
            for z in np.arange(1.6, 2.18, .095): m.quad((x, .02, z), (x + .5, .02, z), (x + .5, .10, z + .07), (x, .10, z + .07), 'frame')
            m.shade(x - .1, x + .6, 2.28, .3)
        m.tube(1.38, -.10, -.05, 3.2, .058, 'pvc'); m.tube(1.62, -.08, -.05, 3.2, .04, 'pvc'); m.box(.7, 1.38, .52, .60, -.12, -.04, 'pvc'); m.box(1.62, 2.5, .70, .76, -.10, -.04, 'pvc'); m.box(1.30, 1.46, .48, .64, -.17, -.02, 'pvc')
    elif i == 6: m.wall(); m.tube(2.92, -.07, -.05, 3.2, .05, 'pvc'); m.box(0, 3.3, 2.62, 2.635, -.02, 0, 'iron'); m.box(.9, .915, 0, 2.62, -.02, 0, 'iron')
    elif i == 7: window(m, n=3, frame='white'); [m.box(x, x + .02, 2.38, 2.42, -1.0, 0, 'iron') for x in (.7, 2.6)]; m.cloth(.62, 2.7, 1.98, -.82, 6); m.cloth(.7, 2.55, 1.80, -.5, 6)
    elif i == 8:
        m.wall([(.55, 2.75, .10, 2.45, .30, 'room')]); m.sash(.55, 2.75, .10, 2.45, .2, 4, 'wood'); a = np.linspace(0, math.pi / 2, 7); out = [(.05, 0)] + [(.45 - .4 * math.cos(q), -1.15 + .4 - .4 * math.sin(q)) for q in a] + [(2.85 + .4 * math.sin(q), -1.15 + .4 - .4 * math.cos(q)) for q in a] + [(3.25, 0)]
        for z0, z1, o, c in ((0, .14, .05, 'wall2'), (.14, .92, 0, 'wall'), (.36, .42, .03, 'wall2'), (.60, .66, .03, 'wall2'), (.92, 1.0, .04, 'wall2'), (2.72, 2.84, .05, 'wall2')):
            q = [(1.65 + (x - 1.65) * (1 + o * .5), y * (1 + o)) for x, y in out]
            for p0, p1 in zip(q[:-1], q[1:]): m.quad((*p0, z0), (*p1, z0), (*p1, z1), (*p0, z1), c)
            for p0, p1 in zip(q[:-1], q[1:]): m.q.append((np.array([(1.65, 0, z1), (*p0, z1), (*p1, z1)]), c)); m.q.append((np.array([(1.65, 0, z0), (*p1, z0), (*p0, z0)]), c))
    elif i == 9:
        m.wall([(.85, 2.45, .85, 2.35, .16, 'room')])
        for x0, x1 in ((.85, 1.25), (1.25, 1.65), (1.65, 2.05), (2.05, 2.45)):
            m.box(x0 + .01, x1 - .01, .87, 2.33, .06, .09, 'teal')
            for z in np.arange(.95, 2.25, .07): m.quad((x0 + .06, .055, z), (x1 - .06, .055, z), (x1 - .06, .03, z + .045), (x0 + .06, .03, z + .045), 'green')
        m.box(.66, .80, .5, 2.75, -.26, 0, 'wall2'); m.box(2.50, 2.64, .5, 2.75, -.26, 0, 'wall2'); m.shade(.60, 2.70, 2.46, .55, t=.09); m.box(.80, 2.50, .74, .82, -.12, 0, 'wall2'); m.box(0, 3.3, 2.94, 3.0, -.05, 0, 'wall2')
    elif i == 10: m.wall([(.08, 3.22, .22, 2.80, .55, 'room')]); m.sash(.08, 3.22, .22, 2.80, .48, 3, 'fan', .05); m.box(0, 3.3, 0, .16, -.35, 0, 'white'); m.box(.05, 3.25, .16, 1.12, -.30, -.28, 'glass'); m.box(.05, 3.25, 1.10, 1.14, -.31, -.27, 'steel')
    elif i == 11: window(m, .40, 1.90, .75, 2.45, 2, 'white', extra=((2.22, 2.98, .25, 2.75, .55, 'dark'),), out=.12); [m.box(2.22, 2.98, z, z + .035, .0, .05, 'white') for z in np.arange(.3, 2.72, .13)]
    elif i == 12: m.wall([(0, 3.3, .85, 2.45, .16, 'room')]); m.sash(0, 3.3, .85, 2.45, .10, 3, 'fan', .05); m.box(0, 3.3, 2.5, 2.62, -.10, 0, 'white'); m.box(0, 3.3, .70, .80, -.10, 0, 'white')
    elif i == 13:
        m.wall([(0, 3.3, 2.25, 2.85, .10, 'glass')]); [m.box(x, x + .09, 0, 2.2, -.045, 0, 'wall') for x in np.arange(.03, 3.3, .22)]; [m.box(x, x + .05, 2.25, 2.85, .02, .06, 'rust') for x in np.arange(0, 3.31, .55)]
    elif i in (14, 16):
        m.wall([(.12, 3.18, .02, 2.42, 1.7, 'dark')]); goods(m, .12, 3.18, 1.7); m.box(.12, 3.18, 2.22, 2.42, .02, .2, 'shut'); board(m, .05, 3.25, 2.48, 3.04, *(('red', 'white') if i == 14 else ('yellow', 'red')))
        if i == 14: m.box(.3, .7, 0, .5, -.7, -.35, 'orange'); m.box(.75, 1.2, 0, .32, -.75, -.3, 'blue'); m.box(2.4, 2.9, 0, .8, -.6, -.2, 'white')
        else:
            for k in range(10): a, b = .02 + k * .326, .02 + (k + 1) * .326; m.quad((a, -1.35, 2.08), (b, -1.35, 2.08), (b, 0, 2.52), (a, 0, 2.52), 'tarp' if k % 2 else 'white'); m.quad((b, -1.35, 2.07), (a, -1.35, 2.07), (a, 0, 2.51), (b, 0, 2.51), 'cloth1'); m.quad((a, -1.35, 1.92), (b, -1.35, 1.92), (b, -1.35, 2.08), (a, -1.35, 2.08), 'tarp' if k % 2 else 'white')
            for k in range(3):
                m.box(.25 + k * .95, 1.1 + k * .95, 0, .55, -.95, -.35, 'wood')
                for _ in range(26): m.ball((.33 + k * .95 + m.r.uniform(0, .7), -.9 + m.r.uniform(0, .5), .58 + m.r.uniform(0, .06)), .055, ['orange', 'leaf', 'yellow'][k], 3)
    elif i == 15: m.wall([(.12, 3.18, .02, 2.42, .10, 'shut2')]); [m.box(.12, 3.18, z, z + .045, .06, .1, 'shut2') for z in np.arange(.05, 2.4, .085)]; m.box(1.5, 1.8, .1, .16, .03, .1, 'iron'); board(m, .05, 3.25, 2.48, 3.04, 'green', 'white')
    elif i == 17:
        m.wall([(.85, 2.45, .02, 2.45, 2.2, 'dark')]); m.bars(.9, 2.4, .02, 2.40, .10, .10, .02, 'iron', (.5, 1.2, 1.9, 2.4)); m.box(.7, 2.6, 0, .15, -.6, 0, 'conc'); m.box(.75, 2.55, 0, .30, -.3, 0, 'conc'); m.shade(.55, 2.75, 2.55, .9, 'wall2', .1); m.box(2.7, 3.1, 1.1, 1.7, -.09, 0, 'wood'); board(m, .3, 3.0, 2.70, 2.98, 'wood', 'yellow', -.04)
    elif i == 18: m.wall([(.05, 3.25, .02, 2.78, 3.2, 'dark')]); m.box(1.55, 1.85, .02, 2.78, .05, .4, 'conc'); m.box(.25, 1.35, .28, .75, .5, 2.6, 'white'); m.box(.32, 1.28, .75, 1.25, 1.0, 2.4, 'glass'); m.box(.3, 1.3, .12, .3, .45, .6, 'dark'); [m.box(x, x + .18, .55, .66, .48, .5, 'yellow') for x in (.3, 1.1)]; m.box(2.3, 2.55, .3, .85, .4, 1.6, 'red'); m.box(2.25, 2.6, .85, .95, .7, 1.4, 'dark')
    elif i == 19: window(m, z0=1.05, z1=2.3, n=3, out=.4); m.bars(.75, 2.55, 1.05, 2.3, -.03, .11, .016, 'white', (1.35, 1.7, 2.05)); m.box(0, 3.3, 0, .62, -.06, 0, 'conc'); m.plants(.3, 3.0, 0, -.3, 7)
    elif i == 20: window(m, out=0); m.quad((.5, -.95, 2.12), (2.85, -.9, 2.05), (2.8, 0, 2.62), (.52, 0, 2.6), 'tarp'); m.quad((2.85, -.9, 2.04), (.5, -.95, 2.11), (.52, 0, 2.59), (2.8, 0, 2.61), 'tarp'); m.disc(2.98, 1.5, -.35, .30, 'tin', 14); m.box(2.95, 3.0, 1.1, 1.5, -.34, 0, 'iron'); m.box(.1, .13, 0, 3.1, -.03, 0, 'iron')
    elif i == 21:
        m.wall([(.25, 3.05, .12, 2.7, .5, 'room')]); m.box(.12, 3.18, 0, .85, -.95, 0, 'wall'); m.box(.04, 3.26, 2.72, 2.84, -1.05, 0, 'wall2'); m.bars(.14, 3.16, .85, 2.72, -.93, .12, .016, 'white', (.86, 1.4, 1.95, 2.5, 2.71)); m.cloth(.4, 2.9, 2.35, -.55, 6); m.unit(2.2, .95, -.5); m.plants(.3, 1.6, .88, -.8, 4)
    elif i == 22: window(m, .35, 1.45, n=2, extra=((1.85, 2.95, .95, 2.35, .20, 'room'),)); m.sash(1.85, 2.95, .95, 2.35, .11, 2, 'frame'); m.shade(1.68, 3.12, 2.48, .48); m.box(2.05, 2.7, 1.0, 1.42, -.32, .1, 'ac'); [m.box(2.1, 2.65, 1.05 + k * .06, 1.07 + k * .06, -.325, -.32, 'fan') for k in range(6)]
    elif i == 23: m.wall([(.35, 1.2, .05, 2.0, .10, 'blue'), (1.75, 2.75, 1.0, 1.85, .12, 'room')]); m.bars(1.75, 2.75, 1.0, 1.85, .02, .12, .016, 'iron', (1.4,)); m.shade(.2, 2.95, 2.12, .8, 'tin', .03); m.tube(2.95, -.45, 0, .85, .27, 'barrel', 14); m.disc(0, 0, 9, .01, 'barrel'); m.box(1.4, 1.75, 0, .4, -.45, -.1, 'cloth3'); m.box(0, 3.3, 0, .35, -.03, 0, 'conc')
    return m
MODES = ['alb', 'mask', 'open'] + [f's{k}' for k in range(5)]
def shoot(i, size, spp):
    mod = build(i); names = sorted({m for q, m in mod.q}); V, F, K, o = [], [], [], 0
    for q, m in mod.q:
        n = len(q); V.append(q); t = [(0, 1, 2)] + ([(0, 2, 3)] if n == 4 else []); F += [(a + o, b + o, c + o) for a, b, c in t]; K += [names.index(m)] * len(t); o += n
    V = np.concatenate(V); F = np.array(F); out = {}
    for mode in MODES:
        flat = mode in ('alb', 'mask'); s = reset(size, size, 8 if flat else spp); s.view_settings.view_transform = 'Raw'; s.cycles.use_denoising = not flat; s.cycles.max_bounces = 3; s.cycles.diffuse_bounces = 2
        o_ = mesh('mod', V, F, smooth=False); me = o_.data; mats = []
        for n in names:
            m = M(n); c = np.array(hexl(C[n]))
            if flat: e = m.node('ShaderNodeEmission'); e.inputs[0].default_value = (*(c if mode == 'alb' else (float(n in ('wall',)) + .75 * (n == 'wall2'), float(n == 'glass'), float(n in ('glass', 'room', 'dark', 'curtain', 'wood')))), 1); m.nt.links.new(e.outputs[0], m.out.inputs[0])
            else: d = m.node('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (*(np.full(3, .06) if n in ('glass', 'room', 'dark') else np.full(3, .6)), 1); m.nt.links.new(d.outputs[0], m.out.inputs[0])
            me.materials.append(m.m)
        me.polygons.foreach_set('material_index', np.array(K, np.int32))
        for dx in (-1, 0, 1):                                                   # its neighbours, so light and shade run on from bay to bay
            for dz in (-1, 0, 1):
                if dx or dz: q = link(bpy.data.objects.new('n', me)); q.location = (dx * W_, 0, dz * H_)
        w = s.world; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[1].default_value = 0.
        if mode == 'open':
            nt = w.node_tree; tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value = -.05; mr.inputs[2].default_value = .05; mr.inputs[3].default_value = .35; mr.inputs[4].default_value = 1.; nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs[2], mr.inputs[0]); nt.links.new(mr.outputs[0], bg.inputs[1]); bg.inputs[0].default_value = (1, 1, 1, 1)
        elif mode[0] == 's' and mode != 'alb': a = math.radians(PHI[int(mode[1])]); e = math.radians(EL); sun((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)), math.pi, angle=1.6)
        c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = H_; co = link(bpy.data.objects.new('c', c)); co.location = (W_ / 2, -20, H_ / 2); co.rotation_euler = (math.pi / 2, 0, 0); s.camera = co; s.render.pixel_aspect_x = W_ / H_
        s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.image_settings.color_mode = 'RGB'; fn = OUT + f'fac_{i}.exr'; s.render.filepath = fn; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(fn, check_existing=False); im.colorspace_settings.name = 'Non-Color'; a = np.empty(size * size * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(size, size, 4)[..., :3].copy(); bpy.data.images.remove(im)
        if mode == 'open': a = a / (.6 * .675)
        elif not flat: a = a / (.6 * math.cos(math.radians(PHI[int(mode[1])])) * math.cos(math.radians(EL)))
        out[mode] = a
    os.remove(fn); np.savez_compressed(OUT + f'fac_{i}.npz', **out)
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    if sys.argv[1] == 'join':
        from webio import *
        n = np.load(OUT + 'fac_0.npz')['alb'].shape[0]; T = {k: np.zeros((n * 4, n * 6, 3), np.float32) for k in 'amob'}
        for i in range(24):
            d = np.load(OUT + f'fac_{i}.npz'); y, x = divmod(i, 6); S = (slice(y * n, (y + 1) * n), slice(x * n, (x + 1) * n)); g = lambda k, s=1.: np.clip(d[k].mean(-1) * s, 0, 1)
            T['a'][S] = lin2srgb(np.clip(d['alb'], 0, 1)); T['m'][S] = np.clip(d['mask'], 0, 1); T['o'][S] = np.stack([g('open', 1 / 1.25), g('s0', 1 / 1.6), g('s1', 1 / 1.6)], -1) ** .5; T['b'][S] = np.stack([g('s2', 1 / 1.6), g('s3', 1 / 1.6), g('s4', 1 / 1.6)], -1) ** .5
        for k, q in (('a', 80), ('m', 74), ('o', 78), ('b', 78)): img('w_wall_' + k, T[k], q)
        print({k: v for k, v in sizes.items() if 'wall' in k}); lit = srgb2lin(T['a']) * (np.array([.40, .45, .6]) * .9 * (T['o'][..., :1] ** 2 * 1.25) + np.array([1, .62, .32]) * 2.3 * (T['b'][..., 1:2] ** 2 * 1.6)); Image.fromarray((np.clip(lin2srgb(np.clip(lit, 0, 1)), 0, 1)[::-1] * 255).astype(np.uint8)).save(OUT + 'wall.jpg', quality=90)
    else:
        a, b = int(sys.argv[1]), int(sys.argv[2])
        for i in range(a, 24, b): shoot(i, int(sys.argv[3]) if len(sys.argv) > 3 else 256, int(sys.argv[4]) if len(sys.argv) > 4 else 40)
