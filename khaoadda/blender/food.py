"""second generation of the food models. Units: 1 = 10 cm. Everything is measured in real space, so nothing stretches"""
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
from foodlib import (perlin,fbm,ridged,sstep,mix,octa_dirs,grid_faces,grid_normals,srgb2lin,lin2srgb,hexl,ramp,tube_faces,polar_faces,lathe,smooth_profile)
def unit(v): return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
def out_normals(P,ref): N=grid_normals(P); return N*np.sign((N*ref).sum(-1,keepdims=True)+1e-12)
def surface_points(P,count,seed,weight=None,ref=None):
    """points spread evenly over a grid surface (by area, optionally weighted). ref: the shape the spots are chosen on"""
    Q=P if ref is None else ref; rs=np.random.RandomState(seed); a=np.linalg.norm(np.cross(Q[1:,:-1]-Q[:-1,:-1],Q[:-1,1:]-Q[:-1,:-1]),axis=-1)
    if weight is not None: a=a*weight[:-1,:-1]
    c=np.cumsum(a.ravel()); i=np.searchsorted(c,rs.uniform(0,c[-1],count)); y,x=np.unravel_index(np.minimum(i,a.size-1),a.shape); u,v=rs.uniform(size=(2,count,1)); return P[y,x]*(1-u)*(1-v)+P[y+1,x]*u*(1-v)+P[y,x+1]*(1-u)*v+P[y+1,x+1]*u*v
def domes(P,C,rad,amp,power=.85,k=6):
    """bubbles in the skin: steep at the foot, round on top. returns height, index of the ruling bubble, distance 0..1 from its middle"""
    d,i=cKDTree(C).query(P.reshape(-1,3),k=k,workers=-1); q=np.clip(d/rad[i],0,1); h=amp[i]*(1-q**2)**power; j=h.argmax(1); r=np.arange(len(j)); s=P.shape[:2]; return h[r,j].reshape(s),i[r,j].reshape(s),q[r,j].reshape(s)
def merid(pts,n=1200):
    p=smooth_profile(pts,n); return p
