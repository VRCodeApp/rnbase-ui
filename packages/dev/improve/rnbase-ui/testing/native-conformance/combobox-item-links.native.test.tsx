import { Combobox } from "@rnbase-ui/react/combobox";
import { host } from "@rnbase-ui/react/host";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";

const { collectionKeyEvent } = require("#collection-fixture");
const { renderFixture } = require("#fixture");
const { nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

const Anchor = host("a");
const address = "https://example.com/somewhere";

function itemClick(handler?: NonNullable<Combobox.Item.Props["onClick"]>) {
  return jest.fn(handler);
}

function renderItems({
  href,
  rootProps,
  itemProps,
  itemRender = <Anchor href={href} />,
  initiallyOpen = true,
}: {
  href?: string;
  rootProps?: Combobox.Root.Props<string>;
  itemProps?: Combobox.Item.Props;
  itemRender?: Combobox.Item.Props["render"];
  initiallyOpen?: boolean;
} = {}) {
  const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined).mockClear();
  const onValueChange = jest.fn<
    void,
    Parameters<NonNullable<Combobox.Root.Props<string>["onValueChange"]>>
  >();
  const onOpenChange = jest.fn<
    void,
    Parameters<NonNullable<Combobox.Root.Props<string>["onOpenChange"]>>
  >();
  const onClick = itemClick();
  const view = renderComboboxEditing(
    renderFixture,
    <Combobox.Root
      defaultOpen={initiallyOpen}
      onValueChange={onValueChange}
      onOpenChange={onOpenChange}
      {...rootProps}
    >
      <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
      {!initiallyOpen && <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>}
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.List testID="list">
              <Combobox.Item
                value="one"
                testID="one"
                onClick={onClick}
                {...itemProps}
                render={itemRender}
              >
                one
              </Combobox.Item>
              <Combobox.Item value="two" testID="two">
                two
              </Combobox.Item>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>,
  );
  return { openURL, onValueChange, onOpenChange, onClick, view };
}

async function sendPointer(
  target: ReturnType<typeof screen.getByTestId>,
  type: "pointerDown" | "pointerMove" | "pointerUp" | "press",
) {
  const host = nativePublicHost(target);
  const event = collectionKeyEvent({
    target: host,
    currentTarget: host,
    pointerType: "mouse",
    pointerId: 10,
    isPrimary: true,
    button: 0,
    buttons: type === "pointerDown" || type === "pointerMove" ? 1 : 0,
  });
  event.type = event.nativeEvent.type = type.toLowerCase();
  if (type === "pointerDown" && target.props.onPointerDownCapture) {
    await fireEvent(target, "pointerDownCapture", event);
  }
  if (!event.propagationStopped) await fireEvent(target, type, event);
  return event;
}

function expectOpenWithoutSelection() {
  expect(screen.getByTestId("input")).toHaveDisplayValue("");
  expect(screen.getByTestId("list")).toBeOnTheScreen();
  expect(screen.getByTestId("one")).toHaveProp(
    "accessibilityState",
    expect.objectContaining({ selected: false }),
  );
}

