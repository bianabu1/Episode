import { describe, expect, it } from 'vitest';
import { topologicalOrder } from '../src/workflows/definition.ts';
import { STANDARD_LIFECYCLE_TEMPLATE_ID, createTenantTemplates, standardLifecycleTemplate } from '../src/workflows/templates.ts';

// EP-0704: the standard lifecycle is valid and ordered; a template instantiated in tenant A is invisible to tenant B.

describe('workflow templates (EP-0704)', () => {
  it('provides the standard delivery lifecycle in order, with gates before publishing', () => {
    const template = standardLifecycleTemplate();
    expect(topologicalOrder(template.nodes)).toEqual([
      'brief',
      'campaign',
      'production',
      'quality',
      'art_review',
      'owner_approval',
      'publishing',
      'reporting',
    ]);
  });

  it('lets a tenant instantiate its own template, with an independent copy', () => {
    const templates = createTenantTemplates();
    templates.register('tenant-a', standardLifecycleTemplate());
    const copy = templates.instantiate('tenant-a', STANDARD_LIFECYCLE_TEMPLATE_ID, 'wf-launch');
    expect(copy.workflowId).toBe('wf-launch');
    copy.nodes[0]!.timeoutSeconds = 1;
    expect(templates.read('tenant-a', STANDARD_LIFECYCLE_TEMPLATE_ID)!.nodes[0]!.timeoutSeconds).toBe(3600);
  });

  it('never lets tenant B read, instantiate or see a template registered by tenant A', () => {
    const templates = createTenantTemplates();
    templates.register('tenant-a', standardLifecycleTemplate());
    expect(templates.read('tenant-b', STANDARD_LIFECYCLE_TEMPLATE_ID)).toBeNull();
    expect(() => templates.instantiate('tenant-b', STANDARD_LIFECYCLE_TEMPLATE_ID, 'wf-x')).toThrow(/not available to this tenant/);
  });
});
