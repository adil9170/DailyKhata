"""Plaster model of the real streets around the shop (OpenStreetMap), 1:400, second build: a round slab, sawn clean at its edge.
Local units: 1 = 10 cm on the counter = 40 m in Wadala. Shop at 0,0. Top of the road = 0. Turned so that real west faces the evening sun."""
from osm import *
from geo import *
from shapely.geometry import MultiPolygon
from shapely.ops import unary_union, linemerge
from scipy.interpolate import splprep, splev
SC=m; ROT=math.radians(-162); CR,SR=math.cos(ROT),math.sin(ROT); RAD=7.0; SLAB=.17; KERB=.0060; FL=3.1*m
def loc(p): p=np.atleast_2d(np.asarray(p,float)); return np.stack([p[:,0]*CR-p[:,1]*SR,p[:,0]*SR+p[:,1]*CR],1)*SC
WL=[(i,t,loc(p)) for i,t,p in W if len(p)>1]
near=lambda p,r=RAD:(np.hypot(*p.T)<r).any()
def parts(g): return [q for q in getattr(g,'geoms',[g]) if not q.is_empty and q.geom_type in('Polygon','LineString')]
CREAM=hexl('#f3e8d8'); WARM=hexl('#ecdcc6'); PALE=hexl('#f8f1e5'); STEEL_=hexl('#d8c8b2')
clip=Point(0,0).buffer(RAD,quad_segs=128); BEV=.012; plane=Point(0,0).buffer(RAD-BEV,quad_segs=128); inside=Point(0,0).buffer(RAD-.004,quad_segs=128); NONE=(0.,0.,0.,0.)
def soft(p,s=.0,step=.045):
    """a surveyed polyline as the smooth curve it is in the street"""
    p=np.asarray(p,float); p=p[np.r_[True,np.hypot(*np.diff(p,axis=0).T)>1e-5]]
    if len(p)<4: return LineString(p)
    L=np.hypot(*np.diff(p,axis=0).T).sum(); tck,_=splprep(p.T,s=s,k=3); return LineString(np.stack(splev(np.linspace(0,1,max(8,int(L/step))),tck),1))
