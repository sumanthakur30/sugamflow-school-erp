import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthSessionService } from '../../core/auth-session.service';
import { roleKey } from '../../core/role-label';

export interface ComplianceNavLink {
  path: string;
  label: string;
  /** When set, link is only shown for these roles. */
  roles?: string[];
}

/** In-page Compliance suite links (D5) — sidebar keeps a single Reports entry. */
export const COMPLIANCE_SUBNAV: ComplianceNavLink[] = [
  { path: '/admin/compliance', label: 'Overview' },
  { path: '/admin/compliance/readiness', label: 'Data Readiness' },
  { path: '/admin/compliance/infrastructure', label: 'Infrastructure' },
  { path: '/admin/compliance/documents', label: 'Documents Vault' },
  { path: '/admin/compliance/campaigns', label: 'Campaigns' },
  { path: '/admin/compliance/import', label: 'Import Center' },
  { path: '/admin/compliance/disclosure', label: 'Disclosure' },
  { path: '/admin/compliance/profile', label: 'School profile' },
  {
    path: '/admin/compliance/platform-templates',
    label: 'Platform Templates',
    roles: ['SHOP_OWNER', 'SUPER_ADMIN', 'ADMIN'],
  },
];

@Component({
  selector: 'sf-compliance-subnav',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <nav class="c-subnav" aria-label="Compliance sections">
      @for (link of links; track link.path) {
        <a
          [routerLink]="link.path"
          class="c-subnav-link"
          [class.active]="isActive(link.path)"
          [attr.aria-current]="isActive(link.path) ? 'page' : null"
        >
          {{ link.label }}
        </a>
      }
    </nav>
  `,
  styles: [
    `
      .c-subnav {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        margin: 0 0 1rem;
        padding-bottom: 0.65rem;
        border-bottom: 1px solid color-mix(in srgb, var(--sf-text, #26352e) 14%, transparent);
      }
      .c-subnav-link {
        display: inline-flex;
        align-items: center;
        padding: 0.4rem 0.75rem;
        border-radius: 0.45rem;
        text-decoration: none;
        font-size: 0.86rem;
        font-weight: 650;
        color: var(--sf-text-muted, #64736a);
        background: transparent;
      }
      .c-subnav-link:hover {
        color: var(--sf-text, #26352e);
        background: color-mix(in srgb, var(--sf-primary, #176b45) 8%, transparent);
      }
      .c-subnav-link.active {
        color: var(--sf-primary, #176b45);
        background: color-mix(in srgb, var(--sf-primary, #176b45) 12%, transparent);
      }
    `,
  ],
})
export class ComplianceSubnavComponent {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthSessionService);

  readonly links = COMPLIANCE_SUBNAV.filter((link) => {
    if (!link.roles?.length) return true;
    const role = roleKey(this.auth.getRole());
    return link.roles.map((r) => roleKey(r)).includes(role);
  });

  isActive(path: string): boolean {
    const url = this.router.url.split('?')[0];
    if (path === '/admin/compliance') {
      return url === '/admin/compliance';
    }
    return url === path || url.startsWith(path + '/');
  }
}
