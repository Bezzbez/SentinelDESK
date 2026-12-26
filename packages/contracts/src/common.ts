import { z } from 'zod';

export const roles = ['admin', 'manager', 'member'] as const;
export const Role = z.enum(roles);
export type Role = z.infer<typeof Role>;

export const AccountStatus = z.enum(['active', 'suspended']);

/** The id of a record. `ask` is what someone reads next to a field in which nothing is chosen. */
export const chosenId = (ask: string) =>
  z
    .uuid(ask)
    // One spelling, so that ids can be compared as text.
    .toLowerCase();
export const Id = chosenId('Choose one from the list.');
export const Email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email('Enter a valid email address.'));

/**
 * Control, invisible and direction-changing characters, and letters that look like nothing.
 * The joiner between Arabic letters is allowed, because Persian names need it.
 */
const hidden =
  /(?<!\p{Script=Arabic})\u200c|\u200c(?!\p{Script=Arabic})|(?!\u200c)[\p{C}\p{Zl}\p{Zp}\u115f\u1160\u2800\u3164\uffa0]/u;
/** Names appear in emails and in the audit trail, so they must not pass for anything else. */
export const Name = z
  .string()
  .trim()
  .min(1, 'Enter a name.')
  .max(120)
  .refine((name) => !hidden.test(name), 'Remove line breaks and invisible characters.')
  .refine((name) => !/:\/\/|www\./i.test(name), 'A name cannot contain a link.')
  .refine(
    (name) => !/^sentineldesk/i.test(name.normalize('NFKC').replace(/\s/g, '')),
    'This name is reserved. Choose another one.',
  );
/** Several lines are fine. A null character or half a character cannot be stored. */
export const longText = (most: number) =>
  z
    .string()
    .trim()
    .max(most, `Use at most ${most.toLocaleString('en')} characters.`)
    .refine(
      (text) => text.isWellFormed() && !text.includes('\0'),
      'Remove the unreadable characters.',
    );
/** Titles stay inside the app, so unlike names they may mention a link or the product. */
export const Title = z
  .string()
  .trim()
  .min(1, 'Enter a title.')
  .max(200, 'Use at most 200 characters.')
  .refine((title) => !hidden.test(title), 'Remove line breaks and invisible characters.');
/** A date without a time. */
export const Day = z.iso
  .date('Choose a date.')
  // PostgreSQL has no year 0.
  .refine((day) => day >= '0001-01-01', 'Choose a date.');
export const Slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lower-case letters, numbers and hyphens.')
  .min(2)
  .max(60);
export const Timestamp = z.iso.datetime();
export const Version = z.int().positive();

/** Checked as received: never trimmed or changed. */
export const NewPassword = z
  .string()
  .min(12, 'Use at least 12 characters.')
  .max(128, 'Use at most 128 characters.');
export const Password = z.string().min(1, 'Enter your password.').max(128);
export const Token = z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'This link is not valid.');
/** Six digits from the app, or a recovery code such as ABCDE-FGHJK. */
export const FactorCode = z.string().trim().min(6, 'Enter the code.').max(20);
export const AppCode = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6 digits.');
export const TimeZone = z.string().refine((zone) => {
  // An offset such as +05:00 also works, but knows nothing of summer time.
  if (/^[+-]/.test(zone)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}, 'Choose a valid time zone.');

/** A page of a list. Send `next` back as `cursor` to get the following one; null means the end. */
export const Paging = {
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
};
/** For lists sorted by a name or a title, which is part of the cursor and can be long. */
export const PagingByName = { ...Paging, cursor: z.string().max(1200).optional() };
export const Next = z.string().nullable();

/** What a list is sorted by. A minus turns it around: the latest, the most serious or Z first. */
export const sortedBy = <const Key extends string>(...keys: Key[]) =>
  z.enum(keys.flatMap((key): (Key | `-${Key}`)[] => [key, `-${key}`]));

/** The most rows in one file. */
export const mostFileRows = 10_000;
/** What a file cannot say about itself: how many rows it has, and whether some are missing. */
export const fileHeaders = { rows: 'X-Row-Count', cut: 'X-Rows-Left-Out' } as const;

export const ApiError = z.strictObject({
  error: z.strictObject({
    code: z.string(),
    message: z.string(),
    fields: z.record(z.string(), z.string()).optional(),
    requestId: z.string(),
  }),
});
export type ApiError = z.infer<typeof ApiError>;

/** For texts that must say something. A short one is told how much is missing. */
export const atLeast =
  (least: number, ask: string) =>
  (text: string, context: z.core.$RefinementCtx, path?: string[]) => {
    if (text.length >= least) return;
    const message = text ? `Write at least ${least} characters. You wrote ${text.length}.` : ask;
    context.addIssue({ code: 'custom', message, input: text, ...(path && { path }) });
  };
