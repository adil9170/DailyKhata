"""menu pictures: transparent film with real shadow -> webp with alpha"""
import sys,os,numpy as np,cv2
from PIL import Image
W=os.environ.get('SITE','../public/s/')
for w,name in (('b','bhature'),('p','puri'),('r','rice'),('e','empty')):
    f=f'out/cut_{w}.png'
    if len(sys.argv)>1 and w not in sys.argv[1]: continue
    a=cv2.imread(f,-1).astype(np.float32)/65535; h,W_=a.shape[:2]; y,x=np.mgrid[0:h,0:W_]; e=np.minimum.reduce([x/W_,1-x/W_,(y/h)*1.,1-y/h]); k=np.clip(e/.16,0,1); k=k*k*(3-2*k)
    al=a[...,3]*np.where(a[...,:3].max(-1)*1.>.02,1,k); al=np.where(a[...,:3].max(-1)>.02,a[...,3],al)      # only the shadow fades, never the plate
    al=np.where(a[...,:3].max(-1)>.02,al,np.clip((al-.045)/(1-.045),0,1))                                # the faint far end of the shadow would show as a box
    p=np.dstack([a[...,:3]*al[...,None],al]); p=cv2.resize(p,(720,540),interpolation=cv2.INTER_AREA); c=np.where(p[...,3:]>1e-4,p[...,:3]/np.maximum(p[...,3:],1e-4),0)
    im=(np.clip(np.dstack([c[...,::-1],p[...,3:]]),0,1)*255+.5).astype(np.uint8); Image.fromarray(im,'RGBA').save(f'{W}plate-{name}.webp',quality=84,method=6); print(name,os.path.getsize(f'{W}plate-{name}.webp')//1024,'KB'); 
    bg=np.array([0xff,0xf3,0xe0])/255; q=im/255.; Image.fromarray(((q[...,:3]*q[...,3:]+bg*(1-q[...,3:]))*255).astype(np.uint8)).save(f'out/view_{name}.png')
