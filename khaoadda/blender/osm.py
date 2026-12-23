"""OSM extract -> local metres (shop at 0,0; x east, y north)"""
import json, math, gzip, os, numpy as np
LAT,LON=19.0173014,72.8593012
KX=math.cos(math.radians(LAT))*111320; KY=110574
d=json.load(gzip.open(os.path.dirname(os.path.abspath(__file__))+'/data/osm.json.gz')); E=d['elements']
node={e['id']:((e['lon']-LON)*KX,(e['lat']-LAT)*KY) for e in E if e['type']=='node'}
ntag={e['id']:e.get('tags',{}) for e in E if e['type']=='node'}
way={e['id']:e for e in E if e['type']=='way'}
def pts(w):
    if 'nodes' in w and all(n in node for n in w['nodes']): return np.array([node[n] for n in w['nodes']])
    if 'geometry' in w: return np.array([((g['lon']-LON)*KX,(g['lat']-LAT)*KY) for g in w['geometry']])
    return np.array([node[n] for n in w.get('nodes',[]) if n in node])
W=[(w['id'],w.get('tags',{}),pts(w)) for w in way.values()]
REL=[e for e in E if e['type']=='relation']
