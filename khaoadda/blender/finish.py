"""last touches made on export, after the light is baked: none of them changes how light falls, only what is seen from very close"""
import numpy as np
from scipy.spatial import cKDTree
from foodlib import *
from rice_fit import rot
# the plate's profile (same points as plate.PLT, which needs Blender to import)
PLT=smooth_profile([(.0001,.030),(.6,.030),(1.05,.030),(1.20,.036),(1.31,.066),(1.40,.112),(1.455,.138),(1.485,.146),(1.505,.137),(1.500,.120),(1.43,.082),(1.32,.034),(1.20,.004),(1.1,.0),(.6,.0),(.0001,.0)],170)
_k=int(np.argmax(PLT[:,1]))
def floor_z(r): return np.interp(r,PLT[:_k+1,0],PLT[:_k+1,1])                    # upper face of the plate
def rest_on_plate(V):
    """nothing reaches through the plate: what lies below its upper face is laid just under that face"""
    V=np.array(V,float); r=np.hypot(V[:,0],V[:,1]); z=floor_z(r)-.004; low=(r<1.48)&(V[:,2]<z); V[low,2]=z[low]; return V,int(low.sum())
HOURS=((8.,.624,1.98,62.),(38.,.576,2.16,48.))                                           # world.DAY at the two baked hours of the rice plate: azimuth, sky, sun, elevation
def daylight(N):
    """how much light a small slope receives, next to flat ground (mean of the two baked hours)"""
    o=0
    for az,amb,sun,el in HOURS:
        a,e=np.radians(az),np.radians(el); S=np.array([np.sin(a)*np.cos(e),np.cos(a)*np.cos(e),np.sin(e)]); F=np.array([-.35,-1,.75]); F=F/np.linalg.norm(F)
        f=lambda n:sun*np.clip(n@S,0,1)+np.pi*amb*(.5+.5*n[...,2])+.26*np.clip(n@F,0,1)+.9*(.5-.5*n[...,2]); o=o+f(N)/f(np.array([0,0,1.]))/2
    return o
def gravy_lip(P,chick,R=1.275,w=.064):
    """a thick gravy ends in a rounded lip that touches the plate, bulging round the outer chickpeas; under the rice it simply runs out. returns points, share of light"""
    from scipy.ndimage import gaussian_filter1d
    P=np.array(P,float); x,y,z=P[...,0],P[...,1],P[...,2]; r=np.hypot(x,y); a=np.arctan2(y,x); th=np.linspace(-np.pi,np.pi,4097)[:-1]
    out=1.262+.030*fbm(np.stack([np.cos(th)*2.6,np.sin(th)*2.6,np.full(th.shape,7.7)],-1),3)
    for c,ra in zip(*chick):
        cr=np.hypot(c[0],c[1])
        if cr+ra<1.15: continue
        d=(th-np.arctan2(c[1],c[0])+np.pi)%(2*np.pi)-np.pi; q=cr*np.sin(d); k=(np.abs(q)<ra)&(np.abs(d)<.5); out[k]=np.maximum(out[k],cr*np.cos(d[k])+np.sqrt(ra**2-q[k]**2)+.030)
    out=gaussian_filter1d(out,14,mode='wrap'); Ro=np.interp(a,th,out,period=2*np.pi); w0=.12; f=np.clip((r-(R-w0))/w0,0,1); r2=r+f**3*(Ro-R);                                                                 # only the last few millimetres move: every chickpea keeps its hollow
    t=np.clip((r2-(Ro-w))/w,0,1); u=np.clip((rice_edge(y)-x-.005)/.12,0,1); base=floor_z(r2)-.003; rim=.018*np.exp(-np.maximum(R-r,0)/.018)   # rim: undo the climb meant for a bowl's wall
    k=np.sqrt(np.maximum((1-t**2.2)*(1-u**2.2),0)); s=r2/np.maximum(r,1e-9); Q=np.stack([x*s,y*s,base+np.maximum(z-rim-base,.004)*k],-1)
    nn=lambda A:(lambda n:n*np.sign(n[...,2:3]+1e-9))(grid_normals(A)); on=np.maximum(sstep(0,.25,t),sstep(0,.25,u)); share=np.clip(daylight(nn(Q))/daylight(nn(P)),.2,1.15)*(.62+.38*k)
    return Q,mix(np.ones_like(share),share,on)
