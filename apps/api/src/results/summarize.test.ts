import { expect, it } from 'vitest';
import type { MarkedChange } from './marked-change.js';
import { summarize } from './summarize.js';
import { readMarkedChanges, readTestAnswers, type TestAnswer } from './test-files.js';

const change: MarkedChange = {
  tenderId: 'ocds-1',
  title: 'School meals',
  buyer: 'Leeds City Council',
  noticeUrl: 'https://example.com/notice',
  group: 'final',
  before: [{ id: 'message', title: '', text: 'Samples are welcome.' }],
  after: [{ id: 'message', title: '', text: 'Insurance of £5m is now needed.' }],
  items: [
    {
      sectionId: 'message',
      title: 'Message',
      before: '',
      after: 'Insurance of £5m is now needed.',
      isImportant: 'yes',
    },
  ],
};

const answer = (way: TestAnswer['way'], findings: TestAnswer['findings']): TestAnswer => ({
  tenderId: 'ocds-1',
  way,
  model: 'gemini-4-hydrogen',
  answeredAt: '2026-12-30T09:00:00.000Z',
  findings,
});

it('shows a change only when both ways were asked about it', () => {
  expect(summarize([change], [answer('agent', [])])).toMatchObject({
    plannedFinal: 1,
    changes: [],
  });
});

it('counts a way without an answer as a miss', () => {
  const insurance = { title: 'Message', text: 'Insurance of £5m is now needed.' };
  const finding = { title: 'New insurance', quotes: ['Insurance of £5m'] };

  const results = summarize([change], [answer('agent', [finding]), answer('simple', null)]);

  expect(results).toMatchObject({
    model: 'gemini-4-hydrogen',
    changes: [
      {
        group: 'final',
        agent: { hasAnswer: true, found: [insurance], missed: [], falseAlarms: [] },
        simple: { hasAnswer: false, found: [], missed: [insurance], falseAlarms: [] },
      },
    ],
  });
});

it('gives the page the results of the saved answers', async () => {
  const results = summarize(await readMarkedChanges(), await readTestAnswers());

  await expect(`${JSON.stringify(results, null, 2)}\n`).toMatchFileSnapshot(
    '../../../web/src/results/results.json',
  );
});
