import { expect, test } from '@playwright/test';

test('the menu opens the results', async ({ page }) => {
  await page.goto('/bid');
  await page.getByRole('link', { name: 'Results' }).click();

  await expect(page).toHaveURL('/results');
  await expect(page.getByRole('heading', { name: 'Results' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Final test, 1 of 4 tenders' })).toBeVisible();
});
