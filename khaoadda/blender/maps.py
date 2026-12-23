"""albedo / normal / roughness maps straight from the procedural models. usage: maps.py job"""
import sys,time; t=time.time()
from webio import *
J=sys.argv[1]
def unit(n): return n/np.maximum(np.linalg.norm(n,axis=-1,keepdims=True),1e-9)
def bread_maps(kind,seed,T,TN,q):
    b=bread(T+1,kind,seed); img(f'{kind}{seed}_alb',lin2srgb(corner_avg(b['col'])),q); N=unit(corner_avg(b['N'])); 
    if TN!=T: N=unit(N.reshape(TN,T//TN,TN,T//TN,3).mean((1,3)))
    img(f'{kind}{seed}_nrm',N*.5+.5,86)
if J[0]=='B': bread_maps('bhatura',int(J[1:]),2048,1024,80)
elif J[0]=='P': bread_maps('puri',int(J[1:]),1024,1024,82)
elif J=='H':
    from hero_const import SOFT
    b=bread(1025,'bhatura',5,SOFT); a=np.radians(95); Rz=np.array([[np.cos(a),-np.sin(a),0],[np.sin(a),np.cos(a),0],[0,0,1]]); img('hero_nrm',unit(corner_avg(b['N']@Rz.T))*.5+.5,86)
elif J=='chick':
    A=np.zeros((512,1024,3)); N=np.ones((512,1024,3))*.5
    for k in range(7):
        g=np.clip((np.arange(256)+.5)/256,0,1); g=np.clip((g-.03)/.94,0,1); n=385; c=chickpea(n,k); G=grid_normals(c['P']); D=octa_dirs(n); G=G*np.sign((G*D).sum(-1,keepdims=True)+1e-9)
        from scipy.ndimage import map_coordinates as mc
        yy,xx=np.meshgrid(g*(n-1),g*(n-1),indexing='ij'); s=lambda a:np.stack([mc(a[...,i],[yy,xx],order=1) for i in range(3)],-1); y,x=(k//4)*256,(k%4)*256
        A[y:y+256,x:x+256]=lin2srgb(s(c['col'])); N[y:y+256,x:x+256]=unit(s(G))*.5+.5
    img('chick_alb',A,84); img('chick_nrm',N,86)
elif J in('gb','gr'):
    T=1024
    if J=='gb': p,r=pack(128,(.055,.067),.565,.30,3); g=gravy(T+1,.565*.985,p,r,-.062,3,fine=.0005)
    else: p,r=pack_plate(250); g=gravy(T+1,1.275,p,r,.118,6,fine=.0004); from finish import gravy_lip; g['P'],share=gravy_lip(g['P'],(p,r)); g['col']=g['col']*share[...,None]
    N=grid_normals(g['P']); N=N*np.sign(N[...,2:3]+1e-9); N=unit(corner_avg(N)); img('gravy_'+J[1]+'_alb',lin2srgb(corner_avg(g['col'])),82); img('gravy_'+J[1]+'_nrm',np.stack([N[...,0]*.5+.5,N[...,1]*.5+.5,corner_avg(g['rough'][...,None])[...,0]],-1),96 if J=='gr' else 86)
elif J=='plaster':
    """tiling lime-plaster detail for the counter: soft trowel marks + fine grain. R = height-ish albedo variation, GB = normal xy"""
    T=1024; g=np.arange(T)/T*2*np.pi; u,v=np.meshgrid(g,g); k=2.2                       # torus embedding makes it tile
    def tn(f,o,sd):
        s=0;a=1.;tt=0
        for i in range(o): q=np.stack([np.cos(u)*f/6.28*2,np.sin(u)*f/6.28*2,np.cos(v)*f/6.28*2+sd],-1); q2=np.stack([np.sin(v)*f/6.28*2+sd*3,q[...,0]*.7+11,q[...,1]*.7+q[...,2]],-1); s=s+a*(perlin(q+i*7)+perlin(q2+i*13))*.7; tt+=a; a*=.55; f*=2.03
        return s/tt
    h=tn(5,5,3)*1.0+.28*tn(60,3,9)+.16*np.clip(tn(24,2,21)-.12,0,1); dx=(np.roll(h,-1,1)-np.roll(h,1,1)); dy=(np.roll(h,-1,0)-np.roll(h,1,0)); img('plaster',np.stack([np.clip(.5+h*.42,0,1),np.clip(.5+dx*2.2,0,1),np.clip(.5+dy*2.2,0,1)],-1),80)
json.dump(sizes,open(f'sizes_{J}.json','w')); print(J,round(time.time()-t,1),'s',{k:f'{v/1e3:.0f}K' for k,v in sizes.items()},flush=True)
