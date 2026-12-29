import { expect, type Page, test } from '@playwright/test';
import type { Morning, Shift } from '@tender/contract';

const shiftId = '3f0c5f7e-6f0b-4d6f-9d53-0a4c3b1f2e11';
const order = 'Our team is busy until June. What now?';
const field = 'Tell your agent what you want';

const shift: Shift = {
  id: shiftId,
  state: 'done',
  startedAt: '2026-12-29T20:00:00Z',
  touchedAt: '2026-12-29T20:00:20Z',
  order,
  answer: 'The finance bid breaks. We will ask the buyer for a later start.',
  steps: [],
};

const quiet: Morning = {
  worksAlone: false,
  shift: null,
  dates: [],
  watchedContracts: [],
  hasCalendar: false,
  isWriting: false,
  decisions: [],
  bids: [],
};

const planned: Morning = {
  ...quiet,
  shift,
  decisions: [
    {
      kind: 'plan',
      shiftId,
      order,
      answer: shift.answer ?? '',
      actions: [
        {
          kind: 'changeFact',
          factId: 'team-free-from',
          title: 'Team is free from',
          before: { kind: 'instant', time: '2027-03-01T00:00:00Z' },
          after: { kind: 'instant', time: '2027-06-01T00:00:00Z' },
        },
        { kind: 'stopBid', bidId: shiftId, tender: 'Finance system' },
        { kind: 'remember', rule: 'We do not work for schools.' },
      ],
    },
  ],
};

async function showMorning(page: Page, read: () => Morning): Promise<void> {
  await page.route('**/api/morning', (route) => route.fulfill({ json: read() }));
}

test('a person writes an order and says one yes to the plan', async ({ page }) => {
  let morning = quiet;
  await showMorning(page, () => morning);
  await page.route('**/api/morning/order', (route) => {
    morning = planned;
    return route.fulfill({ status: 202 });
  });
  await page.route('**/api/morning/plans/*', (route) => {
    morning = { ...quiet, shift: { ...shift, answer: 'Done. I did all 3.' } };
    return route.fulfill({ status: 202 });
  });
  await page.goto('/today');

  const orderSent = page.waitForRequest('**/api/morning/order');
  await page.getByLabel(field).fill(order);
  await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled();
  await page.getByLabel(field).press('Enter');
  expect((await orderSent).postDataJSON()).toEqual({ words: order });
  await expect(page.getByLabel(field)).toHaveValue('');

  const card = page.getByRole('article', { name: 'I have a plan with 3 steps. Can I do it?' });
  await expect(card.getByRole('listitem')).toHaveText([
    'Change “Team is free from”From 1 March 2027 to 1 June 2027',
    'Stop the bid: Finance systemWe do not send it',
    'Remember it for every nightWe do not work for schools.',
  ]);

  const answerSent = page.waitForRequest('**/api/morning/plans/*');
  await card.getByRole('button', { name: 'Yes, do all 3' }).click();
  expect((await answerSent).url()).toContain(shiftId);
  expect((await answerSent).postDataJSON()).toEqual({ isAccepted: true });
  await expect(page.getByText('Done. I did all 3.')).toBeVisible();
  await expect(card).toBeHidden();
});

test('an example is one click, and a no changes nothing', async ({ page }) => {
  let morning = quiet;
  await showMorning(page, () => morning);
  await page.route('**/api/morning/order', (route) => {
    morning = planned;
    return route.fulfill({ status: 202 });
  });
  await page.route('**/api/morning/plans/*', (route) => {
    morning = quiet;
    return route.fulfill({ status: 202 });
  });
  await page.goto('/today');
  await page.getByRole('button', { name: order }).click();

  const answerSent = page.waitForRequest('**/api/morning/plans/*');
  await page.getByRole('button', { name: 'No, change nothing' }).click();
  expect((await answerSent).postDataJSON()).toEqual({ isAccepted: false });
  await expect(page.getByRole('article')).toBeHidden();
});

type SpeechWindow = Window & { speech: { say: (...parts: string[]) => void; end: () => void } };