def walls(G,g,z0,z1,col,k=None,out=1,cs=.15,rs_=FL,lv=0,seed=.5,bay=3.3,edge=.55,base=KERB):
    """walls around a polygon. windows are laid out per wall, so none is ever cut by a corner; a wall on the saw cut stays blank"""
    for p in parts(g):
        for r,sg in [(p.exterior,1)]+[(q,-1) for q in p.interiors]:
            c=np.array(r.coords)
            if r.is_ccw!=(sg*out>0): c=c[::-1]
            for a,b in zip(c[:-1],c[1:]):
                L=np.hypot(*(b-a))
                if L<1e-4: continue
                cut=min(np.hypot(*a),np.hypot(*b))>RAD-2e-3; nu,nv=max(1,int(round(L/cs))),max(1,int(round((z1-z0)/rs_)))
                if k is not None or cut or not lv: G.quad((*a,z0),(*b,z0),(*b,z1),(*a,z1),col,nu,nv,(0,0,1,1),NONE if k is None or cut else k); continue
                n=int((L/m-2*edge)//(bay*.86)); w=(L/m-2*edge)/max(n,1)
                if n<1: G.quad((*a,z0),(*b,z0),(*b,z1),(*a,z1),col,nu,nv,(0,0,1,1),NONE); continue
                G.quad((*a,z0),(*b,z0),(*b,z1),(*a,z1),col,nu,nv,(-edge/w,(z0-base)/FL,n+edge/w,(z1-base)/FL),(n,lv,seed,w))
def ring_quads(G,c,z0,z1,d,col):
    """a thin slab running around a house: sunshade over every storey. c: closed ccw ring"""
    c=c[:-1]; n=len(c); e=np.roll(c,-1,0)-c; l=np.hypot(*e.T); e=e/l[:,None]; nr=np.stack([e[:,1],-e[:,0]],1); pr=np.roll(nr,1,0); o=c+(nr+pr)/np.maximum(1+(nr*pr).sum(1),.35)[:,None]*d
    for i in range(n):
        j=(i+1)%n; a,b,A,B=c[i],c[j],o[i],o[j]; nu=max(1,int(round(l[i]/.2))); G.quad((*A,z0),(*B,z0),(*B,z1),(*A,z1),col,nu,1,None,NONE); G.quad((*A,z1),(*B,z1),(*b,z1),(*a,z1),col,nu,1,None,NONE); G.quad((*B,z0),(*A,z0),(*a,z0),(*b,z0),col,nu,1,None,NONE)
# ------------------------------------------------------------------ buildings
SID=369464204                                                              # monorail station "Wadala Bridge"
B_=Geo(); foot=[]; nb=0
station=Polygon(loc(pts(way[SID])))
rail=unary_union([LineString(p).buffer(3.2*m) for i,t,p in WL if t.get('railway')=='rail' and near(p,RAD*1.4)])
for i,t,p in WL:
    if 'building' not in t or len(p)<4 or i==SID or not near(p,RAD): continue
    g=Polygon(p).buffer(0)
    if g.is_empty: continue
    a=g.area/m**2; g=max(parts(g.simplify(.012).intersection(clip)) or [Polygon()],key=lambda q:q.area)
    if g.is_empty or g.area<.012: continue
    r=np.random.RandomState(i%99991)
    lv=int(t['building:levels']) if t.get('building:levels','').isdigit() else (1 if a<120 else 2 if t['building'] in('roof','storage_tank') else int(r.choice([3,4,4,5,5,6,7])) if a<1100 else int(r.choice([3,4,5])))
    if t['building']=='apartments' and 'building:levels' not in t: lv=int(r.choice([4,5,5,6,7]))
    if rail.buffer(9*m).intersects(g) or station.buffer(16*m).intersects(g): lv=min(lv,2)       # railway sheds and booking offices are low
    h=KERB+lv*FL+.25*m; tone=mix(CREAM,[WARM,PALE,CREAM][r.randint(3)],r.uniform(.2,.9)); seed=r.uniform(.05,.95); par=(1.0 if lv>2 else .55)*m; inn=g.buffer(-.34*m,join_style=2); c0=g.centroid; dist=math.hypot(c0.x,c0.y)
    if inn.is_empty or inn.geom_type!='Polygon': B_.prism(g,KERB,h,tone,k=NONE); foot.append(g); nb+=1; continue
    walls(B_,g,KERB,h+par,tone,lv=lv,seed=seed); walls(B_,inn,h,h+par,tone,k=NONE,out=-1,cs=.16,rs_=1); B_.poly(g.difference(inn),h+par,tone*1.01,step=.3,k=NONE); B_.poly(inn,h,tone*.985,step=.12,k=NONE); foot.append(g); nb+=1
    if dist<4.6 and lv>2 and not g.buffer(.02).intersects(clip.boundary):
        cc=np.array(g.exterior.coords); cc=cc if g.exterior.is_ccw else cc[::-1]
        for j in range(1,lv+1): ring_quads(B_,cc,KERB+j*FL-.10*m,KERB+j*FL+.07*m,(.42 if j<lv else .30)*m,tone*1.01)
    # stair head and water tanks, the way roofs here really look
    c=np.array(g.representative_point().coords[0]); e=np.array(g.minimum_rotated_rectangle.exterior.coords); yaw=np.arctan2(*(e[1]-e[0])[::-1])
    if lv>=3 and np.hypot(*c)<RAD-.2:
        B_.box(c,(5*m,3.4*m),yaw,tone,h,h+2.7*m,k=NONE); B_.box(c,(5.7*m,4.1*m),yaw,tone*1.01,h+2.7*m,h+2.92*m,k=NONE,bottom=True); q=c+np.array([np.cos(yaw),np.sin(yaw)])*5.6*m*(1 if r.uniform()<.5 else -1)
        if inn.buffer(-1.6*m).contains(Point(q)): B_.box(q,(3*m,2.2*m),yaw,tone*.98,h+.5*m,h+1.9*m,k=NONE,bottom=True); [B_.box(q+np.array([np.cos(yaw),np.sin(yaw)])*o*m,(.4*m,2.0*m),yaw,tone*.96,h,h+.5*m,k=NONE) for o in(-1.,1.)]
        for _ in range(3):
            q=c+r.normal(size=2)*4.8*m
            if inn.buffer(-1.3*m).contains(Point(q)) and np.hypot(*(q-c))>3.6*m: B_.prism(Point(q).buffer(.85*m,quad_segs=5),h,h+1.7*m,tone*.96,k=NONE,cs=.2); B_.prism(Point(q).buffer(.30*m,quad_segs=3),h+1.7*m,h+1.95*m,tone*.96,k=NONE,cs=.2)
foot_u=unary_union(foot)
# ------------------------------------------------------------------ rail, bridges, monorail
S_=Geo(); plat=[]
def box(G,c,sz,yaw,col,z0,z1,**k): k.setdefault('k',NONE); G.box(c,sz,yaw,col,z0,z1,**k)
def tube(G,line,w,z0,z1,col,step=.09,**k):
    k.setdefault('k',NONE); g=line.buffer(w/2,cap_style=2,join_style=2)
    for q in parts(g.intersection(inside)): G.prism(q,z0,z1,col,cs=step,rs_=.2,step=max(step,.11),bottom=True,**k)
for i,t,p in WL:
    if t.get('railway')=='platform':
        g=Polygon(p).buffer(0).intersection(inside)
        for g in parts(g):
            if g.area<.02: continue
            plat.append(g); S_.prism(g,0.,1.1*m,PALE,roof=PALE,cs=.18,step=.13,k=NONE)
            c=g.minimum_rotated_rectangle; e=np.array(c.exterior.coords); d=e[1]-e[0]; d2=e[2]-e[1]; L=d if np.hypot(*d)>np.hypot(*d2) else d2; ln=np.hypot(*L); L=L/ln; ce=np.array(g.centroid.coords[0]); nrm=np.array([-L[1],L[0]])
            # one long folded roof on slim columns, in bays
            for a in np.arange(-ln*.38,ln*.38,.60):
                q=ce+L*(a+.295)
                if not g.contains(Point(q)) or np.hypot(*q)>RAD-.4: continue
                wd=3.6*m; z=4.6*m; A,B=q-L*.295,q+L*.295; th=.16*m
                for sg in(-1,1):
                    o=nrm*wd*sg; P0,P1=(A,B) if sg>0 else (B,A); zz=z+.85*m
                    S_.quad((*P0,z),(*P1,z),(*(P1+o),zz),(*(P0+o),zz),PALE,4,2,None,NONE); S_.quad((*P1,z-th),(*P0,z-th),(*(P0+o),zz-th),(*(P1+o),zz-th),WARM,4,2,None,NONE); S_.quad((*(P1+o),zz-th),(*(P0+o),zz-th),(*(P0+o),zz),(*(P1+o),zz),PALE,4,1,None,NONE)
                    for E0,s2 in((P0,1),(P1,-1)): a_,b_=(E0,E0+o) if s2<0 else (E0+o,E0); za,zb_=(z,zz) if s2<0 else (zz,z); S_.quad((*a_,za-th),(*b_,zb_-th),(*b_,zb_),(*a_,za),PALE,1,1,None,NONE)
                for b in(-.2,.2): box(S_,q+L*b,(.34*m,.34*m),0,WARM,1.1*m,z,cs=.2,step=.2)
def piers(line,every,z,w,col,skip=None,phase=.5):
    for s_ in np.arange(every*phase,line.length,every):
        q=line.interpolate(s_)
        if not inside.buffer(-.05).contains(q) or foot_u.contains(q) or (skip is not None and skip.buffer(.02).contains(q)): continue
        a=line.interpolate(max(s_-.02,0)); yaw=math.atan2(q.y-a.y,q.x-a.x); g=affinity.translate(affinity.scale(Point(0,0).buffer(1.,quad_segs=5),.95*m,.95*m),q.x,q.y); S_.prism(g,0.,z-1.0*m,col,cs=.2,rs_=.09,step=.2,k=NONE); box(S_,(q.x,q.y),(1.7*m,w),yaw,col,z-1.1*m,z,cs=.2,step=.2,bottom=True)
mono=[soft(p,s=4e-3) for i,t,p in WL if i in(441260839,441260840)]
zb=10.6*m
for g in mono: tube(S_,g,1.0*m,zb,zb+2.0*m,PALE,.07)
mid=LineString([((a.x+b.x)/2,(a.y+b.y)/2) for a,b in ((mono[0].interpolate(t,normalized=True),mono[1].interpolate(mono[1].project(mono[0].interpolate(t,normalized=True)))) for t in np.linspace(0,1,260))]); piers(mid.intersection(clip),26*m,zb,5.8*m,CREAM,phase=.35,skip=station.buffer(-2*m))
# the monorail station: a concourse on columns, platforms above it, one long vault over both
sr=np.array(station.minimum_rotated_rectangle.exterior.coords); e0,e1=sr[1]-sr[0],sr[2]-sr[1]; sd,sw=(e0,e1) if np.hypot(*e0)>np.hypot(*e1) else (e1,e0); sl,sw=np.hypot(*sd),np.hypot(*sw); sd=sd/sl; sn=np.array([-sd[1],sd[0]]); sc_=np.array(station.centroid.coords[0]); syaw=math.atan2(sd[1],sd[0]); rect=lambda L,B:affinity.translate(affinity.rotate(sbox(-L/2,-B/2,L/2,B/2),syaw,use_radians=True,origin=(0,0)),*sc_)
S_.prism(rect(sl+.6*m,sw+.6*m),6.0*m,6.6*m,CREAM,bottom=True,cs=.12,k=NONE); walls(S_,rect(sl-1.5*m,sw-1.5*m),6.6*m,9.6*m,PALE,cs=.09,rs_=.04,lv=1,seed=1.,bay=4.2,base=6.6*m); S_.prism(rect(sl+1.2*m,sw+1.2*m),9.6*m,10.3*m,PALE,bottom=True,cs=.12,k=NONE)
for sg in(-1,1): q=affinity.translate(affinity.rotate(sbox(-sl/2,-.12*m,sl/2,.12*m),syaw,use_radians=True,origin=(0,0)),*(sc_+sn*sg*(sw/2+.4*m))); S_.prism(q,10.3*m,11.4*m,PALE,cs=.12,k=NONE)
VT=np.linspace(-1,1,25); VW=sw/2+1.5*m; vz=lambda q:13.6*m+4.6*m*(np.cos(q*1.18)-math.cos(1.18))/(1-math.cos(1.18)); nv_=int(sl/.075)
for s_ in range(nv_):
    a0,a1=[-(sl/2+1.1*m)+(sl+2.2*m)*q/nv_ for q in(s_,s_+1)]
    for j in range(24):
        q0,q1=VT[j],VT[j+1]; f=lambda a,q,dz=0.:(*(sc_+sd*a+sn*VW*q),vz(q)+dz); S_.quad(f(a0,q0),f(a1,q0),f(a1,q1),f(a0,q1),PALE,1,1,None,NONE); S_.quad(f(a1,q0,-.3*m),f(a0,q0,-.3*m),f(a0,q1,-.3*m),f(a1,q1,-.3*m),WARM,1,1,None,NONE)
for a,sg in((-(sl/2+1.1*m),-1),(sl/2+1.1*m,1)):
    for j in range(24): q0,q1=(VT[j],VT[j+1])[::sg]; S_.quad(f(a,q0,-.3*m),f(a,q1,-.3*m),f(a,q1),f(a,q0),PALE,1,1,None,NONE)
for sg in(-1,1):
    a,b=(-1,1) if sg<0 else (1,-1); e=lambda k:sc_+sd*k*(sl/2+1.1*m)+sn*VW*sg; S_.quad((*e(a),vz(1.)-.3*m),(*e(b),vz(1.)-.3*m),(*e(b),vz(1.)),(*e(a),vz(1.)),PALE,30,1,None,NONE)
for a in np.linspace(-.46,.46,13):                                         # ribs and columns, every bay
    for j in range(24): q0,q1=VT[j],VT[j+1]; w=.22*m; g=lambda x,q,dz:(*(sc_+sd*(sl*a+x)+sn*VW*q),vz(q)+dz); S_.quad(g(-w,q0,.22*m),g(w,q0,.22*m),g(w,q1,.22*m),g(-w,q1,.22*m),PALE,1,1,None,NONE); S_.quad(g(-w,q1,0),g(-w,q0,0),g(-w,q0,.22*m),g(-w,q1,.22*m),PALE,1,1,None,NONE); S_.quad(g(w,q0,0),g(w,q1,0),g(w,q1,.22*m),g(w,q0,.22*m),PALE,1,1,None,NONE)
    for b in(-1,1): box(S_,sc_+sd*sl*a+sn*b*(sw/2+.1*m),(.36*m,.36*m),syaw,CREAM,10.3*m,vz(.93)-.2*m,cs=.3,step=.3)
for a in np.linspace(-.44,.44,7):
    for b in(-1,1): S_.prism(affinity.translate(Point(0,0).buffer(.75*m,quad_segs=5),*(sc_+sd*sl*a+sn*b*(sw/2-1.8*m))),0.,6.0*m,CREAM,cs=.2,rs_=.05,step=.2,k=NONE)
fly=[p for i,t,p in WL if t.get('name')=='Nana Phadnavis Flyover' and t.get('bridge')]
for p in fly:
    g=soft(p,s=1e-3)
    if g.intersection(inside).is_empty: continue
    tube(S_,g,8.5*m,7.0*m,8.4*m,CREAM,.12)
    for o in(-1,1): tube(S_,g.parallel_offset(4.1*m,'left' if o>0 else 'right'),.3*m,8.4*m,9.4*m,PALE,.14)
    piers(g,30*m,7*m,6*m,CREAM,skip=rail)
DECK=[];ROOF=[];RAIL=[]
for i,t,p in WL:                                                           # roofed footbridges and their stairs
    if t.get('bridge') and t.get('highway') in('footway','steps') and near(p,RAD-.3):
        g=LineString(p).intersection(inside)
        if g.is_empty or g.geom_type!='LineString' or i==369464213: continue
        w=3.4*m; q=np.array(g.coords)
        if t['highway']=='footway':
            DECK.append(g.buffer(w/2,cap_style=2,join_style=2)); ROOF.append(g.buffer(w/2+.4*m,cap_style=2,join_style=2))
            for o in('left','right'):
                e=g.parallel_offset(w/2-.1*m,o); RAIL.append(e.buffer(.1*m,cap_style=2,join_style=2))
                for s_ in np.arange(0,e.length,3.4*m): c=e.interpolate(s_); box(S_,(c.x,c.y),(.26*m,.26*m),0,WARM,6.5*m,9.1*m,cs=.3,step=.3)
            piers(g,14*m,6*m,2.6*m,CREAM,skip=rail.buffer(-1.4*m),phase=.3)
        else:
            a,b=q[0],q[-1]; d=(b-a)/np.hypot(*(b-a)); nn=np.array([-d[1],d[0]])*1.3*m; k=16; z0,z1=6.2*m,1.1*m
            for j in range(k): u0,u1=a+(b-a)*j/k,a+(b-a)*(j+1)/k; z=z0+(z1-z0)*(j+1)/k; S_.prism(Polygon([u0-nn,u1-nn,u1+nn,u0+nn]),z-.6*m,z,CREAM,cs=.2,step=.2,bottom=True,k=NONE)
for g,z0,z1,col in((unary_union(DECK),6.0*m,6.5*m,CREAM),(unary_union(ROOF),9.1*m,9.35*m,PALE),(unary_union(RAIL).difference(unary_union([q.buffer(-.21*m) for q in DECK])),6.5*m,7.5*m,WARM)): S_.prism(g.intersection(inside),z0,z1,col,cs=.09,rs_=.2,step=.11,bottom=True,k=NONE)
# ------------------------------------------------------------------ station market: a row of plaster shops, one orange
M_=Geo(); OR=hexl('#fd8701'); ME=(0.,202.,.5,0.)
side=1 if np.dot(-sc_,sn)>0 else -1; bw=5.4*m; bd=4.4*m; edge=float(np.dot(np.array(station.exterior.coords)-sc_,sn*side).max()); t0=float(np.dot(-sc_,sd)); out_=sn*side
row=[sc_+sd*(t0+j*bw)+out_*(edge+1.6*m+bd/2) for j in range(-5,5)]
def slab4(G,a,b,c,d,th,col,k):
    """four points, counter-clockwise from above -> a thin sheet"""
    a,b,c,d=[np.asarray(q,float) for q in(a,b,c,d)]; t=np.array([0,0,th]); G.quad(a,b,c,d,col,5,2,(0,0,1,1),k); G.quad(b-t,a-t,d-t,c-t,col,5,2,(0,0,1,1),k)
    for p,q in((a,b),(b,c),(c,d),(d,a)): G.quad(p-t,q-t,q,p,col,4,1,(0,0,1,1),k)
for j,c in zip(range(-5,5),row):
    me=j==0; r=np.random.RandomState(100+j); col=OR if me else mix(CREAM,WARM,r.uniform(0,1)); k=ME if me else NONE; h=(4.2 if me else 3.4+.3*r.uniform())*m; w=bw*.93; f=c+out_*bd/2
    b0,b1=c-sd*w/2-out_*bd/2,c+sd*w/2-out_*bd/2; f0,f1=c-sd*w/2+out_*bd/2,c+sd*w/2+out_*bd/2; th=.28*m
    for A,B in((b0,f0),(b1,f1),(b0,b1)): M_.tube([A,B],th,0.,h,col,.05,k=k)
    M_.prism(Polygon([b0-sd*th/2,b1+sd*th/2,f1+sd*th/2,f0-sd*th/2]),h,h+.3*m,col,cs=.05,step=.04,bottom=True,k=k)
    M_.tube([f0+sd*th*.6-out_*.45*m,f1-sd*th*.6-out_*.45*m],.8*m,0.,1.0*m,col if me else WARM,.04,k=k); M_.tube([f0+sd*th*.2-out_*.40*m,f1-sd*th*.2-out_*.40*m],1.1*m,1.0*m,1.12*m,col if me else PALE,.05,k=k)          # counter and its worktop
    L=2.2*m if me else 1.6*m; z=h-.30*m; z2=z-.85*m; P0,P1=f0-sd*.25*m,f1+sd*.25*m; flip=np.cross(np.r_[P1-P0,0],np.r_[out_,0])[2]<0; a,b=(P1,P0) if flip else (P0,P1); slab4(M_,(*a,z),(*b,z),(*(b+out_*L),z2),(*(a+out_*L),z2),.09*m,col,(0.,203.,.5,0.) if me else k)
    if me:
        SHOP=dict(c=c,f=f,out=out_,along=sd,w=w,h=h); M_.tube([f0+out_*.05*m,f1+out_*.05*m],.35*m,h+.25*m,h+2.2*m,OR,.05,k=ME)       # sign board
        q=f-out_*.42*m-sd*.95*m; KD=np.r_[q,1.12*m]; M_.prism(Point(*q).buffer(.62*m,quad_segs=5),1.12*m,1.12*m+.42*m,hexl('#2a1a12'),k=ME,cs=.02); M_.prism(Point(*(f-out_*.42*m+sd*1.0*m)).buffer(.34*m,quad_segs=5),1.12*m,1.12*m+.5*m,hexl('#e9e2d8'),k=ME,cs=.02)   # the kadhai, and a steel pot
# ------------------------------------------------------------------ the land: roads milled a little deeper than the plots
WD=dict(primary=8.5,secondary=8,tertiary=7,residential=6.5,service=4,living_street=5,primary_link=6,footway=2.6,steps=2.6,path=2.4,track=3); roads=[]
for i,t,p in WL:
    if t.get('highway') in WD and near(p,RAD*1.05) and not t.get('bridge') and not t.get('tunnel'): roads.append((t['highway'],soft(p,s=2e-4) if t['highway'] not in('footway','steps','path') else LineString(p)))
road_u=unary_union([g.buffer(WD[k]*m/2) for k,g in roads if k not in('footway','steps','path')]).buffer(.6*m).buffer(-.6*m); path_u=unary_union([g.buffer(WD[k]*m/2) for k,g in roads if k in('footway','path')]); yard=rail.buffer(1.4*m).buffer(3*m).buffer(-3*m).intersection(clip); struct=unary_union([*[LineString(np.array([g.coords[k0],np.array(g.coords[k0])+(np.array(g.coords[k0])-np.array(g.coords[k1]))/np.hypot(*(np.array(g.coords[k0])-np.array(g.coords[k1])))*80*m])).buffer(6*m) for g in (soft(p,s=1e-3) for p in fly) for k0,k1 in((0,1),(-1,-2))],station.buffer(3*m),*[g.buffer(1.5*m) for g in plat],*[g.buffer(2.6*m) for g in mono],*[LineString(p).buffer(6*m) for p in fly],Polygon([row[0],row[-1],row[-1]+out_*.34,row[0]+out_*.34]).buffer(.10)])
park=[Polygon(p).buffer(0).intersection(clip) for i,t,p in WL if t.get('leisure') in('park','playground','recreation_ground') and len(p)>3 and near(p)]; park_u=unary_union(park).difference(road_u.buffer(1.7*m)).difference(foot_u.buffer(1.2*m))
G_=Geo(); C_ROAD=hexl('#dccab0'); C_PAVE=hexl('#f6ecdd'); C_PLOT=hexl('#f0e3cf'); C_YARD=hexl('#dfcdb3'); C_PARK=hexl('#c9cfae'); C_PATH=hexl('#efe6d0'); C_LINE=hexl('#fbf5ea')
def sheet(g,z,col,k=NONE):
    for p in parts(g):
        if p.area<2e-5: continue
        for t in constrained_delaunay_triangles(p).geoms: q=np.array(t.exterior.coords)[:3]; q=q if (q[1,0]-q[0,0])*(q[2,1]-q[0,1])-(q[1,1]-q[0,1])*(q[2,0]-q[0,0])>0 else q[::-1]; G_._add(np.c_[q,np.full(3,z)],np.tile([0,0,1.],(3,1)),col,np.zeros((3,2)),k,np.array([[0,1,2]]))
plots=plane.difference(road_u).difference(yard).simplify(.0012); plots=unary_union([q for q in parts(plots) if q.area>6e-4]); inner=plots.buffer(-1.7*m).buffer(.4*m)
sheet(plane,0.,C_ROAD); sheet(yard.intersection(plane),.0008,C_YARD); sheet(plots,KERB,C_PAVE); sheet(inner,KERB+.0009,C_PLOT); sheet(park_u.intersection(inner),KERB+.0018,C_PARK); sheet(path_u.intersection(park_u.buffer(-.4*m)),KERB+.0026,C_PATH)
for p in parts(plots):                                                     # kerbs
    for r,sg in [(p.exterior,1)]+[(q,-1) for q in p.interiors]:
        c=np.array(r.coords); c=c if r.is_ccw==(sg>0) else c[::-1]
        for a,b in zip(c[:-1],c[1:]):
            if np.hypot(*(b-a))>1e-4: G_.quad((*a,0.),(*b,0.),(*b,KERB),(*a,KERB),C_PAVE,1,1,None,NONE)
big=[(k,g) for k,g in roads if k in('primary','secondary','tertiary')]; cross_=[a.intersection(b) for i,(ka,a) in enumerate(big) for kb,b in big[:i] if a.crosses(b)]; cross_=unary_union([q.buffer(7*m) for q in cross_]) if cross_ else Point(99,99)
for k,g in big:
    for s in np.arange(1.7*m,g.length-3*m,6*m):
        a,b=[np.array(g.interpolate(q).coords[0]) for q in(s,s+2.6*m)]
        if np.hypot(*a)>RAD-.05 or cross_.contains(Point(a)): continue
        d=(b-a)/np.hypot(*(b-a)); n=np.array([-d[1],d[0]])*.13*m; G_.quad((*(a-n),.0010),(*(b-n),.0010),(*(b+n),.0010),(*(a+n),.0010),C_LINE,1,1,None,NONE)
# tracks: ribbons with their length in metres, sleepers and steel are drawn live
TR=[]
for i,t,p in WL:
    if t.get('railway')=='rail' and near(p,RAD):
        g=soft(p,s=1e-5,step=.11).intersection(clip)
        for q in parts(g):
            c=np.array(q.segmentize(.14).coords)
            if len(c)<3: continue
            d=np.gradient(c,axis=0); d/=np.hypot(*d.T)[:,None]; n=np.stack([-d[:,1],d[:,0]],1)*1.42*m; s=np.r_[0,np.cumsum(np.hypot(*np.diff(c,axis=0).T))]/m; TR.append((np.concatenate([np.stack([c-n,c+n],1)],1),s))
def ribbons():
    V=[];U=[];F=[];o=0
    for P,s in TR: k=len(s); V.append(np.c_[P.reshape(-1,2),np.full(k*2,.0014)]); U.append(np.stack([np.repeat(s,2),np.tile([-1.,1.],k)],1)); i=np.arange(k-1)*2; F.append(np.concatenate([np.stack([i,i+2,i+3],1),np.stack([i,i+3,i+1],1)])+o); o+=2*k
    return np.concatenate(V),np.concatenate(U),np.concatenate(F)
# the sawn edge of the slab, with the smallest bevel
def rim(n=512):
    pr=np.array([[RAD+.0,-SLAB],[RAD+.0,-SLAB*.66],[RAD+.0,-SLAB*.33],[RAD,-BEV],[RAD-BEV*.3,-BEV*.3],[RAD-BEV,0.]]); nr=np.array([[1,0],[1,0],[1,0],[.92,.38],[.7,.7],[.2,.98]]); a=np.linspace(0,2*np.pi,n+1); V=np.stack([np.cos(a)[:,None]*pr[:,0],np.sin(a)[:,None]*pr[:,0],np.broadcast_to(pr[:,1],(n+1,6))],-1); N=np.stack([np.cos(a)[:,None]*nr[:,0],np.sin(a)[:,None]*nr[:,0],np.broadcast_to(nr[:,1],(n+1,6))],-1); return V,N
# ------------------------------------------------------------------ coriander trees
block=unary_union([foot_u.buffer(1.9*m),road_u.buffer(.7*m),yard.buffer(1.*m),struct]); trees=[]; r=np.random.RandomState(5)
def plant(x,y,s,gap=.165):
    q=Point(x,y)
    if np.hypot(x,y)<RAD-.12 and not block.contains(q) and all(np.hypot(x-a,y-b)>gap for a,b,_ in trees): trees.append((x,y,s)); return True
for k,g in roads:
    if k in('primary','secondary','residential','tertiary'):
        for sd_ in('left','right'):
            o=g.parallel_offset((WD[k]/2+2.3)*m,sd_)
            for o in parts(o):
                s=r.uniform(.05,.3)
                while s<o.length:
                    q=o.interpolate(s)
                    if r.uniform()<.72: plant(q.x+r.normal()*.008,q.y+r.normal()*.008,r.uniform(.82,1.15))
                    s+=r.choice([.20,.24,.30,.52],p=[.4,.3,.2,.1])
for g in park:
    g=park_u.intersection(g).buffer(-.05)
    if g.is_empty: continue
    x0,y0,x1,y1=g.bounds
    for _ in range(int(g.area*34)):
        q=Point(r.uniform(x0,x1),r.uniform(y0,y1)); ed=g.boundary.distance(q)
        if g.contains(q) and r.uniform()<(.95 if ed<.18 else .22): plant(q.x,q.y,r.uniform(.85,1.35),.19)
import food as F2
def tree(seed,nt=19,nr=3):
    """a sprig of coriander, standing: leaflets in threes on arching stalks around one stem. height about .16"""
    rs=np.random.RandomState(seed+3); V=[];C=[];F=[];o=0; H=.088
    def put(P,col,f):
        nonlocal o; V.append(P.reshape(-1,3)); C.append(np.broadcast_to(col,P.shape).reshape(-1,3)); F.append(np.concatenate([f[:,[0,1,2]],f[:,[0,2,3]]])+o); o+=P.shape[0]*P.shape[1]
    sticks=[]
    for k,(up,ln,sc) in enumerate(((1.15,.050,1.05),(.62,.052,1.),(.52,.050,.95),(.66,.052,1.),(.22,.040,.82),(.30,.038,.80))):
        a0=k*2.4+rs.normal()*.3; e=up+rs.normal()*.08; d=np.array([math.cos(a0)*math.cos(e),math.sin(a0)*math.cos(e),math.sin(e)]); b=np.array([0,0,H*(1.0 if k<4 else .62)]); tip=b+d*ln*sc; sticks.append((b,tip,d))
        for j,(da,s2,dx) in enumerate(((0,1.,0.),(1.05,.84,-.16),(-1.05,.84,-.16))):
            f=F2.leaflet(seed*31+k*7+j,.044*sc*s2*rs.uniform(.92,1.08),nt,nr); P=F2.rot_y(F2.rot_x(f['P']*[1,1,1.25],rs.normal()*.22),-(e*.62-.18)+rs.normal()*.14-.10*(j>0)); P=F2.rot_z(P,da+rs.normal()*.08); P=F2.rot_z(P,a0)+tip+d*ln*dx; put(P,f['col'],polar_faces(nt,nr))
    s=np.linspace(0,1,4)[:,None]; st=F2.stem(np.c_[rs.normal()*.006*s**2,rs.normal()*.006*s**2,s*H*1.02],.0032,6); put(st,ramp(np.full(st.shape[:2],.4),[(0,'#6f9c3e'),(1,'#a7c96c')]),tube_faces(4,6))
    for b,tip,d in sticks: st=F2.stem(b+(tip-b)*np.linspace(0,1,3)[:,None]+np.array([0,0,.004])*np.array([[0],[1],[0]]),.0015,4); put(st,hexl('#7fae49'),tube_faces(3,4))
    return np.concatenate(V),np.concatenate(C),np.concatenate(F)
CLOSE=lambda x,y:math.hypot(x-.5,y)<2.9
# ------------------------------------------------------------------ people: turned like little chess pieces
def person(n=7):
    pr=np.array([[.0052,0],[.0062,.010],[.0068,.020],[.0088,.031],[.0070,.0355],[.0026,.0372],[.0044,.0400],[.0046,.0428],[.0026,.0456],[.0001,.0464]]); a=np.linspace(0,2*np.pi,n+1); V=np.stack([np.cos(a)[:,None]*pr[:,0]*.68,np.sin(a)[:,None]*pr[:,0],np.broadcast_to(pr[:,1],(n+1,len(pr)))],-1); return V,tube_faces(n+1,len(pr))
folk=[]; r=np.random.RandomState(21); f=SHOP['f']; o_,s_=SHOP['out'],SHOP['along']; ya=lambda d:math.atan2(d[1],d[0])
for j in range(3): q=f+o_*(1.5*m)+s_*(j-1)*1.5*m; folk.append((*q,0.,ya(-o_)+r.normal()*.2))                     # at the counter
for j in range(9): q=f+o_*(2.9+j*1.15)*m+s_*(.5+math.sin(j*.62)*1.1+j*.42)*m; folk.append((*q,0.,ya(-o_)+r.normal()*.25))   # the queue
for j in range(5): a=j*1.26+r.normal()*.2; q=f+o_*6.2*m-s_*4.6*m+np.array([math.cos(a),math.sin(a)])*1.25*m; folk.append((*q,0.,a+math.pi))                # a round of friends, eating
okp=lambda q,z:all(math.hypot(q[0]-a[0],q[1]-a[1])>.02 for a in folk)
for g in plat:
    e=np.array(g.minimum_rotated_rectangle.exterior.coords)
    for _ in range(int(g.length*7)):
        x0,y0,x1,y1=g.bounds; q=Point(r.uniform(x0,x1),r.uniform(y0,y1))
        if g.buffer(-.6*m).contains(q) and math.hypot(q.x-f[0],q.y-f[1])<4.2 and okp((q.x,q.y),0): folk.append((q.x,q.y,1.1*m,r.uniform(6.28)))
walk=unary_union([q for q in parts(plots.difference(inner))]).intersection(Point(*f).buffer(2.6)).difference(struct.buffer(-2.4*m)).difference(foot_u.buffer(.6*m)); x0,y0,x1,y1=walk.bounds
for _ in range(1500):
    q=Point(r.uniform(x0,x1),r.uniform(y0,y1))
    if len(folk)<150 and walk.contains(q) and okp((q.x,q.y),0): folk.append((q.x,q.y,KERB,r.uniform(6.28)))
if __name__=='__main__':
    for n_,g in(('buildings',B_),('structures',S_),('market',M_),('land',G_)): a=g.arrays(); print(n_,'verts',len(a[0]),'tris',len(a[5]))
    print('tracks',len(TR),'verts',len(ribbons()[0]),'trees',len(trees),'tree tris',[len(tree(k)[2]) for k in range(3)],len(tree(0)[0]),'people',len(folk),'shop',np.round(SHOP['c'],3),'front',np.round(SHOP['out'],2))
