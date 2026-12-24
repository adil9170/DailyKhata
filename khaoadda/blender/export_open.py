"""What each dish alone takes from the light of the counter, hour by hour -> <set>_open.webp, ../src/stage/open.json"""
import json, os, sys, numpy as np
from webio import *
BK = os.environ['BK']; J_ = '../src/stage/open.json'; out = json.load(open(J_)) if os.path.exists(J_) else {}
LEMON = {'b': (.07, -1.05), 'p': (.72, -.92)}  # dishes.py SIDE


def heal(a, region, at, wide=.42):
    """The wedge of lemon reaches through the bottom of the plate and bites a black hole into the shadow. What the
    counter gets on both sides of it, at the same distance from the middle of the plate, belongs there instead."""
    h, w = a.shape[:2]; x0, y0, x1, y1 = region; sx, sy = w / (x1 - x0), h / (y1 - y0)
    X, Y = np.meshgrid(x0 + (np.arange(w) + .5) / sx, y0 + (np.arange(h) + .5) / sy); R = np.hypot(X, Y); mid = np.arctan2(at[1], at[0]); half = wide / np.hypot(*at)
    T = (np.arctan2(Y, X) - mid + np.pi) % (2 * np.pi) - np.pi; M = (abs(T) < half) & (R > .3) & (R < 1.62); r, t = R[M], T[M]

    def side(d):
        px, py = (r * np.cos(mid + d) - x0) * sx - .5, (r * np.sin(mid + d) - y0) * sy - .5; i, j = np.floor(px).astype(int), np.floor(py).astype(int); u, v = (px - i)[:, None], (py - j)[:, None]
        return (a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v) + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v
    k = ((t + half) / (2 * half))[:, None]; q = side(-half) * (1 - k) + side(half) * k
    f = np.clip((1.52 - r) / .14, 0, 1); f = (f * f * (3 - 2 * f))[:, None]; b = a.copy(); b[M] = a[M] * (1 - f) + q * f  # further out the shadow of the rim is right as it is
    return b


for W in 'bpr':
    if not os.path.exists(f'{BK}/{W}_open.npz'): print('not baked yet:', W); continue
    Z = np.load(f'{BK}/{W}_open.npz'); J = json.load(open(f'{BK}/{W}_open.json')); L = [np.clip(np.nan_to_num(Z[f'open_{k}'].astype(np.float32)), 0, 1.16) for k in range(len(J['steps']))] + ([np.clip(np.nan_to_num(Z['open_np'].astype(np.float32)), 0, 1.16)] if W == 'p' else [])
    if W in LEMON: L = [heal(a, J['region'], LEMON[W]) for a in L]
    img(f'{W}_open', enc_light(np.concatenate(L), 1.16), 82); out[W] = dict(scale=1.16, tiles=len(L), steps=J['steps'], region=J['region']); print(W, L[0].shape, 'edge of the sheet', [round(float(np.median(a[-1, :, 1])), 3) for a in L], sizes[f'{W}_open.webp'] // 1024, 'KB')
json.dump(out, open(J_, 'w'))
