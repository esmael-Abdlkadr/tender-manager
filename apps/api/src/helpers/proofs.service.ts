import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { AskedProofs, GivenProof } from '@tender/contract';
import { formatCount, type WeakBidText, writeProofReminder, writeProofRequest } from '@tender/text';
import { readOpenBids, type SavedBid, type SavedPromise } from '../bids/bids.queries.js';
import type { BidChangeResult } from '../bids/bids.service.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database, type Transaction } from '../db/database.js';
import { insertReportEmail } from '../emails/emails.queries.js';
import { EmailsService } from '../emails/emails.service.js';
import { insertStepsOfLastShift, type NewStep } from '../shifts/shifts.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { ProofWriterService, type ProofWriting } from '../writer/proof-writer.service.js';
import {
  findProofRequest,
  findProofRequestOwner,
  insertProofRequest,
  saveProofReminder,
} from './proofs.queries.js';
import { saveProof } from './save-proof.js';
import { findOpenRequest, findWeakBids, type WeakBid } from './weak-bids.js';

type Giver = 'person' | 'team';
type Place = { saved: SavedBid; promise: SavedPromise; words: string };

@Injectable()
export class ProofsService implements OnModuleDestroy {
  private readonly logger = new Logger(ProofsService.name);
  private readonly running = new Set<Promise<void>>();

  constructor(
    private readonly database: Database,
    private readonly emails: EmailsService,
    private readonly writer: ProofWriterService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.running);
  }

  async ask(visitorId: VisitorId): Promise<BidChangeResult> {
    const result = await this.database.asVisitor(
      visitorId,
      async (tx): Promise<BidChangeResult> => {
        await lockVisitor(tx, visitorId);
        const bids = await readWeakBids(tx, visitorId);
        const isAsked = findOpenRequest(bids, await findProofRequest(tx, visitorId)) !== null;
        if (bids.length === 0 || isAsked) {
          return 'tooLate';
        }
        const answerUrl = this.toUrl(await insertProofRequest(tx, visitorId));
        await insertReportEmail(tx, visitorId, writeProofRequest({ bids, answerUrl }));
        await insertStepsOfLastShift(tx, visitorId, [describeAsk('I asked our team', bids)]);
        return 'saved';
      },
    );
    this.emails.sendWaiting(visitorId);
    return result;
  }

  async findAsked(requestId: string): Promise<AskedProofs | null> {
    const visitorId = await this.findOwner(requestId);
    if (!visitorId) {
      return null;
    }
    const bids = await this.database.asVisitor(visitorId, (tx) => readWeakBids(tx, visitorId));
    return { bids: bids.map(({ gaps, tender }) => ({ gaps, tender })) };
  }

  async giveAsked(requestId: string, proofs: readonly GivenProof[]): Promise<BidChangeResult> {
    const visitorId = await this.findOwner(requestId);
    return visitorId ? this.give(visitorId, proofs, 'team') : 'notFound';
  }

  async give(
    visitorId: VisitorId,
    proofs: readonly GivenProof[],
    giver: Giver = 'person',
  ): Promise<BidChangeResult> {
    const places = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const found = findPlaces(await readWeakBids(tx, visitorId), proofs);
      if (found.length !== proofs.length) {
        return null;
      }
      const joined = joinWords(found);
      for (const { promise, saved, words } of joined) {
        await saveProof(tx, visitorId, saved, promise, words);
      }
      if (giver === 'team') {
        await insertStepsOfLastShift(tx, visitorId, [describeGift(proofs)]);
      }
      return joined;
    });
    if (!places) {
      return 'tooLate';
    }
    this.writeInBackground(visitorId, [...new Set(places.map(({ saved }) => saved.id))]);
    return 'saved';
  }

  async followUp(visitorId: VisitorId): Promise<NewStep[]> {
    const steps = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const bids = await readWeakBids(tx, visitorId);
      const request = findOpenRequest(bids, await findProofRequest(tx, visitorId));
      if (!request?.askAgainAt || Date.parse(request.askAgainAt) > Date.now()) {
        return [];
      }
      const { askedAt, id } = request;
      await saveProofReminder(tx, visitorId, id);
      const text = writeProofReminder({ bids, answerUrl: this.toUrl(id), askedAt });
      await insertReportEmail(tx, visitorId, text);
      return [describeAsk('I asked our team again', bids)];
    });
    this.emails.sendWaiting(visitorId);
    return steps;
  }

  private writeInBackground(visitorId: VisitorId, bidIds: readonly string[]): void {
    const work = this.write(visitorId, bidIds)
      .catch((error: unknown) => {
        this.logger.error('The writing stopped', error instanceof Error ? error.stack : '');
      })
      .finally(() => this.running.delete(work));
    this.running.add(work);
  }

  private async write(visitorId: VisitorId, bidIds: readonly string[]): Promise<void> {
    const writings = await Promise.all(bidIds.map((bidId) => this.writer.write(visitorId, bidId)));
    const steps = describeWriting({
      written: writings.reduce((sum, { written }) => sum + written, 0),
      waiting: writings.reduce((sum, { waiting }) => sum + waiting, 0),
    });
    await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      await insertStepsOfLastShift(tx, visitorId, steps);
    });
  }

  private findOwner(requestId: string): Promise<VisitorId | null> {
    return this.database.asSystem((tx) => findProofRequestOwner(tx, requestId));
  }

  private toUrl(requestId: string): string {
    return new URL(`/proof/${requestId}`, this.environment.APP_URL).href;
  }
}

