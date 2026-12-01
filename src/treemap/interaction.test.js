import {
  findDirectionalItem,
  findItemAtPosition,
  flushPendingClick,
  onClickEventListener,
  onKeyDownEventListener,
  onLostPointerCaptureEventListener,
  onMouseLeaveEventListener,
  onMouseDownEventListener,
  onMouseUpEventListener,
  onMouseWheelEventListener,
  onScrollEventListener,
  onWindowBlurEventListener,
  updateHoveredItem,
} from "./interaction";

function createWheelEvent(deltaY, timeStamp = 0, deltaMode = 0) {
  return { deltaMode, deltaY, preventDefault: jest.fn(), timeStamp };
}

test("accepts a consecutive click after the previous transition settles", () => {
  const target = {
    children: [{}],
    x0: 0,
    x1: 20,
    y0: 0,
    y1: 20,
  };
  const context = {
    activeNode: { children: [target] },
    selectionAreaWasTriggered: false,
    viewportTransitionInProgress: false,
    transitionTargetNode: null,
    eventToCanvasPoint: jest.fn(() => ({ x: 10, y: 10 })),
    viewportUtils: { reverseTransform: (point) => point },
    zoomIn: jest.fn(),
  };

  onClickEventListener.call(context, { detail: 2 });

  expect(context.eventToCanvasPoint).toHaveBeenCalledTimes(1);
  expect(context.zoomIn).toHaveBeenCalledWith(target);
});

test("queues a repeated click while the previous transition is active", () => {
  const context = {
    selectionAreaWasTriggered: false,
    viewportTransitionInProgress: true,
    transitionTargetNode: {},
    eventToCanvasPoint: jest.fn(() => ({ x: 10, y: 20 })),
    pendingClickPoint: null,
    zoomIn: jest.fn(),
  };

  onClickEventListener.call(context, { detail: 2 });

  expect(context.eventToCanvasPoint).toHaveBeenCalledTimes(1);
  expect(context.pendingClickPoint).toEqual({ x: 10, y: 20 });
  expect(context.zoomIn).not.toHaveBeenCalled();
});

test("replays one pending click against the settled active layer", async () => {
  const target = {
    children: [{}],
    x0: 0,
    x1: 20,
    y0: 0,
    y1: 20,
  };
  const context = {
    activeNode: { children: [target] },
    destroyed: false,
    pendingClickPoint: { x: 10, y: 10 },
    pendingClickTimer: null,
    transitionTargetNode: null,
    viewportTransitionInProgress: false,
    viewportUtils: { reverseTransform: (point) => point },
    zoomIn: jest.fn(),
  };

  flushPendingClick.call(context);
  await new Promise((resolve) => setTimeout(resolve));

  expect(context.pendingClickPoint).toBeNull();
  expect(context.pendingClickTimer).toBeNull();
  expect(context.zoomIn).toHaveBeenCalledWith(target);
});

test("allows normal page scrolling when there is no zoom history", () => {
  const context = {
    viewportHistory: [],
    viewportHistoryUndoStack: [],
    zoomOutThrottled: jest.fn(),
    undoZoomOutThrottled: jest.fn(),
  };
  const event = createWheelEvent(120);

  onMouseWheelEventListener.call(context, event);

  expect(event.preventDefault).not.toHaveBeenCalled();
  expect(context.zoomOutThrottled).not.toHaveBeenCalled();
});

test.each(["ctrlKey", "metaKey"])(
  "allows browser zoom with the %s wheel modifier",
  (modifier) => {
    const context = {
      viewportHistory: [{}],
      viewportHistoryUndoStack: [{}],
      zoomOutThrottled: jest.fn(),
      undoZoomOutThrottled: jest.fn(),
    };
    const event = createWheelEvent(120);
    event[modifier] = true;

    onMouseWheelEventListener.call(context, event);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(context.zoomOutThrottled).not.toHaveBeenCalled();
    expect(context.undoZoomOutThrottled).not.toHaveBeenCalled();
  },
);

