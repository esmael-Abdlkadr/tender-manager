import { z } from 'zod';

const secretSchema = z.string().min(32);

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  COOKIE_SECRET: secretSchema,
  TIMER_SECRET: secretSchema,
  GEMINI_API_KEY: z.string().optional(),
});

export type Environment = Readonly<z.infer<typeof environmentSchema>>;

export const ENVIRONMENT = Symbol('ENVIRONMENT');

export function readEnvironment(variables: NodeJS.ProcessEnv): Environment {
  const result = environmentSchema.safeParse(variables);
  if (!result.success) {
    throw new Error(`Invalid environment\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
