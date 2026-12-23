"""How much light open counter receives at every hour of the day -> bake/day.json"""
import sys, os; os.environ.setdefault('BKDIR', 'bake'); sys.argv = ['x']
from kit import *
HRS = [6.0, 6.4, 6.8, 7.0, 7.5, 8.1, 8.65, 9.2, 10.3, 10.9, 12.0, 12.9, 13.3, 14.6, 15.5, 16.4, 17.0, 17.6, 18.2]
reset(64, 64, 16); bounces(6); mt = mats3(); ground3(mt); S().cycles.use_light_tree = False
def patch(name, x0, x1, z): o = mesh(name, [(x0, x0, z), (x1, x0, z), (x1, x1, z), (x0, x1, z)], [(0, 1, 2, 3)], smooth=False); o.data.materials.append(mt['stone'].m); return o
flat = patch('flat', 400, 402, 0); patch('around', 340, 460, -.0005)                 # far from everything, so nothing stands in its light
base = []
for h in HRS: rig(h); base.append(bake_vert([flat], 1500)[0].mean(0).round(5).tolist()); log(h, base[-1])
json.dump(dict(hours=HRS, base=base), open(BK + 'day.json', 'w'))
