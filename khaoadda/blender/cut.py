"""cut-outs with real shadows on transparent film.  cut.py b|p|r|e|jug|leaf  width samples out   (e: the empty plate of the 404 page)"""
import time,sys; t=time.time()
from world import *
w,W,spp,out=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
def catcher(L=30):
    o=mesh('floor',[(-L,-L,0),(L,-L,0),(L,L,0),(-L,L,0)],[(0,1,2,3)],smooth=False); m=plaster('floor','#f1e4d0',.8); o.data.materials.append(m.m); o.is_shadow_catcher=True; return o
def tube(P,r,n=28):
    """round bar along a path"""
    P=np.asarray(P,float); T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True); u=np.array([0,1.,0]); V=[]
    for p,tt,rr in zip(P,T,np.broadcast_to(r,(len(P),2))):
        a=np.cross(tt,u); a/=np.linalg.norm(a); b=np.cross(a,tt); q=np.linspace(0,2*np.pi,n); V.append(p+np.cos(q)[:,None]*a*rr[0]+np.sin(q)[:,None]*b*rr[1])
    return np.array(V)
def bez(a,b,c,d,n=40): s=np.linspace(0,1,n)[:,None]; a,b,c,d=map(lambda v:np.asarray(v,float),(a,b,c,d)); return (1-s)**3*a+3*(1-s)**2*s*b+3*(1-s)*s**2*c+s**3*d
def jug(loc,yaw,mt,H=1.72):
    k=H/1.72
    pr=smooth_profile([(.0001,.012),(.30,.012),(.375,.03),(.42,.09),(.475,.25),(.515,.46),(.520,.66),(.487,.90),(.425,1.13),(.383,1.32),(.372,1.45),(.392,1.57),(.432,1.675),(.446,1.70),(.452,1.695),(.447,1.68),(.408,1.575),(.388,1.45),(.399,1.32),(.441,1.13),(.503,.90),(.536,.66),(.531,.46),(.491,.25),(.436,.085),(.40,.015),(.385,.0),(.0001,.0)],220)[::-1]
    P=lathe(pr,220); th=np.arctan2(P[...,1],P[...,0]); up=np.clip((P[...,2]-1.36)/.34,0,1)**2
    lip=np.exp(-(th/.42)**2)*up; r=np.hypot(P[...,0],P[...,1]); P[...,0]+=lip*.17; P[...,2]+=lip*.035*(up**2)
    P*=k; o=mesh('jug',P,tube_faces(220,len(pr)),smooth=True); o.data.materials.append(mt.m); o.location=loc; o.rotation_euler=(0,0,yaw)
    h=np.vstack([bez((-.40,0,1.55),(-.74,0,1.66),(-.93,0,1.40),(-.90,0,1.05)),bez((-.90,0,1.05),(-.87,0,.78),(-.68,0,.60),(-.50,0,.52))[1:]])*k
    q=mesh('handle',tube(h,(.030*k,.062*k)),tube_faces(len(h),28)); q.data.materials.append(mt.m); q.location=loc; q.rotation_euler=(0,0,yaw)
    wz=1.40*k; s=mesh('jw',lathe([(.0001,wz),(.372*k,wz)],90),tube_faces(90,2)); s.data.materials.append(water().m); s.location=loc
def water():
    m=M('water'); m.set(Base_Color=(.80,.86,.88),Roughness=.03,Metallic=.75); return m
def flag(at,yaw,w,h):
    m=M('flag'); m.set(Base_Color=(.030,.018,.012),Roughness=1.,Specular_IOR_Level=0.); o=mesh('flag',[(-w/2,0,0),(w/2,0,0),(w/2,0,h),(-w/2,0,h)],[(0,1,2,3)],smooth=False); o.data.materials.append(m.m); o.location=at; o.rotation_euler=(0,0,yaw); o.visible_camera=o.visible_diffuse=o.visible_shadow=o.visible_transmission=False; return o
def tumbler(loc,mt,H=1.06):
    k=H/1.06; pr=smooth_profile([(.0001,.05),(.24,.05),(.265,.07),(.30,.40),(.345,.85),(.362,1.035),(.372,1.055),(.380,1.040),(.372,.98),(.355,.85),(.310,.40),(.272,.02),(.255,.0),(.0001,.0)],150)*k
    o=mesh('tum',lathe(pr,160),tube_faces(160,150)); o.data.materials.append(mt.m); o.location=loc
    z=.86*k; s=mesh('water',lathe([(.0001,z),(.345*k,z)],90),tube_faces(90,2)); s.data.materials.append(water().m); s.location=loc
