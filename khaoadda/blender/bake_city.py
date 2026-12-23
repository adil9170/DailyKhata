"""usage: bake_city.py [quality] -> bake/c.npz + c.json   light of three hours on the street model, and the lamp of one shop"""
import sys,os; Q=float(sys.argv[1]) if len(sys.argv)>1 else 1.; sys.argv=['x']; os.environ.setdefault('BKDIR','bake')
from city_bl import *
from mathutils.bvhtree import BVHTree
from mathutils import Vector
H=(15.8,17.0,18.1); r=lambda a:max(4,int(round(a*Q))); half=lambda a:np.nan_to_num(a).astype(np.float16); reset(64,64,16); bounces(3); mt=mats3(); gp=ground3(mt); obs=build(); N={}; SOL=('blocks','struct','market'); SRC=dict(blocks=C.B_,struct=C.S_,market=C.M_)
for n in SOL+('folk','rim','land'):
    o,(P,Nr,Co,U,K,F)=obs[n]; N[n+'_pos'],N[n+'_nrm'],N[n+'_idx']=P,Nr,F
    if Co is not None: N[n+'_col']=Co
    if K is not None: N[n+'_uv'],N[n+'_k']=U,K
    if n!='land': o.data.vertices.foreach_set('co',((SRC[n].samples() if n in SRC else P)+Nr*.0012).astype(np.float32).ravel()); o.data.update()
V,U,F=C.ribbons(); N['tracks_pos'],N['tracks_uv'],N['tracks_idx']=V,U,F
# trees are lit live; what they need to know is how much sun and sky reaches them
allP=[];allF=[];c=0
for n in SOL: P,F=N[n+'_pos'],N[n+'_idx']; allP.append(P); allF.append(F+c); c+=len(P)
BV=BVHTree.FromPolygons(np.concatenate(allP).tolist(),np.concatenate(allF).tolist()); rs=np.random.RandomState(1)
def seen(p,ds): v=Vector(p); return float(np.mean([BV.ray_cast(v,Vector(d))[0] is None for d in ds]))
u=rs.uniform(size=(40,2)); up=np.stack([np.sqrt(u[:,0])*np.cos(6.283*u[:,1]),np.sqrt(u[:,0])*np.sin(6.283*u[:,1]),np.sqrt(1-u[:,0])],1); lit=[]
for x,y,s in C.trees:
    row=[]
    for h in H: d=day(h)['d']; row.append(np.mean([seen((x+a*.03*s,y+b*.03*s,C.KERB+z*s),[(d+e)/np.linalg.norm(d+e) for e in rs.normal(size=(5,3))*.035]) for a,b,z in((0,0,.12),(1,.4,.10),(-.8,.8,.10),(.2,-1,.09))]))
    lit.append(row+[seen((x,y,C.KERB+.11*s),up)])
N['trees']=np.c_[np.array(C.trees),np.array(lit)]; log('built',{k:len(v) for k,v in N.items() if k.endswith('_pos')},'sun on trees',np.mean(lit,0).round(2))
lime2=lime('gp','#ecdfca',.72,.26); h2=REG=14.; pl=lambda name,x0,y0,s,z:mesh(name,[(x0,y0,z),(x0+s,y0,z),(x0+s,y0+s,z),(x0,y0+s,z)],[(0,1,2,3)],None,[(0,0),(1,0),(1,1),(0,1)],smooth=False)
gl=pl('gl',-7,-7,14,Z0+.0092); gl.data.materials.append(lime2.m); ap=pl('ap',-11,-11,22,.0005); ap.data.materials.append(lime('apm').m)
flat=mesh('flat',[(400,400,0),(402,400,0),(402,402,0),(400,402,0)],[(0,1,2,3)],None,[(0,0),(1,0),(1,1),(0,1)],smooth=False); flat.data.materials.append(mt['stone'].m); gf=mesh('gflat',[(340,340,-.0005),(460,340,-.0005),(460,460,-.0005),(340,460,-.0005)],[(0,1,2,3)],smooth=False); gf.data.materials.append(mt['stone'].m)
meta=dict(times=H,shop={k:np.asarray(v).tolist() for k,v in C.SHOP.items()},kadhai=np.asarray(C.KD).tolist(),region=14.,apron=[-11,-11,22],slab=C.SLAB,rad=C.RAD); land=obs['land'][0]
def ground(on): gl.hide_render=not on; land.hide_render=on; ap.hide_render=on
def dump(): json.dump(meta,open(BK+'c.json','w')); np.savez(BK+'c.npz',**N)
for si,h in enumerate(H):
    rig(h); ground(False); base=bake_vert([flat],4000,'L')[0].mean(0); meta[f'base{si}']=base.tolist(); log('hour',h,'open counter',base.round(3))
    for n in SOL+('folk','rim'): N[f'{n}_s{si}']=half(bake_vert([obs[n][0]],r(128 if n!='rim' else 200),'L')[0]); log('  ',n)
    N[f'apron_s{si}']=half(bake_tex(ap,1024,1024,r(36),'L')/base); log('   apron')
    ground(True); N[f'ground_s{si}']=half(bake_tex(gl,1536,1536,r(36),'L')/base); log('   ground'); dump()
for o in [o for o in S().objects if o.type=='LIGHT']: bpy.data.objects.remove(o)
w=S().world; w.use_nodes=True; w.node_tree.nodes.clear(); ground(False); s=C.SHOP; p=s['c']
from world import area
area((p[0],p[1],s['h']*.90+Z0),(p[0]+s['out'][0]*.06,p[1]+s['out'][1]*.06,Z0),s['w']*.7,1.,hexl('#ffb869'),s['w']*.5)
for n in SOL+('folk',): N[n+'_lamp']=half(bake_vert([obs[n][0]],r(160),'L')[0]); log('   lamp',n)
ground(True); hh=1.5; g2=pl('g2',p[0]-hh,p[1]-hh,2*hh,Z0+.0094); g2.data.materials.append(lime2.m); N['ground_lamp']=half(bake_tex(g2,512,512,r(128),'L')); meta['lampRect']=[float(p[0]-hh),float(p[1]-hh),2*hh]; dump(); log('saved c')
