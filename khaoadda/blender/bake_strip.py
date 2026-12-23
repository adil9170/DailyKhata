"""re-measure the strip of counter in front of the ledge, facing up this time -> bake/strip.json"""
import sys,os; os.environ.setdefault('BKDIR','bake'); sys.argv=['x']
from kit import *
HRS=[6.8,8.1,9.2,12.0,14.6,17.0]
reset(64,64,16); bounces(6); mt=mats3(); ground3(mt); o,b=ledge(mt,nx=31)
yy=np.linspace(LEDGE['y']-.001,LEDGE['y']-2.6,53); n=len(yy)
st=mesh('strip',[(x,y,.0008) for x in np.linspace(-4,4,7) for y in yy],[(i*n+j,i*n+j+1,(i+1)*n+j+1,(i+1)*n+j) for i in range(6) for j in range(n-1)],smooth=False); st.data.materials.append(mt['stone'].m)
S().cycles.use_light_tree=False; out=dict(hours=HRS,y=yy.tolist(),strip=[])
for h in HRS:
    rig(h); t=bake_vert([st],700)[0].reshape(7,n,3); out['strip'].append(t.mean(0).round(5).tolist()); log(h,t.mean(0)[::13,0].round(3))
json.dump(out,open(BK+'strip.json','w')); log('saved')
