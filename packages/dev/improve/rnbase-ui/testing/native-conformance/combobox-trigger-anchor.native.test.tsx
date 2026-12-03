import { Combobox } from "@rnbase-ui/react/combobox";
import { fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { createRef, type ComponentRef } from "react";
import { View } from "react-native";

const { queryNativeRole, renderFixture } = require("#fixture");
const {
  comboboxEditingRef,
  comboboxKeyboard,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

function Options({
  sideOffset,
  values = ["a", "b"],
}: Pick<Combobox.Positioner.Props, "sideOffset"> & { values?: string[] }) {
  return (
    <Combobox.Portal>
      <Combobox.Positioner ref={measuredWidth(160)} sideOffset={sideOffset}>
        <Combobox.Popup testID="popup">
          <Combobox.List>
            {values.map((value) => (
              <Combobox.Item key={value} value={value}>
                {value}
              </Combobox.Item>
            ))}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}

type Measure = (x: number, y: number, width: number, height: number) => void;

function measuredWidth(width: number) {
  return (host: { measureInWindow: (callback: Measure) => void } | null) => {
    if (host) {
      Object.defineProperty(host, "measureInWindow", {
        configurable: true,
        value: (callback: Measure) => callback(40, 40, width, 32),
      });
    }
  };
}

function list() {
  return queryNativeRole("getByRole", "list");
}

function trigger() {
  return screen.getByTestId("trigger", { includeHiddenElements: true });
}

describe("<Combobox.Positioner />", () => {
  describe("default anchor", () => {
    it("uses the input when input group is absent", async () => {
      const report = jest.fn(() => 0);
      await render(
        <Combobox.Root open>
          <Combobox.Input ref={measuredWidth(120)} style={{ width: 120 }} />
          <View>
            <Combobox.Trigger ref={measuredWidth(240)} style={{ width: 240 }}>
              Open
            </Combobox.Trigger>
          </View>
          <Options sideOffset={report} values={["One"]} />
        </Combobox.Root>,
      );

      await waitFor(() =>
        expect(report).toHaveBeenLastCalledWith(
          expect.objectContaining({ anchor: expect.objectContaining({ width: 120 }) }),
        ),
      );
      expect(report).not.toHaveBeenCalledWith(
        expect.objectContaining({ anchor: expect.objectContaining({ width: 240 }) }),
      );
    });

    it("uses the input group when present", async () => {
      const report = jest.fn(() => 0);
      await render(
        <Combobox.Root open>
          <Combobox.InputGroup ref={measuredWidth(240)} style={{ width: 240 }}>
            <Combobox.Input ref={measuredWidth(120)} style={{ width: 120 }} />
            <Combobox.Trigger>Open</Combobox.Trigger>
          </Combobox.InputGroup>
          <Options sideOffset={report} values={["One"]} />
        </Combobox.Root>,
      );

      await waitFor(() =>
        expect(report).toHaveBeenLastCalledWith(
          expect.objectContaining({ anchor: expect.objectContaining({ width: 240 }) }),
        ),
      );
    });
  });
});

describe("<Combobox.Trigger />", () => {
  describe("interaction behavior", () => {
    it("keeps focus on the input after a screen reader press", async () => {
      const onOpenChange = jest.fn();
      const inputRef = createRef<ComponentRef<typeof Combobox.Input>>();
      await render(
        <Combobox.Root items={["Apple", "Banana"]} onOpenChange={onOpenChange}>
          <Combobox.Input testID="input" ref={inputRef} />
          <View>
            <Combobox.Trigger testID="trigger" />
          </View>
          <Options values={["Apple", "Banana"]} />
        </Combobox.Root>,
      );
      const focus = jest.spyOn(inputRef.current!, "focus");

      await fireEvent(trigger(), "accessibilityTap");

      await waitFor(() => expect(list()).toBeOnTheScreen());
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        true,
        expect.objectContaining({
          reason: "trigger-press",
          event: expect.objectContaining({ actionName: "activate" }),
        }),
      );
      await waitFor(() => expect(focus).toHaveBeenCalledTimes(1));
    });
  });

  describe("prop: readOnly", () => {
    it("opens the popup when readOnly", async () => {
      const onValueChange = jest.fn();
      const user = userEvent.setup();
      await render(
        <Combobox.Root readOnly onValueChange={onValueChange}>
          <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>
          <Options />
        </Combobox.Root>,
      );

      await user.press(trigger());

      await waitFor(() => expect(list()).toBeOnTheScreen());
      await user.press(screen.getByRole("option", { name: "a" }));
      expect(onValueChange).not.toHaveBeenCalled();
      expect(list()).toBeOnTheScreen();
    });
  });

  describe("aria attributes", () => {
    it("does not set aria-readonly attribute when the input is outside the popup", async () => {
      await render(
        <Combobox.Root readOnly>
          <Combobox.Input testID="input" />
          <Combobox.Trigger testID="trigger" />
        </Combobox.Root>,
      );

      expect(trigger()).toHaveProp("role", "button");
      expect(trigger()).not.toHaveProp("aria-readonly");
      expect(screen.getByTestId("input")).toHaveProp("editable", false);
    });

    it("sets all aria attributes on the input when closed", async () => {
      await render(
        <Combobox.Root>
          <Combobox.Trigger testID="trigger" />
          <Options values={[]} />
        </Combobox.Root>,
      );

      expect(trigger()).toHaveProp("focusable", true);
      expect(trigger()).toHaveProp(
        "accessibilityState",
        expect.objectContaining({ expanded: false }),
      );
      expect(trigger()).toHaveProp("aria-haspopup", "dialog");
      expect(trigger()).not.toHaveProp("aria-controls");
    });

    it("sets all aria attributes on the trigger when open", async () => {
      const user = userEvent.setup();
      await render(
        <Combobox.Root>
          <Combobox.Trigger testID="trigger" />
          <Options values={[]} />
        </Combobox.Root>,
      );

      await user.press(trigger());
      await waitFor(() => expect(list()).toBeOnTheScreen());
      const popup = queryNativeRole("getByRole", "dialog");

      expect(trigger()).toHaveProp("focusable", true);
      expect(trigger()).toHaveProp(
        "accessibilityState",
        expect.objectContaining({ expanded: true }),
      );
      expect(trigger()).toHaveProp("aria-haspopup", "dialog");
      expect(popup.props.nativeID).toEqual(expect.any(String));
      expect(popup.props.nativeID).not.toBe("");
      expect(trigger()).toHaveProp("aria-controls", popup.props.nativeID);
    });
  });
});

describe("<Combobox.Root />", () => {
  describe("prop: readOnly", () => {
    it("should open the popup from the input and the trigger when readOnly", async () => {
      const onOpenChange = jest.fn();
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Combobox.Root readOnly onOpenChange={onOpenChange}>
          <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
          <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>
          <Options />
        </Combobox.Root>,
      );
      const input = screen.getByTestId("input");
      expect(input).toHaveProp("editable", false);

      await user.press(input);
      await waitFor(() => expect(list()).toBeOnTheScreen());
      await comboboxKeyboard("{Escape}");
      await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());
      await user.press(trigger());

      await waitFor(() => expect(list()).toBeOnTheScreen());
      expect(onOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
        [true, "input-press"],
        [false, "escape-key"],
        [true, "trigger-press"],
      ]);
    });
  });
});
