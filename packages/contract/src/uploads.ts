import { z } from 'zod';

export const maxUploadBytes = 5 * 1024 * 1024;
export const maxUploadsPerVisitor = 2;

export const uploadSchema = z.object({
  id: z.uuid(),
  fileName: z.string(),
  byteSize: z.int().positive(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});

export const uploadListSchema = z.array(uploadSchema);

export type Upload = z.infer<typeof uploadSchema>;
