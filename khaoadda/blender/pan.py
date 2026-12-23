"""6 AM: a bhatura coming up in a black iron kadhai. Loaf at 0,0; oil surface at z=0; counter at z=ZC"""
from bakelib import *
# YAW turns the loaf so that the crust patch used by the match cut faces the camera
ZC=-1.30; KC=(0.,-.9); KR=3.9; OILR=3.40; LS=1.32; LZ=1.10; SOFT=.24; YAW=math.radians(95); LP=(0,0,-.07)
KAD=smooth_profile([(.0001,-.86),(1.0,-.84),(1.9,-.72),(2.7,-.44),(3.2,-.14),(3.55,.20),(3.80,.50),(3.86,.575),(3.92,.600),(3.99,.585),(4.00,.545),(3.95,.500),(3.70,.20),(3.32,-.20),(2.8,-.56),(1.95,-.86),(1.0,-.965),(.0001,-.98)],190)
STD=smooth_profile([(2.30,-1.30),(2.30,-1.0),(2.32,-.70),(2.36,-.67),(2.44,-.67),(2.48,-.70),(2.50,-1.0),(2.52,-1.30)],40)
def iron(name='iron'):
    m=M(name); tc=m.node('ShaderNodeTexCoord'); n=m.node('ShaderNodeTexNoise',inp={'Vector':tc.outputs['Object'],'Scale':1.6,'Detail':6}); v=m.node('ShaderNodeTexVoronoi',feature='SMOOTH_F1',inp={'Vector':tc.outputs['Object'],'Scale':3.4})
    sx=m.node('ShaderNodeSeparateXYZ',inp={'Vector':tc.outputs['Object']}); z=m.node('ShaderNodeMapRange',inp={'Value':sx.outputs[2],'From Min':.02,'From Max':.34})
    cr=m.node('ShaderNodeValToRGB',inp={'Fac':n.outputs[0]}); e=cr.color_ramp.elements; e[0].position=.35; e[1].position=.7; e[0].color=(*hexl('#2a211c'),1); e[1].color=(*hexl('#4a3a30'),1)
    mx=m.node('ShaderNodeMix',data_type='RGBA',inp={0:z.outputs[0]}); mx.inputs[6].default_value=(*hexl('#6b3d1a'),1); m.nt.links.new(cr.outputs[0],mx.inputs[7])                       # seasoned amber band just above the oil
    r=m.node('ShaderNodeMapRange',inp={'Value':n.outputs[0],'To Min':.28,'To Max':.50}); m.set(Base_Color=mx.outputs[2],Metallic=1.,Roughness=r.outputs[0]); b=m.node('ShaderNodeBump',inp={'Strength':.20,'Distance':.03,'Height':v.outputs[0]}); m.nt.links.new(b.outputs[0],m.b.inputs['Normal']); return m