describe("<Combobox.Item />", () => {
  describe("link handling", () => {
    it("clicking a link inside an item does not select or close (anchor with href)", async () => {
      const onAnchorPress = jest.fn();
      const { view, openURL, onClick, onValueChange, onOpenChange } = renderItems({
        itemRender: <Anchor href={address} onPress={onAnchorPress} />,
      });
      const { user } = await view;
      const option = screen.getByRole("option", { name: "one" });
      expect(screen.getByTestId("one")).toBe(option);
      await user.press(option);

      expect(onAnchorPress).toHaveBeenCalledTimes(1);
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onClick.mock.lastCall?.[0]).toBe(onAnchorPress.mock.lastCall?.[0]);
      expect(openURL.mock.calls).toEqual([[address]]);
      expectOpenWithoutSelection();
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("clicking an anchor without href behaves like normal item (selects and closes)", async () => {
      const { view, openURL, onClick, onValueChange, onOpenChange } = renderItems();
      await view;
      const option = screen.getByRole("option", { name: "one" });
      const event = await sendPointer(option, "press");

      expect(onClick.mock.calls).toEqual([[event]]);
      expect(onValueChange.mock.calls).toEqual([
        ["one", expect.objectContaining({ reason: "item-press" })],
      ]);
      expect(onValueChange.mock.lastCall?.[1].event).toBe(event.nativeEvent);
      expect(onOpenChange.mock.calls).toEqual([
        [false, expect.objectContaining({ reason: "item-press" })],
      ]);
      expect(onOpenChange.mock.lastCall?.[1].event).toBe(event.nativeEvent);
      expect(screen.getByTestId("input")).toHaveDisplayValue("one");
      await waitFor(() => expect(screen.queryByTestId("list")).toBeNull());
      expect(openURL).not.toHaveBeenCalled();
    });

    it("keeps option activation for an anchor with only a document fragment", async () => {
      const { view, openURL, onValueChange } = renderItems({ href: "#section" });
      await view;
      const event = await sendPointer(screen.getByTestId("one"), "press");

      expect(onValueChange.mock.calls).toEqual([
        ["one", expect.objectContaining({ reason: "item-press" })],
      ]);
      expect(onValueChange.mock.lastCall?.[1].event).toBe(event.nativeEvent);
      expect(screen.getByTestId("input")).toHaveDisplayValue("one");
      await waitFor(() => expect(screen.queryByTestId("list")).toBeNull());
      expect(openURL).not.toHaveBeenCalled();
    });

    it("activates the highlighted render callback anchor with the editor's Enter event", async () => {
      const { view, openURL, onClick, onValueChange, onOpenChange } = renderItems({
        itemRender: (props) => <Anchor {...props} href={address} />,
      });
      await view;
      const input = screen.getByTestId("input");
      await focusComboboxHost(input);
      await comboboxKeyDown(input, { key: "ArrowDown" });
      const option = screen.getByTestId("one");
      const optionHost = nativePublicHost(option);
      expect(option).toHaveProp("data-highlighted", "");
      const enter = await comboboxKeyDown(input, { key: "Enter" });

      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onClick.mock.lastCall?.[0].nativeEvent).toBe(enter.nativeEvent);
      expect(onClick.mock.lastCall?.[0].currentTarget).toBe(optionHost);
      expect(openURL.mock.calls).toEqual([[address]]);
      expectOpenWithoutSelection();
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it.each(["accessibilityAction", "accessibilityTap"] as const)(
      "delegates the option's %s to the same anchor default once",
      async (type) => {
        const { view, openURL, onClick, onValueChange, onOpenChange } = renderItems({
          href: address,
        });
        await view;
        const option = screen.getByTestId("one");
        const host = nativePublicHost(option);
        const event = collectionKeyEvent({
          target: host,
          currentTarget: host,
          actionName: "activate",
        });
        event.type = event.nativeEvent.type = "accessibilityaction";
        if (type === "accessibilityAction") await fireEvent(option, type, event);
        else await fireEvent(option, type);

        expect(openURL.mock.calls).toEqual([[address]]);
        expect(onClick).toHaveBeenCalledTimes(1);
        if (type === "accessibilityAction") expect(onClick.mock.lastCall?.[0]).toBe(event);
        else expect(onClick.mock.lastCall?.[0].nativeEvent).toEqual({ actionName: "activate" });
        expectOpenWithoutSelection();
        expect(onValueChange).not.toHaveBeenCalled();
        expect(onOpenChange).not.toHaveBeenCalled();
      },
    );

    it.each(["preventDefault", "preventBaseUIHandler"] as const)(
      "honors %s on a controlled link's press and keeps the same option host",
      async (veto) => {
        const onClick = itemClick((event) => event[veto]());
        const { view, openURL, onValueChange, onOpenChange } = renderItems({
          rootProps: { open: true, value: "two", inputValue: "" },
          itemProps: { onClick },
          itemRender: (props) => <Anchor {...props} href={address} />,
        });
        await view;
        const option = screen.getByTestId("one");
        const event = await sendPointer(option, "press");

        expect(onClick.mock.calls).toEqual([[event]]);
        expect(openURL.mock.calls).toEqual(veto === "preventDefault" ? [] : [[address]]);
        expectOpenWithoutSelection();
        expect(screen.getByTestId("one")).toBe(option);
        expect(screen.getByTestId("two")).toHaveProp(
          "accessibilityState",
          expect.objectContaining({ selected: true }),
        );
        expect(onValueChange).not.toHaveBeenCalled();
        expect(onOpenChange).not.toHaveBeenCalled();
      },
    );

    it.each(["item", "root"] as const)("ignores presses when disabled by the %s", async (owner) => {
      const { view, openURL, onClick, onValueChange, onOpenChange } = renderItems({
        href: address,
        rootProps: owner === "root" ? { disabled: true } : undefined,
        itemProps: owner === "item" ? { disabled: true } : undefined,
      });
      await view;
      const option = screen.getByTestId("one");
      expect(option).toHaveProp("accessibilityState", expect.objectContaining({ disabled: true }));
      await sendPointer(option, "press");

      expectOpenWithoutSelection();
      expect(openURL).not.toHaveBeenCalled();
      expect(onClick).not.toHaveBeenCalled();
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("does not activate a link entered during a held trigger drag", async () => {
      const { view, openURL, onClick, onValueChange, onOpenChange } = renderItems({
        href: address,
        initiallyOpen: false,
      });
      await view;
      const triggerPress = await sendPointer(screen.getByTestId("trigger"), "pointerDown");
      const option = await screen.findByTestId("one");
      await sendPointer(option, "pointerMove");
      expect(option).toHaveProp("data-highlighted", "");
      await sendPointer(option, "pointerUp");
      await sendPointer(option, "press");

      expectOpenWithoutSelection();
      expect(onOpenChange.mock.calls).toEqual([
        [true, expect.objectContaining({ reason: "trigger-press" })],
      ]);
      expect(onOpenChange.mock.lastCall?.[1].event).toBe(triggerPress.nativeEvent);
      expect(openURL).not.toHaveBeenCalled();
      expect(onClick).not.toHaveBeenCalled();
      expect(onValueChange).not.toHaveBeenCalled();

      await sendPointer(option, "pointerDown");
      await sendPointer(option, "pointerUp");
      await sendPointer(option, "press");
      expect(openURL.mock.calls).toEqual([[address]]);
      expect(onClick).toHaveBeenCalledTimes(1);
      expectOpenWithoutSelection();
    });
  });
});
