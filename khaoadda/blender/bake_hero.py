"""usage: bake_hero.py [quality] -> bake/k.npz + k.json   (kadhai, oil, first bhatura)"""
import sys
Q=float(sys.argv[1]) if len(sys.argv)>1 else 1.; sys.argv=['x']
from hero import *
r=lambda a:max(8,int(round(a*Q))); HH=(6.0,6.8); N={}; reset(64,64,16); o=build(1025); REGK=16.
ONLY=[q for q in os.environ.get('ONLY','').split(',') if q]; want=lambda n:not ONLY or n in ONLY
meta=dict(times=HH,zc=ZC,kc=KC,oilr=OILR,loaf=dict(scale=[LS,LS,LS*LZ],pos=LP,soft=SOFT,yaw=YAW),region=REGK)
def lathe_uv(ob,prof,n):
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(prof,axis=0),axis=1))]; s/=s[-1]; U,V=np.meshgrid(np.linspace(0,1,n),s,indexing='ij'); uv=np.stack([U,V],-1).reshape(-1,2); l=ob.data.uv_layers.new(name='uv'); idx=np.empty(len(ob.data.loops),np.int32); ob.data.loops.foreach_get('vertex_index',idx); l.data.foreach_set('uv',uv[idx].astype(np.float32).ravel()); return uv.reshape(n,len(prof),2)
uv=lathe_uv(o['kadhai'],KAD,257); P=lathe(KAD,257); G=-grid_normals(P); a,b_=slice(None,None,2),slice(None,None,3); N['kadhai_pos'],N['kadhai_uv'],N['kadhai_nrm']=P[a,b_].reshape(-1,3),uv[a,b_].reshape(-1,2),G[a,b_].reshape(-1,3); N['kadhai_idx']=tube_faces(*P[a,b_].shape[:2])[:,::-1]
b=o['b']; st=8; q=b['P'][::st,::st]; N['loaf_pos'],N['loaf_nrm'],N['loaf_uv'],N['loaf_idx']=q.reshape(-1,3),b['N'][::st,::st].reshape(-1,3),octa_uv(q.shape[0]).reshape(-1,2),grid_faces(q.shape[0])
# small iron parts: one vertex-lit mesh
V=[];F=[];c0=0
for q,G,f in o['handles']: V.append(G.reshape(-1,3)); F.append(f+c0); c0+=G.shape[0]*G.shape[1]
Ps=lathe(STD,97); V.append(Ps.reshape(-1,3)); F.append(tube_faces(97,len(STD))+c0)
for q,_,_ in o['handles']: bpy.data.objects.remove(q)
bpy.data.objects.remove(o['stand']); V,F=np.concatenate(V),np.concatenate(F)
# outside must face out: check against each part's own centre line
parts=[(0,41*15,'h'),(41*15,2*41*15,'h'),(2*41*15,len(V),'s')]
for a0,a1,k in parts:
    m=(F>=a0).all(1)&(F<a1).all(1); f=F[m]; n=np.cross(V[f[:,2]]-V[f[:,0]],V[f[:,3]]-V[f[:,1]]); c=V[f].mean(1)
    if k=='h': cen=np.repeat(V[a0:a1].reshape(41,15,3)[:,:14].mean(1),15,0); ref=cen[f-a0].mean(1)
    else: ref=np.c_[c[:,:2]/np.hypot(*c[:,:2].T)[:,None]*2.41,c[:,2]*0-1.0]
    if (n*(c-ref)).sum()<0: F[m]=f[:,::-1]
ip=mesh('iron',V,F); ip.location=(*KC,0); ip.data.materials.append(o['kadhai'].data.materials[0]); N['iron_pos'],N['iron_idx']=V,F; N['iron_nrm']=get_mesh(ip)[1]
# waterline of the loaf, for the ring of bubbles
Pw=b['P'].reshape(-1,3)*meta['loaf']['scale']+np.array(LP); nr=np.abs(Pw[:,2])<.02; an=np.arctan2(Pw[nr,1],Pw[nr,0]); ra=np.hypot(*Pw[nr,:2].T); bins=np.linspace(-np.pi,np.pi,65); ring=[float(ra[(an>=x0)&(an<x1)].max()) if ((an>=x0)&(an<x1)).any() else None for x0,x1 in zip(bins[:-1],bins[1:])]; meta['ring']=[round(x if x else np.nanmean([y for y in ring if y]),4) for x in ring]
c=counter(60); c.location.z=ZC; cam(*HCAM,42); log('built',{k:len(v) for k,v in N.items() if k.endswith('_pos')},'waterline',min(meta['ring']),max(meta['ring']))
rg=mesh('region',[(KC[0]-REGK/2,KC[1]-REGK/2,ZC+.0006),(KC[0]+REGK/2,KC[1]-REGK/2,ZC+.0006),(KC[0]+REGK/2,KC[1]+REGK/2,ZC+.0006),(KC[0]-REGK/2,KC[1]+REGK/2,ZC+.0006)],[(0,1,2,3)],None,[(0,0),(1,0),(1,1),(0,1)],smooth=False); rg.data.materials.append(plaster('rg','#f1e4d0',.8).m)
flat=mesh('flat',[(400,400,0),(402,400,0),(402,402,0),(400,402,0)],[(0,1,2,3)],None,[(0,0),(1,0),(1,1),(0,1)],smooth=False); flat.data.materials.append(rg.data.materials[0]); gf=mesh('gflat',[(340,340,-.0005),(460,340,-.0005),(460,460,-.0005),(340,460,-.0005)],[(0,1,2,3)],smooth=False); gf.data.materials.append(rg.data.materials[0])
for si,h in enumerate(HH):
    rig(h); base=bake_tex(flat,16,16,400,'L').mean((0,1)); meta[f'base{si}']=base.tolist(); flame(); s=f'_s{si}'; log('state',si,'open-counter light',base.round(3))
    if want('loaf'): N['loaf'+s]=bake_tex(o['loaf'],1024,1024,r(28),'L').astype(np.float16); log('   loaf')
    if want('kadhai'): N['kadhai'+s]=bake_tex(o['kadhai'],1024,512,r(56),'C').astype(np.float16); log('   kadhai')
    if want('iron'): N['iron'+s]=bake_vert([ip],r(200),'C')[0].astype(np.float16); log('   iron')
    if want('oil'): N['oil'+s]=bake_tex(o['oil'],768,768,r(36),'L').astype(np.float16); log('   oil')
    if want('table'): N['table'+s]=(bake_tex(rg,640,640,r(64),'L')/base).astype(np.float16); log('   table')
if ONLY: old=dict(np.load(BK+'k.npz')); old.update(N); N=old
json.dump(meta,open(BK+'k.json','w')); np.savez(BK+'k.npz',**N); log('saved k')
