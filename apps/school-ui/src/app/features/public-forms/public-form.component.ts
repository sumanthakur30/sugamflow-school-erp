import { CommonModule } from '@angular/common';
import { Component, OnInit, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import {
  DynamicAnswers,
  DynamicFormComponent,
  DynamicFormDefinition,
  blankAnswersFromDefinition,
  compactAnswers,
  flattenFields,
} from '../../shared/dynamic-form';
import { toPublicFormDefinition } from '../admission/admission-dynamic-form.util';

@Component({
  selector: 'sf-public-form',
  standalone: true,
  imports: [CommonModule, FormsModule, DynamicFormComponent],
  templateUrl: './public-form.component.html',
  styleUrls: ['./public-form.component.scss'],
})
export class PublicFormComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/api/admission/public`;

  @ViewChild(DynamicFormComponent) dynamicForm?: DynamicFormComponent;

  loading = true;
  submitting = false;
  error = '';
  status = '';
  organizationId = '';
  slug = '';
  schema: any = null;
  formDefinition: DynamicFormDefinition | null = null;
  formKey = '';
  formVersion: number | null = null;
  answers: DynamicAnswers = {};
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
          this.formDefinition = toPublicFormDefinition(this.schema);
          this.formKey = String(this.formDefinition.formKey || this.schema?.formKey || '');
          this.formVersion =
            this.formDefinition.formVersion == null
              ? null
              : Number(this.formDefinition.formVersion);
          this.answers = blankAnswersFromDefinition(this.formDefinition);
          this.loading = false;
        },
        error: (err) => {
          this.error = err?.error?.message ?? 'Could not load public form';
          this.loading = false;
        },
      });
  }

  onAnswersChange(next: DynamicAnswers): void {
    this.answers = next;
  }

  submit(): void {
    if (this.submitting) {
      return;
    }
    this.error = '';
    this.status = '';
    if (this.dynamicForm && !this.dynamicForm.runValidation()) {
      this.error = 'Please fix the highlighted fields before submitting.';
      return;
    }
    this.submitting = true;
    const fields = flattenFields(this.formDefinition?.sections);
    const answers = compactAnswers(fields, this.answers);
    this.http
      .post<any>(`${this.base}/forms/${encodeURIComponent(this.slug)}/submit`, {
        organizationId: this.organizationId,
        formKey: this.formKey || undefined,
        formVersion: this.formVersion,
        answers,
        fullName: answers['fullName'] || answers['studentName'],
        mobile: answers['mobile'] || answers['phone'],
        classApplied: answers['classApplied'] || answers['classAppliedFor'],
        email: answers['email'],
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
