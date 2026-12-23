"""the counter, second build: one low plaster ledge (a katta) runs behind the dishes, the names stand on it. Light of the day in one table"""
from dishes import *
from letters import outline
from shapely.geometry import MultiPolygon
#      hour   az   el   sun colour          sun   zenith            horizon          sky  front
DAY=[(6.0,  -14.,  6., hexl('#ff9445'), 1.56, hexl('#5d4460'), hexl('#ff9a52'), .33, .06),
     (7.0,  -60., 25., hexl('#ffcf98'), 2.90, hexl('#dccfd8'), hexl('#ffdcb4'), .47, .36),
     (8.1,  -54., 33., hexl('#ffe2bd'), 3.10, hexl('#e6e6ec'), hexl('#ffeed8'), .50, .56),
     (9.2,  -48., 39., hexl('#ffeacf'), 3.10, hexl('#e9edf4'), hexl('#fff2e2'), .50, .60),
     (10.9, -37., 46., hexl('#fff0dc'), 3.00, hexl('#ebeff6'), hexl('#fff4e6'), .52, .62),
     (12.0, -20., 51., hexl('#fff4e6'), 2.90, hexl('#ecf1f8'), hexl('#fff5e8'), .53, .62),
     (13.3,  40., 47., hexl('#fff3e3'), 2.95, hexl('#eff1f5'), hexl('#fff5e8'), .54, .70),
     (14.6,  52., 42., hexl('#ffecd2'), 3.00, hexl('#ecedf2'), hexl('#fff0dc'), .52, .66),
     (17.0,  60., 22., hexl('#ffc288'), 2.70, hexl('#c9b2c0'), hexl('#ffc88e'), .41, .28),
     (18.2,  72.,  6., hexl('#ff8340'), 1.60, hexl('#564061'), hexl('#ec7f4b'), .264, .06)]
SUN_ANGLE=4.5
FRONT=unit_=np.array([0.,-1.,.75])/np.linalg.norm([0.,-1.,.75])
def day(h):
    hs=[k[0] for k in DAY]; f=lambda j:np.array([np.interp(h,hs,[np.atleast_1d(k[j])[c] for k in DAY]) for c in range(len(np.atleast_1d(DAY[0][j])))]); az,el=np.radians(f(1)[0]),np.radians(f(2)[0])
    return dict(d=np.array([np.sin(az)*np.cos(el),np.cos(az)*np.cos(el),np.sin(el)]),kc=f(3),kp=f(4)[0],zen=f(5),hor=f(6),amb=f(7)[0],fill=f(8)[0],az=f(1)[0],el=f(2)[0])
def sky2(D):
    """gradient sky, and a broad soft glow in front of the counter: the open shop front"""
    w=bpy.context.scene.world; w.use_nodes=True; nt=w.node_tree; nt.nodes.clear(); N=lambda t:nt.nodes.new(t); L=nt.links.new
    o,b,t,s,m,mx,ad,dt,sm,sc=[N(x) for x in ('ShaderNodeOutputWorld','ShaderNodeBackground','ShaderNodeTexCoord','ShaderNodeSeparateXYZ','ShaderNodeMapRange','ShaderNodeMix','ShaderNodeVectorMath','ShaderNodeVectorMath','ShaderNodeMapRange','ShaderNodeVectorMath')]
    L(t.outputs['Generated'],s.inputs[0]); m.inputs[1].default_value=-.3; L(s.outputs[2],m.inputs[0]); mx.data_type='RGBA'; L(m.outputs[0],mx.inputs[0]); mx.inputs[6].default_value=(*(D['hor']*D['amb']),1); mx.inputs[7].default_value=(*(D['zen']*D['amb']),1)
    dt.operation='DOT_PRODUCT'; dt.inputs[1].default_value=FRONT; L(t.outputs['Generated'],dt.inputs[0]); sm.interpolation_type='SMOOTHSTEP'; sm.inputs[1].default_value=.42; sm.inputs[2].default_value=.80; L(dt.outputs['Value'],sm.inputs[0])
    sc.operation='SCALE'; k=D['fill']*.52; sc.inputs[0].default_value=(D['hor']*.5+.5)*k; L(sm.outputs[0],sc.inputs['Scale']); ad.operation='ADD'; L(mx.outputs[2],ad.inputs[0]); L(sc.outputs[0],ad.inputs[1]); L(ad.outputs[0],b.inputs[0]); L(b.outputs[0],o.inputs[0])
