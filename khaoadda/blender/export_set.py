"""usage: export_set.py b|p|r|k [quality of the light maps]   bake/* -> packs and light images for the site"""
import sys,glob; W=sys.argv[1]; sys.argv=['x']
from pack import *
from bakelib import fix_holes
import kit; from kit import F2; from lay import tidy
BKD=os.environ.get('BKDIR','bake'); Z={}; J={'objects':{}}
FILES=[np.load(f) for f in sorted(glob.glob(f'{BKD}/{W}_*.npz')+glob.glob(f'{BKD}/{W}.npz'))]
for z in FILES: Z.update({k:z[k] for k in z.files})
for z in FILES:                                    # every bake also notes the shapes it did not light: a shape counts only together with its own light
    for q in [k[:-3] for k in z.files if k.endswith('_s0')]: Z.update({k:z[k] for k in z.files if k.startswith(q+'_')})
for f in sorted(glob.glob(f'{BKD}/{W}_*.json')+glob.glob(f'{BKD}/{W}.json')): j=json.load(open(f)); o=j.pop('objects',{}); J['objects'].update(o); J.update(j)
f32=lambda k:np.nan_to_num(np.asarray(Z[k],np.float32)); K=Pack2(); out=dict(light={}); has=lambda k:k in Z
def scale_of(*a,p=99.85): return float(np.round(max(np.percentile(np.maximum(x,0),p) for x in a)*1.04,4))
def shine(L,s,knee=.80):
    """a highlight brighter than the picture can hold gets paler, never greener: all three colours give way together"""
    L=np.maximum(L,0); m=L.max(-1,keepdims=True)/s; f=np.where(m>knee,(knee+(1-knee)*(1-np.exp(-(m-knee)/(1-knee))))/np.maximum(m,1e-6),1.); return L*f
def fix(L):
    lum=L.mean(-1); s=max(np.percentile(L,99.8),1e-4); m=fix_holes(L); return np.where((m**2.2*s).mean(-1,keepdims=True)>lum[...,None]*1.6+.01,m**2.2*s,L)
def light(name,*maps,q=82,holes=False,mobile=True,own=False,size=None,metal=False):
    """one picture per hour, same scale unless own"""
    m=[fix(a) if holes else a for a in maps]
    if size: m=[cv2.resize(a,size,interpolation=cv2.INTER_AREA) for a in m]
    s=[scale_of(a) for a in m] if own else [scale_of(*m)]*len(m)
    for i,(a,k) in enumerate(zip(m,s)): img(f'{name}_l{i}',enc_light(shine(a,k) if metal else a,k),q,mobile)
    out['light'][name]=s if own else s[0]
def plain_light(L,base):
    """onion and lemon were lit with each other's colours, which stains the light between them. Red is the one channel
    both reflect alike: keep its brightness, take the colour from the open counter"""
    r=L[...,0].astype(np.float32); r=cv2.medianBlur(cv2.medianBlur(r,5),5); b=np.asarray(base,np.float32); t=b/b[0]; t=t*.7+.3*np.array([1.,.97,.93]); return r[...,None]*t.astype(np.float32)
def clear_of_steel(P,M):
    """the thinned-out loaf must not cut through the rim of the bowl between two of its points: give way until no triangle does"""
    R=M[:3,:3]; K=np.array(kit.KAT); k=int(np.argmax(K[:,1])); out_=K[k:][::-1]; top=K[:,1].max(); B=np.array(kit.BOWL2[W],float) if kit.BOWL2.get(W) is not None else None
    def depth(V):
        a,b,c,d=V[:-1,:-1],V[1:,:-1],V[1:,1:],V[:-1,1:]; w=0.
        for A,B_,C in ((a,b,c),(a,c,d)):
            for u in np.linspace(0,1,7):
                for v in np.linspace(0,1-u,7): p=A*(1-u-v)+B_*u+C*v-B; r=np.hypot(p[...,0],p[...,1]); z=p[...,2]; w=max(w,float(np.where((z>0)&(z<top),np.interp(np.clip(z,0,top),out_[:,1],out_[:,0])-r,-1).max()))
        return w
    for gap in (.015,.03,.045,.06,.075,.09):
        V=kit.F2.press(P@R.T+M[:3,3],kit.BOWL2[W],K,np.array(kit.PLT),gap=gap); w=depth(V) if B is not None else 0.
        if w<.0008: break
    print('   clear of the bowl with',gap,'left',round(w,4)); return (V-M[:3,3])@np.linalg.inv(R).T
