// Takes the README screenshots from the built app. Run `npm run build` first.
import { mkdir } from 'node:fs/promises';
import { chromium, devices } from '@playwright/test';
import { preview } from 'vite';

const server = await preview({ preview: { port: 4175, strictPort: true } });
const base = 'http://localhost:4175/heliovyn/';
const folder = 'docs/images';
await mkdir(folder, { recursive: true });
const browser = await chromium.launch();

/** Opens an example on a fixed date, then prepares and takes one picture. */
async function shoot(name, { tab, example, date = '2026-12-21', options, prepare, target }) {
  const context = await browser.newContext({
    viewport: { width: 1360, height: 850 },
    deviceScaleFactor: 2,
    locale: 'en-US',
    ...options,
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(`${date}T15:00:00Z`));
  await page.goto(`${base}#/${tab}`);
  if (example) {
    await page.locator('.room-button').click();
    await page.getByRole('dialog').getByRole('button', { name: example }).click();
  }
  await prepare?.(page);
  await page.evaluate(() => document.activeElement?.blur());
  await page.waitForTimeout(700);
  const path = target ?? `${folder}/${name}.png`;
  await page.screenshot({ path });
  await context.close();
}

await Promise.all([
  shoot('sunlight', { tab: 'sunlight' }),
  shoot('placement', { tab: 'placement' }),
  shoot('three', {
    tab: 'sunlight',
    example: 'Plant and reading room',
    date: '2026-03-20',
    prepare: async (page) => {
      await page.getByRole('radio', { name: '3D' }).check();
      const time = page.getByRole('slider', { name: 'Time of day' });
      await time.focus();
      await page.keyboard.press('Home');
      for (let i = 0; i < 2; i++) await page.keyboard.press('PageUp');
    },
  }),
  shoot('editor', {
    tab: 'room',
    example: 'Apartment living room',
    prepare: async (page) => {
      await page.getByRole('button', { name: /^Sofa,/ }).click({ position: { x: 20, y: 60 } });
      await page.getByRole('radio', { name: 'Whole day' }).check();
    },
  }),
  shoot('seasons', { tab: 'seasons', options: { viewport: { width: 1360, height: 900 } } }),
  shoot('compare', { tab: 'compare', options: { viewport: { width: 1360, height: 1130 } } }),
  shoot('phone', { tab: 'placement', options: devices['Pixel 7'] }),
  shoot('social', {
    tab: 'sunlight',
    options: { viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 },
    target: 'public/icons/social.png',
  }),
]);
await browser.close();
await server.close();
