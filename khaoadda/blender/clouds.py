"""The sky round Wadala at the end of the day: clouds.c marches through it, this packs it. red = cloud, green = sun on it, blue = sky on it.
columns: compass 0..360, rows: height above the horizon, squared, up to 52 degrees.   python clouds.py [width] [height]"""
import sys, subprocess, tempfile, os
from webio import *
W, H = [int(v) for v in sys.argv[1:3]] if len(sys.argv) > 2 else (4096, 512)
with tempfile.TemporaryDirectory() as t:
    subprocess.check_call(['cc', '-O3', '-march=native', '-ffast-math', '-fopenmp', os.path.dirname(os.path.abspath(__file__)) + '/clouds.c', '-lm', '-o', t + '/clouds']); subprocess.check_call([t + '/clouds', str(W), str(H), t + '/o']); a = np.fromfile(t + '/o', np.float32).reshape(H, W, 3)
import cv2
k = np.pad(a, ((0, 0), (32, 32), (0, 0)), mode='wrap'); g = k.copy(); g[..., 1:] = (cv2.GaussianBlur(k[..., 1:] * k[..., :1], (0, 0), 6) / (cv2.GaussianBlur(k[..., :1], (0, 0), 6)[..., None] + 1e-3)); m = np.clip(k[..., :1] * 6, 0, 1); a = (k * m + g * (1 - m))[:, 32:-32]; a[..., 0] = np.clip(k[:, 32:-32, 0], 0, 1)      # colour runs on past the edge of every cloud
img('w_cloud', a, 72)
# the part round the sun once more on its own, for the morning over the kadhai
x = round(W * 2 / 3); w = round(W * .137); img('o_cloud', cv2.resize(np.concatenate([a, a], 1)[:round(H * .82), x - w:x + w].astype(np.float32), (1536, 576), interpolation=cv2.INTER_LANCZOS4), 56); print(sizes)
