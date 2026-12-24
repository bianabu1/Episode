// Environment configuration (EP-1201, guide section 12). Each environment (development, staging, production) declares the keys it
// needs. Values come from the environment at runtime. A secret-looking literal in a configuration file fails the check, and an
// environment with a missing key cannot start. Production must be named explicitly; nothing defaults to it.

export const ENVIRONMENT_NAMES = ['development', 'staging', 'production'] as const;
export type EnvironmentName = (typeof ENVIRONMENT_NAMES)[number];

const SECRET_LITERAL = /(sk|pk|ghp|xox[bp])[-_A-Za-z0-9]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|password\s*=\s*\S+/i;

export interface EnvironmentSpec {
  name: EnvironmentName;
  requiredKeys: readonly string[];
  // Non-secret values that are fixed per environment. Anything secret must come from the runtime environment instead.
  fixed: Readonly<Record<string, string>>;
}

export function resolveEnvironmentName(value: string | undefined): EnvironmentName {
  if (value === undefined || value.trim() === '') throw new Error('EPISODE_ENV must be set explicitly; there is no default environment');
  if (!(ENVIRONMENT_NAMES as readonly string[]).includes(value)) throw new Error(`unknown environment: ${value}`);
  return value as EnvironmentName;
}

export function findSecretLiterals(spec: EnvironmentSpec): string[] {
  return Object.entries(spec.fixed)
    .filter(([, value]) => SECRET_LITERAL.test(value))
    .map(([key]) => key);
}

export function checkEnvironment(spec: EnvironmentSpec, runtime: Readonly<Record<string, string | undefined>>): {
  ready: boolean;
  missing: string[];
  secretLiterals: string[];
} {
  const missing = spec.requiredKeys.filter((key) => {
    const fromFixed = spec.fixed[key];
    const fromRuntime = runtime[key];
    return (fromFixed === undefined || fromFixed === '') && (fromRuntime === undefined || fromRuntime === '');
  });
  const secretLiterals = findSecretLiterals(spec);
  return { ready: missing.length === 0 && secretLiterals.length === 0, missing, secretLiterals };
}
