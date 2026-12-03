import { dirname, join } from "node:path";
import { Select } from "@rnbase-ui/react/select";
import { act, screen, userEvent, waitFor } from "@testing-library/react-native";
import * as React from "react";
import { Pressable, Text, TextInput, View } from "react-native";

const {
  expectSelectKeyboardFocus,
  focusSelectKeyboardHost,
  renderSelectKeyboardFixture,
  selectKeyboard,
  selectKeyboardPointer,
  selectKeyboardRef,
} = require("#select-keyboard-fixture");
const { queryNativeRole, renderFixture } = require("#fixture");
const { useSelectRootContext } = require(
  join(
    dirname(require.resolve("@rnbase-ui/react/package.json")),
    "dist/native/select/root/SelectRootContext.js",
  ),
);

type Close = Select.Root.Props<string>["onOpenChange"];

function popup() {
  return screen.getByTestId("popup", { includeHiddenElements: true });
}

function trigger() {
  return screen.getByTestId("trigger", { includeHiddenElements: true });
}

function Scenario({
  record,
  onOpenChange,
  controlled = false,
  actionsRef,
  holdClose = false,
}: {
  record?: (state: Select.Popup.State) => void;
  onOpenChange?: Close;
  controlled?: boolean;
  actionsRef?: React.RefObject<Select.Root.Actions | null>;
  holdClose?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      {controlled && (
        <>
          <Pressable testID="external-open" onPress={() => setOpen(true)}>
            <Text>Open externally</Text>
          </Pressable>
          <Pressable testID="external-close" onPress={() => setOpen(false)}>
            <Text>Close externally</Text>
          </Pressable>
        </>
      )}
      <Select.Root
        open={controlled ? open : undefined}
        actionsRef={actionsRef}
        onOpenChange={(nextOpen, details) => {
          if (!nextOpen && holdClose) details.preventUnmountOnClose();
          onOpenChange?.(nextOpen, details);
          if (controlled && !details.isCanceled) setOpen(nextOpen);
        }}
      >
        <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner testID="positioner" alignItemWithTrigger={false}>
            <Select.Popup
              testID="popup"
              ref={selectKeyboardRef("popup")}
              style={(state) => {
                record?.(state);
                return undefined;
              }}
            >
              <Select.Item value="a" testID="item-a" ref={selectKeyboardRef("item-a")}>
                a
              </Select.Item>
              <Select.Item value="b" testID="item-b" ref={selectKeyboardRef("item-b")}>
                b
              </Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </>
  );
}

async function openWithKeyboard() {
  await focusSelectKeyboardHost(trigger());
  await selectKeyboard("{Enter}", trigger);
  expect(popup()).toHaveProp("data-open", "");
}

async function openWithMouse(user: ReturnType<typeof userEvent.setup>) {
  await selectKeyboardPointer(trigger(), "pointerDown");
  await user.press(trigger());
  expect(popup()).toHaveProp("data-open", "");
  expect(popup()).not.toHaveProp("data-instant");
}

