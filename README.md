# D3 TreeView React

## Description

Add an interactive tree view to a Mendix web page using the D3 library. 

## Typical usage scenario

Use the widget to visualize a hierarchy of objects, such as a family tree or an organizational structure.

## Features and limitations

- Horizontal or vertical top-down tree, and indented list layouts, with circular or rectangular nodes.
- Expand and collapse individual nodes or the full tree, with controls that hide when their action is unavailable.
- Button-based zoom in five steps, panning, optional Recenter after panning, optional centering on node click, and configurable animations.
- Optional action on node click.
- Drag and drop to change a node's parent, with Save and up to 50 Undo/Redo steps.
- A configurable tooltip on each node with unsaved changes; Save appears only when changes exist.
- Configurable corner positions for controls, including side-by-side Undo/Redo and Collapse all/Expand all when each pair shares a corner.
- String, Integer and Long node keys for the drag-and-drop save action.
- In-widget errors and a warning when a loaded datasource contains no objects.
- Valcon-inspired control and node colors, a viewer outline, and configurable colors, dimensions, labels and CSS classes.
- Optional numeric Order attribute to sort sibling nodes ascending.

The widget displays one tree: it selects the first node with no parent in the supplied list as the root and displays its descendants. A node whose parent is not in the list is also treated as a possible root. Supply one connected hierarchy, including all its parents and children. If no root is found, the tree is empty.

An unavailable parent reference is not assumed to identify the root. An unavailable root can still be recognized when the remaining references uniquely connect the nodes to it. Otherwise, editing is disabled and the widget reports unavailable non-root or ambiguous references; if the root cannot be determined, no tree is displayed until the references are resolved.

When **Show top parent** is disabled, **Collapse all** leaves the hidden root expanded, so its children remain visible.

Sibling nodes follow datasource order by default. When **Order attribute** is configured, siblings are sorted by that numeric value in ascending order; nodes without a value appear last, and ties keep datasource order.

## Dependencies

- Mendix 10.6.0 or later.
- Web platform. D3 is included with the widget.

## Installation

1. Add the React widget package to the Mendix project and synchronize the project.
2. Place **D3 TreeView React** inside a data view that supplies a context object.
3. Configure the node datasource and other properties as described below.

The original D3 TreeView demo illustrates the hierarchy and domain-model concept. Its Dojo widget configuration and save microflows must be adapted for this React widget.

### Migrating from the Dojo widget

The React widget has technical ID `valcon.treeviewreact.TreeViewReact` and does not replace an existing Dojo widget placement automatically. Replace the old placement and configure the React widget's list datasource, parent reference and actions. This ID also differs from the original React widget ID; placements using that ID must be replaced.

The React widget does **not** set an `Updated` attribute on node objects. For drag-and-drop saving it passes changed node and parent keys as JSON to a save action instead. Adapt the original save microflow to process that JSON.

Tree nodes use the `d3tv-node` CSS class. Update custom CSS selectors that previously targeted the React widget's `.node` class. The configured **Class name attribute** remains on each node.

## Configuration

### 1. Prepare the data

Provide a node entity with a String attribute for its label and a reference to its parent node, typically a self-reference. The node datasource must return the root and all nodes to display. The node entity may be persistent or non-persistent. The widget displays a warning inside the viewer when the datasource finishes loading without any nodes. It does not show this warning while the datasource is loading or unavailable.

The data view supplies the widget's context object. For drag-and-drop saving, this object also needs an editable String attribute large enough to hold the changes JSON. Each node needs a unique, non-empty String, Integer or Long key that the save action can use to find that node. An `Updated` Boolean attribute is not required by the React widget, since the React version.

### 2. Configure general properties

| Property | Description |
| --- | --- |
| **Nodes** | List datasource containing the tree nodes. |
| **Name attribute** | String attribute used as the node label. |
| **Class name attribute** | Optional String attribute whose value is added as a CSS class to the node. |
| **Node key attribute** | Unique String, Integer or Long key for each node. Required for drag-and-drop saving. |
| **Order attribute** | Optional Integer or Long attribute used to sort sibling nodes ascending. |
| **Parent reference** | Reference from a node to its parent in the node datasource. |
| **Show top parent** | Show the root node; when disabled, its children appear at the top level. |
| **On click action** | Optional action executed with the clicked node. When configured, clicking no longer expands or collapses a node; drag and drop remains available. |
| **Centralize on click** | Center the view on the clicked node. |
| **Indented layout** | Use an indented list instead of the horizontal tree layout. |
| **Vertical tree direction** | Arrange the tree from top to bottom instead of left to right. Applies when Indented layout is disabled; labels are centered below each node. |
| **Rectangular nodes** | Draw rectangular nodes instead of circles. |

### 3. Configure drag and drop

Enable **Drag and drop enabled** to let users move a node onto a new parent. A node cannot be dropped onto itself or one of its descendants. Drag and drop is disabled while parent references are loading, or if a non-root node's parent reference is unavailable. Configure these additional properties:

