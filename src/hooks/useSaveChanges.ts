import { useCallback, useEffect, useRef, useState } from "react";
import { ValueStatus } from "mendix";
import { TreeViewReactContainerProps } from "../../typings/TreeViewReactProps";
import { createSavePayload, TreeRecord } from "../utils/treeData";

type SaveProps = Pick<TreeViewReactContainerProps, "nodes" | "nodeKeyAttr" | "saveAction" | "changesAttribute">;

export function useSaveChanges({ nodes, nodeKeyAttr, saveAction, changesAttribute }: SaveProps) {
    const [saveError, setSaveError] = useState<string>();
    const [pendingSave, setPendingSave] = useState<string>();
    const pendingSaveRef = useRef<{ payload: string; nodeIds: Set<string> } | undefined>(undefined);

    useEffect(() => {
        const pending = pendingSaveRef.current;
        if (pendingSave === undefined || pending?.payload !== pendingSave) {
            return;
        }
        if (!changesAttribute) {
            pendingSaveRef.current = undefined;
            setPendingSave(undefined);
            setSaveError("The changes JSON attribute is not editable.");
            return;
        }
        if (changesAttribute.status === ValueStatus.Available && changesAttribute.readOnly) {
            pendingSaveRef.current = undefined;
            setPendingSave(undefined);
            setSaveError("The changes JSON attribute is not editable.");
            return;
        }
        if (changesAttribute.status === ValueStatus.Available && changesAttribute.validation) {
            pendingSaveRef.current = undefined;
            setPendingSave(undefined);
            setSaveError(changesAttribute.validation);
            return;
        }
        if (nodes.status !== ValueStatus.Available) {
            return;
        }
        const ids = new Set<string>((nodes.items ?? []).map(item => item.id));
        if (Array.from(pending.nodeIds).some(id => !ids.has(id))) {
            pendingSaveRef.current = undefined;
            setPendingSave(undefined);
            setSaveError("The save was cancelled because a changed node or its new parent is no longer available.");
            return;
        }
        if (changesAttribute.status !== ValueStatus.Available || changesAttribute.value !== pendingSave) {
            return;
        }
        pendingSaveRef.current = undefined;
        setPendingSave(undefined);
        if (!saveAction?.canExecute || saveAction.isExecuting) {
            setSaveError("The save action is not available.");
            return;
        }
        saveAction.execute();
    }, [pendingSave, changesAttribute, saveAction, nodes.status, nodes.items]);

    const clearSaveError = useCallback(() => setSaveError(undefined), []);
    const save = useCallback((records: TreeRecord[], overrides: Map<string, string>) => {
        if (!nodeKeyAttr) {
            setSaveError("Configure a node key attribute for saving to work.");
            return;
        }
        if (nodes.status !== ValueStatus.Available) {
            setSaveError("Wait for the nodes to load before saving.");
            return;
        }
        if ((nodes.items ?? []).some(item => nodeKeyAttr.get(item).status !== ValueStatus.Available)) {
            setSaveError("Wait for all node keys to load before saving.");
            return;
        }
        if (!saveAction?.canExecute || saveAction.isExecuting) {
            setSaveError("The save action is not available.");
            return;
        }
        if (!changesAttribute || changesAttribute.status !== ValueStatus.Available || changesAttribute.readOnly) {
            setSaveError("Configure an available, editable changes JSON attribute.");
            return;
        }
        if (pendingSaveRef.current !== undefined) {
            return;
        }
        const result = createSavePayload(records, overrides);
        if ("error" in result) {
            setSaveError(result.error);
            return;
        }
        setSaveError(undefined);
        pendingSaveRef.current = {
            payload: result.payload,
            nodeIds: new Set(Array.from(overrides).flatMap(([childId, parentId]) => [childId, parentId]))
        };
        setPendingSave(result.payload);
        changesAttribute.setValue(result.payload);
    }, [nodes.items, nodes.status, nodeKeyAttr, saveAction, changesAttribute]);

    return { saveError, pendingSave, clearSaveError, save };
}
