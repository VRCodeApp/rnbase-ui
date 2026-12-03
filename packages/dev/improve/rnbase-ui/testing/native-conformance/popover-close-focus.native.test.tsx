import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { measureNestedFixtureAnchor, renderUnderPortalHost } from "#overlay-fixture";

async function openPopover(modal: true | "trap-focus", withClose: boolean) {
  await renderUnderPortalHost(
    <>
      <Button testID="outside">Outside</Button>
      <Popover.Root defaultOpen modal={modal}>
        <Popover.Trigger testID="trigger">Trigger</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner testID="popup-positioner">
            <Popover.Popup testID="popup">
              {withClose ? <Popover.Close accessibilityLabel="Close popover" /> : "Content"}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </>,
  );
  measureNestedFixtureAnchor(screen.getByTestId("trigger", { includeHiddenElements: true }));
  await fireEvent.layout(screen.getByTestId("popup-positioner"), {
    x: 0,
    y: 0,
    width: 160,
    height: 64,
  });
}

describe("<Popover.Close />", () => {
  it.each([true, "trap-focus"] as const)(
    "enables modal focus management when `modal=%s` and close is rendered",
    async (modal) => {
      await openPopover(modal, true);
      await waitFor(() => {
        expect(screen.queryByTestId("outside")).toBeNull();
        expect(screen.getByTestId("outside", { includeHiddenElements: true })).toBeOnTheScreen();
        expect(screen.getByTestId("popup")).toHaveProp("accessibilityViewIsModal", true);
      });
    },
  );

  it("does not enable modal focus management when close is not rendered", async () => {
    await openPopover(true, false);
    expect(screen.getByText("Content")).toBeVisible();
    expect(screen.getByTestId("outside")).toBeVisible();
    expect(screen.getByTestId("popup")).toHaveProp("accessibilityViewIsModal", false);
  });
});
