import {
  type ActivityEntry,
  activitySchema,
  type ApprovalRequest,
  type Bid,
  type BidPromise,
  bidSchema,
  type Goal,
  type Job,
  jobSchema,
  type Morning,
  morningSchema,
  type Scout,
  scoutSchema,
  type Upload,
  uploadListSchema,
  visitorSchema,
} from '@tender/contract';
import type { Value } from '@tender/engine';
import { expect, vi } from 'vitest';
import { type VisitorId, visitorIdSchema } from '../visitors/visitor-id.js';

const waitTime = { timeout: 5_000, interval: 25 };

export class TestVisitor {
  private constructor(
    private readonly baseUrl: string,
    readonly cookie: string,
    readonly bidId: string,
  ) {}

  get id(): VisitorId {
    const [, signedId = ''] = decodeURIComponent(this.cookie).split('=s:');
    return visitorIdSchema.parse(signedId.split('.', 1)[0]);
  }

  static async start(baseUrl: string): Promise<TestVisitor> {
    const response = await fetch(`${baseUrl}/api/visitors`, { method: 'POST' });
    const { bidId } = visitorSchema.parse(await response.json());
    return new TestVisitor(baseUrl, readCookie(response), bidId);
  }

  request(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('cookie', this.cookie);
    return fetch(`${this.baseUrl}/api/${path}`, { ...init, headers });
  }

  sendJson(method: 'POST' | 'PUT', path: string, body: unknown): Promise<Response> {
    return this.request(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  replay(bidId = this.bidId): Promise<Response> {
    return this.request(`bids/${bidId}/replay`, { method: 'POST' });
  }

  async readBid(bidId = this.bidId): Promise<Bid> {
    const response = await this.request(`bids/${bidId}`);
    return bidSchema.parse(await response.json());
  }

  async readMorning(): Promise<Morning> {
    return morningSchema.parse(await (await this.request('morning')).json());
  }

  async work(): Promise<Morning> {
    await this.request('morning/shift', { method: 'POST' });
    return this.waitForTheAgent();
  }

  async order(words: string): Promise<Morning> {
    const { status } = await this.sendJson('POST', 'morning/order', { words });
    expect(status).toBe(202);
    return this.waitForTheAgent();
  }

  async answerPlan({ decisions }: Morning, isAccepted: boolean): Promise<Morning> {
    const plan = decisions.find((decision) => decision.kind === 'plan');
    const path = `morning/plans/${plan?.shiftId}`;
    const { status } = await this.sendJson('POST', path, { isAccepted });
    expect(status).toBe(202);
    return this.waitForTheAgent();
  }

  private waitForTheAgent(): Promise<Morning> {
    return vi.waitFor(async () => {
      const morning = await this.readMorning();
      expect(morning.shift?.state).not.toBe('working');
      return morning;
    }, waitTime);
  }

  async changeFact(factId: string, value: Value): Promise<Response> {
    const { facts } = await this.readBid();
    const version = facts.find(({ id }) => id === factId)?.version;
    return this.sendJson('PUT', `facts/${factId}`, { version, value });
  }

  async readActivity(): Promise<ActivityEntry[]> {
    const response = await this.request(`bids/${this.bidId}/activity`);
    return activitySchema.parse(await response.json());
  }

  async readScout(): Promise<Scout> {
    return scoutSchema.parse(await (await this.request('scout')).json());
  }

  changeGoal(goal: Goal): Promise<Response> {
    return this.sendJson('PUT', 'scout/goal', goal);
  }

  approve(bid: Bid, promise: BidPromise, change: Partial<ApprovalRequest> = {}): Promise<Response> {
    const versions = [...bid.rules, ...bid.facts].map(({ id, version }): [string, number] => [
      id,
      version,
    ]);
    return this.sendJson('POST', `bids/${bid.id}/promises/${promise.id}/approve`, {
      round: bid.round,
      approvalVersion: promise.approvalVersion,
      draftAnsweredAt: promise.draft?.answeredAt ?? null,
      sentence: (promise.draft ?? promise.wording).sentence,
      sourceVersions: Object.fromEntries(versions),
      ...change,
    });
  }

  checkFile({ id, notice }: Bid, note: string): Promise<Response> {
    return this.sendJson('POST', `bids/${id}/file-check`, { noticeId: notice.id, note });
  }

  askBuyer({ id, notice }: Bid, text: string): Promise<Response> {
    return this.sendJson('POST', `bids/${id}/question`, { noticeId: notice.id, text });
  }

  askAgent(promiseId: string): Promise<Response> {
    return this.request(`bids/${this.bidId}/promises/${promiseId}/draft`, { method: 'POST' });
  }

  writeFirstDraft(): Promise<Response> {
    return this.request(`bids/${this.bidId}/first-draft`, { method: 'POST' });
  }

  async readJob(jobId: string): Promise<Job> {
    return jobSchema.parse(await (await this.request(`jobs/${jobId}`)).json());
  }

  upload(file: File): Promise<Response> {
    const body = new FormData();
    body.set('file', file);
    return this.request('uploads', { method: 'POST', body });
  }

  async listUploads(): Promise<Upload[]> {
    const response = await this.request('uploads');
    return uploadListSchema.parse(await response.json());
  }
}

export function readCookie(response: Response): string {
  const [cookie = ''] = response.headers.getSetCookie();
  return cookie.split(';', 1)[0] ?? '';
}

export function pdf(name = 'notice.pdf', byteSize = 64): File {
  return new File(['%PDF-1.7'.padEnd(byteSize)], name, { type: 'application/pdf' });
}
