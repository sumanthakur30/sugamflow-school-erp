/**
 * Map Angular HttpErrorResponse (or similar) to user-safe banner copy.
 * Never surface raw "Http failure response for …" URL/status strings.
 */

export type SfHttpErrorView = {
  message: string;
  /** Echoed X-Request-Id / body requestId when present — optional support aid. */
  correlationId?: string;
};

const RAW_HTTP_FAILURE = /http failure response/i;

export const SF_SERVICE_UNAVAILABLE_MESSAGE =
  'Service temporarily unavailable. Try again or contact support.';

export const SF_SERVER_ERROR_MESSAGE =
  'Temporary server error. Try again or contact support.';

function headerGet(headers: unknown, name: string): string {
  if (!headers || typeof headers !== 'object') {
    return '';
  }
  const h = headers as {
    get?: (key: string) => string | null;
    [key: string]: unknown;
  };
  if (typeof h.get === 'function') {
    return String(h.get(name) ?? h.get(name.toLowerCase()) ?? '').trim();
  }
  const direct = h[name] ?? h[name.toLowerCase()];
  if (Array.isArray(direct)) {
    return String(direct[0] ?? '').trim();
  }
  return String(direct ?? '').trim();
}

/** Prefer response header X-Request-Id, then body requestId / correlationId. */
export function extractCorrelationId(err: unknown): string | undefined {
  const e = err as {
    headers?: unknown;
    error?: Record<string, unknown> | null;
  } | null;
  if (!e) {
    return undefined;
  }
  const fromHeader =
    headerGet(e.headers, 'X-Request-Id') ||
    headerGet(e.headers, 'x-request-id') ||
    headerGet(e.headers, 'X-Correlation-Id') ||
    headerGet(e.headers, 'x-correlation-id');
  const body = e.error && typeof e.error === 'object' ? e.error : null;
  const data =
    body && typeof body['data'] === 'object' && body['data']
      ? (body['data'] as Record<string, unknown>)
      : null;
  const fromBody = String(
    body?.['requestId'] ??
      body?.['correlationId'] ??
      body?.['traceId'] ??
      data?.['requestId'] ??
      data?.['correlationId'] ??
      '',
  ).trim();
  return fromHeader || fromBody || undefined;
}

function apiMessage(err: unknown): string {
  const e = err as { error?: { message?: unknown }; message?: unknown } | null;
  const bodyMsg = e?.error?.message;
  if (typeof bodyMsg === 'string' && bodyMsg.trim() && !RAW_HTTP_FAILURE.test(bodyMsg)) {
    return bodyMsg.trim();
  }
  const top = e?.message;
  if (typeof top === 'string' && top.trim() && !RAW_HTTP_FAILURE.test(top)) {
    return top.trim();
  }
  return '';
}

export function isTransportUnavailable(err: unknown): boolean {
  const status = Number((err as { status?: number } | null)?.status);
  return status === 503 || status === 0 || status === 502 || status === 504;
}

/**
 * Map an HTTP (or unknown) error to safe UI copy + optional correlation id.
 * @param fallback used when no safe API message is available for non-transport errors
 */
export function mapHttpError(err: unknown, fallback = 'Something went wrong. Try again.'): SfHttpErrorView {
  const correlationId = extractCorrelationId(err);
  const status = Number((err as { status?: number } | null)?.status);
  const detail = apiMessage(err);

  if (isTransportUnavailable(err)) {
    return {
      message: SF_SERVICE_UNAVAILABLE_MESSAGE,
      correlationId,
    };
  }
  if (status === 500) {
    return {
      message: SF_SERVER_ERROR_MESSAGE,
      correlationId,
    };
  }
  if (status === 401) {
    return {
      message: detail || 'Your session expired. Sign in again.',
      correlationId,
    };
  }
  if (status === 403) {
    return {
      message: detail || 'You do not have permission for this action.',
      correlationId,
    };
  }
  if (status === 404) {
    return {
      message: detail || 'The requested item was not found.',
      correlationId,
    };
  }

  return {
    message: detail || fallback,
    correlationId,
  };
}

/** Convenience when a page only needs the message string. */
export function mapHttpErrorMessage(err: unknown, fallback?: string): string {
  return mapHttpError(err, fallback).message;
}
