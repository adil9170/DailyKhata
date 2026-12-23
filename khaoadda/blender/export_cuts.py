"""cut-outs -> webp with alpha: graded exactly like the site (half white balance, neutral curve), shadow kept, box edges faded"""
import sys,os; os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
import numpy as np,cv2
from view_cut import exr
from PIL import Image
WEB=os.environ.get('SITE','../public/s/')
def neutral(c):
    x=c.min(-1,keepdims=True); c=c-np.where(x<.08,x-6.25*x*x,.04); p=c.max(-1,keepdims=True); n=1-.0576/(np.maximum(p,.76)+.24-.76); d=c*n/np.maximum(p,1e-6); g=1/(.15*(p-n)+1); return np.where(p<.76,c,n+(d-n)*g)
def srgb(o): return np.where(o<.0031308,o*12.92,1.055*np.maximum(o,1e-9)**(1/2.4)-.055)
def lin(h): c=np.array([int(h[i:i+2],16) for i in (1,3,5)])/255; return np.where(c<.04045,c/12.92,((c+.055)/1.055)**2.4)
BOWL={'b':(.663,.617,.158,.126),'p':(.536,.617,.158,.126)}      # where the chole is: middle and half axes, in parts of the picture
def white(C,w,h,W):
    """rice as white as on the live plate: on cream paper it would otherwise look grey"""
    if w!='r': return 1.
    x=(np.mgrid[0:h,0:W][1]+.5)/W; m=C.max(-1); sat=(m-C.min(-1))/np.maximum(m,1e-6); t=np.clip((.42-sat)/.14,0,1)*np.clip((.52-x)/.03,0,1); t=cv2.GaussianBlur(t.astype(np.float32),(0,0),1.6)[...,None]; r=m/np.percentile(m[t[...,0]>.9],80); d=np.clip((.95-r)/.45,0,1)[...,None]; return 1+t*(np.array([1.14,1.135,1.12])*(1-d)+np.array([1.17,1.10,1.0])*d-1)      # its shaded side takes warmth from the chole next to it
def golden(C,w,h,W):
    """the chole of the live plates: turmeric before tomato (materials.js multiplies its colour in the same way)"""
    if w=='e': return 1.
    y,x=np.mgrid[0:h,0:W]; x,y=(x+.5)/W,(y+.5)/h
    if w=='r': k=np.clip((x-.40)/.03,0,1)
    else: cx,cy,a,b=BOWL[w]; k=np.clip((1.-np.hypot((x-cx)/a,(y-cy)/b))/.10,0,1)
    m=C.max(-1); sat=(m-C.min(-1))/np.maximum(m,1e-6); hue=(C[...,0]>=C[...,1])&(C[...,1]>=C[...,2]); t=np.clip((sat-.66)/.18,0,1)*hue*k; t=cv2.GaussianBlur(t.astype(np.float32),(0,0),1.2)[...,None]; return 1+t*(np.array([.93,.93,.60])-1)
ONION={'b':(.235,.505,.60,.83),'p':(.10,.42,.58,.83)}          # where the onion lies: left, right, top, bottom
def fresh(C,w,h,W):
    """the sun behind a thin slice of onion shines through it, as on the live plates"""
    if w not in ONION: return 1.
    x0,x1,y0,y1=ONION[w]; y,x=np.mgrid[0:h,0:W]; x,y=(x+.5)/W,(y+.5)/h; m=C.max(-1); sat=(m-C.min(-1))/np.maximum(m,1e-6)
    t=np.clip((.52-sat)/.20,0,1)*np.clip((m-.05)/.10,0,1)*((x>x0)&(x<x1)&(y>y0)&(y<y1)); return 1+.24*cv2.GaussianBlur(t.astype(np.float32),(0,0),1.6)[...,None]
GLARE={'b':[(.812,.600),(.858,.530),(.870,.580),(.852,.665),(.812,.652)]}      # between two shadows the sun finds one bare corner of the plate: next to the bowl it reads like something to eat
def calm(C,w,h,W):
    """that corner is burned in like a photographer would: as bright as the rest of the rim, not brighter"""
    if w not in GLARE: return 1.
    t=np.zeros((h,W),np.float32); cv2.fillPoly(t,[np.array([(x*W,y*h) for x,y in GLARE[w]],np.int32)],1.); t=cv2.GaussianBlur(t,(0,0),W*.004)[...,None]; m=C.max(-1,keepdims=True); return 1+t*(np.minimum(1,GLOW/np.maximum(m,1e-6))**.86-1)
GLOW=.17
L=np.array([1.238,1.127,1.020]); al=lin('#f1e8da'); Y=np.array([.2126,.7152,.0722]); m=L@Y; E=1.06/(m*(al@Y))*(m/L)**.12          # on the cream of the page the light may stay warm
for w,name in (('b','bhature'),('p','puri'),('r','rice'),('e','empty')):
    f=f'out/cut3_{w}.exr'
    if (len(sys.argv)>1 and w not in sys.argv[1]) or not os.path.exists(f): continue
    a=exr(f).astype(np.float64); h,W=a.shape[:2]; A=np.clip(a[...,3],0,1); C=np.maximum(a[...,:3],0)
    solid=np.clip((C.max(-1)/np.maximum(A,1e-4)-.004)/.02,0,1)                        # shadow = black with alpha; food never is
    y,x=np.mgrid[0:h,0:W]; e=np.minimum.reduce([(x+.5)/W,1-(x+.5)/W,(y+.5)/h,1-(y+.5)/h]); k=np.clip(e/.13,0,1); k=k*k*(3-2*k)
    far=cv2.distanceTransform(((solid*A)<.5).astype(np.uint8),cv2.DIST_L2,5)/W; far=np.clip((far-.012)/.125,0,1); k=k*(1-far*far*(3-2*far))   # a shadow softens with its distance from the food: it ends in the shape of the plate, not of the frame
    sh=np.clip((A-.03)/(1-.03),0,1)*.80*k; A2=A*solid+sh*(1-solid)
    C=C*golden(C,w,h,W)*white(C,w,h,W)*fresh(C,w,h,W)*calm(C,w,h,W)
    c=srgb(np.clip(neutral(np.maximum(C/np.maximum(A,1e-4)[...,None]*E,0)),0,1)); c=c*solid[...,None]+np.array([42,18,6])/255*(1-solid[...,None])
    p=np.dstack([c*A2[...,None],A2]).astype(np.float32)
    ys,xs=np.where(solid*A>.5); print(name,'food box',round(xs.min()/W,3),round(xs.max()/W,3),round(ys.min()/h,3),round(ys.max()/h,3))
    for ww,suf,q in ((1080,'',84),(640,'.m',82)):
        r=cv2.resize(p,(ww,ww*3//4),interpolation=cv2.INTER_AREA) if ww<W else p; cc=np.where(r[...,3:]>1e-4,r[...,:3]/np.maximum(r[...,3:],1e-4),0)
        im=(np.clip(np.dstack([cc,r[...,3:]]),0,1)*255+.5).astype(np.uint8); fn=f'{WEB}plate-{name}{suf}.webp'; Image.fromarray(im,'RGBA').save(fn,quality=q,method=6); print('  ',os.path.basename(fn),im.shape[1],os.path.getsize(fn)//1024,'KB')
        if not suf: bg=np.array([0xff,0xf3,0xe0])/255; q_=im/255.; Image.fromarray(((q_[...,:3]*q_[...,3:]+bg*(1-q_[...,3:]))*255).astype(np.uint8)).save(f'out/view3_{name}.png')
