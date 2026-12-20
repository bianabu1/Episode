import { expect, test } from '@playwright/test';

test('customer home renders with the dark design tokens applied', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();

  const canvas = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--ep-color-bg-canvas').trim(),
  );
  expect(canvas.toLowerCase()).toBe('#0a0c12');
});

test.describe('protected surfaces without a session', () => {
  test('studio admin redirects to login with the original path preserved', async ({ page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  });

  test('platform admin redirects to login with the original path preserved', async ({ page }) => {
    await page.goto('/platform');
    await expect(page).toHaveURL(/\/login\?next=%2Fplatform$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  });
});
