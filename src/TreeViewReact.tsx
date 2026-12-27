import { ReactElement, useCallback, useMemo } from "react";
import { ValueStatus } from "mendix";
import { TreeViewReactContainerProps } from "../typings/TreeViewReactProps";
import { Corner, TreeView } from "./components/TreeView";
import { useMoveHistory } from "./hooks/useMoveHistory";
import { useSaveChanges } from "./hooks/useSaveChanges";
import { TreeRecord } from "./utils/treeData";
import "./ui/D3TreeViewReact.scss";

function buttonCorner(position: Corner | "legacy" | undefined, fallback: Corner): Corner {
    return position === undefined || position === "legacy" ? fallback : position;
}

function findRootId(
    items: NonNullable<TreeViewReactContainerProps["nodes"]["items"]>,
    parentReference: TreeViewReactContainerProps["parentReference"]
): string | undefined {
    const ids = new Set(items.map(item => item.id));
    const parents = items.map(item => ({ id: item.id, parent: parentReference.get(item) }));
    const knownRoot = parents.find(({ parent }) =>
        parent.status === ValueStatus.Available && (parent.value === undefined || !ids.has(parent.value.id))
    );
    if (knownRoot) {
        return knownRoot.id;
    }

    const unavailable = parents.filter(({ parent }) => parent.status === ValueStatus.Unavailable);
    if (unavailable.length !== 1 || parents.some(({ parent }) => parent.status === ValueStatus.Loading)) {
        return undefined;
    }
    const rootId = unavailable[0].id;
    const children = new Map<string, string[]>();
    for (const { id, parent } of parents) {
        if (parent.status === ValueStatus.Available && parent.value) {
            const siblings = children.get(parent.value.id) ?? [];
            siblings.push(id);
            children.set(parent.value.id, siblings);
        }
    }
    const visited = new Set<string>();
    const pending: string[] = [rootId];
    while (pending.length > 0) {
        const id = pending.pop()!;
        if (!visited.has(id)) {
            visited.add(id);
            for (const childId of children.get(id) ?? []) {
                pending.push(childId);
            }
        }
    }
    return visited.size === items.length ? rootId : undefined;
}

