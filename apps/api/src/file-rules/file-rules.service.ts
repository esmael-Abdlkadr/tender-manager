import { Inject, Injectable } from '@nestjs/common';
import type { RuleChoice } from '@tender/contract';
import { alertAboutBreak } from '../bids/bid-alert.js';
import { readBid } from '../bids/bids.queries.js';
import type { BidChangeResult } from '../bids/bids.service.js';
import { toBid } from '../bids/saved-bid.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database } from '../db/database.js';
import { insertBidEmail } from '../emails/emails.queries.js';
import { EmailsService } from '../emails/emails.service.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { findReading, insertFileRules } from './file-rules.queries.js';
import { toFileRules } from './found-rules.js';

@Injectable()
export class FileRulesService {
  constructor(
    private readonly database: Database,
    private readonly emails: EmailsService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  async use(
    visitorId: VisitorId,
    bidId: string,
    { ruleIds, uploadId }: RuleChoice,
  ): Promise<BidChangeResult> {
    const result = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const before = await readBid(tx, visitorId, bidId);
      const reading = await findReading(tx, visitorId, uploadId);
      if (!before || !reading) {
        return 'notFound';
      }
      const { fileName, noticeId } = reading;
      const chosen = reading.rules.filter(({ id }) => ruleIds.includes(id));
      const isUsed = before.fileRules.some(
        (rule) => rule.uploadId === uploadId && rule.noticeId === noticeId,
      );
      if (isUsed || noticeId !== before.notice.id || chosen.length !== ruleIds.length) {
        return 'tooLate';
      }

      const rules = toFileRules(chosen, before.ruleVersions, noticeId);
      await insertFileRules(tx, visitorId, bidId, { uploadId, fileName }, rules);
      const after = await readBid(tx, visitorId, bidId);
      const alert =
        after && alertAboutBreak(toBid(before), toBid(after), chosen, this.environment.APP_URL);
      if (alert) {
        await insertBidEmail(tx, visitorId, bidId, alert);
      }
      return 'saved';
    });
    this.emails.sendWaiting(visitorId);
    return result;
  }
}
