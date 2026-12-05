/** Pure helpers for module bootstrap error mapping (no Angular DI). */

export function bootstrapErrorCode(err: any): string {
  const body = err?.error;
  return String(body?.data?.code ?? body?.code ?? '').toUpperCase();
}

export function isBootstrapConfigMissing(err: any): boolean {
  const code = bootstrapErrorCode(err);
  return code === 'FORM_MISSING' || code === 'WORKFLOW_MISSING' || code === 'MODULE_DISABLED';
}

/** True only when API explicitly says the plan feature is off. */
export function isBootstrapFeatureDisabled(err: any): boolean {
  const code = bootstrapErrorCode(err);
  if (code === 'FEATURE_DISABLED') {
    return true;
  }
  const body = err?.error;
  const msg = String(body?.message ?? err?.message ?? '').toUpperCase();
  return msg.includes('FEATURE_DISABLED') || msg.includes('NOT ENABLED FOR THIS PLAN');
}

/** True when the gateway/runtime cannot reach the module (down / no instances). */
export function isBootstrapServiceUnavailable(err: any): boolean {
  const status = Number(err?.status);
  return status === 503 || status === 0 || status === 502 || status === 504;
}

export function bootstrapErrorMessage(err: any, fallback: string): string {
  const status = err?.status;
  const code = bootstrapErrorCode(err);
  const apiDetail =
    typeof err?.error?.message === 'string' && err.error.message.trim()
      ? String(err.error.message).trim()
      : '';
  // Never surface Angular's raw "Http failure response for … 503 OK" string.
  if (isBootstrapServiceUnavailable(err)) {
    return apiDetail && !/http failure response/i.test(apiDetail)
      ? apiDetail
      : 'This module is temporarily unavailable. Try again in a moment.';
  }
  const detail = apiDetail || fallback;
  if (status === 500) {
    return `Temporary server error. Retry in a moment.`;
  }
  if (code === 'WORKFLOW_MISSING') {
    return `${detail} Ensure workflow-service is running and system workflows are seeded, then refresh.`;
  }
  if (code === 'FORM_MISSING') {
    return `${detail} Ensure form-builder-service is running and forms are seeded, then refresh.`;
  }
  return detail;
}
