import { canPublishSubmittedExam } from './exam-publish.util';

describe('canPublishSubmittedExam', () => {
  it('allows publish only for submitted definitions with an id', () => {
    expect(canPublishSubmittedExam('SUBMITTED', 'def-1')).toBeTrue();
    expect(canPublishSubmittedExam('submitted', 'def-1')).toBeTrue();
  });

  it('blocks open, published, locked, and missing ids', () => {
    expect(canPublishSubmittedExam('OPEN', 'def-1')).toBeFalse();
    expect(canPublishSubmittedExam('PUBLISHED', 'def-1')).toBeFalse();
    expect(canPublishSubmittedExam('LOCKED', 'def-1')).toBeFalse();
    expect(canPublishSubmittedExam('SUBMITTED', '')).toBeFalse();
    expect(canPublishSubmittedExam('SUBMITTED', null)).toBeFalse();
  });
});
