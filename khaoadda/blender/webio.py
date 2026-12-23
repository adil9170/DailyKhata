"""compact binary + image writers shared by every exporter"""
import numpy as np, json, gzip, os, struct
from PIL import Image
from foodlib import *
WEB=os.environ.get('WEB',os.path.dirname(os.path.abspath(__file__))+'/../public/a/'); os.makedirs(WEB,exist_ok=True)
sizes={}
def _planes(a,bits):
    """per-component delta + byte planes: makes smooth data gzip two to three times smaller"""
    a=np.asarray(a).reshape(len(a),-1).astype(np.int64); d=np.diff(a,axis=0,prepend=np.zeros((1,a.shape[1]),np.int64))&((1<<bits)-1); o=[]
    for c in range(a.shape[1]):
        for b in range(bits//8): o.append(((d[:,c]>>(8*b))&255).astype(np.uint8).tobytes())
    return b''.join(o)
def octa_tris(n):
    """octahedral grid -> triangles whose diagonals run along the rim of the loaf instead of across it (no saw-tooth edge)"""
    q=grid_faces(n); i,j=np.divmod(q[:,0],n); c=(n-1)/2; s=((i+.5-c)*(j+.5-c)>0)[:,None,None]
    return np.where(s,np.stack([q[:,[0,1,3]],q[:,[1,2,3]]],1),np.stack([q[:,[0,1,2]],q[:,[0,2,3]]],1)).reshape(-1,3)
class Pack:
    def __init__(s): s.head={'m':[]}; s.buf=[]; s.off=0
    def _add(s,b): o=s.off; s.buf.append(b); s.off+=len(b); return o
    def attr(s,a,kind):
        a=np.asarray(a)
        if a.ndim==1: a=a[:,None]
        n=a.shape[1]
        if kind=='pos':
            lo,hi=a.min(0),a.max(0); c,h=(lo+hi)/2,np.maximum((hi-lo)/2,1e-6); q=np.round((a-c)/h*32767).astype(int); return dict(t='i16',n=n,o=s._add(_planes(q,16)),c=[round(float(x),6) for x in c],h=[round(float(x),6) for x in h])
        if kind=='nrm': return dict(t='i8',n=n,o=s._add(_planes(np.round(np.clip(a,-1,1)*127).astype(int),8)))
        if kind=='uv': return dict(t='u16',n=n,o=s._add(_planes(np.round(np.clip(a,0,1)*65535).astype(int),16)))
        if kind=='u8': return dict(t='u8',n=n,o=s._add(_planes(np.round(np.clip(a,0,1)*255).astype(int),8)))
        if kind=='id': return dict(t='u8i',n=n,o=s._add(_planes(a.astype(int),8)))
        if kind=='f32': return dict(t='f32',n=n,o=s._add(a.astype('<f4').tobytes()))
        if kind=='raw32': return dict(t='u32',n=n,o=s._add(a.astype('<u4').tobytes()))
    def mesh(s,name,kind,V,F,matrix=None,**attrs):
        F=np.asarray(F)
        if F.shape[1]==4: F=np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]])
        # drop unused vertices, reorder by first use (vertex cache + compression friendly)
        used,first=np.unique(F.ravel(),return_index=True); order=used[np.argsort(first)]; mp=np.full(len(V),-1); mp[order]=np.arange(len(order)); F=mp[F]
        e=dict(name=name,kind=kind,count=int(len(order)),tri=int(len(F)),a={'position':s.attr(np.asarray(V)[order],'pos')}); 
        for k,(a,kd) in attrs.items(): e['a'][k]=s.attr(np.asarray(a)[order],kd)
        e['i']=dict(t='idx',n=int(F.size),w=32 if len(order)>65535 else 16,o=s._add(_planes(F.ravel(),32 if len(order)>65535 else 16)))
        if matrix is not None: e['matrix']=[round(float(x),6) for x in np.asarray(matrix).T.ravel()]
        s.head['m'].append(e); return e
    def inst(s,name,kind,n,**attrs): e=dict(name=name,kind=kind,count=int(n),a={k:s.attr(a,kd) for k,(a,kd) in attrs.items()}); s.head['m'].append(e); return e
    def write(s,fn,**extra):
        s.head.update(extra); h=json.dumps(s.head,separators=(',',':'),ensure_ascii=False).encode(); h+=b' '*((-len(h))%4); raw=b'KAB1'+struct.pack('<I',len(h))+h+b''.join(s.buf); z=gzip.compress(raw,9,mtime=0); open(WEB+fn,'wb').write(z); sizes[fn]=len(z); print(f'{fn}: {len(raw)/1e3:.0f} KB raw -> {len(z)/1e3:.0f} KB')
def img(fn,a,q=84,mobile=True,mq=None,exact=False):
    """a: float 0..1 (h,w,3), row 0 = v 0"""
    u=(np.clip(a,0,1)*255+.5).astype(np.uint8); im=Image.fromarray(u); im.save(WEB+fn+'.webp',quality=q,method=6,use_sharp_yuv=True); sizes[fn+'.webp']=os.path.getsize(WEB+fn+'.webp')
    if mobile: m=im.resize((im.width//2,im.height//2),Image.BOX); m.save(WEB+fn+'.m.webp',quality=mq or q,method=6,use_sharp_yuv=True); sizes[fn+'.m.webp']=os.path.getsize(WEB+fn+'.m.webp')
def enc_light(L,scale): return lin2srgb(np.clip(L/scale,0,1))          # same curve as colour textures: the GPU decodes it for free
def rgb9e5(c):
    c=np.clip(np.asarray(c,np.float64),0,65408); m=c.max(-1); e=np.maximum(-16,np.floor(np.log2(np.maximum(m,1e-12))))+16; d=2.**(e-24); mm=np.floor(m/d+.5); e=np.where(mm==512,e+1,e); d=2.**(e-24); q=np.clip(np.floor(c/d[...,None]+.5),0,511).astype(np.uint32); return q[...,0]|(q[...,1]<<9)|(q[...,2]<<18)|(e.astype(np.uint32)<<27)
def corner_avg(a): return (a[:-1,:-1]+a[1:,:-1]+a[:-1,1:]+a[1:,1:])/4
