import { ApiError } from './api';

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  return 'Could not reach the server, please try again';
}

export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path.split('.')[0];
    if (field && !result[field]) {
      result[field] = issue.message;
    }
  }
  return result;
}
