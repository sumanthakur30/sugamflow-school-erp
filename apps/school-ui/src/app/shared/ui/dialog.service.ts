import { Injectable, signal } from '@angular/core';

export type DialogTone = 'default' | 'danger';
export type ToastTone = 'success' | 'error' | 'info' | 'warning';

export interface DialogRequest {
  id: number;
  kind: 'confirm' | 'prompt' | 'alert';
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  tone: DialogTone;
  value: string;
  placeholder: string;
  required: boolean;
  resolve: (value: boolean | string | null) => void;
}

export interface ToastMessage {
  id: number;
  tone: ToastTone;
  message: string;
}

export interface ConfirmOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: DialogTone;
}

export interface PromptOptions extends ConfirmOptions {
  defaultValue?: string;
  placeholder?: string;
  /** Keep the confirm button disabled until the field has text. */
  required?: boolean;
}

/**
 * In-app replacement for window.confirm / prompt / alert and for ad-hoc toasts.
 * Rendered by `<sf-dialog-host>` in the root component, so it works in the admin shell and portals.
 */
@Injectable({ providedIn: 'root' })
export class DialogService {
  readonly dialogs = signal<DialogRequest[]>([]);
  readonly toasts = signal<ToastMessage[]>([]);
  private nextId = 1;

  confirm(message: string, options: ConfirmOptions = {}): Promise<boolean> {
    return this.open<boolean>({
      kind: 'confirm',
      title: options.title ?? 'Please confirm',
      message,
      confirmLabel: options.confirmLabel ?? 'Confirm',
      cancelLabel: options.cancelLabel ?? 'Cancel',
      tone: options.tone ?? 'default',
    });
  }

  prompt(message: string, options: PromptOptions = {}): Promise<string | null> {
    return this.open<string | null>({
      kind: 'prompt',
      title: options.title ?? message,
      message: options.title ? message : '',
      confirmLabel: options.confirmLabel ?? 'OK',
      cancelLabel: options.cancelLabel ?? 'Cancel',
      tone: options.tone ?? 'default',
      value: options.defaultValue ?? '',
      placeholder: options.placeholder ?? '',
      required: options.required ?? false,
    });
  }

  alert(message: string, options: Omit<ConfirmOptions, 'cancelLabel'> = {}): Promise<void> {
    return this.open<boolean>({
      kind: 'alert',
      title: options.title ?? 'Notice',
      message,
      confirmLabel: options.confirmLabel ?? 'OK',
      cancelLabel: '',
      tone: options.tone ?? 'default',
    }).then(() => undefined);
  }

  toast(message: string, tone: ToastTone = 'info', durationMs = 4000): void {
    const id = this.nextId++;
    this.toasts.update((list) => [...list, { id, tone, message }].slice(-4));
    if (durationMs > 0) {
      setTimeout(() => this.dismissToast(id), durationMs);
    }
  }

  dismissToast(id: number): void {
    this.toasts.update((list) => list.filter((toast) => toast.id !== id));
  }

  /** Called by the host. `confirmed=false` means cancel / Escape / backdrop. */
  settle(request: DialogRequest, confirmed: boolean, value?: string): void {
    this.dialogs.update((list) => list.filter((item) => item.id !== request.id));
    if (request.kind === 'prompt') {
      request.resolve(confirmed ? (value ?? request.value) : null);
    } else {
      request.resolve(request.kind === 'alert' ? true : confirmed);
    }
  }

  private open<T>(
    partial: Pick<DialogRequest, 'kind' | 'title' | 'message' | 'confirmLabel' | 'cancelLabel' | 'tone'> &
      Partial<Pick<DialogRequest, 'value' | 'placeholder' | 'required'>>,
  ): Promise<T> {
    return new Promise<T>((resolve) => {
      const request: DialogRequest = {
        id: this.nextId++,
        value: '',
        placeholder: '',
        required: false,
        ...partial,
        resolve: resolve as (value: boolean | string | null) => void,
      };
      this.dialogs.update((list) => [...list, request]);
    });
  }
}
