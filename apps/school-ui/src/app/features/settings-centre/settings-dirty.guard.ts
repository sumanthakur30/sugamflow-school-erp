import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { DialogService } from '../../shared/ui/dialog.service';

/** Implemented by the page component that owns the unsaved edits. */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

export const LEAVE_PAGE_MESSAGE = 'You have changes that are not saved. Leave without saving?';

export type ConfirmFn = (
  message: string,
  options: { title: string; confirmLabel: string; cancelLabel: string; tone: 'danger' },
) => Promise<boolean>;

/** True when it is fine to leave: nothing is unsaved, or the person confirmed they want to lose it. */
export async function leaveDecision(
  component: Partial<HasUnsavedChanges> | null | undefined,
  confirm: ConfirmFn,
): Promise<boolean> {
  if (!component?.hasUnsavedChanges?.()) {
    return true;
  }
  return confirm(LEAVE_PAGE_MESSAGE, { title: 'Unsaved changes', confirmLabel: 'Leave', cancelLabel: 'Stay', tone: 'danger' });
}

/** In-app navigation: asks before leaving a settings page that has unsaved edits. */
export const settingsDirtyGuard: CanDeactivateFn<Partial<HasUnsavedChanges>> = (component) => {
  const dialog = inject(DialogService);
  return leaveDecision(component, (message, options) => dialog.confirm(message, options));
};

/**
 * Tab close, reload and external links: asks the browser to show its own "leave site?" prompt.
 * Returns true when it asked.
 */
export function blockUnloadWhenDirty(
  dirty: boolean,
  event: { preventDefault(): void; returnValue?: unknown },
): boolean {
  if (!dirty) {
    return false;
  }
  event.preventDefault();
  event.returnValue = '';
  return true;
}