def handle(a,mat,name,rows=41,cols=15,r0=.085,weld=.045,foot=(.12,.07,.035,.010,-.055)):
    """forged loop at angle a. It leaves the wall level, rises to its middle, and both feet follow the round of the pan into the iron, a little stouter where they are welded on"""
    f=np.linspace(-1,1,rows)*np.pi/2; u=np.cos(f); P=np.stack([KR+.02+u*.72,np.sin(f)*.92,.38+.36*np.maximum(u,0)**1.5],1)
    k=int(np.argmax(KAD[:,0])); out=KAD[k:][::-1]; wall=lambda z:np.interp(z,out[:,1],out[:,0]); x_=lambda y,z,g:np.sqrt((wall(z)+g)**2-y**2); n=len(foot); ends=np.array([[x_(.92,.38,g),1,.38] for g in foot])
    P=np.concatenate([(ends*[1,-.92,1])[::-1],P,ends*[1,.92,1]]); T=np.gradient(P,axis=0); T[:n+1]=(1,0,0); T[-n-1:]=(-1,0,0); T/=np.linalg.norm(T,axis=1,keepdims=True); B1=np.cross(T,[0,0,1.]); B1/=np.linalg.norm(B1,axis=1,keepdims=True); B2=np.cross(B1,T)
    gap=np.r_[np.array(foot)[::-1],np.full(rows,9.),foot]; rad=r0+weld*np.exp(-(np.maximum(gap,0)/.055)**2); ph=np.linspace(0,2*np.pi,cols); G=P[:,None]+rad[:,None,None]*(np.cos(ph)[None,:,None]*B1[:,None]+np.sin(ph)[None,:,None]*B2[:,None])
    for q in [*range(n),*range(n+rows,2*n+rows)]: w=np.clip(1-gap[q]/.16,0,1); w=w*w*(3-2*w); G[q,:,0]+=(x_(G[q,:,1],G[q,:,2],gap[q])-G[q,:,0])*w
    c,s=math.cos(a),math.sin(a); G=np.stack([G[...,0]*c-G[...,1]*s,G[...,0]*s+G[...,1]*c,G[...,2]],-1); return G,tube_faces(*G.shape[:2])
HCAM=((1.6,-9.6,8.4),(.1,-.7,-.1))
def build(n=769,web=False):
    mt=mats(); ir=iron(); o={}
    b=bread(n,'bhatura',5,SOFT); Rz=np.array([[math.cos(YAW),-math.sin(YAW),0],[math.sin(YAW),math.cos(YAW),0],[0,0,1]]); b['P']=b['P']@Rz.T; b['N']=b['N']@Rz.T; o['loaf']=mesh('loaf',b['P'],grid_faces(n),{'col':b['col'],'rough':b['rough']},octa_uv(n)); o['loaf'].data.materials.append(mt['bread'].m); o['loaf'].scale=(LS,LS,LS*LZ); o['loaf'].location=LP; o['b']=b
    k=add_lathe('kadhai',KAD,ir,257); k.data.flip_normals(); k.location=(*KC,0); o['kadhai']=k
    s=add_lathe('stand',STD,ir,97); s.location=(*KC,0); o['stand']=s
    o['handles']=[]
    for i,a in enumerate((math.radians(14),math.radians(194))): G,F=handle(a,ir,'h'); q=mesh(f'handle{i}',G,F); q.data.materials.append(ir.m); q.location=(*KC,0); o['handles'].append((q,G,F))
    # the oil: for the bake a dense amber body, so it catches the loaf's shadow and throws gold back up
    g=np.linspace(-1,1,161); u,v=np.meshgrid(g,g); mm=np.maximum(abs(u),abs(v)); l=np.hypot(u,v)+1e-9; X,Y=u*mm/l*OILR,v*mm/l*OILR; m=M('oil'); m.set(Base_Color=tuple(hexl('#b8691c')),Roughness=.08,Specular_IOR_Level=.5,Coat_Weight=.0); q=mesh('oil',np.stack([X,Y,X*0],-1),grid_faces(161),None,np.stack([X/OILR*.5+.5,Y/OILR*.5+.5],-1)); q.data.materials.append(m.m); q.location=(*KC,0); o['oil']=q
    return o
def flame():
    for k in range(6): a=k*math.pi/3; area((KC[0]+1.7*math.cos(a),KC[1]+1.7*math.sin(a),ZC+.16),(KC[0]+3.4*math.cos(a),KC[1]+3.4*math.sin(a),ZC+.02),.5,5.,hexl('#ff9a3c'),.2)
if __name__=='__main__':
    t=time.time(); h=float(sys.argv[1]); out=sys.argv[2]; w=sys.argv[3]
    reset(640,360,16); o=build(560); c=counter(60); c.location.z=ZC; rig(h); flame()
    if w=='hero': cam((0,-3.95,.34),(0,0,.62),22)
    else: cam(*HCAM,42)
    render(out); print('done',round(time.time()-t,1))
