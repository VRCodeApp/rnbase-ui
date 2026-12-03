import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { HostHandle } from "#private-floating-portal";
import type { ViewProps } from "react-native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.ios"),
);

const fabric = createFabricHarness();
const { renderer } = fabric;
const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
registry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

const { Checkbox } =
  require("@rnbase-ui/react/checkbox") as typeof import("@rnbase-ui/react/checkbox");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { FloatingPortal, FloatingPortalLite } =
  require("#private-floating-portal") as typeof import("#private-floating-portal");
const { Animated, View } = require("react-native") as typeof import("react-native");

type FabricView = React.ComponentRef<typeof View>;
const settings = globalThis as { BASE_UI_ANIMATIONS_DISABLED?: boolean | undefined };
let previousAnimationsDisabled: boolean | undefined;

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask", "setImmediate"] });
  previousAnimationsDisabled = settings.BASE_UI_ANIMATIONS_DISABLED;
  settings.BASE_UI_ANIMATIONS_DISABLED = false;
});

afterEach(async () => {
  await React.act(async () => renderer.stopSurface(surface));
  fabric.reset();
  settings.BASE_UI_ANIMATIONS_DISABLED = previousAnimationsDisabled;
  jest.useRealTimers();
});

async function commit(element: React.ReactNode) {
  await React.act(async () => renderer.render(element, surface, null, true));
}

function expectDestination(host: FabricView, id: string) {
  expect(host.isConnected).toBe(true);
  const destination = renderer.getPublicInstanceFromRootTag(surface).getElementById(id);
  expect(destination?.isConnected).toBe(true);
  let ancestor = host.parentElement;
  while (ancestor && ancestor !== destination) ancestor = ancestor.parentElement;
  expect(ancestor).toBe(destination);
}

