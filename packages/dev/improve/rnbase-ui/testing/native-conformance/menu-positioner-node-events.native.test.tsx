import { dirname, resolve } from "node:path";
import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, screen, waitFor, userEvent } from "@testing-library/react-native";
import {
  flushOverlayCloseFocus,
  measureNestedFixtureAnchor,
  nativeEscape,
  renderUnderPortalHost,
} from "#overlay-fixture";

type MenuPositioner = React.ComponentRef<typeof Menu.Positioner>;
type NodeOpenChange = { open: boolean; parentNodeId: string | null };

const nativeBuild = resolve(dirname(require.resolve("@rnbase-ui/react/menu")), "../..");

// Observe the same private event as the pinned suite. All popup state changes flow through the
// public package, so the observer sees the events emitted by the mounted components.
const { getMenuTreeEvents } = require(resolve(nativeBuild, "menu/utils/menuTreeEvents.js")) as {
  getMenuTreeEvents(
    this: void,
    tree: object,
  ): {
    on(name: "nodeOpenChange", callback: (event: NodeOpenChange) => void): void;
    off(name: "nodeOpenChange", callback: (event: NodeOpenChange) => void): void;
  };
};
const { useMenuRootContext } = require(resolve(nativeBuild, "menu/root/MenuRootContext.js")) as {
  useMenuRootContext(this: void): { store: { useState(key: "popupTree"): object } };
};
const { usePopoverRootContext } = require(
  resolve(nativeBuild, "popover/root/PopoverRootContext.js"),
) as {
  usePopoverRootContext(this: void): { useState(key: "popupNodeId"): string | undefined };
};
const hidden = { includeHiddenElements: true };

function MenuOpenChangeLog({
  log,
  positioner,
}: {
  log: string[];
  positioner: React.RefObject<MenuPositioner | null>;
}) {
  const tree = useMenuRootContext().store.useState("popupTree");
  React.useEffect(() => {
    const events = getMenuTreeEvents(tree);
    function record({ open, parentNodeId }: NodeOpenChange) {
      log.push(
        `open=${open} parent=${parentNodeId ?? "none"} positioner=${positioner.current != null}`,
      );
    }
    events.on("nodeOpenChange", record);
    return () => events.off("nodeOpenChange", record);
  }, [log, positioner, tree]);
  return null;
}

function CapturePopoverNodeId({ nodeId }: { nodeId: React.RefObject<string | undefined | null> }) {
  const id = usePopoverRootContext().useState("popupNodeId");
  React.useLayoutEffect(() => {
    nodeId.current = id;
  }, [id, nodeId]);
  return null;
}

async function openAndPlace(user: ReturnType<typeof userEvent.setup>, name: "Popover" | "Menu") {
  const trigger = await screen.findByRole("button", { name });
  measureNestedFixtureAnchor(trigger);
  await user.press(trigger);
  const family = name.toLowerCase();
  const positioner = screen.getByTestId(`${family}-positioner`, hidden);
  await fireEvent.layout(positioner, { x: 0, y: 0, width: 160, height: 64 });
  await waitFor(() => expect(positioner).toHaveStyle({ left: 10, top: 102 }));
  return screen.getByTestId(`${family}-popup`);
}

afterAll(flushOverlayCloseFocus);

describe("<Menu.Positioner />", () => {
  describe("nodeOpenChange across popup families", () => {
    it("fires while the positioner is mounted for a menu nested in a popover", async () => {
      const log: string[] = [];
      const popoverNodeId = React.createRef<string | undefined>();
      const positioner = React.createRef<MenuPositioner>();
      await renderUnderPortalHost(
        <Popover.Root>
          <CapturePopoverNodeId nodeId={popoverNodeId} />
          <Popover.Trigger>Popover</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner testID="popover-positioner">
              <Popover.Popup testID="popover-popup">
                <Menu.Root>
                  <MenuOpenChangeLog log={log} positioner={positioner} />
                  <Menu.Trigger>Menu</Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Positioner ref={positioner} testID="menu-positioner">
                      <Menu.Popup testID="menu-popup">
                        <Menu.Item>Item</Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );

      const user = userEvent.setup();
      await openAndPlace(user, "Popover");
      log.push("popover opened");
      const popup = await openAndPlace(user, "Menu");
      expect(await screen.findByRole("menuitem", { name: "Item" })).toBeOnTheScreen();
      log.push("menu opened");
      await nativeEscape(popup);
      await waitFor(() => expect(screen.queryByTestId("menu-positioner", hidden)).toBeNull());
      log.push("menu closed");

      expect(popoverNodeId.current).toEqual(expect.any(String));
      expect(log).toEqual([
        "popover opened",
        `open=true parent=${popoverNodeId.current} positioner=true`,
        "menu opened",
        `open=false parent=${popoverNodeId.current} positioner=true`,
        "menu closed",
      ]);
    });

    it("fires while the positioner is mounted for a menu with a popover nested in it", async () => {
      const log: string[] = [];
      const positioner = React.createRef<MenuPositioner>();
      await renderUnderPortalHost(
        <Menu.Root>
          <MenuOpenChangeLog log={log} positioner={positioner} />
          <Menu.Trigger>Menu</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner ref={positioner} testID="menu-positioner">
              <Menu.Popup testID="menu-popup">
                <Popover.Root>
                  <Popover.Trigger>Popover</Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Positioner testID="popover-positioner">
                      <Popover.Popup testID="popover-popup">
                        <Button>Inside</Button>
                      </Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      const user = userEvent.setup();
      const menu = await openAndPlace(user, "Menu");
      log.push("menu opened");
      const popover = await openAndPlace(user, "Popover");
      expect(screen.getByRole("button", { name: "Inside" })).toBeOnTheScreen();
      log.push("popover opened");
      await nativeEscape(popover);
      await waitFor(() => expect(screen.queryByTestId("popover-popup", hidden)).toBeNull());
      log.push(
        `popover closed, menu open=${screen.queryByTestId("menu-positioner", hidden) != null}`,
      );

      await nativeEscape(menu);
      await waitFor(() => expect(screen.queryByTestId("menu-positioner", hidden)).toBeNull());
      log.push("menu closed");

      expect(log).toEqual([
        "open=true parent=none positioner=true",
        "menu opened",
        "popover opened",
        "popover closed, menu open=true",
        "open=false parent=none positioner=true",
        "menu closed",
      ]);
    });
  });
});
