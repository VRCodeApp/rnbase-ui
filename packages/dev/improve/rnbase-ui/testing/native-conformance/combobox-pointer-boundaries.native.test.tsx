import { Combobox } from "@rnbase-ui/react/combobox";
import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost } from "@rnbase-ui/react/host";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { dirname, resolve } from "node:path";
import { createRef, useLayoutEffect, type ComponentRef, type ReactNode } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

const { collectionKeyEvent, waitForNativeTimer } = require("#collection-fixture");
const { queryNativeRole, renderFixture } = require("#fixture");
const { nativeOutsidePress, nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  comboboxMousePress,
  comboboxPointer,
  comboboxPress,
  expectComboboxHostFocus,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

// Seed the exact registry gap in the context used by the packed public parts.
const {
  useComboboxRootContext,
}: {
  useComboboxRootContext: () => {
    context: {
      labelsRef: { current: string[] };
      valuesRef: { current: Array<string | undefined> };
    };
  };
} = require(
  resolve(
    dirname(require.resolve("@rnbase-ui/react/combobox")),
    "../../combobox/root/ComboboxRootContext.js",
  ),
);

const choices = ["apple", "banana"];

function popupVisible() {
  return queryNativeRole("queryByRole", "list");
}

function Options({
  children,
  choices: items = choices,
  label,
}: {
  children?: ReactNode;
  choices?: string[];
  label?: (item: string) => string;
}) {
  return (
    <Combobox.Portal>
      <Combobox.Positioner>
        <Combobox.Popup testID="popup">
          {children}
          <Combobox.List>
            {items.map((item) => (
              <Combobox.Item key={item} value={item}>
                {label?.(item) ?? item}
              </Combobox.Item>
            ))}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}

function Editor() {
  return <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />;
}

function editor() {
  return screen.getByTestId("input", { includeHiddenElements: true });
}

function Outside() {
  return (
    <Pressable testID="outside" ref={comboboxEditingRef("outside", false)} role="button">
      <Text>outside</Text>
    </Pressable>
  );
}

type Host = ReturnType<typeof screen.getByTestId>;
type ChipsClick = NonNullable<Combobox.Chips.Props["onClick"]>;
type ChipClick = NonNullable<Combobox.Chip.Props["onClick"]>;

function mousePress(target: Host) {
  const event = collectionKeyEvent({ pointerType: "mouse", target: nativePublicHost(target) });
  event.type = "press";
  event.nativeEvent.type = "press";
  return event;
}

describe("<Combobox.InputGroup />", () => {
  it("does not focus the input when pressing content in a nested React portal", async () => {
    const onPress = jest.fn();
    const onOpenChange = jest.fn();
    await renderComboboxEditing(
      renderFixture,
      <PortalHost>
        <Combobox.Root items={["a"]} onOpenChange={onOpenChange}>
          <Combobox.InputGroup testID="group" ref={comboboxEditingRef("group", false)}>
            <Editor />
            <Dialog.Root open modal={false}>
              <Dialog.Portal>
                <Pressable testID="nested-portal" onPress={onPress}>
                  <Text>Portalled content</Text>
                </Pressable>
              </Dialog.Portal>
            </Dialog.Root>
          </Combobox.InputGroup>
          <Options choices={["a"]} />
        </Combobox.Root>
      </PortalHost>,
    );
    expectComboboxHostFocus(editor(), false);

    const content = await screen.findByTestId("nested-portal");
    const group = screen.getByTestId("group");
    for (let parent = content.parent; parent; parent = parent.parent) {
      expect(parent === group).toBe(false);
    }
    await nativeOutsidePress(content);

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
    expectComboboxHostFocus(editor(), false);
    expect(popupVisible()).toBeNull();
  });
});

describe("<Combobox.Chips />", () => {
  it("focuses the input when clicking anywhere in the Chips area", async () => {
    await renderComboboxEditing(
      renderFixture,
      <>
        <Combobox.Root multiple defaultValue={["apple"]}>
          <Combobox.Chips testID="chips" ref={comboboxEditingRef("chips", false)}>
            <Combobox.Chip testID="chip" ref={comboboxEditingRef("chip", false)}>
              apple
            </Combobox.Chip>
            <Editor />
          </Combobox.Chips>
        </Combobox.Root>
        <Outside />
      </>,
    );
    expectComboboxHostFocus(editor(), false);

    await comboboxPress(screen.getByTestId("chips"));
    expectComboboxHostFocus(editor(), true);

    await focusComboboxHost(screen.getByTestId("outside"));
    expectComboboxHostFocus(editor(), false);
    await comboboxPress(screen.getByTestId("chip"));
    expectComboboxHostFocus(editor(), true);
  });

  it("does not focus the input when pressing content in a nested React portal", async () => {
    const onPress = jest.fn();
    await renderComboboxEditing(
      renderFixture,
      <PortalHost>
        <Combobox.Root items={["apple"]} multiple>
          <Combobox.Chips testID="chips" ref={comboboxEditingRef("chips", false)}>
            <Editor />
            <Dialog.Root open modal={false}>
              <Dialog.Portal>
                <Pressable testID="portal" onPress={onPress}>
                  <Text>Portalled content</Text>
                </Pressable>
              </Dialog.Portal>
            </Dialog.Root>
          </Combobox.Chips>
          <Options choices={["apple"]} />
        </Combobox.Root>
      </PortalHost>,
    );
    expectComboboxHostFocus(editor(), false);

    const portal = await screen.findByTestId("portal");
    const chips = screen.getByTestId("chips");
    for (let parent = portal.parent; parent; parent = parent.parent) {
      expect(parent === chips).toBe(false);
    }
    await nativeOutsidePress(portal);

    expect(onPress).toHaveBeenCalledTimes(1);
    expectComboboxHostFocus(editor(), false);
    expect(popupVisible()).toBeNull();
  });

  it("lets onMouseDown prevent the built-in focus and open behavior", async () => {
    const onActivation = jest.fn<void, Parameters<ChipsClick>>((event) => {
      event.preventBaseUIHandler();
    });
    const inputRef = createRef<ComponentRef<typeof Combobox.Input>>();
    await renderFixture(
      <Combobox.Root items={choices} multiple defaultValue={["apple"]}>
        <Combobox.Chips testID="chips" onClick={onActivation}>
          <Combobox.Chip>apple</Combobox.Chip>
          <Combobox.Input ref={inputRef} />
        </Combobox.Chips>
        <Options />
      </Combobox.Root>,
    );
    const focus = jest.spyOn(inputRef.current!, "focus");
    const chips = screen.getByTestId("chips");
    const event = mousePress(chips);

    await fireEvent.press(chips, event);

    expect(onActivation).toHaveBeenCalledTimes(1);
    expect(onActivation.mock.lastCall?.[0].baseUIHandlerPrevented).toBe(true);
    expect(focus).not.toHaveBeenCalled();
    expect(popupVisible()).toBeNull();
  });

  it("lets nested chip onMouseDown prevent the built-in focus and open behavior", async () => {
    const onActivation = jest.fn<void, Parameters<ChipClick>>((event) => {
      event.preventBaseUIHandler();
    });
    const inputRef = createRef<ComponentRef<typeof Combobox.Input>>();
    await renderFixture(
      <Combobox.Root items={choices} multiple defaultValue={["apple"]}>
        <Combobox.Chips testID="chips">
          <Combobox.Chip testID="chip" onClick={onActivation}>
            apple
          </Combobox.Chip>
          <Combobox.Input ref={inputRef} />
        </Combobox.Chips>
        <Options />
      </Combobox.Root>,
    );
    const focus = jest.spyOn(inputRef.current!, "focus");
    const chip = screen.getByTestId("chip");
    const event = mousePress(chip);

    await fireEvent.press(chip, event);

    expect(onActivation).toHaveBeenCalledTimes(1);
    const activation = onActivation.mock.lastCall![0];
    expect(activation.baseUIHandlerPrevented).toBe(true);
    await fireEvent.press(screen.getByTestId("chips"), activation);
    expect(focus).not.toHaveBeenCalled();
    expect(popupVisible()).toBeNull();
  });

  it("lets nested chip onContextMenu call preventBaseUIHandler", async () => {
    const onContextMenu = jest.fn<
      void,
      Parameters<NonNullable<Combobox.Chip.Props["onContextMenu"]>>
    >((event) => {
      event.preventBaseUIHandler();
    });
    await renderFixture(
      <Combobox.Root items={choices} multiple defaultValue={["apple"]}>
        <Combobox.Chips>
          <Combobox.Chip testID="chip" onContextMenu={onContextMenu}>
            apple
          </Combobox.Chip>
          <Combobox.Input />
        </Combobox.Chips>
      </Combobox.Root>,
    );
    const chip = screen.getByTestId("chip");
    const event = mousePress(chip);
    event.type = "contextmenu";
    event.nativeEvent.type = "contextmenu";

    await fireEvent(chip, "contextMenu", event);

    expect(onContextMenu).toHaveBeenCalledTimes(1);
    expect(onContextMenu.mock.lastCall?.[0] === event).toBe(true);
    expect(event.baseUIHandlerPrevented).toBe(true);
  });

  it("opens and focuses an input rendered inside the popup when the chips area is pressed", async () => {
    const onOpenChange = jest.fn();
    await renderComboboxEditing(
      renderFixture,
      <Combobox.Root items={choices} multiple defaultValue={["apple"]} onOpenChange={onOpenChange}>
        <Combobox.Chips testID="chips" ref={comboboxEditingRef("chips", false)}>
          <Combobox.Chip>apple</Combobox.Chip>
        </Combobox.Chips>
        <Combobox.Trigger>Open</Combobox.Trigger>
        <Options>
          <Editor />
        </Options>
      </Combobox.Root>,
    );
    await comboboxMousePress(screen.getByTestId("chips"));

    expect(await queryNativeRole("findByRole", "dialog")).toBeOnTheScreen();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: "input-press" }),
    );
    await waitFor(() => expectComboboxHostFocus(editor(), true));
  });
});