def rig(h,angle=SUN_ANGLE):
    D=day(h)
    for o in [o for o in bpy.context.scene.objects if o.type=='LIGHT']: bpy.data.objects.remove(o)
    sky2(D); sun(D['d'],D['kp'],D['kc'],angle); return D
def bounces(d=6): c=bpy.context.scene.cycles; c.max_bounces=max(12,d+6); c.diffuse_bounces=d; c.glossy_bounces=6; c.transmission_bounces=8
# ---------------------------------------------------------------- plaster things
STONE='#f1e8da'
def lime(name,col=STONE,rough=.66,spec=.32):
    m=M(name); m.set(Base_Color=tuple(hexl(col)),Roughness=rough,Specular_IOR_Level=spec); return m
LEDGE=dict(y=2.24,h=.48,d=1.10,r=.055)
NAME={'b':(.80,.62),'p':(.80,.62),'r':(.72,.60)}; NAMEX={'b':.16,'p':.16,'r':-.06}
XEND=18.35; PLACE={'b':0.,'p':7.5,'r':15.}
def ledge_profile(n=10):
    """front foot, face, rounded edge, top, rounded edge, back. (y,z)"""
    y0,h,d,r=[LEDGE[k] for k in 'yhdr']; a=np.linspace(0,np.pi/2,n); f=.022                                    # f: a small cove where it meets the counter
    p=[(y0-f*(1-np.sin(t)),f*(1-np.cos(t))) for t in np.linspace(0,np.pi/2,6)]; p+=[(y0,z) for z in np.linspace(.06,h-r,8)]; p+=[(y0+r-r*np.cos(t),h-r+r*np.sin(t)) for t in a[1:]]; p+=[(y,h) for y in np.linspace(y0+r,y0+d-r,16)[1:]]; p+=[(y0+d-r+r*np.sin(t),h-r+r*np.cos(t)) for t in a[1:]]; p+=[(y0+d,z) for z in np.linspace(h-r,0,8)[1:]]; return np.array(p)
def ledge_grid(x0,x1,nx,cap=None):
    p=ledge_profile(); X=np.linspace(x0,x1,nx); return np.stack([np.broadcast_to(X[:,None],(nx,len(p))),np.broadcast_to(p[:,0],(nx,len(p))),np.broadcast_to(p[:,1],(nx,len(p)))],-1)
def ledge_uv(nx): p=ledge_profile(); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; s/=s[-1]; U,V=np.meshgrid(np.linspace(0,1,nx),s,indexing='ij'); return np.stack([U,V],-1)
def ledge_path(x0,x1,nx,na=24):
    """straight run, then a half-round end, like the end of a low wall. returns the frames: middle point, outward normal of the front"""
    ym=LEDGE['y']+LEDGE['d']/2; X=np.linspace(x0,x1,nx); c=[(x,ym) for x in X]; n=[(0.,-1.)]*nx; a=np.linspace(0,np.pi,na)[1:]; c+=[(x1,ym)]*(na-1); n+=[(math.sin(t),-math.cos(t)) for t in a]; return np.array(c),np.array(n)
def ledge_mesh(x0,x1,nx,na=24):
    """front and top as one strip that turns round the end; the profile is mirrored about the middle line"""
    p=ledge_profile(); h=LEDGE['d']/2; ym=LEDGE['y']+h; k=np.where(p[:,0]<=ym+1e-6)[0]; q=np.vstack([p[k],[[ym,LEDGE['h']]]]); off=ym-q[:,0]; c,n=ledge_path(x0,x1,nx,na); P=np.stack([c[:,None,0]+n[:,None,0]*off,c[:,None,1]+n[:,None,1]*off,np.broadcast_to(q[:,1],(len(c),len(q)))],-1); return P,q
def ledge(mt,x0=-30,x1=XEND-.55,nx=121):
    P,q=ledge_mesh(x0,x1,nx); B=P[:nx].copy(); B[...,1]=2*(LEDGE['y']+LEDGE['d']/2)-B[...,1]; o=mesh('ledge',P,tube_faces(*P.shape[:2])[:,::-1]); o.data.materials.append(mt['stone'].m); b=mesh('ledgeback',B,tube_faces(*B.shape[:2])); b.data.materials.append(mt['stone'].m); return o,b
