"""Blender side of the second street model: materials, instances, look-dev render.   usage: city_bl.py hour out view [w h spp]"""
import sys,os; ARG=sys.argv[1:]; sys.argv=['x']
from kit import *
import city as C
Z0=C.SLAB                                                                  # the model stands on the counter: its roads are this high
def geo_obj(name,g,mat,z=0.):
    P,N,Co,U,K,F=g.arrays(); o=mesh(name,P,F,{'col':Co},smooth=False); o.data.materials.append(mat); o.location=(0,0,z); return o,(P,N,Co,U,K,F)
def leaf2(name='leaf2'):
    m=M(name); m.set(Base_Color=m.attr('col'),Roughness=.42,Specular_IOR_Level=.35,Transmission_Weight=.0); b=m.b; b.inputs['Subsurface Weight'].default_value=.0
    t=m.node('ShaderNodeBsdfTranslucent',inp={'Color':m.attr('col')}); mx=m.nt.nodes.new('ShaderNodeMixShader'); mx.inputs[0].default_value=.34; out=[n for n in m.nt.nodes if n.type=='OUTPUT_MATERIAL'][0]; m.nt.links.new(b.outputs[0],mx.inputs[1]); m.nt.links.new(t.outputs[0],mx.inputs[2]); m.nt.links.new(mx.outputs[0],out.inputs[0]); return m
def build(z=Z0,trees=True,folk=True):
    m=M('cityplaster'); m.set(Base_Color=m.attr('col'),Roughness=.72,Specular_IOR_Level=.26); obs={}
    for n,g in(('blocks',C.B_),('struct',C.S_),('market',C.M_),('land',C.G_)): obs[n]=geo_obj(n,g,m.m,z)
    V,N=C.rim(); o=mesh('rim',V,tube_faces(*V.shape[:2])); o.data.materials.append(lime('rimm').m); o.location=(0,0,z); outward(o,lambda c:c*[1,1,0]); obs['rim']=(o,(V.reshape(-1,3),N.reshape(-1,3),None,None,None,tube_faces(*V.shape[:2])))
    if folk:
        P,f=C.person(); k=P.shape[0]*P.shape[1]; q=np.array([[c,s] for c,s in((math.cos(a[3]),math.sin(a[3])) for a in C.folk)]); P=P.reshape(-1,3); V=np.stack([P[:,0]*q[:,:1]-P[:,1]*q[:,1:],P[:,0]*q[:,1:]+P[:,1]*q[:,:1],np.broadcast_to(P[:,2],(len(q),k))],-1)+np.array([a[:3] for a in C.folk])[:,None]; F=(f[None]+np.arange(len(q))[:,None,None]*k).reshape(-1,4); o=mesh('folk',V.reshape(-1,3),F); o.data.materials.append(lime('folkm','#fbf5ec').m); o.location=(0,0,z); outward(o,lambda c:c-np.repeat(V.mean(1),len(f),0)); obs['folk']=(o,(V.reshape(-1,3),get_mesh(o)[1],None,None,None,F))
    if trees:
        lf=leaf2(); kinds=[]
        for k in range(4): V,Co,F=C.tree(k,37,5); o=mesh(f'tree{k}',V,F,{'col':Co}); o.data.materials.append(lf.m); o.location=(0,0,-50); kinds.append(o)
        obs['trees']=[]
        for i,(x,y,s) in enumerate(C.trees): o=bpy.data.objects.new(f't{i}',kinds[i%4].data); o.location=(x,y,z+C.KERB); o.scale=(s,)*3; o.rotation_euler=(0,0,(i*2.399)%6.283); bpy.context.collection.objects.link(o); obs['trees'].append(o)
    return obs
VIEW={'find':dict(at=(.35,.05,.12+Z0),az=-84,el=30,dist=6.4,size=(4.4,2.3),f=dict(w=.78,h=.7,x=.12,y=.27)),'near':dict(at=(-.1,.05,.10+Z0),az=-80,el=26,dist=2.6,size=(1.7,1.0),f=dict(w=.9,h=.9,x=0,y=0)),
      'plate':dict(at=(0,0,0),az=-50,el=40,dist=24,size=(14.4,9.5),f=dict(w=.86,h=.86,x=.04,y=.02)),'trees':dict(at=(1.2,2.2,.12+Z0),az=-70,el=26,dist=2.6,size=(1.7,1.0),f=dict(w=.9,h=.9,x=0,y=0)),'end':dict(at=(1.2,.5,.62+Z0),az=-70,el=6.5,dist=6.2,size=(4.6,2.6),f=dict(w=.8,h=.62,x=0,y=-.44))}
if __name__=='__main__':
    import time; t=time.time(); h=float(ARG[0]); w,hh,spp=[int(x) for x in ARG[3:6]] if len(ARG)>3 else (960,600,40); reset(w,hh,spp); bounces(4); mt=mats3(); ground3(mt); rig(h); build(); v=VIEW[ARG[2]]; sitecam(v['at'],v['az'],v['el'],v['dist'],v['size'],v['f'],w/hh); bpy.context.scene.cycles.use_denoising=True
    fl=mesh('flat',[(400,400,0),(402,400,0),(402,402,0),(400,402,0)],[(0,1,2,3)],None,[(0,0),(1,0),(1,1),(0,1)],smooth=False); fl.data.materials.append(mt['stone'].m); gf=mesh('gflat',[(340,340,-.0005),(460,340,-.0005),(460,460,-.0005),(340,460,-.0005)],[(0,1,2,3)],smooth=False); gf.data.materials.append(mt['stone'].m); L=bake_tex(fl,16,16,200,'L').mean((0,1)); print('built',round(time.time()-t,1),'open light',L.round(3)); s=bpy.context.scene
    s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_depth='16'; s.render.filepath=OUT+ARG[1]+'.exr'; bpy.ops.render.render(write_still=True); grade(OUT+ARG[1]+'.exr',1.0,L); print('done',round(time.time()-t,1))
