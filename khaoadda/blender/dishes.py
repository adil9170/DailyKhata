"""the three dishes and the light they share"""
from bl import *
import sys
import food as F2, json
from plate import add_lathe,KAT,PLT
B=os.path.dirname(os.path.abspath(__file__))+'/'
def wet2(name,sss,rad,scale,rough,coat,cr,ra=None,spec=.5):
    m=M(name); m.set(Base_Color=m.attr('col'),Roughness=m.attr(ra,'Fac') if ra else rough,Subsurface_Weight=sss,Subsurface_Scale=scale,Coat_Weight=coat,Coat_Roughness=cr,Specular_IOR_Level=spec); m.b.inputs['Subsurface Radius'].default_value=rad; return m
def leaf2():
    m=wet2('leaf2',0,(1,1,1),.01,.38,.18,.2); t=m.node('ShaderNodeBsdfTranslucent',inp={'Color':m.attr('col')}); mx=m.node('ShaderNodeMixShader',inp={0:.42}); m.nt.links.new(m.b.outputs[0],mx.inputs[1]); m.nt.links.new(t.outputs[0],mx.inputs[2]); m.nt.links.new(mx.outputs[0],m.out.inputs[0]); return m
def spun(name,dark,light,rough,z0,z1,edge,rings=150.,depth=.10):
    """metal turned on a lathe: fine rings, a polished lip"""
    m=M(name); tc=m.node('ShaderNodeTexCoord'); sp=m.node('ShaderNodeSeparateXYZ',inp={'Vector':tc.outputs['Object']}); r2=m.node('ShaderNodeVectorMath',operation='LENGTH'); fl=m.node('ShaderNodeCombineXYZ',inp={0:sp.outputs[0],1:sp.outputs[1]}); m.nt.links.new(fl.outputs[0],r2.inputs[0]); rad=r2.outputs['Value']
    cv=m.node('ShaderNodeCombineXYZ',inp={0:rad,1:sp.outputs[2]}); rn=m.node('ShaderNodeTexNoise',inp={'Vector':cv.outputs[0],'Scale':rings,'Detail':2.}); n=m.node('ShaderNodeTexNoise',inp={'Vector':tc.outputs['Object'],'Scale':1.7,'Detail':4.})
    cr=m.node('ShaderNodeValToRGB',inp={'Fac':n.outputs[0]}); e=cr.color_ramp.elements; e[0].position=.32; e[1].position=.70; e[0].color=(*hexl(dark),1); e[1].color=(*hexl(light),1); z=m.node('ShaderNodeMapRange',inp={'Value':sp.outputs[2],'From Min':z0,'From Max':z1}); mx=m.node('ShaderNodeMix',data_type='RGBA',inp={0:z.outputs[0]}); m.nt.links.new(cr.outputs[0],mx.inputs[6]); mx.inputs[7].default_value=(*hexl(edge),1)
    ro=m.node('ShaderNodeMapRange',inp={'Value':rn.outputs[0],'To Min':rough-.05,'To Max':rough+.07}); tg=m.node('ShaderNodeTangent',direction_type='RADIAL',axis='Z'); b=m.node('ShaderNodeBump',inp={'Strength':depth,'Distance':.0025,'Height':rn.outputs[0]})
    m.set(Base_Color=mx.outputs[2],Metallic=1.,Roughness=ro.outputs[0],Anisotropic=.55); m.nt.links.new(tg.outputs[0],m.b.inputs['Tangent']); m.nt.links.new(b.outputs[0],m.b.inputs['Normal']); return m
def mats2():
    b=M('bread2'); b.set(Base_Color=b.attr('col'),Roughness=b.attr('rough','Fac'),Subsurface_Weight=.14,Subsurface_Scale=.03,Specular_IOR_Level=.5,Coat_Weight=.12,Coat_Roughness=.28); b.b.inputs['Subsurface Radius'].default_value=(1.,.50,.20)
    return dict(bread=b,gravy=wet2('gravy2',.22,(1,.34,.10),.030,.3,.55,.05,'rough'),chana=wet2('chana2',.35,(1,.55,.25),.030,.30,.75,.07),leaf=leaf2(),onion=wet2('onion2',.55,(1,.75,.85),.035,.26,.40,.12),lemon=wet2('lemon2',.45,(1,.90,.45),.07,.20,.70,.05),rice=wet2('rice2',.90,(1,.96,.88),.085,.42,.14,.22),
        plate=spun('plate2','#8a5c40','#a97953',.36,.085,.140,'#dcae80'),bowl=spun('bowl2','#c4bfb8','#d6d1ca',.20,.30,.38,'#efece6',90.,.06))
