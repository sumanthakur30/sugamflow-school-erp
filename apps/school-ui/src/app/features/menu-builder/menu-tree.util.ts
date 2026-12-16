export interface MenuTreeNode {
  id: string;
  children?: MenuTreeNode[];
  [key: string]: unknown;
}

function flatten(nodes: MenuTreeNode[], parent: string, out: Map<string, string>): void {
  for (const node of nodes ?? []) {
    const { children, ...own } = node;
    out.set(`${parent}/${node.id}`, JSON.stringify(own, Object.keys(own).sort()));
    flatten(children ?? [], `${parent}/${node.id}`, out);
  }
}

/** How many nodes were added, removed or edited since the stored tree. Ordering inside a list is carried by each node's own `order`. */
export function menuTreeChanges(stored: MenuTreeNode[], current: MenuTreeNode[]): number {
  const a = new Map<string, string>();
  const b = new Map<string, string>();
  flatten(stored, '', a);
  flatten(current, '', b);
  let n = 0;
  for (const [key, value] of b) {
    if (a.get(key) !== value) {
      n += 1;
    }
  }
  for (const key of a.keys()) {
    if (!b.has(key)) {
      n += 1;
    }
  }
  return n;
}
