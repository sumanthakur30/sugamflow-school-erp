import {
  defaultRendererId,
  emptyValueForType,
  getFieldTypeMeta,
  hasOptions,
  listFieldTypeMeta,
  listFieldTypes,
  registerFieldRenderer,
  registerTypeRenderer,
  resetFieldRendererRegistry,
  resolveFieldRenderer,
} from './field-type-registry';
import { FORM_FIELD_TYPES } from './dynamic-form.models';

describe('field-type-registry', () => {
  it('lists all 19 FormBuilder FIELD_TYPES', () => {
    resetFieldRendererRegistry();
    expect(listFieldTypes().length).toBe(19);
    expect(listFieldTypes()).toEqual([...FORM_FIELD_TYPES]);
    expect(listFieldTypeMeta().length).toBe(19);
  });

  it('maps each type to a built-in renderer', () => {
    resetFieldRendererRegistry();
    for (const type of listFieldTypes()) {
      const meta = getFieldTypeMeta(type);
      expect(!!meta).toBeTrue();
      expect(defaultRendererId(type)).toBe(meta!.rendererId);
      expect(resolveFieldRenderer(type).id).toBe(meta!.rendererId);
    }
  });

  it('normalizes unknown casing and marks option types', () => {
    resetFieldRendererRegistry();
    expect(getFieldTypeMeta('multi-select')?.type).toBe('MULTI_SELECT');
    expect(hasOptions('DROPDOWN')).toBeTrue();
    expect(hasOptions('RADIO')).toBeTrue();
    expect(hasOptions('MULTI_SELECT')).toBeTrue();
    expect(hasOptions('TEXTBOX')).toBeFalse();
    expect(getFieldTypeMeta('NOPE')).toBe(null);
  });

  it('supports pluggable renderer registration and type overrides', () => {
    resetFieldRendererRegistry();
    registerFieldRenderer({ id: 'rich_text', label: 'Rich text', inputKind: 'string' });
    registerTypeRenderer('TEXTAREA', 'rich_text');
    expect(defaultRendererId('TEXTAREA')).toBe('rich_text');
    expect(resolveFieldRenderer('TEXTAREA').id).toBe('rich_text');
    expect(resolveFieldRenderer('rich_text').label).toBe('Rich text');
    resetFieldRendererRegistry();
    expect(defaultRendererId('TEXTAREA')).toBe('textarea');
  });

  it('returns empty defaults by value kind', () => {
    resetFieldRendererRegistry();
    expect(emptyValueForType('CHECKBOX')).toBe(false);
    expect(emptyValueForType('MULTI_SELECT')).toEqual([]);
    expect(emptyValueForType('NUMBER')).toBe(null);
    expect(emptyValueForType('TEXTBOX')).toBe('');
    expect(emptyValueForType('IMAGE')).toBe(null);
  });
});
