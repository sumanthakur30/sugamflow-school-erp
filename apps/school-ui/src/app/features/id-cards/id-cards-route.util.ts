/**
 * IC-CFG-5 — Settings Centre deep-link into Configure fields
 * (`/admin/id-cards?configure=fields`). Kept tiny so unit specs need no component harness.
 */
export function isIdCardConfigureFieldsParam(raw: string | null | undefined): boolean {
  const value = String(raw ?? '')
    .trim()
    .toLowerCase();
  return value === 'fields' || value === 'id-card-fields' || value === 'id_card_fields';
}
