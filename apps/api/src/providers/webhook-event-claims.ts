import type { SqlClient } from '@episode/db';
import type { EventClaimStore } from './webhooks.ts';

// Durable event claims backed by claim_webhook_event and release_webhook_event (migration 0024).
// Any number of API instances can share one table, so a replayed event applies once.
export function createPostgresEventClaims(client: SqlClient): EventClaimStore {
  return {
    async claim(eventId, jobId) {
      const { rows } = await client.query<{ claimed: boolean }>(
        'SELECT claim_webhook_event($1, $2) AS claimed',
        [eventId, jobId],
      );
      return rows[0]?.claimed === true;
    },
    async release(eventId, jobId) {
      await client.query('SELECT release_webhook_event($1, $2)', [eventId, jobId]);
    },
  };
}
