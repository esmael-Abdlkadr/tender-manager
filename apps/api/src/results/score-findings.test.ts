import { describe, expect, it } from 'vitest';
import type { MarkedChange, MarkedItem } from './marked-change.js';
import { scoreFindings } from './score-findings.js';

const item = (after: string, isImportant: MarkedItem['isImportant'], before = ''): MarkedItem => ({
  sectionId: 'message',
  title: 'The message from the buyer',
  before,
  after,
  isImportant,
});

const insurance = item('Insurance of £5m is now needed.', 'yes');
const spelling = item('Suppliers can ask questions.', 'no', 'Supliers can ask questions.');
const visit = item('A visit is possible.', 'unsure');
const removed = item('', 'yes', 'Suppliers may send samples.');

const change: MarkedChange = {
  tenderId: 'ocds-1',
  title: 'School meals',
  buyer: 'Leeds City Council',
  noticeUrl: 'https://example.com/notice',
  group: 'final',
  before: [{ id: 'message', title: '', text: `${removed.before}\n${spelling.before}` }],
  after: [
    { id: 'message', title: '', text: `${insurance.after}\n${spelling.after}\n${visit.after}` },
  ],
  items: [insurance, spelling, visit, removed],
};

const finding = (...quotes: string[]) => ({ title: 'A finding', quotes });

describe('scoreFindings', () => {
  it('counts an important change as found when a quote is about it', () => {
    const score = scoreFindings(change, [
      finding('insurance of  £5m'),
      finding('Suppliers may send samples.'),
    ]);

    expect(score).toEqual({
      found: [insurance, removed],
      missed: [],
      falseAlarms: [],
      withoutProof: [],
    });
  });

  it('counts a finding about a change that is not important as a false alarm', () => {
    const wrong = finding('Suppliers can ask questions.');

    expect(scoreFindings(change, [wrong])).toMatchObject({
      missed: [insurance, removed],
      falseAlarms: [wrong],
    });
  });

  it('does not count a change that the person was not sure about', () => {
    expect(scoreFindings(change, [finding('A visit is possible.')])).toMatchObject({
      found: [],
      falseAlarms: [],
    });
  });

  it('finds a quote that is not in the tender', () => {
    const invented = finding('Insurance of £10m is now needed.');

    expect(scoreFindings(change, [invented]).withoutProof).toEqual([invented]);
  });

  it('does not count an empty quote as proof of anything', () => {
    expect(scoreFindings(change, [finding(' ')]).found).toEqual([]);
  });
});
