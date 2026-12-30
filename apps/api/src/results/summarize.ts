import type { ChangedText, ChangeResult, Results, WayResult } from '@tender/contract';
import type { Finding, MarkedChange, MarkedItem } from './marked-change.js';
import { scoreFindings } from './score-findings.js';
import type { TestAnswer } from './test-files.js';

export function summarize(
  changes: readonly MarkedChange[],
  answers: readonly TestAnswer[],
): Results {
  return {
    model: answers[0]?.model ?? null,
    plannedFinal: changes.filter(({ group }) => group === 'final').length,
    changes: changes.flatMap((change): ChangeResult[] => {
      const { buyer, group, noticeUrl, tenderId, title } = change;
      const ofChange = answers.filter((answer) => answer.tenderId === tenderId);
      const agent = ofChange.find(({ way }) => way === 'agent');
      const simple = ofChange.find(({ way }) => way === 'simple');
      return agent && simple
        ? [
            {
              tenderId,
              title,
              buyer,
              noticeUrl,
              group,
              agent: toWayResult(change, agent),
              simple: toWayResult(change, simple),
            },
          ]
        : [];
    }),
  };
}

function toWayResult(change: MarkedChange, { findings }: TestAnswer): WayResult {
  const { falseAlarms, found, missed, withoutProof } = scoreFindings(change, findings ?? []);
  return {
    hasAnswer: findings !== null,
    found: found.map(ofItem),
    missed: missed.map(ofItem),
    falseAlarms: falseAlarms.map(ofFinding),
    withoutProof: withoutProof.map(ofFinding),
  };
}

function ofItem({ after, before, title }: MarkedItem): ChangedText {
  return { title, text: after || before };
}

function ofFinding({ quotes, title }: Finding): ChangedText {
  return { title, text: quotes.join('\n') };
}
