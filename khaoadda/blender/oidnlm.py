"""OIDN 'RTLightmap' filter through ctypes: denoises HDR lightmaps in texture space"""
import ctypes as C, glob, os, numpy as np
import site
SP=site.getsitepackages()[0]+'/'
def _find(n): 
    r=sorted(glob.glob(SP+'**/'+n,recursive=True)); return r
for l in _find('libtbb.so.12*')[:1]: C.CDLL(l,mode=C.RTLD_GLOBAL)
_c=[l for l in _find('libOpenImageDenoise.so*')]
L=C.CDLL([l for l in _c if '/oidn/' in l][0],mode=C.RTLD_GLOBAL)
P=C.c_void_p
for f,r,a in (('oidnNewDevice',P,[C.c_int]),('oidnCommitDevice',None,[P]),('oidnNewFilter',P,[P,C.c_char_p]),('oidnCommitFilter',None,[P]),('oidnExecuteFilter',None,[P]),('oidnReleaseFilter',None,[P]),('oidnNewBuffer',P,[P,C.c_size_t]),('oidnGetBufferData',P,[P]),('oidnReleaseBuffer',None,[P]),('oidnSetFilterImage',None,[P,C.c_char_p,P,C.c_int]+[C.c_size_t]*5),('oidnGetDeviceError',C.c_int,[P,C.POINTER(C.c_char_p)])):
    g=getattr(L,f); g.restype=r; g.argtypes=a
try: L.oidnSetFilterBool.argtypes=[P,C.c_char_p,C.c_bool]; L.oidnSetFilterBool.restype=None; _b=L.oidnSetFilterBool
except AttributeError: L.oidnSetFilter1b.argtypes=[P,C.c_char_p,C.c_bool]; L.oidnSetFilter1b.restype=None; _b=L.oidnSetFilter1b
_d=L.oidnNewDevice(1); L.oidnCommitDevice(_d)
def denoise(a,kind=b'RTLightmap'):
    a=np.ascontiguousarray(a[...,:3],np.float32); h,w=a.shape[:2]; n=a.nbytes
    i=L.oidnNewBuffer(_d,n); o=L.oidnNewBuffer(_d,n); C.memmove(L.oidnGetBufferData(i),a.ctypes.data,n)
    f=L.oidnNewFilter(_d,kind); L.oidnSetFilterImage(f,b'color',i,3,w,h,0,0,0); L.oidnSetFilterImage(f,b'output',o,3,w,h,0,0,0)
    if kind==b'RT': _b(f,b'hdr',True)
    L.oidnCommitFilter(f); L.oidnExecuteFilter(f); e=C.c_char_p(); c=L.oidnGetDeviceError(_d,C.byref(e))
    if c: raise RuntimeError(e.value)
    r=np.empty_like(a); C.memmove(r.ctypes.data,L.oidnGetBufferData(o),n); L.oidnReleaseFilter(f); L.oidnReleaseBuffer(i); L.oidnReleaseBuffer(o); return r
