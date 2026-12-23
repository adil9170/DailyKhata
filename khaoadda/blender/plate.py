"""the bronze plate and the steel bowl: their outlines, and the lathe that turns them"""
from bl import *
import mathutils
def steel(name='steel',col=(.74,.72,.69),rough=.20,scale=140):
    m=M(name); tc=m.node('ShaderNodeTexCoord'); mp=m.node('ShaderNodeMapping',inp={'Vector':tc.outputs['Object']}); mp.inputs['Scale'].default_value=(6,6,scale)
    n=m.node('ShaderNodeTexNoise',inp={'Vector':mp.outputs[0],'Scale':3.,'Detail':3}); r=m.node('ShaderNodeMapRange',inp={'Value':n.outputs[0],'To Min':rough-.06,'To Max':rough+.10})
    m.set(Base_Color=col,Metallic=1.,Roughness=r.outputs[0]); b=m.node('ShaderNodeBump',inp={'Strength':.06,'Distance':.002,'Height':n.outputs[0]}); m.nt.links.new(b.outputs[0],m.b.inputs['Normal']); return m
def bronze(name='bronze'):
    """hand-beaten bronze: shallow hammer facets, polished towards the lip"""
    m=M(name); tc=m.node('ShaderNodeTexCoord'); v=m.node('ShaderNodeTexVoronoi',feature='SMOOTH_F1',inp={'Vector':tc.outputs['Object'],'Scale':7.5}); n=m.node('ShaderNodeTexNoise',inp={'Vector':tc.outputs['Object'],'Scale':2.2,'Detail':5})
    sx=m.node('ShaderNodeSeparateXYZ',inp={'Vector':tc.outputs['Object']}); z=m.node('ShaderNodeMapRange',inp={'Value':sx.outputs[2],'From Min':.085,'From Max':.140})
    cr=m.node('ShaderNodeValToRGB',inp={'Fac':n.outputs[0]}); e=cr.color_ramp.elements; e[0].position=.36; e[1].position=.68; e[0].color=(*hexl('#46291a'),1); e[1].color=(*hexl('#6b412a'),1)
    mx=m.node('ShaderNodeMix',data_type='RGBA',inp={0:z.outputs[0]}); m.nt.links.new(cr.outputs[0],mx.inputs[6]); mx.inputs[7].default_value=(*hexl('#b98a5e'),1)
    r=m.node('ShaderNodeMapRange',inp={'Value':n.outputs[0],'To Min':.34,'To Max':.48}); m.set(Base_Color=mx.outputs[2],Metallic=1.,Roughness=r.outputs[0])
    b=m.node('ShaderNodeBump',inp={'Strength':.22,'Distance':.02,'Height':v.outputs[0]}); m.nt.links.new(b.outputs[0],m.b.inputs['Normal']); return m
def wet(name,col='col',sss=.2,rad=(1,.35,.12),scale=.04,rough=.16,coat=.6,cr=.08,ra=None):
    m=M(name); m.set(Base_Color=m.attr(col),Roughness=m.attr(ra,'Fac') if ra else rough,Subsurface_Weight=sss,Subsurface_Scale=scale,Coat_Weight=coat,Coat_Roughness=cr,Specular_IOR_Level=.5); m.b.inputs['Subsurface Radius'].default_value=rad; return m
def leaf_mat():
    m=wet('leaf',sss=.0,rough=.34,coat=.25,cr=.18); t=m.node('ShaderNodeBsdfTranslucent',inp={'Color':m.attr('col')}); mx=m.node('ShaderNodeMixShader',inp={0:.38}); m.nt.links.new(m.b.outputs[0],mx.inputs[1]); m.nt.links.new(t.outputs[0],mx.inputs[2]); m.nt.links.new(mx.outputs[0],m.out.inputs[0]); return m
KAT=smooth_profile([(.0001,.045),(.16,.046),(.30,.062),(.43,.125),(.525,.235),(.572,.345),(.582,.378),(.597,.388),(.609,.378),(.604,.362),(.590,.345),(.543,.225),(.446,.105),(.33,.034),(.285,.012),(.28,.0),(.2,.004),(.0001,.004)],150)
PLT=smooth_profile([(.0001,.030),(.6,.030),(1.05,.030),(1.20,.036),(1.31,.066),(1.40,.112),(1.455,.138),(1.485,.146),(1.505,.137),(1.500,.120),(1.43,.082),(1.32,.034),(1.20,.004),(1.1,.0),(.6,.0),(.0001,.0)],170)
def add_lathe(name,prof,mat,n=160):
    P=lathe(prof,n); o=mesh(name,P,tube_faces(n,len(prof))); o.data.materials.append(mat.m); return o