test("consumes a wheel gesture when it can navigate zoom history", () => {
  const context = {
    viewportHistory: [{}],
    viewportHistoryUndoStack: [],
    zoomOutThrottled: jest.fn(),
    undoZoomOutThrottled: jest.fn(),
  };
  const event = createWheelEvent(120);

  onMouseWheelEventListener.call(context, event);

  expect(event.preventDefault).toHaveBeenCalledTimes(1);
  expect(context.zoomOutThrottled).toHaveBeenCalledTimes(1);
});

test("leaves wheel gestures to the page when wheelZoom is disabled", () => {
  const context = {
    wheelZoom: false,
    isMouseDown: true,
    viewportHistory: [{}],
    viewportHistoryUndoStack: [{}],
    zoomOutThrottled: jest.fn(),
    undoZoomOutThrottled: jest.fn(),
  };
  const downEvent = createWheelEvent(120);
  const upEvent = createWheelEvent(-120);

  onMouseWheelEventListener.call(context, downEvent);
  onMouseWheelEventListener.call(context, upEvent);

  expect(downEvent.preventDefault).not.toHaveBeenCalled();
  expect(upEvent.preventDefault).not.toHaveBeenCalled();
  expect(context.zoomOutThrottled).not.toHaveBeenCalled();
  expect(context.undoZoomOutThrottled).not.toHaveBeenCalled();
});

test("accumulates high-resolution wheel deltas without scrolling the page", () => {
  const context = {
    viewportHistory: [{}],
    viewportHistoryUndoStack: [],
    zoomOutThrottled: jest.fn(),
    undoZoomOutThrottled: jest.fn(),
  };
  const events = [
    createWheelEvent(5, 100),
    createWheelEvent(5, 120),
    createWheelEvent(5, 140),
    createWheelEvent(5, 160),
  ];

  events.forEach((event) => onMouseWheelEventListener.call(context, event));

  events.forEach((event) =>
    expect(event.preventDefault).toHaveBeenCalledTimes(1),
  );
  expect(context.zoomOutThrottled).toHaveBeenCalledTimes(1);
});

test("consumes the remaining momentum after wheel navigation starts", () => {
  const context = {
    viewportHistory: [{}],
    viewportHistoryUndoStack: [],
    zoomOutThrottled: jest.fn(),
    undoZoomOutThrottled: jest.fn(),
  };
  onMouseWheelEventListener.call(context, createWheelEvent(25, 100));
  context.viewportHistory = [];
  const momentumEvent = createWheelEvent(5, 140);

  onMouseWheelEventListener.call(context, momentumEvent);

  expect(momentumEvent.preventDefault).toHaveBeenCalledTimes(1);
  expect(context.zoomOutThrottled).toHaveBeenCalledTimes(1);

  const laterEvent = createWheelEvent(5, 500);
  onMouseWheelEventListener.call(context, laterEvent);
  expect(laterEvent.preventDefault).not.toHaveBeenCalled();
});

test("does not start wheel navigation during an active selection", () => {
  const context = {
    isMouseDown: true,
    viewportHistory: [{}],
    viewportHistoryUndoStack: [],
    zoomOutThrottled: jest.fn(),
    undoZoomOutThrottled: jest.fn(),
  };
  const event = createWheelEvent(120);

  onMouseWheelEventListener.call(context, event);

  expect(event.preventDefault).toHaveBeenCalledTimes(1);
  expect(context.zoomOutThrottled).not.toHaveBeenCalled();
});

