import { expect, test } from '@playwright/test';

test('unknown routes show the not-found page', async ({ page }) => {
  await page.goto('/this-page-does-not-exist');
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
});

test('customer workspace renders the shell with navigation and breadcrumbs', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Customer workspace' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toBeVisible();
  await expect(page.getByLabel('Organization')).toBeVisible();
});

test('the sidebar collapses and expands', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Collapse menu' }).click();
  await expect(page.getByRole('navigation', { name: 'Customer workspace' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Expand menu' }).click();
  await expect(page.getByRole('navigation', { name: 'Customer workspace' })).toBeVisible();
});

test('the client surface is guarded and redirects to login without a session', async ({ page }) => {
  await page.goto('/client');
  await expect(page).toHaveURL(/\/login\?next=%2Fclient|\/login\?next=\/client/);
});

test('the access-denied page explains the situation', async ({ page }) => {
  await page.goto('/access-denied');
  await expect(page.getByRole('heading', { name: 'You do not have access to this page' })).toBeVisible();
});
