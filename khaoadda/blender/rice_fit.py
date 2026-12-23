"""per grain light: colour x (1 + g.n + h.t): a linear gradient over the grain's own surface, fitted to the 49 baked points"""
import numpy as np
from foodlib import *
def rot(q): 
    x,y,z,w=q.T; return np.stack([1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],-1).reshape(-1,3,3)
def grain_frame(a=7,b=7):
    G=rice_grain(a,b); N=grid_normals(G); c=G.mean(1,keepdims=True); N=N*np.sign((N*(G-c)).sum(-1,keepdims=True)+1e-12); return G.reshape(-1,3),N.reshape(-1,3)
def fit(Z,i,view=(0.,-.6,.8),reg=.02):
    n=len(Z['rice_pos']); L=Z['rice_s'+i].astype(np.float64).reshape(n,49,3); G,N=grain_frame(); R=rot(Z['rice_quat']); nw=np.einsum('nij,kj->nki',R,N); t=G[:,np.argmax(np.ptp(G,axis=0))]; t=t/np.abs(t).max(); t=np.broadcast_to(t[None],(n,49))
    lum=L@[.2126,.7152,.0722]; v=np.array(view)/np.linalg.norm(view); w=.06+np.clip(nw@v,0,1)
    A=np.concatenate([np.ones((n,49,1)),nw,t[...,None]],-1); Aw=A*w[...,None]; M=np.einsum('nki,nkj->nij',Aw,A)+np.diag([0,reg,reg,reg,reg])*w.sum(1)[:,None,None]; b=np.einsum('nki,nk->ni',Aw,lum); c=np.linalg.solve(M,b[...,None])[...,0]
    col=np.einsum('nk,nkc->nc',w,L)/w.sum(1)[:,None]; cl=np.maximum(col@[.2126,.7152,.0722],1e-5)
    base=np.maximum(c[:,0],.02); g=c[:,1:]/base[:,None]; k=np.maximum(1,np.linalg.norm(g[:,:3],axis=1)/3.); g=g/k[:,None]; C=col/cl[:,None]*base[:,None]
    pred=np.maximum(base[:,None]*(1+np.einsum('nki,ni->nk',A[...,1:],g)),0); return C,np.clip(g,-4,4),lum,pred,w,cl
if __name__=='__main__':
    Z=np.load('bake/r.npz')
    for i in '01':
        C,g,lum,pred,w,cl=fit(Z,i); top=Z['rice_pos'][:,2]>np.percentile(Z['rice_pos'][:,2],50); k=(w>.3)&top[:,None]; e=lambda p:np.sqrt(((p-lum)[k]**2).mean()); flat=np.broadcast_to(np.load('bake/r.npz')['rice_s'+i].astype(float).reshape(-1,49,3).mean(1)@[.2126,.7152,.0722],(49,len(lum))).T
        print('hour',i,'visible points: baked mean',lum[k].mean().round(3),' old export',flat[k].mean().round(3),'rmse',e(flat).round(3),' new fit',pred[k].mean().round(3),'rmse',e(pred).round(3),' g size',np.percentile(np.linalg.norm(g[:,:3],axis=1),[10,50,90]).round(2),'C max',C.max().round(2))
