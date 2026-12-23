"""colour, relief and roughness maps straight from the models. usage: maps.py job   (B9 B5 H P7 P8 P9 chick gb gr garnish plaster dapple)"""
import sys,time,json; t=time.time()
from webio import *
import food as F2
from scipy.ndimage import map_coordinates as mc
J=sys.argv[1]
def unit(n): return n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-9)
def box(a,k): h,w=a.shape[:2]; return a.reshape(h//k,k,w//k,k,-1).mean((1,3))
def bread_maps(kind,seed,T,TN,q):
    b=F2.bread(T+1,kind,seed); img(f'{kind}{seed}_alb',lin2srgb(corner_avg(b['col'])),q); N=corner_avg(b['N']); N=unit(box(N,T//TN)) if TN!=T else unit(N); img(f'{kind}{seed}_nrm',N*.5+.5,88)
if J[0]=='B': bread_maps('bhatura',int(J[1:]),2048,1024,82)
elif J[0]=='P': bread_maps('puri',int(J[1:]),1024,1024,84)
elif J=='H':
    from hero_const import SEED2,SOFT2,YAW2
    b=F2.bread(1025,'bhatura',SEED2,SOFT2); c,s=np.cos(YAW2),np.sin(YAW2); Rz=np.array([[c,-s,0],[s,c,0],[0,0,1]]); img('hero_nrm',unit(corner_avg(b['N']@Rz.T))*.5+.5,88)
elif J=='chick':
    A=np.zeros((512,1024,3)); N=np.ones((512,1024,3))*.5
    for k in range(7):
        g=np.clip((np.arange(256)+.5)/256,0,1); g=np.clip((g-.03)/.94,0,1); n=385; c=F2.chickpea(n,k); G=grid_normals(c['P']); D=octa_dirs(n); G=G*np.sign((G*D).sum(-1,keepdims=True)+1e-9); yy,xx=np.meshgrid(g*(n-1),g*(n-1),indexing='ij'); s=lambda a:np.stack([mc(a[...,i],[yy,xx],order=1) for i in range(3)],-1); y,x=(k//4)*256,(k%4)*256
        A[y:y+256,x:x+256]=lin2srgb(s(c['col'])); N[y:y+256,x:x+256]=unit(s(G))*.5+.5
    img('chick_alb',A,86); img('chick_nrm',N,88)
elif J=='gb':
    # the bowl: same numbers as dishes.bowl_chole
    T=1024; R=.565*.985; p,r=F2.pack(92,(.064,.078),.565,.30,3); p=F2.settle(p,r,-.066); X,Y=F2.disc_grid(T+1,R); g=F2.gravy(X,Y,p,r,-.066,3,edge=R-np.hypot(X,Y),n=2*R/T); N=grid_normals(g['P']); N=N*np.sign(N[...,2:3]+1e-9); N=unit(corner_avg(N)); img('gravy_b_alb',lin2srgb(corner_avg(g['col'])),86); img('gravy_b_nrm',np.stack([N[...,0]*.5+.5,N[...,1]*.5+.5,corner_avg(g['rough'][...,None])[...,0]],-1),90)
elif J=='gr':
    T=1024; p,r,lev=F2.plate_chole(); g=F2.plate_gravy(1400,p,r,lev); P,ins=g['P'],g['inside']; n,m=P.shape[:2]; N=grid_normals(P); N=N*np.sign(N[...,2:3]+1e-9); yy,xx=np.meshgrid((np.arange(T)+.5)/T*(n-1),(np.arange(T)+.5)/T*(m-1),indexing='ij'); f=n/T; from scipy.ndimage import gaussian_filter as gf; s=lambda a:mc(gf(a,(max(n/T*.4,.3),max(m/T*.4,.3))),[yy,xx],order=1)
    img('gravy_r_alb',lin2srgb(np.stack([s(g['col'][...,i]) for i in range(3)],-1)),86); N=unit(np.stack([s(N[...,i]) for i in range(3)],-1)); img('gravy_r_nrm',np.stack([N[...,0]*.5+.5,N[...,1]*.5+.5,s(g['rough'])],-1),90)
elif J=='garnish':
    # one sheet for everything cut on the board: three onion slices, one lemon. layout shared with kit.py
    T=1024; A=np.ones((T,T,3))*.5; h=T//2; g=(np.arange(h)+.5)/h*2-1; U,V=np.meshgrid(g,g); th=np.arctan2(V,U)%(2*np.pi); ra=np.hypot(U,V)
    for i in range(3):
        o=F2.onion_slice(.25*(1-.04*i),i+1,nt=720,nr=300); c=o['col']; nt=720; a=np.where(ra<=.92,ra/.92*299,np.where(ra<.98,299.5+(ra-.92)/.06*9.5,309)); s=np.stack([mc(c[...,k],[th/(2*np.pi)*(nt-1),a],order=1) for k in range(3)],-1); y,x=(i//2)*h,(i%2)*h; A[y:y+h,x:x+h]=s
    L=F2.lemon_quarter(n=700); rs=lambda c,w,hh:np.stack([mc(c[...,k],np.meshgrid((np.arange(w)+.5)/w*(c.shape[0]-1),(np.arange(hh)+.5)/hh*(c.shape[1]-1),indexing='ij'),order=1).T for k in range(3)],-1)
    A[h:h+h//2,h:]=rs(L[0]['col'],h,h//2); A[h+h//2:,h:h+h//2]=rs(L[1]['col'],h//2,h//2); A[h+h//2:,h+h//2:]=rs(L[2]['col'],h//2,h//2); img('garnish_alb',lin2srgb(np.clip(A,0,1)),88)
elif J=='plaster':
    """fine lime plaster, tiling. R: tone, GB: relief"""
    T=1024; g=np.arange(T)/T*2*np.pi; u,v=np.meshgrid(g,g)
    def tn(f,o,sd):
        s=0;a=1.;tt=0
        for i in range(o): q=np.stack([np.cos(u)*f/6.28*2,np.sin(u)*f/6.28*2,np.cos(v)*f/6.28*2+sd],-1); q2=np.stack([np.sin(v)*f/6.28*2+sd*3,q[...,0]*.7+11,q[...,1]*.7+q[...,2]],-1); s=s+a*(perlin(q+i*7)+perlin(q2+i*13))*.7; tt+=a; a*=.5; f*=2.03
        return s/tt
    h=tn(6,4,3)*.55+.30*tn(34,3,9)+.30*tn(110,2,5); d=np.random.RandomState(3).normal(size=(T,T)); from scipy.ndimage import gaussian_filter as gf; pores=np.clip(gf(d,1.6,mode='wrap')/gf(d,1.6,mode='wrap').std()-2.2,0,2); h=h-.16*pores; dx=np.roll(h,-1,1)-np.roll(h,1,1); dy=np.roll(h,-1,0)-np.roll(h,1,0); img('plaster',np.stack([np.clip(.5+h*.40,0,1),np.clip(.5+dx*2.0,0,1),np.clip(.5+dy*2.0,0,1)],-1),82)
elif J=='dapple':
    """sunlight that has come through a neem tree: the gaps throw round images of the sun. tiles, 0 shade .. 1 sun"""
    T=512; rs=np.random.RandomState(12); a=np.ones((T,T),np.float32); import cv2
    for k in range(150):                                                       # twigs with leaflets on both sides
        x,y,an=rs.uniform(0,T),rs.uniform(0,T),rs.uniform(0,2*np.pi); L=rs.uniform(46,92); n=rs.randint(5,9)
        for i in range(n):
            for sd in (-1,1):
                q=i/n; cx,cy=x+np.cos(an)*L*q,y+np.sin(an)*L*q; b=an+sd*rs.uniform(.7,1.1); l=rs.uniform(13,22)*(1-.35*q); c=(cx+np.cos(b)*l*.55,cy+np.sin(b)*l*.55)
                for ox in (-T,0,T):
                    for oy in (-T,0,T): cv2.ellipse(a,(int((c[0]+ox)*16),int((c[1]+oy)*16)),(int(l*.55*16),int(l*.17*16)),float(np.degrees(b)),0,360,0.,-1,cv2.LINE_AA,4)
    y,x=np.mgrid[-11:12,-11:12]; d=np.clip(9.5-np.hypot(x,y),0,1).astype(np.float32); d/=d.sum(); b=cv2.filter2D(np.tile(a,(3,3)),-1,d)[T:2*T,T:2*T]; far=cv2.GaussianBlur(np.tile(a,(3,3)),(0,0),17)[T:2*T,T:2*T]; o=np.clip(b*.62+far*.38,0,1); o=(o-o.min())/(np.percentile(o,99)-o.min()); s=cv2.resize(np.clip(o,0,1),(256,256),interpolation=cv2.INTER_AREA); img('dapple',np.repeat(s[...,None],3,-1),80,False); print('mean',s.mean())
json.dump(sizes,open(f'sizes_{J}.json','w')); print(J,round(time.time()-t,1),'s',{k:f'{v/1e3:.0f}K' for k,v in sizes.items()},flush=True)
