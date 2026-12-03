import * as React from "react";
import { Popover } from "@rnbase-ui/react/popover";
import { Select } from "@rnbase-ui/react/select";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import {
  flushOverlayCloseFocus,
  measureNestedFixtureAnchor,
  nativePointer,
  placeNestedFixturePopover,
  renderUnderPortalHost,
  withNativeHostAncestors,
} from "#overlay-fixture";

afterAll(flushOverlayCloseFocus);

async function openParent(children: React.ReactNode) {
  const onOpenChange = jest.fn();
  await renderUnderPortalHost(
    <Popover.Root onOpenChange={onOpenChange}>
      <Popover.Trigger openOnHover delay={0} closeDelay={0}>
        Popover
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner testID="popover-popup-positioner">
          <Popover.Popup testID="popover-popup">{children}</Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>,
  );
  const trigger = screen.getByRole("button", { name: "Popover" });
  await nativePointer(trigger, "pointerEnter");
  await nativePointer(trigger, "pointerMove");
  await placeNestedFixturePopover("Popover", "popover-popup");
  const popup = screen.getByTestId("popover-popup");
  await nativePointer(trigger, "pointerLeave", { relatedTarget: popup });
  await nativePointer(popup, "pointerEnter");
  expect(onOpenChange).toHaveBeenCalledTimes(1);
  onOpenChange.mockClear();
  return { popup, onOpenChange };
}

describe("<Popover.Root /> › nested popups from other families", () => {
  it("currently closes a hover-opened popover when the pointer leaves it for a tooltip popup opened inside it", async () => {
    const { popup, onOpenChange } = await openParent(
      <Tooltip.Root>
        <Tooltip.Trigger delay={0}>Tooltip</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner testID="tooltip-popup-positioner">
            <Tooltip.Popup testID="tooltip-popup">Hint</Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>,
    );
    const tooltipTrigger = screen.getByRole("button", { name: "Tooltip" });
    await nativePointer(tooltipTrigger, "pointerEnter");
    await nativePointer(tooltipTrigger, "pointerMove");
    await placeNestedFixturePopover("Tooltip", "tooltip-popup");
    expect(popup).toBeVisible();

    const tooltipPopup = screen.getByTestId("tooltip-popup");
    await withNativeHostAncestors(tooltipPopup, async () => {
      await nativePointer(tooltipTrigger, "pointerLeave", { relatedTarget: tooltipPopup });
      await nativePointer(popup, "pointerLeave", { relatedTarget: tooltipPopup });
      await nativePointer(tooltipPopup, "pointerEnter");
    });
    await waitFor(() =>
      expect(screen.queryByTestId("popover-popup", { includeHiddenElements: true })).toBeNull(),
    );
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "trigger-hover" }),
    );
  });

  it("currently closes a hover-opened popover when the pointer leaves it for a select popup opened inside it", async () => {
    const { popup, onOpenChange } = await openParent(
      <Select.Root defaultValue="apple">
        <Select.Trigger testID="select-trigger">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner testID="select-positioner">
            <Select.Popup testID="select-popup">
              <Select.Item value="apple">Apple</Select.Item>
              <Select.Item value="banana">Banana</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );
    const selectTrigger = screen.getByTestId("select-trigger");
    measureNestedFixtureAnchor(selectTrigger);
    await fireEvent.press(selectTrigger, {
      nativeEvent: { type: "click", pointerType: "mouse", detail: 1 },
    });
    await waitFor(() => expect(selectTrigger.props.accessibilityState?.expanded).toBe(true));
    await fireEvent.layout(
      screen.getByTestId("select-positioner", { includeHiddenElements: true }),
      { x: 0, y: 0, width: 160, height: 64 },
    );
    // The Select portal hides its underlay from accessibility, while its views remain painted.
    expect(popup).toBeOnTheScreen();
    for (let node: typeof popup | null = popup; node; node = node.parent) {
      const style = StyleSheet.flatten(node.props.style);
      expect(node.props.hidden).not.toBe(true);
      expect(style?.display).not.toBe("none");
      expect(style?.opacity).not.toBe(0);
    }

    const selectPopup = screen.getByTestId("select-popup");
    await nativePointer(popup, "pointerLeave", { relatedTarget: selectPopup });
    await nativePointer(selectPopup, "pointerEnter");
    await waitFor(() =>
      expect(screen.queryByTestId("popover-popup", { includeHiddenElements: true })).toBeNull(),
    );
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "trigger-hover" }),
    );
  });
});
