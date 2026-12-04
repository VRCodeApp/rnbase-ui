import { acceptListTabFocus, filterFocusCalls, mockListTabCommand } from "#menu-keyboard-fixture";
import { PortalHost } from "@rnbase-ui/react/host";
import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Form } from "@rnbase-ui/react/form";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { findNodeHandle, StyleSheet } from "react-native";
import type { ReactNode } from "react";
import { nativePublicHost, nativeBubble, deliverAcceptedNativeFocus } from "#overlay-fixture";
import { registerSharedHelper } from "#shared-upstream";
const fs = require("node:fs");
const { join } = require("node:path");
const { collectionKeyEvent } = require("#collection-fixture");
const editorState = require("react-native/Libraries/Components/TextInput/TextInputState").default;

type Host = ReturnType<typeof screen.getByTestId>;

function snapshot(node: Host, hosts: Host[]): object {
  if (typeof node.unstable_fiber?.return?.stateNode?.focus === "function") hosts.push(node);
  const p = node.props;
  const style = StyleSheet.flatten(p.style) ?? {};
  return {
    type: node.type,
    tag: node.unstable_fiber?.return?.stateNode?.focus
      ? findNodeHandle(nativePublicHost(node))
      : undefined,
    id: p.testID,
    role: p.role ?? p.accessibilityRole,
    nativeID: p.nativeID,
    focusable: p.focusable,
    accessible: p.accessible,
    disabled: p.accessibilityState?.disabled,
    tabIndex: p.tabIndex,
    expanded: p.accessibilityState?.expanded,
    position: style.position,
    display: style.display,
    width: style.width,
    height: style.height,
    absoluteFill: style.bottom === 0 && style.top === 0,
    left: style.left,
    top: style.top,
    scope:
      p["data-test-menu-key-scope"] !== undefined
        ? {
            inputTag: p.inputTag,
            menuTrigger: p.menuTrigger,
            keyBindings: p.keyBindings,
            menuBindings: p.menuBindings,
            menuTabAnchor: p.menuTabAnchor,
            comboboxTabBindings: p.comboboxTabBindings,
          }
        : undefined,
    children: node.children.map((child) =>
      typeof child === "string" ? child : snapshot(child, hosts),
    ),
  };
}

type Route = {
  source: string;
  key?: { key: string; shiftKey: boolean; menuTabTarget: string };
  focus: string;
};
const routes: Record<string, Route> = require("#popup-list-tab-routes");

