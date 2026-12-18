import { z } from 'zod';
import { contentLanguageSchema } from '../content-language/content-language.ts';

// Input rules for campaigns (EP-0306). Status moves and access checks live in the
// SQL functions in migration 0009; this layer only rejects malformed input early.

export const CAMPAIGN_PLATFORMS = [
  'instagram',
  'facebook',
  'linkedin',
  'x',
  'tiktok',
  'youtube',
  'pinterest',
  'snapchat',
  'email',
  'web',
] as const;

export const CAMPAIGN_STATUSES = ['draft', 'in_review', 'approved', 'active', 'paused', 'completed'] as const;

const isRealCalendarDate = (value: string): boolean => {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isRealCalendarDate, 'must be a real calendar date (YYYY-MM-DD)');

const platformsSchema = z
  .array(z.enum(CAMPAIGN_PLATFORMS))
  .max(10)
  .default([])
  .transform((platforms) => [...new Set(platforms)]);

const campaignFieldsObject = z.object({
  title: z.string().trim().min(1).max(200),
  objective: z.string().trim().min(1).max(2000).nullish(),
  strategy: z.string().trim().min(1).max(5000).nullish(),
  platforms: platformsSchema,
  budgetCents: z.number().int().min(0).max(100_000_000_000).nullish(),
  budgetCurrency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .default('USD'),
  startsOn: dateSchema.nullish(),
  endsOn: dateSchema.nullish(),
  contentLanguage: contentLanguageSchema,
});

const datesInOrder = (value: { startsOn?: string | null; endsOn?: string | null }): boolean =>
  !value.startsOn || !value.endsOn || value.endsOn >= value.startsOn;
const dateOrderIssue = { message: 'endsOn must not be before startsOn', path: ['endsOn'] };

export const campaignFieldsSchema = campaignFieldsObject.refine(datesInOrder, dateOrderIssue);

// Create and update bodies add server-checked fields on top of the shared rules.
// Strict mode rejects unknown keys, so clients cannot set owner, status or org.
export const campaignCreateBodySchema = campaignFieldsObject
  .extend({ accountId: z.uuid() })
  .strict()
  .refine(datesInOrder, dateOrderIssue);

export const campaignUpdateBodySchema = campaignFieldsObject
  .extend({
    expectedVersion: z.number().int().min(1),
    ownerId: z.uuid().nullish(),
  })
  .strict()
  .refine(datesInOrder, dateOrderIssue);

export const campaignStatusSchema = z.enum(CAMPAIGN_STATUSES);

export const campaignListFilterSchema = z.object({
  status: campaignStatusSchema.nullish(),
  ownerId: z.uuid().nullish(),
  accountId: z.uuid().nullish(),
  search: z.string().trim().min(1).max(200).nullish(),
});

export type CampaignFields = z.infer<typeof campaignFieldsSchema>;
