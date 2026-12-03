import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Form } from "@rnbase-ui/react/form";
import { act, screen, userEvent, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

const { queryNativeRole, renderFixture } = require("#fixture");
const { collectionKeyEvent } = require("#collection-fixture");
const {
  comboboxEditingRef,
  comboboxKeyboard,
  comboboxKeyDown,
  expectComboboxHostFocus,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

type Host = ReturnType<typeof screen.getByTestId>;
const chipValues = ["apple", "banana", "cherry"];

function Editor(props: Combobox.Input.Props) {
  return <Combobox.Input ref={comboboxEditingRef("input", true)} testID="input" {...props} />;
}

function Popup({
  items = ["a", "b"],
  hidden = false,
  empty = false,
}: {
  items?: string[];
  hidden?: boolean;
  empty?: boolean;
}) {
  return (
    <Combobox.Portal>
      <Combobox.Positioner testID="positioner" style={hidden ? { display: "none" } : undefined}>
        <Combobox.Popup>
          <Combobox.List>
            {items.map((item) => (
              <Combobox.Item key={item} value={item}>
                {item}
              </Combobox.Item>
            ))}
          </Combobox.List>
          {empty && <Combobox.Empty>No results.</Combobox.Empty>}
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}

function Outside() {
  return (
    <Pressable role="button" testID="outside" ref={comboboxEditingRef("outside", false)}>
      <Text>outside</Text>
    </Pressable>
  );
}

function ChipEditor({ values }: { values: string[] }) {
  return (
    <>
      {values.map((value) => (
        <Combobox.Chip key={value} testID={value} ref={comboboxEditingRef(value, false)}>
          {value}
        </Combobox.Chip>
      ))}
      <Editor />
    </>
  );
}

function renderEditor(element: ReactNode) {
  return renderComboboxEditing(renderFixture, element);
}

function list() {
  return queryNativeRole("queryByRole", "list");
}

function editor() {
  return screen.getByTestId("input");
}

async function tabTo(source: Host, target: Host) {
  const event = await comboboxKeyDown(source, { key: "Tab" }, true);
  expect(event.defaultPrevented).toBe(false);
  // The renderer delivers key handlers but does not run the platform's focus traversal.
  await focusComboboxHost(target);
  expectComboboxHostFocus(target, true);
}

describe("<Combobox.Input />", () => {
  describe("prop: readOnly", () => {
    it("should open popup when readOnly", async () => {
      const onOpenChange = jest.fn();
      const { user } = await renderEditor(
        <Combobox.Root readOnly onOpenChange={onOpenChange}>
          <Editor />
          <Popup />
        </Combobox.Root>,
      );

      await user.press(editor());

      expect(await queryNativeRole("findByRole", "list")).toBeOnTheScreen();
      expect(editor()).toHaveProp("editable", false);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        true,
        expect.objectContaining({ reason: "input-press" }),
      );
    });
  });

  describe("interaction behavior", () => {
    it("closes the popup when tabbing out", async () => {
      const onOpenChange = jest.fn();
      const onBlur = jest.fn();
      const { user } = await renderEditor(
        <View>
          <Combobox.Root onOpenChange={onOpenChange}>
            <Editor onBlur={onBlur} />
            <Popup items={["apple", "banana"]} />
          </Combobox.Root>
          <Outside />
        </View>,
      );

      for (let cycle = 0; cycle < 2; cycle += 1) {
        await user.press(editor());
        expect(await queryNativeRole("findByRole", "list")).toBeOnTheScreen();
        await tabTo(editor(), screen.getByTestId("outside"));
        await waitFor(() => expect(list()).toBeNull());
        expect(onOpenChange.mock.lastCall).toEqual([
          false,
          expect.objectContaining({
            reason: "focus-out",
            event: onBlur.mock.lastCall?.[0].nativeEvent,
          }),
        ]);
      }
      expect(onOpenChange).toHaveBeenCalledTimes(4);
      expect(onBlur).toHaveBeenCalledTimes(2);
    });

    it("removes the last chip after leaving a chip and tabbing back to the input", async () => {
      const onValueChange = jest.fn();
      const { user } = await renderEditor(
        <View>
          <Outside />
          <Combobox.Root multiple defaultValue={chipValues} onValueChange={onValueChange}>
            <Combobox.Chips>
              <ChipEditor values={chipValues} />
            </Combobox.Chips>
          </Combobox.Root>
        </View>,
      );
      const outside = screen.getByTestId("outside");

      await focusComboboxHost(outside);
      await user.press(outside);
      await tabTo(outside, editor());
      await comboboxKeyboard("{ArrowLeft}");
      expectComboboxHostFocus(screen.getByTestId("cherry"), true);

      await focusComboboxHost(outside);
      await user.press(outside);
      expectComboboxHostFocus(outside, true);
      await tabTo(outside, editor());
      await comboboxKeyboard("{Backspace}");

      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(["apple", "banana"], expect.anything());
    });

    it("removes the last chip after tabbing from a chip back to the input", async () => {
      const onValueChange = jest.fn();
      const { user } = await renderEditor(
        <Combobox.Root
          multiple
          open={false}
          defaultValue={chipValues}
          onValueChange={onValueChange}
        >
          <Combobox.Chips>
            <Combobox.Value>{(values: string[]) => <ChipEditor values={values} />}</Combobox.Value>
          </Combobox.Chips>
        </Combobox.Root>,
      );

      await user.press(editor());
      await comboboxKeyboard("{ArrowLeft}");
      const lastChip = screen.getByTestId("cherry");
      expectComboboxHostFocus(lastChip, true);

      await tabTo(lastChip, editor());
      await comboboxKeyboard("{Backspace}");

      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(["apple", "banana"], expect.anything());
      expect(screen.queryByTestId("cherry")).toBeNull();
    });

    it("focuses the last chip with ArrowLeft after tabbing from a chip back to the input", async () => {
      const { user } = await renderEditor(
        <Combobox.Root multiple open={false} defaultValue={chipValues}>
          <Combobox.Chips>
            <Combobox.Value>{(values: string[]) => <ChipEditor values={values} />}</Combobox.Value>
          </Combobox.Chips>
        </Combobox.Root>,
      );

      await user.press(editor());
      await comboboxKeyboard("{ArrowLeft}");
      const lastChip = screen.getByTestId("cherry");
      expectComboboxHostFocus(lastChip, true);

      await tabTo(lastChip, editor());
      await comboboxKeyboard("{ArrowLeft}");

      expectComboboxHostFocus(lastChip, true);
    });
  });
});

function onEscape(callback: () => void) {
  return {
    onKeyDown: (event: { key?: string; nativeEvent: { key?: string } }) => {
      if ((event.key ?? event.nativeEvent.key) === "Escape") callback();
    },
  };
}

async function hiddenPopupEscape(empty: boolean) {
  const onOuterKeyDown = jest.fn();
  const onOpenChange = jest.fn();
  function App({ hidden = false }: { hidden?: boolean }) {
    return (
      <View {...onEscape(onOuterKeyDown)}>
        <Combobox.Root defaultOpen items={[]} onOpenChange={onOpenChange}>
          <Editor />
          <Popup hidden={hidden} items={[]} empty={empty} />
        </Combobox.Root>
      </View>
    );
  }
  const { user, setProps } = await renderEditor(<App />);
  expect(await screen.findByTestId("positioner")).toBeOnTheScreen();
  await setProps({ hidden: true });
  expect(screen.getByTestId("positioner", { includeHiddenElements: true })).toHaveStyle({
    display: "none",
  });

  await user.press(editor());
  const escape = await comboboxKeyDown(editor(), { key: "Escape" }, true);

  expect(onOpenChange).toHaveBeenCalledTimes(1);
  expect(onOpenChange).toHaveBeenCalledWith(
    false,
    expect.objectContaining({
      reason: "escape-key",
      event: escape.nativeEvent,
      isPropagationAllowed: !empty,
    }),
  );
  expect(onOuterKeyDown).toHaveBeenCalledTimes(empty ? 0 : 1);
}

describe("<Combobox.Root />", () => {
  describe("prop: readOnly", () => {
    it("should not submit the form with Enter on a highlighted item when readOnly", async () => {
      const onSubmit = jest.fn();
      const onSubmitEditing = jest.fn();
      const onValueChange = jest.fn();
      const { user } = await renderEditor(
        <Form onFormSubmit={onSubmit}>
          <Combobox.Root name="choice" readOnly onValueChange={onValueChange}>
            <Editor onSubmitEditing={onSubmitEditing} />
            <Popup />
          </Combobox.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );
      await user.press(editor());
      expect(await queryNativeRole("findByRole", "list")).toBeOnTheScreen();
      await comboboxKeyboard("{ArrowDown}");
      expect(screen.getByRole("option", { name: "a" })).toHaveProp("data-highlighted", "");

      const enter = await comboboxKeyDown(editor(), { key: "Enter" });
      expect(enter.defaultPrevented).toBe(true);
      const event = collectionKeyEvent({ text: "" });
      event.type = "submitediting";
      event.nativeEvent.type = "submitediting";
      const submitEditing = editor().props.onSubmitEditing;
      if (typeof submitEditing !== "function")
        throw new Error("The mounted editor must handle native submission");
      await act(() => submitEditing(event));

      expect(onSubmitEditing).toHaveBeenCalledTimes(1);
      expect(onSubmitEditing).toHaveBeenCalledWith(event);
      expect(onSubmit).not.toHaveBeenCalled();
      expect(onValueChange).not.toHaveBeenCalled();
      expect(screen.getByRole("option", { name: "a" })).toHaveProp("data-highlighted", "");
      await user.press(screen.getByRole("button", { name: "Submit" }));
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
  });

  describe("selection behavior", () => {
    describe("multiple", () => {
      it("should handle readOnly state with chips", async () => {
        const onValueChange = jest.fn();
        await renderFixture(
          <Combobox.Root multiple readOnly defaultValue={["a", "b"]} onValueChange={onValueChange}>
            <Combobox.Input testID="input" />
            <Combobox.Chips>
              <Combobox.Chip testID="chip-a">
                <Combobox.ChipRemove testID="remove-a" />
              </Combobox.Chip>
              <Combobox.Chip testID="chip-b">
                <Combobox.ChipRemove testID="remove-b" />
              </Combobox.Chip>
            </Combobox.Chips>
            <Popup items={["a", "b", "c"]} />
          </Combobox.Root>,
        );
        const remove = screen.getByTestId("remove-a");
        expect(editor()).toHaveProp("editable", false);
        expect(remove).not.toHaveProp("onPress");

        await userEvent.setup().press(remove);

        expect(screen.getByTestId("chip-a")).toBeOnTheScreen();
        expect(onValueChange).not.toHaveBeenCalled();
      });
    });
  });

  describe("keyboard interaction", () => {
    it("bubbles Escape key when rendered inline without Positioner/Popup", async () => {
      const onOuterKeyDown = jest.fn();
      const { user } = await renderEditor(
        <View {...onEscape(onOuterKeyDown)}>
          <Combobox.Root inline defaultOpen>
            <Editor />
            <Combobox.List>
              <Combobox.Item value="a">a</Combobox.Item>
              <Combobox.Item value="b">b</Combobox.Item>
            </Combobox.List>
          </Combobox.Root>
        </View>,
      );
      await user.press(editor());
      expect(await queryNativeRole("findByRole", "list")).toBeOnTheScreen();

      await comboboxKeyDown(editor(), { key: "Escape" }, true);

      expect(onOuterKeyDown).toHaveBeenCalledTimes(1);
    });

    it("bubbles Escape key when list is empty and popup hidden with CSS", async () => {
      await hiddenPopupEscape(false);
    });

    it("does not bubble Escape key when Empty component is present", async () => {
      await hiddenPopupEscape(true);
    });
  });
});
