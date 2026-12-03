import * as React from "react";
import { Popover } from "@rnbase-ui/react/popover";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Text, View } from "react-native";
import {
  flushOverlayCloseFocus,
  measureNestedFixtureAnchor,
  nativePointer,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

type Instant = Popover.Popup.State["instant"];
const hidden = { includeHiddenElements: true };

afterAll(flushOverlayCloseFocus);

describe("<Popover.Root /> › multiple detached triggers", () => {
  it("does not apply the trigger-change instant to a prop-driven close after a switch", async () => {
    const endingInstants: Instant[] = [];
    const changes = jest.fn();
    const controls: {
      setOpen?: (value: boolean) => void;
      setTrigger?: (value: string) => void;
    } = {};
    const first = React.createRef<React.ComponentRef<typeof Popover.Trigger>>();
    const second = React.createRef<React.ComponentRef<typeof Popover.Trigger>>();
    function Example() {
      const [open, setOpen] = React.useState(false);
      const [triggerId, setTrigger] = React.useState<string | null>(null);
      controls.setOpen = setOpen;
      controls.setTrigger = setTrigger;
      return (
        <Popover.Root
          open={open}
          triggerId={triggerId}
          onOpenChange={(next, details) => {
            changes(next, details.reason, details.trigger);
            if (next) setTrigger(details.trigger === first.current ? "t1" : "t2");
            setOpen(next);
          }}
        >
          <Popover.Trigger ref={first} id="t1">
            Trigger 1
          </Popover.Trigger>
          <Popover.Trigger ref={second} id="t2">
            Trigger 2
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner testID="popup-positioner">
              <Popover.Popup
                testID="popup"
                render={(props, state) => {
                  if (state.transitionStatus === "ending") endingInstants.push(state.instant);
                  return <View {...props} />;
                }}
              >
                <Text>Content</Text>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      );
    }
    await renderUnderPortalHost(<Example />);
    const firstButton = screen.getByRole("button", { name: "Trigger 1" });
    const secondButton = screen.getByRole("button", { name: "Trigger 2" });
    measureNestedFixtureAnchor(firstButton);
    measureNestedFixtureAnchor(secondButton);
    await fireEvent.press(firstButton);
    await placeNestedFixturePopover("Trigger 1", "popup");
    expect(changes.mock.calls).toEqual([[true, "trigger-press", first.current]]);
    expect(firstButton).toHaveProp(
      "accessibilityState",
      expect.objectContaining({ expanded: true }),
    );

    await act(() => controls.setTrigger!("t2"));
    await placeNestedFixturePopover("Trigger 2", "popup");
    await waitFor(() =>
      expect(screen.getByTestId("popup")).toHaveProp("data-instant", "trigger-change"),
    );
    expect(secondButton).toHaveProp(
      "accessibilityState",
      expect.objectContaining({ expanded: true }),
    );

    endingInstants.length = 0;
    await act(() => controls.setOpen!(false));
    await waitFor(() => expect(endingInstants.length).toBeGreaterThan(0));
    expect(endingInstants).not.toContain("trigger-change");
    await waitFor(() => expect(screen.queryByTestId("popup", hidden)).toBeNull());
    await act(() => controls.setOpen!(true));
    await placeNestedFixturePopover("Trigger 2", "popup");
    expect(screen.getByTestId("popup")).not.toHaveProp("data-instant");
    expect(secondButton).toHaveProp(
      "accessibilityState",
      expect.objectContaining({ expanded: true }),
    );
    expect(changes.mock.calls).toEqual([[true, "trigger-press", first.current]]);
  });

  async function renderHoverDetachedTriggers(popupChildren?: React.ReactNode) {
    const handle = Popover.createHandle<number>();
    const actionsRef = React.createRef<Popover.Root.Actions>();
    const endingInstants: Instant[] = [];
    const onOpenChange = jest.fn<void, [boolean, Popover.Root.ChangeEventDetails]>();
    await renderUnderPortalHost(
      <>
        <Popover.Trigger handle={handle} payload={1} openOnHover delay={0}>
          Trigger 1
        </Popover.Trigger>
        <Popover.Trigger handle={handle} payload={2} openOnHover delay={0}>
          Trigger 2
        </Popover.Trigger>
        <Popover.Root
          handle={handle}
          actionsRef={actionsRef}
          onOpenChange={(open, details) => {
            if (!open) details.preventUnmountOnClose();
            onOpenChange(open, details);
          }}
        >
          {({ payload }) => (
            <Popover.Portal>
              <Popover.Positioner testID="popup-positioner">
                <Popover.Popup
                  testID="popup"
                  render={(props, state) => {
                    if (state.transitionStatus === "ending") endingInstants.push(state.instant);
                    return <View {...props} />;
                  }}
                >
                  <Text testID="content">{payload}</Text>
                  {popupChildren}
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          )}
        </Popover.Root>
      </>,
    );
    const first = screen.getByRole("button", { name: "Trigger 1" });
    const second = screen.getByRole("button", { name: "Trigger 2" });
    await nativePointer(first, "pointerEnter");
    await placeNestedFixturePopover("Trigger 1", "popup");
    expect(screen.getByTestId("content")).toHaveTextContent(/^1$/);
    await nativePointer(first, "pointerLeave", { relatedTarget: second });
    await nativePointer(second, "pointerEnter");
    await placeNestedFixturePopover("Trigger 2", "popup");
    expect(screen.getByTestId("content")).toHaveTextContent(/^2$/);
    const popup = screen.getByTestId("popup");
    await waitFor(() => expect(popup).toHaveProp("data-instant", "trigger-change"));
    endingInstants.length = 0;
    return { actionsRef, first, second, popup, endingInstants, onOpenChange };
  }

  async function assertClosing(
    fixture: Awaited<ReturnType<typeof renderHoverDetachedTriggers>>,
    reason: string,
  ) {
    const { actionsRef, popup, endingInstants, onOpenChange } = fixture;
    await waitFor(() => expect(popup).toHaveProp("data-ending-style", ""));
    expect(endingInstants.length).toBeGreaterThan(0);
    expect(endingInstants).not.toContain("trigger-change");
    expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.objectContaining({ reason }));
    await act(() => actionsRef.current!.unmount());
    expect(screen.queryByTestId("popup", hidden)).toBeNull();
  }

  it("does not apply the trigger-change instant to a hover close after switching triggers", async () => {
    const fixture = await renderHoverDetachedTriggers();
    await nativePointer(fixture.second, "pointerLeave");
    await assertClosing(fixture, "trigger-hover");
  });

  it("does not apply the trigger-change instant to a non-hover close after switching triggers", async () => {
    const fixture = await renderHoverDetachedTriggers(<Popover.Close>Close</Popover.Close>);
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    await assertClosing(fixture, "close-press");
  });

  it("does not apply the trigger-change instant after switching back to the original trigger", async () => {
    const fixture = await renderHoverDetachedTriggers();
    await nativePointer(fixture.second, "pointerLeave", { relatedTarget: fixture.first });
    await nativePointer(fixture.first, "pointerEnter");
    await placeNestedFixturePopover("Trigger 1", "popup");
    expect(screen.getByTestId("content")).toHaveTextContent(/^1$/);
    expect(fixture.popup).toHaveProp("data-instant", "trigger-change");
    fixture.endingInstants.length = 0;

    await nativePointer(fixture.first, "pointerLeave");
    await assertClosing(fixture, "trigger-hover");
  });
});
