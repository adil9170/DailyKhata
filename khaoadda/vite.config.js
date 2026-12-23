import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { page } from './src/page.js';
import { FIRST } from './src/first.js';

// one short fingerprint of all 3D files: change any of them and every visitor gets the new set
const art = new URL('./public/a/', import.meta.url);
const fingerprint = () => {
  const h = createHash('sha256');
  for (const f of readdirSync(art).sort()) h.update(f).update(readFileSync(new URL(f, art)));
  return h.digest('hex').slice(0, 8);
};

/** The Hindi font only holds the words on the page (see tools/fonts.py). Say so when a new one is missing. */
const hindi = new Set(JSON.parse(readFileSync(new URL('./tools/hindi.json', import.meta.url), 'utf8')));
function checkHindi() {
  const words = Object.values(page()).join(' ').match(/[\u0900-\u097f]+/g) ?? [];
  const missing = [...new Set(words)].filter((w) => !hindi.has(w));
  if (missing.length) this.warn(`Not in the trimmed Hindi font yet: ${missing.join(', ')}. Run tools/fonts.py, or these words show in the visitor's own font.`);
}

/** index.html is a shell: words, links, search data and the QR code are written in from src/content.js. */
const content = () => ({
  name: 'khaoadda-content',
  buildStart: checkHindi,
  transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/<!--(\w+)-->/g, (all, key) => page()[key] ?? all) },
});

/** Start fetching the opening scene from the very first line of the page. */
const head = (version) => ({
  name: 'khaoadda-first',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      const live = Object.values(bundle ?? {}).find((c) => c.type === 'chunk' && c.facadeModuleId?.endsWith('/src/live.js'));
      const code = live ? [live.fileName, ...live.imports.filter((f) => !Object.values(bundle).find((c) => c.fileName === f)?.isEntry)] : [];
      return html.replace('/*first*/', `early(${JSON.stringify(FIRST)}, ${JSON.stringify(`?${version}`)}, ${JSON.stringify(code)});`);
    },
  },
});

export default defineConfig(({ command }) => {
  const version = command === 'build' ? fingerprint() : 'dev';
  return {
    base: './',
    plugins: [content(), head(version)],
    define: { __ART__: JSON.stringify(`?${version}`) },
    build: { target: 'es2022', assetsInlineLimit: 0, modulePreload: { polyfill: false }, chunkSizeWarningLimit: 900 },
  };
});