def soft_floor(L,k=.40):
    """lettering: strokes run into each other, and what is inside another stroke is black. Fill it from its neighbours, and keep corners from going darker than plaster ever does"""
    L=np.nan_to_num(L.astype(np.float32)); m=L.mean(-1); mid=np.median(m[m>m.max()*.08]); hole=m<mid*.16; lab=cv2.distanceTransformWithLabels(hole.astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)[1]; ids=np.zeros(lab.max()+1,int); ids[lab[~hole]]=np.flatnonzero(~hole.ravel()); F=L.reshape(-1,3)[ids[lab]]; b=cv2.GaussianBlur(F,(0,0),2.2); F=np.where(hole[...,None],b,F)
    m=F.mean(-1,keepdims=True); f=mid*k; return F*(np.sqrt(m*m+f*f*np.clip(1.6-m/mid,0,1)**2)/np.maximum(m,1e-4))
def clean_floor(L):
    """the two last rows lie under the low wall, where dark is divided by dark: carry the row in front of it on"""
    L=np.nan_to_num(L.astype(np.float32)).copy(); L[-2:]=L[-3]; return np.minimum(L,1.16)
def clean_ledge(L):
    """what stands on the wall covers it completely, and there the measurement says nothing: grow the light around it in; single odd texels follow their neighbours"""
    L=np.nan_to_num(L.astype(np.float32)).copy(); Y=np.array([.2126,.7152,.0722],np.float32); m=L@Y; hole=m<.16; lab=cv2.distanceTransformWithLabels(hole.astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)[1]; ids=np.zeros(lab.max()+1,int); ids[lab[~hole]]=np.flatnonzero(~hole.ravel()); F=L.reshape(-1,3)[ids[lab]]; F=np.where(hole[...,None],cv2.GaussianBlur(F,(0,0),1.6),F)
    for k in range(2):
        med=np.stack([cv2.medianBlur(F[...,c],5) for c in range(3)],-1); mm,fm=med@Y,F@Y; bad=(np.abs(np.log(np.maximum(F,1e-3)/np.maximum(fm,1e-3)[...,None])-np.log(np.maximum(med,1e-3)/np.maximum(mm,1e-3)[...,None])).max(-1)>.10)|(fm<.72*mm)|(fm>1.35*mm); F=np.where(bad[...,None],med,F)
    return F
def sheet(name,tiles,s=1.16,q=80,mobile=True):
    """several hours one above the other in a single picture"""
    a=np.concatenate(tiles); img(name,enc_light(a,s),q,mobile); out['light'][name]=[s,len(tiles)]