def bread(n,kind='bhatura',seed=1,fresh=0.):
    """a puffed, fried bread: a taut balloon with round blisters. fresh=1: just risen in the oil, tight and smooth"""
    big=kind=='bhatura'; rs=np.random.RandomState(seed*101+7); D=octa_dirs(n); x,y,z=D[...,0],D[...,1],D[...,2]; th=np.arctan2(y,x); lat=np.arcsin(np.clip(z,-1,1)); s=seed*13.7
    # meridian: from the seam up to the crown, and from the seam down to the belly, by arc length
    if big: up=merid([(1.0,.0),(1.000,.105),(.972,.245),(.888,.385),(.735,.505),(.50,.585),(.25,.620),(.0001,.628)]); dn=merid([(1.0,.0),(.988,-.075),(.925,-.150),(.75,-.215),(.42,-.248),(.0001,-.256)]); R=1.04
    else: up=merid([(1.0,.0),(1.000,.10),(.968,.275),(.872,.455),(.695,.612),(.45,.715),(.22,.760),(.0001,.770)]); dn=merid([(1.0,.0),(.985,-.080),(.915,-.160),(.72,-.225),(.38,-.262),(.0001,-.270)]); R=.57
    t=np.linspace(0,1,1200); a=np.clip(np.abs(lat)/(np.pi/2),0,1); rr=np.where(z>=0,np.interp(a,t,up[:,0]),np.interp(a,t,dn[:,0])); zz=np.where(z>=0,np.interp(a,t,up[:,1]),np.interp(a,t,dn[:,1]))
    ring=np.stack([np.cos(th),np.sin(th),np.full_like(th,s)],-1); ov=(.052 if big else .030); f=1. if big else .62; wr=1-.8*fresh
    Rt=R*(1+ov*np.cos(2*(th-seed*1.3))+(.030 if big else .014)*perlin(ring*1.3)*(1-.5*fresh)+(.012 if big else .006)*perlin(ring*3.7))
    P=np.stack([Rt*rr*np.cos(th),Rt*rr*np.sin(th),R*zz],-1); ref=np.stack([R*rr*np.cos(th),R*rr*np.sin(th),R*zz],-1); top=sstep(-.04,.22,z); crown=sstep(.15,.85,z)
    # it never rises quite evenly: one side is fuller, the seam waves
    lean=1+(.085 if big else .045)*wr*perlin(np.stack([x*1.05+s,y*1.05,z*0+2.7],-1))*2; P[...,2]*=np.where(z>0,lean,1); P[...,2]+=(.036 if big else .014)*wr*perlin(ring*1.7+5)*np.exp(-(lat/.55)**2)
    N=out_normals(P,D); q=P/R
    d=(.026 if big else .012)*wr*fbm(q*1.45+s,2)*top+(.012 if big else .006)*wr*fbm(q*3.3+s+7,2)*top
    cr=ridged(q*np.array([1.2,1.2,1.0])+s+3.1,2); d-=(.007 if big else .002)*wr*sstep(.66,1.02,cr)*top                                       # a soft fold at most
    pl=ridged(np.stack([np.cos(th)*6.5+s,np.sin(th)*6.5,z*2.6],-1),2); d-=(.010 if big else .004)*wr*sstep(.62,1.,pl)*np.exp(-((z-.12)/.15)**2)*sstep(-.1,.5,perlin(ring*2.2+9))
    P=P+N*d[...,None]; N=out_normals(P,D)
    # blisters: big, medium and small, spread over the skin; their outlines wander a little
    wq=P*(7/f); warp=np.stack([perlin(wq+11),perlin(wq+37),perlin(wq+71)],-1)*.012*f+np.stack([perlin(wq*3.1+5),perlin(wq*3.1+21),perlin(wq*3.1+43)],-1)*.004*f; W=P+warp
    patch=sstep(-.42,.30,fbm(q*2.1+s+40,3)); patch2=sstep(-.30,.30,fbm(q*3.7+s+80,2))
    n1,n2,n3=(120,900,9000) if big else (52,470,4200)
    den=sstep(-.34,.30,fbm(ref/R*1.35+s+120,2)); c1=surface_points(P,n1*3,seed+11,top*(.10+.90*den),ref); r1=(.030+.085*rs.uniform(size=n1*3)**1.5)*f; keep=np.ones(n1*3,bool)                                                # large ones keep their distance
    for i in range(n1*3):
        if keep[i] and i: dd=np.linalg.norm(c1[:i]-c1[i],axis=1); keep[i]=not (keep[:i]&(dd<(r1[:i]+r1[i])*.92)).any()
    k1=np.where(keep)[0][:n1]; c1,r1=c1[k1],r1[k1]; m1=len(k1); h1,i1,q1=domes(W,c1,r1,rs.uniform(.09,.23,m1)*r1,1.05,k=min(6,m1))
    c2=surface_points(P,n2,seed+12,(.25+.75*top)*(.22+.78*den),ref); r2=(.016+.030*rs.uniform(size=n2)**1.7)*f; a2=rs.uniform(.14,.30,n2)*r2; h2,i2,q2=domes(W,c2,r2,a2,.92); m2=.25+.75*patch
    c3=surface_points(P,n3,seed+13,.35+.65*top,ref); r3=(.0055+.0085*rs.uniform(size=n3)**2)*f; a3=rs.uniform(.07,.22,n3)*r3; h3,i3,q3=domes(P+warp*.35,c3,r3,a3,.95); m3=(.25+.75*patch2)*(.45+.55*patch)
    fine=fbm(P*34/f**.5+s,3); mid1=fbm(P*11/f**.5+s+5,3)
    H=(np.maximum(h1,h2*m2*.9)+.35*np.minimum(h1,h2*m2)+h3*m3)*(.50+.50*top)*(1-.25*fresh)*(.92 if big else .80)+f*(.0011*fine+.0022*mid1)
    P=P+N*H[...,None]; N=out_normals(P,D)
    # browning: what stood proud of the skin touched the hot oil longest, so every blister wears a brown cap
    proud=H-gaussian_filter(H,n/(46 if big else 40),mode='nearest'); pr=np.clip(proud/(.0085 if big else .0050),-1.4,2)
    low=fbm(q*1.5+s+11,3); mid=fbm(q*4.6+s+23,3); hi=fbm(q*15+s+31,3); gr=fbm(P*52/f**.5+s+61,2)
    b1=(rs.uniform(-.25,1,m1)[i1])*(1-sstep(.15,1.02,q1))*(.45+.55*sstep(-.35,.35,low)); b2=rs.uniform(-.20,1,n2)[i2]*(1-sstep(.1,1.,q2))*m2; b3=rs.uniform(-.3,1,n3)[i3]*np.clip(1-q3**2,0,1)*m3
    seam=np.exp(-((z+.02)/.13)**2)
    T=(.315 if big else .39)+.30*low+.17*mid+.09*hi+.045*gr+.055*pr+(.36 if big else .24)*b1+(.24 if big else .21)*b2+.13*b3+(.05 if big else .08)*crown-(.22 if big else .17)*seam*(.75+.5*perlin(ring*2.6))-.05*(1-top)
    T=np.clip(T,0,1.15)
    col=ramp(T,[(0,'#fbe9bd'),(.14,'#f8db9c'),(.30,'#f2c56f'),(.46,'#e8ab49'),(.62,'#d98d2e'),(.78,'#bd6b1c'),(.94,'#944a11'),(1.12,'#6b300b')]); col=col*(1+.04*mid+.04*hi)[...,None]
    rough=np.clip(.50+.12*fbm(q*5+s,2)-.09*np.clip(pr,0,1)-.05*T,.28,.70); return dict(P=P,N=N,col=np.clip(col,0,1),rough=rough,brown=T,D=D,seam=seam)

# ------------------------------------------------------------------ chickpeas
def chickpea(n,seed):
    """a cooked kabuli chana: plump and creamy, a small beak, one soft groove"""
    D=octa_dirs(n); rs=np.random.RandomState(seed+300); s=seed*5.1+2; ca=D[...,0]; ang=np.arccos(np.clip(ca,-1,1)); plane=D[...,1]
    r=1+.045*fbm(D*1.3+s,2); r+=(.115+.05*rs.uniform())*np.exp(-(ang/.33)**2)-.030*np.exp(-((ang-.66)/.24)**2)
    g=np.exp(-(np.abs(plane)/.075)**1.7)*sstep(2.15,.75,ang)*(1-.75*np.exp(-(ang/.17)**2))*np.where(D[...,2]>-.25,1,.25); r-=(.040+.02*rs.uniform())*g
    r-=.030*sstep(.45,1,np.abs(plane))*0+.010*sstep(.62,1.,ridged(D*np.array([2.0,3.1,3.1])+s,2))*sstep(1.7,.6,ang); r+=.0035*fbm(D*9+s,2)
    P=D*r[...,None]*np.array([1.05,.985,.955]); tone=np.clip(.42+.42*fbm(D*1.5+s+3,3)+.14*fbm(D*7+s,2),0,1)
    col=ramp(tone,[(0,'#f5d08d'),(.4,'#ecb765'),(.75,'#df9f49'),(1,'#cc8433')]); col=mix(col,hexl('#b86a24')[None,None],(.55*np.clip(g,0,1))[...,None]); return dict(P=P,col=col,crease=np.clip(g,0,1))
