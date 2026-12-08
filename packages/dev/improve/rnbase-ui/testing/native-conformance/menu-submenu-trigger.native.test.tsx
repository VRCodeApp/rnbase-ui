// Install the Android host boundary before loading the public packages.
import {
  expectMenuFocus,
  focusMenuHost,
  hoverMenuPointer,
  menuCallbackHost,
  observeMenuHost,
  pressMenuKeys,
  renderMenuKeyboard,
  sendMenuPointer,
  waitMenuFrame,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { Menu } from "@rnbase-ui/react/menu";
import { SafeReact } from "@rnbase-ui/utils/safeReact";
import { reset as resetWarnings } from "@rnbase-ui/utils/warn";
import { fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Platform, Pressable, Text } from "react-native";
import { nativePublicHost } from "#overlay-fixture";

const hidden = { includeHiddenElements: true };
const measured = { "data-test-collection-positioner": "" };
const warning =
  "Base UI: A disabled element was detected on <Menu.SubmenuTrigger>. To properly disable the trigger, use the `disabled` prop on the component instead of setting it on the rendered element.";
type Node = ReturnType<typeof screen.getByTestId>;

function PlainMenu({
  parentOpen,
  triggerProps,
  onOpenChange,
  icon = false,
  showNext = false,
  showBeta = true,
  numbered = false,
  actionLabel = "Open menu",
  observeParent = false,
}: {
  parentOpen?: boolean;
  triggerProps?: Menu.SubmenuTrigger.Props;
  onOpenChange?: Menu.SubmenuRoot.Props["onOpenChange"];
  icon?: boolean;
  showNext?: boolean;
  showBeta?: boolean;
  numbered?: boolean;
  actionLabel?: string;
  observeParent?: boolean;
}) {
  return (
    <Menu.Root defaultOpen={parentOpen}>
      <Menu.Trigger ref={observeMenuHost("root-trigger")} data-test-menu-host="root-trigger">
        {actionLabel}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner {...measured}>
          <Menu.Popup
            testID="parent-menu"
            {...(observeParent && {
              ref: observeMenuHost("parent-menu"),
              "data-test-menu-host": "parent-menu",
            })}
          >
            {numbered && <Menu.Item>1</Menu.Item>}
            <Menu.SubmenuRoot onOpenChange={onOpenChange}>
              <Menu.SubmenuTrigger
                {...triggerProps}
                ref={observeMenuHost("submenu-trigger")}
                testID="submenu-trigger"
                data-test-menu-host="submenu-trigger"
              >
                {numbered ? "2" : "More"}
                {icon && <Text testID="icon">▸</Text>}
              </Menu.SubmenuTrigger>
              <Menu.Portal>
                <Menu.Positioner {...measured}>
                  <Menu.Popup testID="submenu">
                    <Menu.Item ref={observeMenuHost("alpha")} data-test-menu-host="alpha">
                      {numbered ? "2.1" : "Alpha"}
                    </Menu.Item>
                    {showBeta && <Menu.Item>{numbered ? "2.2" : "Beta"}</Menu.Item>}
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.SubmenuRoot>
            {showNext && (
              <Menu.Item ref={observeMenuHost("next")} data-test-menu-host="next">
                Play Next
              </Menu.Item>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function FilterableMenu({ keepMounted }: { keepMounted?: boolean }) {
  return (
    <Menu.FilterProvider>
      <Menu.Root defaultOpen>
        <Menu.Trigger>Open menu</Menu.Trigger>
        <Menu.Portal keepMounted={keepMounted}>
          <Menu.Positioner {...measured}>
            <Menu.Popup testID="parent-menu">
              <Menu.Input
                aria-label="Filter actions"
                ref={observeMenuHost("parent-input", true)}
                data-test-menu-host="parent-input"
              />
              <Menu.List>
                <Menu.Item>Share</Menu.Item>
                <Menu.FilterProvider>
                  <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger
                      ref={observeMenuHost("submenu-trigger")}
                      data-test-menu-host="submenu-trigger"
                      testID="submenu-trigger"
                    >
                      More
                    </Menu.SubmenuTrigger>
                    <Menu.Portal keepMounted={keepMounted}>
                      <Menu.Positioner {...measured}>
                        <Menu.Popup testID="submenu">
                          <Menu.Input
                            aria-label="Filter more"
                            ref={observeMenuHost("submenu-input", true)}
                            data-test-menu-host="submenu-input"
                          />
                          <Menu.List>
                            <Menu.Item>Alpha</Menu.Item>
                          </Menu.List>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                </Menu.FilterProvider>
              </Menu.List>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </Menu.FilterProvider>
  );
}

async function renderMenu(element: React.ReactElement) {
  return renderMenuKeyboard(render, element, {
    deliverFocusTransitions: true,
    observeOrder: true,
    observeContainment: true,
  });
}

function pressResponder(trigger: Node) {
  expect(trigger.props.onResponderGrant).toEqual(expect.any(Function));
  expect(trigger.props.onResponderRelease).toEqual(expect.any(Function));
  return userEvent.setup().press(trigger);
}

async function openParent(name = "Open menu") {
  await pressResponder(screen.getByRole("button", { name }));
  await waitMenuFrame();
  return screen.getByTestId("submenu-trigger");
}

function activate(trigger: Node, descendant = trigger) {
  expect(trigger).toHaveProp(
    "accessibilityActions",
    expect.arrayContaining([{ name: "activate" }]),
  );
  const host = menuCallbackHost(trigger);
  const target = descendant === trigger ? host : nativePublicHost(descendant);
  // The native action belongs to the registered trigger. Exercise the case where a
  // composed event also identifies a descendant, while keeping delivery at the trigger.
  return fireEvent(trigger, "accessibilityAction", {
    nativeEvent: { actionName: "activate" },
    target,
    currentTarget: host,
    preventDefault() {},
    stopPropagation() {},
  });
}

function submenu() {
  return screen.queryByTestId("submenu", hidden);
}

async function settleFocus() {
  await waitMenuFrame();
  await waitMenuFrame();
}

describe("<Menu.SubmenuTrigger /> with a screen reader press", () => {
  it("toggles the submenu on repeated screen reader activation with the default `openOnHover`", async () => {
    await renderMenu(<PlainMenu />);
    const trigger = await openParent();

    await activate(trigger);
    expect(submenu()).toBeOnTheScreen();
    await settleFocus();

    await activate(trigger);
    await waitFor(() => expect(submenu()).toBeNull());
    expect(screen.getByTestId("parent-menu", hidden)).toBeOnTheScreen();
    await settleFocus();

    await activate(trigger);
    expect(submenu()).toBeOnTheScreen();
    await settleFocus();
    expect(screen.getByTestId("parent-menu", hidden)).toBeOnTheScreen();
  });

  it("does not close the submenu on the trailing click of a screen reader press with `openOnHover={false}`", async () => {
    const onOpenChange = jest.fn();
    await renderMenu(
      <PlainMenu onOpenChange={onOpenChange} triggerProps={{ openOnHover: false }} />,
    );
    const trigger = await openParent();
    await activate(trigger);
    expect(submenu()).toBeOnTheScreen();

    // Pressability filters a pointer-typed trailing click. Native accessibility activation
    // itself is a single event from the registered action handler.
    const host = menuCallbackHost(trigger);
    await fireEvent(trigger, "click", {
      currentTarget: host,
      target: host,
      nativeEvent: { pointerType: "mouse" },
    });
    await settleFocus();

    expect(submenu()).toBeOnTheScreen();
    expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true]);
  });

  it("opens on a screen reader press without waiting a frame", async () => {
    await renderMenu(<PlainMenu />);
    const trigger = await openParent();
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    try {
      await activate(trigger);
      expect(submenu()).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });

  it("reports the trigger, not a pressed descendant, as the opener", async () => {
    const onOpenChange = jest.fn();
    await renderMenu(<PlainMenu icon onOpenChange={onOpenChange} />);
    const trigger = await openParent();

    await activate(trigger, screen.getByTestId("icon"));

    expect(submenu()).toBeOnTheScreen();
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ trigger: menuCallbackHost(trigger) }),
    );
  });

  it("ignores an ordinary mouse press with the default `openOnHover`", async () => {
    await renderMenu(<PlainMenu />);
    const trigger = await openParent();

    await sendMenuPointer(trigger, "pointerDown", {
      pointerType: "mouse",
      width: 1,
      height: 1,
      pressure: 0,
      detail: 0,
      button: 0,
      buttons: 1,
    });
    await pressResponder(trigger);
    await settleFocus();

    expect(submenu()).toBeNull();
  });

  it("opens a filterable submenu from a filterable parent and focuses its input", async () => {
    await renderMenu(<FilterableMenu />);
    await waitMenuFrame();
    expectMenuFocus(screen.getByRole("searchbox", { name: "Filter actions" }));

    await activate(screen.getByTestId("submenu-trigger"));
    await settleFocus();

    expect(submenu()).toBeOnTheScreen();
    expectMenuFocus(screen.getByRole("searchbox", { name: "Filter more" }));
  });

  it("keeps focus in a kept-mounted filterable submenu opened by a screen reader press", async () => {
    await renderMenu(<FilterableMenu keepMounted />);
    await waitMenuFrame();
    expectMenuFocus(screen.getByRole("searchbox", { name: "Filter actions" }));

    await activate(screen.getByTestId("submenu-trigger"));
    await waitMenuFrame();
    expectMenuFocus(screen.getByRole("searchbox", { name: "Filter more" }));

    await settleFocus();
    expectMenuFocus(screen.getByRole("searchbox", { name: "Filter more" }));
  });
});

describe("<Menu.SubmenuTrigger />", () => {
  it.each(["Enter", "Space"])("keeps a hover-opened submenu open when pressing %s", async (key) => {
    await renderMenu(<PlainMenu actionLabel="Actions" showBeta={false} />);
    const trigger = await openParent("Actions");
    await hoverMenuPointer(trigger);
    await waitFor(() => expect(submenu()).toBeOnTheScreen());
    await waitMenuFrame();
    expectMenuFocus(trigger);

    await pressMenuKeys(`[${key}]`);
    await waitMenuFrame();

    expect(submenu()).toBeOnTheScreen();
    expect(screen.getByTestId("parent-menu", hidden)).toBeOnTheScreen();
  });

  it.each(["Enter", "Space"])(
    "keeps a submenu hovered by a Fabric pointer payload open when pressing %s",
    async (key) => {
      await renderMenu(<PlainMenu actionLabel="Actions" showBeta={false} />);
      const trigger = await openParent("Actions");
      await hoverMenuPointer(trigger, { fabricPayload: true });
      await waitFor(() => expect(submenu()).toBeOnTheScreen());
      await waitMenuFrame();

      await pressMenuKeys(`[${key}]`);
      await waitMenuFrame();

      expect(submenu()).toBeOnTheScreen();
    },
  );

  it("leaves focus alone when the mouse reaches the submenu before the trigger leave settles", async () => {
    // Android reports one hit-path change as separate events without a related target,
    // so the trigger's leave settles on the next frame.
    const os = jest.replaceProperty(Platform, "OS", "android");
    try {
      await renderMenu(<PlainMenu actionLabel="Actions" showBeta={false} showNext observeParent />);
      const trigger = await openParent("Actions");
      const mouse = { fabricPayload: true, pointerId: 1 };
      // Arrive from the next row, so the pointer is what highlights the trigger.
      const next = screen.getByRole("menuitem", { name: "Play Next" });
      await hoverMenuPointer(next, { ...mouse, clientX: 10, clientY: 130 });
      await waitMenuFrame();
      await hoverMenuPointer(trigger, mouse);
      await waitFor(() => expect(submenu()).toBeOnTheScreen());
      await waitMenuFrame();
      expectMenuFocus(trigger);

      await sendMenuPointer(trigger, "pointerLeave", mouse);
      await sendMenuPointer(screen.getByTestId("submenu", hidden), "pointerEnter", mouse);
      await waitMenuFrame();

      expectMenuFocus(trigger);
    } finally {
      os.restore();
    }
  });

  it("keeps a submenu open on direct trigger focus but closes it on guard return", async () => {
    await renderMenu(<PlainMenu actionLabel="Actions" showNext showBeta={false} />);
    await focusMenuHost(screen.getByRole("button", { name: "Actions" }));
    await pressMenuKeys("[Enter]");
    const trigger = screen.getByRole("menuitem", { name: "More" });
    expectMenuFocus(trigger);
    await pressMenuKeys("[ArrowRight]");
    const item = screen.getByRole("menuitem", { name: "Alpha" });
    expectMenuFocus(item);

    await focusMenuHost(trigger);
    await waitMenuFrame();
    expect(submenu()).toBeOnTheScreen();

    await focusMenuHost(item);
    // Native returns through the submenu's directional close handler.
    await pressMenuKeys("[ArrowLeft]");
    await waitFor(() => expect(submenu()).toBeNull());
    expectMenuFocus(trigger);
    expect(screen.getByTestId("parent-menu", hidden)).toBeOnTheScreen();

    await pressMenuKeys("[ArrowDown]");
    expectMenuFocus(screen.getByRole("menuitem", { name: "Play Next" }));
  });

  it("sets tabIndex to 0 on the submenu trigger after opening the submenu with a keydown event", async () => {
    await renderMenu(<PlainMenu numbered parentOpen />);
    const trigger = screen.getByRole("menuitem", { name: "2" });
    await focusMenuHost(trigger);
    await pressMenuKeys("[ArrowRight]");

    expect(submenu()).toBeOnTheScreen();
    expect(trigger).toHaveProp("focusable", true);
  });

  describe("prop: disabled", () => {
    beforeEach(() => resetWarnings());

    function renderedDisabledTrigger() {
      return (
        <PlainMenu
          parentOpen
          triggerProps={{ nativeButton: true, render: <Pressable disabled /> }}
        />
      );
    }

    it("should warn when a disabled element is detected via render prop with JSX element", async () => {
      const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
      await renderMenu(renderedDisabledTrigger());

      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(warning));
      expect(warn.mock.lastCall?.[0]).not.toContain("undefined");
    });

    it("warns without an owner stack when React cannot provide one", async () => {
      const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
      jest.spyOn(SafeReact, "captureOwnerStack").mockReturnValue(null);
      await renderMenu(renderedDisabledTrigger());

      expect(warn.mock.calls).toEqual([[warning]]);
    });

    it("does not inspect rendered disabled elements in production", async () => {
      const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
      const production = jest.replaceProperty(process, "env", {
        ...process.env,
        NODE_ENV: "production",
      });
      try {
        await renderMenu(renderedDisabledTrigger());
        expect(warn).not.toHaveBeenCalled();
      } finally {
        production.restore();
      }
    });
  });
});