def rice(mt):
    """the plate of chole rice with the same last touches as on the site: rounded gravy edge, no bare patches"""
    from finish import gravy_lip,cover_rice; from rice_fit import rot as turn
    set_rice(mt,5200); bpy.data.objects.remove(bpy.data.objects['gravy']); p,r=pack_plate(250); g=gravy(760,1.275,p,r,.118,6,fine=.0004); Q,_=gravy_lip(g['P'],(p,r)); F=grid_faces(760); P=g['P'].reshape(-1,3)[F]; keep=(P[:,:,0]>rice_edge(P[:,:,1])-.13).all(1)
    o=mesh('gravy',Q,F[keep],{'col':g['col'],'rough':g['rough']}); o.data.materials.append(mt['gravy'].m)
    pos,R,sc,soak,rnd=rice_scatter(5200,5); q=[mathutils.Matrix(m.tolist()).to_quaternion() for m in R]; Z=dict(rice_pos=pos,rice_quat=np.array([[a.x,a.y,a.z,a.w] for a in q]),rice_scale=sc,rice_col=np.zeros((5200,3)))
    rp,rq,rs,rc,_=cover_rice(Z,[]); rp,rq,rs,rc=[a[5200:] for a in (rp,rq,rs,rc)]; G=rice_grain().reshape(-1,3); V=np.einsum('nij,kj->nki',turn(rq),G)*rs[:,None,None]+rp[:,None,:]; f=tube_faces(14,9); F=(f[None]+np.arange(len(rp))[:,None,None]*len(G)).reshape(-1,4)
    o=mesh('rice2',V.reshape(-1,3),F,{'col':np.repeat(rc[:,None,:],len(G),1)}); o.data.materials.append(mt['rice'].m)
def empty(mt):
    """the plate after lunch: the lemon and one leaf are left"""
    add_lathe('plate',PLT,mt['bronze'],220); garnish_lemon((.52,-.62,.03),.55,mt)
    f=coriander(44,size=.30); q=mesh('l',f['P'],polar_faces(150,26),{'col':f['col']}); q.data.materials.append(mt['leaf'].m); q.location=(-.34,-.12,.052); q.rotation_euler=(.10,-.06,2.3)
if w in 'bpre':
    reset(W,W*3//4,spp,exposure=0.10); bpy.context.scene.render.film_transparent=True; mt=mats(); catcher(); D=rig({'b':9.2,'p':9.6,'r':10.2,'e':9.0}[w])
    {'b':lambda:dish_bhature(mt,640),'p':lambda:dish_puri(mt,480),'r':lambda:rice(mt),'e':lambda:empty(mt)}[w]()
    az,el,dist=math.radians(-6),math.radians(36),11.; at=np.array([.24,-.10,{'b':.40,'p':.32,'r':.06,'e':.06}[w]]); o=np.array([math.sin(az)*math.cos(el),-math.cos(az)*math.cos(el),math.sin(el)])
    cam(at+o*dist,at,36*11/4.5)
elif w=='jug':
    reset(W,W*9//10,spp,exposure=0); bpy.context.scene.render.film_transparent=True; catcher(); rig(9.7); st=steel('jugsteel',col=(.76,.74,.71),rough=.17,scale=30)
    J=np.array([3.55,-3.62,0]); o_=np.array([math.sin(math.radians(13)),-math.cos(math.radians(13)),0]); jug(J,math.radians(-28),st,1.95); V=math.atan2(o_[0],-o_[1])
    for sg,ww in((-1,2.0),(1,1.5)):
        a=V+sg*math.radians(112); d=np.array([math.sin(a),-math.cos(a),0]); flag(J+d*3.4,a,ww,5.)
    a=V+math.radians(8); flag(J+np.array([math.sin(a),-math.cos(a),0])*4.6+np.array([0,0,.2]),a,.9,3.2)
    tumbler(J+np.array([.86,-.32,0]),st)
    az,el=math.radians(13),math.radians(27); o=np.array([math.sin(az)*math.cos(el),-math.cos(az)*math.cos(el),math.sin(el)]); p=np.array([3.9,.45,.5])+o*9.4; at=J+np.array([.55,-.1,.72]); d=np.linalg.norm(at-p)
    c=cam(p,at,36*d/4.3); c.data.dof.use_dof=True; c.data.dof.focus_distance=9.4; c.data.dof.aperture_fstop=float(sys.argv[5]) if len(sys.argv)>5 else .35; print('cam',p.round(4).tolist(),'at',at.round(4).tolist(),'width',4.3,'dist',round(float(d),4))
elif w=='leaf':
    reset(W,W//4,spp,exposure=0); bpy.context.scene.render.film_transparent=True; mt=mats(); rig(12.5); el=math.radians(48)
    o=np.array([0,-math.cos(el),math.sin(el)]); R=np.array([1.,0,0]); U=np.cross(o,R)
    for k,(sd,r) in enumerate(((41,(.15,.25,.4)),(44,(-.45,.40,2.2)),(47,(.50,-.45,3.6)),(52,(.10,-.62,5.0)))):
        f=coriander(sd,size=.44); q=mesh(f'l{k}',f['P']-np.array([.12,0,0]),polar_faces(150,26),{'col':f['col']}); q.data.materials.append(mt['leaf'].m); q.location=R*(k-1.5)*.7; E=lambda a,x:mathutils.Matrix.Rotation(a,3,x); q.rotation_euler=(E(math.radians(42),'X')@E(r[0],'X')@E(r[1],'Y')@E(r[2],'Z')).to_euler()
    cam(o*12,(0,0,0),36*12/2.8)
print(w,'built',round(time.time()-t,1),flush=True)
s=bpy.context.scene; s.render.image_settings.file_format='OPEN_EXR' if w in('jug','leaf') else 'PNG'; s.render.image_settings.color_mode='RGBA'
if w in 'bpre': s.render.image_settings.color_depth='16'
render(out); print(w,'total',round(time.time()-t,1),flush=True)
