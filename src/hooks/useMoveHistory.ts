import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ValueStatus } from "mendix";
import { TreeViewReactContainerProps } from "../../typings/TreeViewReactProps";

interface Move {
    childId: string;
    before: string | undefined;
    after: string | undefined;
}

interface MoveHistory {
    overrides: Map<string, string>;
    undo: Move[];
    redo: Move[];
}

const HISTORY_LIMIT = 50;

function applyOverride(overrides: Map<string, string>, childId: string, parentId: string | undefined): Map<string, string> {
    const next = new Map(overrides);
    if (parentId === undefined) {
        next.delete(childId);
    } else {
        next.set(childId, parentId);
    }
    return next;
}

export function useMoveHistory(
    nodes: TreeViewReactContainerProps["nodes"],
    parentReference: TreeViewReactContainerProps["parentReference"],
    rootId: string | undefined,
    canEdit: boolean,
    clearSaveError: () => void
) {
    const [history, setHistory] = useState<MoveHistory>(() => ({ overrides: new Map(), undo: [], redo: [] }));
    const [discardedChanges, setDiscardedChanges] = useState(false);
    const baselineRef = useRef<Map<string, string | undefined> | undefined>(undefined);
    const changedNodeIds = useMemo(() => new Set(history.overrides.keys()), [history.overrides]);
    const items = useMemo(
        () => nodes.status === ValueStatus.Available ? nodes.items ?? [] : [],
        [nodes.status, nodes.items]
    );

    useEffect(() => {
        if (nodes.status !== ValueStatus.Available) {
            return;
        }
        const ids = new Set<string>(items.map(item => item.id));
        if (!Array.from(history.overrides).some(([childId, parentId]) => !ids.has(childId) || !ids.has(parentId))) {
            return;
        }
        setHistory(previous => {
            const next = new Map(
                Array.from(previous.overrides).filter(([childId, parentId]) => ids.has(childId) && ids.has(parentId))
            );
            return { overrides: next, undo: [], redo: [] };
        });
        setDiscardedChanges(true);
        if (canEdit) {
            clearSaveError();
        }
    }, [items, nodes.status, history.overrides, canEdit, clearSaveError]);

    useEffect(() => {
        if (nodes.status !== ValueStatus.Available) {
            return;
        }
        const baseline = new Map<string, string | undefined>();
        for (const item of items) {
            const parent = parentReference.get(item);
            if (parent.status !== ValueStatus.Available &&
                !(item.id === rootId && parent.status === ValueStatus.Unavailable)) {
                return;
            }
            baseline.set(item.id, parent.value?.id);
        }
        const previousBaseline = baselineRef.current;
        const changed = !previousBaseline || previousBaseline.size !== baseline.size ||
            Array.from(baseline).some(([id, parentId]) =>
                !previousBaseline.has(id) || previousBaseline.get(id) !== parentId
            );
        if (!changed) {
            return;
        }
        baselineRef.current = baseline;
        setHistory(previous => {
            const next = new Map(previous.overrides);
            for (const [id, parentId] of baseline) {
                if (next.has(id) && next.get(id) === parentId) {
                    next.delete(id);
                }
            }
            if (next.size === previous.overrides.size && previous.undo.length === 0 && previous.redo.length === 0) {
                return previous;
            }
            return { overrides: next, undo: [], redo: [] };
        });
    }, [items, nodes.status, parentReference, rootId]);

    const onReparent = useCallback((childId: string, parentId: string) => {
        if (!canEdit) {
            return;
        }
        const child = items.find(item => item.id === childId);
        const currentParent = child && parentReference.get(child);
        if (!child || currentParent?.status !== ValueStatus.Available) {
            return;
        }
        const nextParent = currentParent.value?.id === parentId ? undefined : parentId;
        setHistory(previous => {
            const before = previous.overrides.get(childId);
            if (before === nextParent) {
                return previous;
            }
            return {
                overrides: applyOverride(previous.overrides, childId, nextParent),
                undo: [...previous.undo, { childId, before, after: nextParent }].slice(-HISTORY_LIMIT),
                redo: []
            };
        });
        setDiscardedChanges(false);
        clearSaveError();
    }, [canEdit, items, parentReference, clearSaveError]);

    const onUndo = useCallback(() => {
        if (!canEdit) {
            return;
        }
        setHistory(previous => {
            const move = previous.undo[previous.undo.length - 1];
            if (!move) {
                return previous;
            }
            return {
                overrides: applyOverride(previous.overrides, move.childId, move.before),
                undo: previous.undo.slice(0, -1),
                redo: [...previous.redo, move]
            };
        });
        setDiscardedChanges(false);
        clearSaveError();
    }, [canEdit, clearSaveError]);

    const onRedo = useCallback(() => {
        if (!canEdit) {
            return;
        }
        setHistory(previous => {
            const move = previous.redo[previous.redo.length - 1];
            if (!move) {
                return previous;
            }
            return {
                overrides: applyOverride(previous.overrides, move.childId, move.after),
                undo: [...previous.undo, move],
                redo: previous.redo.slice(0, -1)
            };
        });
        setDiscardedChanges(false);
        clearSaveError();
    }, [canEdit, clearSaveError]);

    return { history, changedNodeIds, discardedChanges, onReparent, onUndo, onRedo };
}