function RootWithPortalledControl({
  onOpenChange,
  onItemHighlighted,
  onPress,
}: {
  onOpenChange?: Combobox.Root.Props<string>["onOpenChange"];
  onItemHighlighted?: Combobox.Root.Props<string>["onItemHighlighted"];
  onPress?: () => void;
}) {
  return (
    <PortalHost>
      <Combobox.Root defaultOpen onOpenChange={onOpenChange} onItemHighlighted={onItemHighlighted}>
        <Combobox.Trigger>Open</Combobox.Trigger>
        <Options choices={["apple"]} label={() => "Apple"}>
          <Editor />
          <Combobox.Portal>
            <Pressable
              testID="portalled-control"
              ref={comboboxEditingRef("portalled-control", false)}
              role="button"
              onPress={onPress}
            >
              <Text>Portalled control</Text>
            </Pressable>
          </Combobox.Portal>
        </Options>
      </Combobox.Root>
    </PortalHost>
  );
}

describe("<Combobox.Root />", () => {
  it("dismisses the popup when clicking a plain wrapper around the input", async () => {
    const onOpenChange = jest.fn();
    const { user } = await renderFixture(
      <PortalHost>
        <Combobox.Root items={choices} onOpenChange={onOpenChange}>
          <View style={{ padding: 10 }}>
            <Text testID="pad">padding</Text>
            <Combobox.Input testID="input" />
            <Combobox.Trigger>Open</Combobox.Trigger>
          </View>
          <Options />
        </Combobox.Root>
      </PortalHost>,
    );
    await user.press(screen.getByRole("button", { name: "Open" }));
    expect(await queryNativeRole("findByRole", "list")).toBeOnTheScreen();

    await nativeOutsidePress(screen.getByTestId("pad", { includeHiddenElements: true }));

    await waitFor(() => expect(popupVisible()).toBeNull());
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "outside-press" }),
    );
  });

  it("does not dismiss when pressing portalled content inside the popup but outside the list", async () => {
    const onOpenChange = jest.fn();
    const onPress = jest.fn();
    await renderComboboxEditing(
      renderFixture,
      <RootWithPortalledControl onOpenChange={onOpenChange} onPress={onPress} />,
    );

    await nativeOutsidePress(await screen.findByTestId("portalled-control"));

    expect(queryNativeRole("getByRole", "list")).toBeOnTheScreen();
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("does not navigate the list with arrow keys from portalled controls inside the popup", async () => {
    const onItemHighlighted = jest.fn();
    await renderComboboxEditing(
      renderFixture,
      <RootWithPortalledControl onItemHighlighted={onItemHighlighted} />,
    );
    const control = await screen.findByTestId("portalled-control");
    await focusComboboxHost(control);

    await comboboxKeyDown(control, { key: "ArrowDown" }, true);

    expect(screen.getByRole("option", { name: "Apple" })).not.toHaveProp("data-highlighted");
    expect(editor()).not.toHaveProp("aria-activedescendant");
    expect(onItemHighlighted).not.toHaveBeenCalled();
  });
});

