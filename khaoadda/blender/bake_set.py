"""usage: bake_set.py b|p|r [quality]   -> bake/<set>.npz + bake/<set>.json"""
from bakelib import *
W=sys.argv[1]; Q=float(sys.argv[2]) if len(sys.argv)>2 else 1.
SETS=dict(b=dict(t=(7.4,9.3),txt='छोले भटूरे',H=1.75,y=2.35,cam=((.0,-7.4,3.3),(.0,.2,.45)),bowl=BOWL['b']),
          p=dict(t=(10.3,12.0),txt='छोले पूरी',H=1.75,y=2.35,cam=((.6,-7.2,3.9),(.0,.15,.4)),bowl=BOWL['p']),
          r=dict(t=(12.8,15.0),txt='छोले राइस',H=1.60,y=2.55,cam=((-.15,-3.6,7.4),(.0,.05,.1)),bowl=None))[W]
reset(64,64,16); mt=mats(); N={}; meta=dict(set=W,times=SETS['t'],objects={})
r=lambda a:max(8,int(round(a*Q)))
ONLY=[q for q in os.environ.get('ONLY','').split(',') if q]           # re-bake just these and merge into the saved file
want=lambda nm:not ONLY or nm in ONLY
def flip(o):
    bpy.ops.object.select_all(action='DESELECT'); o.data.flip_normals(); o.data.update()
def reg(name,o,kind,**k): meta['objects'][name]=dict(kind=kind,matrix=[list(x) for x in o.matrix_world] if o is not None else None,**k)
def quat_from(m): q=mathutils.Matrix(m.tolist()).to_quaternion(); return np.array([q.x,q.y,q.z,q.w])
tex=[]; ver=[]                                                       # (name, object, w, h, spp, bake kind)
# ---------------------------------------------------------------- plate + bowl
pl=add_lathe('plate',PLT,mt['bronze'],193); flip(pl); n,m=193,len(PLT)
def lathe_uv(o,prof,n):
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(prof,axis=0),axis=1))]; s/=s[-1]; U,V=np.meshgrid(np.linspace(0,1,n),s,indexing='ij'); uv=np.stack([U,V],-1).reshape(-1,2); l=o.data.uv_layers.new(name='uv'); idx=np.empty(len(o.data.loops),np.int32); o.data.loops.foreach_get('vertex_index',idx); l.data.foreach_set('uv',uv[idx].astype(np.float32).ravel()); return uv
def reg_lathe(name,o,prof,n,ks,kp):
    uv=lathe_uv(o,prof,n).reshape(n,len(prof),2)[::ks,::kp]; P=lathe(prof,n)[::ks,::kp]; G=grid_normals(lathe(prof,n)); G=G[::ks,::kp]; N[name+'_pos'],N[name+'_uv'],N[name+'_nrm'],N[name+'_idx']=P.reshape(-1,3),uv.reshape(-1,2),-G.reshape(-1,3),tube_faces(P.shape[0],P.shape[1]); reg(name,o,'metal')
PLT2=PLT[::1]; reg_lathe('plate',pl,PLT,193,2,3); tex.append(('plate',pl,1024,256,r(64),'C'))
def octa_tex_uv(o,n): pass
# ---------------------------------------------------------------- breads
if W in 'bp':
    j=json.load(open(B+f'data/phys_{W}.json')); nh=769 if W=='b' else 513; st=8
    for i,(s,q) in enumerate(zip(j['spec'],j['frames'][-1])):
        nm=f'bread{i}'; o,b=add_bread(nm,nh,s[0],s[1],mt['bread']); o.scale=(s[2],)*3; pose(o,q); bpy.context.view_layer.update()
        P=b['P'][::st,::st]; N[nm+'_pos']=P.reshape(-1,3); N[nm+'_nrm']=b['N'][::st,::st].reshape(-1,3); N[nm+'_uv']=octa_uv(P.shape[0]).reshape(-1,2); N[nm+'_idx']=grid_faces(P.shape[0]); reg(nm,o,'bread',bread=s[0],seed=s[1],scale=s[2],pose=q)
        z=1024 if W=='b' else 512; tex.append((nm,o,z,z,r(24 if W=='b' else 28),'L'))
