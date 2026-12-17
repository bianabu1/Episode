import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { evaluateLicenses, type LockPackage } from './policy.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const lockPath = process.argv[2] ?? join(repoRoot, 'package-lock.json');

interface PackageLock {
  packages: Record<string, LockPackage>;
}

const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as PackageLock;
const result = evaluateLicenses(lock.packages);

for (const exception of result.exceptionsUsed) console.warn(`accepted exception: ${exception}`);
for (const violation of result.violations) {
  const detail = violation.reason === 'missing' ? 'no license declared' : `license ${violation.license} not allowed`;
  console.error(`license violation: ${violation.package} (${detail})`);
}

if (result.violations.length > 0) {
  console.error(`License policy failed: ${result.violations.length} violation(s) in ${result.checked} production packages.`);
  process.exit(1);
}

console.log(`License policy passed: ${result.checked} production packages checked.`);
