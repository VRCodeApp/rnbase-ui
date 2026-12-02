import * as React from "react";
import { View } from "react-native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Toggle } from "@rnbase-ui/react/toggle";

describe("<Toggle />", () => {
  describe("pressed state", () => {
    it("controlled", async () => {
      function App() {
        const [pressed, setPressed] = React.useState(false);
        return (
          <View>
            <Checkbox.Root checked={pressed} onCheckedChange={() => setPressed(!pressed)} />
            <Toggle pressed={pressed} />
          </View>
        );
      }

      await render(<App />);
      const checkbox = screen.getByRole("checkbox");
      const button = screen.getByRole("button");
      const user = userEvent.setup();

      expect(button).toHaveProp("accessibilityState", expect.objectContaining({ checked: false }));
      await user.press(checkbox);
      expect(button).toHaveProp("accessibilityState", expect.objectContaining({ checked: true }));
      await user.press(checkbox);
      expect(button).toHaveProp("accessibilityState", expect.objectContaining({ checked: false }));
    });
  });
});
