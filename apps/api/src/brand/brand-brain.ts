import { z } from 'zod';

// Brand Brain (EP-0304). Every profile field is a fact. A fact is either verified
// by a named user or inferred by a model with a confidence score. The two shapes
// are distinct types, so consumers must choose which kind they accept.

const provenanceSchema = z
  .object({
    source: z.enum(['user', 'document', 'website', 'ai_extraction']),
    sourceRef: z.string().max(500).optional(),
    capturedAt: z.iso.datetime(),
  })
  .strict();

const inferenceProvenanceSchema = provenanceSchema.extend({
  model: z.string().min(1).max(120),
  confidence: z.number().min(0).max(1),
});

export type Provenance = z.infer<typeof provenanceSchema>;
export type InferenceProvenance = z.infer<typeof inferenceProvenanceSchema>;

export type Fact<T> =
  | { status: 'verified'; value: T; provenance: Provenance; verifiedBy: string; verifiedAt: string }
  | { status: 'inferred'; value: T; provenance: InferenceProvenance };

function factSchema<T extends z.ZodType>(value: T): z.ZodType<Fact<z.infer<T>>> {
  return z.discriminatedUnion('status', [
    z
      .object({
        status: z.literal('verified'),
        value,
        provenance: provenanceSchema,
        verifiedBy: z.uuid(),
        verifiedAt: z.iso.datetime(),
      })
      .strict(),
    z
      .object({
        status: z.literal('inferred'),
        value,
        provenance: inferenceProvenanceSchema,
      })
      .strict(),
  ]) as unknown as z.ZodType<Fact<z.infer<T>>>;
}

const textFact = factSchema(z.string().min(1).max(2000));
const listFact = factSchema(z.array(z.string().min(1).max(200)).max(50));

export const brandProfileSchema = z
  .object({
    positioning: textFact.optional(),
    audience: textFact.optional(),
    voice: textFact.optional(),
    visualIdentity: textFact.optional(),
    products: listFact.optional(),
    competitors: listFact.optional(),
    approvedMessaging: listFact.optional(),
    prohibitedMessaging: listFact.optional(),
  })
  .strict();

export type BrandProfile = z.infer<typeof brandProfileSchema>;

export interface BrandProfileVersion {
  version: number;
  body: BrandProfile;
  editedBy: string;
  editedAt: string;
}

export function parseBrandProfile(input: unknown): BrandProfile {
  return brandProfileSchema.parse(input);
}

// Splits a profile into the values a verified reader may rely on and the values
// that only a model proposed. Keys with no value are omitted from both groups.
export function separateFacts(profile: BrandProfile): {
  verified: Record<string, unknown>;
  inferred: Record<string, unknown>;
} {
  const verified: Record<string, unknown> = {};
  const inferred: Record<string, unknown> = {};
  for (const [key, fact] of Object.entries(profile)) {
    if (fact === undefined) {
      continue;
    }
    (fact.status === 'verified' ? verified : inferred)[key] = fact.value;
  }
  return { verified, inferred };
}

export function verifyFact<T>(fact: Fact<T>, userId: string, now: Date): Fact<T> {
  if (fact.status === 'verified') {
    return fact;
  }
  return {
    status: 'verified',
    value: fact.value,
    provenance: fact.provenance,
    verifiedBy: userId,
    verifiedAt: now.toISOString(),
  };
}

// Editing never modifies earlier versions. The next version number follows the
// highest existing number so gaps from removed history cannot cause reuse.
export function nextBrandProfileVersion(
  history: readonly BrandProfileVersion[],
  body: BrandProfile,
  editedBy: string,
  now: Date,
): BrandProfileVersion {
  const latest = history.reduce((max, entry) => Math.max(max, entry.version), 0);
  return { version: latest + 1, body, editedBy, editedAt: now.toISOString() };
}