test("cancels a touch selection when another finger arrives", () => {
  const context = {
    isMouseDown: true,
    activePointerId: 7,
    activePointerType: "touch",
    lastMouseDownPos: { x: 10, y: 10 },
    selectionAreaViewPort: { x0: 10, x1: 90, y0: 10, y1: 90 },
    selectionAreaWasTriggered: true,
    selectionAreaElement: { style: { display: "block" } },
    canvasElement: {
      hasPointerCapture: jest.fn(() => true),
      releasePointerCapture: jest.fn(),
    },
  };

  onMouseDownEventListener.call(context, {
    button: 0,
    isPrimary: false,
    pointerId: 8,
    pointerType: "touch",
  });

  expect(context.isMouseDown).toBe(false);
  expect(context.activePointerId).toBeUndefined();
  expect(context.activePointerType).toBeUndefined();
  expect(context.lastMouseDownPos).toBeNull();
  expect(context.selectionAreaViewPort).toBeNull();
  expect(context.selectionAreaWasTriggered).toBe(true);
  expect(context.selectionAreaElement.style.display).toBe("none");
  expect(context.canvasElement.releasePointerCapture).toHaveBeenCalledWith(7);
});

test("cancels an active selection when pointer capture is lost", () => {
  const context = {
    isMouseDown: true,
    activePointerId: 7,
    activePointerType: "mouse",
    lastMouseDownPos: { x: 10, y: 10 },
    selectionAreaViewPort: { x0: 10, x1: 90, y0: 10, y1: 90 },
    selectionAreaWasTriggered: false,
    selectionAreaElement: { style: { display: "block" } },
    canvasElement: {
      hasPointerCapture: jest.fn(() => false),
      releasePointerCapture: jest.fn(),
    },
  };

  onLostPointerCaptureEventListener.call(context, { pointerId: 7 });

  expect(context.isMouseDown).toBe(false);
  expect(context.activePointerId).toBeUndefined();
  expect(context.activePointerType).toBeUndefined();
  expect(context.lastMouseDownPos).toBeNull();
  expect(context.selectionAreaViewPort).toBeNull();
  expect(context.selectionAreaElement.style.display).toBe("none");
  expect(context.selectionAreaWasTriggered).toBe(true);
  expect(context.canvasElement.releasePointerCapture).not.toHaveBeenCalled();
});

test("ignores capture loss after the pointer interaction has settled", () => {
  const context = {
    isMouseDown: false,
    activePointerId: undefined,
    selectionAreaWasTriggered: false,
  };

  onLostPointerCaptureEventListener.call(context, { pointerId: 7 });

  expect(context.selectionAreaWasTriggered).toBe(false);
});

test("cancels an active selection when the window loses focus", () => {
  const context = {
    isMouseDown: true,
    activePointerId: 7,
    activePointerType: "mouse",
    lastMouseDownPos: { x: 10, y: 10 },
    selectionAreaViewPort: { x0: 10, x1: 90, y0: 10, y1: 90 },
    selectionAreaWasTriggered: true,
    selectionAreaElement: { style: { display: "block" } },
    canvasElement: {
      hasPointerCapture: jest.fn(() => true),
      releasePointerCapture: jest.fn(),
    },
  };

  onWindowBlurEventListener.call(context);

  expect(context.isMouseDown).toBe(false);
  expect(context.activePointerId).toBeUndefined();
  expect(context.activePointerType).toBeUndefined();
  expect(context.lastMouseDownPos).toBeNull();
  expect(context.selectionAreaViewPort).toBeNull();
  expect(context.selectionAreaElement.style.display).toBe("none");
  expect(context.selectionAreaWasTriggered).toBe(true);
  expect(context.canvasElement.releasePointerCapture).toHaveBeenCalledWith(7);
});

test("reprojects an active drag when scrolling moves the canvas", () => {
  const context = {
    domElementRect: { left: 100, top: 200, width: 300, height: 200 },
    eventToCanvasPoint: jest.fn(function ({ clientX, clientY }) {
      this.domElementRect = { left: 100, top: 100, width: 300, height: 200 };
      return {
        x: clientX - this.domElementRect.left,
        y: clientY - this.domElementRect.top,
      };
    }),
    isMouseDown: true,
    lastMousePos: { x: 20, y: 30 },
    onMouseMove: jest.fn(),
  };

  onScrollEventListener.call(context);

  expect(context.eventToCanvasPoint).toHaveBeenCalledWith({
    clientX: 120,
    clientY: 230,
  });
  expect(context.onMouseMove).toHaveBeenCalledWith({ x: 20, y: 130 });
  expect(context.lastMousePos).toEqual({ x: 20, y: 130 });
});

