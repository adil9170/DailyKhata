"""Plaster scale model of the real streets around the shop (OpenStreetMap), 1:400.
Local units: 1 = 10 cm on the counter = 40 m in Wadala. Shop at 0,0. Rotated so that real west faces the evening sun."""
from osm import *
from foodlib import *
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box as sbox
from shapely.ops import unary_union
from shapely import affinity
from scipy.spatial import Delaunay
SC=1/40.; ROT=math.radians(-162); CR,SR=math.cos(ROT),math.sin(ROT); RAD=7.0; m=SC                       # m = one real metre
def loc(p): p=np.atleast_2d(np.asarray(p,float)); return np.stack([p[:,0]*CR-p[:,1]*SR,p[:,0]*SR+p[:,1]*CR],1)*SC
WL=[(i,t,loc(p)) for i,t,p in W if len(p)>1]
near=lambda p,r=RAD:(np.hypot(*p.T)<r).any()
rs=np.random.RandomState(36)
class Geo:
    """flat-shaded quads and triangles with per-vertex colour and facade coordinates"""
    def __init__(s): s.P=[];s.N=[];s.C=[];s.U=[];s.K=[];s.F=[];s.S=[];s.n=0
    def _add(s,P,N,col,uv,k,F,S=None): s.S.append(P if S is None else S);s.P.append(P);s.N.append(N);s.C.append(np.broadcast_to(col,(len(P),3)).copy());s.U.append(uv);s.K.append(np.broadcast_to(k,(len(P),)).astype(float).copy());s.F.append(F+s.n);s.n+=len(P)
    def quad(s,a,b,c,d,col,nu=1,nv=1,uv=None,k=0.):
        """a->b along u, a->d along v; normal = (b-a)x(d-a)"""
        a,b,c,d=[np.asarray(q,float) for q in (a,b,c,d)]; u,v=np.meshgrid(np.linspace(0,1,nu+1),np.linspace(0,1,nv+1)); u=u[...,None];v=v[...,None]; P=((a*(1-u)+b*u)*(1-v)+(d*(1-u)+c*u)*v).reshape(-1,3); n=np.cross(b-a,d-a); n/=np.linalg.norm(n)+1e-12
        # where light is measured: a little inside the panel, never exactly on a joint with its neighbour
        eu=min(.3,.009/(np.linalg.norm(b-a)+1e-9)); ev=min(.3,.009/(np.linalg.norm(d-a)+1e-9)); us=np.clip(u,eu,1-eu); vs=np.clip(v,ev,1-ev); Sm=((a*(1-us)+b*us)*(1-vs)+(d*(1-us)+c*us)*vs).reshape(-1,3)
        U=np.zeros((len(P),2)) if uv is None else np.stack([uv[0]+(uv[2]-uv[0])*u.ravel(),uv[1]+(uv[3]-uv[1])*v.ravel()],1); i=np.arange((nu+1)*(nv+1)).reshape(nv+1,nu+1); q=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4); s._add(P,np.tile(n,(len(P),1)),col,U,k,np.concatenate([q[:,:3],q[:,[0,2,3]]]),Sm)
    def poly(s,g,z,col,step=.11,k=-1.,up=True):
        """flat polygon, filled with a grid of sample points so soft shadows can land on it"""
        for p in getattr(g,'geoms',[g]):
            if p.is_empty or p.area<1e-6: continue
            q=[]
            for r in [p.exterior,*p.interiors]:
                L=r.length; k_=max(4,int(L/step)); q+=[r.interpolate(t*L/k_).coords[0] for t in range(k_)]+list(r.coords)[:-1]
            x0,y0,x1,y1=p.bounds; gx,gy=np.meshgrid(np.arange(x0+step/2,x1,step),np.arange(y0+step/2,y1,step)); ins=p.buffer(-step*.35); q+=[(a,b) for a,b in zip(gx.ravel(),gy.ravel()) if ins.contains(Point(a,b))]
            q=np.unique(np.round(np.array(q),6),axis=0); T=Delaunay(q).simplices; c=q[T].mean(1); pb=p.buffer(1e-5); T=T[[pb.contains(Point(*a)) for a in c]]
            A=q[T]; w=(A[:,1,0]-A[:,0,0])*(A[:,2,1]-A[:,0,1])-(A[:,1,1]-A[:,0,1])*(A[:,2,0]-A[:,0,0]); T[w<0]=T[w<0][:,::-1]; T=T[np.abs(w)>1e-9]
            if not up: T=T[:,::-1]
            s._add(np.c_[q,np.full(len(q),z)],np.tile([0,0,1. if up else -1.],(len(q),1)),col,np.zeros((len(q),2)),k,T)
    def prism(s,g,z0,z1,col,roof=None,k=0.,cs=.10,rs_=.0775,step=.11,bottom=False):
        for p in getattr(g,'geoms',[g]):
            if p.is_empty: continue
            p=Polygon(p.exterior.coords,[r.coords for r in p.interiors]); 
            for r,sg in [(p.exterior,1)]+[(q,-1) for q in p.interiors]:
                c=np.array(r.coords); ccw=r.is_ccw
                if ccw!=(sg>0): c=c[::-1]
                u=0.
                for a,b in zip(c[:-1],c[1:]):
                    L=np.hypot(*(b-a)); 
                    if L<1e-4: continue
                    s.quad((*a,z0),(*b,z0),(*b,z1),(*a,z1),col,max(1,int(round(L/cs))),max(1,int(round((z1-z0)/rs_))),(u/m,z0/m,(u+L)/m,z1/m),k); u+=L
            s.poly(p,z1,roof if roof is not None else col,step)
            if bottom: s.poly(p,z0,col,step,up=False)
    def box(s,c,sz,yaw,col,z0,z1,**k): L,B=sz; q=affinity.translate(affinity.rotate(sbox(-L/2,-B/2,L/2,B/2),yaw,use_radians=True,origin=(0,0)),*c); s.prism(q,z0,z1,col,**k)
    def tube(s,path,w,z0,z1,col,step=.09,**k):
        """box section swept along a polyline"""
        g=LineString(path).buffer(w/2,cap_style=2,join_style=2); s.prism(g,z0,z1,col,cs=step,rs_=.2,step=max(step,.11),bottom=True,**k)
    def arrays(s): return [np.concatenate(a) for a in (s.P,s.N,s.C,s.U,s.K,s.F)]
    def samples(s): return np.concatenate(s.S)
