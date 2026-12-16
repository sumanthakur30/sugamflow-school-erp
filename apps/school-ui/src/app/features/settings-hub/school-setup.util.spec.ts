import { SchoolSetupForm, setupChangeCount, setupChanges, summariseSetupSave } from './school-setup.util';

const stored: SchoolSetupForm = { schoolName: 'Demo', prefix: 'ADM', separator: '-', yearDigits: 4, includeBranch: true, width: 4 };

describe('school setup changes', () => {
  it('sees nothing in an untouched form', () => {
    expect(setupChanges(stored, { ...stored })).toEqual({ name: false, admissionKeys: [] });
  });

  it('separates the school name from the admission format', () => {
    const c = setupChanges(stored, { ...stored, schoolName: 'New', prefix: 'S', width: 6 });
    expect(c.name).toBe(true);
    expect(c.admissionKeys.sort()).toEqual(['prefix', 'width']);
    expect(setupChangeCount(c)).toBe(3);
  });
});

describe('school setup save summary', () => {
  it('joins successes', () => {
    const s = summariseSetupSave([
      { part: 'name', ok: true, message: 'School name saved.' },
      { part: 'admission', ok: true, message: 'Admission format saved.' },
    ]);
    expect(s).toEqual({ message: 'School name saved. Admission format saved.', error: '' });
  });

  it('keeps the success text and adds the failure when one part fails', () => {
    const s = summariseSetupSave([
      { part: 'name', ok: true, message: 'School name saved.' },
      { part: 'admission', ok: false, message: 'Admission number format was not saved.' },
    ]);
    expect(s.error).toBe('School name saved. Admission number format was not saved.');
  });
});
