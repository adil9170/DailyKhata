"""usage: export_scene.py k|c   (kadhai scene / city model) -> packs + light images"""
from webio import *
import sys, cv2
from bakelib import fix_holes
W=sys.argv[1]; BKD=os.environ.get('BKDIR','bake'); Z=np.load(f'{BKD}/{W}.npz'); J=json.load(open(f'{BKD}/{W}.json')); K=Pack(); f32=lambda k:np.nan_to_num(Z[k].astype(np.float32)); out=dict(times=J['times'],base=[J['base0'],J['base1']],light={})
def scale_of(*a): return float(np.round(max(np.percentile(np.maximum(x,0),99.85) for x in a)*1.04,4))
def fix(L):
    lum=L.mean(-1); s=max(np.percentile(L,99.8),1e-4); m=fix_holes(L); return np.where((m**2.2*s).mean(-1,keepdims=True)>lum[...,None]*1.6+.01,m**2.2*s,L)
def pair(name,a,b,q=82,holes=False,mobile=True,own=True):
    """own: each hour gets its own scale, so a dim dawn keeps its precision"""
    if holes: a,b=fix(a),fix(b)
    s=[scale_of(a),scale_of(b)] if own else [scale_of(a,b)]*2; img(name+'_l0',enc_light(a,s[0]),q,mobile); img(name+'_l1',enc_light(b,s[1]),q,mobile); out['light'][name]=s
def vpair(n,ab=None): a,b=ab or (f32(n+'_s0'),f32(n+'_s1')); s=[scale_of(a),scale_of(b)]; return dict(l0=(enc_light(a,s[0]),'u8'),l1=(enc_light(b,s[1]),'u8')),s
if W=='k':
    # only the wall between the oil and the outer curve is ever seen: keep that band, at full precision, and drop the rest of the pan
    r0,r1=192,368; uv=Z['kadhai_uv'].copy(); F=Z['kadhai_idx']; v=uv[:,1]*512; F=F[((v[F]>=r0)&(v[F]<=r1)).all(1)]; uv[:,1]=np.clip((v-r0)/(r1-r0),0,1)
    def band(n): a=f32(n); lit=int(np.argmax(a[r0:r1].mean((1,2))>1e-4))+r0+1; a[:lit]=a[lit]*np.linspace(.45,.8,lit)[:,None,None]; return a[r0:r1]
    K.mesh('kadhai','metal',Z['kadhai_pos'],F,None,normal=(Z['kadhai_nrm'],'nrm'),uv=(uv,'uv')); pair('k_kadhai',band('kadhai_s0'),band('kadhai_s1'),96,mobile=False)
    at,s=vpair('iron'); K.mesh('iron','iron',Z['iron_pos'],Z['iron_idx'],None,normal=(Z['iron_nrm'],'nrm'),**at).update(ls=s)
    K.mesh('loaf','loaf',Z['loaf_pos'],octa_tris(int(round(len(Z['loaf_pos'])**.5))),None,normal=(Z['loaf_nrm'],'nrm'),uv=(Z['loaf_uv'],'uv')); pair('k_loaf',f32('loaf_s0'),f32('loaf_s1'),84,holes=True)
    pair('k_oil',f32('oil_s0'),f32('oil_s1'),82,mobile=False); pair('k_table',f32('table_s0'),f32('table_s1'),84,mobile=False)
    out.update({k:J[k] for k in('zc','kc','oilr','loaf','region','ring')})
else:
    from paths import tr,rd
    def glow(L,cap):
        """soft ceiling that keeps the hue: a hot lamp stays orange instead of clipping to yellow"""
        m=np.maximum(L.max(-1,keepdims=True),1e-6); return L*cap*(1-np.exp(-m/cap))/m
    from finish import unbury
    solid=('blocks','struct','market'); c0=np.cumsum([0]+[len(Z[n+'_pos']) for n in solid]); every=(np.concatenate([Z[n+'_pos'] for n in solid]),np.concatenate([Z[n+'_idx']+c for n,c in zip(solid,c0)]))
    for n in('blocks','struct','market','trees'):
        at,s=vpair(n,unbury(Z[n+'_pos'],Z[n+'_nrm'],Z[n+'_idx'],[f32(n+'_s0'),f32(n+'_s1')],every) if n in solid else None); la=glow(f32(n+'_lamp'),2.4); hot=la.max(1); sl=scale_of(la) if hot.max()>0 else 1.; sl=float(np.round(min(max(np.percentile(la[hot>.001],99.5) if (hot>.001).any() else 1.,.02)*1.1,60.),4)); ex=dict(lamp=(enc_light(la,sl),'u8'))
        if n!='trees': ex['fuv']=(np.c_[np.mod(Z[n+'_uv'],1e9),Z[n+'_k']],'pos')
        K.mesh(n,'city',Z[n+'_pos'],Z[n+'_idx'],None,normal=(Z[n+'_nrm'],'nrm'),color=(lin2srgb(Z[n+'_col']),'u8'),**at,**ex).update(ls=s,lamp=sl)
    a,b=f32('ground_s0'),f32('ground_s1'); pair('c_ground',a,b,84); img('c_ground_alb',lin2srgb(Z['ground_alb']),82); la=glow(f32('ground_lamp'),1.5); sl=float(la.max()*1.01); img('c_lamp',enc_light(la,sl),94,False); out['light']['c_lamp']=sl
    for i,g in enumerate(tr+rd): K.inst(f'path{i}','path',len(g),p=(g.astype(np.float32),'f32'))
    out.update(shop=J['shop'],region=J['region'],lampRect=J['lampRect'])
K.write(W+'.bin',**out); json.dump(sizes,open(f'sizes_set_{W}.json','w')); print(W,'total',round(sum(v for k,v in sizes.items() if '.m.' not in k)/1e3),'KB')