async function listenWithoutMicrophone(page: Page, read = () => quiet) {
  await page.addInitScript(() => {
    class Speech {
      onresult: ((event: object) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        Object.assign(window, { speech: this });
      }
      say(...parts: string[]) {
        this.onresult?.({ results: parts.map((transcript) => [{ transcript }]) });
      }
      end() {
        this.onend?.();
      }
      stop() {
        this.end();
      }
      abort() {
        this.end();
      }
    }
    Object.assign(window, { webkitSpeechRecognition: Speech });
  });
  await showMorning(page, read);
  await page.goto('/today');
  await page.getByRole('button', { name: 'Speak' }).click();
  await expect(page.getByRole('button', { name: 'Stop listening' })).toBeVisible();
}

function say(page: Page, ...parts: string[]) {
  return page.evaluate((words) => {
    (window as unknown as SpeechWindow).speech.say(...words);
  }, parts);
}

test('a person can speak the order, with a short pause, and read it first', async ({ page }) => {
  await listenWithoutMicrophone(page);

  await say(page, 'Our team is busy until June');
  await page.waitForTimeout(1_000);
  await expect(page.getByRole('button', { name: 'Stop listening' })).toBeVisible();
  await say(page, 'Our team is busy until June', ' what now');

  await expect(page.getByLabel(field)).toHaveValue('Our team is busy until June what now');
  await expect(page.getByRole('button', { name: 'Speak' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled();
});

test('the page says it when it hears nothing', async ({ page }) => {
  await listenWithoutMicrophone(page);
  await page.evaluate(() => {
    (window as unknown as SpeechWindow).speech.end();
  });
  await expect(page.getByRole('alert')).toContainText('I did not hear you');
});

test('the microphone is off after the order is sent', async ({ page }) => {
  await listenWithoutMicrophone(page);
  await page.route('**/api/morning/order', (route) => route.fulfill({ status: 202 }));
  await say(page, 'Who wins GIS jobs');
  await page.getByRole('button', { name: 'Send' }).click();

  await expect(page.getByLabel(field)).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Speak' })).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();
});

type VoiceWindow = Window & { said: string[]; finishSpeaking: () => void };

async function hearThePage(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const said: string[] = [];
    const spoken: { text: string; onend: (() => void) | null }[] = [];
    class Words {
      onend: (() => void) | null = null;
      constructor(readonly text: string) {}
    }
    const speechSynthesis = {
      cancel: () => spoken.splice(0),
      getVoices: () => [],
      speak: (words: Words) => {
        said.push(words.text);
        spoken.push(words);
      },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: speechSynthesis });
    Object.assign(window, {
      SpeechSynthesisUtterance: Words,
      said,
      finishSpeaking: () => {
        for (const { onend } of spoken.splice(0)) {
          onend?.();
        }
      },
    });
  });
}

function readSaid(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as VoiceWindow).said);
}

test('the agent answers with its voice when the person speaks', async ({ page }) => {
  let morning = quiet;
  await hearThePage(page);
  await listenWithoutMicrophone(page, () => morning);
  await page.route('**/api/morning/order', (route) => {
    morning = planned;
    return route.fulfill({ status: 202 });
  });
  await say(page, order);
  await page.getByRole('button', { name: 'Send' }).click();

  await expect(page.getByRole('button', { name: 'Stop the voice' })).toBeVisible();
  expect(await readSaid(page)).toEqual([
    'The finance bid breaks.',
    'We will ask the buyer for a later start.',
    'My plan has 3 steps.',
    'Can I do it?',
  ]);
  await page.evaluate(() => {
    (window as unknown as VoiceWindow).finishSpeaking();
  });
  await expect(page.getByRole('button', { name: 'Stop the voice' })).toBeHidden();
});

test('the agent is silent when the person writes', async ({ page }) => {
  let morning = quiet;
  await hearThePage(page);
  await showMorning(page, () => morning);
  await page.route('**/api/morning/order', (route) => {
    morning = planned;
    return route.fulfill({ status: 202 });
  });
  await page.goto('/today');
  await page.getByRole('button', { name: order }).click();

  await expect(page.getByRole('article', { name: /I have a plan/ })).toBeVisible();
  expect(await readSaid(page)).toEqual([]);
});

test('the agent says it honestly when the AI does not answer', async ({ page }) => {
  await page.goto('/today');
  await page.getByLabel(field).fill('How many bids do we have?');
  await page.getByRole('button', { name: 'Send' }).click();

  await expect(page.getByText('I stopped before I had an answer.')).toBeVisible();
  await expect(page.getByText('I could not finish the plan')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Yes, approve 2 sentences' })).toBeVisible();
});
