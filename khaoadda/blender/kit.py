"""web-weight versions of everything on the counter, each with a clean unwrapping. Used by bake_set.py; the exporter only reads what it wrote"""
from bakelib import *
from counter import *            # last: bakelib brings an older day() and rig() along
from bakelib import B
import food as F2
assert rig.__module__=="counter" and day.__module__=="counter" and SUN_ANGLE==4.5
def add_uv(o,uv):
    """uv per vertex"""
    l=o.data.uv_layers.new(name='uv'); idx=np.empty(len(o.data.loops),np.int32); o.data.loops.foreach_get('vertex_index',idx); l.data.foreach_set('uv',np.asarray(uv,np.float32).reshape(-1,2)[idx].ravel()); return o
def quats(R): q=[mathutils.Matrix(m.tolist()).to_quaternion() for m in R]; return np.array([[a.x,a.y,a.z,a.w] for a in q])
def outward(o,want):
    """flip the faces if they look the wrong way. want(centres)->reference direction"""
    me=o.data; n=len(me.polygons); c=np.empty(n*3,np.float32); g=np.empty(n*3,np.float32); me.polygons.foreach_get('center',c); me.polygons.foreach_get('normal',g); c,g=c.reshape(-1,3),g.reshape(-1,3)
    if (g*want(c)).sum()<0: me.flip_normals(); me.update()
    return o
# ------------------------------------------------------------------ turned metal
def turned(name,prof,mat,n=257):
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(prof,axis=0),axis=1))]; s/=s[-1]; U,V=np.meshgrid(np.linspace(0,1,n),s,indexing='ij'); o=mesh(name,lathe(prof,n),tube_faces(n,len(prof)),None,np.stack([U,V],-1)); o.data.materials.append(mat.m)
    t=np.gradient(prof,axis=0); pn=np.stack([t[:,1],-t[:,0]],1); pn/=np.linalg.norm(pn,axis=1,keepdims=True)                      # which way is out: away from the metal's own body
    mid=(prof[:-1]+prof[1:])/2; area=((prof[:-1,0]*prof[1:,1]-prof[1:,0]*prof[:-1,1]).sum()); k=1 if area>0 else -1; pn*=k
    me=o.data; f0=len(prof)//2; g=np.array(me.polygons[f0].normal); th=2*np.pi*.5/(n-1); w=np.array([pn[f0,0]*math.cos(th),pn[f0,0]*math.sin(th),pn[f0,1]])
    if g@w<0: me.flip_normals(); me.update()
    return o,dict(prof=np.asarray(prof),s=s,nrm=pn)
def plain_spun(name,dark,light,rough,z0,z1,edge):
    """the same metal without its rings: those are drawn live"""
    m=M(name); tc=m.node('ShaderNodeTexCoord'); sp=m.node('ShaderNodeSeparateXYZ',inp={'Vector':tc.outputs['Object']}); n=m.node('ShaderNodeTexNoise',inp={'Vector':tc.outputs['Object'],'Scale':1.7,'Detail':4.}); cr=m.node('ShaderNodeValToRGB',inp={'Fac':n.outputs[0]}); e=cr.color_ramp.elements; e[0].position=.32; e[1].position=.70; e[0].color=(*hexl(dark),1); e[1].color=(*hexl(light),1)
    z=m.node('ShaderNodeMapRange',inp={'Value':sp.outputs[2],'From Min':z0,'From Max':z1}); mx=m.node('ShaderNodeMix',data_type='RGBA',inp={0:z.outputs[0]}); m.nt.links.new(cr.outputs[0],mx.inputs[6]); mx.inputs[7].default_value=(*hexl(edge),1); tg=m.node('ShaderNodeTangent',direction_type='RADIAL',axis='Z'); m.set(Base_Color=mx.outputs[2],Metallic=1.,Roughness=rough,Anisotropic=.55); m.nt.links.new(tg.outputs[0],m.b.inputs['Tangent']); return m
