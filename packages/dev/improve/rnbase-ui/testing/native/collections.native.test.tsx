import * as React from "react";
import { Dimensions, StyleSheet, Text, View } from "react-native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Accordion } from "@rnbase-ui/react/accordion";
import { Collapsible } from "@rnbase-ui/react/collapsible";
import { DirectionProvider, useDirection } from "@rnbase-ui/react/direction-provider";
import { CSPProvider } from "@rnbase-ui/react/csp-provider";
import { Tabs } from "@rnbase-ui/react/tabs";
import { Toggle } from "@rnbase-ui/react/toggle";
import { ToggleGroup } from "@rnbase-ui/react/toggle-group";
import { Toolbar } from "@rnbase-ui/react/toolbar";
import { useMediaQuery } from "@rnbase-ui/react/unstable-use-media-query";
import { useRender } from "@rnbase-ui/react/use-render";
import { cancellablePressEvent } from "#events";

const keyEvent = (key: string) => ({
  nativeEvent: { key, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false },
  stopPropagation: jest.fn(),
  preventDefault: jest.fn(),
});

describe("native disclosures", () => {
  it("lays out an Accordion trigger outside a text paragraph and preserves text headings", async () => {
    await render(
      <Accordion.Root>
        <Accordion.Item>
          <Accordion.Header testID="group">
            <>
              <Accordion.Trigger>Shipping</Accordion.Trigger>
            </>
          </Accordion.Header>
          <Accordion.Panel>Shipping details</Accordion.Panel>
          <Accordion.Header testID="plain">Plain heading</Accordion.Header>
          <Accordion.Header testID="rich">
            <>
              <Text>Rich heading</Text>
            </>
          </Accordion.Header>
          <Accordion.Header testID="override" render={<Text />}>
            Custom heading
          </Accordion.Header>
        </Accordion.Item>
        <View testID="stock-view" />
        <Text testID="stock-text">Text</Text>
      </Accordion.Root>,
    );
    expect(screen.getByTestId("group").type).toBe(screen.getByTestId("stock-view").type);
    expect(screen.getByTestId("group").props.role).toBe("heading");
    for (const id of ["plain", "rich", "override"]) {
      expect(screen.getByTestId(id).type).toBe(screen.getByTestId("stock-text").type);
    }
    await userEvent.setup().press(screen.getByRole("button", { name: "Shipping" }));
    expect(screen.getByText("Shipping details")).toBeVisible();
  });

  // AccordionRoot, AccordionTrigger and AccordionPanel: expansion, ordered registration, and ARIA IDs.
  it("links expanded panels to the trigger ID, reindexes unmounted items, and switches a single open panel", async () => {
    function Example({
      showFirst = true,
      id = "shipping-trigger",
    }: {
      showFirst?: boolean;
      id?: string;
    }) {
      return (
        <Accordion.Root defaultValue={["shipping"]}>
          {showFirst && (
            <Accordion.Item value="shipping">
              <Accordion.Header>
                <Accordion.Trigger id={id}>Shipping</Accordion.Trigger>
              </Accordion.Header>
              <Accordion.Panel id="shipping-panel">Shipping panel</Accordion.Panel>
            </Accordion.Item>
          )}
          <Accordion.Item value="tax">
            <Accordion.Header>
              <Accordion.Trigger>Tax</Accordion.Trigger>
            </Accordion.Header>
            <Accordion.Panel keepMounted>Tax panel</Accordion.Panel>
          </Accordion.Item>
        </Accordion.Root>
      );
    }

    const { rerender } = await render(<Example />);
    expect(screen.getByRole("button", { name: "Shipping" })).toBeExpanded();
    expect(screen.getByRole("button", { name: "Shipping" }).props["aria-controls"]).toBe(
      "shipping-panel",
    );
    expect(screen.getByText("Shipping panel").parent?.props.accessibilityLabelledBy).toEqual([
      "shipping-trigger",
    ]);
    expect(screen.getByText("Tax panel", { includeHiddenElements: true })).not.toBeVisible();

    await rerender(<Example id="carrier-label" />);
    expect(screen.getByText("Shipping panel").parent?.props.accessibilityLabelledBy).toEqual([
      "carrier-label",
    ]);

    await userEvent.setup().press(screen.getByRole("button", { name: "Tax" }));
    expect(screen.queryByText("Shipping panel")).toBeNull();
    expect(screen.getByText("Tax panel")).toBeVisible();

    await rerender(<Example showFirst={false} />);
    expect(screen.getByRole("button", { name: "Tax" }).props["data-index"]).toBe("0");
  });

  it("shares the same cancellation details through the accordion item and root and leaves disabled items closed", async () => {
    const change = jest.fn<
      ReturnType<NonNullable<Accordion.Root.Props["onValueChange"]>>,
      Parameters<NonNullable<Accordion.Root.Props["onValueChange"]>>
    >((_value, details) => details.cancel());
    const open = jest.fn();
    await render(
      <Accordion.Root multiple onValueChange={change}>
        <Accordion.Item value="one" onOpenChange={open}>
          <Accordion.Trigger>One</Accordion.Trigger>
          <Accordion.Panel>One panel</Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value="two" disabled>
          <Accordion.Trigger>Two</Accordion.Trigger>
          <Accordion.Panel>Two panel</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>,
    );

    await userEvent.setup().press(screen.getByRole("button", { name: "One" }));
    expect(change).toHaveBeenCalledWith(
      ["one"],
      expect.objectContaining({ reason: "trigger-press", isCanceled: true }),
    );
    expect(open.mock.calls[0][1]).toBe(change.mock.calls[0][1]);
    expect(screen.queryByText("One panel")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Two" }), cancellablePressEvent());
    expect(change).toHaveBeenCalledTimes(1);
  });

  // CollapsibleRoot tests: controlled requests, cancellation, and delayed panel ID adoption.
  it("only changes a controlled collapsible on rerender and honors press cancellation", async () => {
    const onOpenChange = jest.fn();
    function Example({
      open,
      cancel,
      showPanel = true,
    }: {
      open: boolean;
      cancel?: boolean;
      showPanel?: boolean;
    }) {
      return (
        <Collapsible.Root open={open} onOpenChange={onOpenChange}>
          <Collapsible.Trigger onPress={cancel ? (event) => event.preventDefault() : undefined}>
            Details
          </Collapsible.Trigger>
          {showPanel && (
            <Collapsible.Panel keepMounted id="details-panel">
              Details content
            </Collapsible.Panel>
          )}
        </Collapsible.Root>
      );
    }
    const { rerender } = await render(<Example open={false} cancel />);
    const trigger = screen.getByRole("button", { name: "Details" });
    await fireEvent.press(trigger, cancellablePressEvent());
    expect(onOpenChange).not.toHaveBeenCalled();

    await rerender(<Example open={false} />);
    await userEvent.setup().press(trigger);
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: "trigger-press" }),
    );
    expect(screen.queryByText("Details content")).toBeNull();

    await rerender(<Example open />);
    expect(trigger.props["aria-controls"]).toBe("details-panel");
    expect(trigger).toBeExpanded();
    expect(screen.getByText("Details content")).toBeVisible();

    await rerender(<Example open showPanel={false} />);
    expect(trigger.props["aria-controls"]).toBeUndefined();
  });
});

