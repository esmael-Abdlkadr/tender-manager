import { expect, test } from '@playwright/test';
import type { Scout } from '@tender/contract';
import { finance } from './steps.js';

test('a person opens what waits for them', async ({ page }) => {
  await page.goto('/today');
  await expect(page.getByText('Server is ready')).toBeVisible();

  await page.getByRole('link', { name: finance }).click();

  await expect(page.getByRole('heading', { name: finance })).toBeVisible();
});

test('a person changes the goal and it stays', async ({ page }) => {
  await page.goto('/today');
  const amount = page.getByLabel('Highest contract value in GBP');
  await expect(amount).toHaveValue('500,000');
  await expect(page.getByRole('button', { name: 'Change goal' })).toBeHidden();

  await amount.fill('999');
  await expect(page.getByRole('button', { name: 'Change goal' })).toBeDisabled();
  await amount.fill('1000');
  await expect(amount).toHaveValue('1,000');
  await page.getByRole('button', { name: 'Change goal' }).click();

  await expect(page.getByText('No open tender fits this goal.')).toBeVisible();
  await page.reload();
  await expect(amount).toHaveValue('1,000');
  await expect(page.getByText('No open tender fits this goal.')).toBeVisible();
});

test('a person sees why the agent says no', async ({ isMobile, page }) => {
  await page.route('**/api/scout', (route) => route.fulfill({ json: scout }));
  await page.goto('/today');

  await page.getByRole('link', { name: /Do not bid Payroll software/ }).click();

  const tender = page.getByRole('complementary', { name: 'Tender' });
  await expect(tender.getByRole('heading', { name: 'Do not bid' })).toBeVisible();
  await expect(tender.getByText('Our yearly sales must be at least 3,000,000 GBP.')).toBeVisible();
  await expect(tender.getByText('a minimum annual turnover of £3 million')).toBeVisible();

  if (isMobile) {
    await tender.getByRole('link', { name: 'All tenders' }).click();
  }
  await expect(
    page.getByRole('link', { name: /Read the file first Library system/ }),
  ).toBeVisible();
});

for (const path of ['scout', 'visitors']) {
  test(`a person sees that the tenders did not load when /api/${path} fails`, async ({ page }) => {
    await page.route(`**/api/${path}`, (route) => route.fulfill({ status: 500, json: {} }));
    await page.goto('/today');

    await expect(page.getByText('The tenders cannot be shown.')).toBeVisible();
    await expect(page.getByRole('link', { name: finance })).toBeVisible();
  });
}

const library = {
  id: 'ocds-library',
  title: 'Library system',
  buyer: 'Kent County Council',
  url: 'https://www.find-tender.service.gov.uk/Notice/200002-2026',
  publishedAt: '2026-12-28T09:00:00Z',
  closesAt: '2099-01-30T12:00:00Z',
  value: { kind: 'money', pence: 9_000_000 },
  hasVat: false,
  isOurBid: false,
  decision: 'readFile',
  rules: [],
} as const;

const scout: Scout = {
  goal: { words: '', maximumPounds: 500_000 },
  lastRun: { at: '2026-12-29T09:00:00Z', readNotices: 53 },
  tenders: [
    library,
    {
      ...library,
      id: 'ocds-payroll',
      title: 'Payroll software',
      decision: 'doNotBid',
      rules: [
        {
          title: 'Yearly sales',
          result: 'notMet',
          requirement: 'Our yearly sales must be at least 3,000,000 GBP.',
          actual: '1,200,000 GBP',
          advice: null,
          quote: 'a minimum annual turnover of £3 million',
        },
      ],
    },
  ],
  otherTenders: 4,
};
