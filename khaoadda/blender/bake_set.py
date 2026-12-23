"""usage: bake_set.py b|p|r part [quality] -> bake/<set>_<part>.npz + .json.   parts: food, bread, metal, name, floor, rice, open (several joined by commas)
open: the counter with nothing on it but the dish. Its sheets say what the dish alone takes from the light; walls and letters add their shadows live"""
import sys,os
W=sys.argv[1]; PART=sys.argv[2].split(','); Q=float(sys.argv[3]) if len(sys.argv)>3 else 1.; sys.argv=['x']; os.environ.setdefault('BKDIR','bake'); SIZES=os.environ.get('SIZES','LS')
from kit import *
r=lambda a:max(4,int(round(a*Q))); STEPS={'b':(7.5,8.1,8.65,9.2),'p':(10.3,10.9,11.45,12.0),'r':(12.9,13.1,13.3,13.95,14.6,15.5,16.4)}[W]; HRS=HOUR[W]; REG={'b':(-3.6,5.6),'p':(-2.6,6.4),'r':(-3.7,4.6)}[W]; Y0={'b':-2.7,'p':-3.1,'r':-2.7}[W]; X1=XEND-.55-PLACE[W]
reset(64,64,16); mt=mats3(); mt['rice'].set(Subsurface_Weight=0.); N={}; meta=dict(set=W,hours=HRS,steps=STEPS,region=[REG[0],Y0,REG[1],LEDGE['y']],objects={}); has=lambda *a:any(q in PART for q in a); C=S().cycles
def deep(d): C.diffuse_bounces=d; C.max_bounces=max(12,d+6)
deep(8); obj=lambda name,o,**k:meta['objects'].__setitem__(name,dict(matrix=[list(x) for x in o.matrix_world],**k)); half=lambda a:np.nan_to_num(a).astype(np.float16)
def sheet(name,like):
    """same surface, colour from the garnish sheet"""
    m=like.m.copy(); t=m.node_tree; i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(B+'../public/a/garnish_alb.webp',check_existing=True); b=[n for n in t.nodes if n.type=='BSDF_PRINCIPLED'][0]; t.links.new(i.outputs[0],b.inputs['Base Color']); m.name=name; return m
# ---------------------------------------------------------------- metal
P_=PLTR if W=='r' else np.array(PLT); mp=plain_spun('plateB','#8a5c40','#a97953',.36,.085,.140,'#dcae80'); mb=plain_spun('bowlB','#c4bfb8','#d6d1ca',.20,.30,.38,'#efece6'); pl,info=turned('plate',P_,mp); obj('plate',pl); [N.__setitem__('plate_'+k,v) for k,v in info.items()]
if W in 'bp': bo,info=turned('bowl',np.array(KAT),mb); bo.location=BOWL2[W]; bpy.context.view_layer.update(); obj('bowl',bo); [N.__setitem__('bowl_'+k,v) for k,v in info.items()]
# ---------------------------------------------------------------- food
BR=[]; food=[]
if W in 'bp':
    n=769 if W=='b' else 481; st=3
    for i,_ in enumerate(POSE[W]):
        b,(s,q)=pressed(W,i,n); o=mesh(f'bread{i}',b['P'],grid_faces(n),{'col':b['col'],'rough':b['rough']},octa_uv(n)); o.data.materials.append(mt['bread'].m); outward(o,lambda c:c); o.scale=(s[2],)*3; o.rotation_mode='QUATERNION'; o.location=q[:3]; o.rotation_quaternion=q[3:]; bpy.context.view_layer.update(); BR.append(o); obj(f'bread{i}',o,map=f'{s[0]}{s[1]}',scale=s[2],pose=q); N[f'bread{i}_pos']=b['P'][::st,::st]
    off=np.array(BOWL2[W])+[0,0,.345]; R=.565*.985; p,ra=F2.pack(92,(.064,.078),.565,.30,3); p=F2.settle(p,ra,-.066); ng=801; X,Y=F2.disc_grid(ng,R); g=F2.gravy(X,Y,p,ra,-.066,3,edge=R-np.hypot(X,Y),n=2*R/ng); G=g['P']+off; lev=-.066; seed=3; ghz=height_of(g['P'])
    gv=mesh('gravy',G,grid_faces(ng),{'col':g['col'],'rough':g['rough']},octa_uv(ng)); N['gravy_pos']=G[::4,::4]; obj('gravy',gv,map='gravy_b',cols=201)
    top=max([c[2]+rad for c,rad in zip(p,ra) if np.hypot(c[0],c[1])<.16] or [lev]); spots=[(4,.135,3,off+[0,0,top-.012])]
    (o_,y_,R_,dx_,ln_),lm=SIDE[W]['onion'],SIDE[W]['lemon']; a,b=onion_web(o_,y_,R_,dx_,lean=ln_),lemon_web(*lm); V,U,F=merge(a); V2,U2,F2_=merge(b,np.concatenate([q[0].reshape(-1,3) for q in b]).mean(0)); F=np.concatenate([F,F2_+len(V)]); V,U=np.concatenate([V,V2]),np.concatenate([U,U2]); k=sum(tube_faces(*q[0].shape[:2]).shape[0] for q in a); ga=mesh('garnish',V,F,None,U); ga.data.materials.append(sheet('onionT',mt['onion'])); ga.data.materials.append(sheet('lemonT',mt['lemon'])); ga.data.polygons.foreach_set('material_index',(np.arange(len(F))>=k).astype(np.int32)); obj('garnish',ga); N['garnish_pos'],N['garnish_uv'],N['garnish_idx']=V,U,F; N['garnish_nrm']=get_mesh(ga)[1]; meta['lemonFrom']=int(sum(q[0].shape[0]*q[0].shape[1] for q in a)); food.append(ga)