def mend(L):
    """where a puri leans on the bowl the measurement sat inside the bread and saw nothing. Steel that close to bread mirrors bread: gold, and dim"""
    from scipy.spatial import cKDTree
    L=np.nan_to_num(L.astype(np.float32)).copy(); h,w=L.shape[:2]; m=L@np.array([.2126,.7152,.0722],np.float32); P,s,M=Z['bowl_prof'],Z['bowl_s'],np.array(J['objects']['bowl']['matrix']); v=(np.arange(h)+.5)/h; th=(np.arange(w)+.5)/w*2*np.pi; r,z=np.interp(v,s,P[:,0]),np.interp(v,s,P[:,1])
    X=np.stack([r[:,None]*np.cos(th)+M[0,3],r[:,None]*np.sin(th)+M[1,3],np.broadcast_to(z[:,None]+M[2,3],(h,w))],-1); bread=np.concatenate([Z[k+'_pos'].reshape(-1,3)@np.array(o['matrix'])[:3,:3].T+np.array(o['matrix'])[:3,3] for k,o in J['objects'].items() if k.startswith('bread')]); d=cKDTree(bread).query(X.reshape(-1,3),workers=-1)[0].reshape(h,w)
    keep=((m<.013)&(d<.055)).astype(np.uint8); keep[:int(.455*h)]=0; keep[int(.70*h):]=0
    if keep.sum()<60: return L
    keep=cv2.dilate(keep,np.ones((3,7),np.uint8)); q=1.4; e=(np.clip(L/q,0,1)**(1/2.2)*255).astype(np.uint8); wide=np.concatenate([e[:,-64:],e,e[:,:64]],1); k=np.concatenate([keep[:,-64:],keep,keep[:,:64]],1); g=(cv2.inpaint(wide,k,9,cv2.INPAINT_TELEA)[:,64:-64].astype(np.float32)/255)**2.2*q
    f=np.clip(cv2.GaussianBlur(keep.astype(np.float32),(0,0),2.)*1.7,0,1)[...,None]*keep[...,None]; gold=np.array([.200,.118,.046],np.float32); print('   steel under the bread mended:',int(keep.sum()),'points of',h*w); return L*(1-f)+f*(np.minimum(g,.9)*.42+gold)
def past_the_edge(L,rim=6):
    """the pool of gravy ends, its picture does not: carry the light on over the edge, or the black around it creeps up the slope"""
    L=np.nan_to_num(L.astype(np.float32)).copy(); m=L@np.array([.2126,.7152,.0722],np.float32); mid=np.median(m[m>.2*np.percentile(m,95)]); dark=(m<mid*.45).astype(np.uint8); n,lab=cv2.connectedComponents(dark,connectivity=4)
    b=np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]]); out_=np.isin(lab,np.unique(b[b>0])); out_=cv2.dilate(cv2.morphologyEx(out_.astype(np.uint8),cv2.MORPH_OPEN,np.ones((5,5),np.uint8)),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*rim+1,)*2))>0; good=(~out_)&(m>mid*.72)
    lab=cv2.distanceTransformWithLabels((~good).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)[1]; ids=np.zeros(lab.max()+1,int); ids[lab[good]]=np.flatnonzero(good.ravel()); F=cv2.GaussianBlur(L.reshape(-1,3)[ids[lab]],(0,0),5.); k=cv2.GaussianBlur(out_.astype(np.float32),(0,0),1.5)[...,None]
    print('   light carried past the edge:',int(out_.sum()),'points of',out_.size); return L*(1-k)+F*k
def lathe_rows(P,s,n,step=.055,turn=9):
    """keep the rows a smooth edge needs, no more"""
    k=[0]; a=np.unwrap(np.arctan2(n[:,1],n[:,0]))
    for i in range(1,len(P)-1):
        if abs(a[i+1]-a[k[-1]])>math.radians(turn) or np.linalg.norm(P[i+1]-P[k[-1]])>step: k.append(i)
    k.append(len(P)-1); return [[round(float(v),5) for v in (P[i,0],P[i,1],s[i],n[i,0],n[i,1])] for i in k]