def add_chole(loc,mats,seed=3,count=128,R=.565,rim=.345,level=-.062,n=460,cn=56,leaves=5):
    p,r=pack(count,(.055,.067),R,.30,seed); g=gravy(n,R*.985,p,r,level,seed)
    o=mesh('gravy',g['P'],grid_faces(n),{'col':g['col'],'rough':g['rough']}); o.data.materials.append(mats['gravy'].m); o.location=(loc[0],loc[1],loc[2]+rim); obs=[o]
    kinds=[chickpea(cn,k) for k in range(7)]; mes=[]
    for k,c in enumerate(kinds):
        q=mesh(f'cp{k}',c['P'],grid_faces(cn),{'col':c['col']}); q.data.materials.append(mats['chana'].m); mes.append(q.data); bpy.data.objects.remove(q)
    rs=np.random.RandomState(seed+1)
    for i,(c,rad) in enumerate(zip(p,r)):
        if c[2]+rad<level-.004: continue
        q=link(bpy.data.objects.new(f'c{i}',mes[rs.randint(7)])); q.location=(loc[0]+c[0],loc[1]+c[1],loc[2]+rim+c[2]); q.scale=(rad,)*3; q.rotation_euler=rs.uniform(0,6.28,3); obs.append(q)
    for k in range(leaves):
        a=k*2.39996+.6; d=.055+.052*k if leaves>1 else 0; f=coriander(seed*10+k,size=.150-.012*k+.02*rs.uniform()); q=mesh(f'leaf{k}',f['P'],polar_faces(150,26),{'col':f['col']}); q.data.materials.append(mats['leaf'].m)
        x,y=d*np.cos(a)*.8,d*np.sin(a)*.8; hz=level+.05
        for c,rad in zip(p,r):
            dd=(x-c[0])**2+(y-c[1])**2
            if dd<rad**2: hz=max(hz,c[2]+np.sqrt(rad**2-dd))
        q.location=(loc[0]+x,loc[1]+y,loc[2]+rim+hz+.020+.012*k); q.rotation_euler=(rs.normal()*.32,rs.normal()*.32,a+rs.uniform(-.6,.6)); obs.append(q)
    return obs
def mats():
    return dict(gravy=wet('gravy',sss=.12,scale=.03,coat=.55,cr=.05,ra='rough'),chana=wet('chana',sss=.28,scale=.035,rough=.24,coat=.65,cr=.09),leaf=leaf_mat(),
        onion=wet('onion',sss=.45,rad=(1,.8,.85),scale=.05,rough=.22,coat=.45,cr=.10),lemon=wet('lemon',sss=.5,rad=(1,.75,.25),scale=.05,rough=.20,coat=.6,cr=.07),steel=steel(),bronze=bronze(),bread=bread_mat(),rice=wet('rice',sss=.35,rad=(1,.9,.7),scale=.03,rough=.42,coat=.12,cr=.25))
def add_onions(loc,mt,seed=1,rings=((.27,.0,.0,.035),(.205,.03,.01,.055),(.23,.30,.06,.07),(.165,.33,.03,.095),(.12,.02,.02,.075),(.19,.16,.17,.115))):
    for k,(R,x,y,z) in enumerate(rings):
        o=onion_ring(R,seed+k,h=.040); q=mesh(f'on{k}',o['P'],tube_faces(220,26),{'col':o['col']}); q.data.materials.append(mt['onion'].m); rs=np.random.RandomState(seed+k); q.location=(loc[0]+x,loc[1]+y,loc[2]+z); q.rotation_euler=(rs.normal()*.13,rs.normal()*.13+(.10 if z>.06 else 0),rs.uniform(6))
def add_lemon(loc,rot,mt,seed=2):
    e=link(bpy.data.objects.new('lem',None)); e.location=loc; e.rotation_euler=rot
    for k,p in enumerate(lemon_wedge(seed=seed)):
        n,m=p['P'].shape[:2]; q=mesh(f'lm{k}',p['P'],tube_faces(n,m),{'col':p['col']}); q.data.materials.append(mt['lemon'].m); q.parent=e
def studio(key=170,fill=22,amb=.6,wallz=3.2):
    world(hexl('#fff0de'),hexl('#d8b08a'),amb)
    pl=plaster(); tab=mesh('table',[(-14,-14,0),(14,-14,0),(14,6,0),(-14,6,0)],[(0,1,2,3)],smooth=False); tab.data.materials.append(pl.m)
    area((-3.6,3.4,3.9),(0,0,.2),2.4,key,hexl('#fff2df')); area((3.8,-2.6,2.4),(0,0,.3),2.6,fill,hexl('#ffdcb6'))

