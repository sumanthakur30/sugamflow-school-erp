import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';

@Component({
  selector: 'sf-public-form',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './public-form.component.html',
  styleUrls: ['./public-form.component.scss'],
})
export class PublicFormComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/api/admission/public`;

  loading = true;
  submitting = false;
  error = '';
  status = '';
  organizationId = '';
  slug = '';
  schema: any = null;
  answers: Record<string, unknown> = {};
  paymentIntent: any = null;

  ngOnInit(): void {
    this.slug = this.route.snapshot.paramMap.get('slug') || '';
    this.organizationId =
      this.route.snapshot.queryParamMap.get('organizationId') ||
      this.route.snapshot.queryParamMap.get('org') ||
      '';
    if (!this.organizationId || !this.slug) {
      this.loading = false;
      this.error = 'Open this form with ?organizationId=…';
      return;
    }
    this.http
      .get<any>(`${this.base}/forms/${encodeURIComponent(this.slug)}`, {
        params: { organizationId: this.organizationId },
      })
      .subscribe({
        next: (res) => {
          this.schema = res?.data ?? res;
          this.loading = false;
        },
        error: (err) => {
          this.error = err?.error?.message ?? 'Could not load public form';
          this.loading = false;
        },
      });
  }

  fields(): Array<{ key: string; label: string; type?: string }> {
    const fields = this.schema?.fields;
    if (Array.isArray(fields) && fields.length) {
      return fields;
    }
    const sections = this.schema?.sections;
    if (!Array.isArray(sections)) {
      return [
        { key: 'fullName', label: 'Student name', type: 'TEXTBOX' },
        { key: 'mobile', label: 'Mobile', type: 'PHONE' },
        { key: 'classApplied', label: 'Class applied', type: 'TEXTBOX' },
        { key: 'email', label: 'Email', type: 'EMAIL' },
      ];
    }
    const out: Array<{ key: string; label: string; type?: string }> = [];
    for (const section of sections) {
      const rows = section?.fields || section?.questions || [];
      if (Array.isArray(rows)) {
        for (const row of rows) {
          out.push({
            key: String(row.key || row.id || ''),
            label: String(row.label || row.key || ''),
            type: String(row.type || 'TEXTBOX'),
          });
        }
      }
    }
    return out.filter((f) => f.key);
  }

  submit(): void {
    this.submitting = true;
    this.error = '';
    this.status = '';
    this.http
      .post<any>(`${this.base}/forms/${encodeURIComponent(this.slug)}/submit`, {
        organizationId: this.organizationId,
        answers: this.answers,
        fullName: this.answers['fullName'] || this.answers['studentName'],
        mobile: this.answers['mobile'] || this.answers['phone'],
        classApplied: this.answers['classApplied'] || this.answers['classAppliedFor'],
        email: this.answers['email'],
      })
      .subscribe({
        next: (res) => {
          const data = res?.data ?? res;
          this.paymentIntent = data?.paymentIntent || null;
          this.status = 'Submitted successfully';
          this.submitting = false;
        },
        error: (err) => {
          this.error = err?.error?.message ?? 'Submit failed';
          this.submitting = false;
        },
      });
  }

  simulatePay(): void {
    if (!this.paymentIntent?.paymentRef) {
      return;
    }
    this.http
      .post<any>(`${this.base}/forms/payment/confirm`, {
        organizationId: this.organizationId,
        paymentRef: this.paymentIntent.paymentRef,
        gatewayTxnId: 'SIM-' + Date.now(),
      })
      .subscribe({
        next: () => {
          this.status = 'Payment recorded';
          this.paymentIntent = { ...this.paymentIntent, paid: true };
        },
        error: (err) => (this.error = err?.error?.message ?? 'Payment confirm failed'),
      });
  }
}