else:
    off=np.zeros(3); p,ra,lev=F2.plate_chole(); g=F2.plate_gravy(900,p,ra,lev); seed=5; a,b=g['P'].shape[:2]; F=grid_faces(a,b); keep=g['inside'].ravel()[F].all(1); u,v=np.meshgrid(np.linspace(0,1,b),np.linspace(0,1,a)); gv=mesh('gravy',g['P'],F[keep],{'col':g['col'],'rough':g['rough']},np.stack([u,v],-1)); s0=np.arange(0,a,5); s1=np.arange(0,b,5)
    s0=np.unique(np.r_[s0,a-1]); s1=np.unique(np.r_[s1,b-1]); N['gravy_pos']=g['P'][np.ix_(s0,s1)]; N['gravy_in']=g['inside'][np.ix_(s0,s1)]; N['gravy_u'],N['gravy_v']=s1/(b-1),s0/(a-1); obj('gravy',gv,map='gravy_r'); m=g['inside']; ghz=height_of(g['P'][m][None])
    pos,Rm,sc,soak,rnd=F2.rice_grains(11000); ok=seen(pos,Rm,sc)
    def grains(name,k,nt,nc): Gr=F2.grain(nt,nc).reshape(-1,3); V=np.einsum('nij,kj->nki',Rm[k],Gr)*sc[k][:,None,None]+pos[k][:,None]; f=tube_faces(nt,nc); F=(f[None]+np.arange(k.sum())[:,None,None]*len(Gr)).reshape(-1,4); o=mesh(name,V.reshape(-1,3),F,{'col':np.repeat(F2.rice_colour(rnd[k],soak[k])[:,None],len(Gr),1)}); o.data.materials.append(mt['rice'].m); return o
    rc=grains('rice',ok,7,6); rh=grains('ricehid',~ok,7,5); N['rice_pos'],N['rice_quat'],N['rice_scale'],N['rice_col']=pos[ok],quats(Rm[ok]),sc[ok],F2.rice_colour(rnd[ok],soak[ok]); meta['grain']=[7,6]
    X,Y=np.meshgrid(np.linspace(-1.3,.2,101),np.linspace(-1.3,1.3,171)); Z=F2.rice_h(X,Y)-.009; f=grid_faces(171,101); f=f[(np.hypot(X,Y).ravel()[f]<1.24).all(1)]; rb=mesh('ricebase',np.stack([X,Y,Z],-1),f,{'col':np.tile(hexl('#fffaf0'),(X.size,1))}); rb.data.materials.append(mt['rice'].m); N['ricebase_pos'],N['ricebase_idx']=np.stack([X,Y,Z],-1).reshape(-1,3),f; food+=[rc,rh,rb]
    def top(x,y):
        h=float(F2.rice_h(x,y))
        for c,q in zip(p,ra):
            d=(x-c[0])**2+(y-c[1])**2
            if d<q**2: h=max(h,c[2]+np.sqrt(q**2-d))
        return max(h,.11 if x>F2.redge(y) else 0)
    spots=[(20+k,s,m_,np.array([x,y,top(x,y)-.006])) for k,(x,y,s,m_) in enumerate(((-.50,.34,.125,3),(.50,.30,.135,3),(-.70,-.36,.085,2),(-.22,-.02,.075,1),(-.86,.16,.070,1),(-.30,.78,.080,2),(.62,-.46,.085,2),(.18,-.66,.070,1),(-.50,-.70,.065,1)))]
