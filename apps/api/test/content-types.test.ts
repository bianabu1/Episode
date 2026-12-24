import { describe, expect, it } from 'vitest';
import { CONTENT_TYPES, type ContentType, offeredContentTypes, requireOfferable, validateCatalogue } from '../src/creative/content-types.ts';

// EP-0608: the Studio offers a content type only when its path is verified and its flag is on.

const verified = (overrides: Partial<ContentType> = {}): ContentType => ({
  id: 'motion_graphics',
  label: 'Motion graphics',
  productionPath: 'deterministic',
  editableAfterRender: 'yes',
  mandatoryChecks: ['timing'],
  pathVerified: true,
  ...overrides,
});

describe('content-type catalogue (EP-0608)', () => {
  it('offers nothing while no path is verified, even with every flag on', () => {
    const everyFlag = new Set(CONTENT_TYPES.map((type) => type.id));
    expect(offeredContentTypes(CONTENT_TYPES, everyFlag)).toEqual([]);
  });

  it('offers a verified type only when its feature flag is on', () => {
    const types = [verified({ id: 'a' }), verified({ id: 'b' })];
    expect(offeredContentTypes(types, new Set(['a'])).map((t) => t.id)).toEqual(['a']);
    expect(offeredContentTypes(types, new Set())).toEqual([]);
  });

  it('refuses a request for a type that is unverified or not flagged', () => {
    const types = [verified({ id: 'a', pathVerified: false }), verified({ id: 'b' })];
    expect(() => requireOfferable(types, new Set(['a', 'b']), 'a')).toThrow(/not offered: a/);
    expect(() => requireOfferable(types, new Set(), 'b')).toThrow(/not offered: b/);
    expect(() => requireOfferable(types, new Set(['b']), 'missing')).toThrow(/unknown content type: missing/);
    expect(requireOfferable(types, new Set(['b']), 'b').id).toBe('b');
  });

  it('rejects a duplicate id, a missing label, or a row with no mandatory checks', () => {
    expect(() => validateCatalogue([verified({ id: 'x' }), verified({ id: 'x' })])).toThrow(/duplicate content type: x/);
    expect(() => validateCatalogue([verified({ label: '  ' })])).toThrow(/no label/);
    expect(() => validateCatalogue([verified({ mandatoryChecks: [] })])).toThrow(/no mandatory checks/);
  });
});
