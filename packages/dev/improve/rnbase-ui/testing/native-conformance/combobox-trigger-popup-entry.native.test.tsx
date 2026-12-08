import * as React from "react";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Field } from "@rnbase-ui/react/field";
import { PortalHost } from "@rnbase-ui/react/host";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform, Text } from "react-native";
import { holdFrames } from "#floating-focus-replay-fixture";

afterEach(() => jest.restoreAllMocks());

test("keeps the field untouched while a pressed trigger's popup has yet to take focus", async () => {
  jest.replaceProperty(Platform, "OS", "android");
  const validate = jest.fn(() => "error");
  await render(
    <PortalHost>
      <Field.Root validationMode="onBlur" validate={validate}>
        <Combobox.Root>
          <Combobox.Trigger testID="trigger">
            <Text>Open</Text>
          </Combobox.Trigger>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <Combobox.Item value="1">
                    <Text>Option 1</Text>
                  </Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </Field.Root>
    </PortalHost>,
  );
  const trigger = () => screen.getByTestId("trigger", { includeHiddenElements: true });
  await fireEvent(trigger(), "focus", { nativeEvent: {} });
  const frames = holdFrames();
  await fireEvent.press(trigger(), { nativeEvent: { pointerType: "mouse", button: 0 } });
  await fireEvent(trigger(), "blur", { nativeEvent: {} });
  for (let frame = 0; frame < 4; frame += 1) await frames.next();

  expect(validate).not.toHaveBeenCalled();
  expect(trigger()).toHaveProp("data-focused", "");
  expect(trigger()).not.toHaveProp("data-touched");
});