def grid_obj(name,P,F,mat,**at): o=mesh(name,P,F,at); o.data.materials.append(mat.m); return o
STAIN=hexl('#ee8f2c')*1.42                                                             # what the gravy does to the skin of a chickpea
def chickpeas(p,r,level,seed,mt,off,cn=48,kinds=7):
    rs=np.random.RandomState(seed+1); K=[F2.chickpea(cn,k) for k in range(kinds)]; V=[];C=[];F=[];n0=0; f=grid_faces(cn)
    for i,(c,rad) in enumerate(zip(p,r)):
        k=K[rs.randint(kinds)]; e=rs.uniform(0,6.28,3)
        if c[2]+rad<(level if np.ndim(level)==0 else level[i])+.004: continue
        P=k['P'].reshape(-1,3)@np.array(mathutils.Euler(e).to_matrix()).T*rad+c; lv=level if np.ndim(level)==0 else level[i]; s=F2.stain(P,lv,i); tone=np.array([1.,.97-.10*rs.uniform(),.86-.26*rs.uniform()])*(.90+.16*rs.uniform()); col=k['col'].reshape(-1,3)*tone; col=mix(col,col*STAIN,np.clip(s*1.02,0,1)[:,None]); V.append(P+off); C.append(np.clip(col,0,1)); F.append(f+n0); n0+=len(P)
    return grid_obj('chick',np.concatenate(V),np.concatenate(F),mt['chana'],col=np.concatenate(C))
BOWL2={'b':(.60,-.64,.03),'p':(.12,-.62,.03)}
def bowl_chole(at,mt,seed=3,n=800,cn=44,count=92,R=.565,rim=.345,level=-.066):
    k=add_lathe('kat',KAT,mt['bowl'],200); k.location=at; p,r=F2.pack(count,(.064,.078),R,.30,seed); p=F2.settle(p,r,level); X,Y=F2.disc_grid(n,R*.985); g=F2.gravy(X,Y,p,r,level,seed,edge=R*.985-np.hypot(X,Y),n=2*R/n); off=np.array(at)+[0,0,rim]
    grid_obj('gravy',g['P']+off,grid_faces(n),mt['gravy'],col=g['col'],rough=g['rough']); chickpeas(p,r,level,seed,mt,off,cn); top=max([c[2]+rad for c,rad in zip(p,r) if np.hypot(c[0],c[1])<.16] or [level])
    for P,c in F2.coriander(4,.135,3): grid_obj('leaf',P+off+[0,0,top-.012],polar_faces(*P.shape[:2]),mt['leaf'],col=c)
def onions(at,mt,yaw=0.,R=.25,dx=.175,count=3,lean=.62):
    # leaning back like fallen dominoes, cut faces to the light
    for i,(r_,x,z,t) in enumerate(F2.fan(count,R,dx)): f=F2.onion_slice(r_,i+1); P=F2.rot_x(F2.rot_y(F2.rot_z(f['P'],i*1.7),t)+[x,R,z],lean); P=F2.rot_z(P,yaw)+np.array(at); grid_obj(f'on{i}',P,tube_faces(*P.shape[:2]),mt['onion'],col=f['col'])
def lemon(at,mt,yaw=-.28,tilt=-1.02,k=1.06):
    for p in F2.lemon_quarter(): P=F2.rot_z(F2.rot_x(p['P']*k,tilt),yaw)+np.array(at)+[0,0,.205*k-.03]; grid_obj('lem',P,tube_faces(*P.shape[:2]),mt['lemon'],col=p['col'])
