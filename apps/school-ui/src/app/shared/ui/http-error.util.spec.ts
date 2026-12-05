import {
  SF_SERVER_ERROR_MESSAGE,
  SF_SERVICE_UNAVAILABLE_MESSAGE,
  extractCorrelationId,
  mapHttpError,
} from './http-error.util';

describe('http-error.util', () => {
  it('maps gateway 503 to the shared unavailable copy (never raw HttpClient text)', () => {
    const mapped = mapHttpError(
      {
        status: 503,
        message: 'Http failure response for https://school.sugamflow.com/api/library/bootstrap: 503 OK',
        error: { timestamp: 'x', status: 503, error: 'Service Unavailable' },
      },
      'Library bootstrap failed',
    );
    expect(mapped.message).toBe(SF_SERVICE_UNAVAILABLE_MESSAGE);
    expect(mapped.message.toLowerCase()).not.toContain('http failure');
    expect(mapped.message.toLowerCase()).not.toContain('/api/library');
  });

  it('maps 500 to the shared server-error copy', () => {
    expect(mapHttpError({ status: 500, error: { message: 'boom' } }).message).toBe(
      SF_SERVER_ERROR_MESSAGE,
    );
  });

  it('keeps safe API business messages for 400', () => {
    const mapped = mapHttpError(
      {
        status: 400,
        error: { message: 'Form definition not found: library_issue' },
      },
      'Library bootstrap failed',
    );
    expect(mapped.message).toContain('Form definition not found');
  });

  it('extracts correlation id from X-Request-Id headers', () => {
    const headers = {
      get: (key: string) => (key.toLowerCase() === 'x-request-id' ? 'req-abc-123' : null),
    };
    expect(extractCorrelationId({ status: 503, headers })).toBe('req-abc-123');
    expect(
      mapHttpError({ status: 503, headers, error: {} }).correlationId,
    ).toBe('req-abc-123');
  });

  it('extracts correlation id from body requestId when header missing', () => {
    expect(
      extractCorrelationId({ status: 500, error: { requestId: 'body-req-9' } }),
    ).toBe('body-req-9');
  });
});