describe("<Combobox.Root />", () => {
  describe("prop: onItemHighlighted", () => {
    it("passes native mouse and pointer events for pointer highlights", async () => {
      const onItemHighlighted = jest.fn();
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Combobox.Root items={["a", "b", "c"]} onItemHighlighted={onItemHighlighted}>
          <Editor />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  {(item: string) => (
                    <Combobox.Item
                      key={item}
                      value={item}
                      testID={item}
                      ref={comboboxEditingRef(item, false)}
                    >
                      {item}
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );
      await user.press(editor());
      const item = await screen.findByRole("option", { name: "b" });

      const hover = await comboboxPointer(item, "pointerMove");
      expect(onItemHighlighted).toHaveBeenLastCalledWith(
        "b",
        expect.objectContaining({ reason: "pointer", index: 1 }),
      );
      expect(onItemHighlighted.mock.lastCall?.[1].event === hover).toBe(true);

      const leave = await comboboxPointer(item, "pointerLeave");
      expect(onItemHighlighted).toHaveBeenLastCalledWith(
        undefined,
        expect.objectContaining({ reason: "pointer" }),
      );
      expect(onItemHighlighted.mock.lastCall?.[1].event === leave).toBe(true);
    });

    it("reports no keyboard reason when the clear button clears the highlight", async () => {
      const onItemHighlighted = jest.fn();
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Combobox.Root items={["apple", "apricot", "banana"]} onItemHighlighted={onItemHighlighted}>
          <Editor />
          <Combobox.Clear keepMounted testID="clear" />
          <Options choices={["apple", "apricot", "banana"]} />
        </Combobox.Root>,
      );
      await user.press(editor());
      await comboboxKeyDown(editor(), { key: "ArrowDown" });
      expect(onItemHighlighted).toHaveBeenLastCalledWith(
        "apple",
        expect.objectContaining({ reason: "keyboard", index: 0 }),
      );
      const clear = screen.getByTestId("clear", { includeHiddenElements: true });
      const click = mousePress(clear);

      await fireEvent.press(clear, click);

      await waitFor(() =>
        expect(onItemHighlighted).toHaveBeenLastCalledWith(
          undefined,
          expect.objectContaining({ reason: "none" }),
        ),
      );
      expect(onItemHighlighted.mock.lastCall?.[1].event.type).toBe("press");
    });
  });
});