gv.data.materials.append(mt['gravy'].m); outward(gv,lambda c:np.array([0,0,1.])[None]); V,F,L,ST,CO=peas_web(p,ra,lev,seed,off,ghz); pe=mesh('chick',V,F,{'col':CO}); pe.data.materials.append(mt['chana'].m); cen=np.repeat(L[:,1:4],289,0); outward(pe,lambda c:c-cen[::1].reshape(-1,289,3)[:,0].repeat(256,0)); N['chick_list'],N['chick_stain']=L,ST
V,CO,U,F,I=leaves_web(spots)
if W=='r':
    # what is sprinkled on rice lies on top of the grains, it does not sink into them
    from lay import Top,seat; Gr=F2.grain(14,7).reshape(-1,3); tm=Top((np.einsum('nij,kj->nki',Rm[ok],Gr)*sc[ok][:,None,None]+pos[ok][:,None]).reshape(-1,3))
    for k,(sd,size,m_,o_) in enumerate(spots):
        if o_[0]>F2.redge(o_[1]): continue
        R_,at_=seat([V[I==k]-o_],o_[0],o_[1],size,lambda x,y:float(F2.rice_h(x,y)),tm); V[I==k]=(V[I==k]-o_)@R_.T+at_; print('   sprig',k,'moved up by',round(float(at_[2]-o_[2]),3)); spots[k]=(sd,size,m_,at_)
lv=mesh('leaves',V,F,{'col':CO}); lv.data.materials.append(mt['leaf'].m); N['leaves_pos'],N['leaves_col'],N['leaves_uv'],N['leaves_idx'],N['leaves_id']=V,CO,U,F,I; N['leaves_piv']=np.array([q[3]+[0,0,.02] for q in spots]); N['leaves_nrm']=get_mesh(lv)[1]; food+=[gv,pe,lv]
# ---------------------------------------------------------------- the set
ground3(mt); led=[]
def strip(x0,x1,cap,name,uv=False):
    nx=max(2,int((x1-x0)/.25)) if not uv else 160; Pm,q=ledge_mesh(x0,x1,nx); Pm=Pm if cap else Pm[:nx]; s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]; s/=s[-1]; U,V=np.meshgrid(np.linspace(0,1,len(Pm)),s,indexing='ij'); o=mesh(name,Pm,tube_faces(*Pm.shape[:2])[:,::-1],None,np.stack([U,V],-1)); o.data.materials.append(lime('stone_'+name).m); outward(o,lambda c:np.stack([c[:,0]*0,c[:,1]*0-1,c[:,2]*0+1],1) if not cap else c-np.array([x1,LEDGE['y']+LEDGE['d']/2,.2])); Bk=Pm[:nx].copy(); Bk[...,1]=2*(LEDGE['y']+LEDGE['d']/2)-Bk[...,1]; b=mesh(name+'b',Bk,tube_faces(*Bk.shape[:2])); b.data.materials.append(mt['stone'].m); return o,b,q,s