import math
def vlight(nm): a,b=f32(nm+'_s0'),f32(nm+'_s1'); s=scale_of(a,b); return enc_light(a,s),enc_light(b,s),s
if W in 'bpr':
    out.update(times=J['hours'],steps=J['steps'],region=J['region'],eye=J['eye'],ledge=J['ledge'])
    # ------------------------------------------------ metal
    for nm in ('plate','bowl'):
        if nm+'_prof' in Z: K.add(name=nm,kind='metal',rows=lathe_rows(Z[nm+'_prof'],Z[nm+'_s'],Z[nm+'_nrm']),matrix=[round(float(x),6) for x in np.asarray(J['objects'][nm]['matrix']).T.ravel()]); fix=mend if nm=='bowl' else (lambda a:a); light(f'{W}_{nm}',fix(f32(nm+'_s0')),fix(f32(nm+'_s1')),q=88,mobile=False,metal=True)
    if has('plate_np'): img(f'{W}_plate_np',enc_light(shine(f32('plate_np'),out['light'][f'{W}_plate']),out['light'][f'{W}_plate']),88,False)
    if os.environ.get('ONLY')=='metal': print(out['light']); sys.exit()
    pr=[k for k in J['objects'] if k.startswith('kat') and has(k+'_p')]
    if pr:
        tiles=[f32(k+'_p') for k in pr]; s=scale_of(*tiles,p=99.6); img(f'{W}_props',enc_light(np.concatenate(tiles),s),86); K.add(name='props',kind='props',rows=lathe_rows(Z['kat_prof'],Z['kat_s'],Z['kat_nrm']),at=[[round(J['objects'][k]['matrix'][i][3],4) for i in range(3)] for k in pr]); out.update(props=dict(scale=s,base=J['baseP'],eye=J['eyeP'],hour=J['hourP']))
    # ------------------------------------------------ bread
    for nm in [k for k in J['objects'] if k.startswith('bread')]:
        o=J['objects'][nm]; P=clear_of_steel(Z[nm+'_pos'].astype(float),np.array(o['matrix'])); K.grid(nm,'bread',P,o['matrix'],bits=12 if W=='b' else 11,tri='octa',flip=not facing(P,P),uv='octa',map=o['map'],pose=[round(x,5) for x in o['pose']]); has(nm+'_s0') and light(f'{W}_{nm}',f32(nm+'_s0'),f32(nm+'_s1'),q=84,holes=True)
    # ------------------------------------------------ chole
    G=Z['gravy_pos']; mask=Z['gravy_in'].astype(bool) if has('gravy_in') else None;
    if mask is not None:
        # the pool of gravy ends in a smooth line, not in the steps of the grid: points beside the line move onto it, down to the plate
        from scipy.ndimage import distance_transform_edt as edt,map_coordinates as mc,gaussian_filter as gf
        g_=F2.plate_gravy(900,*F2.plate_chole()); I=g_['inside']; Pf=g_['P']; h_=Pf[0,1,0]-Pf[0,0,0]; sd=gf(np.where(I,edt(I)-.5,.5-edt(~I)),2.); gy,gx=np.gradient(sd); G=G.copy(); step=G[0,1,0]-G[0,0,0]; at=[(G[...,1]-Pf[0,0,1])/(Pf[1,0,1]-Pf[0,0,1]),(G[...,0]-Pf[0,0,0])/h_]
        d_=mc(sd,at,order=1,mode='nearest')*h_; nx=mc(gx,at,order=1,mode='nearest'); ny=mc(gy,at,order=1,mode='nearest'); l_=np.maximum(np.hypot(nx,ny),1e-6); move=(d_<step*.30)&(d_>-step*1.45); G[...,0]=np.where(move,G[...,0]-nx/l_*d_,G[...,0]); G[...,1]=np.where(move,G[...,1]-ny/l_*d_,G[...,1]); G[...,2]=np.where(move,F2.FLOOR-.006,G[...,2]); print('  gravy: points moved onto the line',int(move.sum()),'of',int(mask.sum())); mask=mask|move
    K.grid('gravy','gravy',G,None,bits=12,tri='octa' if mask is None else 'plain',flip=not facing(G,[0,0,1.]),mask=mask,uv='octa' if mask is None else (Z['gravy_u'],Z['gravy_v']),map='gravy_b' if W in 'bp' else 'gravy_r'); on=(lambda q:q) if mask is None else past_the_edge; light(f'{W}_gravy',on(f32('gravy_s0')),on(f32('gravy_s1')),q=82)
    if os.environ.get('ONLY')=='gravy': print(out['light'].get(f'{W}_gravy')); sys.exit()
    L=Z['chick_list']; n=len(L); l0,l1,s=vlight('chick'); t=lambda a:np.round(np.clip(a,0,1)*255).astype(np.int64).reshape(n,17,17,-1); st=Z['chick_stain'].reshape(n,17,17); hid=st<0; q=np.concatenate([t(l0),t(l1),t(np.maximum(st,0))],-1)
    # what lies under the gravy is not drawn; there the values just continue their neighbours
    for i in range(n):
        if hid[i].any() and not hid[i].all(): m=hid[i]; lab=cv2.distanceTransformWithLabels(m.astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)[1]; ids=np.zeros(lab.max()+1,int); ids[lab[~m]]=np.flatnonzero(~m.ravel()); q[i]=q[i].reshape(-1,7)[ids[lab]]
    shapes=np.stack([F2.chickpea(17,k)['P'] for k in range(7)]); K.add(name='chick',kind='chick',count=n,shape=K.g2(shapes,9),list=[[int(r[0]),*[round(float(x),4) for x in r[1:]]] for r in L],v=K.planes2(q),hid=K._add(np.packbits(hid.ravel().astype(np.uint8),bitorder='little').tobytes()),ls=s,flip=int(not facing(shapes[0],shapes[0])))
    # ------------------------------------------------ garnish
    if has('garnish_pos'):
        parts=[q[0].shape[:2] for q in kit.onion_web((0,0,0),0,.27,.18)+kit.lemon_web((0,0,0),0)]; V,U,N=Z['garnish_pos'],Z['garnish_uv'],Z['garnish_nrm']; assert sum(a*b for a,b in parts)==len(V); c=0; F=Z['garnish_idx']; lo,hi=V.min(0),V.max(0)
        # the peel is a little uneven, the cut faces are not: tuck its edges under them, or the dark plate shows through the joint
        S=np.cumsum([0]+[a*b for a,b in parts]); last=len(parts)-1; face=V[S[last-2]:S[last-1]].reshape(*parts[last-2],3); mid=face[:,0].mean(0); V=V.copy(); P=V[S[last]:].reshape(*parts[last],3).copy(); Q=P.copy()
        inward=lambda p,c,d:p+(c-p)*(d/np.linalg.norm(c-p,axis=-1,keepdims=True)); Q[0]=inward(P[0],mid,.008)+(P[1]-P[0])*.35; m=(P[1:,:1]+P[1:,-1:])*.5
        for j,k in ((0,1),(-1,-2)): Q[1:,j]=inward(P[1:,j],m[:,0]+1e-6,np.minimum(.008,.4*np.linalg.norm(P[1:,j]-m[:,0],axis=-1,keepdims=True)))+(P[1:,k]-P[1:,j])*.35
        V[S[last]:]=Q.reshape(-1,3)
        for i,(a,b) in enumerate(parts):
            k=slice(c,c+a*b); f=F[(F>=c).all(1)&(F<c+a*b).all(1)]-c; same=(f[0]==np.array([0,b,b+1,1])).all(); K.add(name=f'garnish{i}',kind='patch',grid=[a,b],flip=int(same),p=K.g2(V[k].reshape(a,b,3),11,lo,hi),t=K.g2(U[k].reshape(a,b,2),12,(0,0),(1,1)),n=K.g2(N[k].reshape(a,b,3),7,(-1,-1,-1),(1,1,1)),wet=int(i>2)); c+=a*b
        light(f'{W}_garnish',plain_light(f32('garnish_s0'),J['base0']),plain_light(f32('garnish_s1'),J['base1']),q=88)
    l0,l1,s=vlight('leaves'); U=Z['leaves_uv']; K.mesh('leaves','leaf',Z['leaves_pos'],Z['leaves_idx'],None,normal=(Z['leaves_nrm'],'nrm'),color=(lin2srgb(Z['leaves_col']),'u8'),l0=(l0,'u8'),l1=(l1,'u8'),uv=(U,'uv'),piv=(Z['leaves_piv'][Z['leaves_id'].astype(int)],'pos'),pid=(Z['leaves_id'],'id')).update(ls=s)
    # ------------------------------------------------ rice
    if has('rice_pos'):
        quat_mats=lambda q:np.stack([np.stack([1-2*(q[:,1]**2+q[:,2]**2),2*(q[:,0]*q[:,1]-q[:,2]*q[:,3]),2*(q[:,0]*q[:,2]+q[:,1]*q[:,3])],-1),np.stack([2*(q[:,0]*q[:,1]+q[:,2]*q[:,3]),1-2*(q[:,0]**2+q[:,2]**2),2*(q[:,1]*q[:,2]-q[:,0]*q[:,3])],-1),np.stack([2*(q[:,0]*q[:,2]-q[:,1]*q[:,3]),2*(q[:,1]*q[:,2]+q[:,0]*q[:,3]),1-2*(q[:,0]**2+q[:,1]**2)],-1)],1)
        V=F2.grain(7,6); n=len(Z['rice_pos']); Gn=grid_normals(V); c=V.mean(1,keepdims=True); Gn=Gn*np.sign((Gn*(V-c)).sum(-1,keepdims=True)+1e-12); q=Z['rice_quat']; turn=lambda q,v:v+2*np.cross(q[:,None,:3],np.cross(q[:,None,:3],v)+q[:,None,3:]*v)
        N=turn(q,np.broadcast_to(Gn.reshape(-1,3),(n,42,3))); half=np.abs(V[...,0]).max(); E=np.broadcast_to(V.reshape(-1,3)[:,0]/half,(n,42)); X=np.concatenate([np.ones((n,42,1)),N,E[...,None]],-1); fits=[]
        # measured only where the camera can see a grain (bake_set.py); a point that is black sits inside a neighbour and says nothing
        at,Y=Z['rice_at'],np.array([.2126,.7152,.0722]); pin=[Z['rice_s'+i].astype(np.float32) for i in '01']; ok=(pin[0]@Y>.03)&(pin[1]@Y>.03); at=at[ok]; w_=np.full(n*42,1e-5); w_[at]=Z['rice_see'][ok]; w_=w_.reshape(n,42); own=np.bincount(at//42,minlength=n); shown=np.bincount(Z['rice_at']//42,weights=Z['rice_see'],minlength=n); print('  rice: grains with fewer than 3 points',int((own<3).sum()),'of',n,'never in view',int((shown<=0).sum()),'hardly',int((shown<.25).sum()))
        from scipy.spatial import cKDTree
        tree=cKDTree(Z['rice_pos']); good=np.flatnonzero(w_.sum(1)>.5); _,near=cKDTree(Z['rice_pos'][good]).query(Z['rice_pos'],8); near=good[near]
        for p_ in pin:
            L=np.zeros((n*42,3)); L[at]=p_[ok]; L=L.reshape(n,42,3); lum_=L@Y; tot=w_.sum(1)
            mean=(L*w_[...,None]).sum(1); soft=np.stack([(mean[near][...,c]).sum(1) for c in range(3)],-1)/np.maximum(tot[near].sum(1),1e-3)[:,None]      # what the grains around it receive
            few=1/(1+tot*2.2); m0=soft@Y                                                       # a grain seen at one point only leans on its neighbours
            A=np.einsum('nk,nki,nkj->nij',w_,X,X); b_=np.einsum('nk,nki,nk->ni',w_,X,lum_); D=np.zeros((n,5)); D[:,0]=.35; D[:,1:]=.30; A+=D[:,:,None]*np.eye(5); b_[:,0]+=.35*m0
            w=np.linalg.solve(A,b_[...,None])[...,0]; lean=np.clip(1-tot/1.2,0,1); m=np.maximum(w[:,0],(.30+.45*lean)*m0+.02); col=mean/np.maximum(tot,1e-3)[:,None]*(1-few)[:,None]+soft*few[:,None]; col=col*(m/np.maximum(col@Y,1e-4))[:,None]; g=w[:,1:]/m[:,None]; g*=np.minimum(1,1.9/np.maximum(np.linalg.norm(g,axis=1,keepdims=True),1e-6)); fits.append((col,g))
            print('  rice: light in view',round(float((lum_*w_).sum()/w_.sum()),3),'left over',round(float(np.sqrt((((np.einsum('nki,ni->nk',X,w)-lum_)**2)*w_).sum()/w_.sum())),3),'grain by grain',np.percentile(m,[2,25,50,75,98]).round(2).tolist())
        o=np.lexsort((np.floor(Z['rice_pos'][:,1]/.12),np.floor(Z['rice_pos'][:,0]/.12))); o=o[shown[o]>.12]; from scipy.spatial.transform import Rotation; at_,R_,out_=tidy(V,quat_mats(q),Z['rice_scale'],Z['rice_pos'],Z['plate_prof'],np.array(J['objects']['plate']['matrix'])[:3,3]); q=Rotation.from_matrix(R_).as_quat(); o=o[~out_[o]]; n=len(o); print('  rice: grains kept',n); s=scale_of(fits[0][0],fits[1][0]); sc=Z['rice_scale']; out['grain']=float(half)
        for nm,(a,b) in (('grain',(7,6)),('grainS',(5,5))): g=F2.grain(a,b); g_n=grid_normals(g); cc=g.mean(1,keepdims=True); sg=np.sign((g_n*(g-cc)).sum()); K.grid(nm,'grain',g,None,bits=10,flip=bool(sg<0),normal=1)
        K.inst('rice','rice',n,ipos=(at_[o],'pos'),iquat=(q[o],'nrm'),iscale=((sc[o]-sc.min())/(np.ptp(sc)+1e-9),'u8'),icol=(lin2srgb(Z['rice_col'][o]),'u8'),il0=(enc_light(fits[0][0][o],s),'u8'),il1=(enc_light(fits[1][0][o],s),'u8'),ig0=(fits[0][1][o]/2,'nrm'),ig1=(fits[1][1][o]/2,'nrm')).update(ls=s,span=[round(float(sc.min()),4),round(float(np.ptp(sc)),4)])
        under=[]
        for (c_,_),nm in zip(fits,('ricebase_s0','ricebase_s1')):
            _,k_=tree.query(Z['ricebase_pos'],14); b_=np.median(c_[k_],1)*.40; under.append(np.maximum(f32(nm),b_).astype(np.float32))      # it only shows in the gaps, and a gap between white grains is a soft grey, never a black dot
        s=scale_of(*under); l0,l1=enc_light(under[0],s),enc_light(under[1],s); V,F=Z['ricebase_pos'],Z['ricebase_idx']; T=np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]); nr=np.zeros_like(V); fn=np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]); [np.add.at(nr,T[:,i],fn) for i in range(3)]; nr/=np.maximum(np.linalg.norm(nr,axis=1,keepdims=True),1e-9); up=nr[:,2].mean()>0; K.mesh('ricebase','vert',V,F if up else F[:,::-1],None,normal=(nr if up else -nr,'nrm'),color=(np.full((len(V),3),lin2srgb(np.array([1.,.96,.88])*.93)),'u8'),l0=(l0,'u8'),l1=(l1,'u8')).update(ls=s)
    if W=='p' and os.path.exists('data/fall.json'):
        fr=np.array(json.load(open('data/fall.json'))['frames'],np.float32); a,b=fr.shape[:2]; K.add(name='fall',kind='anim',frames=a,objects=b,v=K.g2(fr.reshape(a,b*7,1),14,(-6.,),(6.,)))
    # ------------------------------------------------ the name, the counter's shadows, the ledge (one set of files for wide screens, one for upright ones)
    for t in 'LS':
        if f'floor{t}_0' in Z:
            tl=[clean_floor(f32(f'floor{t}_{k}')) for k in range(len(J['steps']))]+([clean_floor(f32(f'floor{t}_np'))] if has(f'floor{t}_np') else []); sheet(f'{W}_floor{t}',tl,1.16,80,mobile=t=='S')
            sheet(f'{W}_ledge{t}',[clean_ledge(f32(f'ledge{t}_{i}')) for i in (0,1)],1.3,84,False)
        if f'name{t}_s0' in Z:
            P=Pack2(); o=J['objects']['name'+t]; V,F=Z[f'name{t}_pos'],Z[f'name{t}_idx']; P.mesh('name'+t,'name',V,F,o['matrix'],uv=(Z[f'name{t}_uv'],'uv')).update(width=round(o['width'],4),z=o['z']); P.write(f'{W}{t}.bin'); light(f'{W}_name{t}',soft_floor(f32(f'name{t}_s0')),soft_floor(f32(f'name{t}_s1')),q=84,mobile=False)
