import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Popover } from "@rnbase-ui/react/popover";
import { Toolbar } from "@rnbase-ui/react/toolbar";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { TextInput, View } from "react-native";
import {
  flushOverlayCloseFocus,
  nativeBubble,
  nativeFocusObserved,
  nativePublicHost,
  placeNestedFixturePopover,
} from "#overlay-fixture";

type Target = ReturnType<typeof screen.getByTestId>;

function ToolbarPopover({
  initialFocus,
  children,
}: {
  initialFocus: Popover.Popup.Props["initialFocus"];
  children: React.ReactNode;
}) {
  return (
    <Toolbar.Root>
      <Toolbar.Button>First</Toolbar.Button>
      <Popover.Root>
        <Toolbar.Button render={<Popover.Trigger />}>Open</Toolbar.Button>
        <Popover.Portal>
          <Popover.Positioner testID="popup-positioner">
            <Popover.Popup testID="popup" initialFocus={initialFocus}>
              {children}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <Toolbar.Button>Last</Toolbar.Button>
    </Toolbar.Root>
  );
}

function keyDown(target: Target, key: string) {
  return nativeBubble(target, "onKeyDown", { key, nativeEvent: { key } });
}

function observeFocus(target: Target) {
  const host = nativePublicHost(target);
  const focus = jest.spyOn(host, "focus");
  return () => focus.mock.contexts.includes(host);
}

afterAll(flushOverlayCloseFocus);

describe("<Popover.Popup /> › inside a toolbar", () => {
  it("does not relay composite keys from the popup to the toolbar", async () => {
    const insideRef = React.createRef<React.ComponentRef<typeof Button>>();
    // The no-host native portal renders inline so key events can reach Toolbar.Root.
    await render(
      <ToolbarPopover initialFocus={insideRef}>
        <Button ref={insideRef}>Inside</Button>
      </ToolbarPopover>,
    );
    const first = screen.getByRole("button", { name: "First" });
    const trigger = screen.getByRole("button", { name: "Open" });
    const last = screen.getByRole("button", { name: "Last" });
    const firstFocused = observeFocus(first);
    const triggerFocused = observeFocus(trigger);
    const lastFocused = observeFocus(last);

    await act(() => nativePublicHost(first).focus());
    await nativeBubble(first, "onFocus", { nativeEvent: {} });
    expect(firstFocused()).toBe(true);
    const toolbarKey = await keyDown(first, "ArrowRight");
    expect(toolbarKey.defaultPrevented).toBe(true);
    expect(triggerFocused()).toBe(true);
    await nativeBubble(trigger, "onFocus", { nativeEvent: {} });

    await keyDown(trigger, "Enter");
    await placeNestedFixturePopover("Open", "popup");
    const inside = screen.getByRole("button", { name: "Inside" });
    await waitFor(() => expect(nativeFocusObserved(inside)).toBe(true));

    const popupKey = await keyDown(inside, "ArrowRight");
    expect(popupKey.defaultPrevented).toBe(false);
    expect(nativeFocusObserved(inside)).toBe(true);
    expect(lastFocused()).toBe(false);
  });

  it("keeps composite keys working inside the popup content", async () => {
    const inputRef = React.createRef<React.ComponentRef<typeof TextInput>>();
    const inputRegionKey = jest.fn();
    await render(
      <ToolbarPopover initialFocus={inputRef}>
        <View onKeyDown={inputRegionKey}>
          <TextInput
            ref={inputRef}
            testID="input"
            defaultValue="ab"
            selection={{ start: 0, end: 0 }}
          />
        </View>
      </ToolbarPopover>,
    );
    const trigger = screen.getByRole("button", { name: "Open" });
    const lastFocused = observeFocus(screen.getByRole("button", { name: "Last" }));
    await fireEvent.press(trigger);
    await placeNestedFixturePopover("Open", "popup");
    const input = screen.getByTestId("input");
    await waitFor(() => expect(nativeFocusObserved(input)).toBe(true));

    expect(input).toHaveProp("selection", { start: 0, end: 0 });
    const key = await keyDown(input, "ArrowRight");
    expect(inputRegionKey).toHaveBeenCalledTimes(1);
    expect(key.defaultPrevented).toBe(false);
    expect(lastFocused()).toBe(false);
  });
});
