import { expect, test } from '@playwright/test';
import { insurance, openBidRoom, price, returnToBidRoom } from './steps.js';

test('a person breaks a copy of the bid and the real bid stays the same', async ({ page }) => {
  await openBidRoom(page);
  await page.getByRole('link', { name: 'Try to break it' }).click();
  await expect(page.getByRole('heading', { name: 'Nothing is broken' })).toBeVisible();

  const priceSlider = page.getByLabel('Our price', { exact: true });
  await priceSlider.fill('240000');
  await expect(page.getByText('1 promise to check again, 7 safe')).toBeVisible();
  await priceSlider.press('ArrowRight');
  await expect(page.getByRole('heading', { name: '1 promise broken' })).toBeVisible();
  await expect(page.getByText('Our yearly sales must be at least 5 × 241,000 GBP.')).toBeVisible();

  await page.getByLabel('Our yearly sales').fill('1205000');
  await expect(page.getByRole('heading', { name: 'Nothing is broken' })).toBeVisible();
  await expect(page.getByText('Works from 210,000 GBP to 241,000 GBP')).toBeVisible();

  await page.getByRole('button', { name: 'Start again' }).click();
  await expect(page.getByText('8 of 8 promises safe')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start again' })).toBeDisabled();

  await returnToBidRoom(page);
  await expect(page.getByRole('link', { name: price })).toBeVisible();
});

test('it also works while the server does not answer', async ({ page }) => {
  await page.route('**/api/**', (route) => route.abort());
  await page.goto('/try-to-break');

  await page.getByLabel('Our cyber insurance').fill('500000');

  await expect(page.getByRole('heading', { name: '1 promise broken' })).toBeVisible();
  const promise = page.getByRole('listitem').filter({ hasText: insurance });
  await expect(promise.getByText('The buyer accepts another way')).toBeVisible();
});
