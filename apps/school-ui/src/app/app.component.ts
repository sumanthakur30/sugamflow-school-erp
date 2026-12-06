import { Component, OnInit, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthSessionService } from './core/auth-session.service';
import { ThemeService } from './core/theme.service';
import { SfDialogHostComponent } from './shared/ui/dialog-host.component';
import { SfPdfPreviewHostComponent } from './shared/ui/pdf-preview-host.component';

@Component({
  selector: 'sf-root',
  standalone: true,
  imports: [RouterOutlet, SfDialogHostComponent, SfPdfPreviewHostComponent],
  template: `<router-outlet /><sf-dialog-host /><sf-pdf-preview-host />`,
})
export class AppComponent implements OnInit {
  private readonly auth = inject(AuthSessionService);
  private readonly theme = inject(ThemeService);

  ngOnInit(): void {
    if (this.auth.isLoggedIn()) {
      this.theme.loadAuthenticated().subscribe({ error: () => this.theme.clearToFallback() });
    } else {
      // Always reset painted theme first so logout → login is never a blank mint shell.
      this.theme.clearToFallback();
      const org = (localStorage.getItem('sf.tenantId') ?? '').trim();
      if (org.length >= 3) {
        this.theme.loadPublished(org).subscribe({ error: () => this.theme.clearToFallback() });
      }
    }
  }
}
