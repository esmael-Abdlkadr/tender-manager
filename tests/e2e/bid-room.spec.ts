import { expect, type Page, test } from '@playwright/test';

const price = 'Our price is 230,000 GBP';
const functions = 'Our software has all needed functions';
const finance = 'We pass the finance check';
const insurance = 'We have the cyber insurance';

async function openBidRoom(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByText('Server is ready')).toBeVisible();
}

async function openPromise(page: Page, title: string): Promise<void> {
  await page.getByRole('link', { name: title }).click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
}

async function returnToBidRoom(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Bid room' }).click();
  await expect(page.getByRole('heading', { name: 'Bid room' })).toBeVisible();
}

async function approve(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByText('Safe. Nothing changed after you approved it.')).toBeVisible();
}

test('a person answers the change of 15 December and replays it', async ({ page }) => {
  await openBidRoom(page);
  await expect(page.getByText('Not ready: 3 promises to check')).toBeVisible();

  await openPromise(page, price);
  await approve(page);
  await page.getByRole('link', { name: `Next: ${functions}` }).click();
  await approve(page);
  await page.getByRole('link', { name: `Next: ${finance}` }).click();
  await approve(page);
  await expect(page.getByText('Not ready: new buyer file to read')).toBeVisible();

  await page.getByRole('link', { name: 'Buyer documents' }).click();
  await expect(page.getByText('An updated version of Document 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'I read the new file' })).toBeDisabled();
  await page.getByRole('textbox', { name: 'What is different?' }).fill('Only the marks.');
  await page.getByRole('button', { name: 'I read the new file' }).click();
  await expect(page.getByText('Only the marks.')).toBeVisible();
  await expect(page.getByText('Ready to send')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Ready to send')).toBeVisible();

  await page.goto('/');
  await page.getByRole('button', { name: 'Replay change' }).click();
  await expect(page.getByText('Not ready: 3 promises to check')).toBeVisible();
});

test('a number that is not a company fact cannot be approved', async ({ page }) => {
  await openBidRoom(page);
  await openPromise(page, price);
  await page.getByRole('button', { name: 'Edit' }).click();
  const sentence = page.getByRole('textbox', { name: 'Suggested sentence' });

  await sentence.fill('Our price is 225,000 GBP.');
  await expect(page.getByText('225,000 is not in your company facts.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();

  await sentence.fill('We ask 230,000 GBP for everything.');
  await approve(page);
  await expect(page.getByText('We ask 230,000 GBP for everything.')).toBeVisible();
});

test('a changed fact breaks the promise that uses it', async ({ page }) => {
  await openBidRoom(page);
  await openPromise(page, price);
  await approve(page);

  await page.getByRole('link', { name: 'Company facts' }).click();
  await page.getByRole('button', { name: 'Change Our yearly sales' }).click();
  await page.getByRole('spinbutton', { name: 'Our yearly sales' }).fill('900000');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('900,000 GBP')).toBeVisible();

  await returnToBidRoom(page);
  await openPromise(page, price);
  await expect(page.getByText('Our yearly sales must be at least 5 × 230,000 GBP.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
});

test('the agent finds an honest answer for insurance below the limit', async ({ page }) => {
  await openBidRoom(page);
  await page.getByRole('link', { name: 'Company facts' }).click();
  await page.getByRole('button', { name: 'Change Our cyber insurance' }).click();
  await page.getByRole('spinbutton', { name: 'Our cyber insurance' }).fill('500000');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('500,000 GBP')).toBeVisible();

  await returnToBidRoom(page);
  await openPromise(page, insurance);
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
  await page.getByRole('button', { name: 'Write a new one' }).click();

  await expect(page.getByRole('blockquote')).toContainText('prior to the award of the contract');
  await expect(page.getByText('another way is allowed')).toBeVisible();
  await expect(page.getByText(/^Saved answer of gemini/)).toBeVisible();
  await approve(page);
});

test('the page says when the agent cannot write', async ({ page }) => {
  await openBidRoom(page);
  await openPromise(page, price);

  await page.getByRole('button', { name: 'Write a new one' }).click();

  await expect(page.getByText('The agent is not connected here.')).toBeVisible();
  await expect(page.getByRole('blockquote')).toContainText('230,000 GBP');
  await approve(page);
});

test('two tabs approve the same promise only once', async ({ context, page }) => {
  await openBidRoom(page);
  await openPromise(page, price);
  const secondTab = await context.newPage();
  await openBidRoom(secondTab);
  await openPromise(secondTab, price);
  await approve(secondTab);

  await page.getByRole('button', { name: 'Approve' }).click();

  await expect(page.getByText('Safe. Nothing changed after you approved it.')).toBeVisible();
  await expect(page.getByText('Not ready: 2 promises to check')).toBeVisible();
});

test('the bid is on the page before the server wakes up', async ({ page }) => {
  const awake = Promise.withResolvers<undefined>();
  await page.route('**/api/**', async (route) => {
    await awake.promise;
    await route.continue();
  });

  await page.goto('/');
  await openPromise(page, price);
  await page.getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('button', { name: 'Saving' })).toBeVisible();

  awake.resolve(undefined);
  await expect(page.getByText('Not ready: 2 promises to check')).toBeVisible();
});

test('an old answer from the server never hides a new approval', async ({ page }) => {
  const oldBidIsRead = Promise.withResolvers<undefined>();
  const approvalIsSaved = Promise.withResolvers<undefined>();
  await page.route(
    '**/api/bids/*',
    async (route) => {
      const response = await route.fetch();
      oldBidIsRead.resolve(undefined);
      await approvalIsSaved.promise;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  await page.route('**/api/bids/*/promises/*/approve', async (route) => {
    await oldBidIsRead.promise;
    const response = await route.fetch();
    await route.fulfill({ response });
    approvalIsSaved.resolve(undefined);
  });

  await page.goto('/');
  await openPromise(page, price);
  await page.getByRole('button', { name: 'Approve' }).click();

  await expect(page.getByText('Not ready: 2 promises to check')).toBeVisible();
});

test('the approve button never covers the sentence', async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 560 });
  await openBidRoom(page);
  await openPromise(page, finance);

  const sentence = await page.getByRole('blockquote').boundingBox();
  const button = await page.getByRole('button', { name: 'Approve' }).boundingBox();

  expect(button?.y).toBeGreaterThanOrEqual((sentence?.y ?? 0) + (sentence?.height ?? 0));
});
