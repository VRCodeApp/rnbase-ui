import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Popover } from "@rnbase-ui/react/popover";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { renderUnderPortalHost } from "#overlay-fixture";

// TalkBack and VoiceOver activate a Button without a click that bubbles to the portal host.
describe.each([
  [
    "accessibility action",
    (host: Parameters<typeof fireEvent>[0]) =>
      fireEvent(host, "accessibilityAction", { nativeEvent: { actionName: "activate" } }),
  ],
  [
    "accessibility tap",
    (host: Parameters<typeof fireEvent>[0]) => fireEvent(host, "accessibilityTap"),
  ],
])("native %s around a popover", (_, activate) => {
  async function renderPopover(outsideClick = () => {}) {
    const changes = jest.fn<void, [boolean, { reason: string }]>();
    const inside = jest.fn();
    await renderUnderPortalHost(
      <React.Fragment>
        <Button testID="outside" onClick={outsideClick}>
          <Text>Outside</Text>
        </Button>
        <Popover.Root defaultOpen onOpenChange={changes}>
          <Popover.Trigger testID="trigger">
            <Text>Trigger</Text>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup testID="popup">
                <Button testID="inside" onClick={inside}>
                  <Text>Inside</Text>
                </Button>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </React.Fragment>,
    );
    const press = (testID: string) =>
      act(async () => {
        await activate(screen.getByTestId(testID, { includeHiddenElements: true }));
        await new Promise((resolve) => requestAnimationFrame(resolve));
      });
    return {
      inside,
      press,
      changes: () => changes.mock.calls.map(([open, details]) => [open, details.reason]),
    };
  }

  it("dismisses once for a Button outside, after running it", async () => {
    const order: string[] = [];
    const popover = await renderPopover(() => {
      order.push(
        screen.queryByTestId("popup", { includeHiddenElements: true }) ? "open" : "closed",
      );
    });
    await popover.press("outside");
    expect(order).toEqual(["open"]);
    expect(popover.changes()).toEqual([[false, "outside-press"]]);
    expect(screen.queryByTestId("popup")).toBeNull();
  });

  it("stays open for a Button inside", async () => {
    const popover = await renderPopover();
    await popover.press("inside");
    expect(popover.inside).toHaveBeenCalledTimes(1);
    expect(popover.changes()).toEqual([]);
  });

  it("leaves the trigger to toggle the popover itself", async () => {
    const popover = await renderPopover();
    await popover.press("trigger");
    expect(popover.changes()).toEqual([[false, "trigger-press"]]);
  });

  // A Dialog has no Positioner, so only the portal says which Buttons are inside it.
  it("keeps a nonmodal dialog open for its own Button and dismisses it for one outside", async () => {
    const changes = jest.fn<void, [boolean, { reason: string }]>();
    await renderUnderPortalHost(
      <React.Fragment>
        <Button testID="outside" onClick={() => {}}>
          <Text>Outside</Text>
        </Button>
        <Dialog.Root defaultOpen modal={false} onOpenChange={changes}>
          <Dialog.Portal>
            <Dialog.Popup>
              <Button testID="inside" onClick={() => {}}>
                <Text>Inside</Text>
              </Button>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </React.Fragment>,
    );
    const press = (testID: string) =>
      act(async () => {
        await activate(screen.getByTestId(testID, { includeHiddenElements: true }));
      });
    await press("inside");
    expect(changes).not.toHaveBeenCalled();
    await press("outside");
    expect(changes.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
      [false, "outside-press"],
    ]);
  });

  it("closes only a nested popover for a Button in its parent", async () => {
    const parent = jest.fn();
    const child = jest.fn<void, [boolean, { reason: string }]>();
    await renderUnderPortalHost(
      <Popover.Root defaultOpen onOpenChange={parent}>
        <Popover.Trigger>
          <Text>Parent</Text>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup>
              <Button testID="in-parent" onClick={() => {}}>
                <Text>In parent</Text>
              </Button>
              <Popover.Root defaultOpen onOpenChange={child}>
                <Popover.Trigger>
                  <Text>Child</Text>
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner>
                    <Popover.Popup>
                      <Button testID="in-child" onClick={() => {}}>
                        <Text>In child</Text>
                      </Button>
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );
    const press = (testID: string) =>
      act(async () => {
        await activate(screen.getByTestId(testID, { includeHiddenElements: true }));
        await new Promise((resolve) => requestAnimationFrame(resolve));
      });
    await press("in-child");
    expect(child).not.toHaveBeenCalled();
    await press("in-parent");
    expect(child.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
      [false, "outside-press"],
    ]);
    expect(parent).not.toHaveBeenCalled();
  });
});
