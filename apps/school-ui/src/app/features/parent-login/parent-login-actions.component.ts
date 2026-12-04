import { Component, Input, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ParentLoginService } from '../../core/parent-login.service';
import { ParentLoginLink, buildParentLinkUrl, validateParentPassword } from '../../core/parent-login.util';

/** Per-parent sign-in actions: one-time link (shown once) and admin set-password. */
@Component({
  selector: 'sf-parent-login-actions',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="parent-login-actions">
      <button type="button" class="btn" (click)="copyLink()" [disabled]="busy">
        {{ busy && mode === 'link' ? 'Creating link…' : 'Copy invite link' }}
      </button>
      <button type="button" class="btn" (click)="togglePassword()" [disabled]="busy">Set password</button>

      @if (link) {
        <div class="login-box" role="region" aria-label="Invite link">
          <p class="muted">
            {{ link.kind === 'RESET' ? 'Password reset link' : 'Invite link' }} for
            <strong>{{ username }}</strong>. Shown once; it works one time and expires
            {{ link.expiresAt | date: 'medium' }}. {{ copied ? 'Copied to clipboard.' : '' }}
          </p>
          <input readonly [value]="linkUrl" (focus)="selectAll($event)" aria-label="Invite link" />
          <div class="row">
            <button type="button" class="btn" (click)="copyAgain()">Copy</button>
            <button type="button" class="btn" (click)="clearLink()">Done</button>
          </div>
        </div>
      }

      @if (showPassword) {
        <form class="login-box" (ngSubmit)="savePassword()" autocomplete="off">
          <label>
            New password for {{ username }}
            <input type="password" name="pw" [(ngModel)]="password" autocomplete="new-password" required />
          </label>
          <label>
            Confirm password
            <input type="password" name="pw2" [(ngModel)]="confirm" autocomplete="new-password" required />
          </label>
          <p class="muted">At least 8 characters with a letter and a digit. Not the mobile number.</p>
          <div class="row">
            <button type="submit" class="btn primary" [disabled]="busy">
              {{ busy && mode === 'password' ? 'Saving…' : 'Save password' }}
            </button>
            <button type="button" class="btn" (click)="togglePassword()" [disabled]="busy">Cancel</button>
          </div>
        </form>
      }

      @if (message) {
        <p class="muted" role="status">{{ message }}</p>
      }
      @if (error) {
        <p class="error" role="alert">{{ error }}</p>
      }
    </div>
  `,
  styles: [
    `
      .parent-login-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
        align-items: flex-start;
      }
      .login-box {
        flex-basis: 100%;
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
        padding: 0.6rem 0.75rem;
        border: 1px solid color-mix(in srgb, var(--sf-menu) 25%, transparent);
        border-radius: var(--sf-radius);
      }
      .login-box input {
        width: 100%;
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
export class ParentLoginActionsComponent {
  private readonly parents = inject(ParentLoginService);

  @Input({ required: true }) username = '';

  busy = false;
  mode: 'link' | 'password' | '' = '';
  link: ParentLoginLink | null = null;
  linkUrl = '';
  copied = false;
  showPassword = false;
  password = '';
  confirm = '';
  message = '';
  error = '';

  copyLink(): void {
    if (this.busy) return;
    this.reset();
    this.busy = true;
    this.mode = 'link';
    this.parents.issueLink(this.username).subscribe({
      next: (link) => {
        this.busy = false;
        this.link = link;
        this.linkUrl = buildParentLinkUrl(window.location.origin, link.kind, link.token);
        void this.writeClipboard(this.linkUrl);
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Could not create the invite link.';
      },
    });
  }

  copyAgain(): void {
    void this.writeClipboard(this.linkUrl);
  }

  clearLink(): void {
    this.link = null;
    this.linkUrl = '';
    this.copied = false;
  }

  togglePassword(): void {
    this.showPassword = !this.showPassword;
    this.password = '';
    this.confirm = '';
    this.error = '';
  }

  savePassword(): void {
    if (this.busy) return;
    this.error = '';
    this.message = '';
    const invalid = validateParentPassword(this.password, this.username);
    if (invalid) {
      this.error = invalid;
      return;
    }
    if (this.password !== this.confirm) {
      this.error = 'Passwords do not match.';
      return;
    }
    this.busy = true;
    this.mode = 'password';
    this.parents.setPassword(this.username, this.password).subscribe({
      next: () => {
        this.busy = false;
        this.password = '';
        this.confirm = '';
        this.showPassword = false;
        this.clearLink();
        this.message = `Password set for ${this.username}. Earlier links no longer work.`;
      },
      error: (err) => {
        this.busy = false;
        this.error = err?.error?.message ?? 'Could not set the password.';
      },
    });
  }

  selectAll(event: Event): void {
    (event.target as HTMLInputElement).select();
  }

  private reset(): void {
    this.message = '';
    this.error = '';
    this.copied = false;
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