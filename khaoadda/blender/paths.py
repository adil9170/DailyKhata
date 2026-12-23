"""polylines for things that move on the model: two local trains, taxis on R.A. Kidwai Marg"""
import city as C, numpy as np
from shapely.geometry import LineString, Point
def chain(pred,start,direction,maxlen=30):
    """walk connected ways from the one nearest to `start`, always continuing as straight as possible"""
    ws=[(i,p) for i,t,p in C.WL if pred(t)]; i0,p0=min(ws,key=lambda w:LineString(w[1]).distance(Point(start))); line=[*p0]; used={i0}
    if np.dot(np.array(line[-1])-line[0],direction)<0: line=line[::-1]
    for end in (1,0):
        while True:
            a,b=(np.array(line[-2]),np.array(line[-1])) if end else (np.array(line[1]),np.array(line[0])); d=(b-a)/np.hypot(*(b-a)); best=None
            for i,p in ws:
                if i in used: continue
                for q in (p,p[::-1]):
                    if np.hypot(*(q[0]-b))<.004:
                        e=(q[1]-q[0])/np.hypot(*(q[1]-q[0])); s=float(e@d)
                        if s>.8 and (best is None or s>best[0]): best=(s,i,q)
            if best is None or np.hypot(*b)>14: break
            used.add(best[1]); line=line+[*best[2][1:]] if end else [*best[2][1:]][::-1]+line
    L=LineString(line); s0=L.project(Point(0,0)); s=np.arange(max(0,s0-11),min(L.length,s0+11),.10); q=np.array([L.interpolate(a).coords[0] for a in s])
    for _ in range(3): q[1:-1]=(q[:-2]+2*q[1:-1]+q[2:])/4
    return q
R=C.CR,C.SR
north=np.array([np.cos(np.radians(53-162)),np.sin(np.radians(53-162))])
ha=lambda t:t.get('railway')=='rail' and 'Harbour' in t.get('name','')
tr=[chain(ha,C.loc([(-60,-130)])[0],-north),chain(ha,C.loc([(-52,-140)])[0],north)]
rk=lambda t:t.get('highway')=='primary' and 'idwai' in t.get('name','')
rd=[chain(rk,C.loc([(-30,-30)])[0],north),chain(rk,C.loc([(-42,-28)])[0],-north)]
if __name__=='__main__':
    for n,g in zip(('train down','train up','road a','road b'),tr+rd): print(n,len(g),'from',g[0].round(2),'to',g[-1].round(2),'closest to shop',np.hypot(*g.T).min().round(3)*40,'m')
    from PIL import Image,ImageDraw
    im=Image.new('RGB',(700,700),'white'); d=ImageDraw.Draw(im); k=700/22; P=lambda p:[(350+x*k,350-y*k) for x,y in p]
    for i,t,p in C.WL:
        if 'highway' in t: d.line(P(p),fill='#ddd',width=2)
        if t.get('railway')=='rail': d.line(P(p),fill='#bbb')
        if t.get('railway')=='platform': d.line(P(p),fill='#88f',width=2)
    for g,c in zip(tr+rd,('red','orange','green','purple')): d.line(P(g),fill=c,width=2); x,y=P([g[0]])[0]; d.ellipse((x-4,y-4,x+4,y+4),fill=c)
    d.ellipse((345,345,355,355),fill='#fd8701'); im.save('../paths.png')
