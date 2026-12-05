import {
  canOfferOrAllocate,
  formatScore,
  poolDraftValid,
  seatStatusClass,
} from './merit-seat.util';

describe('merit-seat.util', () => {
  it('maps seat status classes', () => {
    expect(seatStatusClass('OFFERED')).toBe('seat-offered');
    expect(seatStatusClass('WAITLISTED')).toBe('seat-waitlisted');
    expect(seatStatusClass('ALLOCATED')).toBe('seat-allocated');
    expect(seatStatusClass('DECLINED')).toBe('seat-declined');
    expect(seatStatusClass(undefined)).toBe('seat-pending');
  });

  it('formats scores', () => {
    expect(formatScore(null)).toBe('—');
    expect(formatScore(95)).toBe('95');
    expect(formatScore(87.5)).toBe('87.5');
    expect(formatScore('90%')).toBe('90');
  });

  it('gates offer/allocate by remaining seats', () => {
    expect(canOfferOrAllocate({ capacity: 2, allocated: 1, offered: 1, waitlisted: 0, remaining: 0, candidates: 3 }, 'WAITLISTED')).toBeFalse();
    expect(canOfferOrAllocate({ capacity: 2, allocated: 0, offered: 1, waitlisted: 0, remaining: 1, candidates: 3 }, 'PENDING')).toBeTrue();
    expect(canOfferOrAllocate({ capacity: 1, allocated: 0, offered: 1, waitlisted: 0, remaining: 0, candidates: 2 }, 'OFFERED')).toBeTrue();
  });

  it('validates pool draft', () => {
    expect(poolDraftValid('Nursery', 20)).toBeTrue();
    expect(poolDraftValid('', 20)).toBeFalse();
    expect(poolDraftValid('Nursery', -1)).toBeFalse();
    expect(poolDraftValid('Nursery', null)).toBeFalse();
  });
});
