"""bake/<set>.npz -> web packs (<set>.bin) + light atlases (webp). usage: export_set.py b|p|r"""
from webio import *
from bakelib import fix_holes
import cv2
import sys; W=sys.argv[1]
BKD=os.environ.get('BKDIR','bake'); Z=np.load(f'{BKD}/{W}.npz'); J=json.load(open(f'{BKD}/{W}.json')); K=Pack(); out={'times':J['times'],'base':[J['base0'],J['base1']],'light':{}}
pre={'b':'','p':'','r':''}[W]
def scale_of(*a): return float(np.round(max(np.percentile(np.maximum(x,0),99.85) for x in a)*1.04,4))
def fix(L): 
    lum=L.mean(-1); s=max(np.percentile(L,99.8),1e-4); m=fix_holes(L); return np.where((m**2.2*s).mean(-1,keepdims=True)>lum[...,None]*1.6+.01,m**2.2*s,L)
def lightpair(name,a,b,q=82,holes=True,mobile=True,size=None):
    a,b=[np.nan_to_num(np.asarray(x,np.float32)) for x in (a,b)]
    if holes: a,b=fix(a),fix(b)
    if size: a,b=[cv2.resize(x,size,interpolation=cv2.INTER_AREA) for x in (a,b)]
    s=scale_of(a,b); img(name+'_l0',enc_light(a,s),q,mobile); img(name+'_l1',enc_light(b,s),q,mobile); out['light'][name]=s
def vlight(nm,sel=None):
    a,b=Z[nm+'_s0'].astype(np.float32),Z[nm+'_s1'].astype(np.float32); s=scale_of(a,b); return (enc_light(a,s),'u8'),(enc_light(b,s),'u8'),s
# --- metals: reflected light as seen from the hero camera
for nm in ('plate','bowl'):
    if nm+'_pos' not in Z: continue
    K.mesh(nm,'metal',Z[nm+'_pos'],Z[nm+'_idx'],J['objects'][nm]['matrix'],normal=(Z[nm+'_nrm'],'nrm'),uv=(Z[nm+'_uv'],'uv')); lightpair(W+'_'+nm,Z[nm+'_s0'],Z[nm+'_s1'],86,holes=False,mobile=False)
if 'plate_np' in Z:
    s=out['light'][W+'_plate']; img(W+'_plate_np',enc_light(np.nan_to_num(Z['plate_np'].astype(np.float32)),s),86,False)
# --- breads
br=[k for k in J['objects'] if k.startswith('bread')]
for nm in br:
    o=J['objects'][nm]; m=np.array(o['matrix']); K.mesh(nm,'bread',Z[nm+'_pos'],octa_tris(int(round(len(Z[nm+'_pos'])**.5))),m,normal=(Z[nm+'_nrm'],'nrm'),uv=(Z[nm+'_uv'],'uv')).update(map=f"{o['bread']}{o['seed']}",pose=[round(x,5) for x in o['pose']],scale=o['scale'])
    lightpair(f'{W}_{nm}',Z[nm+'_s0'],Z[nm+'_s1'],82)
# --- chole
g=J['objects']['gravy']; from finish import rest_on_plate,gravy_lip,cover_rice
K.mesh('gravy','gravy',gravy_lip(Z['gravy_pos'].reshape(257,257,3),pack_plate(250))[0].reshape(-1,3) if W=='r' else Z['gravy_pos'],Z['gravy_idx'],g['matrix'],normal=(Z['gravy_nrm'],'nrm'),uv=(Z['gravy_uv'],'uv')).update(map='gravy_'+('r' if W=='r' else 'b')); lightpair(W+'_gravy',Z['gravy_s0'],Z['gravy_s1'],80)
l0,l1,s=vlight('chick'); K.mesh('chick','chick',Z['chick_pos'],Z['chick_idx'],None,normal=(Z['chick_nrm'],'nrm'),uv=(Z['chick_uv'],'uv'),rot=(Z['chick_rot'],'nrm'),l0=l0,l1=l1).update(ls=s)
# --- garnish with vertex colour + light
for nm in ('onion','leaves','ricebase'):
    if nm+'_pos' not in Z: continue
    l0,l1,s=vlight(nm); ex={}
    nr=Z[nm+'_nrm'] if nm+'_nrm' in Z else None
    if nr is None:
        V,F=Z[nm+'_pos'],Z[nm+'_idx']; nr=np.zeros_like(V); T=np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]) if F.shape[1]==4 else F; fn=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); [np.add.at(nr,T[:,i],fn) for i in range(3)]; nr=unit_(nr) if False else nr/np.maximum(np.linalg.norm(nr,axis=1,keepdims=True),1e-9)
    V0=Z[nm+'_pos']
    if nm=='onion': V0,low=rest_on_plate(V0); print('onion:',low,'points laid on the plate')
    if nm=='leaves': ex['piv']=(Z[nm+'_piv'][Z[nm+'_id'].astype(int)],'pos'); ex['pid']=(Z[nm+'_id'],'id')
    K.mesh(nm,'leaf' if nm=='leaves' else 'vert',V0,Z[nm+'_idx'],None,normal=(nr,'nrm'),color=(lin2srgb(Z[nm+'_col']),'u8'),l0=l0,l1=l1,**ex).update(ls=s,mat=nm)
