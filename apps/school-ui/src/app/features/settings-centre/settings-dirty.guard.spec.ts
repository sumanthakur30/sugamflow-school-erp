import { LEAVE_PAGE_MESSAGE, blockUnloadWhenDirty, leaveDecision } from './settings-dirty.guard';

describe('leave-page guard', () => {
  it('lets a clean page go without asking', async () => {
    let asked = 0;
    const ok = await leaveDecision({ hasUnsavedChanges: () => false }, async () => (asked++, false));
    expect(ok).toBeTrue();
    expect(asked).toBe(0);
  });

  it('lets pages with no unsaved-changes check go', async () => {
    expect(await leaveDecision({}, async () => false)).toBeTrue();
    expect(await leaveDecision(null, async () => false)).toBeTrue();
  });

  it('asks before leaving unsaved changes and follows the answer', async () => {
    let message = '';
    const dirty = { hasUnsavedChanges: () => true };
    expect(await leaveDecision(dirty, async (m) => ((message = m), false))).toBeFalse();
    expect(message).toBe(LEAVE_PAGE_MESSAGE);
    expect(await leaveDecision(dirty, async () => true)).toBeTrue();
  });

  it('asks the browser to confirm closing the tab only when there are unsaved changes', () => {
    const clean = { prevented: false, returnValue: undefined as unknown, preventDefault() { this.prevented = true; } };
    expect(blockUnloadWhenDirty(false, clean)).toBeFalse();
    expect(clean.prevented).toBeFalse();
    const dirty = { prevented: false, returnValue: undefined as unknown, preventDefault() { this.prevented = true; } };
    expect(blockUnloadWhenDirty(true, dirty)).toBeTrue();
    expect(dirty.prevented).toBeTrue();
    expect(dirty.returnValue).toBe('');
  });
});