describe("<Select.Root />", () => {
  describe("prop: actionsRef", () => {
    it("unmounts the select when the `unmount` method is called", async () => {
      const actionsRef = { current: { unmount: jest.fn(), close: jest.fn() } };
      const onOpenChange = jest.fn<void, Parameters<NonNullable<Close>>>((_open, details) =>
        details.preventUnmountOnClose(),
      );
      await renderSelectKeyboardFixture(
        renderFixture,
        <Select.Root actionsRef={actionsRef} onOpenChange={onOpenChange}>
          <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
            Open
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup testID="popup">
                <Select.Item>1</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      await selectKeyboardPointer(trigger(), "press", { pointerType: "touch" });
      const list = queryNativeRole("getByRole", "list");
      expect(list).toHaveProp("data-open", "");

      await selectKeyboardPointer(trigger(), "press", { pointerType: "touch" });
      expect(onOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
        [true, "trigger-press"],
        [false, "trigger-press"],
      ]);
      expect(queryNativeRole("getByRole", "list", { includeHiddenElements: true })).toBe(list);
      expect(list).toHaveProp("data-closed", "");

      await act(async () => {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        actionsRef.current.unmount();
      });
      await waitFor(() => {
        expect(queryNativeRole("queryByRole", "list", { includeHiddenElements: true })).toBeNull();
      });
    });

    it("does not leave a tabbable option while closed and kept mounted after tabbing out", async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      const onOpenChange = jest.fn<void, Parameters<NonNullable<Close>>>((open, details) => {
        if (!open) details.preventUnmountOnClose();
      });
      await renderSelectKeyboardFixture(
        renderFixture,
        <View>
          <TextInput />
          <Select.Root
            defaultValue="1"
            modal={false}
            actionsRef={actionsRef}
            onOpenChange={onOpenChange}
          >
            <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
              Open
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup testID="popup" ref={selectKeyboardRef("popup")}>
                  <Select.Item value="1" testID="first-item" ref={selectKeyboardRef("first-item")}>
                    1
                  </Select.Item>
                  <Select.Item
                    value="2"
                    testID="second-item"
                    ref={selectKeyboardRef("second-item")}
                    focusable
                  >
                    2
                  </Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
          <TextInput testID="after" ref={selectKeyboardRef("after")} />
        </View>,
      );

      await selectKeyboardPointer(trigger(), "press", { pointerType: "touch" });
      const option = screen.getByRole("option", { name: "1" });
      await focusSelectKeyboardHost(option);
      expectSelectKeyboardFocus(option);
      expect(option).toHaveProp("focusable", true);

      await selectKeyboard("{Tab}");
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({
          reason: "focus-out",
          event: expect.objectContaining({ key: "Tab" }),
        }),
      );
      expect(popup()).toHaveProp("data-ending-style", "");
      expect(popup()).not.toHaveProp("data-open");
      expect(screen.getByTestId("first-item", { includeHiddenElements: true })).toBe(option);
      expect(option).toHaveProp("focusable", false);
      expect(screen.getByTestId("second-item", { includeHiddenElements: true })).toHaveProp(
        "focusable",
        false,
      );

      const after = screen.getByTestId("after");
      await focusSelectKeyboardHost(after);
      expectSelectKeyboardFocus(after);
      await act(() => actionsRef.current?.unmount());
      expectSelectKeyboardFocus(after);
    });
  });

  describe("closing", () => {
    it("does not notify the interactions of a close that onOpenChange cancels", async () => {
      let cancelClose = true;
      const onOpenChange = jest.fn((open: boolean, details: Select.Root.ChangeEventDetails) => {
        if (!open && cancelClose) details.cancel();
      });
      const handleInteractionOpenChange = jest.fn();

      function InteractionOpenChangeListener() {
        const store = useSelectRootContext();
        React.useEffect(() => {
          store.context.events.on("openChange", handleInteractionOpenChange);
          return () => store.context.events.off("openChange", handleInteractionOpenChange);
        }, [store]);
        return null;
      }

      await renderSelectKeyboardFixture(
        renderFixture,
        <Select.Root defaultOpen onOpenChange={onOpenChange}>
          <InteractionOpenChangeListener />
          <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup testID="popup" ref={selectKeyboardRef("popup")}>
                <Select.Item value="a">a</Select.Item>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );

      expect(await queryNativeRole("findByRole", "list")).toBe(popup());
      await selectKeyboard("{Escape}", popup);
      expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything());
      expect(queryNativeRole("getByRole", "list")).toHaveProp("data-open", "");
      expect(handleInteractionOpenChange).not.toHaveBeenCalled();

      cancelClose = false;
      await selectKeyboard("{Escape}", popup);
      expect(handleInteractionOpenChange).toHaveBeenCalledTimes(1);
      expect(handleInteractionOpenChange).toHaveBeenCalledWith(
        expect.objectContaining({ open: false, reason: "escape-key" }),
      );
    });
  });
});

