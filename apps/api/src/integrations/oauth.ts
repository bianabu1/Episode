// OAuth connection framework (EP-0801, guide section 8). Each connected social or ad account holds least-privilege scopes
// and a token. A revoked or expired token moves the connection to "needs attention", which blocks publishing until the
// customer re-authorizes. Tokens are never written to logs: the only text a connection produces for logging is its
// redacted description. Token storage itself is outside this module (secret manager or encrypted at rest).

export type ConnectionState = 'active' | 'needs_attention' | 'reauthorization_required' | 'disconnected';

export interface Connection {
  id: string;
  platform: string;
  grantedScopes: readonly string[];
  tokenExpiresAt: Date | null;
  revoked: boolean;
  state: ConnectionState;
}

// Scopes a platform action needs. A connection without the scope cannot perform the action.
export function hasScopes(connection: Pick<Connection, 'grantedScopes'>, required: readonly string[]): boolean {
  return required.every((scope) => connection.grantedScopes.includes(scope));
}

export function evaluateConnection(connection: Connection, now: Date): ConnectionState {
  if (connection.state === 'disconnected') return 'disconnected';
  if (connection.revoked) return 'reauthorization_required';
  if (connection.tokenExpiresAt !== null && connection.tokenExpiresAt <= now) return 'needs_attention';
  return 'active';
}

export function publishingAllowed(connection: Connection, now: Date, requiredScopes: readonly string[]): { allowed: boolean; reason: string } {
  const state = evaluateConnection(connection, now);
  if (state !== 'active') return { allowed: false, reason: `connection is ${state.replace('_', ' ')}` };
  if (!hasScopes(connection, requiredScopes)) return { allowed: false, reason: 'connection lacks a scope this action needs' };
  return { allowed: true, reason: 'ok' };
}

// The only representation of a connection that may reach logs. It carries no token and no secret.
export function describeForLog(connection: Connection): string {
  return `connection ${connection.id} (${connection.platform}) scopes=${connection.grantedScopes.length} state=${connection.state}`;
}
