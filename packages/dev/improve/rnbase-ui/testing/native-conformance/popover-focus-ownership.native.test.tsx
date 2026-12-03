import * as React from "react";
import { Popover } from "@rnbase-ui/react/popover";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import {
  flushOverlayCloseFocus,
  nativeBubble,
  nativeEscape,
  nativeFocusObserved,
  nativePublicHost,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

type TestNode = ReturnType<typeof screen.getByTestId>;

async function focus(node: TestNode) {
  await act(() => nativePublicHost(node).focus());
  await nativeBubble(node, "onFocusCapture", { nativeEvent: {} });
  await nativeBubble(node, "onFocus", { nativeEvent: {} });
}

async function blur(node: TestNode) {
  await act(() => nativePublicHost(node).blur());
  await nativeBubble(node, "onBlurCapture", { nativeEvent: {} });
  await nativeBubble(node, "onBlur", { nativeEvent: {} });
}

function button(name: string) {
  return screen.getByRole("button", { name });
}

async function closePopup(label: string, id: string) {
  await fireEvent.press(button(label));
  await waitFor(() => expect(screen.queryByTestId(id)).toBeNull());
  await flushOverlayCloseFocus();
}

function Content({ id = "popup", children }: { id?: string; children: React.ReactNode }) {
  return (
    <Popover.Portal>
      <Popover.Positioner testID={`${id}-positioner`}>
        <Popover.Popup testID={id}>{children}</Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  );
}

describe("<Popover.Root />", () => {
  describe("multiple triggers within Root", () => {
    it("returns focus to the active trigger when opening programmatically from body focus", async () => {
      function Test() {
        const [open, setOpen] = React.useState(false);
        const [triggerId, setTriggerId] = React.useState<string | null>(null);
        const triggerOne = React.useRef<React.ComponentRef<typeof Popover.Trigger>>(null);
        const triggerTwo = React.useRef<React.ComponentRef<typeof Popover.Trigger>>(null);
        return (
          <>
            <Popover.Root
              open={open}
              triggerId={triggerId}
              onOpenChange={(next, details) => {
                setTriggerId(
                  details.trigger === triggerOne.current
                    ? "trigger-1"
                    : details.trigger === triggerTwo.current
                      ? "trigger-2"
                      : null,
                );
                setOpen(next);
              }}
            >
              <Popover.Trigger ref={triggerOne} payload={1} id="trigger-1">
                Trigger 1
              </Popover.Trigger>
              <Popover.Trigger ref={triggerTwo} payload={2} id="trigger-2">
                Trigger 2
              </Popover.Trigger>
              <Content>
                <Text>Content</Text>
                <Popover.Close>Close</Popover.Close>
              </Content>
            </Popover.Root>
            <Pressable
              accessibilityRole="button"
              focusable={false}
              onPress={() => {
                setOpen(true);
                setTriggerId("trigger-2");
              }}
            >
              <Text>Open Trigger 2 without focus</Text>
            </Pressable>
          </>
        );
      }
      await renderUnderPortalHost(<Test />);
      const first = button("Trigger 1");
      const second = button("Trigger 2");
      await focus(first);
      await fireEvent.press(first);
      await placeNestedFixturePopover("Trigger 1", "popup");
      await closePopup("Close", "popup");
      expect(nativeFocusObserved(first)).toBe(true);

      await blur(first);
      expect(button("Open Trigger 2 without focus")).toHaveProp("focusable", false);
      await fireEvent.press(button("Open Trigger 2 without focus"));
      await placeNestedFixturePopover("Trigger 2", "popup");
      expect(screen.getByText("Content")).toBeVisible();
      await closePopup("Close", "popup");
      expect(nativeFocusObserved(second)).toBe(true);
    });

    it("returns focus to the previous element when the trigger unmounts while open", async () => {
      function Test() {
        const [open, setOpen] = React.useState(false);
        const [showTrigger, setShowTrigger] = React.useState(true);
        return (
          <>
            <Pressable accessibilityRole="button">
              <Text>Focus fallback</Text>
            </Pressable>
            <Popover.Root
              open={open}
              onOpenChange={(next) => {
                if (next) setShowTrigger(false);
                setOpen(next);
              }}
            >
              {showTrigger && (
                <Popover.Trigger onPointerDown={(event) => event.preventDefault()}>
                  Disappearing trigger
                </Popover.Trigger>
              )}
              <Content>
                <Text>Content</Text>
                <Popover.Close>Close</Popover.Close>
              </Content>
            </Popover.Root>
          </>
        );
      }
      await renderUnderPortalHost(<Test />);
      const fallback = button("Focus fallback");
      await fireEvent.press(fallback);
      await focus(fallback);
      const trigger = button("Disappearing trigger");
      const host = nativePublicHost(trigger);
      // Fabric exposes host connectivity. The renderer's host does not.
      Object.defineProperty(host, "isConnected", {
        configurable: true,
        get: () => screen.queryByRole("button", { name: "Disappearing trigger" }) !== null,
      });
      await nativeBubble(trigger, "onPointerDown", { nativeEvent: { pointerType: "mouse" } });
      await fireEvent.press(trigger);
      expect(screen.queryByRole("button", { name: "Disappearing trigger" })).toBeNull();
      expect(screen.getByText("Content")).toBeVisible();
      await closePopup("Close", "popup");
      expect(nativeFocusObserved(fallback)).toBe(true);
    });
  });

  describe.each([
    { name: "contained triggers" },
    { name: "detached triggers" },
    { name: "multiple detached triggers" },
  ])("when using $name", () => {
    describe("nested popup interactions", () => {
      it("returns focus through nested programmatic popovers in close order", async () => {
        function Test() {
          const [childOpen, setChildOpen] = React.useState(false);
          return (
            <Popover.Root>
              <Popover.Trigger>Parent trigger</Popover.Trigger>
              <Content id="parent-popup">
                <Pressable accessibilityRole="button" onPress={() => setChildOpen(true)}>
                  <Text>Open child programmatically</Text>
                </Pressable>
                <Popover.Root
                  open={childOpen}
                  triggerId="child-reference"
                  onOpenChange={setChildOpen}
                >
                  <Popover.Trigger id="child-reference">Child reference</Popover.Trigger>
                  <Content id="child-popup">
                    <Popover.Close>Close child</Popover.Close>
                  </Content>
                </Popover.Root>
                <Popover.Close>Close parent</Popover.Close>
              </Content>
            </Popover.Root>
          );
        }
        await renderUnderPortalHost(<Test />);
        const parent = button("Parent trigger");
        await focus(parent);
        await fireEvent.press(parent);
        await placeNestedFixturePopover("Parent trigger", "parent-popup");
        const opener = button("Open child programmatically");
        await focus(opener);
        await fireEvent.press(opener);
        await placeNestedFixturePopover("Child reference", "child-popup");
        await closePopup("Close child", "child-popup");
        expect(nativeFocusObserved(opener)).toBe(true);
        expect(screen.getByTestId("parent-popup")).toBeVisible();
        await closePopup("Close parent", "parent-popup");
        expect(nativeFocusObserved(parent)).toBe(true);
      });
    });
  });

  describe("after a close from a trigger", () => {
    it("returns focus to that trigger when a later open started from the body", async () => {
      function Test() {
        const [open, setOpen] = React.useState(false);
        return (
          <>
            <Pressable accessibilityRole="button" focusable={false} onPress={() => setOpen(true)}>
              <Text>Open externally</Text>
            </Pressable>
            <Popover.Root open={open} onOpenChange={setOpen}>
              <Popover.Trigger>Trigger A</Popover.Trigger>
              <Popover.Trigger>Trigger B</Popover.Trigger>
              <Content>Content</Content>
            </Popover.Root>
            <Popover.Root>
              <Popover.Trigger>Other popover</Popover.Trigger>
              <Content id="other-popup">Other content</Content>
            </Popover.Root>
          </>
        );
      }
      await renderUnderPortalHost(<Test />);
      const trigger = button("Trigger A");
      const other = button("Other popover");
      await focus(trigger);
      await fireEvent.press(trigger);
      await placeNestedFixturePopover("Trigger A", "popup");
      await closePopup("Trigger A", "popup");
      await blur(trigger);
      await focus(other);
      await fireEvent.press(other);
      await placeNestedFixturePopover("Other popover", "other-popup");
      await closePopup("Other popover", "other-popup");
      await blur(other);

      await fireEvent.press(button("Open externally"));
      const popup = screen.getByTestId("popup", { includeHiddenElements: true });
      await waitFor(() => expect(nativeFocusObserved(popup)).toBe(true));
      expect(popup).toBeVisible();
      await nativeEscape(popup);
      await waitFor(() =>
        expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull(),
      );
      await flushOverlayCloseFocus();
      expect(nativeFocusObserved(trigger)).toBe(true);
    });
  });
});
