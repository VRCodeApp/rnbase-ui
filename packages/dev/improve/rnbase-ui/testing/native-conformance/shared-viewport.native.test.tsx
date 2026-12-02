import * as React from "react";
import { Animated } from "react-native";
import {
  act,
  fireEvent,
  isHiddenFromAccessibility,
  render,
  screen,
} from "@testing-library/react-native";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { registerSharedHelper } from "#shared-upstream";

type ViewportFixture = {
  createComponent: (props: {
    triggers: Array<{
      children: string;
      payload?: string | number | undefined;
      "data-testid": string;
      style: { position: "absolute"; left: number; top: number };
    }>;
    viewport: { "data-testid": string; transitionDuration: number };
    renderContent: (payload: string | number | undefined) => string;
  }) => React.JSX.Element;
  openOn: "click" | "focus";
};

function registerNative({ createComponent, openOn }: ViewportFixture) {
  const element = (transitionDuration: number) =>
    createComponent({
      triggers: [
        [10, 10],
        [200, 100],
        [100, 50],
      ].map(([left, top], index) => ({
        children: `Trigger ${index + 1}`,
        payload: index,
        "data-testid": `trigger${index + 1}`,
        style: { position: "absolute", left, top },
      })),
      viewport: { "data-testid": "viewport", transitionDuration },
      renderContent: (payload) => `Content ${payload}`,
    });

  const layer = (name: "current" | "previous") =>
    screen.container.queryAll((node) => node.props[`data-${name}`] !== undefined)[0];

  async function activate(index: number) {
    const target = screen.getByTestId(`trigger${index}`);
    const event = {
      nativeEvent: { type: openOn === "click" ? "press" : "focus" },
      preventDefault() {},
      stopPropagation() {},
    };
    if (openOn === "click") await fireEvent.press(target, event);
    else await fireEvent(target, "focus", event);
  }

  describe("Viewport conformance", () => {
    describe("morphing containers", () => {
      beforeEach(() => {
        jest.useFakeTimers();
        // The RN Jest preset completes native-driver animations on the first frame.
        // Exercise the same timing animation on the JS driver so its actual duration elapses.
        const timing = Animated.timing;
        jest
          .spyOn(Animated, "timing")
          .mockImplementation((value, config) =>
            timing(value, { ...config, useNativeDriver: false }),
          );
      });
      afterEach(() => jest.useRealTimers());

      it("creates morphing containers during transitions", async () => {
        const view = await render(element(300));
        await activate(1);
        expect(layer("current")).toHaveTextContent("Content 0");
        const viewport = screen.getByTestId("viewport");
        expect(viewport.props["data-transitioning"]).toBeUndefined();
        expect(viewport.props["data-activation-direction"]).toBeUndefined();
        await fireEvent.layout(layer("current"), { x: 0, y: 0, width: 120, height: 48 });

        await activate(2);
        const previous = layer("previous");
        expect(previous).toHaveTextContent("Content 0");
        expect(previous).toHaveProp("pointerEvents", "none");
        expect(isHiddenFromAccessibility(previous)).toBe(true);
        expect(previous).toHaveStyle({ width: 120, height: 48 });
        expect(viewport).toHaveProp("data-transitioning", "");
        expect(viewport.props["data-activation-direction"].split(" ")).toEqual(["right", "down"]);
        expect(layer("current")).toHaveTextContent("Content 1");

        await act(() => jest.advanceTimersByTime(280));
        expect(layer("previous")).toBe(previous);
        await act(() => jest.advanceTimersByTime(40));
        expect(layer("previous")).toBeUndefined();
        expect(layer("current")).toBeVisible();
        expect(viewport.props["data-transitioning"]).toBeUndefined();

        await view.rerender(element(0));
        await activate(1);
        expect(layer("current")).toHaveTextContent("Content 0");
        expect(layer("previous")).toBeUndefined();
        expect(viewport.props["data-transitioning"]).toBeUndefined();
      });

      it("keeps the latest transition active during rapid trigger changes", async () => {
        await render(element(10_000));
        await activate(1);
        await activate(2);
        expect(layer("previous")).toHaveTextContent("Content 0");
        await act(() => jest.advanceTimersByTime(100));

        await activate(3);
        const current = layer("current");
        expect(current).toHaveTextContent("Content 2");
        expect(layer("previous")).toHaveTextContent("Content 1");
        const viewport = screen.getByTestId("viewport");
        await act(() => jest.advanceTimersByTime(9_950));
        expect(viewport).toHaveProp("data-transitioning", "");
        expect(layer("previous")).toHaveTextContent("Content 1");

        await act(() => jest.advanceTimersByTime(100));
        expect(layer("previous")).toBeUndefined();
        expect(layer("current")).toBe(current);
        expect(current).toBeVisible();
        expect(viewport.props["data-transitioning"]).toBeUndefined();
      });

      it("cleans up the transition when a lagging payload remounts the current container", async () => {
        const duration = 320;
        const payloadDelay = 64;
        let setPayload: React.Dispatch<React.SetStateAction<string | undefined>>;

        function Test() {
          const [payload, updatePayload] = React.useState<string>();
          setPayload = updatePayload;
          return createComponent({
            triggers: [
              {
                children: "Trigger 1",
                "data-testid": "trigger1",
                style: { position: "absolute", left: 10, top: 10 },
              },
              {
                children: "Trigger 2",
                payload,
                "data-testid": "trigger2",
                style: { position: "absolute", left: 200, top: 100 },
              },
            ],
            viewport: { "data-testid": "viewport", transitionDuration: duration },
            renderContent: (value) => `Content ${String(value)}`,
          });
        }

        await render(<Test />);
        await activate(1);
        const initial = layer("current");
        expect(initial).toHaveTextContent("Content undefined");
        await fireEvent.layout(initial, { x: 0, y: 0, width: 120, height: 48 });

        await activate(2);
        const previous = layer("previous");
        const beforePayload = layer("current");
        expect(previous).toBe(initial);
        expect(previous).toHaveStyle({ width: 120, height: 48, opacity: 1 });
        expect(previous).toHaveProp("pointerEvents", "none");
        expect(isHiddenFromAccessibility(previous)).toBe(true);
        expect(beforePayload).toHaveStyle({ opacity: 0 });
        expect(beforePayload).toHaveTextContent("Content undefined");

        await act(() => jest.advanceTimersByTime(payloadDelay));
        await act(() => setPayload("ready"));

        const current = layer("current");
        expect(current).not.toBe(beforePayload);
        expect(current).toHaveTextContent("Content ready");
        expect(current).toHaveStyle({ opacity: 0 });
        expect(layer("previous")).toBe(previous);

        // The old animation would have ended here. The remounted content still has an exit layer.
        await act(() => jest.advanceTimersByTime(duration - payloadDelay / 2));
        expect(layer("previous")).toBe(previous);
        expect(layer("current")).toBe(current);

        await act(() => jest.advanceTimersByTime(payloadDelay));
        expect(layer("previous")).toBeUndefined();
        expect(screen.queryByText("Content undefined", { includeHiddenElements: true })).toBeNull();
        expect(layer("current")).toBe(current);
        expect(current).toBeVisible();
        expect(screen.getByTestId("viewport").props["data-transitioning"]).toBeUndefined();
      });
    });
  });
}

const helper = "viewportConformanceTests";
registerSharedHelper(
  "src/menu/viewport/MenuViewport.test.tsx",
  helper,
  { Menu },
  { registerNative },
);
registerSharedHelper(
  "src/popover/viewport/PopoverViewport.test.tsx",
  helper,
  { Popover },
  { registerNative },
);
registerSharedHelper(
  "src/preview-card/viewport/PreviewCardViewport.test.tsx",
  helper,
  { PreviewCard },
  { registerNative },
);
registerSharedHelper(
  "src/tooltip/viewport/TooltipViewport.test.tsx",
  helper,
  { Tooltip },
  { registerNative },
);
