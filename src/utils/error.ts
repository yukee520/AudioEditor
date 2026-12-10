import axios from 'axios';

export interface NormalizedError {
  code: string;
  message: string;
  status: number | null;
}

const FRIENDLY_MESSAGES: Record<string, string> = {
  network: 'Network unavailable. Please check your connection and try again.',
  timeout: 'The request took too long. Please try again.',
  unauthorized: 'Your session has expired. Please sign in again.',
  forbidden: 'You do not have permission to perform this action.',
  not_found: 'The requested resource could not be found.',
  conflict: 'The resource is in an unexpected state. Please refresh and try again.',
  rate_limited: 'Too many requests. Please wait a moment and try again.',
  server: 'The server ran into a problem. Please try again later.',
  validation: 'Some information is invalid. Please review and try again.',
  unknown: 'Something went wrong. Please try again.',
};

function statusToCode(status: number): string {
  if (status === 401) {
    return 'unauthorized';
  }
  if (status === 403) {
    return 'forbidden';
  }
  if (status === 404) {
    return 'not_found';
  }
  if (status === 409) {
    return 'conflict';
  }
  if (status === 422) {
    return 'validation';
  }
  if (status === 429) {
    return 'rate_limited';
  }
  if (status >= 500) {
    return 'server';
  }
  return 'unknown';
}

export function normalizeError(error: unknown): NormalizedError {
  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
      return { code: 'timeout', message: FRIENDLY_MESSAGES.timeout as string, status: null };
    }
    if (!error.response) {
      return { code: 'network', message: FRIENDLY_MESSAGES.network as string, status: null };
    }
    const status = error.response.status;
    const code = statusToCode(status);
    const data = error.response.data;
    const serverMessage =
      data !== null && typeof data === 'object' && 'message' in data && typeof (data as { message: unknown }).message === 'string'
        ? (data as { message: string }).message
        : null;
    return {
      code,
      message: serverMessage && serverMessage.trim().length > 0 ? serverMessage : (FRIENDLY_MESSAGES[code] as string),
      status,
    };
  }

  if (error instanceof Error) {
    return { code: 'unknown', message: FRIENDLY_MESSAGES.unknown as string, status: null };
  }

  return { code: 'unknown', message: FRIENDLY_MESSAGES.unknown as string, status: null };
}

export function getErrorMessage(error: unknown): string {
  return normalizeError(error).message;
}