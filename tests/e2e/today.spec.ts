import { expect, type Page, test } from '@playwright/test';
import type { Morning } from '@tender/contract';
import { changeFact, openBidRoom } from './steps.js';

const bidId = '3f0c5f7e-6f0b-4d6f-9d53-0a4c3b1f2e11';
const otherBidId = '8a4f8a53-2f0e-4c43-8a35-6b1f5d0c9e22';
const team = 'Ask the team to change “Team is free from” from 1 May 2027 to 1 April 2027';

async function breakTheStart(page: Page): Promise<void> {
  await openBidRoom(page);
  await changeFact(page, 'Team is free from', '2027-05-01');
  await expect(page.getByText('1 bid is broken now:')).toBeInViewport();
  await page.getByRole('link', { name: 'See my plan' }).click();
}

test('the first page shows what waits for a yes', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole('heading', { name: 'I need your yes for 1 thing' })).toBeVisible();
  await page.getByRole('button', { name: 'Yes, approve 2 sentences' }).click();

  await expect(page.getByRole('heading', { name: 'Everything is done' })).toBeVisible();
  await page.getByRole('link', { name: /Finance system The First Federation Trust/ }).click();
  await expect(page.getByRole('heading', { name: 'Bid room' })).toBeVisible();
});

test('one yes saves a broken bid after the team says yes', async ({ browser, page }) => {
  await breakTheStart(page);
  const card = page.getByRole('article', { name: /This bid is broken/ });
  await expect(card.getByText('Contract start must be on or after 1 May 2027.')).toBeVisible();
  await card.getByText(team).click();
  await card.getByRole('button', { name: 'Yes, do it' }).click();

  await expect(page.getByRole('heading', { name: 'What did the team say?' })).toBeVisible();
  const morning = (await (await page.request.get('/api/morning')).json()) as Morning;
  const asked = morning.decisions.find((decision) => decision.kind === 'answer');

  const colleague = await browser.newPage();
  await colleague.goto(`/answer/${asked?.question.id}`);
  await expect(colleague.getByText('1 April 2027')).toBeVisible();
  await colleague.getByRole('button', { name: 'Yes, it is possible' }).click();
  await expect(colleague.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await colleague.close();

  await expect(page.getByRole('heading', { name: 'What did the team say?' })).toBeHidden();
  await expect(page.getByRole('link', { name: /Finance system.*broken/ })).toBeHidden();
});

test('an answer in own words sends the agent to the team by itself', async ({ browser, page }) => {
  await breakTheStart(page);
  const rescue = page.getByRole('article', { name: /This bid is broken/ });
  await rescue.getByText('Ask the buyer to change “Contract start”').click();
  await rescue.getByRole('button', { name: 'Yes, do it' }).click();
  const asked = page.getByRole('article', { name: 'What did the buyer say?' });
  await expect(asked.getByText(/Then I look for another way/)).toBeVisible();
  const href = await asked.getByRole('link', { name: 'this page' }).getAttribute('href');

  const buyer = await browser.newPage();
  await buyer.route('**/api/answers/*/reading', (route) =>
    route.fulfill({
      json: { kind: 'offer', value: { kind: 'instant', time: '2027-04-15T00:00:00.000Z' } },
    }),
  );
  await buyer.goto(href ?? '');
  await buyer.getByRole('textbox').fill('1 May is too late. 15 April is possible.');
  await buyer.getByRole('button', { name: 'Send my words' }).click();
  await expect(buyer.getByText('15 April 2027 is possible.')).toBeVisible();
  await expect(buyer.getByRole('button', { name: 'Yes, it is possible' })).toBeHidden();
  await buyer.getByRole('button', { name: 'Yes, that is right' }).click();
  await expect(buyer.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await buyer.close();

  const next = page.getByRole('article', { name: 'What did the team say?' });
  await expect(next.getByText('The buyer wrote: “1 May is too late. 15 April')).toBeVisible();
  await expect(page.getByText('I ask our team again, if there is no answer')).toBeVisible();
  await next.getByRole('button', { name: 'They said yes' }).click();
  await expect(next).toBeHidden();
  await expect(page.getByRole('link', { name: /Finance system.*broken/ })).toBeHidden();
});

test('the page says it when the agent cannot read the words', async ({ page }) => {
  await breakTheStart(page);
  await page.getByRole('button', { name: 'Yes, do it' }).click();
  await page.getByRole('button', { name: 'Something else' }).click();
  const words = page.getByRole('textbox', { name: /What did the (team|buyer) say/ });
  await words.fill('Maybe in May');
  await page.route('**/api/answers/*/reading', (route) =>
    route.fulfill({ json: { kind: 'unclear' } }),
  );
  await page.getByRole('button', { name: 'Send my words' }).click();
  await expect(page.getByRole('alert')).toHaveText(/Please write one exact day or number/);
  await expect(words).toHaveValue('Maybe in May');
});

test('the agent looks for another way when the team says no', async ({ page }) => {
  await breakTheStart(page);
  const card = page.getByRole('article', { name: /This bid is broken/ });
  await card.getByText(team).click();
  await card.getByRole('button', { name: 'Yes, do it' }).click();
  await page.getByRole('button', { name: 'They said no' }).click();

  await expect(card).toBeVisible();
  await expect(card.getByText(team)).toBeHidden();
  await card.getByRole('button', { name: 'Stop this bid' }).click();
  await expect(card).toBeHidden();
  await expect(page.getByRole('link', { name: /Finance system.*Stopped/ })).toBeVisible();
});

test('the agent works while the person watches', async ({ page }) => {
  test.slow();
  await page.goto('/today');
  const agent = page.getByRole('complementary', { name: 'The agent' });
  await agent.getByRole('button', { name: 'Let the agent work' }).click();

  await expect(agent.getByText(/I looked at \d+ open tenders?/)).toBeVisible();
  await expect(agent.getByRole('button', { name: 'Let the agent work' })).toBeEnabled({
    timeout: 60_000,
  });
  await expect(agent.getByText('I checked 8 promises: Finance system')).toBeVisible();

  const isOn = agent.getByRole('switch', { name: /Work every night/ });
  await isOn.click();
  await expect(isOn).toBeChecked();
  await expect(isOn).toBeEnabled();
  await page.reload();
  await expect(isOn).toBeChecked();
});

test('one yes covers two bids that the same change broke', async ({ page }) => {
  await page.route('**/api/morning', (route) => route.fulfill({ json: twoBrokenBids }));
  const sent = page.waitForRequest('**/api/bids/*/rescue');
  await page.route('**/api/bids/*/rescue', (route) => route.fulfill({ status: 204 }));
  await page.goto('/today');

  const card = page.getByRole('article', { name: '2 bids are broken. One yes can save both.' });
  await expect(card.getByText('Finance system and Map system')).toBeVisible();
  await expect(card.getByText('Saves 2 bids')).toBeVisible();
  await card.getByRole('button', { name: 'Yes, do it' }).click();

  expect((await sent).postDataJSON()).toEqual({ planId: 'team' });
});

test('a person says hello to the buyers of contracts that end soon', async ({ page }) => {
  let morning = endingSoon;
  await page.route('**/api/morning', (route) => route.fulfill({ json: morning }));
  await page.route('**/api/ending-contracts/greetings', (route) => {
    morning = helloSent;
    return route.fulfill({ status: 204 });
  });
  await page.goto('/today');

  const card = page.getByRole('article', { name: /These contracts end soon/ });
  await expect(card.getByText('Old Web Ltd has it now for 90,000 GBP')).toHaveCount(2);
  await expect(card.getByRole('button', { name: 'Choose the buyers' })).toBeDisabled();
  await card.getByRole('checkbox', { name: 'Say hello to Leeds Council' }).check();
  await card.getByText('Read the email to Leeds Council').click();
  await expect(card.getByText('Do you plan a new contract after this date?')).toBeVisible();

  const sent = page.waitForRequest('**/api/ending-contracts/greetings');
  await card.getByRole('button', { name: 'Yes, say hello to 1 buyer' }).click();
  expect((await sent).postDataJSON()).toEqual({ accepted: [bidId], refused: [otherBidId] });

  await expect(card).toBeHidden();
  const jobs = page.getByRole('region', { name: 'Jobs that are not posted yet' });
  await expect(jobs.getByText('Leeds Council')).toBeVisible();
  await expect(jobs.getByText('Sent to our test inbox')).toBeVisible();
  await expect(jobs.getByText('The tender is open now.')).toBeVisible();
});

test('a person takes the dates to a calendar', async ({ page }) => {
  await page.goto('/today');
  const dates = page.getByRole('region', { name: 'Next dates' });
  await expect(dates.getByText('Send the offer')).toBeVisible();

  const download = page.waitForEvent('download');
  await dates.getByRole('link', { name: 'Add to my calendar' }).click();

  expect((await download).suggestedFilename()).toBe('Tender dates.ics');
});

test('a person sees when the bids did not load', async ({ page }) => {
  await page.route('**/api/morning', (route) => route.fulfill({ status: 500, json: {} }));
  await page.goto('/today');

  await expect(page.getByText('Your bids cannot be shown.')).toBeVisible();
});

test('a wrong answer link says so', async ({ page }) => {
  await page.goto('/answer/11111111-1111-4111-8111-111111111111');

  await expect(page.getByRole('heading', { name: 'This question cannot be shown' })).toBeVisible();
});

test('one yes sends all missing proofs to the team, on one page', async ({ page }) => {
  const requestId = '22222222-2222-4222-8222-222222222222';
  let isAsked = false;
  let given: unknown;
  await page.route('**/api/morning', (route) => route.fulfill({ json: missingProofs(isAsked) }));
  await page.route('**/api/proof-requests', (route) => {
    isAsked = true;
    return route.fulfill({ status: 204 });
  });
  await page.route(`**/api/proof-requests/${requestId}`, (route) =>
    route.fulfill({ json: { bids: given ? [] : weakBids } }),
  );
  await page.route(`**/api/proof-requests/${requestId}/proofs`, (route) => {
    given = route.request().postDataJSON();
    return route.fulfill({ status: 204 });
  });

  await page.goto('/today');
  const card = page.getByRole('article', { name: 'I need a proof for 2 answers' });
  await expect(card.getByText('Show a project like this, How do you test?')).toBeVisible();
  await card.getByRole('button', { name: 'Ask our team' }).click();
  await expect(card.getByText(/Then I ask them again/)).toBeVisible();
  await expect(card.getByRole('button', { name: 'Ask our team' })).toBeHidden();
  await card.getByRole('link', { name: 'this page' }).click();

  await expect(page.getByRole('heading', { name: 'What can prove this?' })).toBeVisible();
  await expect(page.getByText('You do not say who does the work.')).toBeVisible();
  const send = page.getByRole('button', { name: 'Use this in the bids' });
  await expect(send).toBeDisabled();
  await page.getByLabel('Show a project like this').fill('We built a map system in 2025.');
  await send.click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  expect(given).toEqual([{ objectionId: bidId, words: 'We built a map system in 2025.' }]);
});

test('a person can also give a proof on the card', async ({ page }) => {
  let given: unknown;
  await page.route('**/api/morning', (route) => route.fulfill({ json: missingProofs(false) }));
  await page.route('**/api/proofs', (route) => {
    given = route.request().postDataJSON();
    return route.fulfill({ status: 204 });
  });

  await page.goto('/today');
  await page.getByRole('button', { name: 'I can tell you now' }).click();
  await page.getByLabel('How do you test?').fill('Two people test every change.');
  await page.getByRole('button', { name: 'Use this in the bids' }).click();
  await expect
    .poll(() => given)
    .toEqual([{ objectionId: otherBidId, words: 'Two people test every change.' }]);
});

const start = (time: string) => ({ kind: 'instant', time }) as const;

const twoBrokenBids: Morning = {
  worksAlone: false,
  shift: null,
  dates: [],
  watchedContracts: [],
  hasCalendar: false,
  isWriting: false,
  decisions: [
    {
      kind: 'rescue',
      bidId,
      tender: 'Finance system',
      buyer: 'The First Federation Trust',
      problems: [{ promise: 'We start on 1 April 2027', reason: 'The team is not free.' }],
      tried: 2,
      lastAnswer: null,
      plans: [
        {
          id: 'team',
          alsoSaves: ['Map system'],
          moves: [
            {
              kind: 'change',
              by: 'team',
              sourceId: 'team-free-from',
              title: 'Team is free from',
              before: start('2027-06-01T00:00:00Z'),
              after: start('2027-04-01T00:00:00Z'),
            },
          ],
        },
      ],
    },
  ],
  bids: [bidId, otherBidId].map((id) => ({
    id,
    title: id === bidId ? 'Finance system' : 'Map system',
    buyer: 'A council',
    closesAt: '2099-01-28T12:00:00Z',
    startsAt: '2099-04-01T00:00:00Z',
    isExample: id === bidId,
    isStopped: false,
    isReady: false,
    safeCount: 4,
    brokenCount: 1,
    openCount: 0,
  })),
};

const contract = (id: string, buyer: string) => ({
  id,
  buyer,
  title: 'Council website',
  holder: 'Old Web Ltd',
  price: { kind: 'money', pence: 9_000_000 } as const,
  endsAt: '2099-06-30T00:00:00Z',
  url: 'https://www.contractsfinder.service.gov.uk/Notice/1',
});

const endingSoon: Morning = {
  ...twoBrokenBids,
  decisions: [
    {
      kind: 'greet',
      contracts: [contract(bidId, 'Leeds Council'), contract(otherBidId, 'York Council')],
    },
  ],
};

const helloSent: Morning = {
  ...twoBrokenBids,
  decisions: [],
  watchedContracts: [
    {
      ...contract(bidId, 'Leeds Council'),
      isPosted: true,
      email: { id: bidId, subject: 'Your contract', body: 'Hello', state: 'sent' },
    },
  ],
};

const weakBids = [
  {
    tender: 'Map system',
    gaps: [
      {
        objectionId: bidId,
        promise: 'Show a project like this',
        reason: 'You do not say who does the work.',
      },
      {
        objectionId: otherBidId,
        promise: 'How do you test?',
        reason: 'I found no fact for this.',
      },
    ],
  },
];

const missingProofs = (isAsked: boolean): Morning => ({
  ...twoBrokenBids,
  decisions: [
    {
      kind: 'proof',
      bids: weakBids,
      request: isAsked
        ? {
            id: '22222222-2222-4222-8222-222222222222',
            askedAt: '2026-12-30T00:00:00Z',
            askAgainAt: '2099-01-01T00:00:00Z',
          }
        : null,
    },
  ],
});
