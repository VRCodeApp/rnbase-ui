import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ReactStore, Store, StoreInspector, StoreInspectorPanel } from "@rnbase-ui/utils/store";

declare const process: { env: { NODE_ENV?: string } };

describe("native StoreInspector", () => {
  it("opens and closes an inline panel and displays the latest state and extra data", async () => {
    const context = { reason: "debugging" };
    const shared = { value: "same object" };
    const additionalData = { sample: new Set([1, 2]), first: shared, second: shared };
    const store = new ReactStore({ selected: "first" }, context);
    const subscribe = jest.spyOn(store, "subscribe");
    await render(
      <StoreInspector store={store} title="Selection" additionalData={additionalData} />,
    );

    const trigger = screen.getByRole("button", { name: "Toggle store inspector" });
    expect(trigger).toHaveProp("accessibilityState", { expanded: false });
    expect(screen.queryByText("Selection")).toBeNull();
    expect(subscribe).not.toHaveBeenCalled();

    await fireEvent.press(trigger);
    expect(trigger).toHaveProp("accessibilityState", { expanded: true });
    expect(screen.getByRole("header", { name: "Selection" })).toBeOnTheScreen();
    expect(screen.getByText(/"selected": "first"/)).toBeOnTheScreen();
    expect(screen.getByText(/"reason": "debugging"/)).toBeOnTheScreen();
    expect(screen.getByText(/"sample": \[\s*1,\s*2\s*\]/)).toBeOnTheScreen();
    expect(screen.getByText(/"second": "\[shared reference\]"/)).toBeOnTheScreen();
    expect(subscribe).toHaveBeenCalledTimes(1);

    await act(() => store.set("selected", "second"));
    expect(screen.getByText(/"selected": "second"/)).toBeOnTheScreen();
    expect(screen.queryByText(/"selected": "first"/)).toBeNull();

    const log = jest.spyOn(console, "log").mockImplementation(() => {});
    try {
      await fireEvent.press(screen.getByRole("button", { name: "Log to console" }));
      expect(log).toHaveBeenCalledWith({ state: { selected: "second" }, context, additionalData });
    } finally {
      log.mockRestore();
    }

    await fireEvent.press(screen.getByRole("button", { name: "Close store inspector" }));
    expect(trigger).toHaveProp("accessibilityState", { expanded: false });
    expect(screen.queryByText(/"selected"/)).toBeNull();
    await act(() => store.set("selected", "third"));
    await fireEvent.press(trigger);
    expect(screen.getByText(/"selected": "third"/)).toBeOnTheScreen();
    expect(subscribe).toHaveBeenCalledTimes(2);
  });

  it("follows a handle when its store changes and releases both subscriptions", async () => {
    let current = new Store({ owner: "first" });
    const first = current;
    const next = new Store({ owner: "second" });
    const listeners = new Set<() => void>();
    const handle = {
      get store() {
        return current;
      },
      subscribeStore(listener: () => void) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
    const cleanupFirst = jest.fn();
    const cleanupNext = jest.fn();
    for (const [store, cleanup] of [
      [first, cleanupFirst],
      [next, cleanupNext],
    ] as const) {
      const subscribe = store.subscribe;
      jest.spyOn(store, "subscribe").mockImplementation((listener) => {
        const unsubscribe = subscribe(listener);
        return () => {
          cleanup();
          unsubscribe();
        };
      });
    }
    const view = await render(<StoreInspector handle={handle} defaultOpen />);
    expect(listeners.size).toBe(1);
    expect(screen.getByText(/"owner": "first"/)).toBeOnTheScreen();

    await act(() => {
      current = next;
      listeners.forEach((listener) => listener());
    });
    expect(cleanupFirst).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/"owner": "second"/)).toBeOnTheScreen();
    await act(() => first.set("owner", "stale"));
    expect(screen.queryByText(/"owner": "stale"/)).toBeNull();
    await act(() => next.set("owner", "latest"));
    expect(screen.getByText(/"owner": "latest"/)).toBeOnTheScreen();

    await view.unmount();
    expect(cleanupNext).toHaveBeenCalledTimes(1);
    expect(listeners.size).toBe(0);
  });

  it("honors the standalone panel's open prop and close callback", async () => {
    const store = new Store({ standalone: true });
    const onClose = jest.fn();
    const panel = (open: boolean) => (
      <StoreInspectorPanel anchorElement={null} store={store} open={open} onClose={onClose} />
    );
    const { rerender } = await render(panel(false));
    expect(screen.queryByText(/"standalone"/)).toBeNull();
    await rerender(panel(true));
    expect(screen.getByText(/"standalone": true/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Close store inspector" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await rerender(panel(false));
    expect(screen.queryByText(/"standalone"/)).toBeNull();
  });

  it("leaves both public components inactive in production", async () => {
    const previous = process.env.NODE_ENV;
    const store = new Store({ hidden: true });
    const subscribe = jest.spyOn(store, "subscribe");
    process.env.NODE_ENV = "production";
    try {
      await render(
        <>
          <StoreInspector store={store} defaultOpen />
          <StoreInspectorPanel anchorElement={null} store={store} open />
        </>,
      );
      expect(screen.queryByRole("button", { name: "Toggle store inspector" })).toBeNull();
      expect(screen.queryByText("State")).toBeNull();
      expect(subscribe).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previous;
    }
  });
});