test("chooses keyboard targets by rendered direction", () => {
  const topLeft = { x0: 0, x1: 10, y0: 0, y1: 10 };
  const right = { x0: 20, x1: 30, y0: 0, y1: 10 };
  const down = { x0: 0, x1: 10, y0: 20, y1: 30 };
  const diagonal = { x0: 20, x1: 30, y0: 20, y1: 30 };
  const items = [diagonal, down, right, topLeft];

  expect(findDirectionalItem(items, null, "ArrowRight")).toBe(topLeft);
  expect(findDirectionalItem(items, topLeft, "ArrowRight")).toBe(right);
  expect(findDirectionalItem(items, topLeft, "ArrowDown")).toBe(down);
  expect(findDirectionalItem(items, right, "ArrowLeft")).toBe(topLeft);
  expect(findDirectionalItem(items, topLeft, "ArrowLeft")).toBe(topLeft);
});

test("uses a spatial index for hit testing large sibling layers", () => {
  const items = Array.from({ length: 100 }, (_, index) => ({
    text: String(index),
    x0: index * 10,
    x1: (index + 1) * 10,
    y0: 0,
    y1: 100,
  }));
  const context = {
    activeNode: { children: items },
    hitTestIndex: null,
    viewportUtils: { reverseTransform: (point) => point },
  };

  expect(findItemAtPosition.call(context, { x: 555, y: 50 })).toBe(items[55]);
  expect(context.hitTestIndex.items).toBe(items);
  expect(
    Math.max(...context.hitTestIndex.cells.map((cell) => cell.length)),
  ).toBeLessThan(items.length);

  // Preserve the previous first-match behavior on shared rectangle edges.
  expect(findItemAtPosition.call(context, { x: 10, y: 50 })).toBe(items[0]);
});

test("keeps keyboard selection inside a framed viewport", () => {
  const offscreen = {
    text: "offscreen",
    children: [{}],
    x0: 0,
    x1: 40,
    y0: 0,
    y1: 40,
  };
  const visible = {
    text: "visible",
    children: [{}],
    x0: 60,
    x1: 100,
    y0: 60,
    y1: 100,
  };
  const context = {
    activeNode: { children: [offscreen, visible] },
    canvasElement: { style: {} },
    clearRectAndPaintLayer: jest.fn(),
    emitEvent: jest.fn(),
    isMouseDown: false,
    lastHoveringItem: null,
    viewport: { x0: 50, x1: 110, y0: 50, y1: 110 },
    viewportTransitionInProgress: false,
    zoomIn: jest.fn(),
  };

  onKeyDownEventListener.call(context, {
    key: "ArrowRight",
    preventDefault: jest.fn(),
  });

  expect(context.lastHoveringItem).toBe(visible);
  expect(context.emitEvent).toHaveBeenCalledWith("hover", visible);

  context.lastHoveringItem = offscreen;
  onKeyDownEventListener.call(context, {
    key: "Enter",
    preventDefault: jest.fn(),
  });

  expect(context.zoomIn).toHaveBeenCalledWith(visible);
});

test("emits a null hover payload when the active item is cleared", () => {
  const item = { x0: 0, x1: 10, y0: 0, y1: 10 };
  const context = {
    lastHoveringItem: item,
    canvasElement: { style: {} },
    clearRectAndPaintLayer: jest.fn(),
    emitEvent: jest.fn(),
  };

  updateHoveredItem.call(context, null);

  expect(context.lastHoveringItem).toBeNull();
  expect(context.clearRectAndPaintLayer).toHaveBeenCalledWith(item, {
    hovering: false,
    depth: 0,
  });
  expect(context.emitEvent).toHaveBeenCalledWith("hover", null);
});