def pack(count,rad,R,depth,seed,iters=380,box=None):
    """drop spheres into a bowl, or onto the plate beside the rice"""
    rs=np.random.RandomState(seed); r=rs.uniform(*rad,count)
    if box is None: a=rs.uniform(0,2*np.pi,count); q=np.sqrt(rs.uniform(size=count))*R*.8; p=np.stack([q*np.cos(a),q*np.sin(a),rs.uniform(0,.9,count)],1)
    else: p=np.stack([rs.uniform(-.1,1.0,count),rs.uniform(-1.,1.,count),rs.uniform(.1,.8,count)],1)
    for it in range(iters):
        p[:,2]-=.006
        for _ in range(3):
            pr=cKDTree(p).query_pairs(rad[1]*2.02,output_type='ndarray')
            if len(pr):
                i,j=pr.T; d=p[i]-p[j]; l=np.linalg.norm(d,axis=1)+1e-9; o=(r[i]+r[j])*.97-l; m=o>0; i,j,d,l,o=i[m],j[m],d[m],l[m],o[m]; c=d/l[:,None]*(o*.5)[:,None]; np.add.at(p,i,c); np.add.at(p,j,-c)
            if box is None:
                k=np.sqrt((p[:,0]**2+p[:,1]**2)/(R-r)**2+(np.minimum(p[:,2],0)/(depth-r))**2); m=k>1; p[m,:2]/=k[m,None]; p[m,2]=np.where(p[m,2]<0,p[m,2]/k[m],p[m,2])
            else: box(p,r)
    return p,r
def settle(p,r,level,show=.62):
    """nothing sits dry on top: high ones sink until the gravy holds them. show: how far the highest crown stands above the gravy, in radii past the middle"""
    p=p.copy(); level=np.broadcast_to(np.asarray(level,float),r.shape); e=(p[:,2]-level)/r; m=e>-.2; k=show-.0; p[m,2]=level[m]+r[m]*(-.2+(k+.2)*np.tanh((e[m]+.2)/(k+.2)*.62)); return p
def bits(X,Y,count,R,seed,stretch=(1,1),size=(.004,.010)):
    """flakes floating in a gravy: coverage 0..1 and which one"""
    rs=np.random.RandomState(seed); c=np.stack([rs.uniform(-R,R,count),rs.uniform(-R,R,count)],1); d,i=cKDTree(c).query(np.stack([X,Y],-1).reshape(-1,2),workers=-1); a=rs.uniform(0,np.pi,count)[i]; v=np.stack([X,Y],-1).reshape(-1,2)-c[i]; sz=rs.uniform(*size,count)[i]; u=(v[:,0]*np.cos(a)+v[:,1]*np.sin(a))/(sz*stretch[0]); w=(-v[:,0]*np.sin(a)+v[:,1]*np.cos(a))/(sz*stretch[1]); th=np.arctan2(w,u); h_=lambda k:((i*k)%1)*2*np.pi; q=np.hypot(u,w)*(1+.13*np.sin(th*2+h_(.6180))+.10*np.sin(th*3+h_(.7549))+.06*np.sin(th*5+h_(.5698))); return sstep(1.0,.60,q).reshape(X.shape),i.reshape(X.shape)
