/** Pure helpers for module bootstrap error mapping (no Angular DI). */

import {
  isTransportUnavailable,
  mapHttpError,
  mapHttpErrorMessage,
  type SfHttpErrorView,
} from '../shared/ui/http-error.util';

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
  return isTransportUnavailable(err);
}

/** User-safe bootstrap message — delegates to shared sf-error mapping (FP-0c). */
export function bootstrapErrorMessage(err: any, fallback: string): string {
  const code = bootstrapErrorCode(err);
  if (isBootstrapServiceUnavailable(err) || Number(err?.status) === 500) {
    return mapHttpErrorMessage(err, fallback);
  }
  const detail = mapHttpError(err, fallback).message;
  if (code === 'WORKFLOW_MISSING') {
    return `${detail} Ensure workflow-service is running and system workflows are seeded, then refresh.`;
  }
  if (code === 'FORM_MISSING') {
    return `${detail} Ensure form-builder-service is running and forms are seeded, then refresh.`;
  }
  return detail;
}

/** Banner view for bootstrap failures (message + optional correlation id). */
export function bootstrapErrorView(err: any, fallback: string): SfHttpErrorView {
  const mapped = mapHttpError(err, fallback);
  return {
    message: bootstrapErrorMessage(err, fallback),
    correlationId: mapped.correlationId,
  };
}
