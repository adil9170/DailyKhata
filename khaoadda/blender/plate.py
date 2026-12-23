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
def mats():
    return dict(gravy=wet('gravy',sss=.12,scale=.03,coat=.55,cr=.05,ra='rough'),chana=wet('chana',sss=.28,scale=.035,rough=.24,coat=.65,cr=.09),leaf=leaf_mat(),
        onion=wet('onion',sss=.45,rad=(1,.8,.85),scale=.05,rough=.22,coat=.45,cr=.10),lemon=wet('lemon',sss=.5,rad=(1,.75,.25),scale=.05,rough=.20,coat=.6,cr=.07),steel=steel(),bronze=bronze(),bread=bread_mat(),rice=wet('rice',sss=.35,rad=(1,.9,.7),scale=.03,rough=.42,coat=.12,cr=.25))

PURI=[((-.90,.36,.215),(.10,.10,.2),1),((-.06,.86,.24),(.16,.0,1.7),2),((.86,.56,.22),(.08,-.12,2.9),3),((-.62,-.36,.44),(.34,-.18,4.1),2),((1.02,-.30,.42),(.30,.26,5.2),1)]