async function pressTab(name: string, focused: Host, backward: boolean) {
  const id = name + (backward ? "-back" : "-forward");
  const route = routes[id];
  const exchange = process.env.RNBASE_LIST_TAB_EXCHANGE;
  const phase = process.env.RNBASE_LIST_TAB_PHASE;
  const file = (step: string) => join(exchange, step, id + ".json");
  const tag = (node: Host) => findNodeHandle(nativePublicHost(node));
  const hosts: Host[] = [];
  const tree = snapshot(screen.container, hosts);
  const within = (role: string) =>
    hosts.filter((node) => (node.props.role ?? node.props.accessibilityRole) === role);
  function identify(name: string) {
    const match = /^(\w+)\[(\d+)\]$/.exec(name);
    const node = match
      ? within(match[1])[Number(match[2])]
      : hosts.find((host) => host.props.testID === name);
    if (!node) throw new Error("Missing recorded Android host " + name);
    return node;
  }

  const origin = tag(focused);
  expect(focused).toBe(identify(route.source));
  if (exchange && phase === "open") {
    fs.writeFileSync(file("open"), JSON.stringify({ tree, focusedTag: origin }));
  }
  // Stock Android reports the accepted editor focus before its later blur.
  // PortalHost uses this capture to identify the control that lost focus.
  if (focused.type === "TextInput") await deliverAcceptedNativeFocus(focused);
  const key =
    exchange && phase !== "open" ? JSON.parse(fs.readFileSync(file("key"), "utf8")) : undefined;
  if (key) expect(key.events).toHaveLength(route.key ? 1 : 0);

  const target = identify(route.focus);
  if (route.key) {
    const scope = hosts.find(
      (node) =>
        node.props.menuTabAnchor &&
        node.props.menuBindings?.some(
          (binding: { tag: number; keys: string[] }) =>
            binding.tag === origin && binding.keys.includes("Tab"),
        ),
    );
    if (!scope) throw new Error("The focused row has no registered Android Tab handler");
    const destination = tag(identify(route.key.menuTabTarget));
    const payload = { ...route.key, focusedTag: origin, menuTabTarget: destination };
    if (key) {
      expect(key.focusedTag).toBe(origin);
      expect(key.events[0]).toEqual({ scope: tag(scope), payload });
    }
    mockListTabCommand.mockImplementation(() => {});
    await fireEvent(
      scope,
      "hardwareKey",
      collectionKeyEvent({ ...payload, target: nativePublicHost(focused) }),
    );
    await act(async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    const anchor = tag(screen.getByTestId("trigger"));
    expect(mockListTabCommand.mock.calls).toEqual([[anchor, origin, destination]]);
    if (exchange && phase === "command") {
      fs.writeFileSync(file("command"), JSON.stringify({ anchor, source: origin, destination }));
    }
    if (exchange && !phase)
      expect(JSON.parse(fs.readFileSync(file("final"), "utf8")).focusedTag).toBe(tag(target));
  } else {
    if (key) expect(key.focusedTag).toBe(tag(target));
    expect(mockListTabCommand).not.toHaveBeenCalled();
  }
  if (focused.type === "TextInput") {
    await act(() => editorState.blurInput(nativePublicHost(focused)));
    await nativeBubble(focused, "onBlur", { nativeEvent: { target: origin } });
  }
  acceptListTabFocus(nativePublicHost(target));
  await deliverAcceptedNativeFocus(target);
}

for (const [name, component] of Object.entries({ Combobox, Menu, Select })) {
  registerSharedHelper(
    `src/${name.toLowerCase()}/root/${name}Root.test.tsx`,
    "popupListConformanceTests",
    {
      [name]: component,
      Button,
      Dialog,
      Form,
      wrapList: (children: ReactNode) => <PortalHost>{children}</PortalHost>,
      listFocusCalls: filterFocusCalls,
      pressListTab: (focused: Host, backward: boolean) => pressTab(name, focused, backward),
    },
    { nativeFile: "popup-list-tab.native.test.tsx" },
  );
}

it("honors Select item, popup and root cancellation before moving Tab focus", async () => {
  let veto: "item" | "popup" | "root" | null = "item";
  const observations: string[] = [];
  await render(
    <PortalHost>
      <Select.Root
        defaultOpen
        modal={false}
        onOpenChange={(open, details) => {
          if (!open) {
            observations.push(details.reason);
            if (veto === "root") details.cancel();
          }
        }}
      >
        <Select.Trigger testID="origin">Choose</Select.Trigger>
        <Select.Portal>
          <Select.Positioner alignItemWithTrigger={false}>
            <Select.Popup
              testID="choices"
              onKeyDown={(event) => {
                if ("key" in event.nativeEvent && event.nativeEvent.key === "Tab") {
                  observations.push("popup");
                  if (veto === "popup") event.preventDefault();
                }
              }}
            >
              <Select.Item
                value="a"
                testID="choice"
                onKeyDown={(event) => {
                  if ("key" in event.nativeEvent && event.nativeEvent.key === "Tab") {
                    observations.push("item");
                    if (veto === "item") event.preventDefault();
                  }
                }}
              >
                <Select.ItemText>Alpha</Select.ItemText>
              </Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
      <Button testID="following">Following</Button>
    </PortalHost>,
  );
  const row = screen.getByTestId("choice");
  await nativeBubble(row, "onKeyDown", {
    key: "ArrowDown",
    type: "keydown",
    nativeEvent: { key: "ArrowDown" },
  });
  const tag = findNodeHandle(nativePublicHost(row));
  const destination = findNodeHandle(nativePublicHost(screen.getByTestId("following")));
  mockListTabCommand.mockImplementation(() => {});
  const deliver = async () => {
    const hosts: Host[] = [];
    snapshot(screen.container, hosts);
    const scope = hosts.find((node) =>
      node.props.menuBindings?.some((binding: { tag: number }) => binding.tag === tag),
    );
    if (!scope) throw new Error("Select option did not register its Tab binding");
    await fireEvent(
      scope,
      "hardwareKey",
      collectionKeyEvent({
        key: "Tab",
        focusedTag: tag,
        menuTabTarget: destination,
        target: nativePublicHost(row),
      }),
    );
  };
  for (const boundary of ["item", "popup", "root"] as const) {
    veto = boundary;
    observations.length = 0;
    await deliver();
    expect(observations).toEqual(
      boundary === "item"
        ? ["item"]
        : boundary === "popup"
          ? ["item", "popup"]
          : ["item", "popup", "focus-out"],
    );
    expect(screen.getByTestId("choices")).toBeOnTheScreen();
    expect(mockListTabCommand).not.toHaveBeenCalled();
  }
  veto = null;
  observations.length = 0;
  await deliver();
  expect(observations).toEqual(["item", "popup", "focus-out"]);
  expect(screen.queryByTestId("choices")).toBeNull();
  expect(mockListTabCommand.mock.calls).toEqual([
    [findNodeHandle(nativePublicHost(screen.getByTestId("origin"))), tag, destination],
  ]);
});