export function TreeViewReact(props: TreeViewReactContainerProps): ReactElement {
    const { saveError, pendingSave, clearSaveError, save } = useSaveChanges(props);
    const items = props.nodes.status === ValueStatus.Available ? props.nodes.items ?? [] : [];
    const rootId = findRootId(items, props.parentReference);
    const unavailableParent = items.some(item =>
        item.id !== rootId && props.parentReference.get(item).status === ValueStatus.Unavailable
    );
    const canEdit = props.dragDropEnabled && pendingSave === undefined && !props.saveAction?.isExecuting &&
        props.nodes.status === ValueStatus.Available &&
        items.every(item => {
            const status = props.parentReference.get(item).status;
            return status === ValueStatus.Available || (item.id === rootId && status === ValueStatus.Unavailable);
        });
    const { history, changedNodeIds, discardedChanges, onReparent, onUndo, onRedo } = useMoveHistory(
        props.nodes, props.parentReference, rootId, canEdit, clearSaveError
    );
    const overrides = history.overrides;

    const records = useMemo<TreeRecord[]>(
        () => {
            if (rootId === undefined && items.some(item => props.parentReference.get(item).status !== ValueStatus.Available)) {
                return [];
            }
            const result = items.map(item => {
                const key = props.nodeKeyAttr?.get(item).value;
                const order = props.orderAttr?.get(item).value;
                return {
                    id: item.id,
                    name: props.nameAttr.get(item).value ?? "",
                    className: props.classNameAttr?.get(item).value,
                    key: key === undefined ? undefined : String(key),
                    order: order === undefined ? undefined : Number(order),
                    parentId: overrides.get(item.id) ?? props.parentReference.get(item).value?.id
                };
            });
            const rootIndex = result.findIndex(record => record.id === rootId);
            if (rootIndex > 0) {
                result.unshift(...result.splice(rootIndex, 1));
            }
            return result;
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [props.nodes.items, props.nodes.status, overrides, props.nameAttr, props.classNameAttr, props.nodeKeyAttr, props.orderAttr, props.parentReference, rootId]
    );

    const onNodeClick = useCallback(
        (id: string) => {
            const item = items.find(i => i.id === id);
            const action = item && props.onClickAction?.get(item);
            if (action?.canExecute) {
                action.execute();
            }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [props.nodes.items, props.onClickAction]
    );

    const onSave = useCallback(() => save(records, overrides), [save, records, overrides]);

    return (
        <div className={props.class} style={props.style}>
            <TreeView
                records={records}
                errors={[
                    ...(saveError ? [saveError] : []),
                    ...(unavailableParent
                        ? [props.dragDropEnabled
                            ? "Drag and drop is unavailable because a parent reference could not be loaded."
                            : "The tree may be incomplete because a parent reference could not be loaded."]
                        : [])
                ]}
                warning={[
                    ...(props.nodes.status === ValueStatus.Available && props.nodes.items?.length === 0
                        ? ["No tree objects could be loaded."] : []),
                    ...(discardedChanges
                        ? ["Some unsaved changes were removed because a node or its new parent is no longer available."] : [])
                ].join(" ") || undefined}
                showTopParent={props.showTopParent}
                verticalTreeView={props.verticalTreeView}
                verticalDirection={props.verticalDirection}
                nodeShapeRect={props.nodeShapeRect}
                zoomEnabled={props.zoomEnabled}
                zoomPosition={props.zoomPosition ?? "topRight"}
                recenterEnabled={props.recenterEnabled}
                recenterPosition={props.recenterPosition ?? "topRight"}
                recenterText={props.recenterText?.value ?? ""}
                dragDropEnabled={props.dragDropEnabled}
                dragDropEditable={canEdit}
                canUndo={canEdit && history.undo.length > 0}
                canRedo={canEdit && history.redo.length > 0}
                undoCount={history.undo.length}
                redoCount={history.redo.length}
                undoButtonPosition={buttonCorner(props.undoButtonPosition, "topRight")}
                redoButtonPosition={buttonCorner(props.redoButtonPosition, "topRight")}
                saveButtonPosition={buttonCorner(props.saveButtonPosition, "topRight")}
                collapseAllPosition={buttonCorner(props.collapseAllPosition, "topLeft")}
                expandAllPosition={buttonCorner(props.expandAllPosition, "topLeft")}
                centralizeOnClick={props.centralizeOnClick}
                clickActionEnabled={props.onClickAction !== undefined}
                collapseExpandAllEnabled={props.collapseExpandAllEnabled}
                enableLinks={props.enableLinks}
                hasPendingChanges={overrides.size > 0}
                changedNodeIds={changedNodeIds}
                unsavedChangeText={props.unsavedChangeText?.value ?? "Unsaved change"}
                viewerWidth={props.viewerWidth}
                viewerHeight={props.viewerHeight}
                verticalNodeDistance={props.verticalNodeDistance}
                horizontalNodeDistance={props.horizontalNodeDistance}
                duration={props.duration}
                nodeRadius={props.nodeRadius}
                fontSize={props.fontSize}
                fontColor={props.fontColor}
                backgroundColor={props.backgroundColor}
                parentCollapsedColor={props.parentCollapsedColor}
                parentExpandedColor={props.parentExpandedColor}
                childExpandedColor={props.childExpandedColor}
                nodeStrokeColor={props.nodeStrokeColor}
                nodeStrokeWidth={props.nodeStrokeWidth}
                linkStrokeColor={props.linkStrokeColor}
                ghostNodeColor={props.ghostNodeColor}
                collapseAllText={props.collapseAllText?.value ?? ""}
                expandAllText={props.expandAllText?.value ?? ""}
                saveText={props.saveButtonText?.value ?? ""}
                undoText={props.undoButtonText?.value ?? ""}
                redoText={props.redoButtonText?.value ?? ""}
                onNodeClick={onNodeClick}
                onReparent={onReparent}
                onSave={onSave}
                onUndo={onUndo}
                onRedo={onRedo}
            />
        </div>
    );
}
