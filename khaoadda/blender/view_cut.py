"""reads the renders (OpenEXR) and lays them over a colour to look at"""
import numpy as np,cv2,OpenEXR
def exr(p):
    f=OpenEXR.File(p); c=f.channels(); k=[q for q in ('RGBA','ViewLayer.Combined.RGBA','Combined.RGBA') if q in c]
    return np.array(c[k[0]].pixels,np.float64) if k else np.stack([np.array(c[q].pixels,np.float64) for q in 'RGBA'],-1)
def neutral(c):
    c=np.array(c,float); x=c.min(-1,keepdims=True); off=np.where(x<.08,x-6.25*x*x,.04); c=c-off; p=c.max(-1,keepdims=True); sc=.8-.04; d=1-sc; np_=1-d*d/(p+d-sc); k=np.where(p<sc,c,c*np_/np.maximum(p,1e-6)); g=1-1/(.15*(p-np_)+1); return np.where(p<sc,c,k*(1-g)+np_*g)
enc=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-9,None)**(1/2.4)-.055)
