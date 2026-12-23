"""second pack format: surfaces that are grids travel as grids. Each value is predicted from its three neighbours, only the surprise is stored"""
from webio import *
def zig(r): return (r<<1)^(r>>63)
def _bytes(z):
    """columns of non-negative ints -> low bytes, then high bytes if any are needed"""
    z=np.asarray(z); lo=(z&255).astype(np.uint8).tobytes(); return (lo,0) if z.max(initial=0)<256 else (lo+(z>>8).astype(np.uint8).tobytes(),1)
def surprise(q):
    """q: (...,h,w) ints -> residual against left+up-upleft"""
    p=np.zeros_like(q); p[...,0,1:]=q[...,0,:-1]; p[...,1:,0]=q[...,:-1,0]; p[...,1:,1:]=q[...,1:,:-1]+q[...,:-1,1:]-q[...,:-1,:-1]; return q-p
class Pack2(Pack):
    def planes2(s,q):
        """q: (h,w,c) or (tiles,h,w,c) ints"""
        o=[]
        for c in range(q.shape[-1]): b,hi=_bytes(zig(surprise(q[...,c])).ravel()); o.append([s._add(b),hi])
        return o
    def g2(s,a,bits=12,lo=None,hi=None):
        a=np.asarray(a,np.float64); a=a[...,None] if a.ndim==2 else a; f=a.reshape(-1,a.shape[-1]); lo=f.min(0) if lo is None else np.asarray(lo,float); hi=f.max(0) if hi is None else np.asarray(hi,float); d=np.maximum(hi-lo,1e-9); m=(1<<bits)-1; q=np.round(np.clip((a-lo)/d,0,1)*m).astype(np.int64)
        return dict(o=s.planes2(q),lo=[round(float(x),6) for x in lo],k=[float(f'{x/m:.8g}') for x in d],n=a.shape[-1])
    def grid(s,name,kind,P,matrix=None,bits=12,tri='plain',flip=False,mask=None,uv=None,**extra):
        """P (h,w,3). uv: 'octa' | (u of columns, v of rows)"""
        P=np.asarray(P,float).copy(); h,w=P.shape[:2]
        if mask is not None:                                            # cells outside keep the value of their nearest neighbour inside
            i=cv2.distanceTransformWithLabels((~mask).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)[1]; ids=np.zeros(i.max()+1,int); ids[i[mask]]=np.flatnonzero(mask.ravel()); P=P.reshape(-1,3)[ids[i]]
        e=dict(name=name,kind=kind,count=int(h*w),grid=[h,w],tri=tri,flip=int(flip),p=s.g2(P,bits),**extra)
        if mask is not None: r=np.packbits(mask.ravel().astype(np.uint8),bitorder='little'); e['mask']=s._add(r.tobytes())
        if uv is not None and uv!='octa': e['u'],e['v']=[[round(float(x),5) for x in q] for q in uv]
        if matrix is not None: e['matrix']=[round(float(x),6) for x in np.asarray(matrix).T.ravel()]
        s.head['m'].append(e); return e
    def add(s,**e): s.head['m'].append(e); return e
def facing(P,want):
    """does the winding (row+1,col)-(row,col+1) look the way we want? P (h,w,3), want (h,w,3) or 3"""
    n=grid_normals(P); return float((n*want).sum())>0
import cv2
