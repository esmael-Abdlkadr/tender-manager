import type { Goal } from '@tender/contract';

export function withRule({ about, ...goal }: Goal, rule: string): Goal {
  return { ...goal, about: about.includes(rule) ? about : `${about} ${rule}` };
}
