"""foreground cards: colour (square root, linear light) on top, carried on past the outline; coverage below.
export_near.py [jug] [leaf]: only these; where they stand (near.json) stays as it is"""
from view_cut import *; import json,sys,os
W='../public/a/'; J='../src/stage/near.json'
def disc(r): k=int(np.ceil(r))+1; y,x=np.mgrid[-k:k+1,-k:k+1]; d=np.clip(r+.5-np.hypot(x,y),0,1); return (d/d.sum()).astype(np.float32)
def fill(c,a):
    """colour without its coverage; where there is none, the colour of the nearest edge flows outwards"""
    P=[(c*np.minimum(a,1)[...,None]*0+c,a[...,None]*1.)]
    while min(P[-1][0].shape[:2])>2: x,y=P[-1]; P.append((cv2.resize(x,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA),cv2.resize(y,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA).reshape(*cv2.resize(y,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA).shape[:2],1)))
    out=P[-1][0]/np.maximum(P[-1][1],1e-4)
    for x,y in P[-2::-1]: up=cv2.resize(out,(x.shape[1],x.shape[0]),interpolation=cv2.INTER_LINEAR); k=np.clip(y/.35,0,1); out=x/np.maximum(y,1e-4)*k+up*(1-k)
    return out
def save(name,c,a,q):
    c=fill(c,a); S=float(np.ceil(np.percentile(c[a>.5],99.9)*20)/20); t=np.sqrt(np.clip(c/S,0,1)); im=np.vstack([t,np.repeat(a[...,None],3,-1)]); im=(np.clip(im,0,1)*255+.5).astype(np.uint8)[...,::-1]
    cv2.imwrite(W+name+'.webp',im,[cv2.IMWRITE_WEBP_QUALITY,q]); import os; print(name,im.shape,'scale',S,round(os.path.getsize(W+name+'.webp')/1024,1),'KB'); return S
names=sys.argv[1:] or ['jug','leaf']; q=json.load(open(J)) if os.path.exists(J) else {}
if 'jug' in names:                                                                      # near.py jug 1400 110
    j=exr('out/cut2_jug.exr').astype(np.float32); h,w=j.shape[:2]; j[...,3]=np.clip(j[...,3],0,1)
    y,x=np.mgrid[0:h,0:w]; e=np.minimum.reduce([x/w,1-x/w,y/h,1-y/h]); f=np.clip(e/.13,0,1); f=f*f*(3-2*f); j*=f[...,None].astype(np.float32)        # the shadow must reach zero before the edge of the card
    j=cv2.GaussianBlur(j,(0,0),w/583); j=cv2.resize(j,(1000,900),interpolation=cv2.INTER_AREA); q['jug']={'at':[7.0,-3.72,.72],'size':[4.3,round(4.3*h/w,4)],**q.get('jug',{}),'scale':save('near_jug',j[...,:3],j[...,3],93)}
if 'leaf' in names:
    l=exr('out/cut2_leaf.exr').astype(np.float32); l[...,3]=np.clip(l[...,3],0,1); l=cv2.filter2D(l,-1,disc(9.),borderType=cv2.BORDER_CONSTANT); l=cv2.resize(l,(640,160),interpolation=cv2.INTER_AREA); q['leaf']={'scale':save('near_leaf',l[...,:3],l[...,3],80)}
json.dump(q,open(J,'w')); print(open(J).read())