GRAVY=[(0,'#8a3f12'),(.30,'#ad5a19'),(.58,'#c87524'),(.82,'#dc9035'),(1,'#e8a64a')]
def disc_grid(n,R): g=np.linspace(-1,1,n); u,v=np.meshgrid(g,g); m=np.maximum(np.abs(u),np.abs(v)); l=np.hypot(u,v)+1e-9; return u*m/l*R,v*m/l*R
def gravy(X,Y,p,r,level,seed=3,edge=None,n=None):
    """thick onion and tomato gravy: pulp, a film over the chickpeas it holds, a bright rim of spiced oil. edge: distance to the wall it touches"""
    q=np.stack([X,Y,np.zeros_like(X)+seed],-1); rs=np.random.RandomState(seed+9); px=abs(X[0,1]-X[0,0])+1e-9 if n is None else n
    t=np.full(X.shape,-9.); near=np.full(X.shape,9.)
    for c,rad in zip(p,r):
        b=(np.abs(X-c[0])<rad*2.2)&(np.abs(Y-c[1])<rad*2.2)
        if not b.any(): continue
        lv=float(np.mean(level[b])) if np.ndim(level) else level; dz=lv-c[2]
        if c[2]+rad<lv-.05: continue
        d2=(X[b]-c[0])**2+(Y[b]-c[1])**2; t[b]=np.where(d2<rad**2,np.maximum(t[b],c[2]+np.sqrt(np.maximum(rad**2-d2,0))),t[b]); w=np.sqrt(max(rad**2-dz**2,0)) if abs(dz)<rad else (0 if dz>0 else rad); near[b]=np.minimum(near[b],np.abs(np.sqrt(d2)-w) if w>0 else 9.)
    men=np.exp(-np.maximum(near,0)/.017); lum=fbm(q*3.6,3); h=level+.013*lum+.020*men
    # chickpeas just under the surface lift the gravy in soft mounds
    film=t+.0075+.004*fbm(q*17,2); h=np.where(t>-5,np.maximum(h,np.where(t<level+.024,film,h)),h)
    if edge is not None: h=h+.016*np.exp(-np.maximum(edge,0)/.020)
    h=gaussian_filter(h,.0055/px)
    oil=sstep(.02,.40,fbm(q*2.9+30,3)+.62*np.exp(-(np.maximum(edge,0) if edge is not None else 9.)/.105)+.34*men-.06)
    # pulp: soft grains of onion and tomato, less of it where the oil has risen
    k=int(np.ptp(X)*np.ptp(Y)*5200); c=np.stack([rs.uniform(X.min(),X.max(),k),rs.uniform(Y.min(),Y.max(),k)],1); rr=rs.uniform(.0055,.0135,k); am=rs.uniform(.10,.38,k)*rr; W=np.stack([X+.006*perlin(q*42),Y+.006*perlin(q*42+9)],-1).reshape(-1,2); d,i=cKDTree(c).query(W,k=3,workers=-1); pulp=(am[i]*np.sqrt(np.clip(1-(d/rr[i])**2,0,1))).max(1).reshape(X.shape); calm=1-.80*oil
    h=h+pulp*calm*(.5+.7*sstep(-.3,.3,fbm(q*6+3,2)))+.0008*fbm(q*85,2)*calm
    tone=np.clip(.46+.42*fbm(q*3.2+50,4)+.22*fbm(q*14+5,3)+13.*(pulp-.0016)*calm,0,1); col=ramp(tone,GRAVY); col=mix(col,ramp(np.clip(.5+.5*lum,0,1),[(0,'#b3480b'),(1,'#d96f12')]),(.62*oil)[...,None])
    rough=.36-.27*oil
    for cnt,st,sz,cols,lift in ((int(k*.055),(1.,.8),(.005,.011),('#9c2408','#b23a0c','#7f1a06'),.0016),(int(k*.035),(1.,.34),(.008,.013),('#3d1c0a','#54280f'),.0020),(int(k*.030),(1.,.7),(.005,.012),('#5f7a22','#47641a'),.0016),(int(k*.05),(1.,.62),(.006,.013),('#dfa557','#d6953f'),.0018)):
        m,j=bits(X,Y,max(cnt,4),max(np.abs(X).max(),np.abs(Y).max()),seed+cnt%97,st,sz); cc=np.array([hexl(a) for a in cols])[np.arange(cnt+4)[j]%len(cols)]; col=mix(col,cc,(m*(.52 if cols[0]=='#dfa557' else .74))[...,None]); h=h+lift*m; rough=mix(rough,.34,m*.6)
    return dict(P=np.stack([X,Y,h],-1),col=np.clip(col,0,1),oil=oil,rough=np.clip(rough,.07,.5),men=men,cover=t)
def stain(P,level,seed):
    """how much gravy clings to a chickpea, by height above the surface"""
    return np.clip(sstep(.070,-.005,P[...,2]-level+.030*fbm(P*9+seed,2))*.80+.34+.20*fbm(P*14+seed,2),0,1)
# ------------------------------------------------------------------ onion, lemon, coriander
def onion_slice(R,seed,nt=260,nr=190,H=.030):
    """one cut slice: rings with a pale heart and a purple skin. closed surface, polar grid (top, rim, bottom)"""
    rs=np.random.RandomState(seed+50); k=6 if R>.2 else 5; b=np.r_[0,np.cumsum(np.linspace(1.35,.72,k)*rs.uniform(.88,1.12,k))]; b=b/b[-1]
    th=np.linspace(0,2*np.pi,nt); ra=np.r_[np.linspace(0,1,nr),np.full(10,1.),np.linspace(1,0,24)[1:]]; ph=np.r_[np.zeros(nr),np.linspace(0,1,10),np.ones(23)]; T,A=np.meshgrid(th,ra,indexing='ij'); F=np.broadcast_to(ph,A.shape); c=np.stack([np.cos(T),np.sin(T),np.full_like(T,seed*3.3)],-1)
    wob=1+.055*perlin(c*1.0)+.020*perlin(c*2.7); jit=.012*perlin(np.stack([np.cos(T)*1.6+A*5,np.sin(T)*1.6,A*0+seed],-1)); a=np.clip(A+jit*np.sin(np.pi*A),0,1); i=np.clip(np.searchsorted(b,a,side='right')-1,0,k-1); w=b[i+1]-b[i]; f=np.clip((a-b[i])/w,0,1); gap=np.minimum(f,1-f)*w*R; gap=np.where((i==0)&(f<.5),9.,gap); gap=np.where((i==k-1)&(f>.5),9.,gap)
    dome=.0016*(1-(2*f-1)**4)+.0028*perlin(np.stack([i*3.1+c[...,0]*1.2,c[...,1]*1.2,c[...,2]],-1)); gr=np.exp(-(gap/.0030)**2); ztop=H/2+dome-.0050*gr; edge=np.sqrt(np.clip(1-((F-.5)/.5)**2,0,1))
    z=np.where(F==0,ztop,np.where(F==1,-H/2,H/2*(1-2*F))); rad=R*wob*(A+.012*np.where((F>0)&(F<1),edge,0)); warp=.030*perlin(np.stack([np.cos(T)*A*1.3+seed,np.sin(T)*A*1.3,A*0+2],-1)); P=np.stack([rad*np.cos(T),rad*np.sin(T),z+warp*(R/.24)],-1)
    fib=perlin(np.stack([np.cos(T)*R*95,np.sin(T)*R*95,i*2.1+0*A],-1)); u=sstep(.40,1.,f)**1.5*(.30+.70*(i/(k-1.))**1.3)
    q=np.clip(u*.85+.50*gr+.06*fib+.10*fbm(P*7+seed,2),0,1); col=ramp(q,[(0,'#fffaf6'),(.18,'#fdeaf0'),(.42,'#f6c6da'),(.70,'#de86b2'),(1,'#b24a8c')]); sk=np.where(F>0,1.,sstep(.955,.995,A)); col=mix(col,hexl('#97417c')[None,None],(sk*.80)[...,None]); return dict(P=P,col=np.clip(col,0,1))
