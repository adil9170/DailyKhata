"""usage: bake_city.py [quality] -> bake/c.npz + c.json"""
import sys
Q=float(sys.argv[1]) if len(sys.argv)>1 else 1.; sys.argv=['x']
from bakelib import *
from city_bl import *
r=lambda a:max(8,int(round(a*Q))); H=(17.0,18.2); N={}; reset(64,64,16); tb=counter(60); obs=build(); ONLY=[q for q in os.environ.get('ONLY','').split(',') if q]; want=lambda n:not ONLY or n in ONLY
for n in('blocks','struct','market','trees'):
    o,(P,Nr,Co,U,K,F)=obs[n]; N[n+'_pos'],N[n+'_col'],N[n+'_idx']=P,Co,F
    if Nr is not None: N[n+'_nrm'],N[n+'_uv'],N[n+'_k']=Nr,U,K
    else: N[n+'_nrm']=get_mesh(o)[1]
    # sample a hair away from the surface, and just inside each panel, so contact edges stay clean
    src={'blocks':C.B_,'struct':C.S_,'market':C.M_}.get(n); o.data.vertices.foreach_set('co',((P if src is None else src.samples())+N[n+'_nrm']*.0012).astype(np.float32).ravel()); o.data.update()
gr,al=obs['ground']; N['ground_alb']=al; log('built',{k:len(v) for k,v in N.items() if k.endswith('_pos')})
S().cycles.diffuse_bounces=3
flat=mesh('flat',[(400,400,0),(402,400,0),(402,402,0),(400,402,0)],[(0,1,2,3)],None,[(0,0),(1,0),(1,1),(0,1)],smooth=False); flat.data.materials.append(plaster('fl','#f1e4d0',.8).m); gf=mesh('gflat',[(340,340,-.0005),(460,340,-.0005),(460,460,-.0005),(340,460,-.0005)],[(0,1,2,3)],smooth=False); gf.data.materials.append(flat.data.materials[0])
meta=dict(times=H,shop={k:(np.asarray(v).tolist()) for k,v in C.SHOP.items()},region=REG)
for si,h in enumerate(H if not os.environ.get('ONE') else H[:1]):
    rig(h); base=bake_tex(flat,16,16,400,'L').mean((0,1)); meta[f'base{si}']=base.tolist(); log('state',si,'open-counter light',base.round(3))
    for n in('blocks','struct','market','trees'):
        if want(n): N[f'{n}_s{si}']=bake_vert([obs[n][0]],r(128),'L')[0].astype(np.float16); log('  ',n)
    if want('ground'): N[f'ground_s{si}']=(bake_tex(gr,1536,1536,r(30),'L')/base).astype(np.float16); log('   ground')
# the shop lamp on its own, so the site can turn it up as the sky dims
for o in [o for o in S().objects if o.type=='LIGHT']: bpy.data.objects.remove(o)
world((0,0,0),(0,0,0),0.); lamp(1.); c=np.array(C.SHOP['c'])
for n in('blocks','struct','market','trees'):
    if want(n): N[n+'_lamp']=bake_vert([obs[n][0]],r(160),'L')[0].astype(np.float16); log('   lamp',n)
if want('ground'):
    h=1.5; o=mesh('gl',[(c[0]-h,c[1]-h,.0016),(c[0]+h,c[1]-h,.0016),(c[0]+h,c[1]+h,.0016),(c[0]-h,c[1]+h,.0016)],[(0,1,2,3)],None,[(0,0),(1,0),(1,1),(0,1)],smooth=False); o.data.materials.append(plaster('gl','#f1e4d0',.8).m); N['ground_lamp']=bake_tex(o,512,512,r(128),'L').astype(np.float16); meta['lampRect']=[float(c[0]-h),float(c[1]-h),2*h]; log('   lamp ground')
if ONLY: old=dict(np.load(BK+'c.npz')); old.update(N); N=old
json.dump(meta,open(BK+'c.json','w')); np.savez(BK+'c.npz',**N); log('saved c')
