import { MenuTreeNode, menuTreeChanges } from './menu-tree.util';

const tree = (): MenuTreeNode[] => [
  { id: 'a', label: 'A', order: 1, children: [{ id: 'a1', label: 'A1', order: 1, children: [] }] },
  { id: 'b', label: 'B', order: 2, children: [] },
];

describe('menu tree changes', () => {
  it('is zero for an identical tree', () => {
    expect(menuTreeChanges(tree(), tree())).toBe(0);
  });

  it('counts an edited node once, children excluded', () => {
    const t = tree();
    t[0]['label'] = 'Renamed';
    expect(menuTreeChanges(tree(), t)).toBe(1);
  });

  it('counts a changed child on its own', () => {
    const t = tree();
    t[0].children![0]['visible'] = false;
    expect(menuTreeChanges(tree(), t)).toBe(1);
  });

  it('counts added and removed nodes', () => {
    const t = tree();
    t.push({ id: 'c', label: 'C', order: 3, children: [] });
    t.shift();
    expect(menuTreeChanges(tree(), t)).toBe(3);
  });

  it('ignores key order inside a node', () => {
    const a: MenuTreeNode[] = [{ id: 'a', label: 'A', order: 1 }];
    const b: MenuTreeNode[] = [{ order: 1, label: 'A', id: 'a' }];
    expect(menuTreeChanges(a, b)).toBe(0);
  });
});
