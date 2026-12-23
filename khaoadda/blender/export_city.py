"""usage: export_city.py   bake/c.* -> c.bin and its light images"""
import sys,os; sys.argv=['x']
from pack import *
from paths import tr,rd
import city as C
BKD=os.environ.get('BKDIR','bake'); Z=np.load(f'{BKD}/c.npz'); J=json.load(open(f'{BKD}/c.json')); f32=lambda k:np.nan_to_num(Z[k].astype(np.float32)); K=Pack2(); out=dict(light={}); T=range(3); six=lambda a:np.round(a*63)/63      # light at points: six bits are plenty between two neighbours, and half the size
def scale_of(*a,p=99.85): return float(np.round(max(np.percentile(np.maximum(x,0),p) for x in a)*1.04,4))
def glow(L,cap):
    """soft ceiling that keeps the hue: a hot lamp stays orange instead of clipping to yellow"""
    m=np.maximum(L.max(-1,keepdims=True),1e-6); return L*cap*(1-np.exp(-m/cap))/m
def weld(P,N,Ls):
    """points that touch and look the same way share their light: no seams between panels, half the noise"""
    q=np.round(np.c_[P*2500,N*5]).astype(np.int64); _,i=np.unique(q,axis=0,return_inverse=True); i=i.ravel(); n=np.bincount(i).astype(float); return [np.stack([np.bincount(i,L[:,c])/n for c in range(3)],-1)[i].astype(np.float32) for L in Ls]
from finish import unbury
SOL=('blocks','struct','market'); c0=np.cumsum([0]+[len(Z[n+'_pos']) for n in SOL]); every=(np.concatenate([Z[n+'_pos'] for n in SOL]),np.concatenate([Z[n+'_idx']+c for n,c in zip(SOL,c0)]))
for n in SOL+('folk','rim'):
    P,N,F=Z[n+'_pos'],Z[n+'_nrm'],Z[n+'_idx']; L=[f32(f'{n}_s{i}') for i in T]
    if n in SOL: L=unbury(P,N,F,L,every)
    if n!='folk': L=weld(P,N,L)
    s=[scale_of(a) for a in L]; at={f'l{i}':(six(enc_light(L[i],s[i])),'u8') for i in T}; ex={}
    if n!='rim': la=glow(weld(P,N,[f32(n+'_lamp')])[0],2.4); hot=la.max(1); sl=float(np.round(min(max((np.percentile(la[hot>.001],99.5) if (hot>.001).any() else 1.),.02)*1.1,60.),4)); at['lamp']=(six(enc_light(la,sl)),'u8'); ex['lamp']=sl
    if n in SOL: k=Z[n+'_k']; at['fuv']=(Z[n+'_uv'],'pos'); at['fid']=(np.c_[k[:,0],k[:,1],np.round(k[:,2]*255),np.round(k[:,3]*25)].clip(0,255),'id'); at['color']=(lin2srgb(Z[n+'_col']),'u8')
    K.mesh(n,'city',P,F,None,normal=(N,'nrm'),**at).update(ls=s,**ex)
K.mesh('land','land',Z['land_pos'],Z['land_idx'],None,normal=(Z['land_nrm'],'nrm'),color=(lin2srgb(Z['land_col']),'u8')); K.mesh('tracks','tracks',Z['tracks_pos'],Z['tracks_idx'],None,uv=(Z['tracks_uv'],'pos'))
tn=Z['trees']; near=np.array([C.CLOSE(a[0],a[1]) for a in tn]); V4=4
for lod,(nt,nr) in enumerate(((19,3),(10,2))):
    for k in range(V4):
        V,Co,F=C.tree(k,nt,nr); a=V[F]; fn=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]); N=np.zeros_like(V); [np.add.at(N,F[:,j],fn) for j in range(3)]; N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9); sel=(near if lod==0 else ~near)&(np.arange(len(tn))%V4==k); t=tn[sel]; yaw=(np.flatnonzero(sel)*2.399)%6.283
        e=K.mesh(f'tree{lod}{k}','tree',V,F,None,normal=(N,'nrm'),color=(lin2srgb(Co),'u8')); e['at']=[[round(float(x),3) for x in (q[0],q[1],q[2],y)] for q,y in zip(t,yaw)]; e['sun']=[[round(float(x),2) for x in q[3:7]] for q in t]
def sheet3(name,k,q,mobile=True,size=None):
    m=[f32(f'{k}_s{i}') for i in T]; m=[cv2.resize(a,size,interpolation=cv2.INTER_AREA) for a in m] if size else m; return m
g=sheet3('c_ground','ground',84); s=[scale_of(a) for a in g]; [img(f'c_ground_l{i}',enc_light(a,k),84) for i,(a,k) in enumerate(zip(g,s))]; out['light']['c_ground']=s
# under the slab the counter is black: carry the light at its foot inwards, so nothing dark can bleed past the edge
A=sheet3('c_floor','apron',82); n=A[0].shape[0]; y,x=(np.mgrid[0:n,0:n]+.5)/n*22-11; rr=np.hypot(x,y); hole=rr<C.RAD+.012
def fill(a): lab=cv2.distanceTransformWithLabels(hole.astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)[1]; ids=np.zeros(lab.max()+1,int); ids[lab[~hole]]=np.flatnonzero(~hole.ravel()); return a.reshape(-1,3)[ids[lab]]
sf=1.16; img('c_floor',enc_light(np.concatenate([fill(a) for a in A]),sf),82); out['light']['c_floor']=[sf,3]
la=glow(f32('ground_lamp'),1.5); sl=float(la.max()*1.01); img('c_lamp',enc_light(la,sl),94,False); out['light']['c_lamp']=sl
for i,g in enumerate(tr+rd): K.inst(f'path{i}','path',len(g),p=(g.astype(np.float32),'f32'))
out.update(times=J['times'],base=[J[f'base{i}'] for i in T],shop=J['shop'],kadhai=J['kadhai'],region=J['region'],lampRect=J['lampRect'],apron=J['apron'],slab=J['slab'],rad=J['rad']); K.write('c.bin',**out); print('city',round(sum(v for k,v in sizes.items() if '.m.' not in k)/1e3),'KB; phones',round(sum(v for k,v in sizes.items() if k.replace('.webp','.m.webp') not in sizes or '.m.' in k)/1e3),'KB',sizes)
