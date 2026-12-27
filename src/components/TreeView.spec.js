import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as d3 from "d3";
import { TreeView } from "./TreeView";

jest.mock("d3", () => {
    const path = require("path");
    return jest.requireActual(path.join(path.dirname(path.dirname(require.resolve("d3"))), "dist", "d3.min.js"));
});

describe("zoom controls", () => {
    const props = {
        records: [],
        changedNodeIds: new Set(),
        zoomEnabled: true,
        zoomPosition: "topLeft",
        viewerWidth: 200,
        viewerHeight: 200
    };

    it("uses the configured text color for the viewer outline", () => {
        const { container, rerender } = render(createElement(TreeView, { ...props, fontColor: "#063c2a" }));
        const viewer = container.querySelector(".d3tv-viewer");
        expect(viewer).toHaveStyle({ outlineColor: "#063c2a" });
        rerender(createElement(TreeView, { ...props, fontColor: "#123456" }));
        expect(viewer).toHaveStyle({ outlineColor: "#123456" });
    });

    it("zooms in steps and returns to the original scale", () => {
        const { container } = render(createElement(TreeView, props));
        const svg = container.querySelector("svg.d3tv-svg");
        const zoomIn = screen.getByRole("button", { name: "Zoom in" });
        expect(zoomIn.closest(".d3tv-corner-topLeft")).not.toBeNull();
        expect(screen.queryByRole("button", { name: /^Zoom out/ })).toBeNull();
        expect(d3.zoomTransform(svg).k).toBe(1);

        for (let step = 1; step <= 5; step++) {
            fireEvent.click(zoomIn);
            expect(screen.getByRole("button", { name: `Zoom out (${step})` }).closest(".d3tv-zoom-controls"))
                .toBe(zoomIn.closest(".d3tv-zoom-controls"));
            expect(d3.zoomTransform(svg).k).toBeCloseTo(Math.min(3, 1.25 ** step));
        }
        expect(zoomIn).toBeDisabled();
        for (let step = 5; step > 0; step--) {
            fireEvent.click(screen.getByRole("button", { name: `Zoom out (${step})` }));
            expect(d3.zoomTransform(svg).k).toBeCloseTo(1.25 ** (step - 1));
        }
        expect(screen.queryByRole("button", { name: /^Zoom out/ })).toBeNull();
        expect(zoomIn).toBeEnabled();
    });

    it.each(["topLeft", "topRight", "bottomLeft", "bottomRight"])("places both zoom buttons in %s", corner => {
        render(createElement(TreeView, { ...props, zoomPosition: corner }));
        const zoomIn = screen.getByRole("button", { name: "Zoom in" });
        fireEvent.click(zoomIn);
        const zoomOut = screen.getByRole("button", { name: "Zoom out (1)" });
        expect(zoomOut).toHaveClass("d3tv-dark-button");
        expect(zoomIn).not.toHaveClass("d3tv-dark-button");
        expect(zoomIn.closest(`.d3tv-corner-${corner}`)).not.toBeNull();
        expect(zoomOut.closest(".d3tv-zoom-controls")).toBe(zoomIn.closest(".d3tv-zoom-controls"));
    });

    it.each(["topLeft", "topRight", "bottomLeft", "bottomRight"])(
        "places collapse and expand above zoom when they share %s",
        corner => {
            const { container } = render(createElement(TreeView, {
                ...props,
                records: [
                    { id: "root", name: "Root" },
                    { id: "child", name: "Child", className: "child", parentId: "root" },
                    { id: "leaf", name: "Leaf", parentId: "child" }
                ],
                showTopParent: true,
                verticalTreeView: true,
                nodeRadius: 5,
                duration: 0,
                zoomPosition: corner,
                collapseExpandAllEnabled: true,
                collapseAllPosition: corner,
                expandAllPosition: corner
            }));
            fireEvent.click(container.querySelector(".d3tv-node.child"));
            fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
            const elements = Array.from(container.querySelector(`.d3tv-corner-${corner}`).children);
            expect(elements).toEqual([
                screen.getByRole("group", { name: "Collapse and expand controls" }),
                screen.getByRole("group", { name: "Zoom controls" })
            ]);
            expect(Array.from(elements[0].children)).toEqual([
                screen.getByRole("button", { name: "Collapse all" }),
                screen.getByRole("button", { name: "Expand all" })
            ]);
            expect(Array.from(elements[1].children)).toEqual([
                screen.getByRole("button", { name: "Zoom in" }),
                screen.getByRole("button", { name: "Zoom out (1)" })
            ]);
        }
    );

    it("keeps panning but ignores wheel and double-click zooming", async () => {
        const { container } = render(createElement(TreeView, props));
        const svg = container.querySelector("svg.d3tv-svg");
        fireEvent.wheel(svg, { deltaY: -100 });
        fireEvent.doubleClick(svg, { view: window, clientX: 40, clientY: 40 });
        expect(d3.zoomTransform(svg).k).toBe(1);
        expect(screen.queryByRole("button", { name: /^Zoom out/ })).toBeNull();

        fireEvent.mouseDown(svg, { view: window, button: 0, clientX: 40, clientY: 40 });
        fireEvent.mouseMove(window, { view: window, buttons: 1, clientX: 60, clientY: 70 });
        fireEvent.mouseUp(window, { view: window, button: 0, clientX: 60, clientY: 70 });
        expect(d3.zoomTransform(svg).x).toBe(20);
        expect(d3.zoomTransform(svg).y).toBe(30);
        expect(d3.zoomTransform(svg).k).toBe(1);
        await new Promise(resolve => setTimeout(resolve, 0));
    });

    it("recenter appears after panning and restores the initial position without changing zoom", async () => {
        const { container, rerender } = render(createElement(TreeView, {
            ...props,
            recenterEnabled: true,
            recenterPosition: "topLeft",
            recenterText: ""
        }));
        const svg = container.querySelector("svg.d3tv-svg");
        fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
        expect(screen.queryByRole("button", { name: "Recenter" })).toBeNull();

        fireEvent.mouseDown(svg, { view: window, button: 0, clientX: 40, clientY: 40 });
        fireEvent.mouseMove(window, { view: window, buttons: 1, clientX: 60, clientY: 70 });
        fireEvent.mouseUp(window, { view: window, button: 0, clientX: 60, clientY: 70 });
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(d3.zoomTransform(svg).x).toBeCloseTo(-5);
        expect(d3.zoomTransform(svg).y).toBeCloseTo(5);
        expect(screen.getByRole("button", { name: "Recenter" })).toHaveClass("d3tv-recenter-button");

        for (const corner of ["topLeft", "topRight", "bottomLeft", "bottomRight"]) {
            rerender(createElement(TreeView, {
                ...props,
                recenterEnabled: true,
                recenterPosition: corner,
                recenterText: ""
            }));
            expect(screen.getByRole("button", { name: "Recenter" }).closest(`.d3tv-corner-${corner}`)).not.toBeNull();
        }
        fireEvent.click(screen.getByRole("button", { name: "Recenter" }));
        expect(screen.queryByRole("button", { name: "Recenter" })).toBeNull();
        expect(d3.zoomTransform(svg).k).toBeCloseTo(1.25);
        expect(d3.zoomTransform(svg).x).toBeCloseTo(-25);
        expect(d3.zoomTransform(svg).y).toBeCloseTo(-25);
        expect(screen.getByRole("button", { name: "Zoom out (1)" })).toBeEnabled();
    });

    it("zooms and recenters around the visible width in a narrow viewer", async () => {
        const { container } = render(createElement(TreeView, {
            ...props,
            recenterEnabled: true,
            recenterPosition: "topLeft",
            recenterText: ""
        }));
        const svg = container.querySelector("svg.d3tv-svg");
        Object.defineProperty(svg, "clientWidth", { value: 100 });
        fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
        expect(d3.zoomTransform(svg).x).toBeCloseTo(-12.5);
        fireEvent.mouseDown(svg, { view: window, button: 0, clientX: 40, clientY: 40 });
        fireEvent.mouseMove(window, { view: window, buttons: 1, clientX: 60, clientY: 70 });
        fireEvent.mouseUp(window, { view: window, button: 0, clientX: 60, clientY: 70 });
        await new Promise(resolve => setTimeout(resolve, 0));
        fireEvent.click(screen.getByRole("button", { name: "Recenter" }));
        expect(d3.zoomTransform(svg).x).toBeCloseTo(-12.5);
        expect(d3.zoomTransform(svg).k).toBeCloseTo(1.25);
    });

    it("places drag-and-drop controls below zoom and recenter in the same corner", async () => {
        const { container } = render(createElement(TreeView, {
            ...props,
            zoomPosition: "topRight",
            recenterEnabled: true,
            recenterPosition: "topRight",
            dragDropEnabled: true,
            dragDropEditable: true,
            hasPendingChanges: true,
            canUndo: true,
            canRedo: true,
            undoCount: 1,
            redoCount: 1,
            undoButtonPosition: "topRight",
            redoButtonPosition: "topRight",
            saveButtonPosition: "topRight",
            saveText: "Save"
        }));
        const svg = container.querySelector("svg.d3tv-svg");
        fireEvent.mouseDown(svg, { view: window, button: 0, clientX: 40, clientY: 40 });
        fireEvent.mouseMove(window, { view: window, buttons: 1, clientX: 60, clientY: 70 });
        fireEvent.mouseUp(window, { view: window, button: 0, clientX: 60, clientY: 70 });
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(Array.from(container.querySelector(".d3tv-corner-topRight").children)).toEqual([
            screen.getByRole("group", { name: "Zoom controls" }),
            screen.getByRole("button", { name: "Recenter" }),
            screen.getByRole("group", { name: "Undo and redo controls" }),
            screen.getByRole("button", { name: "Save" })
        ]);
    });

    it("keeps recenter optional and hides it while zoom is disabled", async () => {
        const { container, rerender } = render(createElement(TreeView, props));
        const svg = container.querySelector("svg.d3tv-svg");
        fireEvent.mouseDown(svg, { view: window, button: 0, clientX: 40, clientY: 40 });
        fireEvent.mouseMove(window, { view: window, buttons: 1, clientX: 60, clientY: 70 });
        fireEvent.mouseUp(window, { view: window, button: 0, clientX: 60, clientY: 70 });
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(screen.queryByRole("button", { name: "Recenter" })).toBeNull();

        const enabledProps = { ...props, recenterEnabled: true, recenterPosition: "topLeft", recenterText: "Center" };
        rerender(createElement(TreeView, enabledProps));
        expect(screen.getByRole("button", { name: "Center" })).toHaveTextContent("Center");
        rerender(createElement(TreeView, { ...enabledProps, zoomEnabled: false }));
        expect(screen.queryByRole("button", { name: "Center" })).toBeNull();
        rerender(createElement(TreeView, enabledProps));
        expect(screen.getByRole("button", { name: "Center" })).toBeEnabled();
    });

    it("does not zoom with a two-finger gesture", () => {
        const descriptor = Object.getOwnPropertyDescriptor(navigator, "maxTouchPoints");
        Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: 2 });
        try {
            const { container } = render(createElement(TreeView, props));
            const svg = container.querySelector("svg.d3tv-svg");
            const touch = (identifier, clientX) => ({ identifier, clientX, clientY: 40, target: svg });
            const first = touch(1, 40);
            const second = touch(2, 60);
            const movedSecond = touch(2, 100);
            fireEvent.touchStart(svg, { touches: [first], changedTouches: [first] });
            fireEvent.touchStart(svg, { touches: [first, second], changedTouches: [second] });
            fireEvent.touchMove(svg, { touches: [first, movedSecond], changedTouches: [movedSecond] });
            fireEvent.touchEnd(svg, { touches: [], changedTouches: [first, movedSecond] });
            expect(d3.zoomTransform(svg).k).toBe(1);
            expect(screen.queryByRole("button", { name: /^Zoom out/ })).toBeNull();
        } finally {
            if (descriptor) {
                Object.defineProperty(navigator, "maxTouchPoints", descriptor);
            } else {
                delete navigator.maxTouchPoints;
            }
        }
    });

    it("hides controls while zoom is disabled and preserves the current step", () => {
        const { container, rerender } = render(createElement(TreeView, props));
        fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
        const svg = container.querySelector("svg.d3tv-svg");
        rerender(createElement(TreeView, { ...props, zoomEnabled: false }));
        expect(screen.queryByRole("button", { name: /^Zoom/ })).toBeNull();
        fireEvent.wheel(svg, { deltaY: -100 });
        expect(d3.zoomTransform(svg).k).toBeCloseTo(1.25);
        rerender(createElement(TreeView, props));
        expect(screen.getByRole("button", { name: "Zoom out (1)" })).toBeEnabled();
    });
});

