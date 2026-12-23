"""flat plaster geometry: quads, polygons and prisms with facade coordinates. used by city.py"""
import numpy as np, math
from foodlib import *
from shapely.geometry import Polygon, LineString, Point, box as sbox
from shapely import affinity, constrained_delaunay_triangles
from scipy.spatial import Delaunay
m=1/40.                                                                    # one real metre, in units
class Geo:
    """flat-shaded quads and triangles with per-vertex colour and facade coordinates"""
    def __init__(s): s.P=[];s.N=[];s.C=[];s.U=[];s.K=[];s.F=[];s.S=[];s.n=0
    def _add(s,P,N,col,uv,k,F,S=None): s.S.append(P if S is None else S);s.P.append(P);s.N.append(N);s.C.append(np.broadcast_to(col,(len(P),3)).copy());s.U.append(uv);s.K.append(np.tile(np.atleast_2d(np.asarray(k,float)),(len(P),1)));s.F.append(F+s.n);s.n+=len(P)
    def quad(s,a,b,c,d,col,nu=1,nv=1,uv=None,k=(0.,0.,0.,0.)):
        """a->b along u, a->d along v; normal = (b-a)x(d-a)"""
        a,b,c,d=[np.asarray(q,float) for q in (a,b,c,d)]; u,v=np.meshgrid(np.linspace(0,1,nu+1),np.linspace(0,1,nv+1)); u=u[...,None];v=v[...,None]; P=((a*(1-u)+b*u)*(1-v)+(d*(1-u)+c*u)*v).reshape(-1,3); n=np.cross(b-a,d-a); n/=np.linalg.norm(n)+1e-12
        # where light is measured: a little inside the panel, never exactly on a joint with its neighbour
        eu=min(.3,.009/(np.linalg.norm(b-a)+1e-9)); ev=min(.3,.009/(np.linalg.norm(d-a)+1e-9)); us=np.clip(u,eu,1-eu); vs=np.clip(v,ev,1-ev); Sm=((a*(1-us)+b*us)*(1-vs)+(d*(1-us)+c*us)*vs).reshape(-1,3)
        U=np.zeros((len(P),2)) if uv is None else np.stack([uv[0]+(uv[2]-uv[0])*u.ravel(),uv[1]+(uv[3]-uv[1])*v.ravel()],1); i=np.arange((nu+1)*(nv+1)).reshape(nv+1,nu+1); q=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4); s._add(P,np.tile(n,(len(P),1)),col,U,k,np.concatenate([q[:,:3],q[:,[0,2,3]]]),Sm)
    def poly(s,g,z,col,step=.11,k=(0.,0.,0.,0.),up=True):
        """flat polygon, filled with a grid of sample points so soft shadows can land on it"""
        for p in getattr(g,'geoms',[g]):
            if p.is_empty or p.area<1e-6: continue
            q=[]
            for r in [p.exterior,*p.interiors]:
                L=r.length; k_=max(4,int(L/step)); q+=[r.interpolate(t*L/k_).coords[0] for t in range(k_)]+list(r.coords)[:-1]
            x0,y0,x1,y1=p.bounds; gx,gy=np.meshgrid(np.arange(x0+step/2,x1,step),np.arange(y0+step/2,y1,step)); ins=p.buffer(-step*.35); q+=[(a,b) for a,b in zip(gx.ravel(),gy.ravel()) if ins.contains(Point(a,b))]
            q=np.unique(np.round(np.array(q),6),axis=0); T=Delaunay(q).simplices; c=q[T].mean(1); pb=p.buffer(1e-5); T=T[[pb.contains(Point(*a)) for a in c]]
            A=q[T]; w=(A[:,1,0]-A[:,0,0])*(A[:,2,1]-A[:,0,1])-(A[:,1,1]-A[:,0,1])*(A[:,2,0]-A[:,0,0]); T[w<0]=T[w<0][:,::-1]; T=T[np.abs(w)>1e-9]
            if not up: T=T[:,::-1]
            s._add(np.c_[q,np.full(len(q),z)],np.tile([0,0,1. if up else -1.],(len(q),1)),col,np.zeros((len(q),2)),k,T)
    def prism(s,g,z0,z1,col,roof=None,k=(0.,0.,0.,0.),cs=.10,rs_=.0775,step=.11,bottom=False):
        for p in getattr(g,'geoms',[g]):
            if p.is_empty: continue
            p=Polygon(p.exterior.coords,[r.coords for r in p.interiors]); 
            for r,sg in [(p.exterior,1)]+[(q,-1) for q in p.interiors]:
                c=np.array(r.coords); ccw=r.is_ccw
                if ccw!=(sg>0): c=c[::-1]
                u=0.
                for a,b in zip(c[:-1],c[1:]):
                    L=np.hypot(*(b-a)); 
                    if L<1e-4: continue
                    s.quad((*a,z0),(*b,z0),(*b,z1),(*a,z1),col,max(1,int(round(L/cs))),max(1,int(round((z1-z0)/rs_))),(u/m,z0/m,(u+L)/m,z1/m),k); u+=L
            s.poly(p,z1,roof if roof is not None else col,step)
            if bottom: s.poly(p,z0,col,step,up=False)
    def box(s,c,sz,yaw,col,z0,z1,**k): L,B=sz; q=affinity.translate(affinity.rotate(sbox(-L/2,-B/2,L/2,B/2),yaw,use_radians=True,origin=(0,0)),*c); s.prism(q,z0,z1,col,**k)
    def tube(s,path,w,z0,z1,col,step=.09,**k):
        """box section swept along a polyline"""
        g=LineString(path).buffer(w/2,cap_style=2,join_style=2); s.prism(g,z0,z1,col,cs=step,rs_=.2,step=max(step,.11),bottom=True,**k)
    def arrays(s): return [np.concatenate(a) for a in (s.P,s.N,s.C,s.U,s.K,s.F)]
    def samples(s): return np.concatenate(s.S)