def euler(x,y,z): q=mathutils.Euler((x,y,z)).to_quaternion(); return [q.w,q.x,q.y,q.z]
POSE={'b':[(('bhatura',5,.78),(.64,.86,.440),(.34,-.04,.55)),(('bhatura',9,.86),(-.66,.30,.450),(.36,.05,.30))],
      'p':[(('puri',9,1.),(.06,1.04,.430),(.50,.02,1.7)),(('puri',8,1.),(-.84,.74,.400),(.46,.08,2.6)),(('puri',7,1.),(.92,.76,.400),(.46,-.08,5.6)),(('puri',7,.98),(-.92,-.06,.400),(.38,.08,.35)),(('puri',8,.98),(1.126,-.02,.400),(.38,-.10,-.25))]}
def poses(W): return [(s,[*p,*euler(*e)]) for s,p,e in POSE[W]]
def pressed(W,i,n):
    """bread number i of a plate, giving way where it leans on metal. returns the loaf in its own space, and its pose"""
    s,q=poses(W)[i]; b=F2.bread(n,s[0],s[1]); M3=np.array(mathutils.Quaternion(q[3:]).to_matrix()); V=(b['P']@M3.T)*s[2]+q[:3]; b['P']=((F2.press(V,BOWL2[W],KAT,PLT)-q[:3])@M3)/s[2]; return b,(s,q)
def breads(W,mt,n):
    for i,(s,q) in enumerate(poses(W)):
        b=pressed(W,i,n)[0]; o=grid_obj(f'bread{i}',b['P'],grid_faces(n),mt['bread'],col=b['col'],rough=b['rough']); o.scale=(s[2],)*3; o.rotation_mode='QUATERNION'; o.location=q[:3]; o.rotation_quaternion=q[3:]
# onion: place, turn on the plate, size, step from slice to slice, lean. The slices touch the bread, they do not enter it. lemon: place, turn
SIDE={'b':dict(onion=((-.70,-.985,.03),.02,.27,.185,.69),lemon=((.07,-1.05,.03),-.20)),
      'p':dict(onion=((-.905,-.93,.03),-.38,.245,.170,.85),lemon=((.72,-.92,.03),.25))}
def side(W,mt): (at,yaw,R,dx,lean),l=SIDE[W]['onion'],SIDE[W]['lemon']; onions(at,mt,yaw,R=R,dx=dx,lean=lean); lemon(l[0],mt,l[1])
def bhature(mt,n=600): add_lathe('plate',PLT,mt['plate'],256); breads('b',mt,n); bowl_chole(BOWL2['b'],mt); side('b',mt)
def puri(mt,n=460): add_lathe('plate',PLT,mt['plate'],256); breads('p',mt,n); bowl_chole(BOWL2['p'],mt); side('p',mt)
PLTR=np.array(PLT)*[.93,1.]
def rice(mt,N=11000,n=900):
    add_lathe('plate',PLTR,mt['plate'],256); p,r,lev=F2.plate_chole(); g=F2.plate_gravy(n,p,r,lev); F=grid_faces(*g['P'].shape[:2]); F=F[g['inside'].ravel()[F].all(1)]; grid_obj('gravy',g['P'],F,mt['gravy'],col=g['col'],rough=g['rough']); chickpeas(p,r,lev,5,mt,np.zeros(3),40)
    pos,R,sc,soak,rnd=F2.rice_grains(N); G=F2.grain().reshape(-1,3); V=np.einsum('nij,kj->nki',R,G)*sc[:,None,None]+pos[:,None,:]; f=tube_faces(16,10); F=(f[None]+np.arange(N)[:,None,None]*len(G)).reshape(-1,4); grid_obj('rice',V.reshape(-1,3),F,mt['rice'],col=np.repeat(F2.rice_colour(rnd,soak)[:,None],len(G),1))
    from lay import Top,seat; tm=Top(V.reshape(-1,3))
    X,Y=np.meshgrid(np.linspace(-1.3,.2,200),np.linspace(-1.3,1.3,340)); Z=F2.rice_h(X,Y)-.009; f=grid_faces(340,200); f=f[(np.hypot(X,Y).ravel()[f]<1.24).all(1)]; grid_obj('ricebase',np.stack([X,Y,Z],-1),f,mt['rice'],col=np.tile(hexl('#fffaf0'),(X.size,1)))
    def top(x,y):
        h=float(F2.rice_h(x,y))
        for c,ra in zip(p,r):
            d=(x-c[0])**2+(y-c[1])**2
            if d<ra**2: h=max(h,c[2]+np.sqrt(ra**2-d))
        return max(h,.11 if x>F2.redge(y) else 0)
    for k,(x,y,s,m_) in enumerate(((-.50,.34,.125,3),(.50,.30,.135,3),(-.70,-.36,.085,2),(-.22,-.02,.075,1),(-.86,.16,.070,1),(-.30,.78,.080,2),(.62,-.46,.085,2),(.18,-.66,.070,1),(-.50,-.70,.065,1))):
        C=F2.coriander(20+k,s,m_); T,o=(np.eye(3),np.array([x,y,top(x,y)-.006])) if x>F2.redge(y) else seat([P for P,_ in C],x,y,s,lambda a,b:float(F2.rice_h(a,b)),tm)
        for P,c in C: grid_obj('leaf',P@T.T+o,polar_faces(*P.shape[:2]),mt['leaf'],col=c)