describe("<Select.Popup />", () => {
  describe("data-instant", () => {
    it('is "dismiss" when Escape closes the popup', async () => {
      const record = jest.fn<void, [Select.Popup.State]>();
      const onOpenChange = jest.fn();
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Scenario record={record} onOpenChange={onOpenChange} />,
      );
      await openWithMouse(user);
      record.mockClear();

      await selectKeyboard("{Escape}", popup);

      expect(popup()).not.toHaveProp("data-open");
      expect(record.mock.calls.find(([state]) => !state.open)?.[0].instant).toBe("dismiss");
      expect(onOpenChange).toHaveBeenCalledTimes(2);
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "escape-key" }),
      );
    });

    it('is "click" on the popup and the positioner when a keyboard press on the trigger opens the popup', async () => {
      const onOpenChange = jest.fn();
      await renderSelectKeyboardFixture(renderFixture, <Scenario onOpenChange={onOpenChange} />);
      await openWithKeyboard();

      expect(popup()).toHaveProp("data-instant", "click");
      expect(screen.getByTestId("positioner")).toHaveProp("data-instant", "click");
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenLastCalledWith(
        true,
        expect.objectContaining({
          reason: "trigger-press",
          event: expect.objectContaining({ key: "Enter", type: "keydown" }),
        }),
      );
    });

    it('is "click" when a keyboard press on an item closes the popup', async () => {
      const record = jest.fn<void, [Select.Popup.State]>();
      const onOpenChange = jest.fn();
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Scenario record={record} onOpenChange={onOpenChange} />,
      );
      await openWithMouse(user);
      await selectKeyboard("{ArrowDown}", popup);
      expectSelectKeyboardFocus(screen.getByRole("option", { name: "a" }));
      record.mockClear();

      await selectKeyboard("{Enter}");

      expect(trigger()).toHaveTextContent("a");
      expect(popup()).not.toHaveProp("data-open");
      expect(record.mock.calls.find(([state]) => !state.open)?.[0].instant).toBe("click");
      expect(onOpenChange).toHaveBeenCalledTimes(2);
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({
          reason: "item-press",
          event: expect.objectContaining({ key: "Enter", type: "keydown" }),
        }),
      );
    });

    it("is absent when a mouse press on an item closes the popup", async () => {
      const record = jest.fn<void, [Select.Popup.State]>();
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Scenario record={record} />,
      );
      await openWithMouse(user);
      record.mockClear();

      const item = screen.getByRole("option", { name: "a" });
      await selectKeyboardPointer(item, "pointerDown");
      await user.press(item);

      expect(trigger()).toHaveTextContent("a");
      expect(popup()).not.toHaveProp("data-open");
      const closing = record.mock.calls.filter(([state]) => !state.open);
      expect(closing.length).toBeGreaterThan(0);
      expect(closing[0][0].instant).toBeUndefined();
    });

    it("is removed when a controlled `open` reopens the popup after a dismissal", async () => {
      const { user } = await renderSelectKeyboardFixture(renderFixture, <Scenario controlled />);
      await openWithMouse(user);
      await selectKeyboard("{Escape}", popup);
      await waitFor(() => expect(popup()).not.toBeVisible());

      await user.press(screen.getByTestId("external-open"));
      expect(popup()).toHaveProp("data-open", "");
      expect(popup()).not.toHaveProp("data-instant");
    });

    describe("controlled `open` prop", () => {
      it('stays "dismiss" when the parent accepts an Escape close', async () => {
        const actionsRef = React.createRef<Select.Root.Actions>();
        await renderSelectKeyboardFixture(
          renderFixture,
          <Scenario controlled holdClose actionsRef={actionsRef} />,
        );
        await openWithKeyboard();

        await selectKeyboard("{Escape}", popup);

        expect(popup()).toHaveProp("data-ending-style", "");
        expect(popup()).toHaveProp("data-instant", "dismiss");
        await act(() => actionsRef.current?.unmount());
      });

      it("is removed when the prop closes a popup that a keyboard press opened", async () => {
        const record = jest.fn<void, [Select.Popup.State]>();
        const { user } = await renderSelectKeyboardFixture(
          renderFixture,
          <Scenario controlled record={record} />,
        );
        await openWithKeyboard();
        expect(popup()).toHaveProp("data-instant", "click");
        record.mockClear();

        await user.press(screen.getByTestId("external-close"));

        const closing = record.mock.calls.find(([state]) => state.transitionStatus === "ending");
        expect(closing?.[0]).toEqual(expect.objectContaining({ open: false, instant: undefined }));
        expect(popup()).not.toHaveProp("data-instant");
      });

      it("is removed when the prop reopens the popup during a dismissal", async () => {
        const { user } = await renderSelectKeyboardFixture(
          renderFixture,
          <Scenario controlled holdClose />,
        );
        await openWithKeyboard();
        await selectKeyboard("{Escape}", popup);
        expect(popup()).toHaveProp("data-ending-style", "");

        await user.press(screen.getByTestId("external-open"));

        expect(popup()).toHaveProp("data-open", "");
        expect(popup()).not.toHaveProp("data-instant");
      });
    });
  });
});

it("commits one value request and one close request from an externally opened controlled Select", async () => {
  const onValueChange = jest.fn();
  const onOpenChange = jest.fn<void, Parameters<NonNullable<Close>>>((nextOpen, details) => {
    if (!nextOpen) details.cancel();
  });
  const { user } = await renderFixture(
    <Select.Root open value="a" onValueChange={onValueChange} onOpenChange={onOpenChange}>
      <Select.Trigger testID="trigger">
        <Select.Value />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner alignItemWithTrigger={false}>
          <Select.Popup testID="popup">
            <Select.Item value="a">a</Select.Item>
            <Select.Item value="b">b</Select.Item>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>,
  );

  await user.press(screen.getByRole("option", { name: "b" }));

  expect(onValueChange).toHaveBeenCalledTimes(1);
  expect(onValueChange).toHaveBeenCalledWith(
    "b",
    expect.objectContaining({ reason: "item-press" }),
  );
  expect(onOpenChange).toHaveBeenCalledTimes(1);
  expect(onOpenChange).toHaveBeenCalledWith(
    false,
    expect.objectContaining({ reason: "item-press", isCanceled: true }),
  );
  expect(onOpenChange.mock.calls[0][1].event).toBe(onValueChange.mock.calls[0][1].event);
  expect(trigger()).toHaveTextContent("a");
  expect(popup()).toHaveProp("data-open", "");
  expect(screen.getByRole("option", { name: "a" })).toHaveProp("data-selected", "");
});