def cover_rice(Z,light,limit=2600,seed=11):
    """more grains exactly where the bed shows through. light: [(colour, gradient), …] per baked grain, borrowed from the nearest ones"""
    rs=np.random.RandomState(seed); pos,q0,sc=Z['rice_pos'],Z['rice_quat'],Z['rice_scale']; ax=rot(q0)[:,:,0]
    # evenly spread points on the surface of the heap
    M=260000; a=rs.uniform(-1.30,.14,M); b=rs.uniform(-1.30,1.30,M); e=.006; hx=(rice_h(a+e,b)-rice_h(a-e,b))/(2*e); hy=(rice_h(a,b+e)-rice_h(a,b-e))/(2*e); A=np.sqrt(1+hx*hx+hy*hy)
    g=np.hypot(a,b); ok=((g<1.245)|((g<1.285)&(a>rice_edge(b)-.34)))&(a<rice_edge(b)+.03)&(rs.uniform(size=M)<A/4); a,b,hx,hy=a[ok],b[ok],hx[ok],hy[ok]; S=np.stack([a,b,np.maximum(rice_h(a,b),floor_z(np.hypot(a,b))+.013)],1); N=np.stack([-hx,-hy,np.ones(len(a))],1); N/=np.linalg.norm(N,axis=1,keepdims=True)
    T=cKDTree(S); free=np.ones(len(S),bool); HL=.034; W=.0135
    def covers(p,d,s):
        i=np.array(T.query_ball_point(p,HL*s+W+.012),int)
        if not len(i): return i
        v=S[i]-p; u=np.clip(v@d,-HL*s,HL*s); w=v-u[:,None]*d; n=(w*N[i]).sum(1); w=w-n[:,None]*N[i]; return i[(np.linalg.norm(w,axis=1)<W*s*np.sqrt(np.maximum(1-(u/(HL*s*1.12))**2,.05)))&(np.abs(n)<.045)]
    for p,d,s in zip(pos,ax,sc): free[covers(p,d,s)]=False
    before=free.mean(); P=[];Q=[];C=[];K=[]; order=rs.permutation(len(S))
    for k in order:
        if len(P)>=limit: break
        if not free[k]: continue
        n=N[k]; best=None
        for _ in range(5):                                                                 # of a few ways to lie, the one that closes the most
            y=rs.uniform(0,2*np.pi); t=np.array([np.cos(y),np.sin(y),0]); t-=n*(t@n); t/=np.linalg.norm(t); ti=rs.normal()*.13; d=t*np.cos(ti)+n*np.sin(ti); s=rs.uniform(.92,1.14); c=covers(S[k],d,s); g=free[c].sum()
            if best is None or g>best[0]: best=(g,d,s,c)
        g,d,s,c=best; b2=np.cross(n,d); b2/=np.linalg.norm(b2); u=np.cross(d,b2); ro=rs.uniform(0,2*np.pi); y2=b2*np.cos(ro)+u*np.sin(ro); z2=np.cross(d,y2)
        free[c]=False; P.append(S[k]+n*rs.uniform(-.006,.006)); Q.append(np.stack([d,y2,z2],1)); C.append(s); K.append(n)
    P,R,s=np.array(P),np.array(Q),np.array(C); m=len(P); tr=R[:,0,0]+R[:,1,1]+R[:,2,2]
    # rotation matrices -> quaternions (x, y, z, w)
    def quat(m):
        t=np.trace(m); 
        if t>0: r=np.sqrt(1+t)*2; return [(m[2,1]-m[1,2])/r,(m[0,2]-m[2,0])/r,(m[1,0]-m[0,1])/r,r/4]
        i=int(np.argmax(np.diag(m))); j,k=(i+1)%3,(i+2)%3; r=np.sqrt(max(1+m[i,i]-m[j,j]-m[k,k],1e-12))*2; q=[0,0,0,(m[k,j]-m[j,k])/r]; q[i]=r/4; q[j]=(m[j,i]+m[i,j])/r; q[k]=(m[k,i]+m[i,k])/r; return q
    qn=np.array([quat(x) for x in R]); assert np.abs(rot(qn)-R).max()<1e-6
    soak=sstep(.16,-.02,rice_edge(P[:,1])-P[:,0]+rs.normal(size=m)*.035); c=ramp(rs.uniform(size=m),[(0,'#f1e8d2'),(.5,'#faf5e8'),(1,'#fffcf4')]); c=mix(c,hexl('#c26a22')[None],(soak*.85)[:,None])
    d,i=cKDTree(pos).query(P,k=9); w=np.exp(-(d/.045)**2)+1e-6; w/=w.sum(1,keepdims=True); out=[]
    for C0,g0 in light: out.append((np.concatenate([C0,(C0[i]*w[...,None]).sum(1)*.94]),np.concatenate([g0,(g0[i]*w[...,None]).sum(1)])))
    print(f'rice: {len(pos)} grains leave {before*100:.1f}% of the bed bare; {m} more leave {free.mean()*100:.1f}%')
    return np.concatenate([pos,P]),np.concatenate([q0,qn]),np.concatenate([sc,s]),np.concatenate([Z['rice_col'],c]),out