test("forgets stale pointer coordinates when leave occurs during animation", () => {
  const context = {
    lastHoveringItem: {},
    lastMousePos: { x: 20, y: 20 },
    viewportTransitionInProgress: true,
    canvasElement: { style: { cursor: "pointer" } },
    emitEvent: jest.fn(),
  };

  onMouseLeaveEventListener.call(context);

  expect(context.lastMousePos).toBeNull();
  expect(context.lastHoveringItem).toBeNull();
  expect(context.canvasElement.style.cursor).toBe("default");
  expect(context.emitEvent).toHaveBeenCalledWith("hover", null);
});

test("emits navigation state after selection zoom", async () => {
  const selectionViewport = { x0: 10, x1: 90, y0: 10, y1: 90 };
  const context = {
    isMouseDown: true,
    activeNode: { children: [] },
    activePointerId: undefined,
    activePointerType: "mouse",
    lastMouseDownPos: { x: 10, y: 10 },
    selectionAreaViewPort: selectionViewport,
    selectionAreaElement: { style: { display: "block" } },
    viewportHistory: [],
    viewportHistoryUndoStack: [{}],
    transitionTo: jest.fn(() => Promise.resolve()),
    repaint: jest.fn(),
    repaintHoveredItem: jest.fn(),
    emitZoomEvent: jest.fn(),
    destroyed: false,
    lastHoveringItem: {},
  };

  onMouseUpEventListener.call(context, {});
  await Promise.resolve();

  expect(context.viewportHistory).toEqual([
    { node: context.activeNode, viewport: selectionViewport },
  ]);
  expect(context.viewportHistoryUndoStack).toHaveLength(0);
  expect(context.repaint).toHaveBeenCalledTimes(1);
  expect(context.emitZoomEvent).toHaveBeenCalledWith("select");
  expect(context.repaintHoveredItem).toHaveBeenCalledTimes(1);
  expect(context.lastHoveringItem).toBeNull();
});

test("ignores a repeated touch activation at the same position", () => {
  const target = {
    children: [{}],
    x0: 0,
    x1: 20,
    y0: 0,
    y1: 20,
  };
  const context = {
    isMouseDown: true,
    activeNode: { children: [target] },
    activePointerId: undefined,
    activePointerType: "touch",
    lastMouseDownPos: { x: 10, y: 10 },
    selectionAreaElement: { style: { display: "none" } },
    selectionAreaWasTriggered: false,
    selectionAreaViewPort: null,
    viewportTransitionInProgress: false,
    viewportUtils: { reverseTransform: (point) => point },
    eventToCanvasPoint: jest.fn(() => ({ x: 10, y: 10 })),
    lastTouchActivation: [100, 10, 10],
    zoomIn: jest.fn(),
  };

  onMouseUpEventListener.call(context, { timeStamp: 200 });

  expect(context.zoomIn).not.toHaveBeenCalled();
  expect(context.selectionAreaWasTriggered).toBe(true);
  expect(context.lastTouchActivation).toEqual([200, 10, 10]);
});

test("discards a selection if another transition has started", () => {
  const selectionViewport = { x0: 10, x1: 90, y0: 10, y1: 90 };
  const context = {
    isMouseDown: true,
    activeNode: { children: [] },
    activePointerId: undefined,
    activePointerType: "mouse",
    lastMouseDownPos: { x: 10, y: 10 },
    selectionAreaViewPort: selectionViewport,
    selectionAreaElement: { style: { display: "block" } },
    viewportHistory: [{}],
    viewportHistoryUndoStack: [],
    viewportTransitionInProgress: true,
    transitionTo: jest.fn(),
  };

  onMouseUpEventListener.call(context, {});

  expect(context.viewportHistory).toHaveLength(1);
  expect(context.transitionTo).not.toHaveBeenCalled();
  expect(context.selectionAreaElement.style.display).toBe("none");
});