# ---------------------------------------------------------------- chole
def chick_merge(p,rad,seed,off,ghz,n=17):
    """merged visible chickpeas. ghz(x,y)-> gravy height; faces under the gravy are dropped"""
    kinds=[chickpea(n,k) for k in range(7)]; rs=np.random.RandomState(seed+1); uv0=octa_uv(n).reshape(-1,2); f=grid_faces(n); V=[];NN=[];U=[];R=[];C=[];F=[];c0=0
    for c,ra in zip(p,rad):
        k=rs.randint(7); e=rs.uniform(0,6.28,3); M3=np.array(mathutils.Euler(e).to_matrix()); q=kinds[k]; P=q['P'].reshape(-1,3); G=grid_normals(q['P']); D=octa_dirs(n); G=(G*np.sign((G*D).sum(-1,keepdims=True)+1e-9)).reshape(-1,3)
        v=P@M3.T*ra+c; g=ghz(v[:,0],v[:,1]); vis=v[:,2]>g-.006
        if not vis.any(): continue
        ff=f[vis[f].any(1)]; us=np.unique(ff); mp=np.full(len(v),-1); mp[us]=np.arange(len(us)); uvt=(np.array([k%4,k//4])+.03+uv0[us]*.94)/np.array([4,2])
        V.append(v[us]+off); NN.append(G[us]@M3.T); U.append(uvt); R.append(np.tile(quat_from(M3),(len(us),1))); C.append(q['col'].reshape(-1,3)[us]); F.append(mp[ff]+c0); c0+=len(us)
    return [np.concatenate(a) for a in (V,NN,U,R,C,F)]
def surf(P): 
    from scipy.interpolate import NearestNDInterpolator
    t=cKDTree(P[...,:2].reshape(-1,2)); z=P[...,2].ravel(); return lambda x,y:z[t.query(np.stack([x,y],1),workers=-1)[1]]
small=[]                                                              # vertex-coloured garnish: list of (V,F,C,isleaf,pivot id)
def add_leaves(spots,seed,size0):
    for k,(x,y,h,rx,ry,rz,sz) in enumerate(spots):
        f=coriander(seed+k,nr=9,nt=61,size=sz); M3=np.array(mathutils.Euler((rx,ry,rz)).to_matrix()); small.append((f['P'].reshape(-1,3)@M3.T+np.array([x,y,h]),polar_faces(61,9)[:,::-1],f['col'].reshape(-1,3),1,k))
if W in 'bp':
    bx=np.array(SETS['bowl']); k=add_lathe('bowl',KAT,mt['steel'],145); flip(k); k.location=bx; bpy.context.view_layer.update(); reg_lathe('bowl',k,KAT,145,2,3); tex.append(('bowl',k,1024,256,r(72),'C'))
    p,rad=pack(128,(.055,.067),.565,.30,3); lev=-.062; ng=481; g=gravy(ng,.565*.985,p,rad,lev,3); off=bx+np.array([0,0,.345])
    o=mesh('gravy',g['P'],grid_faces(ng),{'col':g['col'],'rough':g['rough']},octa_uv(ng)); o.data.materials.append(mt['gravy'].m); o.location=off; bpy.context.view_layer.update()
    P=g['P'][::3,::3]; N['gravy_pos']=P.reshape(-1,3); N['gravy_nrm']=grid_normals(g['P'])[::3,::3].reshape(-1,3); N['gravy_uv']=octa_uv(P.shape[0]).reshape(-1,2); N['gravy_idx']=grid_faces(P.shape[0]); reg('gravy',o,'gravy',map='bowl'); tex.append(('gravy',o,512,512,r(40),'L'))
    ch=chick_merge(p,rad,3,off,surf(g['P'])); rs=np.random.RandomState(4); sp=[]
    for q in range(5):
        a=q*2.39996+.6; d=.055+.052*q; x,y=d*np.cos(a)*.8,d*np.sin(a)*.8; hz=lev+.05
        for c,ra in zip(p,rad):
            dd=(x-c[0])**2+(y-c[1])**2
            if dd<ra**2: hz=max(hz,c[2]+np.sqrt(ra**2-dd))
        sp.append((x+off[0],y+off[1],off[2]+hz+.018+.010*q,rs.normal()*.3,rs.normal()*.3,a+rs.uniform(-.6,.6),.150-.012*q+.02*rs.uniform()))
    add_leaves(sp,30,.15)
    oc={'b':(-.50,-.84,.03),'p':(-.68,-.82,.03)}[W]
    for q,(R_,x,y,z) in enumerate(((.25,.0,.0,.052),(.19,.05,.03,.092),(.22,.27,.04,.066),(.15,.30,.02,.106),(.115,.02,.0,.056),(.17,.14,.15,.118))):
        f=onion_ring(R_,1+q,nt=97,nc=13,h=.040); rs=np.random.RandomState(1+q); M3=np.array(mathutils.Euler((rs.normal()*.13,rs.normal()*.13+(.10 if z>.06 else 0),rs.uniform(6))).to_matrix()); small.append((f['P'].reshape(-1,3)@M3.T+np.array([oc[0]+x,oc[1]+y,oc[2]+z]),tube_faces(97,13),f['col'].reshape(-1,3),0,20+q))
    # lemon: three patches packed into one atlas
    lp=lemon_wedge(n=241,seed=2); pos,yaw={'b':((-.03,-1.02,.03),.25),'p':((.80,-.92,.03),-.5)}[W]; V=[];F=[];C=[];U=[];Vl=[];Ul=[];Fl=[];c0=c1=0
    for q,pp in enumerate(lp):
        a,b_=pp['P'].shape[:2]; uu,vv=np.meshgrid(np.linspace(0,1,a),np.linspace(0,1,b_),indexing='ij'); uv=np.stack([.004+uu*.992,(q+.012+vv*.976)/3],-1); V.append(pp['P'].reshape(-1,3)); C.append(pp['col'].reshape(-1,3)); U.append(uv.reshape(-1,2)); w_=-1 if q==1 else 1; F.append(tube_faces(a,b_)[:,::w_]+c0); c0+=a*b_
        s4=pp['P'][::5,::5]; Vl.append(s4.reshape(-1,3)); Ul.append(uv[::5,::5].reshape(-1,2)); Fl.append(tube_faces(*s4.shape[:2])[:,::w_]+c1); c1+=s4.shape[0]*s4.shape[1]
    o=mesh('lemon',np.concatenate(V),np.concatenate(F),{'col':np.concatenate(C)},np.concatenate(U)); o.data.materials.append(mt['lemon'].m); o.location=(pos[0],pos[1],pos[2]+.238); o.rotation_euler=(math.radians(154),0,yaw); bpy.context.view_layer.update()
    N['lemon_pos'],N['lemon_uv'],N['lemon_idx']=np.concatenate(Vl),np.concatenate(Ul),np.concatenate(Fl); reg('lemon',o,'lemon'); tex.append(('lemon',o,512,384,r(40),'L'))
    N['lemon_alb']=np.stack([cv2.resize(q['col'].transpose(1,0,2).astype(np.float32),(512,128),interpolation=cv2.INTER_AREA) for q in lp]).reshape(384,512,3)
else:
    p,rad=pack_plate(250); ng=769; g=gravy(ng,1.275,p,rad,.118,6); F=grid_faces(ng); Pf=g['P'].reshape(-1,3)[F]; keep=(Pf[:,:,0]>rice_edge(Pf[:,:,1])-.16).all(1)
    o=mesh('gravy',g['P'],F[keep],{'col':g['col'],'rough':g['rough']},octa_uv(ng)); o.data.materials.append(mt['gravy'].m); P=g['P'][::3,::3]; nl=P.shape[0]; F=grid_faces(nl); Pf=P.reshape(-1,3)[F]; keep=(Pf[:,:,0]>rice_edge(Pf[:,:,1])-.13).all(1)
    N['gravy_pos']=P.reshape(-1,3); N['gravy_nrm']=grid_normals(g['P'])[::3,::3].reshape(-1,3); N['gravy_uv']=octa_uv(nl).reshape(-1,2); N['gravy_idx']=F[keep]; reg('gravy',o,'gravy',map='plate'); tex.append(('gravy',o,1024,1024,r(24),'L'))
    ch=chick_merge(p,rad,5,np.zeros(3),surf(g['P']))
    # rice grains
    NG=5400; pos,rot,sc,soak,rnd=rice_scatter(NG,5); G=rice_grain(7,7).reshape(-1,3); V=np.einsum('nij,kj->nki',rot,G)*sc[:,None,None]+pos[:,None,:]; f=tube_faces(7,7)[:,::-1]; F=(f[None]+np.arange(NG)[:,None,None]*len(G)).reshape(-1,4)
    c=ramp(rnd,[(0,'#f1e8d2'),(.5,'#faf5e8'),(1,'#fffcf4')]); c=mix(c,hexl('#c26a22')[None],(soak*.85)[:,None]); rc=mesh('rice',V.reshape(-1,3),F,{'col':np.repeat(c[:,None],len(G),1)}); rc.data.materials.append(mt['rice'].m); ver.append(('rice',rc,r(96),'L'))
    N['rice_pos'],N['rice_col'],N['rice_scale']=pos,c,sc; N['rice_quat']=np.array([quat_from(m_) for m_ in rot]); reg('rice',rc,'rice')
    a=np.linspace(-1.3,.2,151); b_=np.linspace(-1.3,1.3,241); X,Y=np.meshgrid(a,b_); Z=rice_h(X,Y)-.020; f=grid_faces(241,151); f=f[(np.hypot(X,Y).ravel()[f]<1.24).all(1)]
    o2=mesh('ricebase',np.stack([X,Y,Z],-1),f,{'col':np.tile(hexl('#efe4cc'),(X.size,1))}); o2.data.materials.append(mt['rice'].m); ver.append(('ricebase',o2,r(96),'L')); N['ricebase_pos'],N['ricebase_idx']=np.stack([X,Y,Z],-1).reshape(-1,3),f; N['ricebase_col']=np.tile(hexl('#efe4cc'),(X.size,1)); reg('ricebase',o2,'vert')
    L=[(-.55,.25),(-.72,-.42),(-.25,.78),(-.98,.18),(.45,.42),(.62,-.28),(.28,-.72),(-.35,-.10)]; rs=np.random.RandomState(6); sp=[]
    for q,(x,y) in enumerate(L):
        h=float(rice_h(np.array([x]),np.array([y]))[0]) if x<rice_edge(y) else .12
        for c_,ra in zip(p,rad):
            dd=(x-c_[0])**2+(y-c_[1])**2
            if dd<ra**2: h=max(h,c_[2]+np.sqrt(ra**2-dd))
        sp.append((x,y,h+.050,.42+rs.normal()*.16,rs.normal()*.18,rs.uniform(6),.215-.032*(q%3)))   # leaning towards the camera, or they read as threads
    add_leaves(sp,40,.17)
o=mesh('chick',ch[0],ch[5],{'col':ch[4]}); o.data.materials.append(mt['chana'].m); ver.append(('chick',o,r(200),'L')); reg('chick',o,'chick'); N['chick_pos'],N['chick_nrm'],N['chick_uv'],N['chick_rot'],N['chick_idx']=ch[0],ch[1],ch[2],ch[3],ch[5]
for lf in (0,1):
    ss=[q for q in small if q[3]==lf]
    if not ss: continue
    nm='leaves' if lf else 'onion'; V=np.concatenate([q[0] for q in ss]); c0=np.cumsum([0]+[len(q[0]) for q in ss]); F=np.concatenate([q[1]+c for q,c in zip(ss,c0)]); C=np.concatenate([q[2] for q in ss]); o=mesh(nm,V,F,{'col':C}); o.data.materials.append(mt['leaf' if lf else 'onion'].m); ver.append((nm,o,r(200),'L')); reg(nm,o,'vert')
    _,Nn,T=get_mesh(o); N[nm+'_pos'],N[nm+'_nrm'],N[nm+'_col'],N[nm+'_idx']=V,Nn,C,F; N[nm+'_id']=np.concatenate([np.full(len(q[0]),i) for i,q in enumerate(ss)]); N[nm+'_piv']=np.array([q[0].mean(0) for q in ss])
# ---------------------------------------------------------------- lettering, two sizes (wide screens / phones)
def letters(scale,tag):
    a=set(S().objects); o,w=lettering(SETS['txt'],SETS['H']*scale,SETS['y'],depth=.17*max(scale,.8)); o.name='let'+tag; new=[q for q in S().objects if q not in a]; bpy.context.view_layer.objects.active=o; select([o])
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.003); bpy.ops.object.mode_set(mode='OBJECT'); bpy.context.view_layer.update()
    me=o.data; V,Nv,T=get_mesh(o); lt=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('loops',lt); uv=np.empty(len(me.loops)*2,np.float32); me.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2)[lt]; key=np.round(np.c_[T.ravel(),uv*8192]).astype(np.int64); u,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True)
    N[f'let{tag}_pos'],N[f'let{tag}_uv'],N[f'let{tag}_idx']=V[T.ravel()[ix]],uv[ix],inv.reshape(-1,3); reg('let'+tag,o,'letters',width=w); return o,new
