"""Procedural food modelling helpers. Units: 1 = 10 cm."""
import numpy as np
from scipy.spatial import cKDTree

# ------------------------------------------------------------------ noise
_P=np.random.RandomState(7).permutation(256); _P=np.concatenate([_P,_P,_P]).astype(np.int32)
_G=np.random.RandomState(11).normal(size=(256,3)); _G/=np.linalg.norm(_G,axis=1,keepdims=True); _G=_G.astype(np.float32)
def perlin(p):
    p=np.asarray(p,np.float32); i=np.floor(p).astype(np.int32); f=p-i; i&=255
    u=f*f*f*(f*(f*6-15)+10); r=0
    for dx in (0,1):
        wx=u[...,0] if dx else 1-u[...,0]
        for dy in (0,1):
            wy=u[...,1] if dy else 1-u[...,1]
            for dz in (0,1):
                wz=u[...,2] if dz else 1-u[...,2]
                h=_P[_P[_P[i[...,0]+dx]+i[...,1]+dy]+i[...,2]+dz]&255
                g=_G[h]; r=r+wx*wy*wz*(g[...,0]*(f[...,0]-dx)+g[...,1]*(f[...,1]-dy)+g[...,2]*(f[...,2]-dz))
    return r*1.5
def fbm(p,oct=4,lac=2.03,gain=.5):
    a,s,t=1.,0.,0.; p=np.asarray(p,np.float32)
    for o in range(oct): s=s+a*perlin(p+17.3*o); t+=a; a*=gain; p=p*lac
    return s/t
def ridged(p,oct=3):
    a,s,t=1.,0.,0.; p=np.asarray(p,np.float32)
    for o in range(oct): s=s+a*(1-np.abs(perlin(p+9.1*o))*2); t+=a; a*=.5; p=p*2.07
    return s/t
