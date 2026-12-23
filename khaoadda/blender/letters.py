"""Shaped Devanagari -> bevelled solid lettering"""
import uharfbuzz as hb, numpy as np
from shapely.geometry import Polygon, MultiPolygon
from shapely.ops import unary_union
import bpy, io, os
from fontTools.ttLib import TTFont
# the site's own Devanagari webfont, unpacked
_t=TTFont(os.path.dirname(os.path.abspath(__file__))+'/../public/f/anek-devanagari.woff2'); _t.flavor=None; _b=io.BytesIO(); _t.save(_b); _f=_b.getvalue()
def outline(text,wght=800,wdth=112,seg=10):
    face=hb.Face(_f); font=hb.Font(face); font.set_variations({'wght':wght,'wdth':wdth}); up=face.upem
    b=hb.Buffer(); b.add_str(text); b.guess_segment_properties(); hb.shape(font,b,{'kern':True})
    cs=[]; cur=[]; pen=[0,0]
    def mv(x,y,*_): cur.clip if False else None; cs.append([(x,y)])
    def ln(x,y,*_): cs[-1].append((x,y))
    def cu(a,b_,c,d,x,y,*_):
        p0=cs[-1][-1]
        for t in np.linspace(0,1,seg+1)[1:]: u=1-t; cs[-1].append((u**3*p0[0]+3*u*u*t*a+3*u*t*t*c+t**3*x,u**3*p0[1]+3*u*u*t*b_+3*u*t*t*d+t**3*y))
    def qu(a,b_,x,y,*_):
        p0=cs[-1][-1]
        for t in np.linspace(0,1,seg+1)[1:]: u=1-t; cs[-1].append((u*u*p0[0]+2*u*t*a+t*t*x,u*u*p0[1]+2*u*t*b_+t*t*y))
    fn=hb.DrawFuncs(); fn.set_move_to_func(mv); fn.set_line_to_func(ln); fn.set_cubic_to_func(cu); fn.set_quadratic_to_func(qu); fn.set_close_path_func(lambda *_:None)
    polys=[]; x=y=0
    for i,p in zip(b.glyph_infos,b.glyph_positions):
        cs.clear(); font.draw_glyph(i.codepoint,fn); outer=[]; hole=[]
        for c in cs:
            if len(c)<4: continue
            q=np.array([((px+x+p.x_offset)/up,(py+y+p.y_offset)/up) for px,py in c]); ar=((q[:-1,0]*q[1:,1]-q[1:,0]*q[:-1,1]).sum()+(q[-1,0]*q[0,1]-q[0,0]*q[-1,1]))/2
            g=Polygon(q).buffer(0)
            if g.is_empty: continue
            outer.append((ar,g))
        if outer:                                                      # the largest contour is always solid: its winding tells which way round this font runs
            sg=np.sign(max(outer,key=lambda t:abs(t[0]))[0]); hole=[g for ar,g in outer if ar*sg<0]; outer=[g for ar,g in outer if ar*sg>0]
        for h in hole:                                                 # a counter cuts only the smallest stroke that contains it
            k=[i_ for i_,o in enumerate(outer) if o.buffer(.002).contains(h)]
            if k: j=min(k,key=lambda i_:outer[i_].area); outer[j]=outer[j].difference(h)
        polys+=outer
        x+=p.x_advance; y+=p.y_advance
    g=unary_union([q.buffer(.0008) for q in polys if not q.is_empty]).buffer(-.0008).simplify(.0006)
    return MultiPolygon([p for p in getattr(g,'geoms',[g]) if not p.is_empty and p.area>1e-5])
def solid(name,text,height,depth=.16,bevel=.014,wght=800,wdth=112,res=3):
    """stands on z=0, faces -y, centred on x. height = overall outline height"""
    g=outline(text,wght,wdth); x0,y0,x1,y1=g.bounds; s=height/(y1-y0); P=list(g.geoms) if isinstance(g,MultiPolygon) else [g]
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; c.extrude=depth/2-bevel; c.bevel_depth=bevel; c.bevel_resolution=res; c.offset=-bevel*.6
    for q in P:
        for r in [q.exterior,*q.interiors]:
            a=np.array(r.coords)[:-1]; a=(a-[(x0+x1)/2,y0])*s
            sp=c.splines.new('POLY'); sp.points.add(len(a)-1); sp.points.foreach_set('co',np.c_[a,np.zeros(len(a)),np.ones(len(a))].astype(np.float32).ravel()); sp.use_cyclic_u=True
    o=bpy.data.objects.new(name,c); bpy.context.scene.collection.objects.link(o); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    n=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(n); n.rotation_euler=(np.pi/2,0,0); return n,(x1-x0)*s
