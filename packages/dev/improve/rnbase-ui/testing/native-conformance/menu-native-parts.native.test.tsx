import { PortalHost } from "@rnbase-ui/react/host";
import { PATIENT_CLICK_THRESHOLD } from "@rnbase-ui/react/internals/constants";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { useRef } from "react";
import { Linking, Pressable, Text, TextInput } from "react-native";
import {
  expectMenuFocus,
  focusMenuHost,
  hoverMenuPointer,
  observeMenuHost,
  pressMenuKeys,
  pressMenuPointer,
  releaseMenuTouch,
  renderMenuKeyboard,
  sendMenuPointer,
} from "#menu-keyboard-fixture";
import { nativeClock, nativeFocusObserved, renderUnderPortalHost } from "#overlay-fixture";

const { queryNativeRole } = require("#fixture");

describe("<Menu.Item />", () => {
  it.each([
    { name: "default", nativeButton: false },
    { name: "native button", nativeButton: true },
  ])(
    "primary mouse pointer down requests focus on a $name item before release and click",
    async ({ nativeButton }) => {
      const focusPhases: string[] = [];
      await renderMenuKeyboard(
        render,
        <Menu.Root open highlightItemOnHover={false}>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <TextInput
                  testID="start"
                  accessibilityLabel="Start"
                  data-test-menu-host="start"
                  ref={observeMenuHost("start", true)}
                />
                <Menu.Item
                  testID="item"
                  data-test-menu-host="item"
                  ref={observeMenuHost("item")}
                  closeOnClick={false}
                  nativeButton={nativeButton}
                  render={nativeButton ? <Pressable /> : undefined}
                  onPointerUp={() => {
                    expectMenuFocus(screen.getByTestId("item"), false);
                    focusPhases.push("pointerUp");
                  }}
                  onClick={() => {
                    expectMenuFocus(screen.getByTestId("item"), false);
                    focusPhases.push("click");
                  }}
                >
                  Item
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
        { deliverFocusTransitions: true },
      );
      const start = screen.getByTestId("start");
      const item = screen.getByTestId("item");
      await focusMenuHost(start);
      await hoverMenuPointer(item);
      expectMenuFocus(start, false);

      await sendMenuPointer(item, "pointerDown", { button: 0, buttons: 1 });
      await sendMenuPointer(item, "pointerUp", { button: 0, buttons: 0 });
      await releaseMenuTouch(item);
      expect(focusPhases).toEqual(["pointerUp", "click"]);
      expect(queryNativeRole("getByRole", "menu")).toBeOnTheScreen();
    },
  );
});