lets={t:letters(s,t) for t,s in (('L',1.),('S',.68))}
tb=counter(60)
def region(size=10.,n=2):
    o=mesh('region',[(-size/2,-size/2,.0004),(size/2,-size/2,.0004),(size/2,size/2,.0004),(-size/2,size/2,.0004)],[(0,1,2,3)],None,[(0,0),(1,0),(1,1),(0,1)],smooth=False); o.data.materials.append(tb.data.materials[0].copy() if False else plaster('region','#f1e4d0',.80).m); return o
rg=region(); cam(*SETS['cam'],50); breads=[o for o in S().objects if o.name.startswith('bread')]
def show(tag):
    for t,(o,new) in lets.items():
        for q in new: q.hide_render=t!=tag
log('built',W,'tris',sum(len(v) for k,v in N.items() if k.endswith('_idx')))
flat=mesh('flat',[(400,400,0),(402,400,0),(402,402,0),(400,402,0)],[(0,1,2,3)],None,[(0,0),(1,0),(1,1),(0,1)],smooth=False); flat.data.materials.append(rg.data.materials[0])
gf=mesh('gflat',[(340,340,-.0005),(460,340,-.0005),(460,460,-.0005),(340,460,-.0005)],[(0,1,2,3)],smooth=False); gf.data.materials.append(tb.data.materials[0])
for si,h in enumerate(SETS['t']):
    rig(h); show('L'); s=f'_s{si}'
    base=bake_tex(flat,16,16,400,'L').mean((0,1)); meta[f'base{si}']=base.tolist(); log('state',si,'open-counter light',base.round(3))
    for nm,o,w_,h_,spp,kd in [q for q in tex if want(q[0])]: N[nm+s]=bake_tex(o,w_,h_,spp,kd).astype(np.float16); log('  ',nm,kd,w_,h_)
    objs=[v for v in ver if want(v[0])]
    for nm,o,spp,kd in objs: N[nm+s]=bake_vert([o],spp,kd)[0].astype(np.float16); log('  ',nm,'verts',len(N[nm+s]))
    for tag in ('L','S') if want('let') else ():
        show(tag); N[f'let{tag}{s}']=bake_tex(lets[tag][0],1024,512,r(40),'L',4).astype(np.float16); N[f'table{tag}{s}']=(bake_tex(rg,512,512,r(64),'L')/base).astype(np.float16); log('   letters+counter',tag)
    if W=='p' and si==0 and want('np'):                                              # the plate before the puri land on it
        show('L')
        for b_ in breads: b_.hide_render=True
        N['plate_np']=bake_tex(pl,1024,256,r(64),'C').astype(np.float16)
        for tag in ('L','S'): show(tag); N[f'table{tag}_np']=(bake_tex(rg,512,512,r(64),'L')/base).astype(np.float16)
        for b_ in breads: b_.hide_render=False
        log('   empty-plate state')
if ONLY:                                                               # keep what was baked before
    old=dict(np.load(BK+W+'.npz')); old.update(N); N=old
json.dump(meta,open(BK+W+'.json','w')); np.savez(BK+W+'.npz',**N); log('saved',W,ONLY or 'everything')
