"""foreground cards: colour x coverage (sqrt, linear light) on top, coverage below"""
from view_cut import *; import json,sys
W='../public/a/'; J='../src/stage/near.json'
def disc(r): k=int(np.ceil(r))+1; y,x=np.mgrid[-k:k+1,-k:k+1]; d=np.clip(r+.5-np.hypot(x,y),0,1); return (d/d.sum()).astype(np.float32)
def save(name,c,a,q):
    S=float(np.ceil(np.percentile(c,99.95)*20)/20); t=np.sqrt(np.clip(c/S,0,1)); im=np.vstack([t,np.repeat(a[...,None],3,-1)]); im=(np.clip(im,0,1)*255+.5).astype(np.uint8)[...,::-1]
    cv2.imwrite(W+name+'.webp',im,[cv2.IMWRITE_WEBP_QUALITY,q]); import os; print(name,im.shape,'scale',S,round(os.path.getsize(W+name+'.webp')/1024,1),'KB'); return S
j=exr('out/cut_jug.exr').astype(np.float32); h,w=j.shape[:2]; j[...,3]=np.clip(j[...,3],0,1)
# the shadow must reach zero before the edge of the card
y,x=np.mgrid[0:h,0:w]; e=np.minimum.reduce([x/w,1-x/w,y/h,1-y/h]); f=np.clip(e/.13,0,1); f=f*f*(3-2*f); j*=f[...,None].astype(np.float32)
j=cv2.GaussianBlur(j,(0,0),1.3); j=cv2.resize(j,(640,576),interpolation=cv2.INTER_AREA); sj=save('near_jug',j[...,:3],j[...,3],80)
l=exr('out/cut_leaf.exr').astype(np.float32); l[...,3]=np.clip(l[...,3],0,1); l=cv2.filter2D(l,-1,disc(9.),borderType=cv2.BORDER_CONSTANT); l=cv2.resize(l,(640,160),interpolation=cv2.INTER_AREA); sl=save('near_leaf',l[...,:3],l[...,3],80)
json.dump(dict(jug=dict(at=[4.1,-3.72,.72],size=[4.3,round(4.3*h/w,4)],scale=sj),leaf=dict(scale=sl)),open(J,'w')); print(open(J).read())
prev=np.hstack([np.vstack([np.sqrt(np.clip(j[...,:3],0,1))+(1-j[...,3:])*np.array([.93,.84,.72])]),cv2.copyMakeBorder(np.sqrt(np.clip(l[...,:3],0,1))+(1-l[...,3:])*np.array([.93,.88,.8]),0,416,0,0,cv2.BORDER_CONSTANT,value=(1,1,1))]); cv2.imwrite('out/near_view.png',(np.clip(prev,0,1)*255)[...,::-1])
