"""usage: bake_opening.py [quality] -> bake/k.npz + k.json   (kadhai, oil, first bhatura; second build). ONLY=iron bakes stand and handles alone and puts them into the file that is there"""
import sys,os; os.environ.setdefault('BKDIR','bake'); Q=float(sys.argv[1]) if len(sys.argv)>1 else 1.; sys.argv=['x']
from kit import *
import opening as hero2
from pan import iron,handle,KAD,STD,ZC,KC,KR,OILR,flame
from hero_const import SEED2,SOFT2,YAW2
hero2.YAW=YAW2; LS,LZ,LP=hero2.LS,hero2.LZ,hero2.LP; r=lambda a:max(4,int(round(a*Q))); HH=(6.0,6.8); N={}; REGK=16.
reset(64,64,16); bounces(8); mt=mats3(); meta=dict(times=HH,zc=ZC,kc=KC,oilr=OILR,region=REGK,loaf=dict(scale=[LS,LS,LS*LZ],pos=LP)); half=lambda a:np.nan_to_num(a).astype(np.float16)
g=ground3(mt); g.location.z=ZC; ir=iron()
def lathe_uv(ob,prof,n):
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(prof,axis=0),axis=1))]; s/=s[-1]; U,V=np.meshgrid(np.linspace(0,1,n),s,indexing='ij'); uv=np.stack([U,V],-1).reshape(-1,2); l=ob.data.uv_layers.new(name='uv'); idx=np.empty(len(ob.data.loops),np.int32); ob.data.loops.foreach_get('vertex_index',idx); l.data.foreach_set('uv',uv[idx].astype(np.float32).ravel()); return uv.reshape(n,len(prof),2)
k=add_lathe('kadhai',KAD,ir,257); k.data.flip_normals(); k.location=(*KC,0); uv=lathe_uv(k,KAD,257); P=lathe(KAD,257); G=-grid_normals(P)
# the visible wall, at full roundness: 257 steps round, every second row of the profile
a,b_=slice(None),slice(None,None,2); N['kadhai_pos'],N['kadhai_uv'],N['kadhai_nrm']=P[a,b_].reshape(-1,3),uv[a,b_].reshape(-1,2),G[a,b_].reshape(-1,3); N['kadhai_idx']=tube_faces(*P[a,b_].shape[:2])[:,::-1]; N['kad_prof']=np.array(KAD)
V=[];F=[];c0=0
for a_ in (math.radians(14),math.radians(194)): Gh,f=handle(a_,ir,'h'); V.append(Gh.reshape(-1,3)); F.append(f+c0); hs=Gh.shape[:2]; c0+=hs[0]*hs[1]
Ps=lathe(STD,129); V.append(Ps.reshape(-1,3)); F.append(tube_faces(129,len(STD))+c0); V,F=np.concatenate(V),np.concatenate(F)
hn=hs[0]*hs[1]
for a0,a1,kd in ((0,hn,'h'),(hn,2*hn,'h'),(2*hn,len(V),'s')):
    m=(F>=a0).all(1)&(F<a1).all(1); f=F[m]; n=np.cross(V[f[:,2]]-V[f[:,0]],V[f[:,3]]-V[f[:,1]]); c=V[f].mean(1)
    if kd=='h': cen=np.repeat(V[a0:a1].reshape(*hs,3)[:,:-1].mean(1),hs[1],0); ref=cen[f-a0].mean(1)
    else: ref=np.c_[c[:,:2]/np.hypot(*c[:,:2].T)[:,None]*2.41,c[:,2]*0-1.0]
    if (n*(c-ref)).sum()<0: F[m]=f[:,::-1]
