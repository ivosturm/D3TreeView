import { buildTree, createSavePayload, isDescendantOrSelf, TreeRecord } from "./treeData";

const records: TreeRecord[] = [
    { id: "1", key: "root", name: "Root" },
    { id: "2", key: "child", name: "Child" },
    { id: "3", key: "other", name: "Other" }
];

describe("createSavePayload", () => {
    it("serializes the latest parent for each changed node using configured keys", () => {
        expect(createSavePayload(records, new Map([["2", "3"]]))).toEqual({
            payload: JSON.stringify([{ nodeKey: "child", parentKey: "other" }])
        });
    });

    it("rejects missing and duplicate keys", () => {
        for (const key of [undefined, "", "root"]) {
            expect(createSavePayload([{ ...records[0] }, { ...records[1], key }], new Map([["2", "1"]]))).toEqual({
                error: "Every node must have a unique, non-empty node key."
            });
        }
    });

    it("rejects changes whose node or parent is no longer available", () => {
        expect(createSavePayload(records, new Map([["2", "missing"]]))).toEqual({
            error: "A changed node or its new parent is no longer available."
        });
        expect(createSavePayload(records, new Map([["missing", "1"]]))).toEqual({
            error: "A changed node or its new parent is no longer available."
        });
    });
});

describe("tree data", () => {
    it("builds a tree from a missing parent and retains collapsed parent metadata", () => {
        const nodes: TreeRecord[] = [
            { id: "root", name: "Root", parentId: "missing" },
            { id: "child", name: "Child", parentId: "root" },
            { id: "leaf", name: "Leaf", parentId: "child" }
        ];
        expect(buildTree(nodes, new Set(["child"]))).toEqual({
            id: "root", name: "Root", className: undefined, hasChildren: true,
            children: [{ id: "child", name: "Child", className: undefined, hasChildren: true }]
        });
    });

    it("handles cyclic parent chains without a root", () => {
        const nodes: TreeRecord[] = [
            { id: "a", name: "A", parentId: "b" },
            { id: "b", name: "B", parentId: "a" }
        ];
        const byId = new Map(nodes.map(node => [node.id, node]));
        expect(buildTree(nodes, new Set())).toBeUndefined();
        expect(isDescendantOrSelf(byId, "a", "missing")).toBe(false);
        expect(isDescendantOrSelf(byId, "a", "b")).toBe(true);
    });

    it("sorts siblings by order and places nodes without an order last", () => {
        const nodes: TreeRecord[] = [
            { id: "root", name: "Root" },
            { id: "late", name: "Late", parentId: "root", order: 20 },
            { id: "unset", name: "Unset", parentId: "root" },
            { id: "early", name: "Early", parentId: "root", order: -1 },
            { id: "grandchild-b", name: "B", parentId: "early", order: 2 },
            { id: "grandchild-a", name: "A", parentId: "early", order: 1 }
        ];
        const tree = buildTree(nodes, new Set());
        expect(tree?.children?.map(child => child.id)).toEqual(["early", "late", "unset"]);
        expect(tree?.children?.[0].children?.map(child => child.id)).toEqual(["grandchild-a", "grandchild-b"]);
    });

    it("preserves datasource order when sibling orders are equal or missing", () => {
        const nodes: TreeRecord[] = [
            { id: "root", name: "Root" },
            { id: "first", name: "First", parentId: "root", order: 1 },
            { id: "second", name: "Second", parentId: "root" },
            { id: "third", name: "Third", parentId: "root", order: 1 },
            { id: "fourth", name: "Fourth", parentId: "root" }
        ];
        expect(buildTree(nodes, new Set())?.children?.map(child => child.id))
            .toEqual(["first", "third", "second", "fourth"]);
    });
});
