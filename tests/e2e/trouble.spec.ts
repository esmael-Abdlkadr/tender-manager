import { setTimeout } from 'node:timers/promises';
import { expect, test } from '@playwright/test';
import { type Bid, bidSchema } from '@tender/contract';
import { approve, functions, openBidRoom, openPromise, price } from './steps.js';

test('two tabs on the first visit share one bid', async ({ context, page }) => {
  await context.route('**/api/visitors', async (route) => {
    const response = await route.fetch();
    await setTimeout(500);
    await route.fulfill({ response });
  });
  const secondTab = await context.newPage();

  await Promise.all([openBidRoom(page), openBidRoom(secondTab)]);
  await openPromise(page, price);
  await approve(page);
  await openPromise(secondTab, functions);
  await approve(secondTab);

  await expect(secondTab.getByText('Not ready: 1 promise to check')).toBeVisible();
});

test('the page says when it cannot read the bid', async ({ page }) => {
  await page.route('**/api/bids/*', (route) => route.fulfill({ status: 500, json: {} }));

  await page.goto('/');

  await expect(page.getByText('The server does not answer.')).toBeVisible();
});

test('the page stops waiting for a job that is gone', async ({ page }) => {
  let hasJob = true;
  await page.route('**/api/bids/*', async (route) => {
    const response = await route.fetch();
    const bid = bidSchema.parse(await response.json());
    await route.fulfill({ response, json: hasJob ? withOpenJob(bid) : bid });
  });
  await page.route('**/api/jobs/*', async (route) => {
    hasJob = false;
    await route.fulfill({ status: 404, json: { message: 'This job does not exist' } });
  });

  await openBidRoom(page);
  await openPromise(page, price);

  await expect(page.getByRole('button', { name: 'Write a new one' })).toBeEnabled();
  await approve(page);
});

function withOpenJob(bid: Bid): Bid {
  const job = { id: crypto.randomUUID(), state: 'waiting', failure: null } as const;
  return { ...bid, promises: bid.promises.map((promise) => ({ ...promise, job })) };
}

test('a file that cannot be removed gets a clear answer', async ({ page }) => {
  await page.route('**/api/uploads/*', (route) => route.abort());
  await page.goto('/documents');
  await expect(page.getByText('Server is ready')).toBeVisible();
  await page.getByLabel('Add a PDF').setInputFiles({
    name: 'notice.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7 public notice'),
  });

  await page.getByRole('button', { name: 'Remove notice.pdf' }).click();

  await expect(page.getByRole('alert')).toContainText('The server cannot be reached.');
  await expect(page.getByText('notice.pdf')).toBeVisible();
});

test('a file that the agent cannot open gets a clear answer', async ({ page }) => {
  await page.goto('/documents');
  await expect(page.getByText('Server is ready')).toBeVisible();
  await page.getByLabel('Add a PDF').setInputFiles({
    name: 'broken.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.7 broken'),
  });
  await page.getByRole('button', { name: 'Let the agent read it' }).click();

  await expect(page.getByText('The agent cannot open this PDF.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeEnabled();
});

test('the example file can fail to load and load again', async ({ page }) => {
  await page.route('**/example-buyer-file.pdf', (route) => route.abort());
  await page.goto('/documents');
  await expect(page.getByText('Server is ready')).toBeVisible();
  await page.getByRole('button', { name: 'Add our example file' }).click();
  await expect(page.getByText('The example file did not load.')).toBeVisible();

  await page.unroute('**/example-buyer-file.pdf');
  await page.getByRole('button', { name: 'Add our example file' }).click();

  await expect(page.getByText('Example, not from the buyer.pdf')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Let the agent read it' })).toBeEnabled();
});

test('a new file is on the screen at once', async ({ page }) => {
  await page.goto('/documents');
  const addExample = page.getByRole('button', { name: 'Add our example file' });
  await expect(addExample).toBeEnabled();
  await addExample.evaluate((button) => {
    button.scrollIntoView({ block: 'end' });
  });

  await addExample.click();

  await expect(page.getByRole('button', { name: 'Let the agent read it' })).toBeInViewport({
    ratio: 1,
  });
});

test('a team cannot have -5 people', async ({ page }) => {
  await openBidRoom(page);
  await page.getByRole('link', { name: 'Company facts' }).click();
  await page.getByRole('button', { name: 'Change Team size' }).click();
  const teamSize = page.getByLabel('Team size', { exact: true });
  await teamSize.fill('-5');

  await page.getByRole('button', { name: 'Save' }).click();

  await expect(teamSize).toBeFocused();
  await expect(teamSize).toHaveValue('-5');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('row', { name: /Team size/ })).toContainText('6');
});

test('the way back keeps the list of promises open', async ({ isMobile, page }) => {
  test.skip(!isMobile, 'Only a phone has the link back');
  await openBidRoom(page);
  await page.getByRole('link', { name: 'Promises' }).click();
  await openPromise(page, price);

  await page.getByRole('link', { name: 'All promises' }).click();

  await expect(page).toHaveURL('/bid/promises');
});

test('a new page starts at the top', async ({ isMobile, page }) => {
  test.skip(!isMobile, 'Only a phone scrolls the whole page');
  await openBidRoom(page);
  await page.getByRole('link', { name: 'Company facts' }).click();
  await page.getByText('Our cyber insurance').scrollIntoViewIfNeeded();

  await page.getByRole('link', { name: 'Bid room' }).click();

  await expect(page.getByRole('heading', { name: 'Bid room' })).toBeInViewport();
});

test('typed words stay when a person looks at the other tab', async ({ isMobile, page }) => {
  test.skip(isMobile, 'A phone shows one thing at a time');
  await openBidRoom(page);
  await openPromise(page, functions);
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('textbox').fill('Our software has every function that you need.');

  await page.getByRole('link', { name: 'Promises' }).click();

  await expect(page.getByRole('textbox')).toHaveValue(
    'Our software has every function that you need.',
  );
});
