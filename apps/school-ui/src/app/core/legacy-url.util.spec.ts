import { repairEncodedQuery } from './legacy-url.util';

describe('legacy encoded-query links', () => {
  it('turns a path that swallowed its query string back into a real query', () => {
    expect(repairEncodedQuery(['admin', 'reports?template=id_card'], {})).toBe('/admin/reports?template=id_card');
    expect(repairEncodedQuery(['admin', 'reports?template=admit_card&x=1'], {})).toBe(
      '/admin/reports?template=admit_card&x=1',
    );
  });

  it('keeps real query params without overriding the repaired ones', () => {
    expect(repairEncodedQuery(['admin', 'reports?template=id_card'], { template: 'other', page: '2' })).toBe(
      '/admin/reports?template=id_card&page=2',
    );
  });

  it('leaves a normal path alone', () => {
    expect(repairEncodedQuery(['admin', 'fee'], {})).toBe('/admin/fee');
  });
});
