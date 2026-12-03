import { Combobox } from "@rnbase-ui/react/combobox";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { createRef, useState, type ComponentRef, type RefObject } from "react";
import { Pressable, Text } from "react-native";

const { renderFixture } = require("#fixture");
const { collectionKeyEvent } = require("#collection-fixture");
const { nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  comboboxKeyboard,
  expectComboboxHostFocus,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

function getPopup() {
  return screen.getByTestId("popup", { includeHiddenElements: true });
}

function getInput() {
  return screen.getByTestId("input", { includeHiddenElements: true });
}

function Scenario({
  actionsRef,
  controlled = false,
  retainClose = false,
  defaultOpen = false,
  keepMounted = false,
  onOpenChange,
  record,
}: {
  actionsRef?: RefObject<Combobox.Root.Actions | null>;
  controlled?: boolean;
  retainClose?: boolean;
  defaultOpen?: boolean;
  keepMounted?: boolean;
  onOpenChange?: Combobox.Root.Props<string>["onOpenChange"];
  record?: (state: Combobox.Popup.State) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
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
      <Combobox.Root
        items={["Apple", "Banana"]}
        actionsRef={actionsRef}
        {...(controlled ? { open } : { defaultOpen })}
        onOpenChange={(next, details) => {
          if (!next && retainClose) details.preventUnmountOnClose();
          onOpenChange?.(next, details);
          if (controlled && !details.isCanceled) setOpen(next);
        }}
      >
        <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
        <Combobox.Trigger testID="trigger" ref={comboboxEditingRef("trigger", false)}>
          Open
        </Combobox.Trigger>
        <Combobox.Portal keepMounted={keepMounted}>
          <Combobox.Positioner testID="positioner">
            <Combobox.Popup
              testID="popup"
              style={(state) => {
                if (!state.open) record?.(state);
                return undefined;
              }}
            >
              <Combobox.List>
                {(item: string) => (
                  <Combobox.Item key={item} value={item}>
                    {item}
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </>
  );
}

async function openWithKeyboard() {
  await focusComboboxHost(screen.getByTestId("trigger"));
  await comboboxKeyboard("{Enter}");
  expect(getPopup()).toHaveProp("data-open", "");
}

function expectClosed() {
  expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull();
}

describe("<Combobox.Popup />", () => {
  it("passes the close type of an item press to a finalFocus function", async () => {
    const finalFocus = jest.fn(() => false as const);
    const onOpenChange = jest.fn();
    const onValueChange = jest.fn();
    const { user } = await renderComboboxEditing(
      renderFixture,
      <Combobox.Root onOpenChange={onOpenChange} onValueChange={onValueChange}>
        <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup testID="popup" finalFocus={finalFocus}>
              <Combobox.List>
                <Combobox.Item value="a">a</Combobox.Item>
                <Combobox.Item value="b">b</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );
    const input = getInput();
    await user.press(input);
    const option = await screen.findByRole("option", { name: "a" });
    const host = nativePublicHost(option);
    const down = collectionKeyEvent({
      pointerType: "mouse",
      button: 0,
      isPrimary: true,
      target: host,
      currentTarget: host,
    });
    down.type = down.nativeEvent.type = "pointerdown";
    await fireEvent(option, "pointerDownCapture", down);
    const mouse = collectionKeyEvent({ detail: 1, target: host, currentTarget: host });
    mouse.type = mouse.nativeEvent.type = "press";

    await fireEvent(option, "press", mouse);

    await waitFor(expectClosed);
    expect(finalFocus.mock.calls).toEqual([["mouse"]]);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange.mock.lastCall?.[0]).toBe("a");
    expect(onOpenChange.mock.lastCall?.[1].event === mouse.nativeEvent).toBe(true);
    expect(onOpenChange.mock.lastCall?.[1].reason).toBe("item-press");
    expectComboboxHostFocus(input, true);

    await focusComboboxHost(input);
    await comboboxKeyDown(input, { key: "ArrowDown" });
    await screen.findByRole("option", { name: "b" });
    await comboboxKeyDown(input, { key: "ArrowDown" });
    const enter = await comboboxKeyDown(input, { key: "Enter" });

    await waitFor(expectClosed);
    expect(finalFocus.mock.calls).toEqual([["mouse"], ["keyboard"]]);
    expect(onValueChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange.mock.lastCall?.[1].event === enter.nativeEvent).toBe(true);
    expect(onOpenChange.mock.lastCall?.[1].reason).toBe("item-press");
    expectComboboxHostFocus(input, true);

    await focusComboboxHost(input);
    await comboboxKeyDown(input, { key: "ArrowDown" });
    const firstOption = await screen.findByRole("option", { name: "a" });
    await comboboxKeyDown(input, { key: "ArrowUp" });
    await waitFor(() => expect(firstOption).toHaveProp("data-highlighted", ""));
    const inputHost = nativePublicHost(input);
    const submit = collectionKeyEvent({
      text: input.props.value,
      target: inputHost,
      currentTarget: inputHost,
    });
    submit.type = submit.nativeEvent.type = "submitEditing";
    await fireEvent(input, "submitEditing", submit);

    await waitFor(expectClosed);
    expect(finalFocus.mock.calls).toEqual([["mouse"], ["keyboard"], ["keyboard"]]);
    expect(onValueChange).toHaveBeenCalledTimes(3);
    expect(onOpenChange.mock.lastCall?.[1].event === submit.nativeEvent).toBe(true);
    expectComboboxHostFocus(input, true);
  });

  it("returns focus to an explicitly provided element when the popup closes", async () => {
    const onOpenChange = jest.fn();
    const onFinalFocus = jest.fn();
    const finalFocus = createRef<ComponentRef<typeof Pressable>>();
    await renderComboboxEditing(
      renderFixture,
      <>
        <Pressable
          role="button"
          testID="final-focus"
          ref={(host) => {
            finalFocus.current = host;
            comboboxEditingRef("final-focus", false)(host);
          }}
          onFocus={onFinalFocus}
        >
          <Text>final focus</Text>
        </Pressable>
        <Combobox.Root defaultOpen onOpenChange={onOpenChange}>
          <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup testID="popup" finalFocus={finalFocus}>
                <Combobox.List>
                  <Combobox.Item value="a">a</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </>,
    );
    const destination = screen.getByTestId("final-focus", { includeHiddenElements: true });
    expect(finalFocus.current === nativePublicHost(destination)).toBe(true);
    await focusComboboxHost(getInput());
    expectComboboxHostFocus(getInput(), true);
    expectComboboxHostFocus(destination, false);

    const escape = await comboboxKeyDown(getInput(), { key: "Escape" });

    await waitFor(expectClosed);
    expectComboboxHostFocus(destination, true);
    expectComboboxHostFocus(getInput(), false);
    expect(onFinalFocus).toHaveBeenCalledTimes(1);
    expect(onFinalFocus.mock.lastCall?.[0].nativeEvent.target === finalFocus.current).toBe(true);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "escape-key" }),
    );
    expect(onOpenChange.mock.lastCall?.[1].event === escape.nativeEvent).toBe(true);
  });

  describe("data-instant", () => {
    it('is "dismiss" when Escape closes the popup', async () => {
      const record = jest.fn<void, [Combobox.Popup.State]>();
      const onOpenChange = jest.fn();
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Scenario record={record} onOpenChange={onOpenChange} />,
      );
      await user.press(getInput());
      expect(getPopup()).toHaveProp("data-open", "");
      expect(getPopup()).not.toHaveProp("data-instant");
      record.mockClear();

      await comboboxKeyboard("{Escape}");

      await waitFor(expectClosed);
      expect(record.mock.calls[0]?.[0].instant).toBe("dismiss");
      expect(onOpenChange).toHaveBeenCalledTimes(2);
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "escape-key" }),
      );
    });

    it('stays "dismiss" on the popup while the exit animation runs', async () => {
      const actionsRef = createRef<Combobox.Root.Actions>();
      await renderComboboxEditing(
        renderFixture,
        <Scenario defaultOpen retainClose actionsRef={actionsRef} />,
      );
      expect(getPopup()).not.toHaveProp("data-instant");
      await focusComboboxHost(getInput());

      await comboboxKeyboard("{Escape}");

      expect(getPopup()).toHaveProp("data-ending-style", "");
      expect(getPopup()).toHaveProp("data-instant", "dismiss");
      await act(() => actionsRef.current!.unmount());
      await waitFor(expectClosed);
    });

    it('is "click" on the popup and the positioner when a keyboard press on the trigger opens the popup', async () => {
      const onOpenChange = jest.fn();
      await renderComboboxEditing(renderFixture, <Scenario onOpenChange={onOpenChange} />);
      await openWithKeyboard();

      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        true,
        expect.objectContaining({
          reason: "trigger-press",
          event: expect.objectContaining({ key: "Enter" }),
        }),
      );
      expect(getPopup()).toHaveProp("data-instant", "click");
      expect(screen.getByTestId("positioner")).toHaveProp("data-instant", "click");
    });

    it('is "click" when Enter selects the highlighted item', async () => {
      const record = jest.fn<void, [Combobox.Popup.State]>();
      const onClose = jest.fn();
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Scenario
          record={record}
          onOpenChange={(open, details) => {
            if (!open) onClose(details.reason);
          }}
        />,
      );
      await user.press(getInput());
      await comboboxKeyboard("{ArrowDown}");
      expect(getPopup()).not.toHaveProp("data-instant");
      record.mockClear();

      await comboboxKeyboard("{Enter}");

      expect(getInput()).toHaveDisplayValue("Apple");
      await waitFor(expectClosed);
      expect(record.mock.calls[0]?.[0].instant).toBe("click");
      expect(onClose.mock.calls).toEqual([["item-press"]]);
    });

    it("is removed when a controlled `open` reopens the popup after a dismissal", async () => {
      const { user } = await renderComboboxEditing(renderFixture, <Scenario controlled />);
      await user.press(getInput());
      await comboboxKeyboard("{Escape}");
      await waitFor(expectClosed);

      await user.press(screen.getByTestId("external-open"));

      expect(getPopup()).toHaveProp("data-open", "");
      expect(getPopup()).not.toHaveProp("data-instant");
    });

    describe("controlled `open` prop", () => {
      it('stays "dismiss" when the parent accepts an Escape close', async () => {
        const actionsRef = createRef<Combobox.Root.Actions>();
        await renderComboboxEditing(
          renderFixture,
          <Scenario controlled retainClose actionsRef={actionsRef} />,
        );
        await openWithKeyboard();

        await comboboxKeyboard("{Escape}");

        expect(getPopup()).toHaveProp("data-ending-style", "");
        expect(getPopup()).toHaveProp("data-instant", "dismiss");
        await act(() => actionsRef.current!.unmount());
        await waitFor(expectClosed);
      });

      it("is removed when the prop closes a popup that a keyboard press opened", async () => {
        const record = jest.fn<void, [Combobox.Popup.State]>();
        const { user } = await renderComboboxEditing(
          renderFixture,
          <Scenario controlled keepMounted record={record} />,
        );
        await openWithKeyboard();
        expect(getPopup()).toHaveProp("data-instant", "click");
        record.mockClear();

        await user.press(screen.getByTestId("external-close"));

        const closing = record.mock.calls.find(([state]) => state.transitionStatus === "ending");
        expect(closing?.[0]).toEqual(expect.objectContaining({ open: false, instant: undefined }));
        expect(getPopup()).not.toHaveProp("data-instant");
      });

      it("is removed when the prop reopens the popup during a dismissal", async () => {
        const { user } = await renderComboboxEditing(
          renderFixture,
          <Scenario controlled retainClose />,
        );
        await openWithKeyboard();
        await comboboxKeyboard("{Escape}");
        expect(getPopup()).toHaveProp("data-ending-style", "");

        await user.press(screen.getByTestId("external-open"));

        expect(getPopup()).toHaveProp("data-open", "");
        expect(getPopup()).not.toHaveProp("data-instant");
      });
    });
  });
});
