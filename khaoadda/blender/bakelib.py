"""bake Cycles light into textures / vertices on web-weight meshes, and write everything the site needs"""
import time, json, os, sys
from world import *
from oidnlm import denoise
import cv2
BK=B+os.environ.get('BKDIR','bake')+'/'; os.makedirs(BK,exist_ok=True)
T0=time.time()
def log(*a): print(f'[{time.time()-T0:6.1f}s]',*a,flush=True)
S=lambda:bpy.context.scene
def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
TS=float(os.environ.get('TS','1'))
def bake_tex(o,w,h,spp,kind='L',margin=6):
    w,h=int(w*TS),int(h*TS)
    img=bpy.data.images.new('bk',w,h,float_buffer=True,alpha=False); nodes=[]
    for m in {s.material for s in o.material_slots}:
        n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=img; m.node_tree.nodes.active=n; n.select=True; nodes.append((m.node_tree,n))
    select([o]); s=S(); s.cycles.samples=spp; s.cycles.use_denoising=False; s.cycles.use_adaptive_sampling=False
    if kind=='L': bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},margin=margin,target='IMAGE_TEXTURES')
    else: s.render.bake.view_from='ACTIVE_CAMERA'; bpy.ops.object.bake(type='COMBINED',margin=margin,target='IMAGE_TEXTURES'); s.render.bake.view_from='ABOVE_SURFACE'
    a=np.empty(w*h*4,np.float32); img.pixels.foreach_get(a); a=a.reshape(h,w,4)[...,:3].copy()
    for t,n in nodes: t.nodes.remove(n)
    bpy.data.images.remove(img); return denoise(np.nan_to_num(a))
def bake_vert(objs,spp,kind='L'):
    for o in objs:
        me=o.data; at=me.color_attributes.get('bake') or me.color_attributes.new('bake','FLOAT_COLOR','POINT'); me.color_attributes.active_color=at
    select(objs); s=S(); s.cycles.samples=spp; s.cycles.use_denoising=False; s.cycles.use_adaptive_sampling=False
    if kind=='L': bpy.ops.object.bake(type='DIFFUSE',pass_filter={'DIRECT','INDIRECT'},target='VERTEX_COLORS')
    else: s.render.bake.view_from='ACTIVE_CAMERA'; bpy.ops.object.bake(type='COMBINED',target='VERTEX_COLORS'); s.render.bake.view_from='ABOVE_SURFACE'
    r=[]
    for o in objs: at=o.data.color_attributes['bake']; a=np.empty(len(o.data.vertices)*4,np.float32); at.data.foreach_get('color',a); r.append(np.nan_to_num(a.reshape(-1,4)[:,:3].copy()))
    return r
def get_mesh(o):
    """evaluated triangles, vertices and smooth normals in object space"""
    me=o.data; me.calc_loop_triangles(); n=len(me.vertices); V=np.empty(n*3,np.float32); me.vertices.foreach_get('co',V); N=np.empty(n*3,np.float32); me.vertices.foreach_get('normal',N); T=np.empty(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('vertices',T); return V.reshape(-1,3),N.reshape(-1,3),T.reshape(-1,3)
def fix_holes(L,mask_dark=.06):
    """texels that sit inside another object, or on a fold, are black: grow the light over them so filtering never picks up dirt"""
    lum=L.mean(-1); med=cv2.blur(lum,(31,31)); bad=(lum<mask_dark*np.percentile(lum,70)).astype(np.uint8); n,lab,st,_=cv2.connectedComponentsWithStats(bad); small=np.isin(lab,[i for i in range(1,n) if st[i,4]<L.shape[0]*L.shape[1]*.004]).astype(np.uint8); small=cv2.dilate(small,np.ones((3,3),np.uint8))
    s=np.percentile(L,99.8); return cv2.inpaint((np.clip(L/s,0,1)**(1/2.2)*255).astype(np.uint8),small,3,cv2.INPAINT_TELEA).astype(np.float32)/255.
def save(name,**k): np.savez(BK+name+'.npz',**k)
