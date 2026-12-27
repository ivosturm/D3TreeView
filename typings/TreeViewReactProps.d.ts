/**
 * This file was generated from TreeViewReact.xml
 * WARNING: All changes made to this file will be overwritten
 * @author Mendix Widgets Framework Team
 */
import {
    ActionValue,
    DynamicValue,
    EditableValue,
    ListActionValue,
    ListAttributeValue,
    ListReferenceValue,
    ListValue
} from "mendix";
import { Big } from "big.js";
import { CSSProperties } from "react";

export type SaveButtonPositionEnum = "topLeft" | "topRight" | "bottomLeft" | "bottomRight";

export type UndoButtonPositionEnum = "topLeft" | "topRight" | "bottomLeft" | "bottomRight";

export type RedoButtonPositionEnum = "topLeft" | "topRight" | "bottomLeft" | "bottomRight";

export type ZoomPositionEnum = "topLeft" | "topRight" | "bottomLeft" | "bottomRight";

export type RecenterPositionEnum = "topLeft" | "topRight" | "bottomLeft" | "bottomRight";

export type CollapseAllPositionEnum = "topLeft" | "topRight" | "bottomLeft" | "bottomRight";

export type ExpandAllPositionEnum = "topLeft" | "topRight" | "bottomLeft" | "bottomRight";

export interface TreeViewReactContainerProps {
    name: string;
    class: string;
    style?: CSSProperties;
    tabIndex?: number;
    nodes: ListValue;
    nameAttr: ListAttributeValue<string>;
    classNameAttr?: ListAttributeValue<string>;
    nodeKeyAttr?: ListAttributeValue<string | Big>;
    orderAttr?: ListAttributeValue<Big>;
    parentReference: ListReferenceValue;
    showTopParent: boolean;
    onClickAction?: ListActionValue;
    centralizeOnClick: boolean;
    verticalTreeView: boolean;
    verticalDirection: boolean;
    nodeShapeRect: boolean;
    dragDropEnabled: boolean;
    saveButtonText?: DynamicValue<string>;
    saveButtonPosition: SaveButtonPositionEnum;
    undoButtonText?: DynamicValue<string>;
    undoButtonPosition: UndoButtonPositionEnum;
    redoButtonText?: DynamicValue<string>;
    redoButtonPosition: RedoButtonPositionEnum;
    unsavedChangeText?: DynamicValue<string>;
    changesAttribute?: EditableValue<string>;
    saveAction?: ActionValue;
    zoomEnabled: boolean;
    zoomPosition: ZoomPositionEnum;
    recenterEnabled: boolean;
    recenterText?: DynamicValue<string>;
    recenterPosition: RecenterPositionEnum;
    collapseExpandAllEnabled: boolean;
    collapseAllText?: DynamicValue<string>;
    collapseAllPosition: CollapseAllPositionEnum;
    expandAllText?: DynamicValue<string>;
    expandAllPosition: ExpandAllPositionEnum;
    viewerWidth: number;
    viewerHeight: number;
    verticalNodeDistance: number;
    horizontalNodeDistance: number;
    duration: number;
    enableLinks: boolean;
    backgroundColor: string;
    fontColor: string;
    fontSize: number;
    nodeRadius: number;
    parentCollapsedColor: string;
    parentExpandedColor: string;
    childExpandedColor: string;
    nodeStrokeColor: string;
    nodeStrokeWidth: string;
    linkStrokeColor: string;
    ghostNodeColor: string;
}

export interface TreeViewReactPreviewProps {
    /**
     * @deprecated Deprecated since version 9.18.0. Please use class property instead.
     */
    className: string;
    class: string;
    style: string;
    styleObject?: CSSProperties;
    readOnly: boolean;
    renderMode: "design" | "xray" | "structure";
    translate: (text: string) => string;
    nodes: {} | { caption: string } | { type: string } | null;
    nameAttr: string;
    classNameAttr: string;
    nodeKeyAttr: string;
    orderAttr: string;
    parentReference: string;
    showTopParent: boolean;
    onClickAction: {} | null;
    centralizeOnClick: boolean;
    verticalTreeView: boolean;
    verticalDirection: boolean;
    nodeShapeRect: boolean;
    dragDropEnabled: boolean;
    saveButtonText: string;
    saveButtonPosition: SaveButtonPositionEnum;
    undoButtonText: string;
    undoButtonPosition: UndoButtonPositionEnum;
    redoButtonText: string;
    redoButtonPosition: RedoButtonPositionEnum;
    unsavedChangeText: string;
    changesAttribute: string;
    saveAction: {} | null;
    zoomEnabled: boolean;
    zoomPosition: ZoomPositionEnum;
    recenterEnabled: boolean;
    recenterText: string;
    recenterPosition: RecenterPositionEnum;
    collapseExpandAllEnabled: boolean;
    collapseAllText: string;
    collapseAllPosition: CollapseAllPositionEnum;
    expandAllText: string;
    expandAllPosition: ExpandAllPositionEnum;
    viewerWidth: number | null;
    viewerHeight: number | null;
    verticalNodeDistance: number | null;
    horizontalNodeDistance: number | null;
    duration: number | null;
    enableLinks: boolean;
    backgroundColor: string;
    fontColor: string;
    fontSize: number | null;
    nodeRadius: number | null;
    parentCollapsedColor: string;
    parentExpandedColor: string;
    childExpandedColor: string;
    nodeStrokeColor: string;
    nodeStrokeWidth: string;
    linkStrokeColor: string;
    ghostNodeColor: string;
}