describe.each([
  { name: "FloatingPortal", Portal: FloatingPortal },
  { name: "FloatingPortalLite", Portal: FloatingPortalLite },
])("$name indicator exit checkpoint", ({ Portal }) => {
  it.each([
    { target: "pending", fallback: false },
    { target: "pending", fallback: true },
    { target: "mounted", fallback: false },
    { target: "mounted", fallback: true },
  ] as const)(
    "resolves a $target explicit ref with deliberate fallback=$fallback",
    async ({ target, fallback }) => {
      const outer = React.createRef<HostHandle>();
      const destination = React.createRef<HostHandle>();
      const content = React.createRef<FabricView>();
      const indicator = React.createRef<FabricView>();
      const destinations: HostHandle[] = [];
      const mounts: { node: FabricView; connected: boolean }[] = [];
      const opacity = new Animated.Value(1);
      const order: string[] = [];
      let ending = false;
      let show = () => {};
      let finish!: () => void;
      const finished = new Promise<void>((resolve) => {
        finish = resolve;
      });
      function completionCheckpoint() {
        // Preserve the microtask ordering of the pinned single-animation Promise.all chain.
        // eslint-disable-next-line unicorn/no-single-promise-in-promise-methods
        return Promise.all([finished.then(() => {})]);
      }
      const onExit = jest.fn((complete: () => void) => {
        void completionCheckpoint().then(() => {
          order.push("indicator completion");
          complete();
        });
        const timing = Animated.timing(opacity, {
          toValue: 0,
          duration: 100,
          useNativeDriver: false,
        });
        timing.start(({ finished: success }) => {
          if (success) {
            order.push("Animated finished");
            finish();
          }
        });
        return () => timing.stop();
      });
      function renderIndicator({ style, ...props }: ViewProps) {
        ending = "data-ending-style" in props;
        return <Animated.View {...props} style={[style, { opacity }]} />;
      }

      function attachDestination(handle: HostHandle | null) {
        destination.current = handle;
        if (handle) destinations.push(handle);
      }

      function attachContent(node: FabricView | null) {
        content.current = node;
        if (node) mounts.push({ node, connected: node.isConnected });
      }

      function Test() {
        const [visible, setVisible] = React.useState(false);
        show = () => setVisible(true);
        const requestPortal = target === "mounted" || visible;
        return (
          <PortalHost ref={outer} nativeID="outer">
            {requestPortal && (
              <Portal container={visible && fallback ? undefined : destination}>
                <View collapsable={false} testID="content" ref={attachContent} />
              </Portal>
            )}
            <Checkbox.Root defaultChecked testID="checkbox">
              <Checkbox.Indicator
                ref={indicator}
                onExit={onExit}
                render={renderIndicator}
                testID="indicator"
              >
                {requestPortal && (
                  <PortalHost nativeID="explicit" testID="explicit" ref={attachDestination} />
                )}
              </Checkbox.Indicator>
            </Checkbox.Root>
          </PortalHost>
        );
      }

      await commit(<Test />);
      const original = content.current;
      const originalDestination = destination.current;
      const originalIndicator = indicator.current!;
      if (target === "mounted") {
        expectDestination(original!, "explicit");
        expect(originalDestination!.destination.snapshot()).toHaveLength(1);
      } else {
        expect(original).toBeNull();
        expect(originalDestination).toBeNull();
      }
      await fabric.dispatch(surface, "checkbox", "topClick");
      await React.act(async () => jest.advanceTimersByTimeAsync(32));
      expect(indicator.current).toBe(originalIndicator);
      expect(originalIndicator.isConnected).toBe(true);
      expect(ending).toBe(true);
      expect(onExit).toHaveBeenCalledTimes(1);
      expect(order).toEqual([]);

      const portalShown = completionCheckpoint().then(() => {
        order.push("show portal");
        show();
      });
      await React.act(async () => {
        await jest.advanceTimersByTimeAsync(80);
        await portalShown;
      });
      await React.act(async () => jest.advanceTimersByTimeAsync(16));

      expect(order).toEqual(["Animated finished", "indicator completion", "show portal"]);
      expect(indicator.current).toBeNull();
      expect(originalIndicator.isConnected).toBe(false);
      expect(destination.current).toBeNull();
      expect(find("explicit")).toBeUndefined();
      if (target === "pending") expect(destinations).toEqual([]);
      if (original) expect(original.isConnected).toBe(false);
      if (originalDestination) expect(originalDestination.destination.snapshot()).toHaveLength(0);

      const fallbackEntries = outer.current!.destination.snapshot();
      if (fallback) {
        expectDestination(content.current!, "outer");
        expect(content.current).not.toBe(original);
        expect(fallbackEntries).toHaveLength(1);
      } else {
        expect(content.current?.isConnected ?? false).toBe(false);
        expect(content.current).toBeNull();
        expect(find("content")).toBeUndefined();
        expect(fallbackEntries).toHaveLength(0);
      }
      expect(mounts.every((mount) => mount.connected)).toBe(true);
      expect(new Set(mounts.map((mount) => mount.node)).size).toBe(
        Number(target === "mounted") + Number(fallback),
      );
    },
  );

  it.each([false, true])(
    "waits, replaces, and falls back only when requested inside nested hosts (strict=%s)",
    async (strict) => {
      const outer = React.createRef<HostHandle>();
      const nearest = React.createRef<HostHandle>();
      const destination = React.createRef<HostHandle>();
      const content = React.createRef<FabricView>();
      const mounts: { node: FabricView; connected: boolean; destination: HostHandle | null }[] = [];

      function attach(node: FabricView | null) {
        content.current = node;
        if (node)
          mounts.push({ node, connected: node.isConnected, destination: destination.current });
      }

      function tree(host?: string, fallback = false) {
        const contentTree = (
          <PortalHost ref={outer} nativeID="outer">
            <PortalHost ref={nearest} nativeID="nearest">
              <Portal container={fallback ? undefined : destination}>
                <View collapsable={false} testID="content" ref={attach} />
              </Portal>
              {host && <PortalHost key={host} ref={destination} nativeID={host} />}
            </PortalHost>
          </PortalHost>
        );
        return strict ? <React.StrictMode>{contentTree}</React.StrictMode> : contentTree;
      }

      await commit(tree());
      expect(content.current?.isConnected ?? false).toBe(false);
      expect(content.current).toBeNull();
      expect(mounts).toEqual([]);
      expect(nearest.current!.destination.snapshot()).toHaveLength(0);

      await commit(tree("first"));
      const first = destination.current!;
      const firstContent = content.current!;
      expectDestination(firstContent, "first");
      expect(first.destination.snapshot()).toHaveLength(1);

      await commit(tree("second"));
      const second = destination.current!;
      const secondContent = content.current!;
      expect(second.destination).not.toBe(first.destination);
      expectDestination(secondContent, "second");
      expect(firstContent.isConnected).toBe(false);
      expect(first.destination.snapshot()).toHaveLength(0);
      expect(second.destination.snapshot()).toHaveLength(1);

      await commit(tree());
      expect(destination.current).toBeNull();
      expect(content.current).toBeNull();
      expect(secondContent.isConnected).toBe(false);
      expect(second.destination.snapshot()).toHaveLength(0);
      expect(nearest.current!.destination.snapshot()).toHaveLength(0);
      expect(mounts.every((mount) => mount.connected)).toBe(true);
      expect(new Set(mounts.map((mount) => mount.node))).toEqual(
        new Set([firstContent, secondContent]),
      );
      expect(new Set(mounts.map((mount) => mount.destination))).toEqual(new Set([first, second]));

      await commit(tree(undefined, true));
      expectDestination(content.current!, "nearest");
      const nearestDestination = nearest.current!.destination;
      expect(nearestDestination.snapshot()).toHaveLength(1);
      expect(outer.current!.destination.snapshot()).toHaveLength(0);

      await commit(null);
      expect(content.current).toBeNull();
      expect(nearestDestination.snapshot()).toHaveLength(0);
    },
  );
});
