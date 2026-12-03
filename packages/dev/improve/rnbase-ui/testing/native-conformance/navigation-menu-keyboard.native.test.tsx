import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { PortalHost } from "@rnbase-ui/react/host";
import { NavigationMenu } from "@rnbase-ui/react/navigation-menu";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet, TextInput, View } from "react-native";
import {
  nativeBubble,
  nativeOutsidePress,
  nativePointer,
  nativePublicHost,
} from "#overlay-fixture";

type Node = ReturnType<typeof screen.getByTestId>;
type InputHost = React.ComponentRef<typeof TextInput>;
type FocusedHost = NonNullable<ReturnType<typeof TextInput.State.currentlyFocusedInput>>;
type TriggerProps = NavigationMenu.Trigger.Props;
type LinkProps = NavigationMenu.Link.Props;
const focusRegistry: {
  focusInput(host: FocusedHost): void;
  blurInput(host: FocusedHost): void;
} = require("react-native/Libraries/Components/TextInput/TextInputState").default;

// A TextInput render target exposes React Native's focus state to the renderer.
// The fixture acknowledges a native focus event only after checking the command.
type TriggerRender = Exclude<NonNullable<TriggerProps["render"]>, React.ReactElement>;

function renderFocusInput({ ref, children, ...props }: Parameters<TriggerRender>[0]) {
  const label = typeof children === "string" ? children : undefined;
  return (
    <TextInput
      {...props}
      accessibilityLabel={props.accessibilityLabel ?? label}
      ref={ref as React.Ref<InputHost>}
      showSoftInputOnFocus={false}
    />
  );
}

function expectFocused(node: Node) {
  expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(node)).toBe(true);
}

async function deliverFocus(next: Node, previous?: Node) {
  const target = nativePublicHost(next);
  const relatedTarget = previous ? nativePublicHost(previous) : null;
  await act(() => focusRegistry.focusInput(target));
  if (previous) {
    await nativeBubble(previous, "onBlur", {
      nativeEvent: { relatedTarget: target },
    });
  }
  await nativeBubble(next, "onFocus", { nativeEvent: { relatedTarget } });
  expectFocused(next);
}

afterEach(() => {
  const focused = TextInput.State.currentlyFocusedInput();
  if (focused) focusRegistry.blurInput(focused);
});

function observeFocus(node: Node) {
  const host = nativePublicHost(node);
  const command = jest.fn(host.focus.bind(host));
  Object.defineProperty(host, "focus", { configurable: true, value: command });
  return command;
}

async function keyboard(target: Node, key: string) {
  expectFocused(target);
  await nativeBubble(target, "onKeyDown", { key, nativeEvent: { key } });
  if (key === " " || key === "Enter") {
    await nativeBubble(target, "onKeyUp", { key, nativeEvent: { key } });
  }
}

function exposeHostContainment(container: Node) {
  // React Native's renderer mocks omit Fabric's contains() method.
  Object.defineProperty(nativePublicHost(container), "contains", {
    configurable: true,
    value: (relatedTarget: unknown) =>
      container.queryAll((node) => node.unstable_fiber?.return?.stateNode === relatedTarget)
        .length > 0,
  });
}

async function deliverFocusOrder(from: string, ...targets: string[]) {
  let previous = screen.getByTestId(from);
  for (const id of targets) {
    const next = screen.getByTestId(id);
    await deliverFocus(next, previous);
    previous = next;
  }
}

async function moveByArrow(from: Node, to: Node, key: string) {
  const command = observeFocus(to);
  await keyboard(from, key);
  expect(command).toHaveBeenCalledTimes(1);
  await deliverFocus(to, from);
}

async function touchTrigger(trigger: Node) {
  await nativePointer(trigger, "pointerEnter", { pointerType: "touch" });
  await nativePointer(trigger, "pointerDown", { pointerType: "touch" });
  await nativePointer(trigger, "pointerUp", { pointerType: "touch" });
  await fireEvent.press(trigger);
}

async function mount(element: React.ReactElement) {
  return render(<PortalHost>{element}</PortalHost>);
}

function HostedPopup({ side }: Pick<NavigationMenu.Positioner.Props, "side"> = {}) {
  return (
    <NavigationMenu.Portal>
      <NavigationMenu.Positioner side={side} testID="top-level-positioner">
        <NavigationMenu.Popup testID="popup-root">
          <NavigationMenu.Viewport />
        </NavigationMenu.Popup>
      </NavigationMenu.Positioner>
    </NavigationMenu.Portal>
  );
}

