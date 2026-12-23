// Paints the signs of the shop for the 3D model: the brand's own banner over the counter, the counter front, the board inside.
//   npm i --no-save @fontsource/eczar   and then   node tools/sign.mjs   -> blender/maps/sign.png
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const banner = at('blender/data/banner.jpg');
const fonts = process.env.FONTS ? `${process.env.FONTS}/eczar/files` : at('node_modules/@fontsource/eczar/files');
const out = process.argv[2] ?? at('blender/maps/sign.png');
mkdirSync(at('blender/maps'), { recursive: true });
const url = (f, t) => `url(data:${t};base64,${readFileSync(f).toString('base64')})`;
const face = (w, s) => `@font-face{font-family:Eczar;font-weight:${w};src:${url(`${fonts}/eczar-${s}-${w}-normal.woff2`, 'font/woff2')} format("woff2");unicode-range:${s === 'latin' ? 'U+0-24F,U+2000-206F' : 'U+900-97F,U+200C-200D'}}`;
const html = `<!doctype html><meta charset="utf-8"><style>${['latin', 'devanagari'].map((s) => face(800, s) + face(600, s)).join('')}
*{margin:0;box-sizing:border-box}body{width:2048px;height:1024px;background:#ef7d10;position:relative;font-family:Eczar;overflow:hidden}
div{position:absolute;overflow:hidden;display:flex;align-items:center;justify-content:center;white-space:nowrap}
.a{left:0;top:0;width:2048px;height:464px;background:radial-gradient(60% 120% at 50% 45%,#ffa012,#fb8000)}
.b{left:0;top:464px;width:1536px;height:280px;background:radial-gradient(60% 120% at 50% 45%,#ffa012,#fb8000)}
.a img,.b img{mix-blend-mode:normal}
.c{left:0;top:744px;width:2048px;height:280px;background:#ee7a10;color:#fff0d4;font-weight:800;font-size:134px;gap:.44em;line-height:1;padding-top:.08em}
.c i{width:.16em;height:.16em;border-radius:50%;background:#7c1d08}
.d{left:1536px;top:464px;width:512px;height:280px;background:#2a1a12;color:#ffe9c4;border:7px solid #d98a2e;flex-direction:column;font-weight:600;font-size:56px;line-height:1.28}
.d b{font-weight:800;color:#ff9d2a;font-size:58px}
</style><body><div class="a"><img src="data:image/jpeg;base64,${readFileSync(banner).toString('base64')}" style="height:575px"></div><div class="b"><img src="data:image/jpeg;base64,${readFileSync(banner).toString('base64')}" style="height:350px"></div>
<div class="c">छोले भटूरे<i></i>छोले पूरी<i></i>छोले राइस</div><div class="d"><b>छोले भटूरे</b><span>छोले पूरी</span><span>छोले राइस</span></div>`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 2048, height: 1024 } }); await p.setContent(html); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: out }); await b.close();