function makeRouteFixture(
  labels: [string, string],
  options?: { defaultHost?: boolean; onClick?: Menu.LinkItem.Props["onClick"] },
) {
  const origin = "https://menu.example";
  const navigate = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined).mockClear();
  const view = (
    <Menu.Root open>
      <Menu.Portal>
        <Menu.Positioner>
          <Menu.Popup>
            {["/", "/two"].map((path, index) => (
              <Menu.LinkItem
                key={path}
                href={origin + path}
                render={options?.defaultHost ? undefined : <Pressable />}
                onClick={options?.onClick}
                testID={path}
                data-test-menu-host={path}
                ref={observeMenuHost(path)}
              >
                <Text>{labels[index]}</Text>
              </Menu.LinkItem>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
  return { origin, view, navigate };
}

describe("<Menu.LinkItem />", () => {
  describe("rendering links", () => {
    it("a custom native link host requests navigation with Enter and Space", async () => {
      const { origin, view, navigate } = makeRouteFixture(["link 1", "link 2"]);
      await renderMenuKeyboard(render, view);
      expect(navigate).not.toHaveBeenCalled();

      for (const key of ["Enter", "Space"]) {
        for (const path of ["/two", "/"]) {
          const link = screen.getByTestId(path);
          await focusMenuHost(link);
          expectMenuFocus(link, false);
          await pressMenuKeys(`[${key}]`);
          expect(navigate).toHaveBeenLastCalledWith(origin + path);
        }
      }
      expect(navigate.mock.calls.flat()).toEqual([
        origin + "/two",
        origin + "/",
        origin + "/two",
        origin + "/",
      ]);
    });

    it("does not navigate when Space is pressed during an active typeahead session", async () => {
      const { origin, view, navigate } = makeRouteFixture(["Item One", "Item Two"]);
      await renderMenuKeyboard(render, view);
      const two = screen.getByTestId("/two");
      await focusMenuHost(screen.getByTestId("/"));
      await pressMenuKeys("Item T");
      await waitFor(() => expectMenuFocus(two, false));
      expect(two).toHaveProp("data-highlighted", "");
      expect(navigate).not.toHaveBeenCalled();
      await pressMenuKeys("[Space]");
      expect(navigate).not.toHaveBeenCalled();

      await pressMenuKeys("[Enter]");
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenLastCalledWith(origin + "/two");
    });
  });
});

it("opens a default native link once and respects a custom link's activation veto", async () => {
  const first = makeRouteFixture(["link 1", "link 2"], { defaultHost: true });
  const fixture = await renderMenuKeyboard(render, first.view);
  await pressMenuPointer(screen.getByTestId("/two"));
  expect(first.navigate.mock.calls).toEqual([[first.origin + "/two"]]);

  const onClick = jest.fn<
    ReturnType<NonNullable<Menu.LinkItem.Props["onClick"]>>,
    Parameters<NonNullable<Menu.LinkItem.Props["onClick"]>>
  >((event) => {
    event.preventDefault();
  });
  const second = makeRouteFixture(["link 1", "link 2"], { onClick });
  second.navigate.mockClear();
  await fixture.rerender(second.view);
  const link = screen.getByTestId("/two");
  await focusMenuHost(link);
  await pressMenuKeys("[Enter][Space]");
  await pressMenuPointer(link);
  expect(onClick).toHaveBeenCalledTimes(3);
  expect(second.navigate).not.toHaveBeenCalled();
});

const anchor = {
  measureInWindow(receive: (x: number, y: number, width: number, height: number) => void) {
    receive(40, 80, 80, 32);
  },
};

describe("<Menu.Portal />", () => {
  describe("prop: container", () => {
    it.each([
      { controlled: false, keepMounted: false },
      { controlled: true, keepMounted: false },
      { controlled: false, keepMounted: true },
    ])(
      "mounts and focuses an initially open menu inside an ancestor ref (controlled=$controlled, keepMounted=$keepMounted)",
      async ({ controlled, keepMounted }) => {
        function Fixture() {
          const container = useRef<React.ComponentRef<typeof PortalHost>>(null);
          return (
            <PortalHost ref={container} testID="container">
              <Menu.Root defaultOpen={!controlled} open={controlled ? true : undefined}>
                <Menu.Trigger>Open menu</Menu.Trigger>
                <Menu.Portal container={container} keepMounted={keepMounted} testID="portal">
                  <Menu.Positioner anchor={anchor} testID="positioner">
                    <Menu.Popup>
                      <Menu.Item>Item</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            </PortalHost>
          );
        }

        await render(<Fixture />);
        await fireEvent.layout(screen.getByTestId("positioner", { includeHiddenElements: true }), {
          x: 0,
          y: 0,
          width: 160,
          height: 124,
        });
        const region = screen.getByTestId("container");
        const popup = queryNativeRole("getByRole", "menu");
        expect(region).toContainElement(screen.getByTestId("portal"));
        expect(region).toContainElement(popup);
        await waitFor(() => expect(nativeFocusObserved(popup)).toBe(true));
      },
    );
  });
});

function HoverMenu({
  delay,
  onOpenChange,
}: {
  delay: number;
  onOpenChange?: Menu.Root.Props["onOpenChange"];
}) {
  return (
    <Menu.Root onOpenChange={onOpenChange}>
      <Menu.Trigger
        data-test-menu-host="hover-trigger"
        ref={observeMenuHost("hover-trigger")}
        openOnHover
        delay={delay}
      >
        Open
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner>
          <Menu.Popup>Content</Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

describe("<Menu.Trigger />", () => {
  describe("impatient clicks with `openOnHover=true`", () => {
    it("should keep the menu open when re-hovered and clicked within the patient threshold", async () => {
      jest.useFakeTimers();
      const onOpenChange = jest.fn();
      await renderMenuKeyboard(render, <HoverMenu delay={100} onOpenChange={onOpenChange} />);
      const trigger = screen.getByRole("button", { name: "Open" });
      await hoverMenuPointer(trigger);
      await nativeClock.tickAsync(100);
      expect(screen.getByText("Content")).toBeOnTheScreen();

      await nativeClock.tickAsync(PATIENT_CLICK_THRESHOLD);
      await sendMenuPointer(trigger, "pointerLeave");
      await hoverMenuPointer(trigger);
      await pressMenuPointer(trigger);

      expect(screen.getByText("Content")).toBeOnTheScreen();
      expect(onOpenChange.mock.calls.every(([open]) => open)).toBe(true);

      await nativeClock.tickAsync(PATIENT_CLICK_THRESHOLD);
      await pressMenuPointer(trigger);
      expect(screen.queryByText("Content")).toBeNull();
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "trigger-press" }),
      );
    });
  });

  it("removes pending native hover work when the open trigger unmounts", async () => {
    jest.useFakeTimers();
    const onOpenChange = jest.fn();
    const fixture = await renderMenuKeyboard(
      render,
      <HoverMenu delay={0} onOpenChange={onOpenChange} />,
    );
    const trigger = screen.getByRole("button", { name: "Open" });
    await hoverMenuPointer(trigger);
    expect(screen.getByText("Content")).toBeOnTheScreen();
    await sendMenuPointer(trigger, "pointerLeave");
    await fixture.unmount();
    await nativeClock.tickAsync(PATIENT_CLICK_THRESHOLD);
    expect(onOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
      [true, "trigger-hover"],
    ]);
  });

  it("uses the default native button semantics inside a Popover", async () => {
    await renderUnderPortalHost(
      <Popover.Root open>
        <Popover.Trigger>Open</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup>
              <Menu.Root>
                <Menu.Trigger testID="menu-trigger">Menu</Menu.Trigger>
                <Menu.Portal>
                  <Menu.Positioner>
                    <Menu.Popup>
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
    const trigger = screen.getByTestId("menu-trigger");
    expect(trigger).toBe(screen.getByRole("button", { name: "Menu" }));
    expect(trigger).toHaveProp("accessibilityState", expect.objectContaining({ expanded: false }));
    await fireEvent.press(trigger);
    expect(trigger).toHaveProp("accessibilityState", expect.objectContaining({ expanded: true }));
    expect(queryNativeRole("getByRole", "menu")).toBeOnTheScreen();
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
