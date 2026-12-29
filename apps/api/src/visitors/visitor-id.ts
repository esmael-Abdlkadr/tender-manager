import { z } from 'zod';

export const visitorIdSchema = z.uuid().brand<'VisitorId'>();

export type VisitorId = z.infer<typeof visitorIdSchema>;
