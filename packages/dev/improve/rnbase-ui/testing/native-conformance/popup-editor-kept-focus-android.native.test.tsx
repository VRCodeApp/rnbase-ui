import * as React from "react";
import { Autocomplete } from "@rnbase-ui/react/autocomplete";
import { PortalHost } from "@rnbase-ui/react/host";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Platform, Text, TextInput } from "react-native";
import { holdFrames } from "#floating-focus-replay-fixture";
import { nativePublicHost } from "#overlay-fixture";

function Fixture({ keepMounted }: { keepMounted: boolean }) {
  const editor = React.useRef<React.ComponentRef<typeof TextInput>>(null);
  return (
    <PortalHost>
      <Autocomplete.Root items={["alpha"]}>
        <Autocomplete.Trigger testID="trigger">
          <Text>Open</Text>
        </Autocomplete.Trigger>
        <Autocomplete.Portal keepMounted={keepMounted}>
          <Autocomplete.Positioner>
            <Autocomplete.Popup initialFocus={editor}>
              <Autocomplete.Input ref={editor} testID="editor" />
            </Autocomplete.Popup>
          </Autocomplete.Positioner>
        </Autocomplete.Portal>
      </Autocomplete.Root>
    </PortalHost>
  );
}

async function openAndCountFrames(keepMounted: boolean) {
  jest.replaceProperty(Platform, "OS", "android");
  await render(<Fixture keepMounted={keepMounted} />);
  const frames = holdFrames();
  await fireEvent.press(screen.getByTestId("trigger", { includeHiddenElements: true }), {
    nativeEvent: { pointerType: "mouse", button: 0 },
  });
  const focus = jest
    .spyOn(nativePublicHost(screen.getByTestId("editor")) as TextInput, "focus")
    .mockClear();
  let count = 0;
  while (!focus.mock.calls.length && count < 6) {
    await frames.next();
    count += 1;
  }
  expect(focus).toHaveBeenCalledTimes(1);
  return count;
}

afterEach(() => jest.restoreAllMocks());

test("waits for Android to show a kept popup before focusing its editor", async () => {
  expect(await openAndCountFrames(true)).toBe(3);
});

test("focuses the editor of a newly mounted popup on the next frame", async () => {
  expect(await openAndCountFrames(false)).toBe(1);
});
