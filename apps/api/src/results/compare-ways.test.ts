import { expect, it } from 'vitest';
import { answered, FakeModel } from '../testing/fake-model.js';
import { askWay } from './compare-ways.js';
import type { MarkedChange } from './marked-change.js';

const change: MarkedChange = {
  tenderId: 'ocds-1',
  title: 'School meals',
  buyer: 'Leeds City Council',
  noticeUrl: 'https://example.com/notice',
  group: 'practice',
  before: [
    { id: 'description', title: 'What the buyer needs', text: 'School meals' },
    { id: 'last-day', title: 'Last day to send', text: '2027-01-15T12:00:00Z' },
  ],
  after: [
    { id: 'description', title: 'What the buyer needs', text: 'School meals' },
    { id: 'last-day', title: 'Last day to send', text: '2027-01-20T12:00:00Z' },
  ],
  items: [],
};
const quote = '2027-01-20T12:00:00Z';

it('gives the agent only the changed parts and the simple way both versions', async () => {
  const model = new FakeModel();
  model.willReply(
    answered({
      rules: [
        {
          ruleId: 'last-day',
          title: 'Last day to send',
          value: quote,
          quotes: [{ sectionId: 'last-day', text: quote, limit: null }],
          otherWay: null,
        },
      ],
    }),
    answered({ changes: [{ title: 'New last day', quote }] }),
  );

  expect(await askWay('agent', [model], change)).toEqual([
    { title: 'Last day to send', quotes: [quote] },
  ]);
  expect(await askWay('simple', [model], change)).toEqual([
    { title: 'New last day', quotes: [quote] },
  ]);

  const [agentInput, simpleInput] = model.questions.map(({ input }) => input);
  expect(agentInput).not.toContain('School meals');
  expect(simpleInput).toContain('School meals');
});
