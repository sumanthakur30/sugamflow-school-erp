import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  effect,
  inject,
  signal,
} from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { PdfPreviewService, PdfPreviewSession } from './pdf-preview.service';
import { nextZoom } from './pdf-preview.util';
import { SfIconComponent } from './icon.component';

/**
 * DOC-4 — global PDF preview overlay (wide modal or drawer).
 * Mount once at app root next to `<sf-dialog-host />`.
 */
@Component({
  selector: 'sf-pdf-preview-host',
  standalone: true,
  imports: [SfIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (preview.session(); as session) {
      <div class="sf-pdf-backdrop" (click)="preview.close()"></div>
      <section
        class="sf-pdf-shell"
        [class.sf-pdf-shell--drawer]="session.variant === 'drawer'"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="session.title"
      >
        <header class="sf-pdf-head">
          <h2>{{ session.title }}</h2>
          <div class="sf-pdf-toolbar" role="toolbar" aria-label="PDF controls">
            <button type="button" class="sf-pdf-btn" (click)="zoomOut()" title="Zoom out" aria-label="Zoom out">
              −
            </button>
            <span class="sf-pdf-zoom" aria-live="polite">{{ zoomPercent() }}%</span>
            <button type="button" class="sf-pdf-btn" (click)="zoomIn()" title="Zoom in" aria-label="Zoom in">
              +
            </button>
            <button type="button" class="sf-pdf-btn" (click)="resetZoom()" title="Reset zoom">Fit</button>
            <span class="sf-pdf-sep" aria-hidden="true"></span>
            <button type="button" class="sf-pdf-btn" (click)="scrollBy(-1)" title="Scroll up">↑</button>
            <button type="button" class="sf-pdf-btn" (click)="scrollBy(1)" title="Scroll down">↓</button>
            <span class="sf-pdf-sep" aria-hidden="true"></span>
            <button type="button" class="sf-pdf-btn" (click)="download(session)" title="Download PDF">
              Download
            </button>
            <button type="button" class="sf-pdf-btn" (click)="print(session)" title="Print PDF">Print</button>
            <button
              type="button"
              class="sf-pdf-btn"
              (click)="openExternal(session)"
              title="Open in new tab"
            >
              New tab
            </button>
            <button
              type="button"
              class="sf-pdf-close"
              aria-label="Close preview"
              (click)="preview.close()"
            >
              <sf-icon name="close" />
            </button>
          </div>
        </header>
        <div class="sf-pdf-stage" #stage>
          <div class="sf-pdf-frame-wrap" [style.transform]="'scale(' + zoom() + ')'">
            <iframe
              class="sf-pdf-frame"
              title="PDF document"
              [src]="safeUrl(session)"
            ></iframe>
          </div>
        </div>
      </section>
    }
  `,
  styles: `
    .sf-pdf-backdrop {
      position: fixed;
      inset: 0;
      z-index: 940;
      background: rgba(15, 23, 42, 0.5);
    }
    .sf-pdf-shell {
      position: fixed;
      z-index: 941;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: min(960px, calc(100vw - 1.5rem));
      height: min(92vh, 1100px);
      display: flex;
      flex-direction: column;
      background: var(--sf-panel, #fff);
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: calc(var(--sf-radius, 8px) + 4px);
      box-shadow: 0 24px 60px rgba(15, 23, 42, 0.3);
      overflow: hidden;
    }
    .sf-pdf-shell--drawer {
      top: 0;
      right: 0;
      left: auto;
      bottom: 0;
      transform: none;
      width: min(720px, 100vw);
      height: 100vh;
      border-radius: 0;
    }
    .sf-pdf-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 0.75rem;
      padding: 0.65rem 0.85rem;
      border-bottom: 1px solid var(--sf-border, #dce4df);
      background: color-mix(in srgb, var(--sf-panel, #fff) 92%, #e8f0eb);
    }
    .sf-pdf-head h2 {
      margin: 0;
      flex: 1 1 10rem;
      font-size: 1rem;
      font-weight: 650;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .sf-pdf-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.3rem;
    }
    .sf-pdf-btn {
      border: 1px solid var(--sf-border, #dce4df);
      background: #fff;
      border-radius: var(--sf-radius, 6px);
      padding: 0.28rem 0.55rem;
      font-size: 0.82rem;
      cursor: pointer;
      color: inherit;
      line-height: 1.2;
    }
    .sf-pdf-btn:hover {
      background: color-mix(in srgb, var(--sf-border, #dce4df) 35%, #fff);
    }
    .sf-pdf-zoom {
      min-width: 2.6rem;
      text-align: center;
      font-size: 0.82rem;
      font-variant-numeric: tabular-nums;
      color: var(--sf-text-muted, #64736a);
    }
    .sf-pdf-sep {
      width: 1px;
      height: 1.1rem;
      background: var(--sf-border, #dce4df);
      margin: 0 0.15rem;
    }
    .sf-pdf-close {
      border: 0;
      background: transparent;
      cursor: pointer;
      color: var(--sf-text-muted, #64736a);
      padding: 0.25rem;
      margin-left: 0.15rem;
    }
    .sf-pdf-stage {
      flex: 1;
      overflow: auto;
      background:
        linear-gradient(180deg, #eef2f0, #e4ebe7),
        repeating-linear-gradient(
          -18deg,
          transparent,
          transparent 10px,
          color-mix(in srgb, #94a3b8 12%, transparent) 10px,
          color-mix(in srgb, #94a3b8 12%, transparent) 11px
        );
      padding: 0.75rem;
    }
    .sf-pdf-frame-wrap {
      transform-origin: top center;
      width: 100%;
      height: 100%;
      min-height: 70vh;
      transition: transform 0.12s ease;
    }
    .sf-pdf-frame {
      width: 100%;
      height: 100%;
      min-height: 70vh;
      border: 1px solid var(--sf-border, #dce4df);
      border-radius: 4px;
      background: #fff;
    }
    @media (max-width: 720px) {
      .sf-pdf-shell {
        width: 100vw;
        height: 100vh;
        top: 0;
        left: 0;
        transform: none;
        border-radius: 0;
      }
    }
  `,
})
export class SfPdfPreviewHostComponent {
  readonly preview = inject(PdfPreviewService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly zoom = signal(1);

  private safeCache = new Map<string, SafeResourceUrl>();

  constructor() {
    effect(() => {
      const session = this.preview.session();
      if (session) {
        this.zoom.set(1);
      }
    });
  }

  safeUrl(session: PdfPreviewSession): SafeResourceUrl {
    const cached = this.safeCache.get(session.objectUrl);
    if (cached) {
      return cached;
    }
    const trusted = this.sanitizer.bypassSecurityTrustResourceUrl(session.objectUrl);
    this.safeCache.set(session.objectUrl, trusted);
    return trusted;
  }

  zoomPercent(): number {
    return Math.round(this.zoom() * 100);
  }

  zoomIn(): void {
    this.zoom.set(nextZoom(this.zoom(), 1));
  }

  zoomOut(): void {
    this.zoom.set(nextZoom(this.zoom(), -1));
  }

  resetZoom(): void {
    this.zoom.set(1);
  }

  scrollBy(direction: 1 | -1): void {
    const stage = document.querySelector('.sf-pdf-stage') as HTMLElement | null;
    if (!stage) return;
    stage.scrollBy({ top: direction * Math.max(240, stage.clientHeight * 0.85), behavior: 'smooth' });
  }

  download(session: PdfPreviewSession): void {
    const a = document.createElement('a');
    a.href = session.objectUrl;
    a.download = session.fileName;
    a.click();
  }

  print(session: PdfPreviewSession): void {
    try {
      const iframe = document.createElement('iframe');
      iframe.setAttribute('title', session.fileName);
      iframe.style.position = 'fixed';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.opacity = '0';
      document.body.appendChild(iframe);
      let printed = false;
      const cleanup = () => {
        setTimeout(() => {
          iframe.remove();
        }, 1500);
      };
      iframe.onload = () => {
        if (printed) return;
        printed = true;
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } finally {
          cleanup();
        }
      };
      iframe.src = session.objectUrl;
      setTimeout(() => {
        if (printed) return;
        printed = true;
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          // ignore
        } finally {
          cleanup();
        }
      }, 800);
    } catch {
      window.open(session.objectUrl, '_blank', 'noopener');
    }
  }

  openExternal(session: PdfPreviewSession): void {
    window.open(session.objectUrl, '_blank', 'noopener');
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.preview.session()) {
      this.preview.close();
    }
  }
}

/** Alias export matching plan name PdfPreviewComponent. */
export { SfPdfPreviewHostComponent as PdfPreviewComponent };