function FocusTrigger(props: TriggerProps) {
  return <NavigationMenu.Trigger {...props} render={renderFocusInput} />;
}

function FocusLink(props: LinkProps) {
  return <NavigationMenu.Link {...props} render={renderFocusInput} />;
}

function TestNavigationMenu({
  focusTargets = false,
  disabled = false,
  children,
  ...rootProps
}: NavigationMenu.Root.Props & { focusTargets?: boolean; disabled?: boolean }) {
  const Trigger = focusTargets ? FocusTrigger : NavigationMenu.Trigger;
  const Link = focusTargets ? FocusLink : NavigationMenu.Link;
  return (
    <NavigationMenu.Root testID="menu-root" {...rootProps}>
      <NavigationMenu.List>
        <NavigationMenu.Item value="item-1">
          <Trigger testID="trigger-1" disabled={disabled}>
            Item 1
          </Trigger>
          <NavigationMenu.Content testID="popup-1">
            <Link href="#link-1" testID="link-1">
              Link 1
            </Link>
            {children ?? (
              <Link href="#link-2" testID="link-2">
                Link 2
              </Link>
            )}
          </NavigationMenu.Content>
        </NavigationMenu.Item>
        {!disabled && (
          <NavigationMenu.Item value="item-2">
            <Trigger testID="trigger-2">Item 2</Trigger>
            <NavigationMenu.Content testID="popup-2">
              <Link href="#link-3" testID="link-3">
                Link 3
              </Link>
              <Link href="#link-4" testID="link-4">
                Link 4
              </Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        )}
      </NavigationMenu.List>
      <HostedPopup />
    </NavigationMenu.Root>
  );
}

function InlineSubmenu({
  ids,
  focusTargets = false,
  children,
}: {
  ids: { item: string; trigger: string; content: string; link: string };
  focusTargets?: boolean;
  children?: React.ReactNode;
}) {
  const Trigger = focusTargets ? FocusTrigger : NavigationMenu.Trigger;
  const Link = focusTargets ? FocusLink : NavigationMenu.Link;
  return (
    <NavigationMenu.Root defaultValue={ids.item + "1"}>
      <NavigationMenu.List>
        {[1, 2].map((index) => (
          <NavigationMenu.Item key={index} value={ids.item + index}>
            <Trigger testID={ids.trigger + index}>Nested Item {index}</Trigger>
            <NavigationMenu.Content testID={ids.content + index}>
              <Link href={"#" + ids.link + index} testID={ids.link + index}>
                Nested Link {index}
              </Link>
              {index === 1 && children}
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        ))}
      </NavigationMenu.List>
      <NavigationMenu.Viewport />
    </NavigationMenu.Root>
  );
}

const inlineIds = {
  item: "nested-item-",
  trigger: "nested-trigger-",
  content: "nested-popup-",
  link: "nested-link-",
};

function Level({ level, children }: React.PropsWithChildren<{ level: 2 | 3 }>) {
  return (
    <InlineSubmenu
      focusTargets
      ids={{
        item: `level${level}-item-`,
        trigger: `level${level}-trigger-`,
        content: `level${level}-content-`,
        link: `level${level}-link-`,
      }}
    >
      {children}
    </InlineSubmenu>
  );
}