describe("collapse and expand controls", () => {
    const props = {
        records: [
            { id: "root", name: "Root", className: "root" },
            { id: "child", name: "Child", className: "child", parentId: "root" },
            { id: "leaf", name: "Leaf", parentId: "child" }
        ],
        changedNodeIds: new Set(),
        showTopParent: true,
        verticalTreeView: true,
        nodeRadius: 5,
        duration: 0,
        collapseExpandAllEnabled: true,
        collapseAllPosition: "topLeft",
        expandAllPosition: "topLeft"
    };

    it("tracks all and individual node changes", () => {
        const { container } = render(createElement(TreeView, props));
        expect(screen.getByRole("button", { name: "Collapse all" })).toBeEnabled();
        expect(screen.queryByRole("button", { name: "Expand all" })).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
        expect(screen.queryByRole("button", { name: "Collapse all" })).toBeNull();
        expect(screen.getByRole("button", { name: "Expand all" })).toBeEnabled();

        fireEvent.click(container.querySelector(".d3tv-node.root"));
        expect(screen.getByRole("button", { name: "Collapse all" })).toBeEnabled();
        expect(screen.getByRole("button", { name: "Expand all" })).toBeEnabled();
        fireEvent.click(container.querySelector(".d3tv-node.root"));
        expect(screen.queryByRole("button", { name: "Collapse all" })).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
        expect(screen.queryByRole("button", { name: "Expand all" })).toBeNull();
        fireEvent.click(container.querySelector(".d3tv-node.child"));
        expect(screen.getByRole("button", { name: "Collapse all" })).toBeEnabled();
        expect(screen.getByRole("button", { name: "Expand all" })).toBeEnabled();
    });

    it("ignores stale collapsed ids and hides both controls without parents", () => {
        const { rerender } = render(createElement(TreeView, props));
        fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
        rerender(createElement(TreeView, { ...props, records: [{ id: "root", name: "Root" }] }));
        expect(screen.queryByRole("button", { name: "Collapse all" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Expand all" })).toBeNull();
        rerender(createElement(TreeView, { ...props, records: [
            { id: "new-root", name: "Root" },
            { id: "new-leaf", name: "Leaf", parentId: "new-root" }
        ] }));
        expect(screen.getByRole("button", { name: "Collapse all" })).toBeEnabled();
        expect(screen.queryByRole("button", { name: "Expand all" })).toBeNull();
    });

    it("keeps top-level nodes visible when the root is hidden", () => {
        const { container, rerender } = render(createElement(TreeView, props));
        fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
        rerender(createElement(TreeView, { ...props, showTopParent: false }));
        expect(container.querySelector(".d3tv-node.child")).not.toBeNull();
        expect(container.querySelectorAll(".d3tv-node")).toHaveLength(1);
        expect(screen.queryByRole("button", { name: "Collapse all" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
        expect(container.querySelectorAll(".d3tv-node")).toHaveLength(2);
        fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
        expect(container.querySelector(".d3tv-node.child")).not.toBeNull();
        expect(container.querySelectorAll(".d3tv-node")).toHaveLength(1);
    });
});

describe("node colors", () => {
    it("does not redraw the tree when only an alert changes", () => {
        const props = {
            records: [{ id: "root", name: "Root" }],
            changedNodeIds: new Set(),
            showTopParent: true,
            verticalTreeView: true,
            nodeRadius: 5,
            duration: 0
        };
        const { container, rerender } = render(createElement(TreeView, props));
        const observer = new MutationObserver(() => {});
        observer.observe(container.querySelector(".d3tv-svg"), { subtree: true, attributes: true, childList: true });

        rerender(createElement(TreeView, { ...props, warning: "No tree objects could be loaded." }));
        expect(observer.takeRecords()).toHaveLength(0);
        observer.disconnect();
    });

    it.each([false, true])("applies configured colors without matching legacy node styles (rectangles: %s)", nodeShapeRect => {
        const props = {
            records: [
                { id: "parent", name: "Parent", className: "custom-parent" },
                { id: "child", name: "Child", parentId: "parent" }
            ],
            showTopParent: true,
            verticalTreeView: true,
            nodeShapeRect,
            nodeRadius: 5,
            parentExpandedColor: "#123456",
            parentCollapsedColor: "#654321",
            childExpandedColor: "#abcdef",
            nodeStrokeColor: "#112233",
            nodeStrokeWidth: "2px",
            duration: 0,
            changedNodeIds: new Set()
        };
        const { container, rerender } = render(createElement(TreeView, props));
        const parent = container.querySelector("g.d3tv-node.custom-parent");
        const shape = parent.querySelector(".shape");
        expect(shape).toHaveAttribute("fill", "#123456");
        expect(shape.matches(".node circle")).toBe(false);
        expect(container.querySelectorAll("g.d3tv-node")).toHaveLength(2);
        expect(container.querySelectorAll(".shape")[1]).toHaveAttribute("fill", "#abcdef");

        fireEvent.click(parent);
        expect(parent.querySelector(".shape")).toHaveAttribute("fill", "#654321");
        expect(container.querySelectorAll("g.d3tv-node")).toHaveLength(1);

        rerender(createElement(TreeView, { ...props, parentCollapsedColor: "#987654" }));
        expect(parent.querySelector(".shape")).toHaveAttribute("fill", "#987654");
        fireEvent.click(parent);
        expect(parent.querySelector(".shape")).toHaveAttribute("fill", "#123456");
        expect(container.querySelectorAll("g.d3tv-node")).toHaveLength(2);
    });
});

describe("expand and collapse animation", () => {
    it("animates nodes and links for the configured duration and handles interrupted transitions", async () => {
        const props = {
            records: [
                { id: "parent", name: "Parent", className: "custom-parent" },
                { id: "child", name: "Child", parentId: "parent" }
            ],
            showTopParent: true,
            verticalTreeView: true,
            enableLinks: true,
            nodeRadius: 5,
            duration: 500,
            changedNodeIds: new Set()
        };
        const { container } = render(createElement(TreeView, props));
        const parent = container.querySelector("g.custom-parent");
        const child = container.querySelectorAll("g.d3tv-node")[1];
        const link = container.querySelector("g.links path");

        expect(child.style.opacity).toBe("0");
        expect(link.style.opacity).toBe("0");
        await waitFor(() => {
            expect(child.style.opacity).toBe("1");
            expect(link.style.opacity).toBe("1");
        }, { timeout: 2500 });

        fireEvent.click(parent);
        expect(child.isConnected).toBe(true);
        expect(link.isConnected).toBe(true);
        expect(child.style.pointerEvents).toBe("none");
        await new Promise(resolve => setTimeout(resolve, 120));
        expect(child.isConnected).toBe(true);
        expect(link.isConnected).toBe(true);
        expect(Number(child.style.opacity)).toBeGreaterThan(0);
        expect(Number(child.style.opacity)).toBeLessThan(1);
        expect(Number(link.style.opacity)).toBeGreaterThan(0);
        expect(Number(link.style.opacity)).toBeLessThan(1);

        fireEvent.click(parent);
        expect(child.isConnected).toBe(true);
        expect(child.style.pointerEvents).toBe("");
        await waitFor(() => {
            expect(child.style.opacity).toBe("1");
            expect(link.style.opacity).toBe("1");
        }, { timeout: 2500 });
        expect(container.querySelectorAll("g.d3tv-node")).toHaveLength(2);
        expect(container.querySelectorAll("g.links path")).toHaveLength(1);

        fireEvent.click(parent);
        expect(child.isConnected).toBe(true);
        await waitFor(() => {
            expect(child.isConnected).toBe(false);
            expect(link.isConnected).toBe(false);
        }, { timeout: 2500 });
    });
});

describe("unsaved change indicators", () => {
    it("marks only changed visible nodes with an accessible tooltip", () => {
        const props = {
            records: [
                { id: "parent", name: "Parent", className: "parent" },
                { id: "child", name: "Child", className: "child", parentId: "parent" }
            ],
            showTopParent: true,
            verticalTreeView: true,
            nodeRadius: 5,
            duration: 0,
            hasPendingChanges: false,
            changedNodeIds: new Set(),
            unsavedChangeText: "Unsaved change"
        };
        const { container, rerender } = render(createElement(TreeView, props));
        expect(container.querySelector(".d3tv-legend")).toBeNull();
        expect(container.querySelector(".d3tv-node .d3tv-unsaved-marker")).toBeNull();

        const changedProps = { ...props, hasPendingChanges: true, changedNodeIds: new Set(["child"]) };
        rerender(createElement(TreeView, changedProps));
        expect(container.querySelector(".d3tv-legend")).toBeNull();
        expect(container.querySelector(".parent .d3tv-unsaved-marker")).toBeNull();
        const marker = container.querySelector(".child .d3tv-unsaved-marker");
        const tooltip = container.querySelector(".d3tv-tooltip");
        const canvas = container.querySelector(".d3tv-canvas");
        jest.spyOn(canvas, "getBoundingClientRect").mockReturnValue({ left: 100, top: 100 });
        const markerBounds = jest.spyOn(marker, "getBoundingClientRect")
            .mockReturnValue({ left: 110, top: 140, width: 12 });
        Object.defineProperty(canvas, "clientWidth", { value: 100 });
        Object.defineProperty(tooltip, "offsetWidth", { value: 50 });
        expect(marker).toHaveAttribute("aria-label", "Unsaved change");
        expect(marker).toHaveAttribute("tabindex", "0");
        expect(marker.querySelector("title")).toBeNull();
        expect(tooltip).toHaveAttribute("aria-hidden", "true");
        fireEvent.mouseEnter(marker);
        expect(tooltip).toHaveTextContent("Unsaved change");
        expect(tooltip).toHaveAttribute("aria-hidden", "false");
        expect(tooltip).toHaveStyle({ visibility: "visible", left: "0px", top: "34px" });
        fireEvent.mouseLeave(marker);
        expect(tooltip).toHaveAttribute("aria-hidden", "true");

        markerBounds.mockReturnValue({ left: 190, top: 140, width: 12 });
        fireEvent.mouseEnter(marker);
        expect(tooltip).toHaveStyle({ left: "50px", top: "34px" });
        fireEvent.mouseLeave(marker);

        rerender(createElement(TreeView, { ...changedProps, unsavedChangeText: "Niet opgeslagen" }));
        expect(container.querySelector(".child .d3tv-unsaved-marker")).toHaveAttribute("aria-label", "Niet opgeslagen");
        fireEvent.focus(marker);
        expect(tooltip).toHaveTextContent("Niet opgeslagen");
        expect(tooltip).toHaveAttribute("aria-hidden", "false");

        fireEvent.click(container.querySelector(".parent"));
        expect(container.querySelector(".child")).toBeNull();
        expect(tooltip).toHaveAttribute("aria-hidden", "true");
        fireEvent.click(container.querySelector(".parent"));
        expect(container.querySelector(".child .d3tv-unsaved-marker")).not.toBeNull();

        rerender(createElement(TreeView, props));
        expect(container.querySelector(".d3tv-legend")).toBeNull();
        expect(container.querySelector(".child .d3tv-unsaved-marker")).toBeNull();
    });
});

describe("save button", () => {
    it("removes existing drag handlers while editing is disabled", () => {
        const props = {
            records: [{ id: "node", name: "Node" }],
            showTopParent: true,
            verticalTreeView: true,
            nodeRadius: 5,
            duration: 0,
            changedNodeIds: new Set(),
            dragDropEnabled: true,
            dragDropEditable: true
        };
        const { container, rerender } = render(createElement(TreeView, props));
        const node = container.querySelector("g.d3tv-node");
        expect(d3.select(node).on("mousedown.drag")).toBeDefined();
        rerender(createElement(TreeView, { ...props, dragDropEditable: false }));
        expect(d3.select(node).on("mousedown.drag")).toBeUndefined();
        rerender(createElement(TreeView, props));
        expect(d3.select(node).on("mousedown.drag")).toBeDefined();
    });

    describe("control positions and icons", () => {
        const props = {
            records: [
                { id: "root", name: "Root" },
                { id: "child", name: "Child", className: "child", parentId: "root" },
                { id: "leaf", name: "Leaf", parentId: "child" }
            ],
            changedNodeIds: new Set(),
            showTopParent: true,
            verticalTreeView: true,
            nodeRadius: 5,
            duration: 0,
            dragDropEnabled: true,
            dragDropEditable: true,
            collapseExpandAllEnabled: true,
            hasPendingChanges: true,
            canUndo: true,
            canRedo: true,
            undoCount: 2,
            redoCount: 1,
            undoText: "",
            redoText: "",
            saveText: "Save",
            collapseAllText: "",
            expandAllText: "",
            undoButtonPosition: "topRight",
            redoButtonPosition: "topRight",
            saveButtonPosition: "bottomRight",
            collapseAllPosition: "topLeft",
            expandAllPosition: "topLeft",
            unsavedChangeText: "Unsaved change"
        };

        function renderControls(overrides = {}) {
            const { container } = render(createElement(TreeView, { ...props, ...overrides }));
            fireEvent.click(container.querySelector(".d3tv-node.child"));
            return container;
        }

        it("shows accessible icons and counts without default visible undo or redo text", () => {
            const container = renderControls();
            const undo = container.querySelector('button[aria-label="Undo (2)"]');
            const redo = container.querySelector('button[aria-label="Redo (1)"]');
            const collapse = container.querySelector('button[aria-label="Collapse all"]');
            const expand = container.querySelector('button[aria-label="Expand all"]');
            const save = container.querySelector("button:not([aria-label])");
            expect(undo).toHaveTextContent("(2)");
            expect(undo).toHaveClass("d3tv-dark-button");
            expect(redo).not.toHaveClass("d3tv-dark-button");
            expect(undo.textContent).toBe("(2)");
            expect(redo.textContent).toBe("(1)");
            expect(undo).toBeEnabled();
            expect(redo).toBeEnabled();
            expect(save).toHaveTextContent("Save");
            expect(save).toHaveClass("d3tv-save-button");
            for (const button of [undo, redo, collapse, expand, save]) {
                expect(button.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
            }
        });

        it("gives the icon-only save button an accessible name", () => {
            const container = renderControls({ saveText: "" });
            expect(container.querySelector('button[aria-label="Save"]')).toHaveClass("d3tv-icon-only");
        });

        it.each(["topLeft", "topRight", "bottomLeft", "bottomRight"])(
            "groups undo and redo in %s",
            corner => {
                const container = renderControls({ undoButtonPosition: corner, redoButtonPosition: corner });
                const undo = container.querySelector('button[aria-label="Undo (2)"]');
                const redo = container.querySelector('button[aria-label="Redo (1)"]');
                const group = undo.closest(".d3tv-history-controls");
                expect(group.closest(`.d3tv-corner-${corner}`)).not.toBeNull();
                expect(redo.parentElement).toBe(group);
                expect(Array.from(group.children)).toEqual([undo, redo]);
            }
        );

        it("keeps undo and redo separate when their positions differ", () => {
            const container = renderControls({ undoButtonPosition: "topLeft", redoButtonPosition: "bottomRight" });
            const undo = container.querySelector('button[aria-label="Undo (2)"]');
            const redo = container.querySelector('button[aria-label="Redo (1)"]');
            expect(undo.closest(".d3tv-corner-topLeft")).not.toBeNull();
            expect(redo.closest(".d3tv-corner-bottomRight")).not.toBeNull();
            expect(undo.parentElement).not.toBe(redo.parentElement);
        });

        it("keeps collapse and expand separate when their positions differ", () => {
            const container = renderControls({ collapseAllPosition: "topLeft", expandAllPosition: "bottomRight" });
            const collapse = container.querySelector('button[aria-label="Collapse all"]');
            const expand = container.querySelector('button[aria-label="Expand all"]');
            expect(collapse.closest(".d3tv-corner-topLeft")).not.toBeNull();
            expect(expand.closest(".d3tv-corner-bottomRight")).not.toBeNull();
            expect(collapse.parentElement).not.toBe(expand.parentElement);
        });

        it.each([
            ["undoButtonPosition", 'button[aria-label="Undo (2)"]'],
            ["redoButtonPosition", 'button[aria-label="Redo (1)"]'],
            ["collapseAllPosition", 'button[aria-label="Collapse all"]'],
            ["expandAllPosition", 'button[aria-label="Expand all"]'],
            ["saveButtonPosition", "button:not([aria-label])"]
        ])("places %s independently in each corner", (property, selector) => {
            for (const corner of ["topLeft", "topRight", "bottomLeft", "bottomRight"]) {
                const container = renderControls({ [property]: corner });
                expect(container.querySelector(selector).closest(`.d3tv-corner-${corner}`)).not.toBeNull();
            }
        });

        it("stacks controls in one corner", () => {
            const container = renderControls({
                collapseAllPosition: "topRight",
                expandAllPosition: "topRight",
                saveButtonPosition: "topRight"
            });
            const corner = container.querySelector(".d3tv-corner-topRight");
            expect(corner.querySelectorAll("button")).toHaveLength(5);
            expect(container.querySelectorAll(".d3tv-corner-topRight")).toHaveLength(1);
        });

        it.each([
            [0, 0, false, false],
            [1, 0, true, false],
            [0, 1, false, true],
            [1, 1, true, true]
        ])("shows undo (%i) and redo (%i) independently", (undoCount, redoCount, showUndo, showRedo) => {
            const container = renderControls({ undoCount, redoCount });
            expect(container.querySelector('button[aria-label^="Undo"]') !== null).toBe(showUndo);
            expect(container.querySelector('button[aria-label^="Redo"]') !== null).toBe(showRedo);
        });
    });

    it.each([false, true])("shows the save button only when there are pending changes (%s)", hasPendingChanges => {
        const html = renderToStaticMarkup(createElement(TreeView, {
            records: [],
            dragDropEnabled: true,
            dragDropEditable: true,
            hasPendingChanges,
            saveText: "Save",
            undoText: "Undo",
            redoText: "Redo",
            undoCount: 0,
            redoCount: 0,
            undoButtonPosition: "topRight",
            redoButtonPosition: "topRight",
            saveButtonPosition: "bottomRight"
        }));
        const container = document.createElement("div");
        container.innerHTML = html;
        const button = Array.from(container.querySelectorAll("button")).find(element => element.textContent === "Save");

        if (hasPendingChanges) {
            expect(button).toBeEnabled();
            expect(button).not.toHaveAttribute("aria-disabled");
        } else {
            expect(button).toBeUndefined();
        }
    });

    it("renders correctly enabled undo and redo buttons, including during saving", () => {
        const props = {
            records: [],
            dragDropEnabled: true,
            dragDropEditable: true,
            hasPendingChanges: true,
            canUndo: true,
            canRedo: true,
            undoCount: 2,
            redoCount: 1,
            saveText: "Save",
            undoText: "Undo",
            redoText: "Redo",
            undoButtonPosition: "topRight",
            redoButtonPosition: "topRight",
            saveButtonPosition: "bottomRight"
        };
        const container = document.createElement("div");
        container.innerHTML = renderToStaticMarkup(createElement(TreeView, props));
        const [undo, redo, save] = container.querySelectorAll("button");
        expect(undo).toBeEnabled();
        expect(undo).not.toHaveAttribute("aria-disabled");
        expect(undo).toHaveTextContent("Undo (2)");
        expect(undo).toHaveAttribute("aria-label", "Undo (2)");
        expect(redo).toBeEnabled();
        expect(redo).not.toHaveAttribute("aria-disabled");
        expect(redo).toHaveTextContent("Redo (1)");
        expect(save).toBeEnabled();

        container.innerHTML = renderToStaticMarkup(createElement(TreeView, {
            ...props,
            dragDropEditable: false,
            canUndo: false,
            canRedo: false
        }));
        const disabledButtons = container.querySelectorAll("button");
        expect(disabledButtons).toHaveLength(3);
        for (const button of disabledButtons) {
            expect(button).toBeDisabled();
            expect(button).toHaveAttribute("aria-disabled", "true");
        }
    });
});

describe("per-node CSS classes", () => {
    const records = [
        { id: "root", name: "Root", className: "parent-highlight" },
        { id: "child", name: "Child", className: "child-highlight extra", parentId: "root" },
        { id: "grandchild", name: "Grandchild", parentId: "child" },
        { id: "sibling", name: "Sibling", parentId: "root" }
    ];

    const nodeByLabel = (container, name) =>
        Array.from(container.querySelectorAll("g.d3tv-node"))
            .find(node => node.querySelector(".label")?.textContent === name);

    const props = {
        records,
        showTopParent: true,
        nodeRadius: 5,
        horizontalNodeDistance: 10,
        verticalNodeDistance: 20,
        duration: 0,
        changedNodeIds: new Set()
    };

    it.each([false, true])("applies only each node's own class in %s layout", verticalTreeView => {
        const { container } = render(createElement(TreeView, { ...props, verticalTreeView }));
        const root = nodeByLabel(container, "Root");
        const child = nodeByLabel(container, "Child");
        const grandchild = nodeByLabel(container, "Grandchild");
        const sibling = nodeByLabel(container, "Sibling");

        expect(root).toHaveClass("d3tv-node", "parent-highlight");
        expect(root).not.toHaveClass("child-highlight", "extra");
        expect(child).toHaveClass("d3tv-node", "child-highlight", "extra");
        expect(child).not.toHaveClass("parent-highlight");
        expect(grandchild).toHaveClass("d3tv-node");
        expect(grandchild).not.toHaveClass("parent-highlight", "child-highlight", "extra");
        expect(sibling).toHaveClass("d3tv-node");
        expect(sibling).not.toHaveClass("parent-highlight", "child-highlight", "extra");
    });

    it("updates each node's class when className changes", () => {
        const { container, rerender } = render(createElement(TreeView, { ...props, verticalTreeView: true }));
        expect(nodeByLabel(container, "Root")).toHaveClass("parent-highlight");
        expect(nodeByLabel(container, "Child")).toHaveClass("child-highlight", "extra");

        rerender(createElement(TreeView, {
            ...props,
            verticalTreeView: true,
            records: [
                { id: "root", name: "Root", className: "new-parent" },
                { id: "child", name: "Child", parentId: "root" },
                { id: "grandchild", name: "Grandchild", className: "grandchild-highlight", parentId: "child" },
                { id: "sibling", name: "Sibling", parentId: "root" }
            ]
        }));

        expect(nodeByLabel(container, "Root")).toHaveClass("d3tv-node", "new-parent");
        expect(nodeByLabel(container, "Root")).not.toHaveClass("parent-highlight", "child-highlight");
        expect(nodeByLabel(container, "Child")).toHaveClass("d3tv-node");
        expect(nodeByLabel(container, "Child")).not.toHaveClass("new-parent", "child-highlight", "extra");
        expect(nodeByLabel(container, "Grandchild")).toHaveClass("d3tv-node", "grandchild-highlight");
        expect(nodeByLabel(container, "Grandchild")).not.toHaveClass("new-parent");
    });

describe("vertical tree direction", () => {
    const records = [
        { id: "root", name: "Root" },
        { id: "first", name: "First", parentId: "root", order: 1 },
        { id: "second", name: "Second", parentId: "root", order: 2 }
    ];

    const props = {
        records,
        showTopParent: true,
        verticalTreeView: false,
        verticalDirection: true,
        enableLinks: true,
        nodeRadius: 5,
        fontSize: 10,
        horizontalNodeDistance: 10,
        verticalNodeDistance: 50,
        duration: 0,
        changedNodeIds: new Set()
    };

    const position = element => {
        const match = /translate\(([-\d.]+),([-\d.]+)\)/.exec(element.getAttribute("transform"));
        return { x: Number(match[1]), y: Number(match[2]) };
    };

    const nodeByLabel = (container, name) =>
        Array.from(container.querySelectorAll("g.d3tv-node"))
            .find(node => node.querySelector(".label")?.textContent === name);

    const parseLink = path => {
        const match = /^M([-\d.]+),([-\d.]+)C([-\d.]+),([-\d.]+) ([-\d.]+),([-\d.]+) ([-\d.]+),([-\d.]+)$/
            .exec(path.getAttribute("d"));
        expect(match).not.toBeNull();
        return match.slice(1).map(Number);
    };

    it("lays out levels from top to bottom with vertical links and centered labels", () => {
        const { container } = render(createElement(TreeView, props));
        const root = nodeByLabel(container, "Root");
        const first = nodeByLabel(container, "First");
        const second = nodeByLabel(container, "Second");
        const rootPos = position(root);
        const firstPos = position(first);
        const secondPos = position(second);

        expect(rootPos.y).toBeLessThan(firstPos.y);
        expect(firstPos.y).toBeCloseTo(secondPos.y);
        expect(firstPos.x).toBeLessThan(secondPos.x);
        expect(root.querySelector(".label")).toHaveAttribute("text-anchor", "middle");
        expect(root.querySelector(".label")).toHaveAttribute("x", "0");
        expect(root.querySelector(".label")).toHaveAttribute("y", "20");
        expect(root.querySelector(".label")).not.toHaveAttribute("dy");

        const paths = container.querySelectorAll("g.links path");
        expect(paths).toHaveLength(2);
        paths.forEach(path => {
            const [sx, sy, c1x, c1y, c2x, c2y, tx, ty] = parseLink(path);
            expect(c1x).toBeCloseTo(sx);
            expect(c2x).toBeCloseTo(tx);
            expect(c1y).toBeCloseTo((sy + ty) / 2);
            expect(c2y).toBeCloseTo((sy + ty) / 2);
        });
    });

    it("keeps horizontal layout and restores right-side labels when disabled", () => {
        const { container, rerender } = render(createElement(TreeView, props));
        rerender(createElement(TreeView, { ...props, verticalDirection: false }));
        const root = nodeByLabel(container, "Root");
        const first = nodeByLabel(container, "First");
        const second = nodeByLabel(container, "Second");

        expect(position(first).x).toBeGreaterThan(position(root).x);
        expect(position(first).y).toBeLessThan(position(second).y);
        expect(first.querySelector(".label")).toHaveAttribute("x", "10");
        expect(first.querySelector(".label")).toHaveAttribute("dy", ".35em");
        expect(first.querySelector(".label")).not.toHaveAttribute("text-anchor");
        expect(first.querySelector(".label")).not.toHaveAttribute("y");

        const [sx, sy, c1x, c1y, c2x, c2y, tx, ty] = parseLink(container.querySelector("g.links path"));
        expect(c1y).toBeCloseTo(sy);
        expect(c2y).toBeCloseTo(ty);
        expect(c1x).toBeCloseTo((sx + tx) / 2);
        expect(c2x).toBeCloseTo((sx + tx) / 2);
    });

    it("ignores vertical direction in the indented layout", () => {
        const { container } = render(createElement(TreeView, { ...props, verticalTreeView: true }));
        const root = nodeByLabel(container, "Root");
        const first = nodeByLabel(container, "First");
        expect(position(first).x).toBeGreaterThan(position(root).x);
        expect(first.querySelector(".label")).toHaveAttribute("x", "10");
        expect(container.querySelector("g.links path").getAttribute("d"))
            .toMatch(/^M[-\d.]+,[-\d.]+V[-\d.]+H[-\d.]+$/);
    });
});
});