test("cancels an active selection when Escape is pressed", () => {
  const context = {
    isMouseDown: true,
    activePointerId: 7,
    activePointerType: "mouse",
    lastMouseDownPos: { x: 10, y: 10 },
    selectionAreaViewPort: { x0: 10, x1: 90, y0: 10, y1: 90 },
    selectionAreaWasTriggered: true,
    selectionAreaElement: { style: { display: "block" } },
    canvasElement: {
      hasPointerCapture: jest.fn(() => true),
      releasePointerCapture: jest.fn(),
    },
    zoomOut: jest.fn(),
  };
  const event = { key: "Escape", preventDefault: jest.fn() };

  onKeyDownEventListener.call(context, event);

  expect(event.preventDefault).toHaveBeenCalledTimes(1);
  expect(context.zoomOut).not.toHaveBeenCalled();
  expect(context.isMouseDown).toBe(false);
  expect(context.selectionAreaViewPort).toBeNull();
  expect(context.selectionAreaWasTriggered).toBe(true);
  expect(context.selectionAreaElement.style.display).toBe("none");
  expect(context.canvasElement.releasePointerCapture).toHaveBeenCalledWith(7);
});

test("ignores Escape auto-repeat so one held key steps out once", () => {
  const context = {
    isMouseDown: false,
    viewportHistory: [{}],
    zoomOut: jest.fn(),
  };
  const event = { key: "Escape", repeat: true, preventDefault: jest.fn() };

  onKeyDownEventListener.call(context, event);

  expect(event.preventDefault).toHaveBeenCalledTimes(1);
  expect(context.zoomOut).not.toHaveBeenCalled();
});

test("leaves Escape untouched when there is no view to zoom out from", () => {
  const context = {
    isMouseDown: false,
    viewportHistory: [],
    zoomOut: jest.fn(),
  };
  const event = { key: "Escape", repeat: false, preventDefault: jest.fn() };

  onKeyDownEventListener.call(context, event);

  expect(event.preventDefault).not.toHaveBeenCalled();
  expect(context.zoomOut).not.toHaveBeenCalled();
});

test("consumes Escape when a previous view is available", () => {
  const context = {
    isMouseDown: false,
    viewportHistory: [{}],
    zoomOut: jest.fn(),
  };
  const event = { key: "Escape", repeat: false, preventDefault: jest.fn() };

  onKeyDownEventListener.call(context, event);

  expect(event.preventDefault).toHaveBeenCalledTimes(1);
  expect(context.zoomOut).toHaveBeenCalledTimes(1);
});

test.each([
  ["Alt+Left", { key: "ArrowLeft", altKey: true }],
  ["Control+Enter", { key: "Enter", ctrlKey: true }],
  ["Meta+Right", { key: "ArrowRight", metaKey: true }],
  ["Shift+Escape", { key: "Escape", shiftKey: true }],
])("leaves the %s platform shortcut to the browser", (_name, shortcut) => {
  const context = {
    activeNode: { children: [{ children: [{}] }] },
    isMouseDown: false,
    viewportTransitionInProgress: false,
    zoomIn: jest.fn(),
    zoomOut: jest.fn(),
  };
  const event = { ...shortcut, preventDefault: jest.fn(), repeat: false };

  onKeyDownEventListener.call(context, event);

  expect(event.preventDefault).not.toHaveBeenCalled();
  expect(context.zoomIn).not.toHaveBeenCalled();
  expect(context.zoomOut).not.toHaveBeenCalled();
});