function NestedTabMenu({ lastPanel = false }: { lastPanel?: boolean }) {
  const panels = lastPanel
    ? [
        {
          value: "engineering-leads",
          trigger: "nested-trigger-1",
          label: "Engineering Leads",
          content: "nested-popup-1",
          links: [["releases", "Releases"]],
        },
        {
          value: "startups",
          trigger: "nested-trigger-2",
          label: "Startups",
          content: "nested-popup-2",
          links: [
            ["quick-start", "Quick start"],
            ["menu", "Menu"],
            ["last-link", "Select"],
          ],
        },
      ]
    : [
        {
          value: "developers",
          trigger: "nested-trigger-developers",
          label: "Developers",
          content: "nested-popup-developers",
          links: [
            ["link-get-started", "Get started"],
            ["link-composition", "Composition"],
          ],
        },
        {
          value: "design-systems",
          trigger: "nested-trigger-design-systems",
          label: "Design Systems",
          content: "nested-popup-design-systems",
          links: [
            ["link-design-systems-styling", "Styling"],
            ["accessibility", "Accessibility"],
          ],
        },
        {
          value: "engineering-leads",
          trigger: "engineering-leads",
          label: "Engineering Leads",
          content: "nested-popup-engineering-leads",
          links: [["releases", "Releases"]],
        },
      ];
  return (
    <NavigationMenu.Root testID="menu-root">
      <NavigationMenu.List>
        <NavigationMenu.Item value="item-1">
          <FocusTrigger testID={lastPanel ? "trigger-1" : "trigger-product"}>Product</FocusTrigger>
          <NavigationMenu.Content testID={lastPanel ? "popup-1" : "popup-product"}>
            <NavigationMenu.Root
              defaultValue={lastPanel ? "startups" : "developers"}
              orientation={lastPanel ? "horizontal" : "vertical"}
            >
              <NavigationMenu.List>
                {panels.map(({ value, trigger, label, content, links }) => (
                  <NavigationMenu.Item key={value} value={value}>
                    <FocusTrigger testID={trigger}>{label}</FocusTrigger>
                    <NavigationMenu.Content testID={content}>
                      {links.map(([id, name]) => (
                        <FocusLink key={id} href={"#" + id} testID={"nested-" + id}>
                          {name}
                        </FocusLink>
                      ))}
                    </NavigationMenu.Content>
                  </NavigationMenu.Item>
                ))}
              </NavigationMenu.List>
              <NavigationMenu.Viewport />
            </NavigationMenu.Root>
          </NavigationMenu.Content>
        </NavigationMenu.Item>
        <NavigationMenu.Item value="item-2">
          <FocusTrigger testID={lastPanel ? "trigger-2" : "trigger-learn"}>Learn</FocusTrigger>
          <NavigationMenu.Content>
            <FocusLink href="#learn">Learn link</FocusLink>
          </NavigationMenu.Content>
        </NavigationMenu.Item>
      </NavigationMenu.List>
      <HostedPopup />
    </NavigationMenu.Root>
  );
}

function exposeTabFlowContainment() {
  exposeHostContainment(screen.getByTestId("menu-root"));
  exposeHostContainment(screen.getByTestId("popup-root"));
}

describe("<NavigationMenu.List />", () => {
  it("stops vertical navigation keys from escaping the list", async () => {
    const handleKeyDown = jest.fn();
    await mount(
      <View {...{ onKeyDown: handleKeyDown }}>
        <NavigationMenu.Root orientation="vertical">
          <NavigationMenu.List testID="list">
            <NavigationMenu.Item>
              <FocusTrigger testID="item">Item</FocusTrigger>
            </NavigationMenu.Item>
          </NavigationMenu.List>
        </NavigationMenu.Root>
      </View>,
    );

    const trigger = screen.getByTestId("item");
    await deliverFocus(trigger);
    await keyboard(trigger, "ArrowUp");
    await keyboard(trigger, "ArrowDown");
    expect(handleKeyDown).not.toHaveBeenCalled();

    await keyboard(trigger, "PageDown");
    expect(handleKeyDown).toHaveBeenCalledTimes(1);
  });

  describe("item removal", () => {
    function App({ showFirst }: { showFirst: boolean }) {
      return (
        <PortalHost>
          <NavigationMenu.Root>
            <NavigationMenu.List>
              {showFirst && (
                <NavigationMenu.Item>
                  <FocusTrigger testID="first">One</FocusTrigger>
                </NavigationMenu.Item>
              )}
              <NavigationMenu.Item>
                <FocusTrigger testID="middle">Two</FocusTrigger>
              </NavigationMenu.Item>
              <NavigationMenu.Item>
                <FocusTrigger testID="last">Three</FocusTrigger>
              </NavigationMenu.Item>
            </NavigationMenu.List>
          </NavigationMenu.Root>
        </PortalHost>
      );
    }

    it("navigates from the focused trigger after an earlier item is removed", async () => {
      const { rerender } = await render(<App showFirst />);
      const first = screen.getByTestId("first");
      const middle = screen.getByTestId("middle");
      const last = screen.getByTestId("last");
      await deliverFocus(first);
      await moveByArrow(first, middle, "ArrowRight");
      await moveByArrow(middle, last, "ArrowRight");

      await rerender(<App showFirst={false} />);
      expectFocused(last);
      await moveByArrow(last, middle, "ArrowLeft");
    });
  });
});

