import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { type BidPromise, promiseStatus } from './promise-status.js';
import { money, type Source, type Sources } from './sources.js';

const now = new Date('2026-12-15T16:00:00Z');

function sourceMap(...sources: Source[]): Sources {
  return new Map(sources.map((source) => [source.id, source]));
}

function pricePromise(change: Partial<BidPromise> = {}): BidPromise {
  return {
    id: 'price',
    version: 1,
    uses: ['quality-and-price', 'yearly-sales'],
    checks: [
      { kind: 'comparison', left: 'yearly-sales', operator: 'atLeast', right: 'price', times: 5 },
    ],
    approval: {
      promiseVersion: 1,
      sourceVersions: new Map([
        ['quality-and-price', 1],
        ['yearly-sales', 1],
      ]),
    },
    ...change,
  };
}

function priceSources({ pounds = 230_000, ruleVersion = 1 } = {}): Sources {
  return sourceMap(
    { id: 'quality-and-price', version: ruleVersion, value: null },
    { id: 'yearly-sales', version: 1, value: money(1_200_000) },
    { id: 'price', version: 1, value: money(pounds) },
  );
}

describe('promiseStatus', () => {
  it('is safe when nothing changed, and says why', () => {
    expect(promiseStatus(pricePromise(), priceSources(), now)).toEqual({
      kind: 'safe',
      reasons: [
        { kind: 'sourceUnchanged', sourceId: 'quality-and-price' },
        { kind: 'sourceUnchanged', sourceId: 'yearly-sales' },
      ],
    });
  });

  it('asks to check again when a rule changed after the approval', () => {
    expect(promiseStatus(pricePromise(), priceSources({ ruleVersion: 2 }), now)).toEqual({
      kind: 'checkAgain',
      reasons: [{ kind: 'sourceChanged', sourceId: 'quality-and-price' }],
    });
  });

  it.each([
    [240_000, 'safe'],
    [240_001, 'broken'],
  ])('with a price of %i pounds it is %s', (pounds, kind) => {
    expect(promiseStatus(pricePromise(), priceSources({ pounds }), now).kind).toBe(kind);
  });

  it('is broken first, even when a rule also changed', () => {
    const sources = priceSources({ pounds: 300_000, ruleVersion: 2 });

    expect(promiseStatus(pricePromise(), sources, now).kind).toBe('broken');
  });

  it('is never safe when information is missing', () => {
    const { kind, reasons } = promiseStatus(pricePromise(), sourceMap(), now);

    expect(kind).toBe('checkAgain');
    expect(reasons).toContainEqual({ kind: 'sourceMissing', sourceId: 'yearly-sales' });
  });

  it.each([
    ['nobody approved it', { approval: null }],
    ['its text changed after the approval', { version: 2 }],
  ])('waits for approval when %s', (_, change) => {
    expect(promiseStatus(pricePromise(change), priceSources(), now).kind).toBe(
      'waitingForApproval',
    );
  });

  it('opens a promise only when one of its own sources changed', () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.string({ minLength: 1 }), { minLength: 1 }), (changedIds) => {
        const before = priceSources();
        const after = new Map([
          ...before,
          ...changedIds.map((id): [string, Source] => [
            id,
            { id, version: 2, value: before.get(id)?.value ?? null },
          ]),
        ]);
        const promise = pricePromise();
        const isHit = promise.uses.some((sourceId) => changedIds.includes(sourceId));

        expect(promiseStatus(promise, after, now).kind).toBe(isHit ? 'checkAgain' : 'safe');
      }),
      { examples: [[['quality-and-price']], [['somebody-else']]] },
    );
  });
});
