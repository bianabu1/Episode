import { ApiError } from '../lib/api-client';

// Never echoes upstream text. Write-side 403 means the caller is not an owner or
// admin for the action, which is why the message names the permission.
export function settingsErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  switch (error.status) {
    case 403:
      return 'You do not have permission to change these settings.';
    case 404:
      return 'These settings are available to agency team members only.';
    case 422:
      return 'Some values are not valid. Check the time zone and try again.';
  }
  switch (error.code) {
    case 'unauthenticated':
      return 'Your session has ended. Please sign in again.';
    case 'NETWORK_ERROR':
    case 'TIMEOUT':
      return 'The settings could not be reached. Check your connection and try again.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
