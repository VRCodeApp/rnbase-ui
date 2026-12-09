import * as React from "react";
import { createPopupWindowHarness } from "#popup-window-fabric";

jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);

const fabric = createPopupWindowHarness({
  getBoundingClientRect: () => [0, 0, 240, 48],
  getInnerSize: () => [390, 844],
});
const { View } = require("react-native") as typeof import("react-native");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Popover } =
  require("@rnbase-ui/react/popover") as typeof import("@rnbase-ui/react/popover");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

const surface = 1;

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

// A modal suspends the host's popup Tab order. Triggers outside it must keep their Views, which
// hold focus, component state and the target that a later popup returns focus to.
it("keeps a Popover trigger mounted while a modal Dialog opens and closes", async () => {
  const mounted = jest.fn();
  const unmounted = jest.fn();
  function Label() {
    React.useEffect(() => {
      mounted();
      return unmounted;
    }, []);
    return <View testID="label" />;
  }
  const trigger = React.createRef<React.ComponentRef<typeof Popover.Trigger>>();
  const render = (open: boolean) =>
    React.act(async () =>
      fabric.renderer.render(
        <PortalHost>
          <Popover.Root>
            <Popover.Trigger ref={trigger} testID="trigger">
              <Label />
            </Popover.Trigger>
          </Popover.Root>
          <Dialog.Root open={open}>
            <Dialog.Portal>
              <Dialog.Popup testID="modal" />
            </Dialog.Portal>
          </Dialog.Root>
        </PortalHost>,
        surface,
        null,
        true,
      ),
    );

  await render(false);
  const host = trigger.current;
  expect(host === null).toBe(false);

  await render(true);
  expect(fabric.find(surface, "modal")).toBeTruthy();
  expect(trigger.current === host).toBe(true);

  await render(false);
  expect(trigger.current === host).toBe(true);
  expect(mounted).toHaveBeenCalledTimes(1);
  expect(unmounted).not.toHaveBeenCalled();
});
