"""the set: time-of-day light rig, counter, standing lettering, dishes in their settled poses"""
from plate import *
from letters import solid
import json
B=os.path.dirname(os.path.abspath(__file__))+'/'
def lerp_keys(h,K):
    hs=[k[0] for k in K]; return [np.array([np.interp(h,hs,[np.atleast_1d(k[1+j])[c] for k in K]) for c in range(len(np.atleast_1d(K[0][1+j])))]) for j in range(len(K[0])-1)]
#      hour  az(from +y, + = right) el  sun colour       sun  zenith            horizon          amb   fill
DAY=[(6.0,  -14,  6, hexl('#ff9445'), 1.560, hexl('#5d4460'), hexl('#ff9a52'), 0.330, 0.060),
     (7.0,  -58, 26, hexl('#ffd09a'), 2.400, hexl('#dccfd8'), hexl('#ffdcb4'), 0.516, 0.204),
     (9.3,  -42, 41, hexl('#ffe7ca'), 2.220, hexl('#e9e8ec'), hexl('#ffefdc'), 0.576, 0.252),
     (10.3, -28, 47, hexl('#ffeedb'), 2.100, hexl('#ecf0f4'), hexl('#fff2e2'), 0.600, 0.264),
     (12.0,  -8, 58, hexl('#fff6ea'), 1.980, hexl('#edf2f8'), hexl('#fff5e8'), 0.624, 0.276),
     (12.8,   8, 62, hexl('#fff6ea'), 1.980, hexl('#edf2f8'), hexl('#fff4e6'), 0.624, 0.276),
     (15.0,  38, 48, hexl('#ffeed6'), 2.160, hexl('#eae9ee'), hexl('#ffecd4'), 0.576, 0.252),
     (17.0,  60, 22, hexl('#ffc288'), 2.400, hexl('#c9b2c0'), hexl('#ffc88e'), 0.432, 0.156),
     (18.2,  72,  6, hexl('#ff8340'), 1.560, hexl('#564061'), hexl('#ec7f4b'), 0.264, 0.060)]
SUN_ANGLE=11.
def day(h):
    az,el,kc,kp,zen,hor,amb,fill=lerp_keys(h,DAY); a,e=np.radians(az[0]),np.radians(el[0])
    return dict(d=np.array([np.sin(a)*np.cos(e),np.cos(a)*np.cos(e),np.sin(e)]),kc=kc,kp=kp[0],zen=zen,hor=hor,amb=amb[0],fill=fill[0],az=az[0],el=el[0])
def rig(h):
    """hazy sun + sky + broad front fill. everything is directional, so every dish on the counter shares one light"""
    D=day(h)
    for o in [o for o in bpy.context.scene.objects if o.type=='LIGHT']: bpy.data.objects.remove(o)
    world(D['zen'],D['hor'],D['amb']); sun(D['d'],D['kp'],D['kc'],SUN_ANGLE); sun((-.35*np.sign(D['d'][0]+1e-6),-1,.75),D['fill'],D['hor']*.5+.5,110); return D
def counter(L=26):
    m=plaster('counter','#f1e4d0',.80); o=mesh('table',[(-L,-L,0),(L,-L,0),(L,L,0),(-L,L,0)],[(0,1,2,3)],smooth=False); o.data.materials.append(m.m); return o
def lettering(text,height,y,x=0,depth=.17,wdth=112,lift=0.):
    """word hung from its headline on two slim posts, like a station board"""
    o,w=solid('letters',text,height,depth,.013,800,wdth); m=plaster('letters','#f7ecdc',.72); o.data.materials.append(m.m); o.location=(x,y,lift)
    pm=m; top=lift+height*.74
    for k,sx in enumerate((-.36,.33)):
        P=lathe([(.0001,top),(.017,top),(.017,.010),(.055,.009),(.055,.0)],28); q=mesh(f'post{k}',P,tube_faces(28,5)); q.data.materials.append(pm.m); q.location=(x+sx*w,y+depth*.5+.03,0)
    return o,w
def pose(o,q): o.rotation_mode='QUATERNION'; o.location=q[:3]; o.rotation_quaternion=q[3:]
def garnish_onion(loc,mt,seed=1):
    add_onions(loc,mt,seed,rings=((.25,.0,.0,.052),(.19,.05,.03,.092),(.22,.27,.04,.066),(.15,.30,.02,.106),(.115,.02,.0,.056),(.17,.14,.15,.118)))
def garnish_lemon(loc,yaw,mt):
    # rests on its rind, both cut faces up and forward
    add_lemon((loc[0],loc[1],loc[2]+.238),(math.radians(180-26),0,yaw),mt)
BOWL={'b':(.62,-.66,.03),'p':(.10,-.62,.03)}
def dish_bhature(mt,n=700):
    j=json.load(open(B+'data/phys_b.json')); add_lathe('plate',PLT,mt['bronze'],220)
    for i,(s,q) in enumerate(zip(j['spec'],j['frames'][-1])):
        o,_=add_bread(f'bh{i}',n,s[0],s[1],mt['bread']); o.scale=(s[2],)*3; pose(o,q)
    k=add_lathe('kat',KAT,mt['steel'],180); k.location=BOWL['b']; add_chole(BOWL['b'],mt)
    garnish_onion((-.50,-.84,.03),mt); garnish_lemon((-.03,-1.02,.03),.25,mt)
def dish_puri(mt,n=560):
    j=json.load(open(B+'data/phys_p.json')); add_lathe('plate',PLT,mt['bronze'],220)
    for i,(s,q) in enumerate(zip(j['spec'],j['frames'][-1])):
        o,_=add_bread(f'pu{i}',n,s[0],s[1],mt['bread']); o.scale=(s[2],)*3; pose(o,q)
    k=add_lathe('kat',KAT,mt['steel'],180); k.location=BOWL['p']; add_chole(BOWL['p'],mt)
    garnish_onion((-.68,-.82,.03),mt); garnish_lemon((.80,-.92,.03),-.5,mt)
