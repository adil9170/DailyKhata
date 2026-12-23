"""settle bread on the plate with Bullet; record every frame for the site's drop animation"""
import time,json,sys; t=time.time()
from plate import *
import food as F2
import bmesh
def hull(o):
    bm=bmesh.new(); bm.from_mesh(o.data); r=bmesh.ops.convex_hull(bm,input=bm.verts); bmesh.ops.delete(bm,geom=[g for g in r['geom_interior'] if isinstance(g,bmesh.types.BMVert)],context='VERTS'); bm.to_mesh(o.data); bm.free()
def run(which):
    s=reset(64,64,1); s.gravity=(0,0,-98.1); s.render.fps=60                      # 1 unit = 10 cm
    bpy.ops.rigidbody.world_add(); w=s.rigidbody_world; w.substeps_per_frame=12; w.solver_iterations=30; w.point_cache.frame_end=260
    def rb(o,kind,shape,mass=.05,fr=.9,re=.05):
        bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.rigidbody.object_add(); r=o.rigid_body; r.type=kind; r.collision_shape=shape; r.mass=mass; r.friction=fr; r.restitution=re; r.use_margin=True; r.collision_margin=.004; r.linear_damping=.08; r.angular_damping=.35; o.select_set(False)
    def simple(prof,n=64):
        P=lathe(prof[::4],n); return mesh('l',P,tube_faces(n,len(prof[::4])))
    pl=simple(PLT); rb(pl,'PASSIVE','MESH')
    k=simple(KAT); k.location={'b':(.62,-.66,.03),'p':(.10,-.58,.03)}[which]; rb(k,'PASSIVE','MESH')
    g=mesh('gr',[(-9,-9,0),(9,-9,0),(9,9,0),(-9,9,0)],[(0,1,2,3)]); rb(g,'PASSIVE','BOX'); g.scale=(1,1,1)
    act=[]
    if which=='b': spec=[('bhatura',5,.80,(.52,.62,.75),(.10,-.05,1.9)),('bhatura',1,.83,(-.66,.18,1.75),(.02,-.10,.35))]
    else: spec=[('puri',2,1.,(-.10,.92,.8),(.1,0,1.7)),('puri',1,1.,(-.98,.42,1.5),(.0,.05,.2)),('puri',3,1.,(.90,.62,2.2),(.05,-.1,2.9)),('puri',2,1.,(-.80,-.40,3.0),(.1,-.1,4.1)),('puri',1,1.,(1.02,-.36,3.8),(.1,.1,5.2))]
    for i,(kd,sd,sc,l,r) in enumerate(spec):
        b=F2.bread(24,kd,sd); o=mesh(f'a{i}',b['P'],grid_faces(24)); hull(o); o.scale=(sc,)*3; o.location=l; o.rotation_euler=r; rb(o,'ACTIVE','CONVEX_HULL',.05,.85,.12 if which=='p' else .02); act.append(o)
    fr=[]
    for f in range(1,201):
        s.frame_set(f); fr.append([[*o.matrix_world.translation,*o.matrix_world.to_quaternion()] for o in act])
    json.dump(dict(spec=spec,frames=[[[round(x,5) for x in a] for a in q] for q in fr]),open(f'data/phys_{which}.json','w'))
    print(which,'done',round(time.time()-t,1)); 
    for a,b in zip(spec,fr[-1]): print('  ',a[0],a[1],[round(x,3) for x in b])
    m=max(np.abs(np.array(fr[-1])-np.array(fr[-25])).max() for _ in [0]); print('   residual motion',round(float(m),5),flush=True)
run(sys.argv[1])
