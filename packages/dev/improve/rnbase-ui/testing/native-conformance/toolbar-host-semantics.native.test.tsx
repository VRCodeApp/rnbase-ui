import { Switch } from "@rnbase-ui/react/switch";
import { Toolbar } from "@rnbase-ui/react/toolbar";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";

describe("<Toolbar.Button />", () => {
  describe("prop: disabled", () => {
    it("uses the disabled attribute when focusableWhenDisabled is false", async () => {
      const press = jest.fn();
      function ToolbarButton({ disabled, focusableWhenDisabled }: Toolbar.Button.Props) {
        return (
          <Toolbar.Root>
            <Toolbar.Button
              disabled={disabled}
              focusableWhenDisabled={focusableWhenDisabled}
              onPress={press}
            >
              Save
            </Toolbar.Button>
          </Toolbar.Root>
        );
      }

      const view = await render(<ToolbarButton disabled focusableWhenDisabled={false} />);
      const button = () => screen.getByRole("button", { name: "Save" });
      expect(button()).toBeDisabled();
      expect(button()).toHaveProp("data-disabled", "");
      expect(button()).toHaveProp("focusable", false);
      await userEvent.setup().press(button());
      expect(press).not.toHaveBeenCalled();

      await view.rerender(<ToolbarButton disabled focusableWhenDisabled />);
      expect(button()).toBeDisabled();
      expect(button()).toHaveProp("focusable", true);
      await userEvent.setup().press(button());
      expect(press).not.toHaveBeenCalled();

      await view.rerender(<ToolbarButton focusableWhenDisabled={false} />);
      expect(button()).toBeEnabled();
      await userEvent.setup().press(button());
      expect(press).toHaveBeenCalledTimes(1);
    });
  });

  describe("rendering other Base UI components", () => {
    describe("Switch", () => {
      it("renders a switch", async () => {
        const view = await render(
          <Toolbar.Root>
            <Toolbar.Button testID="button" render={<Switch.Root />} />
          </Toolbar.Root>,
        );

        expect(screen.getByTestId("button")).toBe(screen.getByRole("switch"));
        expect(screen.queryByRole("button")).toBeNull();

        await view.rerender(
          <Toolbar.Root>
            <Toolbar.Button testID="button" />
          </Toolbar.Root>,
        );
        expect(screen.getByTestId("button")).toBe(screen.getByRole("button"));
        expect(screen.queryByRole("switch")).toBeNull();
      });
    });
  });
});

describe("<Toolbar.Input />", () => {
  describe("pointer interactions", () => {
    it("prevents click default actions while disabled", async () => {
      const press = jest.fn();
      function Input({ disabled }: { disabled: boolean }) {
        return (
          <Toolbar.Root>
            <Toolbar.Input disabled={disabled} testID="input" onPress={press} />
          </Toolbar.Root>
        );
      }

      const view = await render(<Input disabled />);
      const input = () => screen.getByTestId("input");
      const pointerDown = {
        nativeEvent: { button: 0, pointerType: "mouse" },
        preventDefault: jest.fn(),
      };
      const pressEvent = {
        nativeEvent: { pageX: 0, pageY: 0 },
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
      };

      expect(input().type).toBe("TextInput");
      expect(input()).toHaveProp("editable", false);
      expect(input().props.onPress).toBeUndefined();
      // Exercise the registered callback even when the renderer filters a disabled input.
      await act(() => input().props.onPointerDown(pointerDown));
      expect(pointerDown.preventDefault).toHaveBeenCalledTimes(1);
      await fireEvent.press(input(), pressEvent);
      expect(press).not.toHaveBeenCalled();

      await view.rerender(<Input disabled={false} />);
      expect(input()).not.toHaveProp("editable", false);
      pointerDown.preventDefault.mockClear();
      await act(() => input().props.onPointerDown(pointerDown));
      expect(pointerDown.preventDefault).not.toHaveBeenCalled();
      await fireEvent.press(input(), pressEvent);
      expect(press).toHaveBeenCalledTimes(1);
      expect(pressEvent.defaultPrevented).toBe(false);
    });
  });
});