describe("<NavigationMenu.Trigger />", () => {
  it("handles focus and positioner height", async () => {
    await mount(
      <NavigationMenu.Root testID="menu-root">
        <NavigationMenu.List>
          <NavigationMenu.Item>
            <FocusTrigger testID="overview">Overview</FocusTrigger>
            <NavigationMenu.Content>
              <FocusLink href="#" testID="quick-start">
                Quick Start
              </FocusLink>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
          <NavigationMenu.Item>
            <FocusTrigger testID="handbook">Handbook</FocusTrigger>
            <NavigationMenu.Content>
              <FocusLink href="#" testID="styling">
                Styling Base UI components
              </FocusLink>
            </NavigationMenu.Content>
            <NavigationMenu.Content>
              <FocusLink href="#" testID="second-link">
                Second Link
              </FocusLink>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <HostedPopup side="top" />
      </NavigationMenu.Root>,
    );
    const overview = screen.getByTestId("overview");
    const handbook = screen.getByTestId("handbook");
    for (const [node, x] of [
      [overview, 100],
      [handbook, 220],
    ] as const) {
      const measure: ReturnType<typeof nativePublicHost>["measureInWindow"] = (receive) =>
        receive(x, 100, 80, 32);
      Object.defineProperty(nativePublicHost(node), "measureInWindow", {
        configurable: true,
        value: measure,
      });
    }

    async function expectPositionerHeight(height: number) {
      const positioner = screen.getByTestId("top-level-positioner");
      await fireEvent.layout(positioner, { x: 0, y: 0, width: 183, height });
      await waitFor(() => {
        const position = StyleSheet.flatten(positioner.props.style);
        expect(100 - position.top).toBeCloseTo(height);
      });
    }

    await deliverFocus(overview);
    await keyboard(overview, "ArrowDown");
    await expectPositionerHeight(18);
    exposeTabFlowContainment();
    expectFocused(overview);
    await deliverFocusOrder("overview", "quick-start", "overview");

    await moveByArrow(overview, handbook, "ArrowRight");
    await keyboard(handbook, "ArrowDown");
    await expectPositionerHeight(36);
    expect(screen.getByTestId("second-link")).toBeVisible();
    expectFocused(handbook);
    await deliverFocusOrder("handbook", "styling", "handbook");

    await moveByArrow(handbook, overview, "ArrowLeft");
    await keyboard(overview, "ArrowDown");
    await expectPositionerHeight(18);
    expectFocused(overview);
  });

  function Overview() {
    return (
      <>
        <NavigationMenu.List>
          <NavigationMenu.Item>
            <FocusTrigger testID="overview">Overview</FocusTrigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#quick-start">Quick Start</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <HostedPopup />
      </>
    );
  }

  it("opens a vertical menu with the mirrored arrow key in RTL mode", async () => {
    await mount(
      <DirectionProvider direction="rtl">
        <NavigationMenu.Root orientation="vertical">
          <Overview />
        </NavigationMenu.Root>
      </DirectionProvider>,
    );

    const trigger = screen.getByTestId("overview");
    await deliverFocus(trigger);
    await keyboard(trigger, "ArrowLeft");
    expect(await screen.findByRole("link", { name: "Quick Start" })).toBeVisible();
  });

  it.each([
    ["ArrowDown", "{ArrowDown}"],
    ["Enter", "{Enter}"],
    ["Space", " "],
  ])("keeps focus on the trigger when opened with %s", async (_keyName, key) => {
    await mount(
      <NavigationMenu.Root>
        <Overview />
      </NavigationMenu.Root>,
    );

    const trigger = screen.getByTestId("overview");
    await deliverFocus(trigger);
    await keyboard(trigger, key.replace(/[{}]/g, ""));
    expect(await screen.findByRole("link", { name: "Quick Start" })).toBeVisible();
    await act(async () => new Promise(requestAnimationFrame));
    expectFocused(trigger);
  });
});

