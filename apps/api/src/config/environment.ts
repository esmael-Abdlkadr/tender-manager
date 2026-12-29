import { z } from 'zod';

const secretSchema = z.string().min(32);
const optionalSchema = z
  .string()
  .trim()
  .transform((value) => value || undefined)
  .optional();

const gmailNames = [
  'GMAIL_CLIENT_ID',
  'GMAIL_CLIENT_SECRET',
  'GMAIL_REFRESH_TOKEN',
  'GMAIL_RECIPIENT',
] as const;

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    COOKIE_SECRET: secretSchema,
    TIMER_SECRET: secretSchema,
    GEMINI_API_KEY: optionalSchema,
    GMAIL_CLIENT_ID: optionalSchema,
    GMAIL_CLIENT_SECRET: optionalSchema,
    GMAIL_REFRESH_TOKEN: optionalSchema,
    GMAIL_RECIPIENT: z.email().or(z.literal('')).optional(),
    CALENDAR_ID: optionalSchema,
    CALENDAR_REFRESH_TOKEN: optionalSchema,
    AGENT_EVERY_MINUTES: z.coerce.number().int().min(0).max(1440).default(0),
    APP_URL: z.url().default('http://localhost:5480'),
  })
  .superRefine((environment, context) => {
    const missing = gmailNames.filter((name) => !environment[name]);
    if (missing.length > 0 && missing.length < gmailNames.length) {
      context.addIssue(`Gmail also needs ${missing.join(', ')}`);
    }
    if (Boolean(environment.CALENDAR_ID) !== Boolean(environment.CALENDAR_REFRESH_TOKEN)) {
      context.addIssue('Google Calendar needs CALENDAR_ID and CALENDAR_REFRESH_TOKEN');
    }
    if (environment.CALENDAR_ID && missing.length === gmailNames.length) {
      context.addIssue(`Google Calendar also needs ${gmailNames.join(', ')}`);
    }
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
