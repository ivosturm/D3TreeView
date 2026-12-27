export interface TreeRecord {
    id: string;
    name: string;
    className?: string;
    parentId?: string;
    key?: string;
    order?: number;
}

export function createSavePayload(
    records: TreeRecord[],
    overrides: Map<string, string>
): { payload: string } | { error: string } {
    const recordsById = new Map(records.map(record => [record.id, record]));
    const keys = new Set<string>();
    for (const record of records) {
        if (!record.key || !record.key.trim() || keys.has(record.key)) {
            return { error: "Every node must have a unique, non-empty node key." };
        }
        keys.add(record.key);
    }

    const changes: Array<{ nodeKey: string; parentKey: string }> = [];
    for (const [childId, parentId] of overrides) {
        const child = recordsById.get(childId);
        const parent = recordsById.get(parentId);
        if (!child?.key || !parent?.key) {
            return { error: "A changed node or its new parent is no longer available." };
        }
        changes.push({ nodeKey: child.key, parentKey: parent.key });
    }
    return { payload: JSON.stringify(changes) };
}

export interface TreeNode {
    id: string;
    name: string;
    className?: string;
    hasChildren: boolean;
    children?: TreeNode[];
}

/**
 * Builds a nested tree from flat records. The root is the record without a (known) parent.
 * Children of nodes in `collapsed` are left out of the result.
 */
export function buildTree(records: TreeRecord[], collapsed: Set<string>): TreeNode | undefined {
    const byId = new Map<string, TreeRecord>();
    const childrenOf = new Map<string, TreeRecord[]>();
    records.forEach(r => byId.set(r.id, r));
    records.forEach(r => {
        if (r.parentId !== undefined && byId.has(r.parentId)) {
            const list = childrenOf.get(r.parentId) ?? [];
            list.push(r);
            childrenOf.set(r.parentId, list);
        }
    });

    const root = records.find(r => r.parentId === undefined || !byId.has(r.parentId));
    if (!root) {
        return undefined;
    }

    const visited = new Set<string>();
    const toNode = (record: TreeRecord): TreeNode => {
        visited.add(record.id);
        const kids = childrenOf.get(record.id) ?? [];
        kids.sort((a, b) => {
            const left = a.order ?? Number.POSITIVE_INFINITY;
            const right = b.order ?? Number.POSITIVE_INFINITY;
            return left === right ? 0 : left < right ? -1 : 1;
        });
        const node: TreeNode = {
            id: record.id,
            name: record.name,
            className: record.className,
            hasChildren: kids.length > 0
        };
        if (kids.length > 0 && !collapsed.has(record.id)) {
            node.children = kids.filter(k => !visited.has(k.id)).map(toNode);
        }
        return node;
    };
    return toNode(root);
}

/** Returns true when `candidateId` is `ancestorId` or one of its descendants. */
export function isDescendantOrSelf(records: Map<string, TreeRecord>, candidateId: string, ancestorId: string): boolean {
    let current: string | undefined = candidateId;
    const seen = new Set<string>();
    while (current !== undefined && !seen.has(current)) {
        if (current === ancestorId) {
            return true;
        }
        seen.add(current);
        current = records.get(current)?.parentId;
    }
    return false;
}
