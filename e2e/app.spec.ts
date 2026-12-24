import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { box, expect, item, open, test } from './helpers';

const TABS = ['room', 'sunlight', 'placement', 'seasons', 'compare'];

test('has no detectable accessibility problems', async ({ page }) => {
  for (const tab of TABS) {
    await open(page, tab);
    await page.waitForTimeout(500);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${tab}: ${v.id} ${v.nodes[0]?.html ?? ''}`)).toEqual([]);
  }
  await page.locator('.room-button').click();
  const { violations } = await new AxeBuilder({ page }).include('dialog').analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
});

test('never scrolls sideways', async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const tab of TABS) {
      await open(page, tab);
      const overflow = () =>
        page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await expect.poll(overflow, `${tab} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});

test('drags, resizes and undoes on the plan', async ({ page }) => {
  await open(page, 'room');
  const before = await box(page, /^Computer desk/);
  await page.mouse.move(before.x + 20, before.y + 15);
  await page.mouse.down();
  await page.mouse.move(before.x - 40, before.y + 45, { steps: 8 });
  await page.mouse.up();
  const after = await box(page, /^Computer desk/);
  expect(after.x).toBeLessThan(before.x - 35);
  expect(after.y).toBeGreaterThan(before.y + 15);
  await expect(page.getByText('Saved on this device')).toBeVisible();

  const handle = await page.locator('.furniture .handle circle').last().boundingBox();
  if (!handle) throw new Error('No resize handle');
  const corner = { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 };
  await page.mouse.move(corner.x, corner.y);
  await page.mouse.down();
  await page.mouse.move(corner.x + 30, corner.y, { steps: 6 });
  await page.mouse.up();
  const wider = await page.locator('.furniture.selected .body').boundingBox();
  expect(wider?.width).toBeGreaterThan(before.width + 10);

  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.locator('.plan > svg').click({ position: { x: 5, y: 5 } });
  expect((await box(page, /^Computer desk/)).x).toBeCloseTo(before.x, 0);
});

test('moves a window along its wall and onto another', async ({ page }) => {
  await open(page, 'room');
  const start = await box(page, /^Window 1/);
  const room = await page.locator('.plan .wall').boundingBox();
  if (!room) throw new Error('No walls');
  await expect(item(page, /^Window 1, facing south/)).toBeVisible();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(room.x + room.width / 2, room.y + room.height / 2, { steps: 4 });
  await page.mouse.move(room.x + room.width - 3, room.y + room.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(item(page, /^Window 1, facing west/)).toBeVisible();
});

test('works from the keyboard', async ({ page }) => {
  await open(page, 'room');
  const desk = item(page, /^Computer desk/);
  const before = await desk.getAttribute('aria-label');
  await desk.focus();
  await page.keyboard.press('ArrowRight');
  await expect(desk).not.toHaveAttribute('aria-label', before ?? '');
  await page.keyboard.press('r');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await expect(desk).toHaveAttribute('aria-label', before ?? '');
  await desk.focus();
  await page.keyboard.press('Delete');
  await expect(desk).toHaveCount(0);

  const time = page.getByRole('slider', { name: 'Time of day' });
  await time.focus();
  await page.keyboard.press('Home');
  await expect(time).toHaveAttribute('aria-valuetext', /^7:1\d AM/);
  await page.keyboard.press('PageUp');
  await expect(time).toHaveAttribute('aria-valuetext', /^8:1\d AM, sun \d+ degrees high/);
});

test('plays the day', async ({ page }) => {
  await open(page);
  const time = page.getByRole('slider', { name: 'Time of day' });
  const before = await time.getAttribute('aria-valuenow');
  await page.getByRole('button', { name: /^Play the day/ }).click();
  await expect(time).not.toHaveAttribute('aria-valuenow', before ?? '');
  await page.getByRole('button', { name: 'Pause' }).click();
  const stopped = await time.getAttribute('aria-valuenow');
  await page.waitForTimeout(200);
  await expect(time).toHaveAttribute('aria-valuenow', stopped ?? '');
});

test('explains invalid input and keeps the last good value', async ({ page }) => {
  await open(page, 'room');
  const width = page.getByLabel('Width').first();
  await width.fill('wide');
  await width.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Try a length');
  await width.fill('500 ft');
  await width.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Use 4′ 11″ to 65′ 7½″');
  await width.press('Escape');
  await expect(width).toHaveValue('11′ 9½″');

  await page.getByRole('link', { name: 'Placement' }).click();
  await page.getByLabel('End of period 1').fill('08:00');
  await expect(page.getByRole('alert')).toContainText('must end after it starts');
  await page.getByLabel('End of period 1').fill('12:00');
  await expect(page.locator('.places > li')).toHaveCount(3);
});

test('answers different goals and explains when nothing fits', async ({ page }) => {
  await open(page, 'placement');
  const first = page.locator('.places > li').first();
  await expect(first).toContainText('min of sun');
  await page.getByLabel('Goal').selectOption({ label: 'Sunny morning reading spot' });
  await expect(page.getByLabel('Start of period 1')).toHaveValue('07:00');
  await expect(first).toContainText(/\dh? .*of sun/);
  await expect(first).toContainText('more than where it was');
  await page.getByLabel('Plan for the whole year').check();
  await expect(first).toContainText('a day on average');

  await page.getByLabel('Space around other furniture').fill('2 m');
  await page.getByLabel('Space around other furniture').press('Enter');
  await expect(page.getByText('No position follows all the rules')).toBeVisible();
});

test('handles custom coordinates, polar night and clock changes', async ({ page }) => {
  await open(page, 'room');
  await page.getByLabel('City').selectOption({ label: 'Other: enter coordinates' });
  await page.getByLabel('Latitude').fill('78.2');
  await page.getByLabel('Latitude').press('Enter');
  await page.getByRole('link', { name: 'Sunlight' }).click();
  await expect(page.getByText('The sun does not rise here on this date.')).toBeVisible();
  await page.getByRole('button', { name: 'Summer' }).click();
  await expect(page.getByText('The sun does not set here on this date.')).toBeVisible();
  await page.getByLabel('Date').fill('2026-03-08');
  await expect(page.getByText('Clocks go forward by 1 h')).toBeVisible();
});

test('exports, imports, duplicates and deletes rooms', async ({ page }) => {
  await open(page, 'room');
  await page.getByRole('button', { name: 'Save a copy' }).click();
  await expect(page.getByText('Saved on this device')).toBeVisible();
  await page.locator('.room-button').click();
  const dialog = page.getByRole('dialog');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Export Student bedroom' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^heliovyn-student-bedroom-.*\.json$/);
  const file = await readFile(await download.path(), 'utf8');

  await dialog.getByRole('button', { name: 'Duplicate Student bedroom' }).click();
  await expect(dialog.getByText('Student bedroom copy', { exact: true })).toBeVisible();
  const upload = (name: string, text: string) =>
    dialog.locator('input[type=file]').setInputFiles({
      name,
      mimeType: 'application/json',
      buffer: Buffer.from(text),
    });
  await upload('room.json', file.replaceAll('Student bedroom', 'Imported room'));
  await expect(dialog.getByText('Added “Imported room”.')).toBeVisible();
  await upload('bad.json', '{"app":"other"}');
  await expect(dialog.getByText('not a Heliovyn room file')).toBeVisible();

  await dialog.getByRole('button', { name: 'Delete Imported room' }).click();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Delete Imported room' })).toHaveCount(0);

  await dialog.getByRole('button', { name: 'Delete all data' }).click();
  await dialog.getByRole('button', { name: 'Delete everything' }).click();
  await expect(dialog.getByText('All local data was deleted.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Example room')).toBeVisible();
  await page.locator('.room-button').click();
  await expect(page.getByText('Rooms you make or change are saved here')).toBeVisible();
});

test('switches to metric and remembers it', async ({ page }) => {
  await open(page, 'room');
  await page.getByRole('button', { name: 'Help' }).click();
  await page.getByRole('radio', { name: 'Metres' }).check();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByLabel('Width').first()).toHaveValue('3.60 m');
  await page.waitForTimeout(200);
  await page.reload();
  await expect(page.getByLabel('Width').first()).toHaveValue('3.60 m');
});

test('keeps working when storage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('Blocked', 'SecurityError');
    };
  });
  await open(page, 'placement');
  await expect(page.getByText('not letting Heliovyn save')).toBeVisible();
  await expect(page.locator('.places > li')).toHaveCount(3);
});

test('works offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(
    browserName !== 'chromium',
    'Playwright only takes service workers offline in Chromium',
  );
  await open(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.spot-reading .big')).toHaveText(/\d+ h/);
  await page.getByRole('link', { name: 'Placement' }).click();
  await expect(page.locator('.places > li')).toHaveCount(3);
});

test('is installable', async ({ page, request, baseURL }) => {
  await open(page);
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const url = new URL(href ?? '', baseURL);
  const manifest = (await (await request.get(url.href)).json()) as {
    start_url: string;
    display: string;
    icons: { src: string; sizes: string }[];
  };
  expect(new URL(manifest.start_url, url).pathname).toBe('/heliovyn/');
  expect(manifest.display).toBe('standalone');
  for (const icon of manifest.icons) {
    expect((await request.get(new URL(icon.src, url).href)).ok(), icon.src).toBe(true);
  }
});

test('makes no requests to other sites', async ({ page, baseURL }) => {
  const foreign: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith(new URL(baseURL ?? '').origin) && !/^(data|blob):/.test(r.url())) {
      foreign.push(r.url());
    }
  });
  for (const tab of TABS) await open(page, tab);
  await page.waitForTimeout(500);
  expect(foreign).toEqual([]);
});
