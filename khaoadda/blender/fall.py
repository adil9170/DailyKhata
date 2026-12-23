"""five puri dropped from the ladle: free fall under real gravity (1 unit = 10 cm), two dying hops, a wobble that settles
exactly into the pose the dish is dressed in -> fall2.json   frames x puri x [x,y,z,qw,qx,qy,qz], 60 a second"""
import sys,json,math; sys.argv=['x']
import bpy, mathutils, numpy as np
from dishes import poses
G=98.; FPS=60; P=poses('p'); Q=mathutils.Quaternion
#      starts at, falls from, drift (x,y), tilt axis angle, tilt, spin, bounce
HOW=[(.00,3.1,(-.10,.16),200,.62,.35,.20),(.06,3.5,(-.22,.05),130,.70,-.50,.24),(.12,3.7,(.20,.10),40,.66,.45,.22),(.21,4.1,(-.16,-.20),250,.74,-.40,.18),(.27,4.5,(.18,-.14),320,.70,.55,.20)]
N=84; F=np.zeros((N,5,7))
for j,((s,pose),(t0,h,dr,ax,tilt,spin,e)) in enumerate(zip(P,HOW)):
    p=np.array(pose[:3]); q=Q(pose[3:]); a=math.radians(ax); axis=mathutils.Vector((math.cos(a),math.sin(a),0)); tf=math.sqrt(2*h/G); v=G*tf; hops=[]; tt=tf; u=v*e
    for k in range(3): hops.append((tt,u)); tt+=2*u/G; u*=e*1.25
    for i in range(N):
        t=i/FPS-t0
        if t<0: z=h; k=1.; w=1.
        elif t<tf: z=h-.5*G*t*t; k=1-.60*t/tf; w=1-.72*t/tf                                  # turns towards its place while it falls
        else:
            z=0.
            for a0,u0 in hops:
                d=t-a0
                if 0<=d<2*u0/G: z=u0*d-.5*G*d*d
            d=t-tf; k=.40*math.exp(-d/.085)*math.cos(d*19.); w=.28*math.exp(-d/.11)
        r=Q(axis,tilt*k)@Q((0,0,1),spin*k)@q; lift=.34*abs(math.sin(tilt*k)) if t>=tf else .34*math.sin(tilt*.40)*max(0,min(1,t/tf)) if t>0 else 0
        F[i,j]=[p[0]+dr[0]*w,p[1]+dr[1]*w,p[2]+z+lift,r.w,r.x,r.y,r.z]
    F[:,j,3:]*=np.sign((F[:,j,3:]*F[-1:,j,3:]).sum(-1,keepdims=True))
last=np.array([p for _,p in P]); d=F[-1]-last; d[:,3:]=np.minimum(abs(F[-1,:,3:]-last[:,3:]),abs(F[-1,:,3:]+last[:,3:])); print('off the dressed pose at the end:',abs(d).max().round(6)); w=np.linspace(0,1,8)[:,None,None]**2*(3-2*np.linspace(0,1,8)[:,None,None])
sg=np.sign((F[-1,:,3:]*last[:,3:]).sum(-1,keepdims=True)); tgt=last.copy(); tgt[:,3:]*=sg; F[-8:]=F[-8:]*(1-w)+tgt*w; F[...,3:]/=np.linalg.norm(F[...,3:],axis=-1,keepdims=True)
# nothing may pass through anything else on the way down: centres of falling ones against resting ones
for i in range(0,N,6):
    for a in range(5):
        for b in range(a+1,5):
            D=F[i,b,:3]-F[i,a,:3]; 
            if np.hypot(*D[:2])<.75 and abs(D[2])<.30: print('close',i,a,b,D.round(2))
v=np.linalg.norm(np.diff(F[...,:3],axis=0),axis=-1); print('all still after',(np.where(v.max(1)>.002)[0].max()+1)/FPS,'s of',N/FPS); json.dump(dict(frames=F.round(5).tolist()),open('data/fall.json','w'))