describe("<Combobox.Input />", () => {
  describe("interaction behavior", () => {
    it("treats a null selectionStart as the beginning of a custom input", async () => {
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root multiple defaultValue={["apple"]}>
          <Combobox.Chips>
            <Combobox.Chip testID="chip" ref={comboboxEditingRef("chip", false)}>
              apple
            </Combobox.Chip>
            <Combobox.Input
              render={<TextInput keyboardType="numeric" />}
              testID="input"
              ref={comboboxEditingRef("input", true)}
            />
          </Combobox.Chips>
        </Combobox.Root>,
      );
      const input = editor();
      expect(input).toHaveProp("keyboardType", "numeric");
      expect(input).toHaveDisplayValue("");
      await focusComboboxHost(input);
      expectComboboxHostFocus(input, true);

      await comboboxKeyDown(input, { key: "ArrowLeft" });

      expectComboboxHostFocus(input, false);
      expectComboboxHostFocus(screen.getByTestId("chip"), true);
    });
  });
});

describe("<Combobox.Trigger />", () => {
  it("does not select when closed typeahead matches a sparse label without a value", async () => {
    const onValueChange = jest.fn();
    function SparseRegistry() {
      const store = useComboboxRootContext();
      useLayoutEffect(() => {
        store.context.labelsRef.current[0] = "apple";
        Reflect.deleteProperty(store.context.valuesRef.current, 0);
        store.context.labelsRef.current[1] = "banana";
        store.context.valuesRef.current[1] = "banana";
      }, [store]);
      return null;
    }

    await renderComboboxEditing(
      renderFixture,
      <Combobox.Root onValueChange={onValueChange}>
        <SparseRegistry />
        <Combobox.Trigger testID="trigger" ref={comboboxEditingRef("trigger", false)}>
          Open
        </Combobox.Trigger>
      </Combobox.Root>,
    );
    const trigger = screen.getByTestId("trigger");
    await focusComboboxHost(trigger);
    expectComboboxHostFocus(trigger, true);

    await comboboxKeyDown(trigger, { key: "a" });
    expect(onValueChange).not.toHaveBeenCalled();

    await waitForNativeTimer(750);
    await comboboxKeyDown(trigger, { key: "b" });
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(
      "banana",
      expect.objectContaining({ reason: "none" }),
    );
  });
});
