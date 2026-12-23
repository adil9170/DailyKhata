"""cut-outs for the menu sheet and the 404 page, from the final models: transparent film, real shadow, the site's own light and tone.
cut.py b|p|r|e  width samples   -> out/cut3_<w>.exr"""
import time,sys; t=time.time()
from counter import *
import dishes; dishes.STAIN=np.array([1.238,.484,.027])                                 # the same golden orange as in the site's materials
from lay import tidy; heap=F2.rice_grains
def clean(N): pos,R,sc,*rest=heap(N); pos,R,out=tidy(F2.grain(),R,sc,pos,PLT); pos[out]=(-.55,-.1,.12); return (pos,R,sc,*rest)      # left out = hidden inside the heap
F2.rice_grains=clean
w,W,spp=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); H=9.6
reset(W,W*3//4,spp); bounces(14 if w=='r' else 6); bpy.context.scene.render.film_transparent=True; mt=mats3(); g=ground3(mt); g.is_shadow_catcher=True; rig(H); sun((-.25,-1.,1.05),.95 if w=='r' else .5,hexl('#fff0dc'),70)      # and the open front of a stall: the side that faces you is never dull
def empty():
    add_lathe('plate',PLT,mt['plate'],256); lemon((.52,-.50,.03),mt,.35)
    for P,c in F2.coriander(20,.17,2): grid_obj('leaf',P+[-.42,-.05,.040],polar_faces(*P.shape[:2]),mt['leaf'],col=c)
def riced(): import spoon; rice(mt,11000,900); spoon.laid(mt,(((1.2,9.,7.5),(5.,3.),'#241008'),((-3.4,6.,6.),(2.6,6.),'#30140a')))
{'b':lambda:bhature(mt,600),'p':lambda:puri(mt,460),'r':riced,'e':empty}[w]()
def tint(prefix,k):
    for o in bpy.context.scene.objects:
        if o.type=='MESH' and o.name.startswith(prefix) and 'col' in o.data.attributes:
            a=o.data.attributes['col'].data; v=np.empty(len(a)*4,np.float32); a.foreach_get('color',v); v=v.reshape(-1,4); v[:,:3]=np.clip(v[:,:3]*k,0,1); a.foreach_set('color',v.ravel())
tint('gravy',np.array([1.05,1.16,.74])); tint('on',np.array([1.05,.93,.97]))
az,el,dist=math.radians(-5),math.radians(37),14.; o=np.array([math.sin(az)*math.cos(el),-math.cos(az)*math.cos(el),math.sin(el)]); at=np.array([.05,.02,{'b':.34,'p':.32,'r':.12,'e':.06}[w]])
span=3.98; cam(at+o*dist,at,36*dist/span)
L=np.array([1.238,1.127,1.020])                                                      # what an open counter receives at this hour (bake_set.py prints it)
s=bpy.context.scene; s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_mode='RGBA'; s.render.image_settings.color_depth='16'
print(w,'built',round(time.time()-t,1),flush=True); render('cut3_'+w); print(w,'total',round(time.time()-t,1),flush=True)
