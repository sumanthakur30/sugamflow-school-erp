import {
  PDF_PREVIEW_ZOOM_STEPS,
  base64ToPdfBlob,
  ensurePdfBlob,
  nextZoom,
} from './pdf-preview.util';

describe('pdf-preview.util', () => {
  it('decodes base64 into an application/pdf blob', () => {
    const blob = base64ToPdfBlob(btoa('%PDF-1.4'));
    expect(blob.type).toBe('application/pdf');
    expect(blob.size).toBeGreaterThan(0);
  });

  it('rejects empty base64', () => {
    let threw = false;
    try {
      base64ToPdfBlob('');
    } catch {
      threw = true;
    }
    expect(threw).toBeTrue();
  });

  it('ensurePdfBlob forces pdf mime when missing', () => {
    const raw = new Blob([new Uint8Array([1, 2, 3])], { type: '' });
    expect(ensurePdfBlob(raw).type).toBe('application/pdf');
  });

  it('nextZoom walks discrete steps', () => {
    expect(nextZoom(1, 1)).toBe(1.25);
    expect(nextZoom(1, -1)).toBe(0.75);
    expect(nextZoom(PDF_PREVIEW_ZOOM_STEPS[0], -1)).toBe(PDF_PREVIEW_ZOOM_STEPS[0]);
    expect(nextZoom(PDF_PREVIEW_ZOOM_STEPS[PDF_PREVIEW_ZOOM_STEPS.length - 1], 1)).toBe(
      PDF_PREVIEW_ZOOM_STEPS[PDF_PREVIEW_ZOOM_STEPS.length - 1],
    );
  });
});
