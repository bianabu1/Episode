// Immutable artifact promotion (EP-1202, guide section 12). One container image is built per commit, and the same digest is
// promoted through development, staging and production. Configuration and secrets are injected at runtime, never baked into
// the image. A digest comparison proves that what was deployed is what was tested.

export const ENVIRONMENTS = ['development', 'staging', 'production'] as const;
export type Environment = (typeof ENVIRONMENTS)[number];

const DIGEST = /^sha256:[a-f0-9]{64}$/;

export interface Promotion {
  environment: Environment;
  digest: string;
}

export interface PromotionLedger {
  promote(environment: Environment, digest: string): void;
  deployed(environment: Environment): string | null;
  verifyDeployment(environment: Environment, testedDigest: string): boolean;
}

export function createPromotionLedger(): PromotionLedger {
  const current = new Map<Environment, string>();
  return {
    promote(environment, digest) {
      if (!DIGEST.test(digest)) throw new Error('an image must be referenced by a sha256 digest, not a mutable tag');
      const index = ENVIRONMENTS.indexOf(environment);
      if (index > 0) {
        const previous = ENVIRONMENTS[index - 1]!;
        if (current.get(previous) !== digest) {
          throw new Error(`${environment} can only receive the digest already verified in ${previous}`);
        }
      }
      current.set(environment, digest);
    },
    deployed(environment) {
      return current.get(environment) ?? null;
    },
    verifyDeployment(environment, testedDigest) {
      return current.get(environment) === testedDigest;
    },
  };
}
