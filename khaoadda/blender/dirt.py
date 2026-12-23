"""One tile of weather, three kinds: r = broad stains, g = streaks and blotches of rain, b = grime with hard edges.   python dirt.py"""
from webio import *
import cv2
def noise(n, seed, lo, hi, beta, ax=1., ay=1.):
    r = np.random.RandomState(seed); fy, fx = np.fft.fftfreq(n)[:, None] * n * ay, np.fft.rfftfreq(n)[None] * n * ax; f = np.sqrt(fx * fx + fy * fy); f[0, 0] = 1; w = f ** -beta * ((f >= lo) & (f <= hi)); a = np.fft.irfft2((r.normal(size=w.shape) + 1j * r.normal(size=w.shape)) * w, (n, n)); return (a - a.mean()) / a.std()
def flat(a): o = np.argsort(np.argsort(a.ravel())).reshape(a.shape) / a.size; return o       # an even spread of values: easy to aim at in the shader
N = 512; warp = noise(N, 9, 2, 40, 1.6) * 7; X, Y = np.meshgrid(np.arange(N), np.arange(N))
def bend(a): return cv2.remap(np.pad(a, 32, mode='wrap').astype(np.float32), (X + 32 + warp).astype(np.float32), (Y + 32 + np.roll(warp, 77, 1)).astype(np.float32), cv2.INTER_CUBIC)
r = flat(bend(noise(N, 1, 1, 200, 1.45))); g = flat(bend(noise(N, 2, 2, 220, 1.2, 1., .55)) + .8 * noise(N, 5, 6, 256, .9)); k = bend(noise(N, 3, 3, 256, 1.05)); b = flat(np.abs(k) * -1 + .35 * noise(N, 4, 1, 12, 1.4))
img('w_dirt', np.stack([r, g, b], -1), 72); print({k: v for k, v in sizes.items() if 'dirt' in k})
