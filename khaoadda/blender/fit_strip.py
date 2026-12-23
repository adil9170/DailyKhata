"""fits the four numbers with which the site darkens the counter towards the low wall. They stand in ../src/stage/materials.js"""
import json,numpy as np
from scipy.optimize import least_squares
from counter import day,LEDGE
J=json.load(open('bake/day.json')); S=json.load(open('bake/strip.json')); y=np.array(S['y']); H=LEDGE['h']; t=LEDGE['y']-y; q=t>.03
np.set_printoptions(precision=3,suppress=True,linewidth=230)
F=.5*(1-t/np.sqrt(t**2+H*H)); B={h:np.array(J['base'][J['hours'].index(h)]) for h in S['hours']}
def parts(h):
    D=day(h); d=D['d']; return D['kc']*D['kp']/np.pi*d[2],d
def model(h,p):
    c1,c2,hh,wk=p; sun,d=parts(h); amb=B[h]-sun; far=hh*d[1]/d[2]; w=H/d[2]*wk; s=np.clip((t-far)/w*.5+.5,0,1); v=(s*s*(3-2*s))[:,None]; return amb+F[:,None]*(c1*B[h]-c2*amb)+sun*v
def res(p): return np.concatenate([((model(h,p)-np.array(st))[q]/B[h].mean()).ravel() for h,st in zip(S['hours'],S['strip'])])
r=least_squares(res,[.55,.5,.46,.05]); print('c1 c2 height width',r.x,'rms',np.sqrt((r.fun**2).mean()))
for h,st in zip(S['hours'],S['strip']): st=np.array(st); m=model(h,r.x); k=slice(1,17,1); print(h,'t',t[k]); print('   bake R',(st[k,0]/B[h][0])); print('   model ',(m[k,0]/B[h][0])); print('   bake B',(st[k,2]/B[h][2])); print('   model ',(m[k,2]/B[h][2]))
sun,d=parts(8.1); print('8.1: sun part',sun/B[8.1],'dir',d,LEDGE)
