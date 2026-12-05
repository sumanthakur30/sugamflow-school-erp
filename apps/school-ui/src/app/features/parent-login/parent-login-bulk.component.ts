import { Component, Input, OnChanges, SimpleChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ParentLoginService } from '../../core/parent-login.service';
import { ParentLoginBulkItem, failedParentLinks, formatParentLinks } from '../../core/parent-login.util';

/**
 * Copies one-time invite/reset links for many parents at once.
 * Each run issues new links via /api/v1/accounts/parent-logins/links and replaces older ones.
 * Never shows plaintext passwords (D11).
 */
@Component({
  selector: 'sf-parent-login-bulk',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="bulk-links">
      @if (!autoIssue || !text) {
        <button type="button" class="btn primary" (click)="copyAll()" [disabled]="busy || !usernames.length">
          {{ busy ? 'Creating links…' : buttonLabel }}
        </button>
      }
      <p class="muted">
        {{
          usernames.length
            ? 'Creates a new one-time link per parent (invite or reset). No passwords are generated — parents choose a password from the link. Earlier links stop working.'
            : 'Select parents to invite.'
        }}
      </p>

      @if (text) {
        <div class="result" role="region" aria-label="Invite links">
          <p class="muted">
            {{ issued }} link(s) ready. Shown once.
            {{ copied ? 'Copied to clipboard.' : 'Copy them from the box or use Copy again.' }}
          </p>
          <textarea readonly rows="6" [value]="text" (focus)="selectAll($event)" aria-label="Invite links"></textarea>
          <div class="row">
            <button type="button" class="btn primary" (click)="copyAgain()">Copy again</button>
            @if (!autoIssue) {
              <button type="button" class="btn" (click)="clear()">Done</button>
            }
            <button type="button" class="btn" (click)="copyAll()" [disabled]="busy">Re-issue links</button>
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
        width: 100%;
      }
      .result {
        width: 100%;
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
        padding: 0.65rem 0.75rem;
        border: 1px solid color-mix(in srgb, var(--sf-menu, #176b45) 22%, transparent);
        border-radius: var(--sf-radius, 8px);
        background: color-mix(in srgb, var(--sf-surface, #fff) 94%, var(--sf-primary, #176b45) 6%);
      }
      textarea {
        width: 100%;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 0.8rem;
        line-height: 1.4;
      }
      .row {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
      }
      p {
        margin: 0;
      }
      ul.error {
        margin: 0;
        padding-left: 1.1rem;
      }
    `,
  ],
})
export class ParentLoginBulkComponent implements OnChanges {
  private readonly parents = inject(ParentLoginService);

  @Input() usernames: string[] = [];
  /** When true, issues links as soon as usernames arrive (post-generate surface). */
  @Input() autoIssue = false;
  /** Optional override for the primary button label. */
  @Input() label = '';

  busy = false;
  text = '';
  issued = 0;
  copied = false;
  failed: ParentLoginBulkItem[] = [];
  error = '';
  private lastAutoKey = '';

  get buttonLabel(): string {
    if (this.label) return this.label;
    const n = this.usernames.length;
    return n ? `Copy all invite links (${n})` : 'Copy all invite links';
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.autoIssue) return;
    if (!changes['usernames'] && !changes['autoIssue']) return;
    const key = this.usernames.join('\u0001');
    if (!key || key === this.lastAutoKey) return;
    this.lastAutoKey = key;
    this.copyAll();
  }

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
