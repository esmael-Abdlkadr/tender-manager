import { expect, test } from '@playwright/test';
import {
  approve,
  changeFact,
  finance,
  functions,
  insurance,
  openBidRoom,
  openPromise,
  price,
  returnToBidRoom,
} from './steps.js';

test('a bid goes from the first draft to ready, only with saved answers', async ({ page }) => {
  test.slow();
  await openBidRoom(page);

  await page.getByRole('button', { name: 'Write first draft' }).click();
  await expect(page.getByText('Not ready: 8 answers to approve')).toBeVisible();
  await openPromise(page, 'What is your total price?');
  for (const left of [7, 6, 5, 4, 3, 2, 1]) {
    await approve(page);
    await expect(page.getByText(`Not ready: ${left} answer`)).toBeVisible();
    await page.getByRole('link', { name: /^Next/ }).click();
  }
  await approve(page);

  await page.goto('/bid');
  await page.getByRole('button', { name: 'Use it in this bid' }).click();
  await expect(page.getByText('Not ready: 3 promises to check')).toBeVisible();
  for (const title of [price, functions, finance]) {
    await page.goto('/bid');
    await openPromise(page, title);
    await expect(page.getByRole('heading', { name: 'Suggested sentence' })).toBeVisible();
    await approve(page);
  }
  await expect(page.getByText('Not ready: new buyer file to read')).toBeVisible();

  await page.goto('/documents');
  await page.getByRole('button', { name: 'Add our example file' }).click();
  await page.getByRole('button', { name: 'Let the agent read it' }).click();
  await expect(page.getByRole('list', { name: 'Rules in this file' })).toBeInViewport();
  await page.getByRole('button', { name: 'Use 3 rules in this bid' }).click();
  await page.getByRole('link', { name: 'See what they hit' }).click();

  const rules = page.getByRole('region', { name: 'New rules without an answer' });
  for (const [title, answer] of [
    [/^Old finance data/, 'We move all old finance data before the first day.'],
    [/^Questions deadline/, 'We send all our questions before this day.'],
  ] as const) {
    const rule = rules
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { name: title }) });
    await rule.getByLabel('Our answer').fill(answer);
    await rule.getByRole('button', { name: 'Approve our answer' }).click();
    await expect(rule).toBeHidden();
  }
  await expect(page.getByText('New rules without an answer')).toBeHidden();

  await changeFact(page, 'Our cyber insurance', '2000000');
  await returnToBidRoom(page);
  await openPromise(page, insurance);
  await approve(page);
  await expect(page.getByText('Ready to send', { exact: true })).toBeVisible();
});