TUMBLER=smooth_profile([(.0001,.0),(.22,.0),(.285,.008),(.300,.030),(.318,.30),(.345,.80),(.372,1.120),(.384,1.142),(.394,1.136),(.392,1.118),(.364,.80),(.336,.30),(.318,.02),(.300,-.012),(.22,-.02),(.0001,-.02)],110)
KATORI=np.array(KAT)*[.80,.86]
def props(mt,which='gk',dx=0.):
    """what stands ready on the ledge between two dishes: water glasses, bowls"""
    h=LEDGE['h']; o=[]; inv=lambda P,z:np.c_[P[:,0],z-P[:,1]][::-1]
    if 'g' in which:
        for i,(x,y) in enumerate(((3.36,2.86),(4.16,2.92),(3.80,2.56))): q=add_lathe(f'glass{i}',inv(TUMBLER,1.142),mt['bowl'],96); q.location=(x+dx,y,h); o.append(q)
    if 'k' in which:
        for i,(x,y,z,s) in enumerate(((10.92,2.80,0,1.),(10.92,2.80,.105,1.),(10.92,2.80,.21,1.),(10.92,2.80,.315,1.),(11.98,2.76,0,1.),(11.98,2.76,.105,1.))): q=add_lathe(f'kat{i}',inv(KATORI,KATORI[:,1].max()),mt['bowl'],96); q.location=(x+dx,y,h+z); o.append(q)
    return o
def placed(fn,dx):
    a=set(bpy.context.scene.objects); fn()
    for o in [q for q in bpy.context.scene.objects if q not in a and q.parent is None]: o.location.x+=dx
WORD={'b':'छोले भटूरे','p':'छोले पूरी','r':'छोले राइस'}
def name3d(W,body=1.18,depth=.20,bevel=.020,x=0.,wght=720,wdth=104,mat=None,proud=.075,res=4):
    """the name in Devanagari. body: baseline to headline. Stands on the ledge; what hangs under the baseline is carved proud of the ledge's face"""
    g=outline(WORD[W],wght,wdth); ref=outline('छ',wght,wdth); s=body/ref.bounds[3]; x0,y0,x1,y1=g.bounds; P=list(g.geoms) if isinstance(g,MultiPolygon) else [g]
    c=bpy.data.curves.new('n','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; c.extrude=depth/2-bevel; c.bevel_depth=bevel; c.bevel_resolution=res; c.offset=-bevel*.55
    for q in P:
        for r in [q.exterior,*q.interiors]:
            a=np.array(r.coords)[:-1]; a=(a-[(x0+x1)/2,0])*s; sp=c.splines.new('POLY'); sp.points.add(len(a)-1); sp.points.foreach_set('co',np.c_[a,np.zeros(len(a)),np.ones(len(a))].astype(np.float32).ravel()); sp.use_cyclic_u=True
    o=bpy.data.objects.new('n',c); bpy.context.scene.collection.objects.link(o); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    n=bpy.data.objects.new('name'+W,me); bpy.context.scene.collection.objects.link(n); n.rotation_euler=(np.pi/2,0,0); n.location=(x,LEDGE['y']-proud+depth/2,LEDGE['h']); 
    if mat: n.data.materials.append(mat.m)
    return n,(x1-x0)*s,(y0*s,y1*s)
def mats3(): m=mats2(); m['stone']=lime('stone'); m['name']=lime('name','#f9f2e7',.58,.36); return m
def ground3(mt,L=60): o=mesh('ground',[(-L,-L,0),(L,-L,0),(L,L,0),(-L,L,0)],[(0,1,2,3)],smooth=False); o.data.materials.append(mt['stone'].m); return o
# ---------------------------------------------------------------- the site's own camera
def sitecam(at,az,el,dist,size,f,aspect):
    """same framing rule as timeline.js: a box of `size` fills w x h of the screen with its middle at x,y"""
    w,h=size; tan=max(h/2/dist/f['h'],w/2/dist/(f['w']*aspect)); a,e=math.radians(az),math.radians(el); o=np.array([math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)]); c=cam(np.array(at)+o*dist,at,50); d=c.data; d.sensor_fit='HORIZONTAL'; d.sensor_width=36; d.lens=36/(2*tan*aspect); d.shift_x=-f['x']*.5; d.shift_y=-f['y']*.5/aspect; return c
