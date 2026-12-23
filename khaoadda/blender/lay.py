"""Rice: some grains run right through the plate, and on the side that faces us their tips show under its rim.
Those buried in the heap are left out, the few loose ones are laid flat. The rest stays where it fell, with the light it was given there."""
import numpy as np
from scipy.spatial import cKDTree
def tidy(V,R,sc,at,P,O=(0,0,0)):
    """V: points of one grain; R,sc,at: turn, size and place of each; P: profile of the plate (r,z), inside first. returns (places, turns, leave out)"""
    P,O=np.asarray(P,float),np.asarray(O,float); i=int(np.argmax(P[:,0])); low,up=P[i:][::-1],P[:i+1]; v=V.reshape(-1,3); R,at=R.copy(),at.copy(); X=np.einsum('nij,kj->nki',R,v)*sc[:,None,None]+at[:,None]-O; c0=at-O
    tip=(X[...,2]<np.interp(np.hypot(X[...,0],X[...,1]),low[:,0],low[:,1])+.002).any(1)&(c0[:,1]<.35*np.hypot(c0[:,0],c0[:,1]))      # the far side of the rim is never seen from below
    near=np.array([len(q)-1 for q in cKDTree(at).query_ball_point(at,.075)]); loose=tip&(near<=3); out=tip&~loose
    for k in np.flatnonzero(loose):
        c=c0[k]; r=np.hypot(c[0],c[1]); e=np.array([c[0],c[1],0.])/max(r,1e-6); t=(np.interp(r+.03,*up.T)-np.interp(r-.03,*up.T))/.06; N=np.array([-t*e[0],-t*e[1],1.]); N/=np.linalg.norm(N); d=R[k][:,0]; g=d-N*(d@N)
        if np.linalg.norm(g)<.05: g=np.cross(N,e)
        g/=np.linalg.norm(g); a=np.cross(d,g); K=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]); R[k]=(np.eye(3)+K+K@K/(1+float(d@g)))@R[k]
        Y=(v*sc[k])@R[k].T+c; at[k,2]+=max(0.,float((np.interp(np.hypot(Y[:,0],Y[:,1]),*up.T)-Y[:,2]).max())+.001)
    print('  rice: tips under the rim',int(tip.sum()),'of them loose and laid flat',int(loose.sum()),'left out',int(out.sum()),flush=True); return at,R,out

class Top:
    """how high the grains reach, seen from above"""
    def __init__(s,V,cell=.008):
        s.c=cell; s.lo=V[:,:2].min(0)-.05; n=np.ceil((V[:,:2].max(0)+.05-s.lo)/cell).astype(int)+1; q=((V[:,:2]-s.lo)/cell).astype(int); z=np.full(n,-9.); np.maximum.at(z,(q[:,0],q[:,1]),V[:,2]); from scipy.ndimage import maximum_filter; s.z=maximum_filter(z,3)
    def __call__(s,p): q=np.clip(((p[:,:2]-s.lo)/s.c).astype(int),0,np.array(s.z.shape)-1); return s.z[q[:,0],q[:,1]]
def seat(parts,x,y,size,heap,top,through=94):
    """a sprig sprinkled on the rice lies on the grains: tilted like the heap under it, as low as the grains allow. parts: [points] around (0,0,0). returns turn and place"""
    d=size*.75; gx=(heap(x+d,y)-heap(x-d,y))/(2*d); gy=(heap(x,y+d)-heap(x,y-d))/(2*d); N=np.array([-gx,-gy,1.]); N/=np.linalg.norm(N); a=np.cross([0,0,1.],N); K=np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]); R=np.eye(3)+K+K@K/(1+N[2])
    at=np.array([x,y,float(heap(x,y))]); P=np.concatenate([p.reshape(-1,3) for p in parts])@R.T+at; low=P[:,2]<np.percentile(P[:,2],99.9); at[2]+=float(np.percentile((top(P)-P[:,2])[low],through))+.002; return R,at