def lemon_quarter(R=.235,L=.30,seed=2,n=300):
    """half a lemon cut in two: cross cut with its segments, long cut, rind. x across, z up out of the plate, the cross cut looks along -y"""
    rs=np.random.RandomState(seed); out=[]; ins=R*.932
    def flesh(u,v,cells,seedk,ax):
        """juice sacs: long drops pointing away from the middle"""
        r2=np.random.RandomState(seedk); a=r2.uniform(0,np.pi,cells); ra=np.sqrt(r2.uniform(.0,1.,cells)); g=lambda aa,rr:np.stack([rr*np.cos(aa)*1.,rr*np.sin(aa)],-1); 
        A=np.arctan2(v,u); Q=np.hypot(u,v); f=lambda aa,qq:np.stack([qq*2.3,aa*(qq*5.4+1.2)],-1); d,i=cKDTree(f(a,ra)).query(f(A,Q).reshape(-1,2),k=2,workers=-1); e=((d[:,1]-d[:,0])).reshape(u.shape); return sstep(0,.13,e),r2.uniform(size=cells)[i[:,0]].reshape(u.shape)
    ys=[(0,'#ffee9a'),(.45,'#ffd84a'),(.8,'#ffc423'),(1,'#f4a90e')]
    # cross cut
    a=np.linspace(0,np.pi,n); q=np.linspace(0,1,n//2); A,Q=np.meshgrid(a,q,indexing='ij'); u,v=Q*np.cos(A),Q*np.sin(A); w0=2*np.pi/9; off=.31*w0; m=(A-off)/w0+.10*np.sin(Q*3+1)*0; k=np.floor(m); fr=m-k; dm=np.minimum(fr,1-fr)*w0*Q*R; dr=(ins-Q*R); dc=Q*R-.016; dd=-.012*np.log(np.exp(-np.clip(dm-.0022,0,9)/.012)+np.exp(-np.clip(dr,0,9)/.012)+np.exp(-np.clip(dc,0,9)/.012)+1e-9); body=sstep(.0005,.0075,dd); cell,rnd=flesh(u,v,300,seed+5,0)
    pit=sstep(ins/R-.004,ins/R+.010,Q); zest=sstep(.968,.984,Q); col=ramp(np.clip(.22+.40*rnd+.30*(1-cell)+.22*sstep(.03,.0,dd),0,1),ys); col=mix(col,hexl('#fff0b0')[None,None],((1-cell)*.30)[...,None]); col=mix(hexl('#fff0b8')[None,None]*np.ones_like(col),col,body[...,None]); col=mix(col,hexl('#fff6d8')[None,None],pit[...,None]); col=mix(col,hexl('#f3c51d')[None,None],zest[...,None])
    y=-(.0055*cell*(.4+.6*rnd)+.004)*body*(1-pit)+0*Q; out.append(dict(P=np.stack([u*R,y,v*R],-1),col=col,wet=body*(1-pit)))
    # long cut (faces up): half an ellipse
    prof=lambda t:R*np.sqrt(np.clip(1-t**2.25,0,1))*(1-.10*t)+.020*np.exp(-((t-.96)/.06)**2)*(t<1)
    t=np.linspace(0,.998,n); s=np.linspace(-1,1,n); TT,SS=np.meshgrid(t,s,indexing='ij'); W=prof(TT); X=SS*W; Y=TT*L; ib=np.minimum((1-np.abs(SS))*W-R*.068,(1-TT)*L-R*.17); ax=np.abs(X)-.010*(1+.5*np.sin(Y*30)); dd=np.minimum(ib,ax); body=sstep(0,.007,dd); cell,rnd=flesh(X/R*np.sign(X+1e-9)*.0+np.abs(X)/R,TT*.9+.02,420,seed+8,1); col=ramp(np.clip(.22+.40*rnd+.30*(1-cell),0,1),ys); col=mix(col,hexl('#fff0b0')[None,None],((1-cell)*.30)[...,None]); col=mix(hexl('#fff2c4')[None,None]*np.ones_like(col),col,body[...,None]); zest=sstep(.010,.004,(1-np.abs(SS))*W); col=mix(col,hexl('#f3c51d')[None,None],zest[...,None]); out.append(dict(P=np.stack([X,Y,(.0055*cell*(.4+.6*rnd)-.001)*body],-1),col=col,wet=body))
    # rind
    a=np.linspace(np.pi,2*np.pi,n); TT,A=np.meshgrid(t,a,indexing='ij'); W=prof(TT); P=np.stack([W*np.cos(A),TT*L,W*np.sin(A)],-1); por=perlin(P*70); dip=sstep(.22,.55,por); W2=W-.0030*dip+.0035*perlin(P*8); P=np.stack([W2*np.cos(A),TT*L,W2*np.sin(A)],-1); col=ramp(np.clip(.5+.5*fbm(P*5,2)-.35*dip,0,1),[(0,'#e7a60c'),(.5,'#fbc21c'),(1,'#ffd742')]); out.append(dict(P=P,col=col,wet=P[...,0]*0))
    out[0]['P'][...,2]*=-1; return out
def leaflet(seed,size=.12,nt=121,nr=22):
    """one fan-shaped coriander leaflet, stem end at 0,0, pointing along +x"""
    rs=np.random.RandomState(seed+900); t=np.linspace(-1,1,nt); q=np.linspace(0,1,nr); A,Q=np.meshgrid(t,q,indexing='ij'); lob=np.abs(np.cos(1.5*np.pi*(t+.02*rs.normal())))**.42; th=np.abs(np.cos(4.5*np.pi*t+rs.normal()*.15))**.55; r=size*(1-.20*t**2)*(.56+.44*lob*(.80+.20*th))*(1+.05*rs.normal(size=1)); an=t*np.radians(74); X=Q*r[:,None]*np.cos(an)[:,None]; Y=Q*r[:,None]*np.sin(an)[:,None]*1.06
    vein=np.zeros_like(X)
    for c in (0,-.667,.667): vein=np.maximum(vein,np.exp(-((A-c)*Q*r[:,None]/.0030)**2))
    for c in (-.89,-.44,-.22,.22,.44,.89): vein=np.maximum(vein,.6*np.exp(-((A-c*np.clip((Q-.2)/.7,.6,1))*Q*r[:,None]/.0022)**2)*sstep(.25,.5,Q))
    s=np.stack([X*11+seed,Y*11,X*0],-1); Z=.020*fbm(s,2)*Q+.16*size*np.cos(A*1.5*np.pi*2)*Q**2*.5-(.9+.5*rs.uniform())*X**2*1.3-.0022*vein+rs.normal()*.35*X*Y/size*.6
    g=np.clip(.46+.5*fbm(s*1.9+5,3)+.20*(1-Q),0,1); col=ramp(g,[(0,'#2f7413'),(.5,'#4f9a22'),(1,'#86bf45')]); col=mix(col,hexl('#b9dc7c')[None,None],(vein*.5)[...,None]); return dict(P=np.stack([X,Y,Z],-1),col=col)
def rot_z(P,a): c,s=np.cos(a),np.sin(a); return P@np.array([[c,-s,0],[s,c,0],[0,0,1.]]).T
def rot_y(P,a): c,s=np.cos(a),np.sin(a); return P@np.array([[c,0,s],[0,1,0],[-s,0,c]]).T
def rot_x(P,a): c,s=np.cos(a),np.sin(a); return P@np.array([[1,0,0],[0,c,-s],[0,s,c]]).T
def stem(p,rad=.0042,nc=7):
    p=np.asarray(p,float); T=unit(np.gradient(p,axis=0)); up=np.array([.1,.2,1.]); a=unit(np.cross(T,up)); b=np.cross(a,T); ph=np.linspace(0,2*np.pi,nc); return p[:,None]+rad*(np.cos(ph)[None,:,None]*a[:,None]+np.sin(ph)[None,:,None]*b[:,None])
def coriander(seed,size=.13,leaves=3,nt=121,nr=22):
    """a small sprig: leaflets in threes on their stalks, lying loosely. returns [(P,col)], polar grids"""
    rs=np.random.RandomState(seed+77); out=[]
    for k in range(leaves):
        a0=k*2*np.pi/max(leaves,1)+rs.normal()*.25+seed; stalk=size*(.55 if leaves>1 else .1); lift=.030+.022*rs.uniform()
        for j,(da,sc,dx) in enumerate(((0,1.,0.),(1.02,.80,-.12),(-1.02,.80,-.12))):
            f=leaflet(seed*31+k*7+j,size*sc*rs.uniform(.92,1.08),nt,nr); P=rot_y(rot_x(f['P'],rs.normal()*.22),-.10+rs.normal()*.16-.12*(j>0)); P=rot_z(P,da)+np.array([stalk*(1+dx),0,lift]); out.append((rot_z(P,a0),f['col']))
        s=np.linspace(0,1,12)[:,None]; st=stem(np.concatenate([s*stalk*1.02,0*s,lift*s**.7+.004],1),.0042,7); out.append((rot_z(st,a0),np.broadcast_to(ramp(np.full(st.shape[:2],.5),[(0,'#7fae49'),(1,'#a7c96c')]),st.shape)))
    return out
# ------------------------------------------------------------------ rice
def grain(nt=16,nc=10,L=.108,r=.0102,bend=.11):
    """a cooked basmati grain: long, blunt, slightly curved"""
    t=np.linspace(0,1,nt); t=.5-.5*np.cos(np.pi*t)*(1-.18*np.sin(np.pi*t)**2); ph=np.linspace(0,2*np.pi,nc); T,F=np.meshgrid(t,ph,indexing='ij'); w=np.clip(1-np.abs(2*T-1)**3.4,0,1)**.5*(1-.16*T+.05*np.sin(T*9)); w[0]=w[-1]=0; x=(T-.5)*L; z=-bend*L*((2*T-1)**2-.33); return np.stack([x,w*r*1.10*np.cos(F),z+w*r*.92*np.sin(F)],-1)

def fan(count,R,dx,H=.030):
    """slices laid like cards: the first flat, the others leaning on it. returns [(radius, x, z, tilt)]"""
    o=[]; t=np.arcsin(min(1.12*H/dx,.5))
    for i in range(count): r=R*(1-.04*i); o.append((r,i*dx,(H*.52 if i==0 else H*1.55+(o[-1][0]-dx)*np.tan(t)*.75),0. if i==0 else t))
    return o
# ------------------------------------------------------------------ chole rice: a heap of rice on one side, chole on the other
FLOOR=.030
def redge(y): return -.02+.085*np.sin(y*2.0+.7)+.040*np.sin(y*5.1+2)+.018*np.sin(y*11.3+.4)
def rice_h(x,y):
    """height of the heap over the plate's floor"""
    x,y=np.asarray(x,float),np.asarray(y,float); th=np.arctan2(y,x+.52); q=np.stack([x*2.3,y*2.3,np.zeros_like(x)+4.4],-1); ring=np.stack([np.cos(th)*1.5,np.sin(th)*1.5,np.zeros_like(th)+8.],-1)
    ex=np.where(x<-.52,.80,.80); rho=np.sqrt(((x+.52)/ex)**2+(y/1.16)**2)*(1-.12*perlin(ring)); body=np.clip(1-rho**2.0,0,1)**.92; e=redge(y)-x; side=sstep(-.06,.34,e); lim=sstep(1.30,1.12,np.hypot(x,y))
    return FLOOR+(.31*body*(1+.34*fbm(q,3))+.030*sstep(-.02,.10,e)*sstep(1.30,1.16,np.hypot(x,y)))*np.maximum(side,.12*sstep(-.10,.05,e))*lim
def rice_grains(N,seed=5):
    """positions, frames, sizes and the stain near the gravy, for N grains lying on the heap"""
    rs=np.random.RandomState(seed); x=np.empty(0); y=np.empty(0); mxs=.0
    e=.012; g=lambda a,b:((rice_h(a+e,b)-rice_h(a-e,b))/(2*e),(rice_h(a,b+e)-rice_h(a,b-e))/(2*e))
    while len(x)<N:
        a=rs.uniform(-1.32,.14,6*N); b=rs.uniform(-1.30,1.30,6*N); h=rice_h(a,b); hx,hy=g(a,b); ok=(rs.uniform(size=6*N)<np.sqrt(1+hx*hx+hy*hy)/3.2)&(a<redge(b)+.03+rs.normal(size=6*N)*.030)&((h>FLOOR+.020)|((rs.uniform(size=6*N)<.16)&(h>FLOOR+.002))); x=np.r_[x,a[ok]]; y=np.r_[y,b[ok]]
    x,y=x[:N],y[:N]; hx,hy=g(x,y); n=unit(np.stack([-hx,-hy,np.ones(N)],1)); q=np.stack([x*2.6,y*2.6,x*0+1.],-1); yaw=rs.uniform(0,2*np.pi,N)*.62+2.6*fbm(q,2)*np.pi*.6; t=np.stack([np.cos(yaw),np.sin(yaw),np.zeros(N)],1); t=unit(t-n*(t*n).sum(1,keepdims=True))
    tilt=rs.normal(size=N)*.20+(rs.uniform(size=N)<.12)*rs.uniform(-.75,.75,N); ax=t*np.cos(tilt)[:,None]+n*np.sin(tilt)[:,None]; b=unit(np.cross(n,ax)); up=np.cross(ax,b); ro=rs.uniform(0,2*np.pi,N); b2=b*np.cos(ro)[:,None]+up*np.sin(ro)[:,None]; u2=np.cross(ax,b2)
    pos=np.stack([x,y,np.maximum(rice_h(x,y),FLOOR+.006)+rs.uniform(-.014,.014,N)],1); sc=rs.uniform(.82,1.14,N); soak=sstep(.105,-.030,redge(y)-x+rs.normal(size=N)*.035)*sstep(.26,.10,pos[:,2]); return pos,np.stack([ax,b2,u2],2),sc,soak,rs.uniform(size=N)
def rice_colour(rnd,soak): c=ramp(rnd,[(0,'#fdf8ec'),(.5,'#fffcf4'),(1,'#ffffff')]); return mix(c,hexl('#e09a44')[None],(np.clip(soak,0,1)*.80)[:,None])
def chole_side(p,r):
    """keeps the chickpeas on their half of the plate"""
    p[:,2]=np.maximum(p[:,2],FLOOR+r*.92); q=np.hypot(p[:,0],p[:,1]); lim=1.135-r; k=q>lim; p[k,:2]*=(lim[k]/np.maximum(q[k],1e-9))[:,None]; e=redge(p[:,1])+.035+r*.7; k=p[:,0]<e; p[k,0]=e[k]
def plate_chole(seed=8,count=128,rad=(.054,.084)):
    p,r=pack(count,rad,1.1,1,seed,300,chole_side); lev=FLOOR+.088; rs=np.random.RandomState(seed+3); q=np.stack([p[:,0]*2.1,p[:,1]*2.1,p[:,0]*0+3.],1); lv=lev+.040*np.clip(1-np.hypot(p[:,0]-.52,p[:,1])/.80,0,1); p=settle(p,r,lv,.66); p[:,2]-=np.clip(rs.normal(size=len(p))*.026+.030*perlin(q),-.014,.075); return p,r,lev
def plate_gravy(n,p,r,lev,seed=6,x0=-.34,x1=1.26):
    """gravy poured on the plate: it stops in a rounded lip that follows the last chickpeas"""
    X,Y=np.meshgrid(np.linspace(x0,x1,n),np.linspace(-1.22,1.22,int(n*2.44/(x1-x0)))); th=np.linspace(-np.pi,np.pi,2049)[:-1]; out=1.105+.050*fbm(np.stack([np.cos(th)*2.4,np.sin(th)*2.4,th*0+7.7],-1),3)
    from scipy.ndimage import gaussian_filter1d
    for c,ra in zip(p,r):
        cr=np.hypot(c[0],c[1]); d=(th-np.arctan2(c[1],c[0])+np.pi)%(2*np.pi)-np.pi; q=cr*np.sin(d); k=(np.abs(q)<ra+.02)&(np.abs(d)<.5); out[k]=np.maximum(out[k],cr*np.cos(d[k])+np.sqrt(np.maximum((ra+.02)**2-q[k]**2,0))+.012)
    ring=lambda f,s_:fbm(np.stack([np.cos(th)*f,np.sin(th)*f,th*0+s_],-1),3); out=np.minimum(gaussian_filter1d(out,20,mode='wrap')-.028+.020*ring(3.7,1.7),1.172)
    creep=np.minimum(np.clip(.018+.036*ring(7.,2.9)+.020*ring(19.,4.1),.004,.055),1.208-out)      # how far the oil has run on past the gravy
    Cr=np.interp(np.arctan2(Y,X),th,creep,period=2*np.pi); Ro=np.interp(np.arctan2(Y,X),th,out,period=2*np.pi); d1=Ro-np.hypot(X,Y); d2=X-(redge(Y)-.17); g=gravy(X,Y,p,r,lev+.034*np.clip(1-np.hypot(X-.52,Y)/.80,0,1),seed,n=(x1-x0)/n)
    # it runs out into a low bead, not a wall, and spiced oil creeps out from under it: more here, less there
    an=np.arctan2(Y,X); w=.150*(1+.40*fbm(np.stack([np.cos(an)*2.3,np.sin(an)*2.3,0*an+5.1],-1),3)); e=np.clip(d1/w,0,1); d0=d1+Cr
    k=np.clip(1-(1-e)**2,0,1)**.66*np.sqrt(np.clip(1-(1-np.clip(d2/.12,0,1))**2,0,1)); P=g['P']; from scipy.ndimage import gaussian_filter as gf_; body=gf_(P[...,2],.016/((x1-x0)/n)); z=FLOOR-.004+(body-FLOOR+.004)*k+(P[...,2]-body)*np.sqrt(k)+.0085*np.clip(d0/.007,0,1)*(1-k); g['P']=np.stack([X,Y,z],-1)
    thin=np.clip(1-k,0,1)*sstep(-.01,.012,d0); film=1-sstep(-.006,.018,d1); oilc=mix(hexl('#4a1c08')[None,None],hexl('#943509')[None,None],sstep(0,.028,d0)[...,None])
    g['col']=np.clip(mix(mix(g['col'],hexl('#b9560f')[None,None],(.30*thin)[...,None]),oilc,(.92*film)[...,None]),0,1); g['rough']=np.clip(g['rough']*(1-.55*np.maximum(thin,film)),.07,.5); g['inside']=(d0>-.002)&(d2>-.004); g['edge']=d0; return g

# ------------------------------------------------------------------ soft bread against hard metal
def press(V,bowl=None,KAT=None,PLT=None,gap=.004,it=6):
    """V: grid of points in the scene. Where the bread would cut into the bowl or the plate it gives way, and so does the crumb around that spot"""
    V=np.array(V,float); n=V.shape[0]; k=int(np.argmax(KAT[:,1])); out=KAT[k:][::-1]; j=int(np.argmax(PLT[:,1])); up=PLT[:j+1]; top=KAT[:,1].max()
    for i in range(it):
        D=np.zeros_like(V)
        if bowl is not None:
            q=V-np.asarray(bowl); r=np.hypot(q[...,0],q[...,1]); z=q[...,2]; R=np.interp(np.clip(z,0,top),out[:,1],out[:,0]); d=np.where((z>-.02)&(z<top+.012),np.clip(R-r+gap,0,.30),0); u=np.where((top+.012-z)<d,1.,0.); D[...,0]+=q[...,0]/np.maximum(r,1e-6)*d*(1-u); D[...,1]+=q[...,1]/np.maximum(r,1e-6)*d*(1-u); D[...,2]+=(top+.012-z)*u*(d>0)
        r=np.hypot(V[...,0],V[...,1]); z=np.interp(r,up[:,0],up[:,1]); D[...,2]+=np.where(r<1.485,np.clip(z+gap-V[...,2],0,.3),0)
        if np.abs(D).max()<1e-4: break
        s=n/(26 if i<it-2 else 70); S=np.stack([gaussian_filter(D[...,c],s,mode='nearest') for c in range(3)],-1); m=np.linalg.norm(D,axis=-1); g=np.linalg.norm(S,axis=-1); S=S*min(1.6,(m.max()/max(g.max(),1e-9))); V=V+np.where(np.abs(S)>np.abs(D),S,D)
    return V