VIEWS={'bp':dict(at=(3.9,.45,.5),az=13,el=27,dist=9.4,size=(6.6,3.0),f=dict(w=.78,h=.8,x=.12,y=0)),'pr':dict(at=(11.4,.45,.35),az=4,el=31,dist=9.8,size=(6.4,3.0),f=dict(w=.78,h=.84,x=.1,y=0)),'rc':dict(at=(20.2,1.8,.25),az=-46,el=22,dist=9.6,size=(8,4.4),f=dict(w=.8,h=.8,x=.1,y=0)),
       'b':dict(at=(0.04,.1,.5),az=2,el=25,dist=7.8,size=(4.2,2.5),f=dict(w=.61,h=.80,x=.34,y=-.07)),'p':dict(at=(.02,.1,.43),az=-3,el=28,dist=8.0,size=(4.2,2.5),f=dict(w=.61,h=.80,x=.34,y=-.07)),'r':dict(at=(.0,.30,.36),az=1,el=35,dist=8.2,size=(3.7,2.75),f=dict(w=.56,h=.80,x=.30,y=-.03)),
       'bt':dict(at=(0.04,.1,.5),az=2,el=22.5,dist=7.8,size=(4.4,2.5),f=dict(w=1.06,h=.52,x=0,y=.25))}
HOUR={'b':(8.1,9.2),'p':(10.9,12.0),'r':(13.3,14.6)}
def neutral(c):
    x=c.min(-1,keepdims=True); c=c-np.where(x<.08,x-6.25*x*x,.04); p=c.max(-1,keepdims=True); n=1-.0576/(np.maximum(p,.76)+.24-.76); d=c*n/np.maximum(p,1e-6); g=1/(.15*(p-n)+1); return np.where(p<.76,c,n+(d-n)*g)
def grade(path,key=1.0,L=None,alb=STONE):
    """the site's own exposure, half white balance and tone curve on a linear render"""
    im=bpy.data.images.load(path); w,h=im.size; a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(h,w,4)[::-1,:,:3].astype(float); al=hexl(alb)
    if L is None: L=np.median(a[int(h*.90):,:int(w*.12)].reshape(-1,3),0)/al
    m=L@[.2126,.7152,.0722]; E=key/(m*(al@np.array([.2126,.7152,.0722])))*(m/L)**.32; o=neutral(np.maximum(a*E,0)); o=np.where(o<.0031308,o*12.92,1.055*np.maximum(o,1e-9)**(1/2.4)-.055); from PIL import Image; q=path[:-4]+'.png'; Image.fromarray((np.clip(o,0,1)*255+.5).astype(np.uint8)).save(q); print('counter light',L.round(3),'exposure',E.round(3)); return L
def shoot(out,key=1.0): s=bpy.context.scene; s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_depth='16'; s.render.filepath=OUT+out+'.exr'; bpy.ops.render.render(write_still=True); return grade(OUT+out+'.exr',key)
def build(W,mt,tall=False,nb=420,nr=11000):
    ground3(mt); ledge(mt); n=name3d(W,mat=mt['name'],body=NAME[W][int(tall)],x=0. if tall else NAMEX[W]); {'b':lambda:bhature(mt,nb),'p':lambda:puri(mt,int(nb*.8)),'r':lambda:rice(mt,nr,700)}[W](); return n
if __name__=='__main__':
    import time; t=time.time(); W,out,w,spp=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]); view=sys.argv[5] if len(sys.argv)>5 else W; h=float(sys.argv[6]) if len(sys.argv)>6 else HOUR.get(W,(9,))[0]; tall=view.endswith('t')
    asp=.51 if tall else 1.6; reset(w,int(w/asp),spp); bounces(18 if W=='r' else 6); mt=mats3(); 
    if len(W)==2:
        ground3(mt); ledge(mt); props(mt)
        for q in W:
            if q in 'bpr': placed(lambda:(name3d(q,mat=mt['name'],body=NAME[q][0],x=NAMEX[q]),{'b':lambda:bhature(mt,240),'p':lambda:puri(mt,200),'r':lambda:rice(mt,9000,500)}[q]()),PLACE[q])
        h=float(sys.argv[6]) if len(sys.argv)>6 else {'bp':10.2,'pr':12.6,'rc':15.6}[W]
    else: n=build(W,mt,tall); print('name width',n[1],'z',n[2])
    rig(h); sitecam(**VIEWS[view],aspect=asp); shoot(out); print(W,'done',round(time.time()-t,1),flush=True)
