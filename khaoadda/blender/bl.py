"""Blender scene helpers"""
import os
import bpy, numpy as np, math, warnings, mathutils
warnings.filterwarnings('ignore')
from foodlib import *
VIEW='Khronos PBR Neutral'
OUT=os.path.dirname(os.path.abspath(__file__))+'/out/'
def reset(w=640,h=420,spp=48,exposure=0,look='Medium High Contrast'):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.render.threads_mode='FIXED' if os.environ.get('TH') else 'AUTO'; s.render.threads=int(os.environ.get('TH') or 1); c=s.cycles
    c.samples=spp; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.use_adaptive_sampling=True; c.adaptive_threshold=.02
    c.max_bounces=8; c.diffuse_bounces=4; c.glossy_bounces=4; c.transmission_bounces=6; c.caustics_reflective=False; c.caustics_refractive=False
    c.sample_clamp_indirect=6
    s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100
    s.view_settings.view_transform=VIEW; s.view_settings.exposure=exposure
    try: s.view_settings.look=look if VIEW=='AgX' else 'None'
    except Exception:
        try: s.view_settings.look='None'
        except Exception as e: print('look',e)
    s.world=bpy.data.worlds.new('w'); return s
def link(o): bpy.context.scene.collection.objects.link(o); return o
def mesh(name,V,F,cols=None,uv=None,smooth=True):
    V=np.asarray(V,np.float32).reshape(-1,3); F=np.asarray(F,np.int32); me=bpy.data.meshes.new(name); k=F.shape[1]
    me.vertices.add(len(V)); me.vertices.foreach_set('co',V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,k,dtype=np.int32))
    try: me.polygons.foreach_set('loop_total',np.full(len(F),k,np.int32))
    except Exception: pass
    if uv is not None:
        l=me.uv_layers.new(name='uv'); l.data.foreach_set('uv',np.asarray(uv,np.float32).reshape(-1,2)[F.ravel()].ravel())
    me.update(calc_edges=True)
    if smooth: me.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
    for n,a in (cols or {}).items():
        a=np.asarray(a,np.float32)
        if a.ndim>1 and a.shape[-1]==3:
            at=me.attributes.new(n,'FLOAT_COLOR','POINT'); at.data.foreach_set('color',np.concatenate([a.reshape(-1,3),np.ones((len(V),1),np.float32)],1).ravel())
        else: at=me.attributes.new(n,'FLOAT','POINT'); at.data.foreach_set('value',a.ravel())
    me.validate(); return link(bpy.data.objects.new(name,me))
class M:
    """tiny node-graph helper around Principled"""
    def __init__(s,name):
        s.m=bpy.data.materials.new(name); s.m.use_nodes=True; s.nt=s.m.node_tree; s.b=[n for n in s.nt.nodes if n.type=='BSDF_PRINCIPLED'][0]
        s.out=[n for n in s.nt.nodes if n.type=='OUTPUT_MATERIAL'][0]
    def set(s,**k):
        for a,v in k.items():
            i=s.b.inputs[a.replace('_',' ')]
            if hasattr(v,'is_output') : s.nt.links.new(v,i)
            else: i.default_value=(*v,1) if (hasattr(v,'__len__') and len(v)==3 and i.type=='RGBA') else v
        return s
    def node(s,t,**k):
        n=s.nt.nodes.new(t)
        for a,v in k.items():
            if a in ('inp',):
                for kk,vv in v.items():
                    i=n.inputs[kk]
                    if hasattr(vv,'is_output'): s.nt.links.new(vv,i)
                    else: i.default_value=vv
            else: setattr(n,a,v)
        return n
    def attr(s,name,out='Color'): return s.node('ShaderNodeAttribute',attribute_name=name).outputs[out]
    def bump(s,scale,strength,dist=.01,detail=4,coord='Object'):
        tc=s.node('ShaderNodeTexCoord'); n=s.node('ShaderNodeTexNoise',inp={'Vector':tc.outputs[coord],'Scale':scale,'Detail':detail}); 
        b=s.node('ShaderNodeBump',inp={'Strength':strength,'Distance':dist,'Height':n.outputs[0]}); s.nt.links.new(b.outputs[0],s.b.inputs['Normal']); return b
def cam(loc,at,lens=60,fstop=None,focus=None,shift=(0,0)):
    c=bpy.data.cameras.new('c'); o=link(bpy.data.objects.new('c',c)); o.location=loc; d=mathutils.Vector(at)-mathutils.Vector(loc); o.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    c.lens=lens; c.shift_x,c.shift_y=shift; c.clip_start=.01; c.clip_end=500
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.focus_distance=(mathutils.Vector(focus if focus is not None else at)-mathutils.Vector(loc)).length
    bpy.context.scene.camera=o; return o
def area(loc,at,size,power,color=(1,1,1),sy=None):
    l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size=size; l.size_y=sy or size; l.energy=power; l.color=color; o=link(bpy.data.objects.new('a',l)); o.location=loc
    o.rotation_euler=(mathutils.Vector(at)-mathutils.Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
def sun(direction,power,color=(1,1,1),angle=1.2):
    l=bpy.data.lights.new('s','SUN'); l.energy=power; l.color=color; l.angle=math.radians(angle); o=link(bpy.data.objects.new('s',l)); o.rotation_euler=mathutils.Vector(direction).to_track_quat('Z','Y').to_euler(); return o
def world(top,bottom,strength=1.):
    w=bpy.context.scene.world; w.use_nodes=True; nt=w.node_tree; nt.nodes.clear(); o=nt.nodes.new('ShaderNodeOutputWorld'); b=nt.nodes.new('ShaderNodeBackground'); r=nt.nodes.new('ShaderNodeValToRGB'); t=nt.nodes.new('ShaderNodeTexCoord'); s=nt.nodes.new('ShaderNodeSeparateXYZ'); m=nt.nodes.new('ShaderNodeMapRange')
    m.inputs[1].default_value=-.3; nt.links.new(t.outputs['Generated'],s.inputs[0]); nt.links.new(s.outputs[2],m.inputs[0]); nt.links.new(m.outputs[0],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs[0]); nt.links.new(b.outputs[0],o.inputs[0])
    r.color_ramp.elements[0].color=(*bottom,1); r.color_ramp.elements[1].color=(*top,1); b.inputs[1].default_value=strength
def render(name):
    s=bpy.context.scene; s.render.filepath=OUT+name; bpy.ops.render.render(write_still=True)
def octa_uv(n): g=np.linspace(0,1,n); u,v=np.meshgrid(g,g); return np.stack([u,v],-1)
def bread_mat(name='bread',sss=.22):
    m=M(name); col=m.attr('col'); r=m.attr('rough','Fac')
    m.set(Base_Color=col,Roughness=r,Subsurface_Weight=sss,Subsurface_Scale=.06,Specular_IOR_Level=.42,Coat_Weight=.13,Coat_Roughness=.30,Coat_IOR=1.46)
    m.b.inputs['Subsurface Radius'].default_value=(1.,.42,.14); return m
def add_bread(name,n,kind,seed,mat,soft=1.):
    b=bread(n,kind,seed,soft); o=mesh(name,b['P'],grid_faces(n),{'col':b['col'],'rough':b['rough']},octa_uv(n)); o.data.materials.append(mat.m); return o,b
def plaster(name='plaster',col='#e9d9c3',rough=.82):
    m=M(name); m.set(Base_Color=tuple(hexl(col)),Roughness=rough,Specular_IOR_Level=.25); m.bump(9,.16,.02,8); return m
