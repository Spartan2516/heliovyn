import { expect, item, open, test } from './helpers';

test('simulates the example room straight away', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { name: 'Checked spot' })).toBeVisible();
  await expect(page.locator('.spot-reading .big')).toHaveText(/\d+ h \d+ min/);
  await expect(page.getByText('Room average')).toBeVisible();

  // Midsummer sun is too high to reach the spot.
  await page.getByRole('button', { name: 'Summer' }).click();
  await expect(page.locator('.spot-reading .big')).toHaveText('No direct sun');
  await expect(page.getByLabel('Date')).toHaveValue('2026-06-21');

  await page.getByRole('radio', { name: 'Whole day' }).check();
  await expect(page.getByText('Direct sun on Jun 21')).toBeVisible();
  await page.getByRole('radio', { name: '3D' }).check();
  await expect(page.getByRole('slider', { name: /3D view/ })).toBeVisible();
});

test('goes from an empty room to a recommended place', async ({ page }) => {
  await open(page, 'room');
  await page.locator('.room-button').click();
  await page.getByRole('button', { name: 'New room' }).click();
  await expect(page.locator('.room-button')).toContainText('My room');

  await page.getByLabel('Name').fill('Test flat');
  await page.getByLabel('Width').first().fill('5 m');
  await page.getByLabel('Width').first().press('Enter');
  await expect(page.getByLabel('Width').first()).toHaveValue('16′ 5″');
  await page.getByLabel('City').selectOption('Seattle, USA');
  await page.getByLabel('Add furniture').selectOption('desk');
  await expect(item(page, /^Desk,/)).toBeVisible();
  await expect(page.getByText('Saved on this device')).toBeVisible();

  await page.getByRole('link', { name: 'Placement' }).click();
  await expect(page.getByRole('heading', { name: 'Suggested places' })).toBeVisible();
  await expect(page.locator('.places > li')).toHaveCount(3);
  await expect(page.locator('.current')).toContainText('Where it is now');
  await page.getByRole('button', { name: 'Move it here' }).click();
  await expect(page.getByRole('button', { name: 'It is here now' })).toBeDisabled();
  await expect(page.locator('.current')).toContainText('Where it was');

  // Everything is still there after a reload.
  await page.waitForTimeout(600);
  await page.goto('./#/room');
  await page.reload();
  await expect(page.locator('.room-button')).toContainText('Test flat');
  await expect(item(page, /^Desk,/)).toBeVisible();
});

test('shows seasons and compares rooms', async ({ page }) => {
  await open(page, 'seasons');
  await expect(
    page.getByRole('heading', { name: 'Student bedroom through the year' }),
  ).toBeVisible();
  await expect(page.locator('.season-grid article')).toHaveCount(4);
  await expect(page.locator('.mini-mark')).toHaveCount(4);
  await expect(page.getByRole('img', { name: /through 2026: \d+ days/ })).toBeVisible();

  await page.getByRole('link', { name: 'Compare' }).click();
  await page.getByLabel('Second room').selectOption({ label: 'Plant and reading room (example)' });
  await expect(page.getByRole('columnheader', { name: 'Plant and reading room' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Room average/ })).toContainText(/\d/);
  await expect(page.getByRole('row', { name: /Best place for a/ })).toContainText(
    'allowed positions',
  );
  await expect(page.locator('.share path')).toHaveCount(2);
});
