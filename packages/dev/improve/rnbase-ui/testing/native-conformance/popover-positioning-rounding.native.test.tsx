import * as React from "react";
import { Popover } from "@rnbase-ui/react/popover";
import { act, screen } from "@testing-library/react-native";
import { PixelRatio, Text } from "react-native";
import {
  measureNativeFixture,
  nativeLayout,
  nativePositionerRect,
  renderUnderPortalHost,
} from "#overlay-fixture";

// Android rounds a view's edges to whole pixels. A size that is a fraction of a pixel can then be
// reported one pixel larger or smaller depending on where the view sits, so repositioning for that
// difference moves the view and changes the report again, without end.
it("keeps a popup in place when its reported size differs by one physical pixel", async () => {
  jest.spyOn(PixelRatio, "get").mockReturnValue(2.625);
  await renderUnderPortalHost(
    <Popover.Root defaultOpen>
      <Popover.Trigger>Toggle</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner testID="popup-positioner">
          <Popover.Popup testID="popup">
            <Text>Content</Text>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>,
  );
  // An anchor in the middle of the window leaves the centered popup free to move with its width.
  measureNativeFixture(screen.getByRole("button", { name: "Toggle" }), () => ({
    x: 300,
    y: 100,
    width: 100,
    height: 40,
  }));
  const positioner = () => screen.getByTestId("popup-positioner");
  async function report(width: number) {
    await nativeLayout(positioner(), width, 64);
    await act(async () => {});
    return nativePositionerRect(positioner()).x;
  }
  const placed = await report(682 / 2.625);
  expect(await report(683 / 2.625)).toBe(placed);
  expect(await report(682 / 2.625)).toBe(placed);
  // A real size change still moves the popup.
  expect(await report(700 / 2.625)).not.toBe(placed);
});