OPEN='open' in PART
if not OPEN: xr=min(REG[1],X1); a=strip(-30,REG[0],False,'ledA'); b=strip(REG[0],xr,False,'ledR',True); c=strip(xr,X1,True,'ledB') if X1-xr>1e-3 else strip(xr-.01,X1,True,'ledB'); ledR=b[0]; meta['ledge']=dict(x=[REG[0],xr],prof=b[2].tolist(),s=b[3].tolist())
rg=mesh('region',[(REG[0],Y0,.0004),(REG[1],Y0,.0004),(REG[1],LEDGE['y'],.0004),(REG[0],LEDGE['y'],.0004)],[(0,1,2,3)],None,[(0,0),(1,0),(1,1),(0,1)],smooth=False); rg.data.materials.append(lime('regionm').m)
names=[] if OPEN else [name_web(W,mt['name'],s) for s in (0,1)]
for t,(o,d) in zip('LS',names): [N.__setitem__(f'name{t}_{k}',d[k]) for k in('pos','uv','idx')]; obj('name'+t,o,width=d['width'],z=d['z'])
pr=[]
KK=int(np.argmax(KATORI[:,1]))-3
if W=='p':
    kt=KATORI[:,1].max()
    for i,(x,y,cnt) in enumerate(STACKS):
        inv=np.c_[KATORI[KK:,0],kt-KATORI[KK:,1]][::-1]
        for j in range(cnt): o,info=turned(f'kat{i}{j}',inv,mb); o.location=(x,y,.105*j); pr.append(o); bpy.context.view_layer.update(); obj(f'kat{i}{j}',o)
    [N.__setitem__('kat_'+k,v) for k,v in info.items()]
flat=mesh('flat',[(400,400,0),(402,400,0),(402,402,0),(400,402,0)],[(0,1,2,3)],None,[(0,0),(1,0),(1,1),(0,1)],smooth=False); flat.data.materials.append(rg.data.materials[0]); gf=mesh('gflat',[(340,340,-.0005),(460,340,-.0005),(460,460,-.0005),(340,460,-.0005)],[(0,1,2,3)],smooth=False); gf.data.materials.append(mt['stone'].m)
plates=[pl]+([bo] if W in 'bp' else [])
if has('rice'):
    # the light on the grains is measured where the camera can see them and nowhere else: a pin-head facing out from each such point
    from grainview import seen_points; from pack import grid_normals
    g_=F2.grain(7,6); gn=grid_normals(g_); gn=gn*np.sign((gn*(g_-g_.mean(1,keepdims=True))).sum(-1,keepdims=True)+1e-12); R_,s_,p_=Rm[ok],sc[ok],pos[ok]; gN=np.einsum('nij,kj->nki',R_,gn.reshape(-1,3)); gP=np.einsum('nij,kj->nki',R_,g_.reshape(-1,3))*s_[:,None,None]+p_[:,None]; see=seen_points(p_,R_,s_,g_.reshape(-1,3),gN)/16
    k_=np.flatnonzero(see.ravel()>.06); P0,n0=gP.reshape(-1,3)[k_],gN.reshape(-1,3)[k_]; n0=n0/np.linalg.norm(n0,axis=1,keepdims=True); a0=np.cross(n0,np.where(np.abs(n0[:,2:])<.9,[[0,0,1.]],[[1.,0,0]])); a0/=np.linalg.norm(a0,axis=1,keepdims=True); b0=np.cross(n0,a0); c0=P0+n0*.0016; e0=.0004
    pb=mesh('pins',np.stack([c0+a0*e0,c0-a0*e0*.5+b0*e0*.87,c0-a0*e0*.5-b0*e0*.87],1).reshape(-1,3),np.arange(len(k_)*3).reshape(-1,3),smooth=False); pb.data.materials.append(mt['stone'].m); N['rice_at'],N['rice_see']=k_.astype(np.int32),see.ravel()[k_].astype(np.float32); log('pins',len(k_),'of',see.size)
    for q in ('visible_diffuse','visible_glossy','visible_transmission','visible_volume_scatter','visible_shadow'): setattr(pb,q,False)
def show(name=None,rest=True,breads_=True):
    for t,(o,_) in zip('LS',names): o.hide_render=t!=name
    for o in plates+food+pr: o.hide_render=not rest
    for o in BR: o.hide_render=not (rest and breads_)
v=VIEWS[W]; sitecam(**v,aspect=1.6); cam0=S().camera; meta['eye']=list(cam0.location); log('built',W,PART)
def light(h):
    """light on open counter, as measured (no denoising: a flat patch needs none)"""
    rig(h); me=flat.data; at=me.color_attributes.get('bake') or me.color_attributes.new('bake','FLOAT_COLOR','POINT'); return bake_vert([flat],4000,'L')[0].mean(0)
