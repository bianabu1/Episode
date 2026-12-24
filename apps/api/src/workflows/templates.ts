// Workflow templates (EP-0704, guide section 9). A template is a reusable definition, such as the standard delivery lifecycle
// (brief, campaign, production, review, approval, publishing, reporting). Instantiating a template copies it into one
// tenant's workflows. A template is read and copied only inside the tenant that owns it, so a tenant never reads or changes
// another tenant's workflow.

import { type WorkflowDefinition, type WorkflowNode, validateDefinition } from './definition.ts';

function step(id: string, overrides: Partial<WorkflowNode>): WorkflowNode {
  return {
    id,
    type: 'task',
    schema: `${id}.v1`,
    owner: 'team-leader',
    dependsOn: [],
    timeoutSeconds: 3600,
    retry: { maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 60_000 },
    idempotent: true,
    approvalRule: 'none',
    compensation: null,
    observability: { metric: `${id}.duration` },
    ...overrides,
  };
}

export const STANDARD_LIFECYCLE_TEMPLATE_ID = 'standard-delivery-lifecycle';

// brief -> campaign -> production -> quality gate -> art-director review -> owner approval -> publishing -> reporting
export function standardLifecycleTemplate(): WorkflowDefinition {
  return {
    workflowId: STANDARD_LIFECYCLE_TEMPLATE_ID,
    nodes: [
      step('brief', {}),
      step('campaign', { dependsOn: ['brief'] }),
      step('production', { dependsOn: ['campaign'] }),
      step('quality', { type: 'quality_gate', approvalRule: 'owner', dependsOn: ['production'] }),
      step('art_review', { type: 'art_director_approval', approvalRule: 'art_director', dependsOn: ['quality'] }),
      step('owner_approval', { approvalRule: 'owner', dependsOn: ['art_review'] }),
      step('publishing', { type: 'publish', idempotent: false, dependsOn: ['owner_approval'] }),
      step('reporting', { dependsOn: ['publishing'] }),
    ],
  };
}

export interface TenantTemplates {
  register(tenantId: string, definition: WorkflowDefinition): void;
  read(tenantId: string, templateId: string): WorkflowDefinition | null;
  instantiate(tenantId: string, templateId: string, newWorkflowId: string): WorkflowDefinition;
}

// Each tenant has its own template space. Nothing is shared across tenants, and an unknown or foreign template reads as null.
export function createTenantTemplates(): TenantTemplates {
  const byTenant = new Map<string, Map<string, WorkflowDefinition>>();
  const spaceFor = (tenantId: string): Map<string, WorkflowDefinition> => {
    let space = byTenant.get(tenantId);
    if (!space) {
      space = new Map();
      byTenant.set(tenantId, space);
    }
    return space;
  };

  return {
    register(tenantId, definition) {
      const problems = validateDefinition(definition);
      if (problems.length > 0) throw new Error(`invalid template: ${problems.join('; ')}`);
      spaceFor(tenantId).set(definition.workflowId, structuredClone(definition));
    },
    read(tenantId, templateId) {
      const found = spaceFor(tenantId).get(templateId);
      return found ? structuredClone(found) : null;
    },
    instantiate(tenantId, templateId, newWorkflowId) {
      const template = spaceFor(tenantId).get(templateId);
      if (!template) throw new Error(`template ${templateId} is not available to this tenant`);
      const copy: WorkflowDefinition = { workflowId: newWorkflowId, nodes: structuredClone(template.nodes) as WorkflowNode[] };
      const problems = validateDefinition(copy);
      if (problems.length > 0) throw new Error(`invalid workflow: ${problems.join('; ')}`);
      return copy;
    },
  };
}
