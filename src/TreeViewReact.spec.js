import { createElement, StrictMode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { TreeViewReact } from "./TreeViewReact";

jest.mock("./components/TreeView", () => {
    const React = require("react");
    return {
        TreeView: ({ onReparent, onSave, onUndo, onRedo, canUndo, canRedo, undoCount, redoCount, changedNodeIds, records, errors, verticalDirection }) =>
            React.createElement(
                "div",
                null,
                ...errors.map(error => React.createElement("div", {
                    key: error, className: "alert alert-danger", role: "alert"
                }, error)),
                React.createElement("button", { onClick: () => onReparent("child", "parent") }, "Move"),
                React.createElement("button", { onClick: () => onReparent("child", "original") }, "Restore"),
                React.createElement("button", { onClick: () => onReparent("child", "alternative") }, "Alternative"),
                React.createElement("button", { onClick: onSave }, "Save"),
                React.createElement("button", { onClick: onUndo, disabled: !canUndo }, "Undo"),
                React.createElement("button", { onClick: onRedo, disabled: !canRedo }, "Redo"),
                React.createElement("div", { "data-testid": "history-counts" }, `${undoCount},${redoCount}`),
                React.createElement("div", { "data-testid": "child-parent" }, records.find(r => r.id === "child")?.parentId),
                React.createElement("div", { "data-testid": "changed-nodes" }, Array.from(changedNodeIds).join(",")),
                React.createElement("div", { "data-testid": "vertical-direction" }, String(verticalDirection)),
                React.createElement("div", { "data-testid": "record-orders" }, records.map(r => `${r.id}:${r.order ?? ""}`).join(","))
            )
    };
});

function makeProps(changesAttribute) {
    const items = [{ id: "child" }, { id: "parent" }];
    return {
        class: "",
        dragDropEnabled: true,
        nodes: { status: "available", items },
        nameAttr: { get: item => ({ value: item.id }) },
        nodeKeyAttr: { get: item => ({ status: "available", value: item.id }) },
        parentReference: { get: () => ({ status: "available", value: undefined }) },
        changesAttribute,
        saveAction: { canExecute: true, isExecuting: false, execute: jest.fn() }
    };
}

describe("undo and redo", () => {
    it("waits for a loading root reference instead of treating it as empty", () => {
        const props = makeProps({ status: "available", value: "", readOnly: false, setValue: jest.fn() });
        props.nodes.items = [{ id: "root" }, { id: "child" }, { id: "parent" }];
        props.parentReference = {
            get: item => ({
                status: item.id === "root" ? "loading" : "available",
                value: item.id === "root" ? undefined : { id: "root" }
            })
        };
        render(createElement(TreeViewReact, props));
        fireEvent.click(screen.getByText("Move"));
        expect(screen.getByText("Undo")).toBeDisabled();
        expect(screen.getByTestId("changed-nodes")).toBeEmptyDOMElement();
    });

    it("reports unavailable non-root parent references and enables editing when they load", () => {
        const props = makeProps({ status: "available", value: "", readOnly: false, setValue: jest.fn() });
        props.nodes.items = [{ id: "root" }, { id: "child" }, { id: "parent" }];
        props.parentReference = {
            get: item => ({
                status: item.id === "child" ? "unavailable" : "available",
                value: item.id === "parent" ? { id: "root" } : undefined
            })
        };
        const { rerender } = render(createElement(TreeViewReact, props));
        expect(screen.getByRole("alert")).toHaveTextContent("parent reference could not be loaded");
        fireEvent.click(screen.getByText("Move"));
        expect(screen.getByText("Undo")).toBeDisabled();

        rerender(createElement(TreeViewReact, {
            ...props,
            parentReference: {
                get: item => ({
                    status: "available",
                    value: item.id === "root" ? undefined : { id: "root" }
                })
            }
        }));
        expect(screen.queryByRole("alert")).toBeNull();
        fireEvent.click(screen.getByText("Move"));
        expect(screen.getByText("Undo")).toBeEnabled();
    });

    it("reverses and reapplies moves, and discards redo after a new move", () => {
        const attribute = { status: "available", value: "", readOnly: false, setValue: jest.fn() };
        const props = makeProps(attribute);
        props.nodes.items.push({ id: "original" }, { id: "alternative" });
        props.parentReference = {
            get: item => ({
                status: "available",
                value: item.id === "child" ? { id: "original" } : undefined
            })
        };
        render(createElement(TreeViewReact, props));
        expect(screen.getByText("Undo")).toBeDisabled();
        expect(screen.getByText("Redo")).toBeDisabled();
        fireEvent.click(screen.getByText("Move"));
        fireEvent.click(screen.getByText("Alternative"));
        expect(screen.getByTestId("history-counts")).toHaveTextContent("2,0");
        expect(screen.getByTestId("child-parent")).toHaveTextContent("alternative");
        fireEvent.click(screen.getByText("Undo"));
        expect(screen.getByTestId("child-parent")).toHaveTextContent("parent");
        expect(screen.getByTestId("history-counts")).toHaveTextContent("1,1");
        expect(screen.getByTestId("changed-nodes")).toHaveTextContent("child");
        fireEvent.click(screen.getByText("Undo"));
        expect(screen.getByTestId("child-parent")).toHaveTextContent("original");
        expect(screen.getByTestId("history-counts")).toHaveTextContent("0,2");
        expect(screen.getByTestId("changed-nodes")).toBeEmptyDOMElement();
        expect(screen.getByText("Undo")).toBeDisabled();
        fireEvent.click(screen.getByText("Redo"));
        expect(screen.getByTestId("child-parent")).toHaveTextContent("parent");
        fireEvent.click(screen.getByText("Redo"));
        expect(screen.getByTestId("child-parent")).toHaveTextContent("alternative");
        fireEvent.click(screen.getByText("Undo"));
        fireEvent.click(screen.getByText("Restore"));
        expect(screen.getByTestId("child-parent")).toHaveTextContent("original");
        expect(screen.getByTestId("history-counts")).toHaveTextContent("2,0");
        expect(screen.getByText("Redo")).toBeDisabled();
        fireEvent.click(screen.getByText("Undo"));
        fireEvent.click(screen.getByText("Save"));
        expect(attribute.setValue).toHaveBeenCalledWith(JSON.stringify([{ nodeKey: "child", parentKey: "parent" }]));
    });

    it("keeps at most 50 moves", () => {
        const props = makeProps({ status: "available", value: "", readOnly: false, setValue: jest.fn() });
        props.parentReference = {
            get: item => ({
                status: "available",
                value: item.id === "child" ? { id: "original" } : undefined
            })
        };
        render(createElement(TreeViewReact, props));
        for (let i = 0; i < 51; i++) {
            fireEvent.click(screen.getByText(i % 2 === 0 ? "Move" : "Restore"));
        }
        for (let i = 0; i < 50; i++) {
            fireEvent.click(screen.getByText("Undo"));
        }
        expect(screen.getByText("Undo")).toBeDisabled();
        expect(screen.getByTestId("child-parent")).toHaveTextContent("parent");
        for (let i = 0; i < 50; i++) {
            fireEvent.click(screen.getByText("Redo"));
        }
        expect(screen.getByText("Redo")).toBeDisabled();
        expect(screen.getByTestId("child-parent")).toHaveTextContent("parent");
    });

    it("retains history after a failed save but clears it when the datasource changes", () => {
        const attribute = { status: "available", value: "", readOnly: true, setValue: jest.fn() };
        const props = makeProps(attribute);
        const { rerender } = render(createElement(TreeViewReact, props));
        fireEvent.click(screen.getByText("Move"));
        fireEvent.click(screen.getByText("Save"));
        expect(screen.getByRole("alert")).toHaveTextContent("editable changes JSON attribute");
        expect(screen.getByText("Undo")).toBeEnabled();
        fireEvent.click(screen.getByText("Undo"));
        expect(screen.getByText("Redo")).toBeEnabled();

        rerender(createElement(TreeViewReact, {
            ...props,
            parentReference: {
                get: item => ({
                    status: "available",
                    value: item.id === "child" ? { id: "parent" } : undefined
                })
            }
        }));
        expect(screen.getByText("Undo")).toBeDisabled();
        expect(screen.getByText("Redo")).toBeDisabled();
        expect(screen.getByTestId("child-parent")).toHaveTextContent("parent");
    });

    it("disables history while a save is pending and restores it if saving fails", () => {
        const attribute = { status: "available", value: "", readOnly: false, setValue: jest.fn() };
        const props = makeProps(attribute);
        const { rerender } = render(createElement(TreeViewReact, props));
        fireEvent.click(screen.getByText("Move"));
        fireEvent.click(screen.getByText("Save"));
        expect(screen.getByText("Undo")).toBeDisabled();
        fireEvent.click(screen.getByText("Alternative"));
        expect(screen.getByTestId("child-parent")).toHaveTextContent("parent");

        rerender(createElement(TreeViewReact, {
            ...props,
            changesAttribute: { ...attribute, readOnly: true }
        }));
        expect(screen.getByText("Undo")).toBeEnabled();
        fireEvent.click(screen.getByText("Undo"));
        expect(screen.getByTestId("changed-nodes")).toBeEmptyDOMElement();
    });

    it("preserves history through loading when the datasource returns unchanged", () => {
        const props = makeProps({ status: "available", value: "", readOnly: false, setValue: jest.fn() });
        const { rerender } = render(createElement(TreeViewReact, props));
        fireEvent.click(screen.getByText("Move"));
        rerender(createElement(TreeViewReact, { ...props, nodes: { status: "loading" } }));
        expect(screen.getByText("Undo")).toBeDisabled();
        rerender(createElement(TreeViewReact, { ...props, nodes: { ...props.nodes, items: [...props.nodes.items] } }));
        expect(screen.getByText("Undo")).toBeEnabled();
        fireEvent.click(screen.getByText("Undo"));
        expect(screen.getByTestId("changed-nodes")).toBeEmptyDOMElement();
    });
});

describe("saving changed nodes", () => {
    it("clears the indication when a node is moved back to its original parent", () => {
        const props = makeProps({ status: "available", value: "", readOnly: false, setValue: jest.fn() });
        props.parentReference = {
            get: item => ({
                status: "available",
                value: item.id === "child" ? { id: "original" } : undefined
            })
        };
        render(createElement(TreeViewReact, props));
        fireEvent.click(screen.getByText("Move"));
        expect(screen.getByTestId("changed-nodes")).toHaveTextContent("child");
        fireEvent.click(screen.getByText("Restore"));
        expect(screen.getByTestId("changed-nodes")).toBeEmptyDOMElement();
    });

    it("marks moved nodes until the datasource reflects the new parent", () => {
        const attribute = { status: "available", value: "", readOnly: false, setValue: jest.fn() };
        const props = makeProps(attribute);
        const { rerender } = render(createElement(TreeViewReact, props));
        expect(screen.getByTestId("changed-nodes")).toBeEmptyDOMElement();
        fireEvent.click(screen.getByText("Move"));
        expect(screen.getByTestId("changed-nodes")).toHaveTextContent("child");
        expect(screen.getByText("Undo")).toBeEnabled();

        rerender(createElement(TreeViewReact, {
            ...props,
            parentReference: {
                get: item => ({
                    status: "available",
                    value: item.id === "child" ? { id: "parent" } : undefined
                })
            }
        }));
        expect(screen.getByTestId("changed-nodes")).toBeEmptyDOMElement();
        expect(screen.getByText("Undo")).toBeDisabled();
        expect(screen.getByText("Redo")).toBeDisabled();
    });

    it("shows an inline error when a node key attribute has not been configured", () => {
        const attribute = { status: "available", value: "", readOnly: false, setValue: jest.fn() };
        const props = makeProps(attribute);
        props.nodeKeyAttr = undefined;
        render(createElement(TreeViewReact, props));
        fireEvent.click(screen.getByText("Move"));
        fireEvent.click(screen.getByText("Save"));

        expect(screen.getByRole("alert")).toHaveClass("alert", "alert-danger");
        expect(screen.getByRole("alert")).toHaveTextContent("Configure a node key attribute for saving to work.");
        expect(attribute.setValue).not.toHaveBeenCalled();
        expect(props.saveAction.execute).not.toHaveBeenCalled();
    });

    it("shows a loading message when the nodes are not available", () => {
        const attribute = { status: "available", value: "", readOnly: false, setValue: jest.fn() };
        const props = makeProps(attribute);
        props.nodes = { status: "loading" };
        render(createElement(TreeViewReact, props));
        fireEvent.click(screen.getByText("Save"));

        expect(screen.getByRole("alert")).toHaveTextContent("Wait for the nodes to load before saving.");
        expect(attribute.setValue).not.toHaveBeenCalled();
        expect(props.saveAction.execute).not.toHaveBeenCalled();
    });

    it("serializes a Long node key without losing precision", () => {
        const attribute = { status: "available", value: "", readOnly: false, setValue: jest.fn() };
        const props = makeProps(attribute);
        props.nodeKeyAttr = {
            get: item => ({
                status: "available",
                value: { toString: () => (item.id === "child" ? "9223372036854775807" : "42") }
            })
        };
        render(createElement(TreeViewReact, props));
        fireEvent.click(screen.getByText("Move"));
        fireEvent.click(screen.getByText("Save"));

        expect(attribute.setValue).toHaveBeenCalledWith(
            JSON.stringify([{ nodeKey: "9223372036854775807", parentKey: "42" }])
        );
    });

    it("waits for the JSON attribute to update before executing the action", () => {
        const attribute = { status: "available", value: "", readOnly: false, setValue: jest.fn() };
        const props = makeProps(attribute);
        const { rerender } = render(createElement(StrictMode, null, createElement(TreeViewReact, props)));
        fireEvent.click(screen.getByText("Move"));
        fireEvent.click(screen.getByText("Save"));

        const payload = JSON.stringify([{ nodeKey: "child", parentKey: "parent" }]);
        expect(attribute.setValue).toHaveBeenCalledWith(payload);
        expect(props.saveAction.execute).not.toHaveBeenCalled();

        rerender(createElement(StrictMode, null, createElement(TreeViewReact, {
            ...props,
            changesAttribute: { ...attribute, value: payload }
        })));
        expect(props.saveAction.execute).toHaveBeenCalledTimes(1);
        expect(props.saveAction.execute).toHaveBeenCalledWith();
    });

    it("reports a cancelled save when its target disappears before confirmation", () => {
        const attribute = { status: "available", value: "", readOnly: false, setValue: jest.fn() };
        const props = makeProps(attribute);
        const { rerender } = render(createElement(TreeViewReact, props));
        fireEvent.click(screen.getByText("Move"));
        fireEvent.click(screen.getByText("Save"));
        const payload = JSON.stringify([{ nodeKey: "child", parentKey: "parent" }]);

        rerender(createElement(TreeViewReact, {
            ...props,
            nodes: { status: "available", items: [props.nodes.items[0]] },
            changesAttribute: { ...attribute, value: payload }
        }));
        expect(props.saveAction.execute).not.toHaveBeenCalled();
        expect(screen.getByRole("alert")).toHaveTextContent("save was cancelled");
        expect(screen.getByTestId("changed-nodes")).toBeEmptyDOMElement();
    });

    it("does not execute the action when the JSON attribute is read-only", () => {
        const attribute = { status: "available", value: "", readOnly: true, setValue: jest.fn() };
        const props = makeProps(attribute);
        render(createElement(TreeViewReact, props));
        fireEvent.click(screen.getByText("Move"));
        fireEvent.click(screen.getByText("Save"));
        expect(screen.getByRole("alert")).toHaveClass("alert", "alert-danger");
        expect(screen.getByRole("alert")).toHaveTextContent("editable changes JSON attribute");
        expect(attribute.setValue).not.toHaveBeenCalled();
        expect(props.saveAction.execute).not.toHaveBeenCalled();
    });
});

describe("layout and ordering properties", () => {
    it("forwards vertical direction and numeric order attributes to the tree view", () => {
        const items = [{ id: "root" }, { id: "first" }, { id: "second" }];
        const orders = { root: 0, first: 2, second: 1 };
        const props = {
            ...makeProps(),
            dragDropEnabled: false,
            nodes: { status: "available", items },
            orderAttr: { get: item => ({ value: orders[item.id] }) },
            parentReference: { get: item => ({ status: "available", value: item.id === "root" ? undefined : { id: "root" } }) },
            verticalDirection: true
        };
        const { rerender } = render(createElement(TreeViewReact, props));
        expect(screen.getByTestId("vertical-direction")).toHaveTextContent("true");
        expect(screen.getByTestId("record-orders")).toHaveTextContent("root:0,first:2,second:1");

        rerender(createElement(TreeViewReact, { ...props, verticalDirection: false }));
        expect(screen.getByTestId("vertical-direction")).toHaveTextContent("false");
    });
});
