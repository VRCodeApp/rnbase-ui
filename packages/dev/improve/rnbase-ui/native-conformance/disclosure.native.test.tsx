import * as React from "react";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Accordion } from "@rnbase-ui/react/accordion";

describe("<Accordion.Root />", () => {
  describe("BaseUIChangeEventDetails", () => {
    it("onValueChange cancel() prevents closing while uncontrolled", async () => {
      const change = jest.fn<void, Parameters<NonNullable<Accordion.Root.Props["onValueChange"]>>>(
        (_value, details) => details.cancel(),
      );

      await render(
        <Accordion.Root defaultValue={[0]} onValueChange={change}>
          <Accordion.Item value={0}>
            <Accordion.Header>
              <Accordion.Trigger>Trigger 1</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel testID="panel">Panel contents 1</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>,
      );
      const trigger = screen.getByRole("button");
      await userEvent.setup().press(trigger);
      expect(trigger).toBeExpanded();
      // React Native renders the panel string in a Text child. Expansion belongs to the panel View.
      expect(screen.getByTestId("panel")).toHaveProp("data-open");
      expect(change).toHaveBeenCalledTimes(1);
      expect(change.mock.lastCall?.[0]).toEqual([]);
    });
  });
});
