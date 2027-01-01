import { fileURLToPath } from 'node:url';
// Renders the PNG app icons in public/icons/ from the two SVGs beside this file. Usage: node scripts/make-icons.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const b = await chromium.launch(); const p = await b.newPage();
const S = fileURLToPath(new URL('.', import.meta.url)), O = fileURLToPath(new URL('../public/icons/', import.meta.url));
for (const [src, size, name] of [['icon-any.svg', 192, 'icon-192.png'], ['icon-any.svg', 512, 'icon-512.png'], ['icon-maskable.svg', 512, 'maskable-512.png'], ['icon-any.svg', 180, 'apple-touch-icon.png']]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<body style="margin:0;background:#07080a">${readFileSync(S + src, 'utf8').replace('<svg ', `<svg width="${size}" height="${size}" `)}</body>`);
  await p.screenshot({ path: O + name });
}
await b.close();
