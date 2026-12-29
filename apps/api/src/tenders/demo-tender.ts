import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { demoRules, demoTender } from '@tender/demo';
import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { findAnswer } from '../ai/ai.queries.js';
import { readRecordedAnswers } from '../ai/recorded-answers.js';
import { aiAnswer, notice, ruleVersion, tender } from '../db/schema.js';
import { toChangeInput, toRuleVersions } from '../guard/changed-rules.js';
import { readChange } from '../guard/read-change.js';
import { readNotice, readReleases } from './notice-reader.js';
import type { NoticeRow, RuleVersionRow } from './tenders.queries.js';

const noticesFolder = join(import.meta.dirname, '../../../../fixtures/notices');

export type DemoNotices = { first: NoticeRow; change: NoticeRow };

export async function readDemoNotices(): Promise<DemoNotices> {
  const file = await readFile(join(noticesFolder, `${demoTender.id}.json`), 'utf8');
  const [first, change] = readReleases(JSON.parse(file)).map((release) => ({
    ...readNotice(release),
    tenderId: demoTender.id,
  }));
  if (!first || !change) {
    throw new Error('The demo tender must have two notices');
  }
  return { first, change };
}

export function readFirstRules({ first }: DemoNotices): RuleVersionRow[] {
  return demoRules.map(({ id: ruleId, ...rule }) => ({
    ...rule,
    ruleId,
    tenderId: first.tenderId,
    noticeId: first.id,
  }));
}

export async function saveDemoTender(db: NodePgDatabase): Promise<void> {
  const { id, title, buyer } = demoTender;
  const notices = await readDemoNotices();
  const answers = await readRecordedAnswers();
  const firstRules = readFirstRules(notices);
  const input = toChangeInput(firstRules, notices.first, notices.change);

  await db.transaction(async (tx) => {
    await tx.insert(tender).values({ id, title, buyer }).onConflictDoNothing();
    await tx
      .insert(notice)
      .values([notices.first, notices.change])
      .onConflictDoUpdate({ target: notice.id, set: { sections: sql`excluded.sections` } });
    await tx.insert(aiAnswer).values(answers).onConflictDoNothing();

    const reading = await findAnswer(tx, readChange, input);
    if (!reading) {
      throw new Error('The saved answers are too old. Run: pnpm ai:record');
    }
    const changedRules = toRuleVersions(reading.answer, firstRules, notices.change);
    await tx
      .insert(ruleVersion)
      .values([...firstRules, ...changedRules])
      .onConflictDoUpdate({
        target: [ruleVersion.tenderId, ruleVersion.ruleId, ruleVersion.version],
        set: {
          title: sql`excluded.title`,
          value: sql`excluded.value`,
          quotes: sql`excluded.quotes`,
          otherWay: sql`excluded.other_way`,
        },
      });
  });
}