# ------------------------------------------------------------------ garnish: one sheet for onion and lemon (layout of maps.py garnish)
def onion_web(at,yaw,R,dx,count=3,lean=.62,nt=97,nr=12):
    keep=np.r_[np.arange(nr),nr+np.array([1,3,5,7,9]),nr+10+np.array([2,22])]; out=[]
    for i,(r_,x,z,t) in enumerate(F2.fan(count,R,dx)):
        f=F2.onion_slice(r_,i+1,nt=nt,nr=nr); P=F2.rot_x(F2.rot_y(F2.rot_z(f['P'],i*1.7),t)+[x,R,z],lean); P=F2.rot_z(P,yaw)+np.array(at); P=P[:,keep]
        th=np.linspace(0,2*np.pi,nt); a=np.r_[np.linspace(0,1,nr)*.92,.92+.06*np.linspace(0,1,10),np.full(23,.985)][keep]; u=np.stack([np.cos(th)[:,None]*a*.5+.5,np.sin(th)[:,None]*a*.5+.5],-1); out.append((P,(u+np.array([i%2,i//2]))*.5))
    return out
def lemon_web(at,yaw,tilt=-1.02,k=1.06,n=301,st=6):
    out=[]; h=512
    for q,p in enumerate(F2.lemon_quarter(n=n)):
        P=F2.rot_z(F2.rot_x(p['P']*k,tilt),yaw)+np.array(at)+[0,0,.205*k-.03]; a,b=P.shape[:2]; w,hh=((h,h//2),(h//2,h//2),(h//2,h//2))[q]; x0,y0=((h,h),(h,h+h//2),(h+h//2,h+h//2))[q]; u,v=np.meshgrid((x0+.5+np.linspace(0,1,a)*(w-1))/1024,(y0+.5+np.linspace(0,1,b)*(hh-1))/1024,indexing='ij'); s0,s1=(st,st//2 if q==0 else st); ia=np.unique(np.r_[np.arange(0,a,s0),a-1]); ib=np.unique(np.r_[np.arange(0,b,s1),b-1]); out.append((P[np.ix_(ia,ib)],np.stack([u,v],-1)[np.ix_(ia,ib)]))
    return out
def merge(parts,body=None):
    """[(grid P, grid uv)] -> V, uv, quads, all facing outwards. body: middle of the thing the patches belong to (else each is a closed skin of its own)"""
    V=[];U=[];F=[];c=0
    for P,u in parts:
        v=P.reshape(-1,3); f=tube_faces(*P.shape[:2]); n=np.cross(v[f[:,2]]-v[f[:,0]],v[f[:,3]]-v[f[:,1]]); m=v[f].mean(1)-(v.mean(0) if body is None else body)
        if (n*m).sum()<0: f=f[:,::-1]
        V.append(v); U.append(u.reshape(-1,2)); F.append(f+c); c+=len(v)
    return np.concatenate(V),np.concatenate(U),np.concatenate(F)
def leaves_web(spots,nt=37,nr=5):
    """spots: [(seed,size,leaves,offset)]. returns V, colour, uv (across, along), quads, spray number"""
    V=[];C=[];U=[];F=[];I=[];c=0
    for k,(sd,size,m,off) in enumerate(spots):
        for P,col in F2.coriander(sd,size,m,nt,nr):
            a,b=P.shape[:2]; leaf=a==nt; u,v=np.meshgrid(np.linspace(0,1,a),np.linspace(0,1,b),indexing='ij'); V.append((P+off).reshape(-1,3)); C.append(np.asarray(col).reshape(-1,3)); U.append(np.stack([u,v if leaf else v*0-0.],-1).reshape(-1,2)); F.append((polar_faces(a,b) if leaf else tube_faces(a,b))+c); I.append(np.full(a*b,k)); c+=a*b
    return np.concatenate(V),np.concatenate(C),np.concatenate(U),np.concatenate(F),np.concatenate(I)
# ------------------------------------------------------------------ chickpeas: only what shows above the gravy
def peas_web(p,r,level,seed,off,ghz,n=17,kinds=7):
    """same peas as dishes.chickpeas. returns merged V,F for the bake, and the short list the site rebuilds them from"""
    rs=np.random.RandomState(seed+1); K=[F2.chickpea(n,k)['P'].reshape(-1,3) for k in range(kinds)]; f=grid_faces(n); KC=[F2.chickpea(n,k)['col'].reshape(-1,3) for k in range(kinds)]; Q=[]; V=[];F=[];L=[];S=[];c0=0
    for i,(c,rad) in enumerate(zip(p,r)):
        k=rs.randint(kinds); e=rs.uniform(0,6.28,3); lv=level if np.ndim(level)==0 else level[i]
        if c[2]+rad<lv+.004: continue
        R=np.array(mathutils.Euler(e).to_matrix()); P=K[k]@R.T*rad+c; s=F2.stain(P,lv,i); tone=np.array([1.,.97-.10*rs.uniform(),.86-.26*rs.uniform()])*(.90+.16*rs.uniform()); vis=P[:,2]>ghz(P[:,0],P[:,1])-.010; V.append(P+off); S.append(np.where(vis,np.clip(s*1.02,0,1),-1)); q=KC[k]*tone; Q.append(np.clip(mix(q,q*hexl('#ee8f2c')*1.42,np.clip(s*1.02,0,1)[:,None]),0,1)); F.append(f+c0); L.append((k,*(c+off),*quats([R])[0],rad,*tone)); c0+=len(P)
    return np.concatenate(V),np.concatenate(F),np.array(L),np.concatenate(S),np.concatenate(Q)
def height_of(P):
    t=cKDTree(P[...,:2].reshape(-1,2)); z=P[...,2].ravel(); return lambda x,y:z[t.query(np.stack([x,y],1),workers=-1)[1]]
# ------------------------------------------------------------------ rice
def seen(pos,R,sc,need=4):
    """grains that show from somewhere the camera goes"""
    G=F2.grain(14,7).reshape(-1,3); V=np.einsum('nij,kj->nki',R,G)*sc[:,None,None]+pos[:,None]; n,m=V.shape[:2]; idx=np.repeat(np.arange(n),m); V=V.reshape(-1,3); ok=np.zeros(n,int); px=.0034
    for az in (-38,-14,8,34):
        for el in (22,38,58,80):
            a,e=math.radians(az),math.radians(el); o=np.array([math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)]); x=np.array([math.cos(a),math.sin(a),0]); y=np.cross(o,x); X,Y,Z=V@x,V@y,V@o; best=None; W=1024; q=[]
            for dx in (0,1):
                for dy in (0,1): q.append(((np.floor(Y/px).astype(int)+W//2+dy)*W+np.floor(X/px).astype(int)+W//2+dx))
            q=np.concatenate(q); z=np.tile(Z,4); i=np.tile(idx,4); od=np.lexsort((-z,q)); q,i=q[od],i[od]; first=np.r_[True,q[1:]!=q[:-1]]; ok=np.maximum(ok,np.bincount(i[first],minlength=n))
    return ok>=need
# ------------------------------------------------------------------ the names, unwrapped: the face flat, the sides rolled off in rows underneath
def name_uv(o,W,body,w=1024,h=512,wght=720,wdth=104):
    g=outline(WORD[W],wght,wdth); ref=outline('छ',wght,wdth); s=body/ref.bounds[3]; x0,y0,x1,y1=g.bounds; polys=list(g.geoms) if isinstance(g,MultiPolygon) else [g]; rings=[(np.array(r.coords)-[(x0+x1)/2,0])*s for q in polys for r in [q.exterior,*q.interiors]]
    V,Nv,T=get_mesh(o); fn=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); ln=np.linalg.norm(fn,axis=1); nz=fn[:,2]/np.maximum(ln,1e-12); front=nz>.30; back=nz<-.30; side=~front&~back
    lo,hi=V[:,:2].min(0),V[:,:2].max(0); pad=3; ppu=(w-2*pad)/(hi[0]-lo[0]); fh=int(np.ceil((hi[1]-lo[1])*ppu))+2*pad; uv=np.zeros((len(T),3,2)); uv[front]=np.stack([(V[T[front],0]-lo[0])*ppu+pad,(V[T[front],1]-lo[1])*ppu+pad],-1)
    # contour position of every side face
    pts=[];pos=[];rid=[];off=[0]
    for k,r in enumerate(rings):
        d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(r,axis=0),axis=1))]; m=max(int(d[-1]/.004),8); q=np.linspace(0,d[-1],m,endpoint=False); pts.append(np.stack([np.interp(q,d,r[:,0]),np.interp(q,d,r[:,1])],1)); pos.append(q); rid.append(np.full(m,k)); off.append(off[-1]+d[-1])
    tree=cKDTree(np.concatenate(pts)); pos,rid=np.concatenate(pos),np.concatenate(rid); L=np.diff(off); S=np.where(side)[0]; c=V[T[S]].mean(1)[:,:2]; j=tree.query(c)[1]; k=rid[j]; sc=pos[j]; sv=np.empty((len(S),3))
    for a in range(3): q=V[T[S,a]][:,:2]; dd,jj=tree.query(q,k=12); same=rid[jj]==k[:,None]; pick=np.where(same.any(1),same.argmax(1),0); z=np.where(same.any(1),pos[jj[np.arange(len(q)),pick]],sc); sv[:,a]=sc+(z-sc+L[k]/2)%L[k]-L[k]/2
    mg=.16*ppu; Wu=(w-2*mg)/ppu; tot=off[-1]; rows=int(np.ceil(tot/Wu)); rh=(h-fh)/rows; D=np.ptp(V[:,2]); G=np.array(off)[k]+sc; row=np.minimum(np.floor(G/Wu),rows-1); uv[S,:,0]=((np.array(off)[k]-row*Wu)[:,None]+sv)*ppu+mg; uv[S,:,1]=fh+row[:,None]*rh+1.5+(V[T[S],2]-V[:,2].min())/D*(rh-3.)
    uv[back]=[1.5,1.5]; uv/= [w,h]; print('  name',W,'rows',rows,'row height',round(rh,1),'px; front',fh,'px; contour',round(tot,1)); return V,Nv,T,uv,back
def name_web(W,mat,small):
    n,wd,z=name3d(W,mat=mat,body=NAME[W][int(small)],x=0. if small else NAMEX[W]); V,Nv,T,uv,back=name_uv(n,W,NAME[W][int(small)]); me=bpy.data.meshes.new('nm'); o=mesh('nameb'+'LS'[small],V,T,None,None,smooth=True); l=o.data.uv_layers.new(name='uv'); l.data.foreach_set('uv',uv.reshape(-1,2).astype(np.float32).ravel()); o.data.materials.append(mat.m); o.rotation_euler=n.rotation_euler; o.location=n.location; bpy.data.objects.remove(n); bpy.context.view_layer.update()
    key=np.round(np.c_[T.ravel(),uv.reshape(-1,2)*16384]).astype(np.int64); u,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); F=inv.reshape(-1,3)[~back]; return o,dict(pos=V[T.ravel()[ix]],uv=uv.reshape(-1,2)[ix],idx=F,matrix=[list(r) for r in o.matrix_world],width=wd,z=list(z))