def sstep(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def mix(a,b,t): return a+(b-a)*t

# ------------------------------------------------------------------ octahedral sphere parametrisation (one square map per loaf)
def octa_dirs(n):
    """n x n grid -> unit directions, z up; lower hemisphere folds to the corners"""
    g=np.linspace(-1,1,n,dtype=np.float64); u,v=np.meshgrid(g,g)
    z=1-np.abs(u)-np.abs(v); x=np.where(z<0,(1-np.abs(v))*np.sign(u+1e-12),u); y=np.where(z<0,(1-np.abs(u))*np.sign(v+1e-12),v)
    d=np.stack([x,y,z],-1); return d/np.linalg.norm(d,axis=-1,keepdims=True)
def grid_faces(n,m=None):
    m=m or n; a=np.arange(n*m).reshape(n,m)
    q=np.stack([a[:-1,:-1],a[:-1,1:],a[1:,1:],a[1:,:-1]],-1).reshape(-1,4); return q
def grid_normals(P):
    du=np.gradient(P,axis=1); dv=np.gradient(P,axis=0); n=np.cross(du,dv); l=np.linalg.norm(n,axis=-1,keepdims=True); return n/np.maximum(l,1e-12)

def blisters(dirs,count,rmin,rmax,seed,keep=1.0,power=1.5,k=5,bias=None):
    """dome-shaped bumps scattered on the unit sphere. returns height 0..1 (max of domes) and id-random"""
    rs=np.random.RandomState(seed); c=rs.normal(size=(count,3)); c/=np.linalg.norm(c,axis=1,keepdims=True)
    if bias is not None: c=c[bias(c,rs)]
    rad=rs.uniform(rmin,rmax,len(c)); amp=rs.uniform(.45,1,len(c))*(rs.uniform(size=len(c))<keep)
    d,i=cKDTree(c).query(dirs.reshape(-1,3),k=k,workers=-1)
    h=amp[i]*np.maximum(0,1-(d/rad[i])**2)**power
    j=h.argmax(1); return h.max(1).reshape(dirs.shape[:2]),i[np.arange(len(j)),j].reshape(dirs.shape[:2])

def srgb2lin(c): c=np.asarray(c,float); return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def lin2srgb(c): c=np.clip(c,0,None); return np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
def hexl(h): h=h.lstrip('#'); return srgb2lin([int(h[i:i+2],16)/255 for i in(0,2,4)])
def ramp(t,stops):
    ts=[s[0] for s in stops]; cs=np.array([hexl(s[1]) for s in stops]); return np.stack([np.interp(t,ts,cs[:,k]) for k in range(3)],-1)

# ------------------------------------------------------------------ fried bread
def bread(n,kind='bhatura',seed=1,soft=1.):
    """returns dict(P,N,col,rough,brown) on an n x n octahedral grid. soft<1: freshly puffed, fewer creases (same blisters, same browning)"""
    D=octa_dirs(n); x,y,z=D[...,0],D[...,1],D[...,2]; s=seed*13.7
    th=np.arctan2(y,x); lat=np.arcsin(np.clip(z,-1,1)); ring=np.stack([np.cos(th),np.sin(th),np.full_like(th,s)],-1)
    big=kind=='bhatura'
    R=(1.06 if big else .57); Ht=(.72 if big else .50); Hb=(.15 if big else .18)
    ov=(.085 if big else .03)
    Rt=R*(1+ov*np.cos(2*(th-seed))+(.05 if big else .02)*perlin(ring*1.4)+(.022 if big else .010)*perlin(ring*4.))
    c,sn=np.cos(lat),np.sin(lat); up=sn>0; asn=np.abs(sn)
    # dome balloons out of a thinner lip: height grows slowly at the rim, then fast
    e=np.where(up,1.04 if big else 1.02,.8)
    rr=np.abs(c)**(.95 if big else .97); zz=np.sign(sn)*asn**e
    lip=np.exp(-((z-.01)/.07)**2); neck=np.exp(-((z-.19)/.10)**2)
    rr=rr+(.075 if big else .040)*lip*(.75+.6*perlin(ring*2.3))-(.040 if big else .022)*neck
    H=np.where(up,Ht,Hb)
    lean=1+(.20 if big else .07)*soft*perlin(np.stack([x*1.1+s,y*1.1,z*0+1.7],-1))*2
    P=np.stack([Rt*rr*np.cos(th),Rt*rr*np.sin(th),H*zz*np.where(up,lean,1)],-1)
    N=grid_normals(P); N=N*np.sign((N*D).sum(-1,keepdims=True)+1e-9)
    top=sstep(-.05,.30,z); rim=np.exp(-((z-.03)/.13)**2)
    lump=fbm(D*(1.6 if big else 1.5)+s,3)
    d=(.095 if big else .030)*lump*top*soft
    if big:
        f=ridged(D*np.array([1.35,1.35,1.0])+s+3.1,2); d-=.034*sstep(.66,.98,f)*top*soft
        w=np.stack([np.cos(th)*3.2+s,np.sin(th)*3.2,z*1.2],-1); d+=.034*perlin(w)*np.exp(-((z-.16)/.2)**2)
    else:
        w=np.stack([np.cos(th)*4.2+s,np.sin(th)*4.2,z*1.2],-1); d+=.012*perlin(w)*np.exp(-((z-.14)/.16)**2)
    # blisters, four sizes. sizes are angular; the big loaf gets more of them
    b1,_=blisters(D,150 if big else 46,.07,.16,seed+1,.6,1.7)
    b2,_=blisters(D,2600 if big else 1000,.019,.044,seed+2,.7 if big else .45,1.5)
    b3,_=blisters(D,27000 if big else 9000,.006,.0145,seed+3,.8 if big else .55,1.25)
    clump=sstep(-.35,.4,fbm(D*3.1+s+40,3)); clump2=sstep(-.3,.3,fbm(D*5.3+s+80,2))
    a1,a2,a3=(.024,.0150,.0064) if big else (.010,.0075,.0034)
    d+=a1*b1*top+a2*b2*(.35+.65*clump)*(.25+.75*top)+a3*b3*(.35+.65*clump2)*(.35+.65*top)
    fine=fbm(D*46+s,3); d+=(.0019 if big else .0012)*fine
    P=P+N*d[...,None]
    N=grid_normals(P); N=N*np.sign((N*D).sum(-1,keepdims=True)+1e-9)
    # browning: blister tops touched the oil longest, the lip stays pale
    low=fbm(D*1.9+s+11,3); mid=fbm(D*6.5+s+23,3); hi=fbm(D*21+s+31,2)
    t=(.30 if big else .42)+.30*low+.17*mid+.07*hi+.16*b1*top+.30*b2*(.3+.7*clump)+.13*b3
    t+=.10*sstep(.35,1,z)-(.30 if big else .20)*rim*(.65+.5*perlin(ring*3))
    t-=.07*(1-top)
    spots,_=blisters(D,420 if big else 130,.010,.030,seed+5,.30,.9); t+=.22*spots*top*np.clip(.5+mid*2,0,1)
    t=np.clip(t,0,1.1)
    col=ramp(t,[(0,'#f9e3ae'),(.16,'#f4cf82'),(.34,'#ebb04c'),(.52,'#dc9029'),(.70,'#c26e18'),(.86,'#994c10'),(1.05,'#6a300a')])
    col*=(1+.06*mid)[...,None]
    rough=np.clip(.56+.10*perlin(D*9+s)-.08*b2-.05*b3+.05*fine,.30,.75)
    return dict(P=P,N=N,col=np.clip(col,0,1),rough=rough,brown=t,D=D,thin=np.clip(.35+.5*rim+.3*b1,0,1))

# ------------------------------------------------------------------ chickpea
def chickpea(n,seed):
    D=octa_dirs(n); rs=np.random.RandomState(seed); s=seed*5.1
    b=np.array([1.,0,0]); ca=(D*b).sum(-1); ang=np.arccos(np.clip(ca,-1,1))
    plane=D[...,1]                                   # seam plane through the beak
    r=1+.05*fbm(D*1.6+s,2)
    r+=.20*np.exp(-(ang/.36)**2)*(1+.25*rs.normal())            # beak
    r-=.075*np.exp(-(plane/.10)**2)*sstep(-.9,.55,ca)*(1-np.exp(-(ang/.22)**2))*np.where(D[...,2]>-.2,1,.35)
    r-=.05*np.exp(-((ang-.62)/.20)**2)               # waist under the beak
    wr=ridged(D*np.array([3.2,4.2,4.2])+s,3); r-=.020*sstep(.55,.95,wr)
    r+=.006*fbm(D*18+s,2)
    P=D*r[...,None]*np.array([1.06,.96,.94])
    crease=np.clip(np.exp(-(plane/.09)**2)*sstep(-.6,.6,ca)+.5*sstep(.6,.95,wr),0,1)
    t=np.clip(.45+.35*fbm(D*2.2+s+3,3)+.45*crease,0,1)
    col=ramp(t,[(0,'#dba35c'),(.35,'#c98743'),(.65,'#ac6429'),(1,'#7a3d14')])
    return dict(P=P,col=col,crease=crease)

def pack(count,rad,R,depth,seed,iters=420,level=None):
    """drop spheres into a round-bottomed bowl (position based, gravity downwards)"""
    rs=np.random.RandomState(seed); r=rs.uniform(*rad,count)
    a=rs.uniform(0,2*np.pi,count); q=np.sqrt(rs.uniform(size=count))*R*.8
    p=np.stack([q*np.cos(a),q*np.sin(a),rs.uniform(0,.9,count)],1)
    for it in range(iters):
        p[:,2]-=.006
        for _ in range(3):
            t=cKDTree(p); pr=t.query_pairs(rad[1]*2.02,output_type='ndarray')
            if len(pr):
                i,j=pr.T; d=p[i]-p[j]; l=np.linalg.norm(d,axis=1)+1e-9; o=(r[i]+r[j])*.965-l; m=o>0
                i,j,d,l,o=i[m],j[m],d[m],l[m],o[m]; c=d/l[:,None]*(o*.5)[:,None]; np.add.at(p,i,c); np.add.at(p,j,-c)
            # bowl: ellipsoid interior, z=0 at rim, -depth at the bottom
            k=np.sqrt((p[:,0]**2+p[:,1]**2)/(R-r)**2+(np.minimum(p[:,2],0)/(depth-r))**2); m=k>1
            p[m,:2]/=k[m,None]; p[m,2]=np.where(p[m,2]<0,p[m,2]/k[m],p[m,2])
    return p,r

def gravy(n,R,p,r,level,seed=3,fine=.0016):
    """gravy surface on a polar-ish square grid; climbs the chickpeas (meniscus) and films over the low ones"""
    g=np.linspace(-1,1,n); u,v=np.meshgrid(g,g)
    m=np.maximum(np.abs(u),np.abs(v)); l=np.hypot(u,v)+1e-9; X=u*m/l*R; Y=v*m/l*R           # square -> disc
    q=np.stack([X,Y,np.zeros_like(X)+seed],-1)
    h=level+.010*fbm(q*5,3)
    t=np.full(X.shape,-9.); men=np.zeros_like(X)
    for c,rad in zip(p,r):
        d2=(X-c[0])**2+(Y-c[1])**2; top=c[2]+np.sqrt(np.maximum(rad**2-d2,0)); t=np.where(d2<rad**2,np.maximum(t,top),t)
        dz=level-c[2]
        if abs(dz)<rad: w=np.sqrt(rad**2-dz**2); men=np.maximum(men,np.exp(-np.maximum(np.sqrt(d2)-w,0)/.014))
    h=h+.013*men
    film=t+.006+.002*fbm(q*20,2); cover=t<level+.022
    h=np.where(cover&(t>-5),np.maximum(h,film),h)
    rimd=(1-np.hypot(X,Y)/R)*R; h=h+.018*np.exp(-np.maximum(rimd,0)/.018)
    from scipy.ndimage import gaussian_filter
    h=gaussian_filter(h,n/900*2.2)
    h+=fine*fbm(q*42,2)
    oil=sstep(.05,.42,fbm(q*3.4+30,3)+.55*np.exp(-rimd/.07)+.25*men-.10)
    tone=np.clip(.5+.6*fbm(q*4+50,4),0,1)
    col=ramp(tone,[(0,'#5a1f08'),(.4,'#7d3210'),(.7,'#994312'),(1,'#b35a1b')])
    oc=hexl('#b8480a'); col=mix(col,oc[None,None],(oil*.55)[...,None])
    rs=np.random.RandomState(seed+9); k=2600; sp=np.stack([rs.uniform(-R,R,k),rs.uniform(-R,R,k)],1); d,i=cKDTree(sp).query(np.stack([X,Y],-1).reshape(-1,2),workers=-1)
    d=d.reshape(X.shape); i=i.reshape(X.shape); sr=rs.uniform(.0022,.0062,k)[i]; sc=np.array([hexl('#2f0f04'),hexl('#7d1206'),hexl('#c98a3a'),hexl('#4a1c08')])[rs.randint(0,4,k)[i]]
    s=sstep(1.05,.65,d/sr); col=mix(col,sc,(s*.8)[...,None]); h=h+.0018*s
    P=np.stack([X,Y,h],-1); return dict(P=P,col=col,oil=oil,rough=np.clip(.30-.20*oil+.08*s,.06,.5))

# ------------------------------------------------------------------ garnish
def tube_faces(nt,nc):
    a=np.arange(nt*nc).reshape(nt,nc); return np.stack([a[:-1,:-1],a[1:,:-1],a[1:,1:],a[:-1,1:]],-1).reshape(-1,4)

def coriander(seed,nr=26,nt=150,size=.16):
    """one three-lobed leaf, polar grid"""
    rs=np.random.RandomState(seed); t=np.linspace(-1,1,nt); ang=t*np.radians(128); rho=np.linspace(0,1,nr); A,Q=np.meshgrid(ang,rho,indexing='ij')
    lob=np.zeros_like(ang)
    for c,wd,am in((0,.50,1.),(-1.22,.50,.84),(1.22,.50,.84)): lob=np.maximum(lob,am*np.exp(-np.abs((ang-c)/wd)**2.6))
    teeth=np.zeros_like(ang)
    for c,am in((0,1),(-1.22,.9),(1.22,.9)):
        for k,o in enumerate((-.36,-.15,.0,.15,.36)): teeth=np.maximum(teeth,am*(1-.14*abs(k-2))*np.exp(-((ang-c-o-rs.normal()*.015)/.062)**2))
    r=size*(.16+.62*lob*(.62+.38*teeth)+.16*teeth*lob)
    X=Q*r[:,None]*np.cos(A); Y=Q*r[:,None]*np.sin(A)
    vein=np.zeros_like(X)
    for c in(0,-1.22,1.22): vein=np.maximum(vein,np.exp(-((A-c)*Q*r[:,None]/.0035)**2))
    for c in(0,-1.22,1.22):
        for o in(-.36,-.15,.15,.36): vein=np.maximum(vein,.6*np.exp(-((A-c-o*np.clip((Q-.35)/.65,0,1))*Q*r[:,None]/.0028)**2)*sstep(.3,.45,Q))
    q=np.stack([X*9+seed,Y*9,X*0],-1)
    Z=.030*fbm(q,2)*Q+(.035*Q**2)*np.cos(A*3)*.5-.45*(X**2)/size*.5-.0035*vein+.10*rs.normal()*Y*X/size
    g=np.clip(.45+.5*fbm(q*2.1+5,3)+.25*(1-Q),0,1); col=ramp(g,[(0,'#2c5e12'),(.5,'#4a8a1e'),(1,'#7bb03a')]); col=mix(col,hexl('#a9cf6b')[None,None],(vein*.55)[...,None])
    return dict(P=np.stack([X,Y,Z],-1),col=col)
def polar_faces(nt,nr): return tube_faces(nt,nr)


def rice_grain(nt=14,nc=9,L=.082,r=.0102,bend=.10,seed=0):
    t=np.linspace(0,1,nt); ph=np.linspace(0,2*np.pi,nc); T,F=np.meshgrid(t,ph,indexing='ij')
    w=np.clip(np.sin(np.pi*np.clip(T,.0,1))**.42*(1-.12*T),0,1); w[0]=w[-1]=0
    x=(T-.5)*L; z=-bend*L*((2*T-1)**2-.33)
    return np.stack([x,w*r*1.12*np.cos(F),z+w*r*.90*np.sin(F)*(1+.10*np.cos(2*F))],-1)

def lathe(profile,n=128):
    p=np.asarray(profile,float); th=np.linspace(0,2*np.pi,n); T=th[:,None]; P=np.stack([p[None,:,0]*np.cos(T),p[None,:,0]*np.sin(T),np.repeat(p[None,:,1],n,0)],-1); return P
def smooth_profile(pts,n=160):
    """Catmull-Rom through points, arc-length resampled"""
    p=np.asarray(pts,float); p=np.vstack([2*p[0]-p[1],p,2*p[-1]-p[-2]]); o=[]
    for i in range(1,len(p)-2):
        t=np.linspace(0,1,40,endpoint=False)[:,None]; a,b,c,d=p[i-1],p[i],p[i+1],p[i+2]
        o.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t**2+(-a+3*b-3*c+d)*t**3))
    o=np.vstack(o+[p[-2:-1]]); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(o,axis=0),axis=1))]; q=np.linspace(0,s[-1],n); return np.stack([np.interp(q,s,o[:,0]),np.interp(q,s,o[:,1])],1)

# ------------------------------------------------------------------ chole rice
def rice_edge(y): return -.04+.10*np.sin(y*2.1+.6)+.05*np.sin(y*5.3+2)
def rice_h(x,y):
    r=np.hypot(x,y); e=rice_edge(y)-x                                   # >0 inside the rice half
    q=np.stack([x*2.2,y*2.2,np.zeros_like(x)+4.4],-1)
    dome=.40*np.sqrt(np.clip(1-((x+.52)/.98)**2-(y/1.34)**2*.92,0,1))
    side=sstep(-.10,.42,e)*sstep(1.31,1.05,r); return .035+dome*side*(1+.22*fbm(q,3))+.05*sstep(-.12,.10,e)*sstep(1.30,1.22,r)
