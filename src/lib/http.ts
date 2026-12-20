export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function sanitizeUserErrorMessage(
  rawMessage: string | null | undefined,
  fallback = 'Something went wrong. Please try again in a moment.',
): string {
  if (!rawMessage) return fallback;
  const trimmed = rawMessage.trim();
  if (!trimmed) return fallback;

  const lower = trimmed.toLowerCase();
  if (
    lower.includes('is not valid json') ||
    lower.includes('unexpected token') ||
    lower.includes('json.parse') ||
    lower.includes('function_invocation_failed') ||
    lower.startsWith('<!doctype html') ||
    lower.startsWith('<html') ||
    lower.startsWith('a server error has occurred')
  ) {
    return 'The CrewLife server is temporarily unavailable. Please try again in a moment.';
  }

  return trimmed;
}

export async function readApiJson<T = Record<string, unknown>>(
  res: Response,
  fallbackError = 'Unable to complete your request. Please try again.',
): Promise<T> {
  const raw = await res.text();
  let parsed: unknown = null;
  let isJson = false;

  if (raw.trim().length > 0) {
    try {
      parsed = JSON.parse(raw);
      isJson = true;
    } catch {
      isJson = false;
    }
  }

  if (!isJson) {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(
        `[CrewLife API] Non-JSON response (HTTP ${res.status}): ${raw.slice(0, 160).replace(/\s+/g, ' ').trim()}`,
      );
    }
    if (res.status >= 500) {
      throw new ApiError(
        'The CrewLife server is temporarily unavailable. Please try again in a moment.',
        res.status,
        'SERVER_UNAVAILABLE',
      );
    }
    if (res.status === 404) {
      throw new ApiError(
        'This service endpoint is currently unavailable. Please try again shortly.',
        res.status,
        'ENDPOINT_NOT_FOUND',
      );
    }
    throw new ApiError(fallbackError, res.status, 'INVALID_RESPONSE');
  }

  if (!res.ok) {
    const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
    const serverMsg = typeof obj['error'] === 'string' ? obj['error'] : undefined;
    const code = typeof obj['code'] === 'string' ? obj['code'] : undefined;
    throw new ApiError(sanitizeUserErrorMessage(serverMsg, fallbackError), res.status, code);
  }

  return parsed as T;
}