if 'lemon_pos' in Z:
    V,F=Z['lemon_pos'],Z['lemon_idx']; T=np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]) if F.shape[1]==4 else F; nr=np.zeros_like(V); fn=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); [np.add.at(nr,T[:,i],fn) for i in range(3)]; nr/=np.maximum(np.linalg.norm(nr,axis=1,keepdims=True),1e-9)
    K.mesh('lemon','lemon',V,F,J['objects']['lemon']['matrix'],normal=(nr,'nrm'),uv=(Z['lemon_uv'],'uv')); lightpair(W+'_lemon',Z['lemon_s0'],Z['lemon_s1'],84,holes=False,mobile=False)
    if W=='b': img('lemon_alb',lin2srgb(Z['lemon_alb']),84,False)
if W=='r':
    G=rice_grain(7,7); N=grid_normals(G); c=G.mean(1,keepdims=True); N=N*np.sign((N*(G-c)).sum(-1,keepdims=True)+1e-12)
    from rice_fit import fit
    rp,rq,rs_,rc,((a,ga),(b,gb))=cover_rice(Z,[fit(Z,i)[:2] for i in '01']); n=len(rp); s=scale_of(a,b)          # light per grain: a colour, and how it changes over the grain's surface
    K.mesh('grain','grain',G.reshape(-1,3),tube_faces(7,7)[:,::-1],None,normal=(N.reshape(-1,3),'nrm'))
    G2=rice_grain(5,6); N2=grid_normals(G2); N2=N2*np.sign((N2*(G2-G2.mean(1,keepdims=True))).sum(-1,keepdims=True)+1e-12); K.mesh('grainS','grain',G2.reshape(-1,3),tube_faces(5,6)[:,::-1],None,normal=(N2.reshape(-1,3),'nrm'))   # phones
    K.inst('rice','rice',n,ipos=(rp,'pos'),iquat=(rq,'nrm'),iscale=((rs_-.8)/.4,'u8'),icol=(lin2srgb(rc),'u8'),il0=(enc_light(a,s),'u8'),il1=(enc_light(b,s),'u8'),ig0=(ga/4,'nrm'),ig1=(gb/4,'nrm')).update(ls=s)
# --- lettering + counter (large and small lettering are separate files: a screen only ever needs one of them)
for t in 'LS':
    if f'let{t}_pos' not in Z: continue
    V,F=Z[f'let{t}_pos'],Z[f'let{t}_idx']; fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]); nr=np.zeros_like(V); key=np.round(V*4000).astype(np.int64); u,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.ravel()
    fnu=fn/np.maximum(np.linalg.norm(fn,axis=1,keepdims=True),1e-12); acc=np.zeros((len(u),3))
    # crease-aware normals: average only faces within 40 degrees
    order=np.repeat(np.arange(len(F)),3); vi=F.ravel(); pu=inv[vi]; so=np.argsort(pu,kind='stable'); st=np.searchsorted(pu[so],np.arange(len(u)+1))
    for q in range(len(u)):
        ids=so[st[q]:st[q+1]]; fs=order[ids]
        for i in ids:
            m=(fnu[fs]@fnu[order[i]])>.76; nr[vi[i]]=(fn[fs][m]).sum(0)
    nr/=np.maximum(np.linalg.norm(nr,axis=1,keepdims=True),1e-12)
    P=Pack(); P.mesh('let'+t,'letters',V,F,J['objects']['let'+t]['matrix'],normal=(nr,'nrm'),uv=(Z[f'let{t}_uv'],'uv')).update(width=J['objects']['let'+t]['width']); P.write(f'{W}{t}.bin'); lightpair(f'{W}_let{t}',Z[f'let{t}_s0'],Z[f'let{t}_s1'],80,mobile=False)
    lightpair(f'{W}_table{t}',Z[f'table{t}_s0'],Z[f'table{t}_s1'],84,holes=False,mobile=False)
    if f'table{t}_np' in Z: img(f'{W}_table{t}_np',enc_light(np.nan_to_num(Z[f'table{t}_np'].astype(np.float32)),out['light'][f'{W}_table{t}']),84,False)
if W=='p':                                                             # the recorded fall of the five puri
    fr=np.array(json.load(open('data/phys_p.json'))['frames'],np.float32); K.inst('fall','anim',fr.shape[0]*fr.shape[1],pose=(fr.reshape(-1,7),'f32'))['objects']=fr.shape[1]
K.write(W+'.bin',**out); json.dump(sizes,open(f'sizes_set_{W}.json','w')); print(W,'total',round(sum(v for k,v in sizes.items() if '.m.' not in k)/1e3),'KB;','phones',round(sum(v for k,v in sizes.items() if not (k.replace('.webp','.m.webp') in sizes))/1e3),'KB')
