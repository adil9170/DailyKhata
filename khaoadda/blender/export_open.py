"""What each dish alone takes from the light of the counter, hour by hour -> <set>_open.webp, ../src/stage/open.json"""
import json, os, sys, numpy as np
from webio import *
BK = os.environ['BK']; J_ = '../src/stage/open.json'; out = json.load(open(J_)) if os.path.exists(J_) else {}
for W in 'bpr':
    if not os.path.exists(f'{BK}/{W}_open.npz'): print('not baked yet:', W); continue
    Z = np.load(f'{BK}/{W}_open.npz'); J = json.load(open(f'{BK}/{W}_open.json')); L = [np.clip(np.nan_to_num(Z[f'open_{k}'].astype(np.float32)), 0, 1.16) for k in range(len(J['steps']))] + ([np.clip(np.nan_to_num(Z['open_np'].astype(np.float32)), 0, 1.16)] if W == 'p' else [])
    img(f'{W}_open', enc_light(np.concatenate(L), 1.16), 82); out[W] = dict(scale=1.16, tiles=len(L), steps=J['steps'], region=J['region']); print(W, L[0].shape, 'edge of the sheet', [round(float(np.median(a[-1, :, 1])), 3) for a in L], sizes[f'{W}_open.webp'] // 1024, 'KB')
json.dump(out, open(J_, 'w'))
