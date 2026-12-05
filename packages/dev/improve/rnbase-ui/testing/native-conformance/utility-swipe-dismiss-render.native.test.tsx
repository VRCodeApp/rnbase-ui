import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { ViewProps, ViewStyle } from "react-native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.ios"),
);

const commits: ViewStyle["transform"][] = [];
const fabric = createFabricHarness({
  onCommit: () => {
    commits.push(hostProps()?.transform);
  },
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { Drawer } = require("@rnbase-ui/react/drawer") as typeof import("@rnbase-ui/react/drawer");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { StyleSheet, View } = require("react-native") as typeof import("react-native");
const { useDrawerViewportContext } = jest.requireActual<{
  useDrawerViewportContext: () => { swiping: boolean; getDragStyles: () => ViewStyle } | null;
}>("../../../../../../npm/@rnbase-ui/react/dist/native/drawer/viewport/DrawerViewportContext.js");

const surface = 1;
const popup = () => fabric.find(surface, "popup");
function hostProps() {
  return popup()?.props as
    | { accessibilityLabel: string; transform: ViewStyle["transform"] }
    | undefined;
}
async function touch(
  type: "topTouchStart" | "topTouchMove" | "topTouchEnd" | "topTouchCancel",
  y: number,
  timestamp: number,
) {
  const point = {
    identifier: 1,
    pageX: 0,
    pageY: y,
    locationX: 0,
    locationY: y,
    target: popup()!.tag,
    timestamp,
  };
  await fabric.dispatch(surface, "popup", type, {
    ...point,
    touches: type === "topTouchEnd" || type === "topTouchCancel" ? [] : [point],
    changedTouches: [point],
  });
}

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  commits.length = 0;
});

describe("useSwipeDismiss", () => {
  it("keeps the drag transform on a render that lags behind the swiping state", async () => {
    let initialGetDragStyles: (() => ViewStyle) | undefined;
    let currentSwipe: ReturnType<typeof useDrawerViewportContext>;
    function Capture() {
      const swipe = useDrawerViewportContext()!;
      if (!swipe.swiping) initialGetDragStyles = swipe.getDragStyles;
      React.useLayoutEffect(() => {
        currentSwipe = swipe;
      }, [swipe]);
      return null;
    }

    let retry!: () => void;
    let pending = true;
    const wait = new Promise<void>((resolve) => {
      retry = () => {
        pending = false;
        resolve();
      };
    });
    function Stall({ revised }: { revised: boolean }) {
      if (revised && pending) throw wait;
      return null;
    }

    const attempts: { label: string; transform: ViewStyle["transform"]; swiping: boolean }[] = [];
    let revise!: () => void;
    function Content() {
      const [revised, setRevised] = React.useState(false);
      revise = () => React.startTransition(() => setRevised(true));
      const label = revised ? "Revised" : "Original";
      return (
        <React.Suspense fallback={<View testID="fallback" />}>
          <Drawer.Popup
            testID="popup"
            accessibilityLabel={label}
            initialFocus={false}
            render={(props, state) => {
              const { style } = props as ViewProps;
              attempts.push({
                label,
                transform: StyleSheet.flatten(style)?.transform,
                swiping: state.swiping,
              });
              return <View {...(props as ViewProps)} />;
            }}
          />
          <Stall revised={revised} />
        </React.Suspense>
      );
    }

    const changes = jest.fn();
    await React.act(async () =>
      fabric.renderer.render(
        <React.StrictMode>
          <PortalHost>
            <Drawer.Root open modal={false} swipeDirection="down" onOpenChange={changes}>
              <Drawer.Portal>
                <Drawer.Viewport testID="viewport">
                  <Capture />
                  <Content />
                </Drawer.Viewport>
              </Drawer.Portal>
            </Drawer.Root>
          </PortalHost>
        </React.StrictMode>,
        surface,
        null,
        true,
      ),
    );
    for (const id of ["viewport", "popup"]) {
      await fabric.dispatch(surface, id, "topLayout", {
        layout: { x: 0, y: 0, width: 200, height: 200 },
      });
    }
    const tag = popup()!.tag;
    const rest = [{ translateY: 0 }];
    const active = [{ translateY: 40 }];
    expect(hostProps()?.transform).toEqual(rest);
    expect(currentSwipe!.swiping).toBe(false);

    // Start the transition with a real Popup render at rest, but suspend its commit.
    await React.act(async () => revise());
    expect(attempts).toContainEqual({ label: "Revised", transform: rest, swiping: false });
    expect(hostProps()?.accessibilityLabel).toBe("Original");
    expect(fabric.find(surface, "fallback")).toBeUndefined();
    const beforeGesture = initialGetDragStyles!;
    expect(beforeGesture).toBe(currentSwipe!.getDragStyles);
    await touch("topTouchStart", 0, 1000);
    await touch("topTouchMove", 0, 1100);
    expect(fabric.setIsJSResponder).not.toHaveBeenCalled();
    expect(beforeGesture()).toEqual({ transform: rest });
    expect(currentSwipe!.getDragStyles().transform).toEqual(rest);
    expect(hostProps()?.transform).toEqual(rest);
    commits.length = 0;
    await touch("topTouchMove", 40, 1200);
    expect(fabric.setIsJSResponder).toHaveBeenCalledWith(
      expect.objectContaining({ tag: fabric.find(surface, "viewport")!.tag }),
      true,
      expect.any(Boolean),
    );
    // Same function from the last non-swiping render, then the current provider and actual host.
    expect(initialGetDragStyles).toBe(beforeGesture);
    expect(beforeGesture()).toEqual({ transform: active });
    expect(currentSwipe!.swiping).toBe(true);
    const duringGesture = currentSwipe!.getDragStyles;
    expect(duringGesture()).toEqual({ transform: active });
    expect(hostProps()).toMatchObject({ accessibilityLabel: "Original", transform: active });
    expect(popup()!.tag).toBe(tag);

    const moveCommits = commits.length;
    expect(moveCommits).toBeGreaterThan(0);
    await React.act(async () => retry());
    expect(hostProps()).toMatchObject({ accessibilityLabel: "Revised", transform: active });
    expect(beforeGesture().transform).toEqual(active);
    expect(currentSwipe!.getDragStyles().transform).toEqual(active);
    expect(commits.length).toBeGreaterThan(moveCommits);
    for (const transform of commits) expect(transform).toEqual(active);
    expect(popup()!.tag).toBe(tag);

    await touch("topTouchEnd", 40, 1400);
    expect(currentSwipe!.swiping).toBe(false);
    expect(currentSwipe!.getDragStyles().transform).toEqual(rest);
    expect(duringGesture().transform).toEqual(rest);
    expect(beforeGesture().transform).toEqual(rest);
    expect(hostProps()?.transform).toEqual(rest);
    await touch("topTouchStart", 0, 2000);
    await touch("topTouchMove", 0, 2100);
    await touch("topTouchMove", 16, 2200);
    expect(beforeGesture().transform).toEqual([{ translateY: 16 }]);
    expect(currentSwipe!.getDragStyles().transform).toEqual([{ translateY: 16 }]);
    expect(hostProps()?.transform).toEqual([{ translateY: 16 }]);
    await touch("topTouchCancel", 16, 2400);
    expect(currentSwipe!.swiping).toBe(false);
    expect(beforeGesture().transform).toEqual(rest);
    expect(currentSwipe!.getDragStyles().transform).toEqual(rest);
    expect(hostProps()?.transform).toEqual(rest);
    expect(popup()!.tag).toBe(tag);
    expect(changes).not.toHaveBeenCalled();
  });
});
