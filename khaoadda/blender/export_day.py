"""bake/day.json -> khaoadda/src/stage/light.json: light on open counter through the day, and sky light along the low wall's profile"""
import json,numpy as np
from counter import day,LEDGE
J=json.load(open('bake/day.json')); H=J['hours']; base=np.array(J['base']); face=np.array(J['face']); P=np.array(J['prof']); end=np.array(J['end'])
s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; s/=s[-1]; t=np.gradient(P,axis=0); n=np.stack([-t[:,1],t[:,0]],1); n/=np.linalg.norm(n,axis=1,keepdims=True)
if n[-1,1]<0: n=-n
print('normals: front',n[9].round(2),'top',n[-1].round(2)); rows=[];hrs=[];err=[]
for i,h in enumerate(H):
    D=day(h); d=D['d']; E=D['kc']*D['kp']/np.pi; N=np.stack([n[:,0]*0,n[:,0],n[:,1]],1); dirs=np.maximum(N@d,0)[:,None]*E; amb=np.maximum(face[i]-dirs,face[i]*.05)/base[i]
    if h in (8.1,12.0,17.0): print(h,'along the profile',amb[::3,0].round(3))
    if 6.9<h<17.7: rows.append(amb.round(3).ravel().tolist()); hrs.append(h)
    # the rounded end: same table, sun by angle
    a=np.linspace(0,np.pi,24)[1:][::2]
    if len(a)==len(end[i]) and 8<h<17:
        for k,q in enumerate(a): NN=np.stack([n[:,0]*-1*np.sin(q),n[:,0]*np.cos(q),n[:,1]],1); e=amb*base[i]+np.maximum(NN@d,0)[:,None]*E; m=(s>.12)&(s<.98); err.append((h,k,float(((e-end[i][k])[m]/base[i]).mean()),float((np.abs(e-end[i][k])[m]/base[i]).mean())))
err=np.array(err); print('rounded end: mean offset by angle',[round(float(err[err[:,1]==k,2].mean()),3) for k in range(12)],'mean abs',round(float(err[:,3].mean()),3))
out=dict(hours=H,base=base.round(4).tolist(),s=s.round(4).tolist(),wallHours=hrs,wall=rows); p='../src/stage/light.json'; json.dump(out,open(p,'w'),separators=(',',':')); import os,gzip; print(os.path.getsize(p),'bytes, zipped',len(gzip.compress(open(p,'rb').read())))
