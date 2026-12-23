"""which parts of the grains of rice the camera can ever see (numpy only)"""
import math,numpy as np
import food as F2
def seen_points(pos,R,sc,V,N):
    """for every point of every grain (V: points of one grain, N: normals in the world): how many of the places the camera goes to can see it"""
    G=F2.grain(30,14).reshape(-1,3); D=(np.einsum('nij,kj->nki',R,G)*sc[:,None,None]+pos[:,None]).reshape(-1,3); P=(np.einsum('nij,kj->nki',R,V)*sc[:,None,None]+pos[:,None]).reshape(-1,3); n=N.reshape(-1,3); got=np.zeros(len(P)); px=.0030; W=1200
    for az in (-38,-14,8,34):
        for el in (22,38,58,80):
            a,e=math.radians(az),math.radians(el); o=np.array([math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)]); x=np.array([math.cos(a),math.sin(a),0]); y=np.cross(o,x); z=np.full(W*W,-9.)
            c=lambda q,d:np.floor(q/px+d).astype(int).clip(-W//2,W//2-1)+W//2
            for dx,dy in((0,0),(.5,.5)): np.maximum.at(z,c(D@y,dy)*W+c(D@x,dx),D@o)
            got+=(P@o>=z[c(P@y,0)*W+c(P@x,0)]-.0050)*np.clip((n@o)*3,0,1)
    return got.reshape(len(pos),-1)
