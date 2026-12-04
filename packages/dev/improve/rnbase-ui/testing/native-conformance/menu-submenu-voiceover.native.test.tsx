import { Menu } from "@rnbase-ui/react/menu";
import { platform } from "@rnbase-ui/utils/platform";
import { fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";
import {
  deliverAcceptedNativeFocus,
  nativeBubble,
  nativePublicHost,
  renderUnderPortalHost,
} from "#overlay-fixture";

function TestMenu() {
  return (
    <Menu.Root>
      <Menu.Trigger>Open menu</Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner testID="parent-positioner">
          <Menu.Popup>
            <Menu.SubmenuRoot>
              <Menu.SubmenuTrigger>More</Menu.SubmenuTrigger>
              <Menu.Portal>
                <Menu.Positioner testID="child-positioner">
                  <Menu.Popup testID="submenu">
                    <Menu.Item>Alpha</Menu.Item>
                    <Menu.Item>Beta</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.SubmenuRoot>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

type Node = ReturnType<typeof screen.getByTestId>;
async function layout(testID: string) {
  await fireEvent.layout(await screen.findByTestId(testID, { includeHiddenElements: true }), {
    x: 0,
    y: 0,
    width: 160,
    height: 124,
  });
}
function expectFocusRequest(node: Node) {
  const host = nativePublicHost(node);
  // The preset shares its focus mock across Views. Check the calling host.
  expect(jest.spyOn(host, "focus").mock.contexts.at(-1) === host).toBe(true);
}

async function keyDown(target: Node, key: string) {
  return nativeBubble(target, "onKeyDown", {
    type: "keydown",
    key,
    nativeEvent: { type: "keydown", key },
  });
}

async function openWithKey(key: "ArrowRight" | "Enter") {
  expect(Platform.OS).toBe("ios");
  expect(platform.screenReader.voiceOver).toBe(true);
  await renderUnderPortalHost(<TestMenu />);
  const opener = screen.getByRole("button", { name: "Open menu" });
  await deliverAcceptedNativeFocus(opener);
  await keyDown(opener, "Enter");
  await layout("parent-positioner");
  const trigger = await screen.findByRole("menuitem", { name: "More" });
  await waitFor(() => expectFocusRequest(trigger));
  expect(trigger.props.accessibilityState?.expanded).toBe(false);
  await deliverAcceptedNativeFocus(trigger);
  await keyDown(trigger, key);
  await layout("child-positioner");
  const first = await screen.findByRole("menuitem", { name: "Alpha" });
  await waitFor(() => expectFocusRequest(first));
  expect(screen.getByTestId("submenu")).toBeOnTheScreen();
  expect(screen.getByRole("menuitem", { name: "More", includeHiddenElements: true })).toBe(trigger);
  expect(trigger.props.accessibilityState?.expanded).toBeUndefined();
}

describe("<Menu.SubmenuTrigger /> with VoiceOver", () => {
  it("omits the expanded state when the submenu is opened with ArrowRight", () =>
    openWithKey("ArrowRight"));
  it("omits the expanded state when the submenu is opened with Enter", () => openWithKey("Enter"));

  it("keeps the expanded state when the submenu is opened with a pointer", async () => {
    await renderUnderPortalHost(<TestMenu />);
    const opener = screen.getByRole("button", { name: "Open menu" });
    const user = userEvent.setup();
    await user.press(opener);
    await layout("parent-positioner");
    const trigger = await screen.findByRole("menuitem", { name: "More" });
    expect(trigger.props.accessibilityState?.expanded).toBe(false);
    await user.press(trigger);
    await layout("child-positioner");
    expect(await screen.findByTestId("submenu")).toBeOnTheScreen();
    expect(screen.getByRole("menuitem", { name: "More", includeHiddenElements: true })).toBe(
      trigger,
    );
    expect(trigger.props.accessibilityState?.expanded).toBe(true);
  });
});