describe("native selection and focus", () => {
  // TabsRoot, TabsPanel, TabsTab, TabsList: default/controlled values, counterpart IDs, fallback, and navigation.
  it("picks the first enabled tab, registers accessible panel IDs, and selects a fallback on removal", async () => {
    const change = jest.fn();

    function Example({ showTab = true }: { showTab?: boolean }) {
      return (
        <Tabs.Root onValueChange={change}>
          <Tabs.List>
            <Tabs.Tab value={0} disabled>
              Disabled
            </Tabs.Tab>
            {showTab && (
              <Tabs.Tab id="profile-tab" value="profile">
                Profile
              </Tabs.Tab>
            )}
            <Tabs.Tab value="security">Security</Tabs.Tab>
          </Tabs.List>
          <Tabs.Panel value={0}>Disabled panel</Tabs.Panel>
          <Tabs.Panel id="profile-panel" testID="profile-panel" value="profile">
            Profile panel
          </Tabs.Panel>
          <Tabs.Panel value="security">Security panel</Tabs.Panel>
        </Tabs.Root>
      );
    }

    const { rerender } = await render(<Example />);
    const tab = screen.getByRole("tab", { name: "Profile" });
    expect(tab).toBeSelected();
    expect(tab.props["aria-controls"]).toBe("profile-panel");
    expect(screen.getByTestId("profile-panel").props.accessibilityLabelledBy).toEqual([
      "profile-tab",
    ]);
    expect(change).toHaveBeenLastCalledWith(
      "profile",
      expect.objectContaining({ reason: "initial" }),
    );
    expect(screen.queryByText("Security panel")).toBeNull();
    await rerender(<Example showTab={false} />);
    expect(screen.getByRole("tab", { name: "Security" })).toBeSelected();
    expect(screen.getByText("Security panel")).toBeVisible();
    expect(change).toHaveBeenLastCalledWith(
      "security",
      expect.objectContaining({ reason: "missing" }),
    );
  });

  it("navigates using native key events, activates on focus when enabled, and honors a canceled value change", async () => {
    const change = jest.fn((_value: unknown, details: Tabs.Root.ChangeEventDetails) =>
      details.cancel(),
    );
    await render(
      <Tabs.Root defaultValue="one" onValueChange={change}>
        <Tabs.List activateOnFocus loopFocus={false} testID="tab-list">
          <Tabs.Tab value="one">One</Tabs.Tab>
          <Tabs.Tab value="two">Two</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="one">One panel</Tabs.Panel>
        <Tabs.Panel value="two">Two panel</Tabs.Panel>
      </Tabs.Root>,
    );
    const first = screen.getByRole("tab", { name: "One" });
    const second = screen.getByRole("tab", { name: "Two" });
    await fireEvent(first, "focus", { nativeEvent: {} });
    const right = keyEvent("ArrowRight");
    await fireEvent(first, "keyDown", right);
    expect(right.preventDefault).toHaveBeenCalled();
    expect(second.props.focusable).toBe(true);
    expect(second.props["data-composite-highlighted"]).toBe("");
    await fireEvent(second, "focus", { nativeEvent: {} });
    expect(change).toHaveBeenCalledWith(
      "two",
      expect.objectContaining({ activationDirection: "right" }),
    );
    expect(first).toBeSelected();
    expect(screen.queryByText("Two panel")).toBeNull();

    const pastEnd = keyEvent("ArrowRight");
    await fireEvent(second, "keyDown", pastEnd);
    expect(pastEnd.preventDefault).not.toHaveBeenCalled();
  });

  // TabsIndicator: use actual layout event payloads instead of browser rectangles in a DOM mock.
  it("updates indicator position after a horizontal list and selected tab relayout", async () => {
    await render(
      <Tabs.Root defaultValue="selected">
        <Tabs.List testID="list">
          <Tabs.Tab value="selected">Selected</Tabs.Tab>
          <Tabs.Indicator testID="indicator" />
        </Tabs.List>
      </Tabs.Root>,
    );
    const tab = screen.getByRole("tab");
    const layout = (x: number, width: number) => ({ x, y: 4, width, height: 24 });
    await fireEvent.layout(screen.getByTestId("list"), layout(0, 144));
    await fireEvent.layout(tab, layout(15, 30));
    const indicator = screen.getByTestId("indicator", { includeHiddenElements: true });
    expect(StyleSheet.flatten(indicator.props.style)).toMatchObject({
      left: 15,
      top: 4,
      width: 30,
      height: 24,
    });
    await fireEvent.layout(tab, layout(24, 48));
    expect(StyleSheet.flatten(indicator.props.style)).toMatchObject({ left: 24, width: 48 });
  });

  it("tracks the same native tab ref and selection through a keyed reorder", async () => {
    const ref = React.createRef<React.ComponentRef<typeof View>>();
    const example = (values: string[]) => (
      <Tabs.Root defaultValue="First">
        <Tabs.List>
          {values.map((value) => (
            <Tabs.Tab key={value} value={value} ref={value === "Second" ? ref : undefined}>
              {value}
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs.Root>
    );
    const { rerender } = await render(example(["First", "Second"]));
    const originalRef = ref.current;
    const second = screen.getByRole("tab", { name: "Second" });
    await userEvent.setup().press(second);
    expect(second).toBeSelected();
    expect(originalRef).not.toBeNull();

    await rerender(example(["Second", "First"]));
    expect(screen.getAllByRole("tab")[0]).toBe(second);
    expect(second).toBeSelected();
    expect(ref.current).toBe(originalRef);
  });

  // ToolbarRoot and ToolbarButton: focus management, disabled fallback, and nested ToggleGroup registration.
  it("moves the toolbar focus stop across a disabled item and preserves the focused item after registration changes", async () => {
    function Example({
      before = false,
      disableSecond = false,
    }: {
      before?: boolean;
      disableSecond?: boolean;
    }) {
      return (
        <Toolbar.Root>
          {before && <Toolbar.Button key="new">New</Toolbar.Button>}
          <Toolbar.Button key="first">First</Toolbar.Button>
          <Toolbar.Button key="skipped" disabled focusableWhenDisabled={false}>
            Skipped
          </Toolbar.Button>
          <Toolbar.Button key="second" disabled={disableSecond} focusableWhenDisabled={false}>
            Second
          </Toolbar.Button>
        </Toolbar.Root>
      );
    }
    const { rerender } = await render(<Example />);
    const key = keyEvent("ArrowRight");
    await fireEvent(screen.getByRole("button", { name: "First" }), "keyDown", key);
    expect(key.preventDefault).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Second" }).props["data-composite-highlighted"]).toBe(
      "",
    );

    await rerender(<Example before />);
    expect(screen.getByRole("button", { name: "Second" }).props["data-composite-highlighted"]).toBe(
      "",
    );
    await rerender(<Example before disableSecond />);
    expect(screen.getByRole("button", { name: "Second" })).toBeDisabled();
    const buttons = screen.getAllByRole("button");
    expect(
      buttons.filter((button) => button.props["data-composite-highlighted"] === ""),
    ).toHaveLength(1);
    expect(buttons.filter((button) => button.props.focusable)).toHaveLength(2);
  });

  it("leaves horizontal arrow keys with a focused toolbar input until the selection reaches an edge", async () => {
    await render(
      <Toolbar.Root testID="input-toolbar">
        <Toolbar.Button>Before</Toolbar.Button>
        <Toolbar.Input testID="toolbar-input" defaultValue="Text" />
        <Toolbar.Button>After</Toolbar.Button>
      </Toolbar.Root>,
    );
    const input = screen.getByTestId("toolbar-input");
    await fireEvent(input, "focus", { nativeEvent: {} });
    await fireEvent(input, "selectionChange", { nativeEvent: { selection: { start: 2, end: 2 } } });
    const inside = keyEvent("ArrowRight");
    // RNTL dispatches to the nearest handler. The native event bubbles to Toolbar.Root.
    await fireEvent(screen.getByTestId("input-toolbar"), "keyDown", inside);
    expect(inside.preventDefault).not.toHaveBeenCalled();
    expect(input.props["data-composite-highlighted"]).toBe("");

    await fireEvent(input, "selectionChange", { nativeEvent: { selection: { start: 4, end: 4 } } });
    const edge = keyEvent("ArrowRight");
    await fireEvent(screen.getByTestId("input-toolbar"), "keyDown", edge);
    expect(edge.preventDefault).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "After" }).props["data-composite-highlighted"]).toBe(
      "",
    );
  });

  it("respects RTL orientation and selection cancellation inside a toolbar toggle group", async () => {
    const groupChange = jest.fn((_value: string[], details: ToggleGroup.ChangeEventDetails) =>
      details.cancel(),
    );
    await render(
      <DirectionProvider direction="rtl">
        <Toolbar.Root>
          <ToggleGroup defaultValue={["a"]} multiple onValueChange={groupChange}>
            <Toggle value="a">Apple</Toggle>
            <Toggle value="b">Banana</Toggle>
          </ToggleGroup>
        </Toolbar.Root>
      </DirectionProvider>,
    );
    const apple = screen.getByRole("button", { name: "Apple" });
    const banana = screen.getByRole("button", { name: "Banana" });
    const key = keyEvent("ArrowLeft");
    await fireEvent(apple, "keyDown", key);
    expect(key.preventDefault).toHaveBeenCalled();
    expect(banana.props.focusable).toBe(true);
    expect(banana.props["data-composite-highlighted"]).toBe("");
    await userEvent.setup().press(banana);
    expect(groupChange).toHaveBeenCalledWith(
      ["a", "b"],
      expect.objectContaining({ isCanceled: true }),
    );
    expect(apple.props.accessibilityState.checked).toBe(true);
    expect(banana.props.accessibilityState.checked).toBe(false);
  });

  it("allows a standalone toggle to request a controlled value", async () => {
    const onPressedChange = jest.fn();
    const { rerender } = await render(
      <Toggle pressed={false} onPressedChange={onPressedChange}>
        Bold
      </Toggle>,
    );
    const toggle = screen.getByRole("button");
    await userEvent.setup().press(toggle);
    expect(onPressedChange).toHaveBeenCalledWith(true, expect.objectContaining({ reason: "none" }));
    expect(toggle.props.accessibilityState.checked).toBe(false);
    await rerender(
      <Toggle pressed onPressedChange={onPressedChange}>
        Bold
      </Toggle>,
    );
    expect(toggle.props.accessibilityState.checked).toBe(true);
  });
});

