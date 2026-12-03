import * as React from "react";
import { Select } from "@rnbase-ui/react/select";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Pressable } from "react-native";

const { renderFixture, queryNativeRole } = require("#fixture");
const {
  expectSelectKeyboardFocus,
  renderSelectKeyboardFixture,
  selectKeyboardPointer,
  selectKeyboardRef,
} = require("#select-keyboard-fixture");
const { collectionKeyEvent } = require("#collection-fixture");

const host = (testID: string) => screen.getByTestId(testID, { includeHiddenElements: true });
type ItemClick = NonNullable<Select.Item.Props["onClick"]>;
const anchor = {
  measureInWindow(receive: (x: number, y: number, width: number, height: number) => void) {
    receive(40, 96, 108, 30);
  },
};

describe("<Select.Item />", () => {
  describe("quick selection", () => {
    it("should not select on mouseup that follows a touch interaction", async () => {
      const itemRef = React.createRef<React.ComponentRef<typeof Select.Item>>();
      const onPressIn = jest.fn();
      const onPressOut = jest.fn();
      const onPointerUp = jest.fn();
      const onValueChange = jest.fn();
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Select.Root onValueChange={onValueChange}>
          <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
            <Select.Value testID="value" placeholder="Select font" />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner anchor={anchor}>
              <Select.Popup>
                <Select.Item
                  value="one"
                  testID="one"
                  ref={itemRef}
                  render={<Pressable onPressIn={onPressIn} onPressOut={onPressOut} />}
                >
                  one
                </Select.Item>
                <Select.Item
                  value="two"
                  testID="two"
                  ref={selectKeyboardRef("two")}
                  onPointerUp={onPointerUp}
                >
                  two
                </Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await selectKeyboardPointer(host("trigger"), "press", { pointerType: "touch" });
      await waitFor(() => expect(queryNativeRole("getByRole", "list")).toBeVisible());
      const item = host("one");
      const target = itemRef.current!;
      const bounds = [0, 0, 108, 34, 40, 100];
      Object.defineProperty(target, "measure", {
        configurable: true,
        value: (receive: (...rect: number[]) => void) => receive(...bounds),
      });

      function contact(pageY: number) {
        const touch = { identifier: 0, pageX: 52, pageY, locationX: 12, locationY: pageY - 100 };
        return {
          ...collectionKeyEvent({ target, currentTarget: target }),
          nativeEvent: { ...touch, touches: [touch], changedTouches: [touch] },
        };
      }

      await fireEvent(item, "responderGrant", contact(115));
      expect(onPressIn).toHaveBeenCalledTimes(1);
      await fireEvent(item, "responderMove", contact(174));
      expect(item.props.onResponderTerminationRequest()).toBe(true);
      await fireEvent(item, "responderTerminate", contact(174));
      await selectKeyboardPointer(host("two"), "pointerUp", { pointerType: "touch" });
      expect(onPointerUp).toHaveBeenCalledTimes(1);
      expect(onPointerUp.mock.calls[0][0].nativeEvent.pointerType).toBe("touch");
      await waitFor(() => expect(onPressOut).toHaveBeenCalledTimes(1));
      expect(onValueChange).not.toHaveBeenCalled();
      expect(host("value")).toHaveTextContent("Select font");
      expect(queryNativeRole("getByRole", "list")).toBeVisible();

      await user.press(item);
      expect(onValueChange.mock.calls).toEqual([
        ["one", expect.objectContaining({ reason: "item-press" })],
      ]);
      expect(host("value")).toHaveTextContent("one");
    });

    it("should not select item when onClick calls preventBaseUIHandler during drag-to-select", async () => {
      let cancel = true;
      const onClick = jest.fn<void, Parameters<ItemClick>>((event) => {
        if (cancel) event.preventBaseUIHandler();
      });
      const onValueChange = jest.fn();
      const onOpenChange = jest.fn();
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Select.Root defaultOpen onValueChange={onValueChange} onOpenChange={onOpenChange}>
          <Select.Trigger testID="trigger">
            <Select.Value testID="value" placeholder="Select font" />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner anchor={anchor}>
              <Select.Popup>
                <Select.Item value="one" testID="one" onClick={onClick}>
                  one
                </Select.Item>
                <Select.Item value="two">two</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      const item = host("one");
      await user.press(item);
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(host("value")).toHaveTextContent("Select font");

      const activate = { actionName: "activate" };
      await fireEvent(item, "accessibilityAction", { nativeEvent: activate, preventDefault() {} });
      expect(onClick).toHaveBeenCalledTimes(2);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(queryNativeRole("getByRole", "list")).toBeVisible();

      cancel = false;
      await fireEvent(item, "accessibilityAction", { nativeEvent: activate, preventDefault() {} });
      expect(onClick).toHaveBeenCalledTimes(3);
      expect(onValueChange.mock.calls).toEqual([
        ["one", expect.objectContaining({ reason: "item-press", event: activate })],
      ]);
      expect(onOpenChange.mock.calls).toEqual([
        [false, expect.objectContaining({ reason: "item-press", event: activate })],
      ]);
      expect(host("value")).toHaveTextContent("one");
    });
  });
});

