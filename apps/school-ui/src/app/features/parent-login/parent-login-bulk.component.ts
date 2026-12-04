import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ParentLoginService } from '../../core/parent-login.service';
import { ParentLoginBulkItem, failedParentLinks, formatParentLinks } from '../../core/parent-login.util';

/** Copies one-time invite links for many parents at once. Each run issues new links and replaces older ones. */
@Component({
  selector: 'sf-parent-login-bulk',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="bulk-links">
      <button type="button" class="btn" (click)="copyAll()" [disabled]="busy || !usernames.length">
        {{ busy ? 'Creating links…' : 'Copy all invite links (' + usernames.length + ')' }}
      </button>
      <p class="muted">Creates a new link for each parent; links issued earlier stop working.</p>

      @if (text) {
        <div class="result" role="region" aria-label="Invite links">
          <p class="muted">
            {{ issued }} link(s) ready. Shown once. {{ copied ? 'Copied to clipboard.' : 'Copy them from the box.' }}
          </p>
          <textarea readonly rows="6" [value]="text" (focus)="selectAll($event)" aria-label="Invite links"></textarea>
          <div class="row">
            <button type="button" class="btn" (click)="copyAgain()">Copy</button>
            <button type="button" class="btn" (click)="clear()">Done</button>
          </div>
        </div>
      }
      @if (failed.length) {
        <ul class="error" role="alert">
          @for (item of failed; track item.username) {
            <li>{{ item.username }}: {{ item.error }}</li>
          }
        </ul>
      }
      @if (error) {
        <p class="error" role="alert">{{ error }}</p>
      }
    </div>
  `,
  styles: [
    `
      .bulk-links {
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
        align-items: flex-start;
      }
      .result {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
      }
      textarea {
        width: 100%;
        font-family: monospace;
        font-size: 0.8rem;
      }
      .row {
        display: flex;
        gap: 0.4rem;
      }
      p {
        margin: 0;
      }
    `,
  ],
})
export class ParentLoginBulkComponent {
  private readonly parents = inject(ParentLoginService);

  @Input() usernames: string[] = [];

  busy = false;
  text = '';
  issued = 0;
  copied = false;
  failed: ParentLoginBulkItem[] = [];
  error = '';

  copyAll(): void {
    if (this.busy || !this.usernames.length) return;
    this.busy = true;
    this.error = '';
    this.failed = [];
    this.copied = false;
    this.parents.issueLinks(this.usernames).subscribe({
      next: (res) => {
        this.busy = false;
        const results = res?.results ?? [];
        this.text = formatParentLinks(results, window.location.origin);
        this.issued = results.filter((item) => !!item.token).length;
        this.failed = failedParentLinks(results);
        if (this.text) {
          void this.writeClipboard(this.text);
        }
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Could not create the invite links.';
      },
    });
  }

  copyAgain(): void {
    void this.writeClipboard(this.text);
  }

  clear(): void {
    this.text = '';
    this.issued = 0;
    this.copied = false;
  }

  selectAll(event: Event): void {
    (event.target as HTMLTextAreaElement).select();
  }

  private async writeClipboard(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.copied = true;
    } catch {
      this.copied = false;
    }
  }
}