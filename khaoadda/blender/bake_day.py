"""light on open counter and along the ledge's profile for every hour of the day -> bake/day.json"""
import sys,os; os.environ.setdefault('BKDIR','bake'); sys.argv=['x']
from kit import *
HRS=[6.0,6.4,6.8,7.0,7.5,8.1,8.65,9.2,10.3,10.9,12.0,12.9,13.3,14.6,15.5,16.4,17.0,17.6,18.2]
reset(64,64,16); bounces(6); mt=mats3(); ground3(mt); o,b=ledge(mt,nx=31); P,q=ledge_mesh(-30,XEND-.55,31); x1=XEND-.55; outward(o,lambda c:np.where(c[:,:1]>x1,c-np.array([x1,LEDGE['y']+LEDGE['d']/2,.2]),np.array([[0,-1.,1.]]))); nx,ns=P.shape[:2]
flat=mesh('flat',[(400,400,0),(402,400,0),(402,402,0),(400,402,0)],[(0,1,2,3)],smooth=False); flat.data.materials.append(mt['stone'].m); gf=mesh('gflat',[(340,340,-.0005),(460,340,-.0005),(460,460,-.0005),(340,460,-.0005)],[(0,1,2,3)],smooth=False); gf.data.materials.append(mt['stone'].m)
# a strip of counter in front of the ledge, to check the shadow formula against
yy=np.linspace(LEDGE['y']-.001,LEDGE['y']-1.6,49); st=mesh('strip',[(x,y,.0008) for x in np.linspace(-6,6,9) for y in yy],grid_faces(49) if 0 else [(i*49+j,(i+1)*49+j,(i+1)*49+j+1,i*49+j+1) for i in range(8) for j in range(48)],smooth=False); st.data.materials.append(mt['stone'].m)
out=dict(hours=HRS,base=[],prof=q.tolist(),face=[],end=[],strip=[],y=yy.tolist())
S().cycles.use_light_tree=False
for h in HRS:
    D=rig(h); base=bake_vert([flat],1500)[0].mean(0); L=bake_vert([o],420)[0].reshape(nx,ns,3); m=np.abs(P[:,0,0]+6)<15; t=bake_vert([st],420)[0].reshape(9,49,3)
    out['base'].append(base.round(5).tolist()); out['face'].append(L[m].mean(0).round(5).tolist()); out['end'].append(L[31::2].round(4).tolist()); out['strip'].append(t.mean(0).round(5).tolist()); log(h,base.round(3),'face',L[m].mean(0)[8].round(3),'top',L[m].mean(0)[-2].round(3))
json.dump(out,open(BK+'day.json','w')); log('saved')