test.each(["Enter", " "])("ignores a repeated %p activation keydown", (key) => {
  const context = {
    isMouseDown: false,
    viewportTransitionInProgress: false,
    activeNode: { children: [{ children: [{}] }] },
    zoomIn: jest.fn(),
  };
  const event = {
    key,
    repeat: true,
    preventDefault: jest.fn(),
  };

  onKeyDownEventListener.call(context, event);

  expect(event.preventDefault).toHaveBeenCalledTimes(1);
  expect(context.zoomIn).not.toHaveBeenCalled();
});

test.each(["Enter", " "])(
  "consumes %p when the highlighted item cannot zoom in",
  (key) => {
    const context = {
      isMouseDown: false,
      viewportTransitionInProgress: false,
      activeNode: { children: [{ children: null }] },
      zoomIn: jest.fn(),
    };
    const event = {
      key,
      repeat: false,
      preventDefault: jest.fn(),
    };

    onKeyDownEventListener.call(context, event);

    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(context.zoomIn).not.toHaveBeenCalled();
  },
);

test.each(["ArrowDown", "Enter", " "])(
  "consumes %p while a viewport transition is active",
  (key) => {
    const event = { key, repeat: false, preventDefault: jest.fn() };

    onKeyDownEventListener.call(
      { isMouseDown: false, viewportTransitionInProgress: true },
      event,
    );

    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  },
);

function createOpenContext() {
  const leaf = { text: "leaf", x0: 0, x1: 20, y0: 0, y1: 20 };
  const parent = {
    text: "parent",
    children: [{}],
    x0: 20,
    x1: 40,
    y0: 0,
    y1: 20,
  };
  return {
    leaf,
    parent,
    context: {
      activeNode: { children: [leaf, parent] },
      viewport: { x0: 0, x1: 40, y0: 0, y1: 20 },
      selectionAreaWasTriggered: false,
      viewportTransitionInProgress: false,
      transitionTargetNode: null,
      isMouseDown: false,
      lastHoveringItem: null,
      eventToCanvasPoint: jest.fn(() => ({ x: 30, y: 10 })),
      viewportUtils: { reverseTransform: (point) => point },
      emitEvent: jest.fn(),
      zoomIn: jest.fn(),
    },
  };
}

test.each([["ctrlKey"], ["metaKey"]])(
  "%s-click opens the block under the pointer instead of zooming",
  (modifier) => {
    const { context, parent } = createOpenContext();

    onClickEventListener.call(context, { [modifier]: true });

    expect(context.emitEvent).toHaveBeenCalledWith("open", parent);
    expect(context.zoomIn).not.toHaveBeenCalled();
  },
);

test("a modifier-click on a leaf opens it too", () => {
  const { context, leaf } = createOpenContext();
  context.eventToCanvasPoint = jest.fn(() => ({ x: 10, y: 10 }));

  onClickEventListener.call(context, { ctrlKey: true });

  expect(context.emitEvent).toHaveBeenCalledWith("open", leaf);
});

test("a plain click still zooms and never opens", () => {
  const { context, parent } = createOpenContext();

  onClickEventListener.call(context, {});

  expect(context.zoomIn).toHaveBeenCalledWith(parent);
  expect(context.emitEvent).not.toHaveBeenCalledWith("open", expect.anything());
});

test("Shift+Enter opens the focused block without zooming", () => {
  const { context, parent } = createOpenContext();
  context.lastHoveringItem = parent;
  const event = { key: "Enter", shiftKey: true, preventDefault: jest.fn() };

  onKeyDownEventListener.call(context, event);

  expect(event.preventDefault).toHaveBeenCalled();
  expect(context.emitEvent).toHaveBeenCalledWith("open", parent);
  expect(context.zoomIn).not.toHaveBeenCalled();
});

test("a held Shift+Enter opens only once", () => {
  const { context, parent } = createOpenContext();
  context.lastHoveringItem = parent;

  onKeyDownEventListener.call(context, {
    key: "Enter",
    ctrlKey: true,
    repeat: true,
    preventDefault: jest.fn(),
  });

  expect(context.emitEvent).not.toHaveBeenCalled();
});