CREAM=hexl('#f3e7d6'); WARM=hexl('#ecdcc6'); PALE=hexl('#f8f0e3'); STEEL_=hexl('#d8c8b2'); WOOD=hexl('#cfa877')
clip=Point(0,0).buffer(RAD)
# ------------------------------------------------------------------ buildings
SID=369464204                                                              # monorail station "Wadala Bridge"
B_=Geo(); foot=[]; nb=0
station=Polygon(loc(way and pts(way[SID])))
rail=unary_union([LineString(p).buffer(3.2*m) for i,t,p in WL if t.get('railway')=='rail' and near(p,RAD*1.4)])
for i,t,p in WL:
    if 'building' not in t or len(p)<4 or i==SID or not near(p,RAD-.05): continue
    g=Polygon(p).buffer(0)
    if g.is_empty or g.area<.012 or not clip.contains(g.centroid): continue
    g=g.simplify(.012); a=g.area/m**2; r=np.random.RandomState(i%99991)
    lv=int(t['building:levels']) if t.get('building:levels','').isdigit() else (1 if a<120 else 2 if t['building'] in('roof','storage_tank') else int(r.choice([3,4,4,5,5,6,7])) if a<1100 else int(r.choice([3,4,5])))
    if t['building']=='apartments' and 'building:levels' not in t: lv=int(r.choice([4,5,5,6,7]))
    if rail.buffer(9*m).intersects(g) or station.buffer(16*m).intersects(g): lv=min(lv,2)       # railway sheds and booking offices are low
    h=(lv*3.1+.9)*m; tone=mix(CREAM,[WARM,PALE,CREAM][r.randint(3)],r.uniform(.2,.9)); seed=r.uniform(.05,.95); B_.prism(g,.003,h,tone,roof=tone*1.02,k=seed); foot.append(g); nb+=1
    # stair head + water tanks, the way Mumbai roofs really look
    c=np.array(g.representative_point().coords[0]); e=np.array(g.minimum_rotated_rectangle.exterior.coords); yaw=np.arctan2(*(e[1]-e[0])[::-1])
    if lv>=3:
        B_.box(c,(5*m,3.4*m),yaw,tone,h,h+2.6*m,k=-1.); q=c+np.array([np.cos(yaw),np.sin(yaw)])*5.4*m*(1 if r.uniform()<.5 else -1)
        if g.contains(Point(q)): B_.box(q,(3*m,2.2*m),yaw,tone*.97,h,h+1.7*m,k=-1.)
        for _ in range(2):
            q=c+r.normal(size=2)*4.5*m
            if g.buffer(-1.5*m).contains(Point(q)): B_.prism(Point(q).buffer(.95*m,quad_segs=3),h,h+1.9*m,tone*.95,k=-1.,cs=.2)
