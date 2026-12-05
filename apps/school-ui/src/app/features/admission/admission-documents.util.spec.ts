import {
  attachmentDisplayName,
  documentsFromAnswers,
  missingRequiredLabels,
  resolveChecklistStatus,
  toDocumentEntry,
} from './admission-documents.util';
import { DynamicFormDefinition } from '../../shared/dynamic-form/dynamic-form.models';

describe('admission-documents.util (AM-7)', () => {
  const definition: DynamicFormDefinition = {
    formKey: 'admission_form',
    layoutMode: 'SINGLE',
    sections: [
      {
        id: 'documents',
        title: 'Documents',
        fields: [
          {
            key: 'studentPhoto',
            label: 'Student Photograph',
            type: 'IMAGE',
            mandatory: true,
            enabled: true,
          },
          {
            key: 'birthCertificate',
            label: 'Birth Certificate',
            type: 'ATTACHMENT',
            mandatory: true,
            enabled: true,
          },
          {
            key: 'aadhaarCard',
            label: 'Aadhaar Card',
            type: 'ATTACHMENT',
            mandatory: false,
            enabled: true,
          },
        ],
      },
    ],
  };

  it('builds checklist documents from data-url answers', () => {
    const docs = documentsFromAnswers(definition, {
      studentPhoto: 'data:image/png;base64,aW1n',
      birthCertificate: 'data:application/pdf;base64,cGRm',
    });
    expect(docs.length).toBe(2);
    expect(docs[0]['fieldKey']).toBe('studentPhoto');
    expect(docs[0]['contentBase64']).toBe('aW1n');
    expect(docs[1]['fileName']).toBe('birthCertificate.pdf');
  });

  it('keeps plain fileName markers without inventing bytes', () => {
    const entry = toDocumentEntry('birthCertificate', 'kept.pdf');
    expect(entry?.['fileName']).toBe('kept.pdf');
    expect(Object.prototype.hasOwnProperty.call(entry, 'contentBase64')).toBeFalse();
  });

  it('resolves checklist status for the detail desk', () => {
    const rows = resolveChecklistStatus(
      definition,
      [{ fieldKey: 'birthCertificate', fileName: 'b.pdf', hasContent: true }],
      [],
    );
    expect(rows.length).toBe(3);
    expect(missingRequiredLabels(rows)).toEqual(['Student Photograph']);
    expect(rows.find((r) => r.fieldKey === 'birthCertificate')?.fileName).toBe('b.pdf');
  });

  it('shows a friendly attachment display name', () => {
    expect(attachmentDisplayName('data:application/pdf;base64,xx')).toBe('upload.pdf');
    expect(attachmentDisplayName('report.pdf')).toBe('report.pdf');
  });
});
