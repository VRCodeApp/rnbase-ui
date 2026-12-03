import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.unmock("react-native/Libraries/Text/Text");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const controlStyle = { width: 136, height: 40 };
let anchorY = 0;
const fabric = createFabricHarness({
  viewFocus: true,
  getBoundingClientRect: (node) =>
    node.props?.testID === "trigger"
      ? [0, anchorY, controlStyle.width, controlStyle.height]
      : [0, 0, 0, 0],
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);

const { Button } = require("@rnbase-ui/react/button") as typeof import("@rnbase-ui/react/button");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { NavigationMenu } =
  require("@rnbase-ui/react/navigation-menu") as typeof import("@rnbase-ui/react/navigation-menu");
const { Platform } = require("react-native") as typeof import("react-native");
const fs = require("node:fs");
const path = require("node:path");
const exchange = process.env.RNBASE_NAVIGATION_TAB_EXCHANGE;
const phase = process.env.RNBASE_NAVIGATION_TAB_PHASE;
const surface = 1;

const layouts = {
  bare: { outside: false, links: false, viewport: false },
  outside: { outside: true, links: false, viewport: false },
  inline: { outside: true, links: true, viewport: false },
  viewport: { outside: true, links: true, viewport: true },
};
type Layout = keyof typeof layouts;
type Node = NonNullable<ReturnType<typeof fabric.find>>;
type Capture = {
  focused: string;
  events: { type: "topFocus" | "topBlur"; id: string }[];
};
type Routes = Record<"forward" | "backward", Capture[]>;
const captures: Record<Layout, Routes> = require("#navigation-menu-tab-routes");

beforeEach(() => {
  jest.replaceProperty(Platform, "OS", "android");
  fabric.dispatchCommand.mockClear();
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

function describeHost(node: Node): object {
  const {
    testID,
    role,
    accessible,
    focusable,
    accessibilityState,
    display,
    position,
    left,
    top,
    right,
    bottom,
    flex,
    width,
    height,
  } =
    (node.props as Record<string, unknown> & { accessibilityState?: { expanded?: boolean } }) ?? {};
  return {
    id: testID,
    role,
    accessible,
    focusable,
    expanded: accessibilityState?.expanded,
    display,
    position,
    left: typeof left === "number" ? left : undefined,
    top: typeof top === "number" ? top : undefined,
    width: typeof width === "number" ? width : undefined,
    height: typeof height === "number" ? height : undefined,
    fill: flex === 1 || (position === "absolute" && right === 0 && bottom === 0) || undefined,
    text: node.children.some((child) => child.name === "RCTRawText") || undefined,
    children: node.children.filter((child) => child.name !== "RCTRawText").map(describeHost),
  };
}

function host(id: string) {
  return fabric.find(surface, id);
}

function expanded() {
  return (host("trigger")?.props as { accessibilityState?: { expanded?: boolean } })
    ?.accessibilityState?.expanded;
}

const afterRef = React.createRef<React.ComponentRef<typeof Button>>();

async function openMenu(layout: Layout, onValueChange = jest.fn()) {
  const { outside, links, viewport } = layouts[layout];
  anchorY = outside ? controlStyle.height : 0;
  await React.act(async () => {
    fabric.renderer.render(
      <PortalHost testID="portal-host" style={{ width: 360, height: 480 }}>
        {outside && (
          <Button testID="before" style={controlStyle}>
            Before
          </Button>
        )}
        <NavigationMenu.Root testID="menu" onValueChange={onValueChange}>
          <NavigationMenu.List>
            <NavigationMenu.Item value="item">
              <NavigationMenu.Trigger testID="trigger" style={controlStyle}>
                Trigger
              </NavigationMenu.Trigger>
              <NavigationMenu.Content testID="content">
                {links ? (
                  <>
                    <NavigationMenu.Link testID="link-1" href="#one" style={controlStyle}>
                      One
                    </NavigationMenu.Link>
                    <NavigationMenu.Link testID="link-2" href="#two" style={controlStyle}>
                      Two
                    </NavigationMenu.Link>
                  </>
                ) : (
                  "Content"
                )}
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          </NavigationMenu.List>
          <NavigationMenu.Portal>
            <NavigationMenu.Positioner testID="positioner">
              <NavigationMenu.Popup testID="popup">
                {viewport ? <NavigationMenu.Viewport testID="viewport" /> : "Popup"}
              </NavigationMenu.Popup>
            </NavigationMenu.Positioner>
          </NavigationMenu.Portal>
        </NavigationMenu.Root>
        {outside && (
          <Button ref={afterRef} testID="after" style={controlStyle}>
            After
          </Button>
        )}
      </PortalHost>,
      surface,
      null,
      true,
    );
  });
  expect(host("trigger")?.props).toMatchObject({ role: "button", focusable: true });
  expect(expanded()).toBe(false);
  await fabric.dispatch(surface, "trigger", "topFocus");
  await fabric.dispatch(surface, "trigger", "topClick");
  await fabric.dispatch(surface, "positioner", "topLayout", {
    layout: {
      x: 0,
      y: 0,
      width: controlStyle.width,
      height: viewport ? controlStyle.height * 2 : 18,
    },
  });
  expect(expanded()).toBe(true);
  expect(host("popup")).toBeDefined();
  expect(onValueChange.mock.calls).toEqual([
    ["item", expect.objectContaining({ reason: "trigger-press" })],
  ]);
  return onValueChange;
}

async function verifyRoute(layout: Layout, direction: keyof Routes) {
  const onValueChange = await openMenu(layout);
  if (phase === "open" && exchange) {
    fs.writeFileSync(
      path.join(exchange, "open", layout + ".json"),
      JSON.stringify(describeHost(host("portal-host")!)),
    );
    return;
  }
  const routes: Routes = exchange
    ? JSON.parse(fs.readFileSync(path.join(exchange, "key", layout + ".json"), "utf8"))
    : captures[layout];
  if (layout === "bare") {
    expect(routes[direction]).toEqual([{ focused: "trigger", events: [] }]);
  }
  const observation = [];
  let departed = false;
  expect(routes[direction].length).toBeGreaterThan(0);
  for (const step of routes[direction]) {
    for (const { id, type } of step.events) {
      await fabric.dispatch(surface, id, type);
    }
    departed ||= step.focused === "before" || step.focused === "after";
    observation.push({ focused: step.focused, expanded: expanded() });
    if (!departed) {
      expect(expanded()).toBe(true);
      expect(host("popup")).toBeDefined();
      expect(onValueChange).toHaveBeenCalledTimes(1);
    }
    if (departed) {
      expect(expanded()).toBe(false);
      expect(host("popup")).toBeUndefined();
      expect(onValueChange.mock.calls.map(([value, details]) => [value, details.reason])).toEqual([
        ["item", "trigger-press"],
        [null, "focus-out"],
      ]);
      break;
    }
  }
  expect(fabric.dispatchCommand.mock.calls.filter(([, command]) => command === "focus")).toEqual(
    [],
  );
  if (exchange) {
    fs.writeFileSync(
      path.join(exchange, "key", `${layout}-${direction}-observed.json`),
      JSON.stringify(observation),
    );
  }
}

describe("<NavigationMenu.Root />", () => {
  describe("tabbing", () => {
    it("returns focus to the trigger when no viewport focus guard is rendered", async () => {
      await verifyRoute("bare", "forward");
      expect(host("viewport")).toBeUndefined();
    });
  });
});

describe("native NavigationMenu tab destinations", () => {
  it.each(["bare", "outside", "inline", "viewport"] as const)(
    "replays backward traversal for the %s setup",
    (layout) => verifyRoute(layout, "backward"),
  );

  it.each(["outside", "inline", "viewport"] as const)(
    "replays forward traversal for the %s setup",
    (layout) => verifyRoute(layout, "forward"),
  );

  it.each([false, true])(
    "preserves a focus-out veto with a related blur target: %s",
    async (related) => {
      const changes = jest.fn((value, details) => {
        if (value === null) details.cancel();
      });
      await openMenu("outside", changes);
      expect(afterRef.current).toBeTruthy();
      await fabric.dispatch(
        surface,
        "trigger",
        "topBlur",
        related ? { relatedTarget: afterRef.current } : {},
      );
      await fabric.dispatch(surface, "after", "topFocus");
      expect(expanded()).toBe(true);
      expect(changes.mock.calls.map(([value, details]) => [value, details.reason])).toEqual([
        ["item", "trigger-press"],
        [null, "focus-out"],
      ]);
      // The user's focus remains outside the menu after the veto. Further outside moves
      // cannot request the same dismissal again.
      await fabric.dispatch(surface, "after", "topBlur");
      await fabric.dispatch(surface, "before", "topFocus");
      expect(changes).toHaveBeenCalledTimes(2);
      expect(fabric.dispatchCommand.mock.calls.filter(([, name]) => name === "focus")).toEqual([]);
    },
  );

  it("dismisses a bare popup when the user activates an outside button", async () => {
    const onValueChange = await openMenu("outside");
    await fabric.dispatch(surface, "after", "topClick");
    expect(expanded()).toBe(false);
    expect(host("popup")).toBeUndefined();
    expect(onValueChange.mock.lastCall).toEqual([
      null,
      expect.objectContaining({ reason: "outside-press" }),
    ]);
  });
});
