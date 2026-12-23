"""The shadow of palm fronds on a wall: gobo.webp, one channel, dark where the leaves are, softer the higher they hang"""
import numpy as np, math
from PIL import Image, ImageDraw, ImageFilter
from webio import WEB
rs = np.random.RandomState(8); N = 1536; acc = np.ones((N, N), np.float32)
def frond(x, y, a, L, bend, w, n=30):
    im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im); P = []; q = a
    for i in range(n + 1): P.append((x, y)); x += math.cos(q) * L / n; y += math.sin(q) * L / n; q += bend / n
    for i in range(3, n):
        (x0, y0), (x1, y1) = P[i], P[i + 1]; t = i / n; q = math.atan2(y1 - y0, x1 - x0); l = L * w * math.sin(math.pi * min(1, t * .86 + .14)) ** .6
        for s in (-1, 1):
            b = q + s * (1.02 - .5 * t) + rs.uniform(-.10, .10); m = l * rs.uniform(.82, 1.1); h = L * .0088 * (1 - .4 * t); tip = (x0 + math.cos(b) * m, y0 + math.sin(b) * m + m * .14); k = (x0 + math.cos(b) * m * .35, y0 + math.sin(b) * m * .35 + m * .02); u = (-math.sin(b) * h, math.cos(b) * h)
            d.polygon([(x0 + u[0] * .5, y0 + u[1] * .5), (k[0] + u[0], k[1] + u[1]), tip, (k[0] - u[0], k[1] - u[1]), (x0 - u[0] * .5, y0 - u[1] * .5)], fill=255)
    d.line(P, fill=255, width=13); return im
for f, r, k in (((-60, 260, .42, 1350, .62, .34), 9, .95), ((420, -80, 1.02, 1250, -.50, .33), 13, .92), ((1600, 40, 2.50, 1300, -.70, .33), 17, .88), ((900, -160, 1.70, 1000, .62, .36), 24, .8)):
    a = np.asarray(frond(*f).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255; acc *= 1 - a * k
o = Image.fromarray((acc * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS)
# nothing on the borders: outside the picture there is plain sun
g = np.asarray(o, np.float32) / 255; r = np.clip(np.minimum(np.arange(512), 511 - np.arange(512)) / 40, 0, 1); g = 255 * (1 - (1 - g) * r[:, None] * r[None])
Image.fromarray(g.astype(np.uint8)).convert('RGB').save(WEB + 'gobo.webp', quality=70, method=6); import os; print('gobo', os.path.getsize(WEB + 'gobo.webp') // 1024, 'KB')
