import { Button } from "@rnbase-ui/react/button";
import { Select } from "@rnbase-ui/react/select";
import { act, screen, userEvent, waitFor } from "@testing-library/react-native";
import * as React from "react";

const { queryNativeRole, renderFixture } = require("#fixture");
const { waitForNativeTimer } = require("#collection-fixture");
const {
  activateSelectKeyboardHost,
  expectSelectKeyboardFocus,
  focusSelectKeyboardHost,
  renderSelectKeyboardFixture,
  selectKeyboard,
  selectKeyboardPointer,
  selectKeyboardRef,
} = require("#select-keyboard-fixture");

const host = (id: string) => screen.getByTestId(id, { includeHiddenElements: true });
const popup = () => host("popup");

function Parts({
  disabledLast = false,
  alignItemWithTrigger,
  values = ["a", "b", "c"],
}: {
  disabledLast?: boolean;
  alignItemWithTrigger?: boolean;
  values?: string[];
}) {
  return (
    <>
      <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
        <Select.Value testID="value" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner alignItemWithTrigger={alignItemWithTrigger}>
          <Select.Popup testID="popup" ref={selectKeyboardRef("popup")}>
            {values.map((value, index) => (
              <Select.Item
                key={value}
                value={value}
                disabled={disabledLast && index === values.length - 1}
                testID={value}
                ref={selectKeyboardRef(value)}
              >
                {value}
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </>
  );
}

async function openWithMouse(user: ReturnType<typeof userEvent.setup>) {
  await selectKeyboardPointer(host("trigger"), "pointerDown");
  await user.press(host("trigger"));
  expect(queryNativeRole("getByRole", "list")).toBe(popup());
}

async function focusDisabledOption(onValueChange?: Select.Root.Props<string>["onValueChange"]) {
  await renderSelectKeyboardFixture(
    renderFixture,
    <Select.Root onValueChange={onValueChange}>
      <Parts values={["one", "two"]} disabledLast />
    </Select.Root>,
  );
  await focusSelectKeyboardHost(host("trigger"));
  await selectKeyboard("{ArrowDown}");
  expectSelectKeyboardFocus(host("one"));
  await selectKeyboard("{ArrowDown}");
  expect(host("two")).toBeDisabled();
  expect(host("two")).toHaveProp("focusable", true);
  expectSelectKeyboardFocus(host("two"));
}

describe("<Select.Item />", () => {
  it("navigating with keyboard should focus item", async () => {
    await renderSelectKeyboardFixture(
      renderFixture,
      <Select.Root>
        <Parts values={["one", "two", "three"]} />
      </Select.Root>,
    );
    await activateSelectKeyboardHost(host("trigger"));
    expect(queryNativeRole("getByRole", "list")).toBe(popup());
    expectSelectKeyboardFocus(host("one"));
    await selectKeyboard("{ArrowDown}");
    expectSelectKeyboardFocus(host("two"));
    await selectKeyboard("{ArrowDown}");
    expectSelectKeyboardFocus(host("three"));
  });

  it("should focus disabled items", () => focusDisabledOption());

  it("should not select disabled item when Enter is pressed", async () => {
    const onValueChange = jest.fn();
    await focusDisabledOption(onValueChange);
    await selectKeyboard("{Enter}");
    expect(onValueChange).not.toHaveBeenCalled();
    expect(host("value")).toHaveTextContent(/^$/);
  });
});

describe("<Select.Root />", () => {
  describe("prop: multiple", () => {
    it("keeps the active index on a deselected item in multiple mode", async () => {
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Select.Root multiple value={["a"]}>
          <Parts />
        </Select.Root>,
      );
      await openWithMouse(user);
      await selectKeyboardPointer(host("b"), "pointerMove", { movementX: 1 });
      for (let count = 0; count < 2; count += 1) {
        await selectKeyboardPointer(host("b"), "pointerDown");
        await user.press(host("b"));
        expect(host("b")).toHaveProp("data-highlighted", "");
        expect(host("a")).toHaveProp("data-selected", "");
      }
    });
  });

  describe("prop: onItemHighlighted", () => {
    it("reports the highlighted value and index with the reason for each change", async () => {
      const onItemHighlighted = jest.fn();
      await renderSelectKeyboardFixture(
        renderFixture,
        <Select.Root onItemHighlighted={onItemHighlighted}>
          <Parts />
        </Select.Root>,
      );
      await focusSelectKeyboardHost(host("trigger"));
      await selectKeyboard("[ArrowDown]");
      expectSelectKeyboardFocus(host("a"));
      await selectKeyboard("[ArrowDown]");
      await selectKeyboardPointer(host("c"), "pointerMove", { movementX: 1 });
      expect(host("c")).toHaveProp("data-highlighted", "");
      await selectKeyboardPointer(host("c"), "pointerLeave", { relatedTarget: null });
      expect(host("c")).not.toHaveProp("data-highlighted");
      await selectKeyboard("[ArrowUp][Escape]");
      await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());
      expect(
        onItemHighlighted.mock.calls.map(([value, { reason, index }]) => [value, reason, index]),
      ).toEqual([
        ["a", "none", 0],
        ["b", "keyboard", 1],
        ["c", "pointer", 2],
        [undefined, "pointer", -1],
        ["c", "keyboard", 2],
        [undefined, "none", -1],
      ]);
    });
  });

  describe("opening", () => {
    it("does not carry an ArrowUp opening over to a later pointer opening", async () => {
      function Controlled() {
        const [value, setValue] = React.useState<string | null>("b");
        return (
          <>
            <Button testID="clear" onPress={() => setValue(null)}>
              Clear
            </Button>
            <Select.Root value={value} onValueChange={setValue}>
              <Parts alignItemWithTrigger={false} />
            </Select.Root>
          </>
        );
      }

      const { user } = await renderSelectKeyboardFixture(renderFixture, <Controlled />);
      await focusSelectKeyboardHost(host("trigger"));
      await selectKeyboard("{ArrowUp}");
      expectSelectKeyboardFocus(host("b"));
      await selectKeyboard("{Escape}");
      expect(host("trigger").props.accessibilityState.expanded).toBe(false);
      await user.press(host("clear"));
      await openWithMouse(user);
      expectSelectKeyboardFocus(popup());
      await waitForNativeTimer(50);
      expect(host("c")).not.toHaveProp("data-highlighted");
    });
  });

  describe("scroll locking", () => {
    describe("interaction type tracking (openMethod)", () => {
      it("keeps the selected item highlighted when reopening after a touch-driven mouseleave", async () => {
        const onValueChange = jest.fn();
        await renderSelectKeyboardFixture(
          renderFixture,
          <Select.Root onValueChange={onValueChange}>
            <Parts />
          </Select.Root>,
        );

        const touch = { pointerType: "touch" };
        const trigger = host("trigger");
        await selectKeyboardPointer(trigger, "pointerDown", touch);
        await selectKeyboardPointer(trigger, "press", touch);
        expect(queryNativeRole("getByRole", "list")).toBe(popup());

        const option = screen.getByRole("option", { name: "b" });
        await selectKeyboardPointer(option, "pointerDown", touch);
        await selectKeyboardPointer(option, "press", touch);
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange).toHaveBeenCalledWith(
          "b",
          expect.objectContaining({ reason: "item-press" }),
        );
        expect(trigger).not.toHaveProp("data-popup-open");
        await selectKeyboardPointer(option, "pointerLeave", { clientX: -1, clientY: -1 });

        await selectKeyboardPointer(trigger, "pointerDown", touch);
        await selectKeyboardPointer(trigger, "press", touch);
        await waitFor(() => {
          expect(screen.getByRole("option", { name: "b" })).toHaveProp("data-highlighted", "");
        });
      });
    });
  });

  describe("prop: highlightItemOnHover", () => {
    it("does not remove highlight when mousing out of popup when disabled", async () => {
      await renderSelectKeyboardFixture(
        renderFixture,
        <Select.Root defaultOpen highlightItemOnHover={false}>
          <Parts />
        </Select.Root>,
      );
      await selectKeyboardPointer(host("a"), "pointerMove", { movementX: 1 });
      expectSelectKeyboardFocus(popup());
      await selectKeyboard("{ArrowDown}");
      expect(host("a")).toHaveProp("data-highlighted", "");
      await selectKeyboardPointer(popup(), "pointerLeave", { relatedTarget: null });
      expect(host("a")).toHaveProp("data-highlighted", "");
    });
  });

  describe("closing", () => {
    it("keeps the highlight on the item while the popup animates out", async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      await renderSelectKeyboardFixture(
        renderFixture,
        <Select.Root
          actionsRef={actionsRef}
          onOpenChange={(open, details) => {
            if (!open) details.preventUnmountOnClose();
          }}
        >
          <Parts values={["a", "b"]} alignItemWithTrigger={false} />
        </Select.Root>,
      );
      await focusSelectKeyboardHost(host("trigger"));
      await selectKeyboard("{ArrowDown}");
      expectSelectKeyboardFocus(host("a"));
      await selectKeyboard("{ArrowDown}");
      expectSelectKeyboardFocus(host("b"));
      await selectKeyboard("{Escape}");
      expect(popup()).toHaveProp("data-ending-style", "");
      expect(host("b")).toHaveProp("data-highlighted", "");
      await selectKeyboardPointer(host("a"), "pointerMove", { movementX: 1, movementY: 1 });
      expect(host("b")).toHaveProp("data-highlighted", "");
      await act(() => actionsRef.current?.unmount());
      expect(queryNativeRole("queryByRole", "list")).toBeNull();
    });
  });
});
