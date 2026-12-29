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

  await page.getByRole('link', { name: 'Open buyer documents' }).click();
  await expect(page.getByRole('list').getByText('An updated version of Document 1')).toBeVisible();
  await expect(page.getByRole('button', { name: 'I read the new file' })).toBeDisabled();
  await page.getByRole('textbox', { name: 'What is different?' }).fill('Only the marks.');
  await page.getByRole('button', { name: 'I read the new file' }).click();
  await expect(page.getByText('Only the marks.')).toBeVisible();
  await expect(page.getByText('Ready to send')).toBeVisible();

  await page.reload();
  await expect(page.getByText('Ready to send')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download Word file' }).click();
  expect((await download).suggestedFilename()).toBe(
    'Finance system, The First Federation Trust.docx',
  );

  await page.goto('/bid');
  await page.getByRole('button', { name: 'Replay change' }).click();
  await expect(page.getByText('Not ready: 3 promises to check')).toBeVisible();
});

test('a number that is not a company fact cannot be approved', async ({ page }) => {
  await openBidRoom(page);
  await openPromise(page, price);
  await page.getByRole('button', { name: 'Edit' }).click();
  const sentence = page.getByRole('textbox', { name: 'Suggested sentence' });

  await sentence.fill('Our price is 225,000 GBP.');
  await expect(page.getByText('“225,000” is typed by hand')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();

  await sentence.fill('We ask 230,000 GBP for everything.');
  await approve(page);
  await expect(page.getByText('We ask 230,000 GBP for everything.')).toBeVisible();
});

test('a changed fact breaks the promise that uses it', async ({ page }) => {
  await openBidRoom(page);
  await openPromise(page, price);
  await approve(page);

  await changeFact(page, 'Our yearly sales', '900000');
  await expect(page.getByText('900,000 GBP')).toBeVisible();

  await returnToBidRoom(page);
  await openPromise(page, price);
  await expect(
    page.getByRole('status').getByText('Our yearly sales must be at least 5 × 230,000 GBP.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
});

test('the agent finds an honest answer for insurance below the limit', async ({ page }) => {
  await openBidRoom(page);
  await changeFact(page, 'Our cyber insurance', '500000');
  await expect(page.getByText('500,000 GBP')).toBeVisible();

  await returnToBidRoom(page);
  await openPromise(page, insurance);
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
  await page.getByRole('button', { name: 'Write a new one' }).click();

  await expect(page.getByRole('blockquote')).toContainText('prior to the award of the contract');
  await expect(page.getByText('another way is allowed')).toBeVisible();
  await expect(page.getByText(/^Saved answer of gemini/)).toBeVisible();
  await approve(page);
  await expect(page.getByText('another way is allowed')).toBeVisible();
});

test('an explanation goes away when a fact makes it false', async ({ page }) => {
  await openBidRoom(page);
  await openPromise(page, finance);
  await expect(page.getByText('We meet all of them')).toBeVisible();

  await changeFact(page, 'Credit score', '40');
  await returnToBidRoom(page);
  await openPromise(page, finance);

  await expect(page.getByText('Credit score must be above 50.')).toBeVisible();
  await expect(page.getByText('We meet all of them')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
});

test('saving a fact without a change opens no promise', async ({ page }) => {
  await openBidRoom(page);
  await changeFact(page, 'Team size', '6');

  await expect(page.getByText('Not ready: 3 promises to check')).toBeVisible();
});

test('a long fact keeps its button on the screen', async ({ page }) => {
  await openBidRoom(page);
  await changeFact(page, 'Past project', 'Finance system for a group of schools. '.repeat(10));

  const button = await page.getByRole('button', { name: 'Change Past project' }).boundingBox();
  expect(button?.width).toBeGreaterThanOrEqual(32);
  expect((button?.x ?? 0) + (button?.width ?? 0)).toBeLessThan(page.viewportSize()?.width ?? 0);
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

  await page.goto('/bid');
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

  await page.goto('/bid');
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

test('the activity keeps every step and the email to the team', async ({ page }) => {
  await openBidRoom(page);
  await openPromise(page, price);
  await approve(page);
  await changeFact(page, 'Our yearly sales', '900000');
  await page.goto('/bid/activity');

  await expect(page.getByText(`You approved: ${price}`)).toBeVisible();
  await expect(page.getByText('1,200,000 GBP → 900,000 GBP', { exact: true })).toBeVisible();
  await expect(page.getByText('It was not sent. Email is not connected here.')).toBeVisible();

  await page.getByText('1 promise broken: Finance system, The First Federation Trust').click();
  await expect(page.getByText('Broken: Our yearly sales must be at least')).toBeVisible();
});

test('a person approves a question to the buyer', async ({ page }) => {
  await page.goto('/documents');
  await expect(page.getByText('Server is ready')).toBeVisible();
  const question = page.getByRole('textbox', { name: 'Question to the buyer' });
  await expect(question).toHaveValue(/Where can we get the new version of the file\?/);

  await question.fill('Where is the new Document 1?');
  await page.getByRole('button', { name: 'Approve and send' }).click();

  await expect(page.getByText('You approved this question to the buyer')).toBeVisible();
  await page.getByRole('link', { name: 'See if it was sent' }).click();
  await expect(page.getByText('You approved a question to the buyer')).toBeVisible();
  await expect(page.getByText('It was not sent. Email is not connected here.')).toBeVisible();
});

test('a person writes the first draft when the agent is not there', async ({ page }) => {
  await openBidRoom(page);
  await changeFact(page, 'Our yearly sales', '1250000');
  await returnToBidRoom(page);
  await page.getByRole('button', { name: 'Write first draft' }).click();

  await expect(page.getByRole('heading', { name: 'First draft' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Write first draft' })).toBeDisabled();
  await expect(page.getByText('You can write the answers yourself.')).toBeVisible();
  await expect(page.getByText('Not ready: 8 answers to approve')).toBeVisible();
  await expect(page.getByText('The buyer published a new notice')).toBeHidden();

  await openPromise(page, 'What is your total price?');
  const sentence = page.getByRole('textbox', { name: 'Your sentence' });
  await expect(page.getByRole('button', { name: 'Approve' })).toBeDisabled();
  await sentence.fill('We ask 199,000 GBP.');
  await expect(page.getByText('“199,000” is typed by hand')).toBeVisible();
  await sentence.fill('We ask £230,000, and our team of 6 is included.');
  await approve(page);
  await expect(page.getByText('Not ready: 7 answers to approve')).toBeVisible();

  await page.goto('/bid');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Not ready: 7 answers to approve')).toBeVisible();
  await expect(page.getByText('We ask 230,000 GBP, and our team of 6 is included.')).toBeVisible();

  await page.getByRole('link', { name: 'Try to break it' }).click();
  await expect(page.getByText('7 questions without an answer, 1 safe')).toBeVisible();
  await returnToBidRoom(page);

  await page.getByRole('button', { name: 'Replay change' }).click();
  await expect(page.getByText('Not ready: 3 promises to check')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Impact map' })).toBeVisible();
});

test('the buyer changes the rules after a person approved every answer', async ({ page }) => {
  await openBidRoom(page);
  await changeFact(page, 'Our yearly sales', '1260000');
  await returnToBidRoom(page);
  await page.getByRole('button', { name: 'Write first draft' }).click();
  await expect(page.getByText('Not ready: 8 answers to approve')).toBeVisible();

  for (const left of [7, 6, 5, 4, 3, 2, 1]) {
    await page.goto('/bid');
    await page.getByRole('listitem').filter({ hasText: 'No answer yet' }).first().click();
    await page.getByRole('textbox', { name: 'Your sentence' }).fill('Yes, we can do this.');
    await approve(page);
    await expect(page.getByText(`Not ready: ${left} answer`)).toBeVisible();
  }
  await page.goto('/bid');
  await page.getByRole('listitem').filter({ hasText: 'No answer yet' }).click();
  await page.getByRole('textbox', { name: 'Your sentence' }).fill('Yes, we send it on time.');
  await approve(page);
  await expect(page.getByText('Not ready: new notice from the buyer')).toBeVisible();
  await expect(page.getByText('Review complete')).toBeVisible();
  await expect(
    page.getByRole('complementary', { name: 'Bid agent' }).getByText('a new notice'),
  ).toBeVisible();

  await page.goto('/bid');
  await page.getByRole('button', { name: 'Use it in this bid' }).click();

  await expect(page.getByRole('heading', { name: 'The buyer changed the rules' })).toBeVisible();
  await expect(page.getByText('Not ready: 3 promises to check')).toBeVisible();
});
