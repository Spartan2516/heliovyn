import { expect, test as base, type Page } from '@playwright/test';

/** Fails a test if the page logs an error, and starts every test on the same date. */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });
    await page.clock.setFixedTime(new Date('2026-12-21T15:00:00Z'));
    await use(page);
    expect(problems).toEqual([]);
  },
});

export { expect };

export const open = async (page: Page, tab = 'sunlight') => {
  await page.goto(`./#/${tab}`);
  await expect(page.getByRole('link', { name: 'Heliovyn' })).toBeVisible();
};

export const item = (page: Page, name: string | RegExp) =>
  page.getByRole('group', { name: /^Floor plan/ }).getByRole('button', { name });

export const box = async (page: Page, name: string | RegExp) => {
  const bounds = await item(page, name).boundingBox();
  if (!bounds) throw new Error(`${String(name)} is not visible`);
  return bounds;
};
