// Draws the PNG icons and the social image from the SVG mark.
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const svg = await readFile('public/icons/icon.svg', 'utf8');
const square = svg.replace(' rx="7"', '');
const browser = await chromium.launch();
const page = await browser.newPage();
await mkdir('public/icons', { recursive: true });
async function render(name, size, markup, transparent = false) {
  await page.setViewportSize({ width: size[0], height: size[1] });
  await page.setContent(
    `<style>*{margin:0}body{display:grid;place-items:center;height:100vh}</style>${markup}`,
  );
  await page.screenshot({ path: `public/icons/${name}`, omitBackground: transparent });
}
const at = (source, px) => source.replace('<svg ', `<svg width="${px}" height="${px}" `);
await render('icon-192.png', [192, 192], at(svg, 192), true);
await render('icon-512.png', [512, 512], at(svg, 512), true);
await render(
  'maskable-512.png',
  [512, 512],
  `<style>body{background:#faf7f0}</style>${at(square, 420)}`,
);
await render('apple-touch-icon.png', [180, 180], at(square, 180));
await browser.close();
