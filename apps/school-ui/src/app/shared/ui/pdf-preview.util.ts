/** DOC-4 — helpers for in-app PDF preview (no pdf.js dependency). */

export function base64ToPdfBlob(contentBase64: string): Blob {
  const raw = String(contentBase64 || '').trim();
  if (!raw) {
    throw new Error('PDF payload missing');
  }
  const binary = atob(raw.includes(',') ? raw.split(',').pop()! : raw);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'application/pdf' });
}

export function ensurePdfBlob(blob: Blob): Blob {
  if (blob?.type && blob.type.includes('pdf')) {
    return blob;
  }
  return new Blob([blob], { type: 'application/pdf' });
}

export const PDF_PREVIEW_ZOOM_STEPS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;

export function nextZoom(current: number, direction: 1 | -1): number {
  const steps = PDF_PREVIEW_ZOOM_STEPS;
  let idx = steps.findIndex((z) => Math.abs(z - current) < 0.001);
  if (idx < 0) {
    idx = steps.findIndex((z) => z >= current);
    if (idx < 0) idx = steps.length - 1;
  }
  const next = Math.min(steps.length - 1, Math.max(0, idx + direction));
  return steps[next];
}
