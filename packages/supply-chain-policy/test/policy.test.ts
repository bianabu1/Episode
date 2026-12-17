import { describe, expect, it } from 'vitest';
import { evaluateLicenses, isLicenseAllowed, packageNameFromLockKey } from '../src/policy.ts';

describe('evaluateLicenses', () => {
  it('passes permissive production licenses', () => {
    const result = evaluateLicenses({
      '': { name: 'root' },
      'node_modules/a': { version: '1.0.0', license: 'MIT' },
    });
    expect(result.violations).toEqual([]);
    expect(result.checked).toBe(1);
  });

  it('flags copyleft and missing licenses in production packages', () => {
    const result = evaluateLicenses({
      'node_modules/gpl-lib': { version: '2.0.0', license: 'GPL-3.0' },
      'node_modules/no-license': { version: '0.1.0' },
    });
    expect(result.violations).toEqual([
      { package: 'gpl-lib@2.0.0', license: 'GPL-3.0', reason: 'disallowed' },
      { package: 'no-license@0.1.0', license: '', reason: 'missing' },
    ]);
  });

  it('ignores dev-only packages and first-party workspace links', () => {
    const result = evaluateLicenses({
      'node_modules/tool': { version: '1.0.0', license: 'GPL-3.0', dev: true },
      'packages/auth': { version: '0.1.0', link: true },
    });
    expect(result).toEqual({ checked: 0, violations: [], exceptionsUsed: [] });
  });

  it('applies a reviewed exception only to the matching package and license', () => {
    const result = evaluateLicenses({
      'node_modules/sharp': { version: '0.35.0', license: 'LGPL-3.0-or-later' },
      'node_modules/sharp-other': { version: '1.0.0', license: 'GPL-3.0' },
    });
    expect(result.exceptionsUsed).toHaveLength(1);
    expect(result.violations).toEqual([{ package: 'sharp-other@1.0.0', license: 'GPL-3.0', reason: 'disallowed' }]);
  });

  it('does not apply an exception when another rejected term is not excepted', () => {
    const result = evaluateLicenses({
      'node_modules/sharp': { version: '0.35.0', license: 'LGPL-3.0-or-later AND GPL-3.0' },
      'node_modules/caniuse-lite': { version: '1.0.0', license: '(CC-BY-4.0 OR GPL-3.0)' },
    });
    expect(result.exceptionsUsed).toEqual([]);
    expect(result.violations.map((v) => v.package)).toEqual(['sharp@0.35.0', 'caniuse-lite@1.0.0']);
  });

  it('applies an exception when every rejected term is the excepted license', () => {
    const result = evaluateLicenses({
      'node_modules/@img/sharp-linux-x64': { version: '0.35.0', license: '(LGPL-3.0-or-later AND MIT)' },
    });
    expect(result.violations).toEqual([]);
    expect(result.exceptionsUsed).toEqual(['@img/sharp-linux-x64@0.35.0 ((LGPL-3.0-or-later AND MIT)) via @img/sharp-']);
  });

  it('labels packages without a version and treats a blank license as missing', () => {
    const result = evaluateLicenses({
      'node_modules/unversioned': { license: '   ' },
    });
    expect(result.violations).toEqual([{ package: 'unversioned@unknown', license: '', reason: 'missing' }]);
  });
});

describe('isLicenseAllowed', () => {
  it('requires every AND term and one OR term', () => {
    expect(isLicenseAllowed('MIT AND ISC')).toBe(true);
    expect(isLicenseAllowed('Apache-2.0 AND LGPL-3.0-or-later')).toBe(false);
    expect(isLicenseAllowed('(MIT OR GPL-3.0)')).toBe(true);
  });
});

describe('packageNameFromLockKey', () => {
  it('extracts nested scoped package names', () => {
    expect(packageNameFromLockKey('node_modules/a/node_modules/@scope/b')).toBe('@scope/b');
  });
});