describe("native public providers and hooks", () => {
  // Public DirectionProvider and useRender work with native render overrides.
  it("reads updated direction and uses the native render hook through a CSP provider", async () => {
    function Probe() {
      const direction = useDirection();
      return useRender({ render: <Text testID="direction" />, props: { children: direction } });
    }
    const example = (direction: "ltr" | "rtl") => (
      <CSPProvider disableStyleElements>
        <DirectionProvider direction={direction}>
          <Probe />
        </DirectionProvider>
      </CSPProvider>
    );
    const { rerender } = await render(example("rtl"));
    expect(screen.getByTestId("direction")).toHaveTextContent("rtl");
    await rerender(example("ltr"));
    expect(screen.getByTestId("direction")).toHaveTextContent("ltr");
  });

  // useMediaQuery: subscriptions via explicit matchMedia and native window dimension media features.
  it("evaluates native window dimensions and falls back for unsupported queries", async () => {
    const width = Dimensions.get("window").width;
    function Probe() {
      const wide = useMediaQuery(`@media (min-width: ${width}px)`, {});
      const max = useMediaQuery(`screen and (max-width: ${width - 1}px)`, {});
      const fallback = useMediaQuery("(unsupported: value)", { defaultMatches: true });
      return (
        <Text testID="queries">
          {String(wide)} {String(max)} {String(fallback)}
        </Text>
      );
    }
    await render(<Probe />);
    expect(screen.getByTestId("queries")).toHaveTextContent("true false true");
  });

  it("keeps explicit matchMedia subscriptions and releases them on unmount", async () => {
    const listeners = new Set<() => void>();
    const result = {
      matches: false,
      addEventListener(_type: string, listener: () => void) {
        listeners.add(listener);
      },
      removeEventListener(_type: string, listener: () => void) {
        listeners.delete(listener);
      },
    };
    const matchMedia = jest.fn(() => result as unknown as MediaQueryList);
    function Probe() {
      const match = useMediaQuery("@media (min-width: 1px)", { matchMedia });
      return <Text testID="match-media">{String(match)}</Text>;
    }
    const { unmount } = await render(<Probe />);
    expect(matchMedia).toHaveBeenCalledWith("(min-width: 1px)");
    expect(screen.getByTestId("match-media")).toHaveTextContent("false");
    await act(() => {
      result.matches = true;
      listeners.forEach((listener) => listener());
    });
    expect(screen.getByTestId("match-media")).toHaveTextContent("true");
    await unmount();
    expect(listeners.size).toBe(0);
  });
});