async function readWeakBids(tx: Transaction, visitorId: VisitorId): Promise<WeakBid[]> {
  return findWeakBids(await readOpenBids(tx, visitorId), new Date());
}

function findPlaces(bids: readonly WeakBid[], proofs: readonly GivenProof[]): Place[] {
  return proofs.flatMap(({ objectionId, words }) =>
    bids.flatMap(({ objections, saved }) => {
      const objection = objections.find(({ id }) => id === objectionId);
      const promise = saved.promises.find(({ id }) => id === objection?.promiseId);
      return promise ? [{ promise, saved, words }] : [];
    }),
  );
}

function joinWords(places: readonly Place[]): Place[] {
  const joined = new Map<string, Place>();
  for (const place of places) {
    const before = joined.get(place.promise.id);
    joined.set(
      place.promise.id,
      before ? { ...before, words: `${before.words} ${place.words}` } : place,
    );
  }
  return [...joined.values()];
}

function describeAsk(start: string, bids: readonly WeakBidText[]): NewStep {
  const count = bids.flatMap(({ gaps }) => gaps).length;
  return {
    agent: 'writer',
    words: `${start} for ${formatCount(count, 'proof')}`,
    detail: bids
      .map(({ gaps, tender }) => `${tender}: ${gaps.map(({ promise }) => promise).join(', ')}.`)
      .join('\n'),
  };
}

function describeWriting({ waiting, written }: ProofWriting): NewStep[] {
  const steps: NewStep[] = [];
  if (written > 0) {
    steps.push({
      agent: 'writer',
      words: `I wrote ${formatCount(written, 'answer')} with the new proofs`,
      detail: 'Please read them before they go into the bid.',
    });
  }
  if (waiting > 0) {
    steps.push({
      agent: 'writer',
      words: `I could not write ${formatCount(waiting, 'answer')} now`,
      detail: 'I try again when I work next.',
    });
  }
  return steps;
}

function describeGift(proofs: readonly GivenProof[]): NewStep {
  const quotes = new Set(proofs.map(({ words }) => `“${words}”`));
  return {
    agent: 'writer',
    words: `Our team gave me a proof for ${formatCount(proofs.length, 'answer')}`,
    detail: [...quotes, 'I write them now.'].join('\n'),
  };
}
