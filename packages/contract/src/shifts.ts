import { z } from 'zod';

const instantSchema = z.iso.datetime({ offset: true });

export const shiftAgentSchema = z.enum(['finder', 'writer', 'buyer', 'guard', 'rescuer']);

export const shiftStateSchema = z.enum(['working', 'done', 'stopped']);

const shiftStepSchema = z.object({
  id: z.int(),
  agent: shiftAgentSchema,
  words: z.string(),
  detail: z.string().nullable(),
  bidId: z.uuid().nullable(),
  at: instantSchema,
});

export const shiftSchema = z.object({
  id: z.uuid(),
  state: shiftStateSchema,
  startedAt: instantSchema,
  touchedAt: instantSchema,
  steps: z.array(shiftStepSchema),
});

export type ShiftAgent = z.infer<typeof shiftAgentSchema>;
export type ShiftState = z.infer<typeof shiftStateSchema>;
export type ShiftStep = z.infer<typeof shiftStepSchema>;
export type Shift = z.infer<typeof shiftSchema>;
