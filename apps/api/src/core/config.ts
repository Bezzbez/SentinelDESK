import { z } from 'zod';

/** Whether a setting points to this computer. Anything else must be encrypted. */
export const isLocal = (url: string) =>
  ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);

const Config = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z
    .url()
    .refine(
      (url) => isLocal(url) || new URL(url).searchParams.get('sslmode') === 'verify-full',
      'a database on another computer needs sslmode=verify-full',
    ),
  API_PORT: z.coerce.number().int().default(4000),
  WEB_ORIGIN: z
    .url()
    .refine((url) => isLocal(url) || url.startsWith('https://'), 'must start with https://')
    .transform((url) => new URL(url).origin),
  SECRET_KEY: z
    .base64()
    .transform((key) => Buffer.from(key, 'base64'))
    .refine((key) => key.length === 32, 'must be 32 bytes in base64'),
  SMTP_URL: z.url(),
  MAIL_FROM: z.string().min(3),
  REGISTRATION: z.literal('invite').default('invite'),
});
export type Config = z.infer<typeof Config>;

/** Stops the program with the names of bad settings, never their values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = Config.safeParse(env);
  if (result.success) return result.data;
  const names = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`);
  throw new Error(`Check these settings in .env:\n${names.join('\n')}`);
}
