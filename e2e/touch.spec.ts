import { box, expect, open, test } from './helpers';

test.skip(({ hasTouch, browserName }) => !hasTouch || browserName !== 'chromium');

test('drags furniture with one finger and zooms with two', async ({ page, context }) => {
  await open(page, 'room');
  await page.locator('.plan').scrollIntoViewIfNeeded();
  const session = await context.newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: [number, number][]) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(([x, y], id) => ({ x, y, id })),
    });
  const before = await box(page, /^Computer desk/);
  const x = before.x + before.width / 2;
  const y = before.y + before.height / 2;
  await touch('touchStart', [[x, y]]);
  for (let i = 1; i <= 6; i++) await touch('touchMove', [[x, y + i * 8]]);
  await touch('touchEnd', []);
  await expect
    .poll(async () => (await box(page, /^Computer desk/)).y)
    .toBeGreaterThan(before.y + 30);

  const walls = page.locator('.plan .wall');
  const size = async () => (await walls.boundingBox())?.width ?? 0;
  const wide = await size();
  const plan = await page.locator('.plan').boundingBox();
  if (!plan) throw new Error('No plan');
  const cx = plan.x + plan.width / 2;
  const cy = plan.y + plan.height - 24;
  await touch('touchStart', [[cx - 30, cy]]);
  await touch('touchStart', [
    [cx - 30, cy],
    [cx + 30, cy],
  ]);
  for (let i = 1; i <= 5; i++) {
    await touch('touchMove', [
      [cx - 30 - i * 8, cy],
      [cx + 30 + i * 8, cy],
    ]);
  }
  await touch('touchEnd', []);
  await expect.poll(size).toBeGreaterThan(wide * 1.5);
});
