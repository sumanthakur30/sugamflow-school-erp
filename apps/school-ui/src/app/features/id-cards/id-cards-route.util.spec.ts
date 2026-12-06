import { isIdCardConfigureFieldsParam } from './id-cards-route.util';

describe('id-cards-route.util (IC-CFG-5)', () => {
  it('opens Configure fields for known configure query values', () => {
    expect(isIdCardConfigureFieldsParam('fields')).toBe(true);
    expect(isIdCardConfigureFieldsParam('FIELDS')).toBe(true);
    expect(isIdCardConfigureFieldsParam('id-card-fields')).toBe(true);
    expect(isIdCardConfigureFieldsParam('id_card_fields')).toBe(true);
  });

  it('ignores blank and unrelated configure values', () => {
    expect(isIdCardConfigureFieldsParam(null)).toBe(false);
    expect(isIdCardConfigureFieldsParam('')).toBe(false);
    expect(isIdCardConfigureFieldsParam('bulk')).toBe(false);
  });
});
