import { z } from 'zod';

export const textSchema = z
  .string()
  .nullish()
  .transform((text) => text ?? '');