foot_u=unary_union(foot)
# ------------------------------------------------------------------ rail, bridges, monorail
S_=Geo(); plat=[]
for i,t,p in WL:
    if t.get('railway')=='platform':
        g=Polygon(p).buffer(0).intersection(clip.buffer(-.02)); plat.append(g); S_.prism(g,.003,1.1*m,PALE,roof=PALE,cs=.18,step=.13)
        c=g.minimum_rotated_rectangle; e=np.array(c.exterior.coords); d=e[1]-e[0]; d2=e[2]-e[1]; L=d if np.hypot(*d)>np.hypot(*d2) else d2; ln=np.hypot(*L); L=L/ln; ce=np.array(g.centroid.coords[0]); nrm=np.array([-L[1],L[0]])
        # canopy over the middle of the platform: thin folded roof on slim columns
        for a in np.arange(-ln*.36,ln*.36,.62):
            q=ce+L*(a+.29)
            if not g.contains(Point(q)): continue
            wd=3.5*m; z=4.6*m; A,B=q-L*.29,q+L*.29
            for sg in(-1,1): o=nrm*wd*sg; S_.quad((*(A if sg>0 else B),z),(*(B if sg>0 else A),z),(*((B if sg>0 else A)+o),z+.9*m),(*((A if sg>0 else B)+o),z+.9*m),PALE,4,1); S_.quad((*(B if sg>0 else A),z-.004),(*(A if sg>0 else B),z-.004),(*((A if sg>0 else B)+o),z+.9*m-.004),(*((B if sg>0 else A)+o),z+.9*m-.004),WARM,4,1)
            for b in(-.2,.2): S_.box(q+L*b,(.35*m,.35*m),0,WARM,1.1*m,z,cs=.2,step=.2)
def piers(line,every,z,w,col,skip=None,phase=.5):
    for s_ in np.arange(every*phase,line.length,every):
        q=line.interpolate(s_)
        if not clip.contains(q) or foot_u.contains(q) or (skip is not None and skip.buffer(.02).contains(q)): continue
        a=line.interpolate(max(s_-.02,0)); yaw=math.atan2(q.y-a.y,q.x-a.x); S_.box((q.x,q.y),(1.7*m,1.7*m),yaw,col,.003,z,cs=.2,step=.2); S_.box((q.x,q.y),(1.6*m,w),yaw,col,z-1.1*m,z,cs=.2,step=.2,bottom=True)
mono=[LineString(p) for i,t,p in WL if i in(441260839,441260840)]
mono=[max(getattr(g.intersection(clip.buffer(-.02)),'geoms',[g.intersection(clip.buffer(-.02))]),key=lambda q:q.length) for g in mono]
zb=10.6*m
for g in mono: S_.tube(np.array(g.simplify(.004).coords),1.15*m,zb,zb+2.1*m,PALE)
mid=LineString([( (a.x+b.x)/2,(a.y+b.y)/2) for a,b in ((mono[0].interpolate(t,normalized=True),mono[1].interpolate(mono[1].project(mono[0].interpolate(t,normalized=True)))) for t in np.linspace(0,1,160))]); piers(mid,26*m,zb,5.6*m,CREAM,phase=.35)
S_.prism(station.buffer(.3*m),7.4*m,8.3*m,CREAM,bottom=True,cs=.12); S_.prism(station.buffer(-1.2*m),8.3*m,14.2*m,PALE,roof=PALE,cs=.09,k=.5); S_.prism(station.buffer(1.4*m),14.2*m,14.9*m,PALE,bottom=True,cs=.12)
sr=np.array(station.minimum_rotated_rectangle.exterior.coords); sd=sr[1]-sr[0] if np.hypot(*(sr[1]-sr[0]))>np.hypot(*(sr[2]-sr[1])) else sr[2]-sr[1]; sl=np.hypot(*sd); sd/=sl; sn=np.array([-sd[1],sd[0]]); sc_=np.array(station.centroid.coords[0])
for a in np.linspace(-.44,.44,6):
    for b in(-1,1): S_.box(sc_+sd*sl*a+sn*b*6.2*m,(1.5*m,1.5*m),math.atan2(sd[1],sd[0]),CREAM,.003,7.4*m,cs=.2,step=.2)
fly=[p for i,t,p in WL if t.get('name')=='Nana Phadnavis Flyover' and t.get('bridge')]
for p in fly:
    g=LineString(p).intersection(clip.buffer(-.02))
    if g.is_empty: continue
    S_.tube(np.array(g.coords),8.5*m,7.0*m,8.4*m,CREAM,.12)
    for o in(-1,1): q=g.parallel_offset(4.1*m,'left' if o>0 else 'right'); S_.tube(np.array(q.coords),.3*m,8.4*m,9.4*m,PALE,.14)
    piers(g,30*m,7*m,6*m,CREAM,skip=rail)
