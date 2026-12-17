import type { OrgOption } from './WorkspaceShell';

// Placeholder until the web app can read the signed-in user's organizations from the API.
// Replace with a session lookup when the web-to-API session path exists.
export const PLACEHOLDER_CURRENT_ORG_ID = 'personal';
export const PLACEHOLDER_ORGANIZATIONS: readonly OrgOption[] = [
  { id: PLACEHOLDER_CURRENT_ORG_ID, name: 'Personal workspace' },
];
