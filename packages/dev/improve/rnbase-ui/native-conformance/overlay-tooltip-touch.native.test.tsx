import { render, screen, userEvent } from "@testing-library/react-native";
import { Tooltip } from "@rnbase-ui/react/tooltip";

it.each([true, false])(
  "handles a press after a touch-opened tooltip (closeOnClick=%s)",
  async (closeOnClick) => {
    const onOpenChange = jest.fn();
    const user = userEvent.setup();
    await render(
      <Tooltip.Root onOpenChange={onOpenChange}>
        <Tooltip.Trigger testID="trigger" delay={0} closeOnClick={closeOnClick}>
          Target
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner>
            <Tooltip.Popup testID="popup">Explanation</Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>,
    );

    const trigger = screen.getByTestId("trigger");
    await user.longPress(trigger, { duration: 500 });
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: "trigger-hover" }),
    );

    await user.press(trigger);
    if (closeOnClick) {
      expect(screen.queryByTestId("popup")).toBeNull();
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "trigger-press" }),
      );
    } else {
      expect(screen.getByTestId("popup")).toBeOnTheScreen();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    }
  },
);