for si,h in enumerate(HRS):
    if not has('food','bread','metal','name','rice','leaves'): break
    base=light(h); meta[f'base{si}']=base.tolist(); t=f'_s{si}'; log('hour',h,'open counter',base.round(3)); show('L')
    if has('bread'):
        for i,o in enumerate(BR): z=1024 if W=='b' else 512; N[f'bread{i}{t}']=half(bake_tex(o,z,z,r(18 if W=='b' else 24),'L')); log('  bread',i)
    if has('food'):
        z=512 if W in 'bp' else 1024; N['gravy'+t]=half(bake_tex(gv,z,z,r(28 if W in 'bp' else 20),'L')); log('  gravy'); N['chick'+t]=half(bake_vert([pe],r(144),'L')[0]); log('  peas',len(N['chick'+t])); N['leaves'+t]=half(bake_vert([lv],r(200),'L')[0]); log('  leaves')
        if W in 'bp': N['garnish'+t]=half(bake_tex(ga,512,512,r(44),'L')); log('  garnish')
    if has('leaves') and not has('food'): N['leaves'+t]=half(bake_vert([lv],r(200),'L')[0]); log('  leaves')
    if has('rice'):
        deep(18); N['rice'+t]=half(bake_vert([pb],r(32),'L')[0].reshape(-1,3,3).mean(1)); log('  rice',len(N['rice'+t]),'median',float(np.median(N['rice'+t]))); N['ricebase'+t]=half(bake_vert([rb],r(40),'L')[0]); deep(8); log('  rice base')
    if has('metal'):
        for nm,o in zip(('plate','bowl'),plates): N[nm+t]=half(bake_tex(o,1024,256,r(64),'C')); log('  ',nm)
        if W=='p' and si==0:
            show('L',True,False); N['plate_np']=half(bake_tex(pl,1024,256,r(64),'C')); show('L'); log('   plate before the puri land')
    if has('name'):
        for q,(o,_) in zip('LS',names):
            if q not in SIZES: continue
            show(q); N[f'name{q}{t}']=half(bake_tex(o,1024,512,r(48),'L',4)); log('  name',q)
if has('metal') and pr:                                                # tableware is only seen in passing: one hour is enough
    h=12.5; meta['baseP']=light(h).tolist(); meta['hourP']=h; show('L'); cv=VIEWS['pr']; at=np.array(cv['at'])-[PLACE[W],0,0]; sitecam(**{**cv,'at':at},aspect=1.6); meta['eyeP']=list(S().camera.location)
    for o in pr: N[o.name+'_p']=half(bake_tex(o,512,256,r(64),'C')); log('  ',o.name)
    S().camera=cam0
if has('floor'):
    deep(5); tw=896 if W=='r' else 1024; th=int(round(tw*(LEDGE['y']-Y0)/(REG[1]-REG[0])/8)*8); meta['floor']=[tw,th]; lx=768; ly=64
    for k,h in enumerate(STEPS):
        base=light(h); meta[f'step{k}']=base.tolist(); show(None,False); lone=np.maximum(bake_tex(rg,tw,th,r(28),'L'),1e-3); first=h in HRS
        if first: lb=np.maximum(bake_tex(ledR,lx,ly,r(96),'L',2),1e-3); N[f'ledge0_{HRS.index(h)}']=half(lb/base)
        N[f'floor0_{k}']=half(lone/base)
        for q in SIZES:
            show(q); N[f'floor{q}_{k}']=half(bake_tex(rg,tw,th,r(28),'L')/lone)
            if first: N[f'ledge{q}_{HRS.index(h)}']=half(bake_tex(ledR,lx,ly,r(96),'L',2)/lb)
            if W=='p' and k==1: show(q,True,False); N[f'floor{q}_np']=half(bake_tex(rg,tw,th,r(28),'L')/lone)
        log('  floor step',k,h)
if OPEN:
    deep(5); tw=896 if W=='r' else 1024; th=int(round(tw*(LEDGE['y']-Y0)/(REG[1]-REG[0])/8)*8); meta['floor']=[tw,th]
    for k,h in enumerate(STEPS):
        base=light(h); meta[f'step{k}']=base.tolist(); show('L'); N[f'open_{k}']=half(bake_tex(rg,tw,th,r(56),'L')/base)
        if W=='p' and k==1: show('L',True,False); N['open_np']=half(bake_tex(rg,tw,th,r(56),'L')/base)
        log('  open step',k,h)
nm='_'.join(PART); json.dump(meta,open(BK+f'{W}_{nm}.json','w')); np.savez(BK+f'{W}_{nm}.npz',**N); log('saved',W,nm)