def set_bhature(mt,n=760):
    add_lathe('plate',PLT,mt['bronze'],200)
    b1,_=add_bread('bh1',n,'bhatura',1,mt['bread']); b1.scale=(.90,)*3; b1.location=(-.60,.26,.19); b1.rotation_euler=(.10,-.05,.35)
    b2,_=add_bread('bh2',n,'bhatura',5,mt['bread']); b2.scale=(.86,)*3; b2.location=(.52,.80,.36); b2.rotation_euler=(.20,-.22,1.9)
    k=add_lathe('kat',KAT,mt['steel'],180); k.location=(.66,-.55,.03); add_chole((.66,-.55,.03),mt)
    add_onions((-.42,-.92,.035),mt); add_lemon((.10,-1.12,.055),(math.radians(118),.0,.35),mt)
PURI=[((-.90,.36,.215),(.10,.10,.2),1),((-.06,.86,.24),(.16,.0,1.7),2),((.86,.56,.22),(.08,-.12,2.9),3),((-.62,-.36,.44),(.34,-.18,4.1),2),((1.02,-.30,.42),(.30,.26,5.2),1)]
def set_puri(mt,n=620):
    add_lathe('plate',PLT,mt['bronze'],200)
    for i,(l,r,sd) in enumerate(PURI):
        o,_=add_bread(f'pu{i}',n,'puri',sd,mt['bread']); o.location=l; o.rotation_euler=r
    k=add_lathe('kat',KAT,mt['steel'],180); k.location=(.22,-.44,.03); add_chole((.22,-.44,.03),mt)
    add_onions((-.55,-1.02,.035),mt); add_lemon((.02,-1.20,.055),(math.radians(118),.0,.25),mt)
def set_rice(mt,N=5600,seed=5):
    add_lathe('plate',PLT,mt['bronze'],200)
    pos,rot,sc,soak,rnd=rice_scatter(N,seed); G=rice_grain(); g=G.reshape(-1,3); V=np.einsum('nij,kj->nki',rot,g)*sc[:,None,None]+pos[:,None,:]
    f=tube_faces(14,9); F=(f[None]+np.arange(N)[:,None,None]*len(g)).reshape(-1,4)
    c=ramp(rnd,[(0,'#f1e8d2'),(.5,'#faf5e8'),(1,'#fffcf4')]); c=mix(c,hexl('#c26a22')[None],(soak*.85)[:,None]); C=np.repeat(c[:,None,:],len(g),1)
    o=mesh('rice',V.reshape(-1,3),F,{'col':C}); o.data.materials.append(mt['rice'].m)
    a=np.linspace(-1.3,.2,220); b=np.linspace(-1.3,1.3,360); X,Y=np.meshgrid(a,b); Z=rice_h(X,Y)-.022; bf=grid_faces(360,220); bf=bf[(np.hypot(X,Y).ravel()[bf]<1.24).all(1)]; o2=mesh('ricebase',np.stack([X,Y,Z],-1),bf,{'col':np.tile(hexl('#efe4cc'),(X.size,1))}); o2.data.materials.append(mt['rice'].m)
    p,r=pack_plate(250); g=gravy(760,1.275,p,r,.118,6); P=g['P']; F=grid_faces(760); keep=(P.reshape(-1,3)[F][:,:,0]>rice_edge(P.reshape(-1,3)[F][:,:,1])-.16).all(1)
    o=mesh('gravy',P,F[keep],{'col':g['col'],'rough':g['rough']}); o.data.materials.append(mt['gravy'].m)
    mes=[]
    for k in range(7):
        c=chickpea(56,k); q=mesh(f'cp{k}',c['P'],grid_faces(56),{'col':c['col']}); q.data.materials.append(mt['chana'].m); mes.append(q.data); bpy.data.objects.remove(q)
    rs=np.random.RandomState(seed+1)
    for i,(c,rad) in enumerate(zip(p,r)): q=link(bpy.data.objects.new(f'c{i}',mes[rs.randint(7)])); q.location=c; q.scale=(rad,)*3; q.rotation_euler=rs.uniform(0,6.28,3)
    L=[(-.55,.25),(-.72,-.42),(-.25,.78),(-.98,.18),(.45,.42),(.62,-.28),(.28,-.72),(-.35,-.10)]
    for k,(x,y) in enumerate(L):
        f=coriander(40+k,size=.17-.04*(k%3)*.7); q=mesh(f'leaf{k}',f['P'],polar_faces(150,26),{'col':f['col']}); q.data.materials.append(mt['leaf'].m); h=float(rice_h(np.array([x]),np.array([y]))[0]) if x<rice_edge(y) else .1
        for c,rad in zip(p,r):
            dd=(x-c[0])**2+(y-c[1])**2
            if dd<rad**2: h=max(h,c[2]+np.sqrt(rad**2-dd))
        q.location=(x,y,h+.035); q.rotation_euler=(rs.normal()*.25,rs.normal()*.25,rs.uniform(6))