def sheet(mt,kind='bhatura',n=400,seeds=(2,3,4,6,7,8,9,10)):
    k=1. if kind=='bhatura' else .55
    for i,s in enumerate(seeds): b=F2.bread(n,kind,s); o=grid_obj(f'bread{i}',b['P'],grid_faces(n),mt['bread'],col=b['col'],rough=b['rough']); o.location=((i%4-1.5)*2.3*k,(.5-i//4)*2.5*k,.45*k); o.rotation_euler=(.38,0,.3)
def sheetp(mt): sheet(mt,'puri',340)
def sky(top,bottom,k): world(top,bottom,k)
def lit(az=-52,el=36,sun_=3.1,amb=.50,fill=.62,ang=4.5,kc='#ffe9cb',zen='#e9edf4',hor='#fff4e6'):
    a,e=math.radians(az),math.radians(el); d=np.array([math.sin(a)*math.cos(e),math.cos(a)*math.cos(e),math.sin(e)]); world(hexl(zen),hexl(hor),amb); sun(d,sun_,hexl(kc),ang); sun((-.35*np.sign(d[0]+1e-6),-1,.75),fill,hexl('#fff3e4'),110)
def ground2(col=('#f4ebde','#faf4ea')):
    m=M('counter'); tc=m.node('ShaderNodeTexCoord'); n=m.node('ShaderNodeTexNoise',inp={'Vector':tc.outputs['Object'],'Scale':1.3,'Detail':5}); cr=m.node('ShaderNodeValToRGB',inp={'Fac':n.outputs[0]}); e=cr.color_ramp.elements; e[0].position=.3; e[1].position=.75; e[0].color=(*hexl(col[0]),1); e[1].color=(*hexl(col[1]),1); m.set(Base_Color=cr.outputs[0],Roughness=.62,Specular_IOR_Level=.35); o=mesh('g',[(-30,-30,0),(30,-30,0),(30,30,0),(-30,30,0)],[(0,1,2,3)],smooth=False); o.data.materials.append(m.m); return o
if __name__=='__main__':
    import time; t=time.time(); w,out=sys.argv[1],sys.argv[2]; W=int(sys.argv[3]); SPP=int(sys.argv[4]); view=sys.argv[5] if len(sys.argv)>5 else 'hero'
    reset(W,W*2//3,SPP,0); c=bpy.context.scene.cycles; c.max_bounces=32; c.diffuse_bounces=18; c.glossy_bounces=6; c.transmission_bounces=8; mt=mats2(); ground2(); lit(**({'r':dict(az=58,el=46)}.get(w,{}))); {'b':bhature,'p':puri,'r':rice,'s':sheet,'q':sheetp}[w](mt); az,el,d,at,L=dict(hero=(-4,24,11,(0,0,.38),80),near=(6,38,6.0,(.25,-.45,.25),80),nearr=(4,40,5.2,(-.02,-.25,.12),80),nearp=(-2,34,6.0,(-.05,-.35,.30),80),top=(0,58,10,(0,0,.1),80),wide=(0,34,21,(0,-.1,.3),80),widep=(0,34,11.6,(0,-.05,.2),80))[view]; a,e=math.radians(az),math.radians(el); cam(np.array(at)+d*np.array([math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)]),at,L)
    if False: pass
    print(w,'built',round(time.time()-t,1),flush=True); render(out); print(w,'done',round(time.time()-t,1),flush=True)
