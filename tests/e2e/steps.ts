import { expect, type Page } from '@playwright/test';

export const price = 'Our price is 230,000 GBP';
export const functions = 'Our software has all needed functions';
export const finance = 'We pass the finance check';
export const insurance = 'We have the cyber insurance';

export async function openBidRoom(page: Page): Promise<void> {
  await page.goto('/bid');
  await expect(page.getByText('Server is ready')).toBeVisible();
}

export async function openPromise(page: Page, title: string): Promise<void> {
  await page.getByRole('link', { name: title }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

export async function returnToBidRoom(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Bid room' }).click();
  await expect(page.getByRole('heading', { name: 'Bid room' })).toBeVisible();
}

export async function approve(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Safe. Nothing changed after you approved it.')).toBeVisible();
}

export async function changeFact(page: Page, title: string, value: string): Promise<void> {
  await page.getByRole('link', { name: 'Company facts', exact: true }).click();
  await page.getByRole('button', { name: `Change ${title}` }).click();
  await page.getByLabel(title, { exact: true }).fill(value);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('button', { name: `Change ${title}` })).toBeVisible();
}
