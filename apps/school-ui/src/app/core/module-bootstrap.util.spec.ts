import {
  bootstrapErrorMessage,
  isBootstrapServiceUnavailable,
} from './module-bootstrap.util';

describe('module-bootstrap.util', () => {
  it('detects gateway 503 / network as service unavailable', () => {
    expect(isBootstrapServiceUnavailable({ status: 503 })).toBe(true);
    expect(isBootstrapServiceUnavailable({ status: 0 })).toBe(true);
    expect(isBootstrapServiceUnavailable({ status: 400 })).toBe(false);
  });

  it('does not expose raw HttpClient 503 banners', () => {
    const msg = bootstrapErrorMessage(
      {
        status: 503,
        message: 'Http failure response for https://school.sugamflow.com/api/library/bootstrap: 503 OK',
        error: { timestamp: 'x', status: 503, error: 'Service Unavailable' },
      },
      'Library bootstrap failed',
    );
    expect(msg.toLowerCase()).not.toContain('http failure');
    expect(msg.toLowerCase()).toContain('temporarily unavailable');
    expect(msg.toLowerCase()).toContain('contact support');
  });

  it('keeps API business messages for non-transport errors', () => {
    const msg = bootstrapErrorMessage(
      {
        status: 400,
        error: {
          message: 'Form definition not found: library_issue',
          data: { code: 'FORM_MISSING' },
        },
      },
      'Library bootstrap failed',
    );
    expect(msg).toContain('Form definition not found');
    expect(msg).toContain('form-builder-service');
  });
});
