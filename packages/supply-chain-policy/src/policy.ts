export const ALLOWED_LICENSES: ReadonlySet<string> = new Set([
  '0BSD',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'BlueOak-1.0.0',
  'CC0-1.0',
  'ISC',
  'MIT',
  'Python-2.0',
]);

// Reviewed exceptions. Each needs owner sign-off; remove the entry when the dependency is replaced.
export const LICENSE_EXCEPTIONS: ReadonlyArray<{ packagePrefix: string; license: string; reason: string }> = [
  {
    packagePrefix: 'sharp',
    license: 'LGPL-3.0-or-later',
    reason: 'Prebuilt libvips loaded dynamically by next image optimization. Accepted by owner bburish 2026-12-17 (G-029).',
  },
  {
    packagePrefix: '@img/sharp-',
    license: 'LGPL-3.0-or-later',
    reason: 'Platform binaries for sharp. Accepted by owner bburish 2026-12-17 with sharp (G-029).',
  },
  {
    packagePrefix: 'caniuse-lite',
    license: 'CC-BY-4.0',
    reason: 'Browser compatibility data, not shipped as code. Accepted by owner bburish 2026-12-17 (G-029).',
  },
];

export interface LockPackage {
  name?: string;
  version?: string;
  license?: string;
  dev?: boolean;
  link?: boolean;
}

export interface LicenseViolation {
  package: string;
  license: string;
  reason: 'disallowed' | 'missing';
}

export interface PolicyResult {
  checked: number;
  violations: LicenseViolation[];
  exceptionsUsed: string[];
}

export function packageNameFromLockKey(key: string): string {
  const marker = 'node_modules/';
  const index = key.lastIndexOf(marker);
  return index === -1 ? key : key.slice(index + marker.length);
}

// Supports the subset of SPDX used in practice: "A", "A AND B", "A OR B", optional parentheses.
export function isLicenseAllowed(expression: string): boolean {
  const normalized = expression.replace(/[()]/g, ' ').trim();
  const orParts = normalized.split(/\s+OR\s+/);
  return orParts.some((orPart) =>
    orPart.split(/\s+AND\s+/).every((atom) => ALLOWED_LICENSES.has(atom.trim())),
  );
}

// An exception applies only when every term the policy would reject is the excepted license.
function findException(name: string, license: string): string | undefined {
  const rejectedTerms = license
    .replace(/[()]/g, ' ')
    .split(/\s+(?:AND|OR)\s+/)
    .map((term) => term.trim())
    .filter((term) => !ALLOWED_LICENSES.has(term));
  return LICENSE_EXCEPTIONS.find(
    (exception) =>
      rejectedTerms.every((term) => term === exception.license) &&
      (name === exception.packagePrefix || name.startsWith(exception.packagePrefix)),
  )?.packagePrefix;
}

// Evaluates production dependencies only. First-party workspace packages are skipped.
export function evaluateLicenses(lockPackages: Record<string, LockPackage>): PolicyResult {
  const violations: LicenseViolation[] = [];
  const exceptionsUsed: string[] = [];
  let checked = 0;
  for (const [key, entry] of Object.entries(lockPackages)) {
    if (key === '' || entry.dev || entry.link || !key.includes('node_modules/')) continue;
    checked += 1;
    const name = packageNameFromLockKey(key);
    const label = `${name}@${entry.version ?? 'unknown'}`;
    const license = typeof entry.license === 'string' ? entry.license.trim() : '';
    if (!license) {
      violations.push({ package: label, license: '', reason: 'missing' });
    } else if (!isLicenseAllowed(license)) {
      const exception = findException(name, license);
      if (exception) {
        exceptionsUsed.push(`${label} (${license}) via ${exception}`);
      } else {
        violations.push({ package: label, license, reason: 'disallowed' });
      }
    }
  }
  return { checked, violations, exceptionsUsed };
}
