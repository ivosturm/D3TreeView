import { ReactElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import { buildTree, TreeNode, TreeRecord } from "../utils/treeData";
import { createNodeDrag } from "./treeDrag";
import { TreeControls } from "./TreeControls";
import { Item, Link, Point } from "./treeTypes";

export type Corner = "topLeft" | "topRight" | "bottomLeft" | "bottomRight";

export interface TreeViewProps {
    records: TreeRecord[];
    errors?: string[];
    warning?: string;
    showTopParent: boolean;
    verticalTreeView: boolean;
    verticalDirection: boolean;
    nodeShapeRect: boolean;
    zoomEnabled: boolean;
    zoomPosition: Corner;
    recenterEnabled: boolean;
    recenterPosition: Corner;
    recenterText: string;
    dragDropEnabled: boolean;
    dragDropEditable: boolean;
    canUndo: boolean;
    canRedo: boolean;
    undoCount: number;
    redoCount: number;
    undoButtonPosition: Corner;
    redoButtonPosition: Corner;
    saveButtonPosition: Corner;
    collapseAllPosition: Corner;
    expandAllPosition: Corner;
    centralizeOnClick: boolean;
    clickActionEnabled: boolean;
    collapseExpandAllEnabled: boolean;
    enableLinks: boolean;
    hasPendingChanges: boolean;
    changedNodeIds: ReadonlySet<string>;
    unsavedChangeText: string;
    viewerWidth: number;
    viewerHeight: number;
    verticalNodeDistance: number;
    horizontalNodeDistance: number;
    duration: number;
    nodeRadius: number;
    fontSize: number;
    fontColor: string;
    backgroundColor: string;
    parentCollapsedColor: string;
    parentExpandedColor: string;
    childExpandedColor: string;
    nodeStrokeColor: string;
    nodeStrokeWidth: string;
    linkStrokeColor: string;
    ghostNodeColor: string;
    collapseAllText: string;
    expandAllText: string;
    saveText: string;
    undoText: string;
    redoText: string;
    onNodeClick: (id: string) => void;
    onReparent: (childId: string, parentId: string) => void;
    onSave: () => void;
    onUndo: () => void;
    onRedo: () => void;
}

/** Width of one indent step in the indented layout, and the row height. */
const INDENT_WIDTH = 20;
const ROW_HEIGHT = 20;
const MARGIN = 20;
const ZOOM_FACTOR = 1.25;
const MAX_ZOOM = 3;
const MAX_ZOOM_STEPS = Math.ceil(Math.log(MAX_ZOOM) / Math.log(ZOOM_FACTOR));

export function TreeView(props: TreeViewProps): ReactElement {
    const { onNodeClick, onReparent } = props;
    const svgRef = useRef<SVGSVGElement>(null);
    const contentRef = useRef<SVGGElement>(null);
    const canvasRef = useRef<HTMLDivElement>(null);
    const tooltipRef = useRef<HTMLDivElement>(null);
    const tooltipMarkerRef = useRef<SVGGElement | null>(null);
    const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
    const zoomStepRef = useRef(0);
    const lastTransformRef = useRef(d3.zoomIdentity);
    const [zoomStep, setZoomStep] = useState(0);
    const [hasPanned, setHasPanned] = useState(false);
    // Ids of nodes whose children are hidden. Replaced (not mutated) so React sees changes.
    const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

    const recordMap = useMemo(() => new Map(props.records.map(r => [r.id, r])), [props.records]);
    const expandedTree = useMemo(() => buildTree(props.records, new Set()), [props.records]);
    const parentIds = useMemo(() => {
        const result = new Set<string>();
        if (!expandedTree) {
            return result;
        }
        const nodes = [expandedTree];
        while (nodes.length > 0) {
            const node = nodes.pop()!;
            if (node.hasChildren && (props.showTopParent || node !== expandedTree)) {
                result.add(node.id);
            }
            if (node.children) {
                nodes.push(...node.children);
            }
        }
        return result;
    }, [expandedTree, props.showTopParent]);
    const visibleCollapsed = useMemo(() => {
        if (props.showTopParent || !expandedTree || !collapsed.has(expandedTree.id)) {
            return collapsed;
        }
        const next = new Set(collapsed);
        next.delete(expandedTree.id);
        return next;
    }, [collapsed, expandedTree, props.showTopParent]);

    function hideUnsavedTooltip(marker?: SVGGElement): void {
        if (marker && tooltipMarkerRef.current !== marker) {
            return;
        }
        tooltipMarkerRef.current = null;
        if (tooltipRef.current) {
            tooltipRef.current.style.visibility = "hidden";
            tooltipRef.current.setAttribute("aria-hidden", "true");
        }
    }

    const viewportWidth = useCallback((): number => {
        return svgRef.current?.clientWidth || props.viewerWidth;
    }, [props.viewerWidth]);

    useEffect(() => {
        const svg = d3.select<SVGSVGElement, unknown>(svgRef.current!);
        const content = d3.select<SVGGElement, unknown>(contentRef.current!);
        const zoom = d3
            .zoom<SVGSVGElement, unknown>()
            .extent(() => [[0, 0], [viewportWidth(), props.viewerHeight]])
            .scaleExtent([1, MAX_ZOOM])
            .filter(event => !event.ctrlKey && !event.button && (event.type !== "touchstart" || event.touches.length === 1))
            .on("zoom", event => {
                hideUnsavedTooltip();
                if ((event.sourceEvent?.type === "mousemove" || event.sourceEvent?.type === "touchmove") &&
                    (event.transform.x !== lastTransformRef.current.x || event.transform.y !== lastTransformRef.current.y)) {
                    setHasPanned(true);
                }
                lastTransformRef.current = event.transform;
                content.attr("transform", event.transform.toString());
            });
        zoomRef.current = zoom;
        if (props.zoomEnabled) {
            svg.call(zoom).on("wheel.zoom", null).on("dblclick.zoom", null);
        } else {
            svg.on(".zoom", null);
        }
        return () => {
            svg.on(".zoom", null);
        };
    }, [props.zoomEnabled, props.viewerHeight, viewportWidth]);

    useEffect(() => {
        const contentNode = contentRef.current!;
        const content = d3.select<SVGGElement, unknown>(contentNode);
        const linksLayer = content.selectAll<SVGGElement, number>("g.links").data([0]).join("g").attr("class", "links");
        const nodesLayer = content.selectAll<SVGGElement, number>("g.nodes").data([0]).join("g").attr("class", "nodes");
        const dragLayer = content.selectAll<SVGGElement, number>("g.drag").data([0]).join("g").attr("class", "drag");

        const root = buildTree(props.records, visibleCollapsed);
        if (!root) {
            hideUnsavedTooltip();
            linksLayer.selectAll("*").remove();
            nodesLayer.selectAll("*").remove();
            return;
        }

        const hierarchy = d3.hierarchy<TreeNode>(root, d => d.children);
        const hiddenDepth = props.showTopParent ? 0 : 1;
        const verticalTree = props.verticalDirection && !props.verticalTreeView;

        // Compute raw positions for the visible nodes.
        let items: Item[];
        if (props.verticalTreeView) {
            const rows: d3.HierarchyNode<TreeNode>[] = [];
            hierarchy.eachBefore(n => {
                rows.push(n);
            });
            items = rows
                .filter(n => n.depth >= hiddenDepth)
                .map((node, index) => ({
                    node,
                    x: (node.depth - hiddenDepth) * INDENT_WIDTH,
                    y: index * ROW_HEIGHT
                }));
        } else {
            const levelWidth = props.horizontalNodeDistance * 20;
            const laid = verticalTree
                ? d3.tree<TreeNode>().nodeSize([levelWidth, props.verticalNodeDistance])(hierarchy)
                : d3.tree<TreeNode>().nodeSize([props.verticalNodeDistance, levelWidth])(hierarchy);
            items = laid
                .descendants()
                .filter(n => n.depth >= hiddenDepth)
                .map(node => verticalTree
                    ? { node, x: node.x, y: node.y }
                    : { node, x: node.y, y: node.x });
        }

        if (items.length === 0) {
            hideUnsavedTooltip();
            linksLayer.selectAll("*").remove();
            nodesLayer.selectAll("*").remove();
            return;
        }

        // Shift so the top-left of the drawing sits at the margin.
        const minX = Math.min(...items.map(i => i.x));
        const minY = Math.min(...items.map(i => i.y));
        const topMargin = props.changedNodeIds.size > 0 ? Math.max(MARGIN, props.nodeRadius + 13) : MARGIN;
        items.forEach(i => {
            i.x = i.x - minX + MARGIN;
            i.y = i.y - minY + topMargin;
        });

        const byId = new Map(items.map(i => [i.node.data.id, i]));
        const links: Link[] = props.enableLinks
            ? items
                  .filter(i => i.node.parent && byId.has(i.node.parent.data.id))
                  .map(i => ({ source: byId.get(i.node.parent!.data.id)!, target: i }))
            : [];

        const linkPath = (s: Point, t: Point): string => {
            if (props.verticalTreeView) {
                return `M${s.x},${s.y}V${t.y}H${t.x}`;
            }
            if (verticalTree) {
                const midY = (s.y + t.y) / 2;
                return `M${s.x},${s.y}C${s.x},${midY} ${t.x},${midY} ${t.x},${t.y}`;
            }
            const midX = (s.x + t.x) / 2;
            return `M${s.x},${s.y}C${midX},${s.y} ${midX},${t.y} ${t.x},${t.y}`;
        };

        // Links
        const linkSel = linksLayer
            .selectAll<SVGPathElement, Link>("path")
            .data(links, d => d.target.node.data.id);
        const linkExit = linkSel.exit().interrupt();
        if (props.duration > 0) {
            linkExit.transition().duration(props.duration).style("opacity", 0).remove();
        } else {
            linkExit.remove();
        }
        const linkEnter = linkSel
            .enter()
            .append("path")
            .attr("fill", "none")
            .attr("d", d => linkPath(d.source, d.target))
            .style("opacity", props.duration > 0 ? 0 : 1);
        const linkAll = linkEnter
            .merge(linkSel)
            .interrupt()
            .attr("stroke", props.linkStrokeColor)
            .attr("stroke-width", 1.5);
        if (props.duration > 0) {
            linkAll.transition().duration(props.duration).style("opacity", 1).attr("d", d => linkPath(d.source, d.target));
        } else {
            linkAll.style("opacity", 1).attr("d", d => linkPath(d.source, d.target));
        }

        // Nodes
        const nodeSel = nodesLayer.selectAll<SVGGElement, Item>("g.d3tv-node").data(items, d => d.node.data.id);
        const nodeExit = nodeSel.exit().interrupt().style("pointer-events", "none");
        if (props.duration > 0) {
            nodeExit.transition().duration(props.duration).style("opacity", 0).remove();
        } else {
            nodeExit.remove();
        }
        const nodeEnter = nodeSel
            .enter()
            .append("g")
            .attr("class", "d3tv-node")
            .attr("transform", d => `translate(${d.x},${d.y})`)
            .style("opacity", props.duration > 0 ? 0 : 1);
        nodeEnter.append(props.nodeShapeRect ? "rect" : "circle").attr("class", "shape");
        nodeEnter.append("text").attr("class", "label").attr("dy", verticalTree ? null : ".35em");

        const nodeAll = nodeEnter.merge(nodeSel).interrupt().style("pointer-events", null);
        nodeAll.attr("class", d => `d3tv-node ${d.node.data.className ?? ""}`.trim());
        if (props.duration > 0) {
            nodeAll
                .transition()
                .duration(props.duration)
                .style("opacity", 1)
                .attrTween("transform", function (d) {
                    return d3.interpolateString(this.getAttribute("transform") ?? "", `translate(${d.x},${d.y})`);
                });
        } else {
            nodeAll
                .style("opacity", 1)
                .attr("transform", d => `translate(${d.x},${d.y})`);
        }

        const shapes = nodeAll.select<SVGElement>(".shape");
        if (props.nodeShapeRect) {
            const side = props.nodeRadius * 2;
            shapes
                .attr("width", side)
                .attr("height", side)
                .attr("x", -props.nodeRadius)
                .attr("y", -props.nodeRadius);
        } else {
            shapes.attr("r", props.nodeRadius);
        }
        shapes
            .attr("fill", d =>
                d.node.children
                    ? props.parentExpandedColor
                    : d.node.data.hasChildren
                      ? props.parentCollapsedColor
                      : props.childExpandedColor
            )
            .attr("stroke", props.nodeStrokeColor)
            .attr("stroke-width", props.nodeStrokeWidth)
            .style("cursor", "pointer");

        nodeAll
            .select<SVGTextElement>(".label")
            .attr("x", verticalTree ? 0 : props.nodeRadius + 5)
            .attr("y", verticalTree ? props.nodeRadius + 5 + props.fontSize : null)
            .attr("dy", verticalTree ? null : ".35em")
            .attr("text-anchor", verticalTree ? "middle" : null)
            .attr("font-size", `${props.fontSize}px`)
            .attr("fill", props.fontColor)
            .text(d => d.node.data.name);

        const markers = nodeAll
            .selectAll<SVGGElement, Item>("g.d3tv-unsaved-marker")
            .data(d => (props.changedNodeIds.has(d.node.data.id) ? [d] : []))
            .join(enter => {
                const marker = enter.append("g").attr("class", "d3tv-unsaved-marker").attr("role", "img").attr("tabindex", 0);
                marker.append("circle").attr("r", 6);
                marker.append("path").attr("d", "M0,-3 V1 M0,3 V3.1");
                return marker;
            })
            .attr("transform", `translate(0,${-props.nodeRadius - 7})`)
            .attr("aria-label", props.unsavedChangeText)
            .on("mouseenter.tooltip focus.tooltip", function () {
                const canvas = canvasRef.current;
                const tooltip = tooltipRef.current;
                if (!canvas || !tooltip) {
                    return;
                }
                const markerBounds = this.getBoundingClientRect();
                const canvasBounds = canvas.getBoundingClientRect();
                const left = markerBounds.left + markerBounds.width / 2 - canvasBounds.left - tooltip.offsetWidth / 2;
                tooltip.style.left = `${Math.max(0, Math.min(left, canvas.clientWidth - tooltip.offsetWidth))}px`;
                tooltip.style.top = `${markerBounds.top - canvasBounds.top - 6}px`;
                tooltip.style.visibility = "visible";
                tooltip.setAttribute("aria-hidden", "false");
                tooltipMarkerRef.current = this;
            })
            .on("mouseleave.tooltip", function () {
                if (document.activeElement !== this) {
                    hideUnsavedTooltip(this);
                }
            })
            .on("blur.tooltip", function () {
                if (!this.matches(":hover")) {
                    hideUnsavedTooltip(this);
                }
            });
        if (tooltipMarkerRef.current && !markers.nodes().includes(tooltipMarkerRef.current)) {
            hideUnsavedTooltip();
        }

        // Click: custom action, or toggle collapse/expand (and optionally centre the node).
        nodeAll.on("click", (_event, d) => {
            if (props.clickActionEnabled) {
                onNodeClick(d.node.data.id);
            } else if (d.node.data.hasChildren) {
                toggleCollapsed(d.node.data.id);
            }
            if (props.centralizeOnClick) {
                centerOn(d);
            }
        });

        if (props.dragDropEditable) {
            nodeAll.call(createNodeDrag({
                items,
                recordMap,
                contentNode,
                nodeRadius: props.nodeRadius,
                linkPath,
                createPath: () => dragLayer.append("path")
                    .attr("fill", "none")
                    .attr("stroke", props.ghostNodeColor)
                    .attr("stroke-dasharray", "4 3")
                    .node(),
                highlight: target => shapes.attr("stroke", d => d === target ? props.ghostNodeColor : props.nodeStrokeColor),
                hideTooltip: hideUnsavedTooltip,
                onReparent
            }));
        } else {
            nodeAll.on(".drag", null);
        }

        function toggleCollapsed(id: string): void {
            setCollapsed(prev => {
                const next = new Set(prev);
                if (next.has(id)) {
                    next.delete(id);
                } else {
                    next.add(id);
                }
                return next;
            });
        }

        function centerOn(d: Item): void {
            const svgNode = svgRef.current!;
            const k = d3.zoomTransform(svgNode).k;
            const target = d3.zoomIdentity
                .translate(viewportWidth() / 2 - k * d.x, props.viewerHeight / 2 - k * d.y)
                .scale(k);
            if (props.zoomEnabled && zoomRef.current) {
                d3.select<SVGSVGElement, unknown>(svgNode)
                    .transition()
                    .duration(props.duration)
                    .call(zoomRef.current.transform, target);
            } else {
                content.transition().duration(props.duration).attr("transform", target.toString());
            }
        }
    }, [
        props.records, visibleCollapsed, recordMap, props.showTopParent, props.verticalTreeView, props.verticalDirection,
        props.horizontalNodeDistance, props.verticalNodeDistance, props.changedNodeIds, props.nodeRadius,
        props.enableLinks, props.duration, props.linkStrokeColor, props.nodeShapeRect, props.parentExpandedColor,
        props.parentCollapsedColor, props.childExpandedColor, props.nodeStrokeColor, props.nodeStrokeWidth,
        props.fontSize, props.fontColor, props.unsavedChangeText, props.clickActionEnabled, onNodeClick,
        props.centralizeOnClick, props.dragDropEditable, props.ghostNodeColor, onReparent,
        viewportWidth, props.viewerHeight, props.zoomEnabled
    ]);

    const collapseAll = (): void => setCollapsed(new Set(parentIds));
    const expandAll = (): void => setCollapsed(new Set());
    const changeZoom = (change: number): void => {
        const nextStep = Math.max(0, Math.min(MAX_ZOOM_STEPS, zoomStepRef.current + change));
        if (nextStep === zoomStepRef.current || !svgRef.current || !zoomRef.current) {
            return;
        }
        zoomStepRef.current = nextStep;
        setZoomStep(nextStep);
        d3.select(svgRef.current)
            .interrupt()
            .call(zoomRef.current.scaleTo, Math.min(MAX_ZOOM, ZOOM_FACTOR ** nextStep), [
                viewportWidth() / 2,
                props.viewerHeight / 2
            ]);
    };
    const recenter = (): void => {
        if (!svgRef.current || !zoomRef.current) {
            return;
        }
        const svg = d3.select(svgRef.current).interrupt();
        const scale = d3.zoomTransform(svgRef.current).k;
        const transform = d3.zoomIdentity
            .translate((1 - scale) * viewportWidth() / 2, (1 - scale) * props.viewerHeight / 2)
            .scale(scale);
        svg.call(zoomRef.current.transform, transform);
        setHasPanned(false);
    };

    return (
        <div className="d3tv-container" style={{ background: props.backgroundColor }}>
            <div className="d3tv-viewer" style={{ width: props.viewerWidth, outlineColor: props.fontColor }}>
                {props.errors?.map(error => (
                    <div key={error} className="alert alert-danger d3tv-error" role="alert">
                        {error}
                    </div>
                ))}
                {props.warning && (
                    <div className="alert alert-warning d3tv-warning" role="alert">
                        {props.warning}
                    </div>
                )}
                <div className="d3tv-canvas" ref={canvasRef}>
                    <svg
                        ref={svgRef}
                        className="d3tv-svg"
                        width={props.viewerWidth}
                        height={props.viewerHeight}
                    >
                        <g ref={contentRef} />
                    </svg>
                    <TreeControls props={props} parentIds={parentIds} collapsed={collapsed}
                        zoomStep={zoomStep} maxZoomSteps={MAX_ZOOM_STEPS} hasPanned={hasPanned}
                        collapseAll={collapseAll} expandAll={expandAll} changeZoom={changeZoom} recenter={recenter} />
                    <div className="d3tv-tooltip" ref={tooltipRef} role="tooltip" aria-hidden="true">
                        {props.unsavedChangeText}
                    </div>
                </div>
            </div>
        </div>
    );
}
