import { Combobox } from "@rnbase-ui/react/combobox";
import { CompositeItem, CompositeRoot } from "@rnbase-ui/react/internals/composite";
import { screen } from "@testing-library/react-native";

const { renderFixture } = require("#fixture");
const { nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  expectComboboxHostFocus,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

function AsyncCombobox({
  items = [],
  open,
  onOpenChange,
}: Pick<Combobox.Root.Props<string>, "items" | "onOpenChange"> & { open: boolean }) {
  return (
    <Combobox.Root
      items={items}
      autoHighlight
      open={open}
      filter={null}
      onOpenChange={(next, details) => {
        if (!next) details.preventUnmountOnClose();
        onOpenChange?.(next, details);
      }}
    >
      <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
      <Combobox.Trigger />
      <Combobox.Portal keepMounted>
        <Combobox.Positioner>
          <Combobox.Popup testID="retained-popup">
            <Combobox.Empty>No matches</Combobox.Empty>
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
  );
}

describe("<Combobox.Root />", () => {
  describe("prop: autoHighlight", () => {
    describe("asynchronous items", () => {
      it("discards the request when a controlled close is interrupted", async () => {
        const onOpenChange = jest.fn();
        const { user, setProps } = await renderComboboxEditing(
          renderFixture,
          <AsyncCombobox open onOpenChange={onOpenChange} />,
        );
        const input = screen.getByTestId("input");
        const popup = nativePublicHost(screen.getByTestId("retained-popup"));
        await user.type(input, "32", { skipBlur: true });
        expect(input).toHaveDisplayValue("32");
        expect(screen.queryByRole("option")).toBeNull();
        const escape = await comboboxKeyDown(input, { key: "Escape" });
        expect(onOpenChange).toHaveBeenLastCalledWith(
          false,
          expect.objectContaining({ reason: "escape-key" }),
        );
        expect(onOpenChange.mock.lastCall?.[1].event === escape.nativeEvent).toBe(true);

        await setProps({ open: false, items: ["32"] });
        const retained = screen.getByTestId("retained-popup", { includeHiddenElements: true });
        expect(retained).toHaveProp("data-ending-style", "");
        expect(nativePublicHost(retained) === popup).toBe(true);
        expect(screen.getByRole("option", { name: "32" })).not.toHaveProp("data-highlighted");
        await setProps({ open: true, items: ["32"] });

        expect(nativePublicHost(screen.getByTestId("retained-popup")) === popup).toBe(true);
        expect(input).toHaveDisplayValue("32");
        const option = screen.getByRole("option", { name: "32" });
        expect(option).not.toHaveProp("data-highlighted");
        expect(input).not.toHaveProp("aria-activedescendant");
      });
    });
  });

  describe("within Composite", () => {
    it("should navigate between combobox and composite items", async () => {
      const { user } = await renderComboboxEditing(
        renderFixture,
        <CompositeRoot orientation="horizontal">
          <CompositeItem
            tag="button"
            props={[{ testID: "item-1" }]}
            refs={[comboboxEditingRef("item-1", false)]}
          >
            Item 1
          </CompositeItem>
          <CompositeItem
            tag="button"
            props={[{ testID: "item-2" }]}
            refs={[comboboxEditingRef("item-2", false)]}
          >
            Item 2
          </CompositeItem>
          <Combobox.Root>
            <Combobox.Input
              testID="input"
              ref={comboboxEditingRef("input", true)}
              render={(props) => <CompositeItem tag="input" props={[props]} />}
            />
          </Combobox.Root>
        </CompositeRoot>,
      );
      const input = screen.getByRole("combobox");
      await user.press(input);
      expectComboboxHostFocus(input, true);

      const left = await comboboxKeyDown(input, { key: "ArrowLeft" }, true);

      const second = screen.getByRole("button", { name: "Item 2" });
      expectComboboxHostFocus(second, true);
      expect(left.nativeEvent.target === nativePublicHost(input)).toBe(true);
      expect(left.defaultPrevented).toBe(true);

      const right = await comboboxKeyDown(second, { key: "ArrowRight" }, true);

      expectComboboxHostFocus(input, true);
      expect(right.nativeEvent.target === nativePublicHost(second)).toBe(true);
      expect(right.defaultPrevented).toBe(true);
    });
  });
});
