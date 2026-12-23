"""the layer closest to the lens, second build, lit like the rest of the counter.
near.py jug|leaf  width samples   ->  out/cut2_jug.exr, out/cut2_leaf.exr"""
import sys,time,os; t0=time.time(); w,W_,spp=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); sys.argv=['x']
from counter import *
def tube(P,r,n=36):
    P=np.asarray(P,float); T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); u=np.array([0,1.,0]); V=[]
    for p,tt,rr in zip(P,T,np.broadcast_to(r,(len(P),2))): a=np.cross(tt,u); a/=np.linalg.norm(a); b=np.cross(a,tt); q=np.linspace(0,2*np.pi,n); V.append(p+np.cos(q)[:,None]*a*rr[0]+np.sin(q)[:,None]*b*rr[1])
    return np.array(V)
def bez(a,b,c,d,n=48): s=np.linspace(0,1,n)[:,None]; a,b,c,d=map(lambda v:np.asarray(v,float),(a,b,c,d)); return (1-s)**3*a+3*(1-s)**2*s*b+3*(1-s)*s**2*c+s**3*d
def jug(loc,yaw,mt,H):
    k=H/1.72; put=lambda o:(o.data.materials.append(mt.m),setattr(o,'location',loc),setattr(o,'rotation_euler',(0,0,yaw)))
    pr=smooth_profile([(.0001,.012),(.30,.012),(.375,.03),(.42,.09),(.475,.25),(.515,.46),(.520,.66),(.487,.90),(.425,1.13),(.383,1.32),(.372,1.45),(.392,1.57),(.432,1.675),(.446,1.70),(.452,1.695),(.447,1.68),(.408,1.575),(.388,1.45),(.399,1.32),(.441,1.13),(.503,.90),(.536,.66),(.531,.46),(.491,.25),(.436,.085),(.40,.015),(.385,.0),(.0001,.0)],260)[::-1]
    P=lathe(pr,260); th=np.arctan2(P[...,1],P[...,0]); up=np.clip((P[...,2]-1.36)/.34,0,1)**2; lip=np.exp(-(th/.42)**2)*up; P[...,0]+=lip*.17; P[...,2]+=lip*.035*(up**2); P*=k
    put(mesh('jug',P,tube_faces(260,len(pr)),smooth=True))
    h=np.vstack([bez((-.40,0,1.55),(-.74,0,1.66),(-.93,0,1.40),(-.90,0,1.05)),bez((-.90,0,1.05),(-.87,0,.78),(-.68,0,.60),(-.50,0,.52))[1:]])*k; put(mesh('handle',tube(h,(.030*k,.062*k)),tube_faces(len(h),36)))
TUMBLER=smooth_profile([(.0001,.0),(.22,.0),(.285,.008),(.300,.030),(.318,.30),(.345,.80),(.372,1.120),(.384,1.142),(.394,1.136),(.392,1.118),(.364,.80),(.336,.30),(.318,.02),(.300,-.012),(.22,-.02),(.0001,-.02)],110)
def seen_in_steel(o): o.visible_camera=False; o.visible_shadow=False; o.visible_diffuse=False
if w=='jug':
    reset(W_,W_*9//10,spp,exposure=0); bounces(8); bpy.context.scene.render.film_transparent=True; mt=mats3(); g=ground3(mt); g.is_shadow_catcher=True; ledge(mt); rig(9.7)
    for n in ('ledge','ledgeback'): seen_in_steel(bpy.data.objects[n])
    m=M('crust'); m.set(Base_Color=tuple(hexl('#dca04a')),Roughness=.5)                       # what stands behind the camera's back is only seen in the steel: two plates of bread
    for x in (0.,7.5):
        q=add_lathe('pl',PLT,mt['plate'],120); q.location=(x,0,0); seen_in_steel(q)
        for dx,dy,r in ((-.45,.15,.78),(.62,.55,.66)):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=1,location=(x+dx,dy,.62)); s=bpy.context.object; s.scale=(r,r*.9,r*.62); s.data.materials.append(m.m); bpy.ops.object.shade_smooth(); seen_in_steel(s)
    st=spun('steel_jug','#c3c0bd','#d6d3d0',.13,.0,.2,'#ebe8e4',40.,.05)
    # polished steel is only as good as what it mirrors. Seen from above it mirrors the table, so dark cloths lie on the table, out of the picture: they draw the long streaks that say 'steel'
    bk=M('cloth'); bk.set(Base_Color=(.020,.012,.008,1),Roughness=1.); J0=np.array([4.625,-3.62,0]); T0=J0+np.array([.90,-.34,0])
    def cloth(o,a,b,z=.012,r0=.45,r1=16.):
        '''a wedge of dark cloth, between two directions seen from o; 0 is towards the camera, minus is left'''
        q=np.radians(np.linspace(a,b,9)+13.); d=np.stack([np.sin(q),-np.cos(q)],1); v=np.concatenate([o[:2]+d*r0,o[:2]+d*r1]); f=mesh('cloth',np.c_[v,np.full(len(v),z)],[(k,k+1,k+10,k+9) for k in range(8)],smooth=False); f.data.materials.append(bk.m); seen_in_steel(f)
    for a,b in ((-114,-84),(-73,-67),(-38,-34),(64,71),(82,116)): cloth(J0,a,b)
    J=np.array([4.625,-3.62,0]); jug(J,math.radians(6),st,1.95); q=add_lathe('tum',TUMBLER,st,160); q.location=J+np.array([.90,-.34,.02])
    az,el=math.radians(13),math.radians(27); o=np.array([math.sin(az)*math.cos(el),-math.cos(az)*math.cos(el),math.sin(el)]); p=np.array([4.975,.45,.5])+o*9.4; at=J+np.array([.55,-.1,.72]); d=np.linalg.norm(at-p)
    c=cam(p,at,36*d/4.3); c.data.dof.use_dof=True; c.data.dof.focus_distance=9.4; c.data.dof.aperture_fstop=.36
else:
    reset(W_,W_//4,spp,exposure=0); bounces(6); bpy.context.scene.render.film_transparent=True; mt=mats2(); rig(12.5); el=math.radians(48); o=np.array([0,-math.cos(el),math.sin(el)]); R=np.array([1.,0,0])
    E=lambda a,x:mathutils.Matrix.Rotation(a,3,x)
    for k,(sd,r) in enumerate(((21,(.15,.25,.4)),(22,(-.45,.40,2.2)),(24,(.50,-.45,3.6)),(26,(.10,-.62,5.0)))):
        for P,c in F2.coriander(sd,.42,1):
            P=P-np.array([P[...,0].mean(),P[...,1].mean(),P[...,2].mean()]); q=grid_obj('leaf',P,polar_faces(*P.shape[:2]),mt['leaf'],col=c); q.location=R*(k-1.5)*.7; q.rotation_euler=(E(math.radians(42),'X')@E(r[0],'X')@E(r[1],'Y')@E(r[2],'Z')).to_euler()
    cam(o*12,(0,0,0),36*12/2.8)
s=bpy.context.scene; s.render.image_settings.file_format='OPEN_EXR'; s.render.image_settings.color_mode='RGBA'; print(w,'built',round(time.time()-t0,1),flush=True); render(os.environ.get('OUT','cut2_'+w)); print(w,'done',round(time.time()-t0,1),flush=True)
