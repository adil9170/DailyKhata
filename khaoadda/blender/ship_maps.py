"""surface maps from maps/ to the site, re-saved at the quality each one needs"""
import os,shutil,sys
from PIL import Image
D='../public/a/'; Q=dict(plaster=62,gravy_b_nrm=74,gravy_r_nrm=74,bhatura5_nrm=80,bhatura9_nrm=80,puri7_nrm=80,puri8_nrm=80,puri9_nrm=80,hero_nrm=82,garnish_alb=82); tot=0
for f in sorted(os.listdir('maps')):
    b=f.replace('.m.webp','').replace('.webp',''); s='maps/'+f
    if b in Q: Image.open(s).save(D+f,'WEBP',quality=Q[b]+(4 if '.m.' in f else 0),method=6)
    else: shutil.copy(s,D+f)
    n=os.path.getsize(D+f); tot+=n; print(f'{f}: {os.path.getsize(s)/1e3:.0f} -> {n/1e3:.0f}K',end='; ')
print('\ntotal',round(tot/1e3),'KB')