for i,t,p in WL:                                                           # roofed footbridges and their stairs
    if t.get('bridge') and t.get('highway') in('footway','steps') and near(p,RAD-.3):
        g=LineString(p).intersection(clip.buffer(-.05))
        if g.is_empty or i==369464213: continue
        w=3.4*m; q=np.array(g.coords)
        if t['highway']=='footway':
            S_.tube(q,w,6.0*m,6.5*m,CREAM); S_.tube(q,w+.7*m,9.1*m,9.4*m,PALE)
            for o in('left','right'):
                e=g.parallel_offset(w/2-.1*m,o); S_.tube(np.array(e.coords),.22*m,6.5*m,7.5*m,WARM)
                for s_ in np.arange(0,e.length,3.4*m): c=e.interpolate(s_); S_.box((c.x,c.y),(.28*m,.28*m),0,WARM,6.5*m,9.1*m,cs=.3,step=.3)
            piers(g,14*m,6*m,2.6*m,CREAM,skip=rail.buffer(-1.4*m),phase=.3)
        else:
            a,b=q[0],q[-1]; d=(b-a)/np.hypot(*(b-a)); nn=np.array([-d[1],d[0]])*1.3*m; k=11; z0,z1=6.2*m,1.1*m
            for j in range(k): u0,u1=a+(b-a)*j/k,a+(b-a)*(j+1)/k; z=z0+(z1-z0)*(j+1)/k; S_.prism(Polygon([u0-nn,u1-nn,u1+nn,u0+nn]),z-.6*m,z,CREAM,cs=.2,step=.2,bottom=True)
# ------------------------------------------------------------------ station market: a row of cream shops, one orange
M_=Geo(); OR=hexl('#fd8701'); shops=[]; yaw=math.atan2(sd[1],sd[0])
side=1 if np.dot(-sc_,sn)>0 else -1; bw=5.4*m; bd=4.4*m; edge=float(np.dot(np.array(station.exterior.coords)-sc_,sn*side).max()); t0=float(np.dot(-sc_,sd)); out_=sn*side
row=[sc_+sd*(t0+j*bw)+out_*(edge+1.6*m+bd/2) for j in range(-5,5)]
for j,c in zip(range(-5,5),row):
    me=j==0; r=np.random.RandomState(100+j); col=OR if me else mix(CREAM,WARM,r.uniform(0,1)); h=(4.1 if me else 3.5+.3*r.uniform())*m; w=bw*.93; f=c+out_*bd/2
    # three walls and a roof, open to the front
    b0,b1=c-sd*w/2-out_*bd/2,c+sd*w/2-out_*bd/2; f0,f1=c-sd*w/2+out_*bd/2,c+sd*w/2+out_*bd/2; th=.28*m
    for A,B in((b0,f0),(b1,f1),(b0,b1)): M_.tube([A,B],th,.003,h,col,.06,k=2. if me else 0.)
    M_.prism(Polygon([b0-sd*th/2,b1+sd*th/2,f1+sd*th/2,f0-sd*th/2]),h,h+.3*m,col,cs=.06,step=.05,bottom=True,k=2. if me else 0.)
    M_.tube([f0+sd*th*.6-out_*.5*m,f1-sd*th*.6-out_*.5*m],.7*m,.003,1.15*m,col if me else WARM,.05,k=2. if me else 0.)          # counter
    L=1.9*m if me else 1.6*m; z=h-.35*m; z2=z-.75*m; P0,P1=f0-sd*.25*m,f1+sd*.25*m
    sg=np.cross(np.r_[P1-P0,0],np.r_[out_*L,z2-z])[2]>0; a,b=(P0,P1) if sg else (P1,P0)
    M_.quad((*a,z),(*b,z),(*(b+out_*L),z2),(*(a+out_*L),z2),col,5,2,(0,0,1,1),k=3. if me else 0.); M_.quad((*b,z-.003),(*a,z-.003),(*(a+out_*L),z2-.003),(*(b+out_*L),z2-.003),col,5,2,k=2. if me else 0.)
    if me: SHOP=dict(c=c,f=f,out=out_,along=sd,w=w,h=h); M_.tube([f0+out_*.05*m,f1+out_*.05*m],.35*m,h+.25*m,h+2.1*m,OR,.05,k=4.)                 # sign board
