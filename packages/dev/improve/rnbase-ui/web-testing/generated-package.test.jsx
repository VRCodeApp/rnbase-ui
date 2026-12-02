import * as React from "react";
import { render, screen } from "@testing-library/react";
import { Button } from "@base-ui/react";
import { Button as ButtonSubpath } from "@base-ui/react/button";
import { Button as PublishedButton } from "@rnbase-ui/react/button";
it("resolves component exports to one generated component and renders it through React Native Web", () => {
  expect(Button).toBe(PublishedButton);
  expect(ButtonSubpath).toBe(PublishedButton);
  render(
    <Button
      testID="react-native-host"
      accessibilityLabel="Generated host"
      accessibilityState={{ expanded: false }}
      style={{ paddingHorizontal: 7 }}
    >
      Child text
    </Button>,
  );
  expect(screen.getByRole("button", { name: "Generated host" })).toHaveProperty(
    "tagName",
    "BUTTON",
  );
  const host = screen.getByTestId("react-native-host");
  expect(host).toHaveTextContent("Child text");
  expect(host).toHaveAttribute("aria-expanded", "false");
  expect(host).toHaveStyle({ paddingLeft: "7px", paddingRight: "7px" });
});