| Property | Description |
| --- | --- |
| **Save button text** | Caption shown next to the Save button icon. The button appears only when there are unsaved changes. |
| **Save button position** | Save button location; defaults to top right. |
| **Undo button text** / **Redo button text** | Optional captions. By default the buttons show an icon and the number of available steps. |
| **Undo button position** / **Redo button position** | Independent button locations; both default to top right. |
| **Unsaved change text** | Tooltip and accessible text for the unsaved change indicator. |
| **Changes JSON attribute** | Editable String attribute on the context object that receives the JSON. |
| **Save action** | Action that processes the JSON and saves the changed parent associations. |

Changes remain in the widget until Save is pressed; moving a node does not immediately update its Mendix parent association. Changed nodes receive an icon with a black tooltip shown on hover or keyboard focus. Returning a node to its original parent removes its pending-change indication.

Undo and Redo handle up to 50 unsaved drag-and-drop moves. Each button is hidden when it has no available steps, and the number of available steps appears beside its icon. When placed in the same corner, Undo and Redo appear side by side, with Undo closest to the outer edge. A new move after Undo clears the redo history. History is cleared when node membership or parent associations change in the datasource, including when saved associations are refreshed. It is retained if a save fails without changing the datasource.

When a loaded datasource no longer contains a changed node or its new parent, only the affected pending changes are removed and the widget displays a warning. Other pending changes remain available. A save awaiting JSON confirmation is cancelled if an affected node or parent disappears before the save action starts.

#### Save action and JSON format

When the user presses Save, the widget writes an array of changed nodes to the configured context attribute and then executes the save action. Each entry contains the changed node's key and its new parent's key:

```json
[
  { "nodeKey": "child-key", "parentKey": "new-parent-key" }
]
```

Keys are always JSON strings, including keys originating from Integer or Long attributes. The action must:

1. Read and parse the JSON from the context object's **Changes JSON attribute**.
2. Resolve each node and new parent using the configured node keys, converting numeric keys as needed.
3. Check authorization and validate the changes, including preventing cycles.
4. Update and save the parent associations, and refresh the node datasource and associations.

The widget validates that all node keys are unique and non-empty before saving. The save action is responsible for persisting the changes and for any application-specific `Updated` flag. Pending changes remain visible until the refreshed associations match. They are lost when the widget is removed or the page is reloaded; if saving fails without updating the datasource, they remain pending. Configuration, validation and unavailable-parent errors are shown inside the widget.

### 4. Configure controls and layout

| Property | Description |
| --- | --- |
| **Zoom enabled** | Show zoom buttons and allow panning. Zooming with the mouse wheel, double-click or pinch gestures is disabled. |
| **Zoom controls position** | Location of the zoom buttons together; defaults to top right. |
| **Recenter enabled** | Show an optional Recenter button after panning, when zoom is enabled; defaults to off. |
| **Recenter button text** | Optional caption next to the Recenter icon. |
| **Recenter button position** | Button location; defaults to top right. |
| **Collapse/expand all enabled** | Show Collapse all when a parent is expanded and Expand all when a parent is collapsed. |
| **Collapse all text** / **Expand all text** | Button captions. |
| **Collapse all button position** / **Expand all button position** | Independent button locations; both default to top left. |
| **Viewer width** / **Viewer height** | Size of the SVG viewer in pixels. |
| **Vertical node distance** | Vertical spacing between nodes in the horizontal tree layout. |
| **Horizontal node distance** | Horizontal spacing factor between levels in the horizontal tree layout; multiplied by 20 pixels. |
| **Animation duration** | Transition duration in milliseconds, including the fade when expanding or collapsing. Set to `0` to disable these transitions. |
| **Enable links** | Show or hide the lines between nodes. |

In vertical tree direction, **Vertical node distance** separates levels and **Horizontal node distance** separates siblings. The indented layout uses its own fixed indentation and row height and ignores **Vertical tree direction**. Zoom in up to five steps; Zoom out shows the number of steps back to the original scale and is hidden at that scale. Recenter restores the initial position without changing the zoom level. Each button can be positioned in any corner. Collapse all and Expand all appear side by side when they share a corner, with Collapse all closest to the outer edge. They appear above the zoom controls, with drag-and-drop controls below the zoom and Recenter controls. The zoom buttons appear side by side, with Zoom in closest to the outer edge. If an existing widget used **Above or below tree**, select a corner after updating the widget.

### 5. Configure styling

The widget properties let you set the background, label color and font size, node radius, and node and link stroke colors. The widget outline uses the configured label color. **Node stroke width** includes a CSS unit, for example `1.5px`.

Use **Expanded parent color**, **Collapsed parent color**, and **Leaf color** for the different node states. By default, expanded parents are lime (`#8cf458`), text, collapsed parents and node outlines are dark green (`#063c2a`), and leaves are white. **Drop target color** highlights the eligible target while dragging. Buttons use Mendix button classes with Valcon-inspired styling: outlined controls, dark green Zoom out and Undo buttons with white text, and lime Save and Recenter buttons.

The **Class name attribute** is applied only to the matching node's `g.d3tv-node` element; a parent's class name is never inherited by its child nodes.
