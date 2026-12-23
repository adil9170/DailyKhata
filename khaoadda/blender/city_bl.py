"""Blender side of the model: materials, ground drawing, look-dev render"""
from world import *
import city as C, cv2
from shapely.geometry import LineString, Polygon
REG=14.                                                                    # ground map covers 14 x 14 units, centred on the shop
def ground_albedo(n=2048,ss=2):
    """roads, tracks, platforms and park drawn into the plaster, linear colour, row 0 = -y"""
    N=n*ss; k=N/REG; im=np.zeros((N,N,3),np.float32); im[:]=hexl('#f1e4d0'); px=lambda p:np.round((np.asarray(p)[:,:2]+REG/2)*k*16).astype(np.int32)
    def fill(g,c):
        for q in getattr(g,'geoms',[g]):
            if not q.is_empty: cv2.fillPoly(im,[px(np.array(q.exterior.coords))]+[px(np.array(r.coords)) for r in q.interiors],tuple(float(x) for x in c),cv2.LINE_AA,4)
    from shapely.ops import unary_union
    for g in C.park: fill(g,hexl('#dfe0bd'))
    fill(C.rail.buffer(1.2*C.m),hexl('#e3d2b9'))
    pave=unary_union([g.buffer((C.WD[k_]+3.2)*C.m/2) for k_,g in C.roads if k_ not in('footway','steps','path')]); fill(pave,hexl('#f6ecdc'))
    fill(unary_union([g.buffer(C.WD[k_]*C.m/2) for k_,g in C.roads]),hexl('#dccbb2'))
    for k_,g in C.roads:                                                   # lane dashes on the big roads
        if k_ in('primary','secondary'):
            for s in np.arange(0,g.length,6*C.m): a,b=g.interpolate(s),g.interpolate(s+2.6*C.m); cv2.line(im,tuple(px([(a.x,a.y)])[0]),tuple(px([(b.x,b.y)])[0]),tuple(float(x) for x in hexl('#fbf5ea')),max(1,int(.22*C.m*k)),cv2.LINE_AA,4)
    for i,t,p in C.WL:                                                     # sleepers, then two rails
        if t.get('railway')=='rail' and C.near(p,C.RAD*1.4):
            g=LineString(p)
            for s in np.arange(0,g.length,.9*C.m):
                a=g.interpolate(s); b=g.interpolate(min(s+.01,g.length)); d=np.array([b.x-a.x,b.y-a.y]); l=np.hypot(*d)
                if l<1e-6: continue
                o=np.array([-d[1],d[0]])/l*1.35*C.m; cv2.line(im,tuple(px([(a.x-o[0],a.y-o[1])])[0]),tuple(px([(a.x+o[0],a.y+o[1])])[0]),tuple(float(x) for x in hexl('#cdb797')),max(1,int(.26*C.m*k)),cv2.LINE_AA,4)
            for sd in('left','right'): q=g.parallel_offset(.84*C.m,sd); [cv2.polylines(im,[px(np.array(r.coords))],False,tuple(float(x) for x in hexl('#8a715a')),max(1,int(.20*C.m*k)),cv2.LINE_AA,4) for r in getattr(q,'geoms',[q]) if not r.is_empty]
    return cv2.resize(im,(n,n),interpolation=cv2.INTER_AREA)
def geo_obj(name,g,mat):
    P,N,Co,U,K,F=g.arrays(); o=mesh(name,P,F,{'col':Co},smooth=False); o.data.materials.append(mat); return o,(P,N,Co,U,K,F)
def build(at=(0,0)):
    mt={}; m=M('cityplaster'); m.set(Base_Color=m.attr('col'),Roughness=.8,Specular_IOR_Level=.2); mt['p']=m.m; lf=leaf_mat(); obs={}
    for n,g in(('blocks',C.B_),('struct',C.S_),('market',C.M_)): obs[n]=geo_obj(n,g,m.m)
    V,F,Co=[np.concatenate(C.T_[k]) for k in('P','F','C')]; o=mesh('trees',V,F,{'col':Co}); o.data.materials.append(lf.m); obs['trees']=(o,(V,None,Co,None,None,F))
    al=ground_albedo(2048); im=bpy.data.images.new('ga',2048,2048,float_buffer=True); im.pixels.foreach_set(np.concatenate([al,np.ones((2048,2048,1),np.float32)],-1).ravel()); gm=M('ground'); tx=gm.node('ShaderNodeTexImage'); tx.image=im; gm.set(Base_Color=tx.outputs[0],Roughness=.82,Specular_IOR_Level=.2)
    h=REG/2; o=mesh('ground',[(-h,-h,.0015),(h,-h,.0015),(h,h,.0015),(-h,h,.0015)],[(0,1,2,3)],None,[(0,0),(1,0),(1,1),(0,1)],smooth=False); o.data.materials.append(gm.m); obs['ground']=(o,al); return obs
def lamp(power=1.):
    """warm light inside the one open shop"""
    s=C.SHOP; p=s['c']; o=area((p[0],p[1],s['h']*.93),(p[0]+s['out'][0]*.05,p[1]+s['out'][1]*.05,0),s['w']*.7,power,hexl('#ffb869'),s['w']*.5); return o
if __name__=='__main__':
    import sys,time; t=time.time(); h=float(sys.argv[1]); out=sys.argv[2]; az,el,dist,lens=[float(x) for x in sys.argv[3:7]]; tz=float(sys.argv[7]) if len(sys.argv)>7 else .1
    reset(960,540,20); counter(60); rig(h); obs=build(); lamp(.35 if h>16.9 else .12); a,e=math.radians(az),math.radians(el); d=np.array([math.sin(a)*math.cos(e),math.cos(a)*math.cos(e),-math.sin(e)]); at=np.array([*C.SHOP['f'],tz]); cam(tuple(at-d*dist),tuple(at),lens); render(out); print('done',round(time.time()-t,1))