ip=mesh('iron',V,F); ip.location=(*KC,0); ip.data.materials.append(ir.m); N['iron_pos'],N['iron_idx']=V,F; N['iron_nrm']=get_mesh(ip)[1]
nb=1025; b=hero2.loaf(nb); lo=mesh('loaf',b['P'],grid_faces(nb),{'col':b['col'],'rough':b['rough']},octa_uv(nb)); lo.data.materials.append(mt['bread'].m); lo.scale=(LS,LS,LS*LZ); lo.location=LP; N['loaf_pos']=b['P'][::4,::4]; N['loaf_nrm']=b['N'][::4,::4]
Pw=b['P'].reshape(-1,3)*meta['loaf']['scale']+np.array(LP); nr=np.abs(Pw[:,2])<.012; an=np.arctan2(Pw[nr,1],Pw[nr,0]); ra=np.hypot(*Pw[nr,:2].T); nbn=128; bins=np.linspace(-np.pi,np.pi,nbn+1); ring=np.array([ra[(an>=x0)&(an<x1)].max() if ((an>=x0)&(an<x1)).any() else np.nan for x0,x1 in zip(bins[:-1],bins[1:])]); ring=np.where(np.isnan(ring),np.nanmean(ring),ring); meta['ring']=[round(float(x),4) for x in (np.roll(ring,1)+ring*2+np.roll(ring,-1))/4]
gr=np.linspace(-1,1,161); u,v=np.meshgrid(gr,gr); mm=np.maximum(abs(u),abs(v)); l=np.hypot(u,v)+1e-9; X,Y=u*mm/l*OILR,v*mm/l*OILR; m=M('oil'); m.set(Base_Color=tuple(hexl('#b8691c')),Roughness=.08,Specular_IOR_Level=.5); oil=mesh('oil',np.stack([X,Y,X*0],-1),grid_faces(161),None,np.stack([X/OILR*.5+.5,Y/OILR*.5+.5],-1)); oil.data.materials.append(m.m); oil.location=(*KC,0)
rg=mesh('region',[(KC[0]-REGK/2,KC[1]-REGK/2,ZC+.0006),(KC[0]+REGK/2,KC[1]-REGK/2,ZC+.0006),(KC[0]+REGK/2,KC[1]+REGK/2,ZC+.0006),(KC[0]-REGK/2,KC[1]+REGK/2,ZC+.0006)],[(0,1,2,3)],None,[(0,0),(1,0),(1,1),(0,1)],smooth=False); rg.data.materials.append(lime('rg').m)
flat=mesh('flat',[(400,400,0),(402,400,0),(402,402,0),(400,402,0)],[(0,1,2,3)],smooth=False); flat.data.materials.append(mt['stone'].m); gf=mesh('gflat',[(340,340,-.0005),(460,340,-.0005),(460,460,-.0005),(340,460,-.0005)],[(0,1,2,3)],smooth=False); gf.data.materials.append(mt['stone'].m)
cam((1.6,-9.6,8.4),(.1,-.7,-.1),42); meta['eye']=[1.6,-9.6,8.4]; log('built k','waterline',min(meta['ring']),max(meta['ring']))
for si,h in enumerate(HH):
    rig(h); base=bake_vert([flat],3000)[0].mean(0); meta[f'base{si}']=base.tolist(); flame(); t=f'_s{si}'; log('hour',h,'open counter',base.round(3))
    if os.environ.get('ONLY')=='iron': N['iron'+t]=half(bake_vert([ip],r(240),'C')[0]); log('  iron'); continue
    N['loaf'+t]=half(bake_tex(lo,1024,1024,r(40),'L')); log('  loaf'); N['kadhai'+t]=half(bake_tex(k,1536,512,r(64),'C')); log('  kadhai'); N['iron'+t]=half(bake_vert([ip],r(240),'C')[0]); N['oil'+t]=half(bake_tex(oil,768,768,r(48),'L')); log('  oil'); N['table'+t]=half(bake_tex(rg,768,768,r(64),'L')/base); log('  table')
if os.environ.get('ONLY'): old=dict(np.load(BK+'k.npz')); old.update({k:v for k,v in N.items() if k.startswith(os.environ['ONLY'])}); N=old
else: json.dump(meta,open(BK+'k.json','w'))
np.savez(BK+'k.npz',**N); log('saved k')