def unbury(V,N,F,L,every,rays=36):
    """city model: light is kept per corner, so one wrong corner smears black over the whole panel it belongs to. Two kinds are wrong:
    corners that see the sky but hold no light (two roofs modelled at exactly the same height shade each other), and corners pressed against
    another part, whose darkness belongs to the last millimetre and not to the panel. Both take the light of the panel, or of the nearest sound
    corners facing the same way. Corners in the sun's shadow keep their light. L: light per corner at the two hours"""
    import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector
    V,N,F=np.asarray(V,float),np.asarray(N,float),np.asarray(F); N=N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9); T=BVHTree.FromPolygons(every[0].tolist(),every[1].tolist())
    rel=np.stack([a.mean(-1)/np.percentile(a.mean(-1),95) for a in L]); dark=rel.min(0)<.34; todo=np.where(dark[F].any(1))[0]
    rs=np.random.RandomState(3); u=rs.uniform(size=(rays,2)); r=np.sqrt(u[:,0]); D=np.stack([r*np.cos(6.2832*u[:,1]),r*np.sin(6.2832*u[:,1]),np.sqrt(1-u[:,0])],1)
    def sky(p,W,far): p=Vector(p.tolist()); return np.mean([T.ray_cast(p,d,far)[0] is None for d in W])           # share of the sky a point sees
    wrong={}
    for f in todo:
        t=F[f]; P=V[t]; n=np.cross(P[1]-P[0],P[2]-P[0]); l=np.linalg.norm(n)
        if l<1e-12: continue
        n/=l; n*=np.sign(n@N[t].mean(0)+1e-12); a=np.cross(n,[.3,.9,.31]); a/=np.linalg.norm(a); W=[Vector(d.tolist()) for d in D@np.stack([a,np.cross(n,a),n])]; c=P.mean(0)
        for k in range(3):
            if not dark[t[k]]: continue
            at=lambda q:P[k]+(c-P[k])*q+n*.0012; o=sky(at(.03),W,.5); q=max(o,sky(at(.3),W,.5),sky(at(.55),W,.5)*.9)
            if (q>.25 and rel[:,t[k]].min()<.15*q) or (o<.42 and q>=.3 and q>=1.5*o): wrong.setdefault(int(t[k]),[]).append((q,[int(j) for j in t]))
    ok=np.ones(len(V),bool); ok[list(wrong)]=False; G=np.where(ok&(rel.max(0)>.2))[0]; K=cKDTree(np.c_[V[G],N[G]*.8]); out=[a.copy() for a in L]; near=0
    for v,items in wrong.items():
        q=max(i[0] for i in items); c=sorted({j for i in items for j in i[1] if ok[j] and rel[:,j].max()>.2})
        if not c: d,i=K.query(np.r_[V[v],N[v]*.8],k=6); c=G[i[d<.6]]; near+=1
        if not len(c): continue
        w=1/(np.linalg.norm(V[c]-V[v],axis=1)+.02); w/=w.sum()
        for o,a in zip(out,L): o[v]=np.maximum(a[v],(a[c]*w[:,None]).sum(0)*min(1,q*1.05)*.94)
    print(f'{int(dark.sum())} dark corners, {len(wrong)} of them wrong and corrected ({near} from neighbours)'); return out