# ------------------------------------------------------------------ coriander trees
roads=[]
WD=dict(primary=8.5,secondary=8,tertiary=7,residential=6.5,service=4,living_street=5,primary_link=6,footway=2.6,steps=2.6,path=2.4,track=3)
for i,t,p in WL:
    if t.get('highway') in WD and near(p,RAD*1.3) and not t.get('bridge') and not t.get('tunnel'): roads.append((t['highway'],LineString(p)))
road_u=unary_union([g.buffer(WD[k]*m/2) for k,g in roads]); yard=rail.buffer(3*m); struct=unary_union([station.buffer(3*m),*[g.buffer(1.5*m) for g in plat],*[g.buffer(2.4*m) for g in mono],*[LineString(p).buffer(6*m) for p in fly],Polygon([row[0],row[-1],row[-1]+out_*.34,row[0]+out_*.34]).buffer(.10)])
block=unary_union([foot_u.buffer(1.7*m),road_u.buffer(.6*m),yard,struct]); trees=[]; r=np.random.RandomState(5)
def plant(x,y,s):
    q=Point(x,y)
    if np.hypot(x,y)<RAD-.4 and not block.contains(q) and all(np.hypot(x-a,y-b)>.17 for a,b,_ in trees): trees.append((x,y,s))
for k,g in roads:
    if k in('primary','secondary','residential','tertiary'):
        for s_ in np.arange(.1,g.length,.34):
            for sd_ in('left','right'):
                if r.uniform()<.42: continue
                o=g.parallel_offset((WD[k]/2+1.9)*m,sd_)
                if o.is_empty: continue
                q=o.interpolate(s_*o.length/g.length); plant(q.x+r.normal()*.02,q.y+r.normal()*.02,r.uniform(.8,1.2))
park=[Polygon(p) for i,t,p in WL if t.get('leisure') in('park','playground','recreation_ground') and len(p)>3 and near(p)]
for g in park:
    g=g.intersection(clip)
    if g.is_empty: continue
    x0,y0,x1,y1=g.bounds
    for _ in range(int(g.area*7)): q=Point(r.uniform(x0,x1),r.uniform(y0,y1)); g.contains(q) and plant(q.x,q.y,r.uniform(.9,1.35))
T_=dict(P=[],F=[],C=[],piv=[]); n0=0
for ti,(x,y,s) in enumerate(trees):
    H=.15*s; k=3
    for j in range(k):
        f=coriander(200+(ti*5+j)%23,nr=3,nt=17,size=.118*s*r.uniform(.85,1.1)); a=j*2.4+r.uniform(6); tilt=-math.radians(r.uniform(28,52)); ca,sa,ct,st=math.cos(a),math.sin(a),math.cos(tilt),math.sin(tilt)
        P=f['P'].reshape(-1,3); P=np.stack([P[:,0]*ct+P[:,2]*st,P[:,1],-P[:,0]*st+P[:,2]*ct],1); P=np.stack([P[:,0]*ca-P[:,1]*sa,P[:,0]*sa+P[:,1]*ca,P[:,2]],1)+[x,y,H*(.55+.16*j)]; T_['P'].append(P); T_['C'].append(f['col'].reshape(-1,3)); q=tube_faces(17,3)[:,::-1]; T_['F'].append(np.concatenate([q[:,:3],q[:,[0,2,3]]])+n0); n0+=len(P)
    w=.0055*s; c4=[(x-w,y-w),(x+w,y-w),(x+w,y+w),(x-w,y+w)]; P=np.array([(*c,z) for z in(.0,H*.95) for c in c4]); T_['P'].append(P); T_['C'].append(np.tile(hexl('#7ba04a'),(8,1))); F=np.array([(j,(j+1)%4,(j+1)%4+4,j+4) for j in range(4)]); T_['F'].append(np.concatenate([F[:,:3],F[:,[0,2,3]]])+n0); n0+=8
# ------------------------------------------------------------------ moving things: paths for the local train and the taxis, in local units
def longest(name_or_ids,pred=None):
    from shapely.ops import linemerge
    g=linemerge([LineString(p) for i,t,p in WL if (i in name_or_ids if not isinstance(name_or_ids,str) else t.get('name')==name_or_ids) and (pred is None or pred(t))]); return g
if __name__=='__main__':
    for n_,g in(('buildings',B_),('structures',S_),('market',M_)): a=g.arrays(); print(n_,'verts',len(a[0]),'tris',len(a[5]))
    print('blocks',nb,'trees',len(trees),'tree tris',sum(len(f) for f in T_['F']),'shop at',np.round(SHOP['c'],3),'front dir',np.round(SHOP['out'],2),'azimuth from +y',round(math.degrees(math.atan2(SHOP['out'][0],SHOP['out'][1]))))
