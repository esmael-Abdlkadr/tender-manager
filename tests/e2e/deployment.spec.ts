import { type Browser, expect, type Page, test } from '@playwright/test';

const notice = {
  name: 'notice.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.7 public notice'),
};

async function openPage(page: Page): Promise<void> {
  await page.goto('/documents');
  await expect(page.getByRole('status')).toHaveText('Server is ready');
}

async function openAsNewVisitor(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await openPage(page);
  return page;
}

test('a file survives a reload and can be removed', async ({ page }) => {
  await openPage(page);
  await page.getByLabel('Add a PDF').setInputFiles(notice);
  await expect(page.getByText(notice.name)).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: `Remove ${notice.name}` }).click();

  await expect(page.getByText('No files yet.')).toBeVisible();
});

test('a file that is not a PDF gets a clear answer', async ({ page }) => {
  await openPage(page);
  await page.getByLabel('Add a PDF').setInputFiles({ ...notice, buffer: Buffer.from('hello') });

  await expect(page.getByRole('alert')).toHaveText('Send one PDF file');
});

test('two visitors never see the same files', async ({ browser }) => {
  const first = await openAsNewVisitor(browser);
  const second = await openAsNewVisitor(browser);

  await first.getByLabel('Add a PDF').setInputFiles(notice);
  await expect(first.getByText(notice.name)).toBeVisible();
  await second.reload();

  await expect(second.getByText('No files yet.')).toBeVisible();
});

test('the page works while the server is still waking up', async ({ page }) => {
  const awake = Promise.withResolvers<undefined>();
  await page.route('**/api/**', async (route) => {
    await awake.promise;
    await route.continue();
  });

  await page.goto('/documents');
  await expect(page.getByRole('heading', { name: 'Buyer documents' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Waking up the server');

  awake.resolve(undefined);
  await expect(page.getByRole('status')).toHaveText('Server is ready');
});

const pages = ['Bid room', 'New tenders', 'Company facts', 'Try to break it', 'Results'];

test('the console stays clean', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });

  await openPage(page);
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await expect(page.getByRole('heading', { name: /I need your yes/, level: 1 })).toBeVisible();
  for (const name of pages) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  }

  expect(errors).toEqual([]);
});

test('an unknown address shows our own page', async ({ page }) => {
  await page.goto('/no/such/page');

  await expect(page.getByRole('heading', { name: 'This page does not exist' })).toBeVisible();
});

test('private answers are never cached', async ({ request }) => {
  const response = await request.post('/api/visitors');

  expect(response.headers()['cache-control']).toBe('no-store');
});

test('the timer needs the right secret', async ({ isMobile, request }) => {
  test.skip(isMobile, 'The timer asks the real tender site, so it runs once');
  const runTimer = (secret: string) =>
    request.post('/api/timer', { headers: { authorization: `Bearer ${secret}` } });

  expect((await runTimer('wrong')).status()).toBe(401);

  const secret = process.env.TIMER_SECRET;
  test.skip(!secret, 'TIMER_SECRET is not set');
  expect((await runTimer(secret ?? '')).status()).toBe(202);
});