describe("<NavigationMenu.Root />", () => {
  describe("interactions", () => {
    it("returns focus to trigger when closing menu", async () => {
      await mount(
        <>
          <TextInput testID="first" />
          <TestNavigationMenu focusTargets />
          <TextInput testID="last" />
        </>,
      );
      const trigger = screen.getByTestId("trigger-1");
      await fireEvent.press(trigger);
      expect(screen.getByTestId("popup-1")).toBeVisible();

      const link = screen.getByTestId("link-1");
      await deliverFocus(link);
      const returnFocus = observeFocus(trigger);
      await keyboard(link, "Escape");
      expect(screen.queryByTestId("popup-1")).toBe(null);
      expect(returnFocus).toHaveBeenCalledTimes(1);
      await deliverFocus(trigger);
    });

    it("respects focus outside when clicking menu", async () => {
      await mount(
        <>
          <TextInput testID="first" />
          <TestNavigationMenu focusTargets />
          <TextInput testID="last" />
        </>,
      );
      const trigger = screen.getByTestId("trigger-1");
      const last = screen.getByTestId("last");
      await deliverFocus(trigger);
      await fireEvent.press(trigger);
      expect(screen.getByTestId("popup-1")).toBeVisible();
      expectFocused(trigger);

      const focusTrigger = observeFocus(trigger);
      await deliverFocus(last, trigger);
      await nativeOutsidePress(last);
      expect(screen.queryByTestId("popup-1")).toBe(null);
      expectFocused(last);
      expect(focusTrigger).not.toHaveBeenCalled();
    });

    it("does not restore focus to the trigger when closed via hover", async () => {
      await mount(<TestNavigationMenu focusTargets />);
      const trigger = screen.getByTestId("trigger-1");
      const focusTrigger = observeFocus(trigger);
      await nativePointer(trigger, "pointerEnter", { pointerType: "mouse" });
      await nativePointer(trigger, "pointerMove", { pointerType: "mouse" });
      const popup = await screen.findByTestId("popup-1");
      expect(trigger).toBeExpanded();

      await nativePointer(trigger, "pointerLeave", { pointerType: "mouse" });
      await nativePointer(popup, "pointerLeave", { pointerType: "mouse" });
      await waitFor(() => expect(screen.queryByTestId("popup-1")).toBe(null));
      expect(trigger).toBeCollapsed();
      expect(focusTrigger).not.toHaveBeenCalled();
      expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(trigger)).toBe(false);
    });

    it("does not restore focus to the trigger when focus moves outside", async () => {
      await mount(
        <>
          <TextInput testID="first" />
          <TestNavigationMenu focusTargets />
          <TextInput testID="last" />
        </>,
      );
      const trigger = screen.getByTestId("trigger-1");
      const focusTrigger = observeFocus(trigger);
      await deliverFocus(trigger);
      await fireEvent.press(trigger);
      exposeHostContainment(screen.getByTestId("menu-root"));
      exposeHostContainment(screen.getByTestId("popup-root"));
      const link1 = screen.getByTestId("link-1");
      const link2 = screen.getByTestId("link-2");
      const trigger2 = screen.getByTestId("trigger-2");
      const last = screen.getByTestId("last");

      // Replay related targets delivered by native focus traversal.
      await deliverFocus(link1, trigger);
      await deliverFocus(link2, link1);
      await deliverFocus(trigger2, link2);
      expect(screen.getByTestId("popup-1")).toBeVisible();
      await deliverFocus(last, trigger2);
      expect(screen.queryByTestId("popup-1")).toBe(null);
      expectFocused(last);
      expect(focusTrigger).not.toHaveBeenCalled();
    });

    it("restores hover open after a touch click closes outside", async () => {
      await mount(
        <>
          <TestNavigationMenu />
          <Button testID="outside" />
        </>,
      );
      const trigger1 = screen.getByTestId("trigger-1");
      const trigger2 = screen.getByTestId("trigger-2");
      await touchTrigger(trigger1);
      expect(screen.getByTestId("popup-1")).toBeVisible();

      await nativeOutsidePress(screen.getByTestId("outside"));
      expect(screen.queryByTestId("popup-1")).toBe(null);
      await nativePointer(trigger2, "pointerEnter", { pointerType: "mouse" });
      expect(await screen.findByTestId("popup-2")).toBeVisible();
    });

    it("restores hover open after touching a nested submenu trigger and closing outside", async () => {
      await mount(
        <>
          <TestNavigationMenu>
            <InlineSubmenu ids={inlineIds} />
          </TestNavigationMenu>
          <Button testID="outside" />
        </>,
      );
      const trigger = screen.getByTestId("trigger-1");
      await touchTrigger(trigger);
      await touchTrigger(screen.getByTestId("nested-trigger-2"));
      expect(screen.getByTestId("nested-popup-2")).toBeVisible();

      await nativeOutsidePress(screen.getByTestId("outside"));
      expect(screen.queryByTestId("popup-1")).toBe(null);
      await nativePointer(trigger, "pointerEnter", { pointerType: "mouse" });
      expect(await screen.findByTestId("popup-1")).toBeVisible();
    });
  });

  describe("prop: onValueChange", () => {
    it("does not emit a duplicate onValueChange when switching items via keyboard", async () => {
      const onValueChange = jest.fn();
      await mount(<TestNavigationMenu focusTargets onValueChange={onValueChange} />);
      const trigger1 = screen.getByTestId("trigger-1");
      const trigger2 = screen.getByTestId("trigger-2");

      await fireEvent.press(trigger1);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.lastCall?.[0]).toBe("item-1");

      await deliverFocus(trigger1);
      await moveByArrow(trigger1, trigger2, "ArrowRight");
      expect(onValueChange.mock.calls.filter(([value]) => value === "item-2")).toHaveLength(0);

      await keyboard(trigger2, "ArrowDown");
      expect(onValueChange.mock.calls.filter(([value]) => value === "item-2")).toHaveLength(1);
      expect(trigger2).toBeExpanded();
    });
  });

  describe("prop: disabled", () => {
    it("does not open via keyboard when the trigger is disabled", async () => {
      const onValueChange = jest.fn();
      await mount(<TestNavigationMenu disabled onValueChange={onValueChange} />);
      const trigger = screen.getByTestId("trigger-1");
      expect(trigger).toHaveProp("focusable", true);
      await nativeBubble(trigger, "onKeyDown", {
        key: "ArrowDown",
        nativeEvent: { key: "ArrowDown" },
      });
      expect(trigger).toBeCollapsed();
      expect(screen.queryByTestId("popup-1")).toBe(null);
      expect(onValueChange).not.toHaveBeenCalled();
    });
  });

  describe("prop: actionsRef", () => {
    it("keeps the opt-out when focus leaves the trigger during a manual exit", async () => {
      const actionsRef = React.createRef<NavigationMenu.Root.Actions>();
      const onOpenChangeComplete = jest.fn();
      await mount(
        <>
          <TestNavigationMenu
            defaultValue="item-1"
            focusTargets
            actionsRef={actionsRef}
            onOpenChangeComplete={onOpenChangeComplete}
            onValueChange={(value, details) => {
              if (value == null) details.preventUnmountOnClose();
            }}
          />
          <TextInput testID="outside" />
        </>,
      );
      const trigger = screen.getByTestId("trigger-1");
      await deliverFocus(trigger);
      await act(() => actionsRef.current?.close());
      expect(trigger).toBeCollapsed();
      expect(screen.queryByTestId("popup-root", { includeHiddenElements: true })).not.toBe(null);

      const outside = screen.getByTestId("outside");
      await deliverFocus(outside, trigger);
      await nativeOutsidePress(outside);
      expect(screen.queryByTestId("popup-root", { includeHiddenElements: true })).not.toBe(null);
      expect(onOpenChangeComplete).not.toHaveBeenCalledWith(false);

      await act(() => actionsRef.current?.unmount());
      expect(screen.queryByTestId("popup-root", { includeHiddenElements: true })).toBe(null);
      expect(onOpenChangeComplete.mock.calls.filter(([open]) => !open)).toHaveLength(1);
    });
  });

  describe("tabbing", () => {
    async function startTabFlow() {
      await mount(
        <>
          <TextInput testID="first" />
          <TestNavigationMenu focusTargets />
          <TextInput testID="last" />
        </>,
      );
      const trigger = screen.getByTestId("trigger-1");
      await deliverFocus(trigger);
      await fireEvent.press(trigger);
      exposeTabFlowContainment();
      expect(screen.getByTestId("popup-1")).toBeVisible();
      expectFocused(trigger);
      return trigger;
    }

    it("moves focus through the menu correctly", async () => {
      const trigger = await startTabFlow();
      const unsolicitedFocus = observeFocus(trigger);
      await deliverFocusOrder("trigger-1", "link-1", "link-2", "trigger-2");
      expect(trigger).toBeExpanded();
      const nextTrigger = screen.getByTestId("trigger-2");
      await fireEvent.press(nextTrigger);
      expect(screen.getByTestId("popup-2")).toBeVisible();
      await deliverFocusOrder("trigger-2", "link-3", "link-4", "link-3", "trigger-2", "trigger-1");
      expectFocused(trigger);
      expect(nextTrigger).toBeExpanded();
      expect(unsolicitedFocus).not.toHaveBeenCalled();
    });

    it("closes the menu when tabbing forward out", async () => {
      const trigger = await startTabFlow();
      const unsolicitedFocus = observeFocus(trigger);
      await deliverFocusOrder("trigger-1", "link-1", "link-2", "trigger-2");
      expect(trigger).toBeExpanded();
      await deliverFocusOrder("trigger-2", "last");
      expect(screen.queryByTestId("popup-1")).toBe(null);
      expect(unsolicitedFocus).not.toHaveBeenCalled();
    });

    it("returns to the last submenu item when shift+tabbing after tabbing out of it", async () => {
      const trigger = await startTabFlow();
      await deliverFocusOrder("trigger-1", "link-1", "link-2", "trigger-2", "link-2");
      expectFocused(screen.getByTestId("link-2"));
      expect(trigger).toBeExpanded();
      expect(screen.getByTestId("trigger-2")).toBeCollapsed();
    });

    it("closes the menu when tabbing back out", async () => {
      const trigger = await startTabFlow();
      const unsolicitedFocus = observeFocus(trigger);
      await deliverFocusOrder("trigger-1", "link-1", "trigger-1");
      expect(trigger).toBeExpanded();
      await deliverFocusOrder("trigger-1", "first");
      expect(screen.queryByTestId("popup-1")).toBe(null);
      expect(unsolicitedFocus).not.toHaveBeenCalled();
    });

    it("closes after tabbing out of arbitrary tabbable content", async () => {
      await mount(
        <>
          <NavigationMenu.Root testID="menu-root">
            <NavigationMenu.List>
              <NavigationMenu.Item value="item">
                <FocusTrigger testID="trigger">Trigger</FocusTrigger>
                <NavigationMenu.Content>
                  <TextInput accessibilityLabel="Action" testID="action" />
                </NavigationMenu.Content>
              </NavigationMenu.Item>
            </NavigationMenu.List>
            <HostedPopup />
          </NavigationMenu.Root>
          <TextInput accessibilityLabel="After menu" testID="after-menu" />
        </>,
      );

      const trigger = screen.getByTestId("trigger");
      await deliverFocus(trigger);
      await fireEvent.press(trigger);
      exposeHostContainment(screen.getByTestId("menu-root"));
      exposeHostContainment(screen.getByTestId("popup-root"));
      const action = screen.getByTestId("action");
      await deliverFocus(action, trigger);
      expect(trigger).toBeExpanded();

      await deliverFocus(screen.getByTestId("after-menu"), action);
      expect(screen.queryByTestId("popup-root")).toBe(null);
      expect(trigger).toBeCollapsed();
    });
  });

  describe("nested menus", () => {
    describe("inline nested viewport", () => {
      it("tabs from the last link of the last nested panel to the next top-level trigger", async () => {
        await mount(<NestedTabMenu lastPanel />);
        await fireEvent.press(screen.getByTestId("trigger-1"));
        exposeTabFlowContainment();
        await deliverFocus(screen.getByTestId("nested-last-link"));
        await deliverFocusOrder("nested-last-link", "trigger-2");
        expect(screen.getByTestId("nested-popup-2")).toBeVisible();
        expect(screen.getByTestId("nested-trigger-2")).toBeExpanded();
      });

      it("tabs between nested triggers and links without opening inactive panels", async () => {
        await mount(<NestedTabMenu />);
        await fireEvent.press(screen.getByTestId("trigger-product"));
        exposeTabFlowContainment();
        await deliverFocus(screen.getByTestId("nested-trigger-developers"));
        await deliverFocusOrder(
          "nested-trigger-developers",
          "nested-link-get-started",
          "nested-trigger-developers",
          "nested-link-get-started",
          "nested-link-composition",
          "nested-trigger-design-systems",
        );
        expect(screen.queryByTestId("nested-popup-design-systems")).toBe(null);
        await deliverFocusOrder("nested-trigger-design-systems", "engineering-leads");
        expect(screen.queryByTestId("nested-popup-engineering-leads")).toBe(null);
        expect(screen.getByTestId("nested-popup-developers")).toBeVisible();
      });

      it("returns to the last inline submenu item when shift+tabbing after leaving it", async () => {
        await mount(<NestedTabMenu />);
        const trigger = screen.getByTestId("trigger-product");
        await deliverFocus(trigger);
        await fireEvent.press(trigger);
        exposeTabFlowContainment();
        await deliverFocusOrder(
          "trigger-product",
          "nested-trigger-developers",
          "nested-link-get-started",
          "nested-link-composition",
          "nested-trigger-design-systems",
          "nested-link-composition",
        );
        expectFocused(screen.getByTestId("nested-link-composition"));
        expect(screen.getByTestId("nested-trigger-developers")).toBeExpanded();
      });

      it("allows arrow key navigation to submenu triggers", async () => {
        await mount(
          <TestNavigationMenu focusTargets>
            <InlineSubmenu ids={inlineIds} focusTargets />
          </TestNavigationMenu>,
        );
        await fireEvent.press(screen.getByTestId("trigger-1"));
        const popup = screen.getByTestId("popup-1");
        exposeHostContainment(screen.getByTestId("popup-root"));
        const link = within(popup).getByTestId("link-1");
        const first = within(popup).getByTestId("nested-trigger-1");
        const second = within(popup).getByTestId("nested-trigger-2");
        await deliverFocus(link);
        await moveByArrow(link, first, "ArrowDown");
        await moveByArrow(first, second, "ArrowDown");
        await moveByArrow(second, first, "ArrowUp");
        await moveByArrow(first, link, "ArrowUp");
      });

      it("allows arrow key navigation with 3+ levels of nesting", async () => {
        await mount(
          <TestNavigationMenu focusTargets>
            <Level level={2}>
              <Level level={3} />
            </Level>
          </TestNavigationMenu>,
        );
        await fireEvent.press(screen.getByTestId("trigger-1"));
        expect(screen.getByTestId("popup-1")).toBeVisible();
        exposeHostContainment(screen.getByTestId("popup-root"));
        const link1 = screen.getByTestId("link-1");
        const level2Trigger1 = screen.getByTestId("level2-trigger-1");
        const level2Trigger2 = screen.getByTestId("level2-trigger-2");
        await deliverFocus(link1);
        await moveByArrow(link1, level2Trigger1, "ArrowDown");
        await moveByArrow(level2Trigger1, level2Trigger2, "ArrowDown");
        await moveByArrow(level2Trigger2, level2Trigger1, "ArrowUp");
        await moveByArrow(level2Trigger1, link1, "ArrowUp");

        const level2Content1 = screen.getByTestId("level2-content-1");
        const level2Link1 = within(level2Content1).getByTestId("level2-link-1");
        const level3Trigger1 = within(level2Content1).getByTestId("level3-trigger-1");
        const level3Trigger2 = within(level2Content1).getByTestId("level3-trigger-2");
        await deliverFocus(level2Link1, link1);
        await moveByArrow(level2Link1, level3Trigger1, "ArrowDown");
        await moveByArrow(level3Trigger1, level3Trigger2, "ArrowDown");
        await moveByArrow(level3Trigger2, level3Trigger1, "ArrowUp");
        await moveByArrow(level3Trigger1, level2Link1, "ArrowUp");
      });
    });
  });
});

describe("native inline submenu ownership", () => {
  it("dismisses the submenu when pressing inside the parent panel", async () => {
    await mount(
      <TestNavigationMenu>
        <InlineSubmenu ids={inlineIds} />
      </TestNavigationMenu>,
    );
    await touchTrigger(screen.getByTestId("trigger-1"));
    await touchTrigger(screen.getByTestId("nested-trigger-2"));
    expect(screen.getByTestId("nested-popup-2")).toBeVisible();

    await nativeOutsidePress(screen.getByTestId("link-1"));
    expect(screen.queryByTestId("nested-popup-2")).toBe(null);
    expect(screen.getByTestId("popup-1")).toBeVisible();
    expect(screen.getByTestId("trigger-1")).toBeExpanded();
  });
});
