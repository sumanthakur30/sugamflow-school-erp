import { Injectable, signal } from '@angular/core';
import { base64ToPdfBlob, ensurePdfBlob } from './pdf-preview.util';

export type PdfPreviewVariant = 'modal' | 'drawer';

export interface PdfPreviewOpenOptions {
  fileName?: string;
  title?: string;
  variant?: PdfPreviewVariant;
}

export interface PdfPreviewSession {
  id: number;
  blob: Blob;
  objectUrl: string;
  fileName: string;
  title: string;
  variant: PdfPreviewVariant;
}

/**
 * DOC-4 — opens PDFs in the shared in-app preview host (`<sf-pdf-preview-host>`).
 * Prefer this over `window.open` for operator review; download/print stay available.
 */
@Injectable({ providedIn: 'root' })
export class PdfPreviewService {
  readonly session = signal<PdfPreviewSession | null>(null);
  private nextId = 1;
  private revokeTimer: ReturnType<typeof setTimeout> | null = null;

  openBlob(blob: Blob, options: PdfPreviewOpenOptions = {}): void {
    const pdf = ensurePdfBlob(blob);
    this.replaceSession(pdf, options);
  }

  openBase64(contentBase64: string, options: PdfPreviewOpenOptions = {}): void {
    this.openBlob(base64ToPdfBlob(contentBase64), options);
  }

  close(): void {
    const current = this.session();
    this.session.set(null);
    if (current) {
      this.scheduleRevoke(current.objectUrl);
    }
  }

  private replaceSession(blob: Blob, options: PdfPreviewOpenOptions): void {
    const previous = this.session();
    if (previous) {
      this.scheduleRevoke(previous.objectUrl);
    }
    const fileName = (options.fileName || 'document.pdf').trim() || 'document.pdf';
    const objectUrl = URL.createObjectURL(blob);
    this.session.set({
      id: this.nextId++,
      blob,
      objectUrl,
      fileName,
      title: (options.title || fileName).trim() || 'PDF preview',
      variant: options.variant ?? 'modal',
    });
  }

  private scheduleRevoke(url: string): void {
    if (this.revokeTimer) {
      clearTimeout(this.revokeTimer);
    }
    this.revokeTimer = setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
      this.revokeTimer = null;
    }, 2_000);
  }
}