function Option({ id, children }: { id: string; children?: React.ReactNode }) {
  return (
    <Select.Item value={id} testID={id} ref={selectKeyboardRef(id)}>
      {children ?? id}
    </Select.Item>
  );
}

function Countries({
  onValueChange,
}: {
  onValueChange?: Select.Root.Props<string>["onValueChange"];
}) {
  return (
    <Select.FilterProvider>
      <Select.Root onValueChange={onValueChange}>
        <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
          <Select.Value placeholder="Country" />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup testID="popup">
              <Select.Input
                testID="input"
                aria-label="Filter countries"
                ref={selectKeyboardRef("input")}
              />
              <Select.List>
                <Option id="au">Australia</Option>
                <Option id="fr">France</Option>
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </Select.FilterProvider>
  );
}

async function deliverMouseDown(pressure: number, detail: number) {
  const event = collectionKeyEvent({ pointerType: "mouse", width: 1, height: 1, pressure, detail });
  event.type = "pointerdown";
  event.nativeEvent.type = "pointerdown";
  await fireEvent(host("trigger"), "pointerDown", event);
}

describe("<Select.FilterProvider /> with a screen reader press", () => {
  it("does not highlight an option after an ordinary mouse press", async () => {
    const { user } = await renderSelectKeyboardFixture(renderFixture, <Countries />);
    await deliverMouseDown(0.5, 1);
    await user.press(host("trigger"));
    expectSelectKeyboardFocus(host("input"));
    expect(host("input")).not.toHaveProp("aria-activedescendant");
    expect(host("au")).not.toHaveProp("data-highlighted");
    expect(host("fr")).not.toHaveProp("data-highlighted");
  });

  it("selects an unhighlighted option pressed from the screen reader cursor", async () => {
    const onValueChange = jest.fn();
    const { user } = await renderSelectKeyboardFixture(
      renderFixture,
      <Countries onValueChange={onValueChange} />,
    );
    await deliverMouseDown(0.5, 1);
    await user.press(host("trigger"));
    expectSelectKeyboardFocus(host("input"));
    expect(host("fr")).not.toHaveProp("data-highlighted");
    const nativeEvent = { actionName: "activate" };
    await fireEvent(host("fr"), "accessibilityAction", { nativeEvent, preventDefault() {} });
    expect(onValueChange.mock.calls).toEqual([
      ["fr", expect.objectContaining({ reason: "item-press", event: nativeEvent })],
    ]);
    expect(queryNativeRole("queryByRole", "list")).toBeNull();
  });
});

describe("<Select.Trigger />", () => {
  describe("disabled state", () => {
    it("cannot be focused when disabled", async () => {
      await renderSelectKeyboardFixture(
        renderFixture,
        <Select.Root defaultValue="b">
          <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")} disabled>
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Option id="a" />
                <Option id="b" />
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );
      expect(host("trigger")).toHaveProp("data-disabled", "");
      expect(host("trigger")).toHaveProp("focusable", false);
    });
  });
});
