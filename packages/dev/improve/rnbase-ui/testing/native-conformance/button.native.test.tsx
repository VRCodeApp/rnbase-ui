import * as React from "react";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";

describe("<Button />", () => {
  describe("prop: focusableWhenDisabled", () => {
    it("native button: allows hover handlers while blocking activation", async () => {
      const onPress = jest.fn();
      const onPointerMove = jest.fn();
      await render(
        <Button disabled focusableWhenDisabled onPress={onPress} onPointerMove={onPointerMove} />,
      );
      const button = screen.getByRole("button");
      expect(button).toHaveProp("focusable", true);
      expect(button).toHaveProp("data-disabled", "");
      expect(button).toBeDisabled();

      await fireEvent(button, "pointerMove", { nativeEvent: { pointerType: "mouse" } });
      expect(onPointerMove).toHaveBeenCalled();

      await userEvent.setup().press(button);
      expect(onPress).toHaveBeenCalledTimes(0);
    });
  });
});
