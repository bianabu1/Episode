import { ApiError } from '../lib/api-client';

// The API answers 404 to client viewers and non-members (ADR 0037), so the
// overview says it is unavailable rather than claiming the org does not exist.
export function overviewErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  switch (error.code) {
    case 'not_found':
      return 'The executive overview is available to agency team members only.';
    case 'unauthenticated':
      return 'Your session has ended. Please sign in again.';
    case 'NETWORK_ERROR':
    case 'TIMEOUT':
      return 'The overview could not be loaded. Check your connection and try again.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
