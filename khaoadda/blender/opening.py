"""6 AM, second build. A bhatura rises in a black iron kadhai; the low sun stands right behind it and shines through its thin, hollow skin"""
from counter import *
from pan import iron,handle,KAD,STD,ZC,KC,KR,OILR
SEED=9; LS=1.34; LZ=1.06; SOFT=.55; YAW=math.radians(0); LP=(0,0,-.09)
def skin():
    """fried skin: opaque where it is brown, glowing where it is thin"""
    m=M('skin'); col=m.attr('col'); m.set(Base_Color=col,Roughness=m.attr('rough','Fac'),Subsurface_Weight=.10,Subsurface_Scale=.03,Specular_IOR_Level=.5,Coat_Weight=.35,Coat_Roughness=.12); m.b.inputs['Subsurface Radius'].default_value=(1.,.5,.2)
    g=m.node('ShaderNodeGamma',inp={'Color':col}); g.inputs[1].default_value=1.35; t=m.node('ShaderNodeBsdfTranslucent',inp={'Color':g.outputs[0]}); mx=m.node('ShaderNodeMixShader',inp={0:.46}); m.nt.links.new(m.b.outputs[0],mx.inputs[1]); m.nt.links.new(t.outputs[0],mx.inputs[2]); m.nt.links.new(mx.outputs[0],m.out.inputs[0]); return m
def oil_mat():
    m=M('oil2'); m.set(Base_Color=tuple(hexl('#b8641a')),Roughness=.03,Specular_IOR_Level=.62); tc=m.node('ShaderNodeTexCoord'); n=m.node('ShaderNodeTexNoise',inp={'Vector':tc.outputs['Object'],'Scale':2.6,'Detail':3.}); b=m.node('ShaderNodeBump',inp={'Strength':.35,'Distance':.05,'Height':n.outputs[0]}); m.nt.links.new(b.outputs[0],m.b.inputs['Normal']); return m
def loaf(n=700,fresh=SOFT):
    b=F2.bread(n,'bhatura',SEED,fresh); c,s=math.cos(YAW),math.sin(YAW); R=np.array([[c,-s,0],[s,c,0],[0,0,1]]); b['P']=b['P']@R.T; b['N']=b['N']@R.T; return b
def build2(n=700):
    ir=iron(); k=add_lathe('kadhai',KAD,ir,257); k.location=(*KC,0); s=add_lathe('stand',STD,ir,97); s.location=(*KC,0)
    for i,a in enumerate((math.radians(14),math.radians(194))): G,F=handle(a,ir,'h'); q=mesh(f'handle{i}',G,F); q.data.materials.append(ir.m); q.location=(*KC,0)
    b=loaf(n); o=mesh('loaf',b['P'],grid_faces(n),{'col':b['col'],'rough':b['rough']}); o.data.materials.append(skin().m); o.scale=(LS,LS,LS*LZ); o.location=LP
    g=np.linspace(-1,1,201); u,v=np.meshgrid(g,g); mm=np.maximum(abs(u),abs(v)); l=np.hypot(u,v)+1e-9; X,Y=u*mm/l*OILR,v*mm/l*OILR; q=mesh('oil',np.stack([X,Y,X*0],-1),grid_faces(201)); q.data.materials.append(oil_mat().m); q.location=(*KC,0); return o,q
if __name__=='__main__':
    import time; t=time.time(); out,w,spp,h,view=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),float(sys.argv[4]),sys.argv[5]; reset(w,int(w/1.6),spp); bounces(12); mt=mats3(); build2(500); g=ground3(mt); g.location.z=ZC; rig(h,2.5)
    if view=='sun': c=sitecam((0,0,.60),0,-4.2,3.96,(2.95,2.2),dict(w=.42,h=.68,x=0,y=-.27),1.6); c.data.dof.use_dof=True; c.data.dof.aperture_fstop=1.1; c.data.dof.focus_distance=3.3
    elif view=='rise': sitecam((0,0,.60),1.5,8,4.2,(2.95,2.2),dict(w=.46,h=.76,x=.04,y=-.16),1.6)
    else: sitecam((.05,-.75,-.05),7,43,10.6,(7.9,6.6),dict(w=.55,h=1.0,x=.475,y=-.03),1.6)
    s=bpy.context.scene; s.render.image_settings.file_format='OPEN_EXR'; s.render.filepath=OUT+out+'.exr'; bpy.ops.render.render(write_still=True); D=day(h); L=np.array([.30,.17,.12]) if h<6.4 else None; grade(OUT+out+'.exr',.62 if h<6.4 else .85,L); print('done',round(time.time()-t,1))