elif W=='k':
    out.update({k:J[k] for k in('times','zc','kc','oilr','loaf','region','ring','eye')})
    # only the wall between the oil and the outer curve is ever seen: keep that band, at full precision, and drop the rest of the pan
    r0,r1=192,368; uv=Z['kadhai_uv'].copy(); F=Z['kadhai_idx']; v=uv[:,1]*512; F=F[((v[F]>=r0)&(v[F]<=r1)).all(1)]; uv[:,1]=np.clip((v-r0)/(r1-r0),0,1)
    def band(n): a=f32(n); lit=int(np.argmax(a[r0:r1].mean((1,2))>1e-4))+r0+1; a[:lit]=a[lit]*np.linspace(.45,.8,lit)[:,None,None]; return a[r0:r1]
    prof=Z['kad_prof']; s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(prof,axis=0),axis=1))]; s/=s[-1]; k=np.where((s*512>=r0-3)&(s*512<=r1+3))[0]; t=np.gradient(prof,axis=0); pn=np.stack([t[:,1],-t[:,0]],1); pn/=np.linalg.norm(pn,axis=1,keepdims=True); g=np.asarray(Z['kadhai_nrm']).reshape(257,-1,3)[0]; i=len(g)//2; 
    if pn[2*i]@[g[i,0],g[i,2]]<0: pn=-pn
    K.add(name='kadhai',kind='pan',rows=lathe_rows(prof[k],np.clip((s[k]*512-r0)/(r1-r0),0,1),pn[k],step=.12,turn=8)); light('k_kadhai',band('kadhai_s0'),band('kadhai_s1'),q=95,mobile=False,own=True)
    a,b=f32('iron_s0'),f32('iron_s1'); s=[scale_of(a),scale_of(b)]; K.mesh('iron','iron',Z['iron_pos'],Z['iron_idx'],None,normal=(Z['iron_nrm'],'nrm'),l0=(enc_light(a,s[0]),'u8'),l1=(enc_light(b,s[1]),'u8')).update(ls=s)
    P=Z['loaf_pos']; K.grid('loaf','loaf',P,None,bits=12,tri='octa',flip=not facing(P,P),uv='octa'); light('k_loaf',f32('loaf_s0'),f32('loaf_s1'),q=85,holes=True,own=True); light('k_oil',f32('oil_s0'),f32('oil_s1'),q=84,mobile=False,own=True); t=[f32('table_s0').copy(),f32('table_s1').copy()]
    # nobody sees the burner under the pan: what lies there would only cost the open counter its precision
    n=t[0].shape[0]; y,x=np.mgrid[0:n,0:n]; r=np.hypot(x-(n-1)/2,y-(n-1)/2); under=r<.168*n; rim=(r>=.168*n)&(r<.18*n)
    for q in t: q[under]=q[rim].mean(0); q[:]=cv2.GaussianBlur(q,(0,0),1.2)
    print('   counter, brightest',[round(float(np.percentile(q,99.8)),3) for q in t]); sheet('k_table',t,float(max(np.percentile(q,99.9) for q in t))*1.03,92,False)
K.write(W+'.bin',**out); json.dump(sizes,open(f'sizes2_{W}.json','w')); print(W,'desktop',round(sum(v for k,v in sizes.items() if '.m.' not in k)/1e3),'KB; phones',round(sum(v for k,v in sizes.items() if not (k.replace('.webp','.m.webp') in sizes))/1e3),'KB'); print(sizes)
